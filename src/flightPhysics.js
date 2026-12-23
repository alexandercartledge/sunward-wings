import * as THREE from 'three';
import { AIRCRAFT_CONFIG, METERS_TO_FEET, MPS_TO_KNOTS } from './config.js';
import { getSurfaceInfo } from './world.js';

/**
 * Classic, approachable 3D flight simulation physics with ground roll,
 * takeoff rotation, flaps, retractable landing gear, brakes, stall & touchdown grading.
 */
export class FlightPhysics {
  constructor() {
    this.spec = { ...AIRCRAFT_CONFIG, hardLandingLimitFpm: 850, stormDamping: 1 };
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.quaternion = new THREE.Quaternion();

    this.throttle = 0; // 0..1
    this.airspeed = 0; // m/s
    this.verticalSpeed = 0; // m/s
    this.altitude = 0; // m MSL
    this.agl = 0; // m above surface
    this.headingDeg = 90;
    this.pitchDeg = 0;
    this.bankDeg = 0;
    this.trimPitch = 0; // -0.25 .. +0.25 rad/s bias

    this.gearDown = true;
    this.gearDeploy = 1; // 1 = down, 0 = up
    this.flapLevel = 0; // 0 (0°), 1 (15°), 2 (30°)
    this.smokeOn = false;

    this.onGround = true;
    this.onWater = false;
    this.currentRunway = null;
    this.isStalling = false;
    this.gearWarning = false;
    this.crashed = false;
    this.crashReason = '';

    this.controls = {
      pitch: 0,
      roll: 0,
      yaw: 0,
      brake: false,
    };

    // Cached vectors to avoid per-frame allocations
    this._forward = new THREE.Vector3();
    this._right = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._euler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._qDelta = new THREE.Quaternion();
  }

  reset({ x, y, z, headingDeg, speedMps = 0, airborne = false }) {
    this.position.set(x, y, z);
    const yawRad = -(headingDeg * Math.PI) / 180;
    this._euler.set(0, yawRad, 0, 'YXZ');
    this.quaternion.setFromEuler(this._euler);

    this._forward.set(0, 0, -1).applyQuaternion(this.quaternion);
    this.velocity.copy(this._forward).multiplyScalar(speedMps);

    this.throttle = airborne ? 0.68 : 0.0;
    this.airspeed = speedMps;
    this.verticalSpeed = 0;
    this.trimPitch = 0;
    this.gearDown = !airborne;
    this.gearDeploy = airborne ? 0 : 1;
    this.flapLevel = 0;
    this.smokeOn = false;

    this.onGround = !airborne;
    this.onWater = false;
    this.isStalling = false;
    this.gearWarning = false;
    this.crashed = false;
    this.crashReason = '';

    const surf = getSurfaceInfo(x, z);
    this.currentRunway = surf.runway;
    this.altitude = y;
    this.agl = Math.max(0, y - AIRCRAFT_CONFIG.gearHeight - surf.height);
    this._updateAttitudeReadouts();
  }

  _updateAttitudeReadouts() {
    this._forward.set(0, 0, -1).applyQuaternion(this.quaternion);
    this._right.set(1, 0, 0).applyQuaternion(this.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(this.quaternion);

    const hdgRad = Math.atan2(this._forward.x, -this._forward.z);
    this.headingDeg = (((hdgRad * 180) / Math.PI) % 360 + 360) % 360;
    this.pitchDeg = (Math.asin(Math.max(-1, Math.min(1, this._forward.y))) * 180) / Math.PI;
    this.bankDeg = (Math.atan2(-this._right.y, this._up.y) * 180) / Math.PI;
  }

  setSpec(spec) {
    this.spec = { ...AIRCRAFT_CONFIG, ...spec };
  }

  getStallSpeedMps() {
    const base = this.spec.stallSpeedsMps[this.flapLevel] || 22.5;
    const bankRad = Math.min(Math.abs(this.bankDeg), 65) * (Math.PI / 180);
    const loadFactor = 1 / Math.max(0.45, Math.cos(bankRad));
    return base * Math.sqrt(loadFactor);
  }

  /**
   * Step simulation by dt seconds. Returns an events object for audio/HUD/mission logic.
   */
  step(dt, input, settings, weatherWind = null) {
    const events = {
      gearToggled: false,
      flapsChanged: false,
      touchdown: null, // { fpm, grade, runway, onRunway }
      tookOff: false,
      crashed: false,
    };

    if (this.crashed) return events;

    // Toggle systems
    if (input.toggleGear) {
      if (this.onGround && this.gearDown) {
        // Prevent retracting landing gear while sitting on the runway!
      } else {
        this.gearDown = !this.gearDown;
        events.gearToggled = true;
      }
    }

    if (input.cycleFlaps) {
      this.flapLevel = (this.flapLevel + 1) % 3;
      events.flapsChanged = true;
    }

    if (input.toggleSmoke) {
      this.smokeOn = !this.smokeOn;
    }

    if (input.levelAssist && !this.onGround) {
      this.trimPitch = 0;
    }

    // Smooth throttle and trim adjustments
    this.throttle = Math.max(0, Math.min(1, this.throttle + input.throttleDelta * 0.58 * dt));
    this.trimPitch = Math.max(-0.22, Math.min(0.22, this.trimPitch + input.trimDelta * 0.25 * dt));

    // Smooth landing gear extension/retraction animation
    const targetDeploy = this.gearDown ? 1 : 0;
    this.gearDeploy += Math.sign(targetDeploy - this.gearDeploy) * Math.min(Math.abs(targetDeploy - this.gearDeploy), dt * 0.85);

    this.controls.pitch = input.pitch;
    this.controls.roll = input.roll;
    this.controls.yaw = input.yaw;
    this.controls.brake = input.brake;

    // Local basis vectors
    this._forward.set(0, 0, -1).applyQuaternion(this.quaternion).normalize();
    this._right.set(1, 0, 0).applyQuaternion(this.quaternion).normalize();
    this._up.set(0, 1, 0).applyQuaternion(this.quaternion).normalize();

    const speed = this.velocity.length();
    const forwardSpeed = Math.max(0, this.velocity.dot(this._forward));
    this.airspeed = speed;

    const surfaceBefore = getSurfaceInfo(this.position.x, this.position.z);
    const stallSpeed = this.getStallSpeedMps();

    if (this.onGround) {
      // ---------------- GROUND ROLL & TAKEOFF ----------------
      this.isStalling = false;
      this.gearWarning = false;
      this.currentRunway = surfaceBefore.runway;

      // Ground steering: rudder OR gentle stick steering on runway
      const steerInput = Math.abs(input.yaw) > 0.05 ? input.yaw : -input.roll * 0.65;
      const steerAuth = Math.min(1, forwardSpeed / 8);
      const yawDelta = steerInput * AIRCRAFT_CONFIG.groundSteerRate * steerAuth * dt;

      // Takeoff pitch rotation once rolling fast enough
      const rotateMinSpeed = stallSpeed * 0.78;
      let targetPitchRad = 0;
      if (forwardSpeed > rotateMinSpeed && input.pitch > 0.05) {
        const rotFactor = Math.min(1, (forwardSpeed - rotateMinSpeed) / 10);
        targetPitchRad = input.pitch * 0.24 * rotFactor; // up to ~14° nose-up rotation
      }

      // Update heading & smoothly level wings on runway
      this._euler.setFromQuaternion(this.quaternion, 'YXZ');
      this._euler.y += yawDelta;
      this._euler.z *= Math.max(0, 1 - dt * 9); // wings level on tires
      this._euler.x += (targetPitchRad - this._euler.x) * Math.min(1, dt * 6);
      this.quaternion.setFromEuler(this._euler);

      this._forward.set(0, 0, -1).applyQuaternion(this.quaternion).normalize();

      // Thrust, rolling resistance, aerodynamic drag, and wheel brakes
      const thrust =
        this.spec.idleThrust * (this.throttle > 0.02 ? 1 : 0) +
        this.throttle * this.spec.maxThrust;
      const rollingDrag = surfaceBefore.isRunway ? 0.55 : 2.8;
      const aeroDrag =
        (this.spec.baseDrag +
          this.spec.gearDrag +
          this.spec.flapDrag[this.flapLevel]) *
        forwardSpeed *
        forwardSpeed;

      let brakeDecel = 0;
      if (input.brake) {
        brakeDecel = surfaceBefore.runway?.isCarrier
          ? this.spec.carrierArrestorDecel
          : this.spec.wheelBrakeDecel;
      } else if (surfaceBefore.runway?.isCarrier && this.throttle < 0.25 && forwardSpeed > 4) {
        brakeDecel = 14.5;
      }

      let newSpeed = forwardSpeed + (thrust - aeroDrag - rollingDrag - brakeDecel) * dt;
      if (newSpeed < 0.15 && this.throttle < 0.05) newSpeed = 0;
      newSpeed = Math.max(0, Math.min(this.spec.maxSpeedMps, newSpeed));

      // Check for liftoff! (Smoothly floats off if well above stall speed too)
      const liftoffSpeed = stallSpeed * 1.05;
      const autoLiftSpeed = stallSpeed * 1.32;
      if (newSpeed >= liftoffSpeed && (this._euler.x > 0.055 || newSpeed >= autoLiftSpeed)) {
        this.onGround = false;
        events.tookOff = true;
        this.velocity.copy(this._forward).multiplyScalar(newSpeed);
        this.velocity.y = Math.max(this.velocity.y, 3.2);
      } else {
        // Stay glued to runway/ground surface
        this.velocity.set(this._forward.x * newSpeed, 0, this._forward.z * newSpeed);
        this.position.addScaledVector(this.velocity, dt);

        const surfAfter = getSurfaceInfo(this.position.x, this.position.z);
        if (surfAfter.isWater && !this.spec.amphibious) {
          this._triggerCrash('Ran off into the ocean');
          events.crashed = true;
        } else {
          this.onWater = surfAfter.isWater;
          // If rolling off the edge of a carrier or mesa cliff at speed -> become airborne!
          const drop = surfaceBefore.height - surfAfter.height;
          if (drop > 2.5) {
            this.onGround = false;
            this.onWater = false;
            events.tookOff = true;
          } else {
            this.position.y = surfAfter.height + AIRCRAFT_CONFIG.gearHeight;
          }
        }
      }
    } else {
      // ---------------- AIRBORNE 3D FLIGHT ----------------
      this.currentRunway = null;

      // Control effectiveness scales with airflow over control surfaces
      const authority = Math.max(0.28, Math.min(1.15, speed / 34));
      this.isStalling = speed < stallSpeed && this.agl > 4;

      // Pitch, Roll, Yaw angular rates (scaled by equipped plane + servo upgrades)
      let pitchRate = (input.pitch * this.spec.pitchRate + this.trimPitch) * authority;
      let rollRate = -input.roll * this.spec.rollRate * authority;
      let yawRate = input.yaw * this.spec.yawRate * authority;

      // Subtle storm turbulence bump (damped by Flight Servo upgrades)
      if (weatherWind && weatherWind.turbulence > 0 && this.agl > 10) {
        const t = performance.now() * 0.0025;
        const turb = weatherWind.turbulence * (this.spec.stormDamping ?? 1);
        rollRate += Math.sin(t * 2.7) * turb;
        pitchRate += Math.cos(t * 2.1) * turb * 0.45;
      }

      // Gentle auto-level assist button ('A' or 'T')
      if (input.levelAssist) {
        const bankRad = (this.bankDeg * Math.PI) / 180;
        const pitchRad = (this.pitchDeg * Math.PI) / 180;
        rollRate += bankRad * 2.2;
        pitchRate += -pitchRad * 1.6;
      }

      // Stall nose-drop & mild wing rock
      if (this.isStalling) {
        const stallSeverity = Math.min(1, (stallSpeed - speed) / 10);
        pitchRate -= 0.65 * stallSeverity;
        rollRate += Math.sin(performance.now() * 0.012) * 0.35 * stallSeverity;
      }

      // Apply local rotations smoothly
      const qPitch = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitchRate * dt);
      const qRoll = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rollRate * dt);
      const qYaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yawRate * dt);
      this.quaternion.multiply(qYaw).multiply(qPitch).multiply(qRoll).normalize();

      // Natural coordinated bank-to-turn yaw around world Y axis
      if (settings.autoCoord && speed > 14) {
        this._updateAttitudeReadouts();
        const bankRad = Math.max(-1.15, Math.min(1.15, (this.bankDeg * Math.PI) / 180));
        const coordTurnRate = -(AIRCRAFT_CONFIG.gravity * Math.tan(bankRad) * 0.42) / Math.max(24, speed);
        this._qDelta.setFromAxisAngle(new THREE.Vector3(0, 1, 0), coordTurnRate * dt);
        this.quaternion.premultiply(this._qDelta).normalize();
      }

      // Recompute basis after rotation
      this._forward.set(0, 0, -1).applyQuaternion(this.quaternion).normalize();
      this._up.set(0, 1, 0).applyQuaternion(this.quaternion).normalize();

      // Longitudinal energy: thrust vs drag + gravity slope exchange
      const thrust = this.spec.idleThrust + this.throttle * this.spec.maxThrust;
      const dragCoeff =
        this.spec.baseDrag +
        this.gearDeploy * this.spec.gearDrag +
        this.spec.flapDrag[this.flapLevel] +
        (input.brake ? this.spec.airbrakeDrag : 0);

      const dragAccel = dragCoeff * speed * speed;
      const gravityAlongForward = -AIRCRAFT_CONFIG.gravity * this._forward.y;

      let nextSpeed = speed + (thrust - dragAccel + gravityAlongForward * 0.75) * dt;
      nextSpeed = Math.max(8, Math.min(this.spec.maxSpeedMps, nextSpeed));

      // Blend flight-path direction smoothly toward nose direction while preserving exact airspeed
      const currentDir = speed > 0.5 ? this.velocity.clone().divideScalar(speed) : this._forward.clone();
      const alignRate = this.isStalling ? 2.4 : 5.4;
      currentDir.lerp(this._forward, Math.min(1, dt * alignRate)).normalize();
      this.velocity.copy(currentDir).multiplyScalar(nextSpeed);

      // Gentle crosswind drift during coastal squalls
      if (weatherWind && (weatherWind.gustX || weatherWind.gustZ)) {
        const damp = this.spec.stormDamping ?? 1;
        this.position.x += weatherWind.gustX * damp * dt;
        this.position.z += weatherWind.gustZ * damp * dt;
      }

      // Lift vs gravity vertical sink when slow, banked steeply, or gliding at low throttle
      const flapLiftBonus = 1 + this.flapLevel * 0.16;
      const speedRatio = nextSpeed / Math.max(12, stallSpeed);
      const liftRatio = Math.min(1.04, speedRatio * speedRatio * 0.85 * flapLiftBonus);
      const wingUpY = Math.max(0.35, this._up.y);
      const stallAndBankSink = Math.max(0, (1 - liftRatio * wingUpY) * AIRCRAFT_CONFIG.gravity * 0.9);
      // Natural power-off glide sink so cutting throttle & flaring settles smoothly onto runways
      const glideSink = Math.max(0, (0.35 - this.throttle) / 0.35) * (1.25 + this.flapLevel * 0.35);

      // Subtle ground effect cushion right over runway during landing flare
      const groundEffect = this.agl < 5 && this.agl > 0.3 ? (1 - this.agl / 5) * 0.55 : 0;
      const totalSink = Math.max(0, stallAndBankSink + glideSink - groundEffect);
      this.velocity.y -= totalSink * dt * 2.4;
      this.position.addScaledVector(this.velocity, dt);

      // Ground / Runway / Water Contact Check
      const surf = getSurfaceInfo(this.position.x, this.position.z);
      const gearOffset = this.gearDeploy > 0.8 ? AIRCRAFT_CONFIG.gearHeight : 0.75;
      const contactY = surf.height + gearOffset;

      if (this.position.y <= contactY) {
        const sinkMps = -this.velocity.y;
        const sinkFpm = Math.round(sinkMps * METERS_TO_FEET * 60);
        this._updateAttitudeReadouts();

        if (surf.isWater && !this.spec.amphibious) {
          this._triggerCrash('Ditched in the ocean (buy the Seabreeze Amphibian to land on water!)');
          events.crashed = true;
        } else if (!surf.isWater && this.gearDeploy < 0.75) {
          this._triggerCrash('Belly landing! Extend landing gear (Y / G) before touchdown.');
          events.crashed = true;
        } else if (Math.abs(this.bankDeg) > 36) {
          this._triggerCrash('Wingtip strike on touchdown — keep wings level when landing.');
          events.crashed = true;
        } else if (this.pitchDeg < -16) {
          this._triggerCrash('Nose-first impact — flare gently before touchdown.');
          events.crashed = true;
        } else if (sinkFpm > (this.spec.hardLandingLimitFpm || 850)) {
          this._triggerCrash(`Hard impact (${sinkFpm} fpm) — use flaps & gentle flare to soften descent.`);
          events.crashed = true;
        } else {
          // Successful Touchdown (Runway OR Amphibious Ocean Splashdown!)
          this.onGround = true;
          this.onWater = surf.isWater;
          this.position.y = surf.height + AIRCRAFT_CONFIG.gearHeight;
          this.velocity.y = 0;
          this.currentRunway = surf.runway;

          this._euler.setFromQuaternion(this.quaternion, 'YXZ');
          this._euler.x = Math.max(0, Math.min(0.1, this._euler.x));
          this._euler.z = 0;
          this.quaternion.setFromEuler(this._euler);

          let grade = 'FIRM';
          if (sinkFpm < 140) grade = surf.isWater ? 'SPLASH BUTTER!' : 'BUTTER!';
          else if (sinkFpm < 280) grade = surf.isWater ? 'SMOOTH SPLASH' : 'SMOOTH';
          else if (sinkFpm < 480) grade = 'GOOD';

          events.touchdown = {
            fpm: Math.max(15, sinkFpm),
            grade,
            runway: surf.runway,
            onRunway: surf.isRunway,
            onWater: surf.isWater,
          };
        }
      }
    }

    // Update final telemetry readouts
    const finalSurf = getSurfaceInfo(this.position.x, this.position.z);
    this.altitude = this.position.y;
    this.agl = Math.max(0, this.position.y - AIRCRAFT_CONFIG.gearHeight - finalSurf.height);
    this.airspeed = this.velocity.length();
    this.verticalSpeed = this.velocity.y;
    this._updateAttitudeReadouts();

    // Gear-up low-altitude warning when descending near terrain/runway
    this.gearWarning =
      !this.onGround &&
      !this.gearDown &&
      this.agl < 65 &&
      (this.throttle < 0.45 || this.verticalSpeed < -2.2);

    return events;
  }

  _triggerCrash(reason) {
    this.crashed = true;
    this.crashReason = reason;
    this.velocity.set(0, 0, 0);
    this.throttle = 0;
  }

  getKnots() {
    return this.airspeed * MPS_TO_KNOTS;
  }

  getAltitudeFeet() {
    return this.altitude * METERS_TO_FEET;
  }

  getAglFeet() {
    return this.agl * METERS_TO_FEET;
  }

  getVsiFpm() {
    return this.verticalSpeed * METERS_TO_FEET * 60;
  }
}
