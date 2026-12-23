import { MISSIONS, RUNWAYS, getRunwayById, getRunwaySpawn, MPS_TO_KNOTS } from './config.js';

/**
 * Story Dispatch & Seamless Continuous Mission Manager.
 * Handles delivery contracts, rescue flyovers, multi-stop charters,
 * optional urgency timers, cash payouts, and automatic next-mission handoff.
 */
export class MissionManager {
  constructor(career) {
    this.career = career;
    this.mode = 'mission'; // 'mission' | 'freeflight'
    this.activeMission = MISSIONS[0];
    this.freeFlightSpawn = 'harbor';

    this.elapsed = 0;
    this.timeRemaining = null;
    this.hasTakenOff = false;
    this.currentLegIndex = 0;
    this.bestTouchdown = null;
    this.completed = false;
    this.timedOut = false;
    this.landingsCount = 0;

    // Seamless automatic next-mission handoff right on the tarmac!
    this.handoffActive = false;
    this.handoffTimer = 0;
    this.nextMissionQueued = null;
    this.lastPayout = null;

    // Live Radio Comms Banner
    this.radioSpeaker = '';
    this.radioMessage = '';
    this.radioTimer = 0;
  }

  triggerRadio(speaker, text, duration = 7.5) {
    this.radioSpeaker = speaker;
    this.radioMessage = text;
    this.radioTimer = duration;
  }

  startMission(missionId, keepCurrentPosition = false) {
    const m = MISSIONS.find((item) => item.id === missionId) || MISSIONS[0];
    this.mode = 'mission';
    this.activeMission = m;
    this.elapsed = 0;
    this.timeRemaining = m.timeLimitSec || null;
    this.hasTakenOff = Boolean(m.startAirborne);
    this.currentLegIndex = 0;
    this.bestTouchdown = null;
    this.completed = false;
    this.timedOut = false;
    this.landingsCount = 0;
    this.handoffActive = false;
    this.handoffTimer = 0;
    this.nextMissionQueued = null;
    this.lastPayout = null;

    this.triggerRadio(m.client, m.radioIntro, 8.5);

    if (keepCurrentPosition) {
      return null;
    }

    const rwy = getRunwayById(m.startRunway);
    return {
      ...getRunwaySpawn(rwy),
      speedMps: 0,
      airborne: false,
    };
  }

  startFreeFlight(spawnKey) {
    this.mode = 'freeflight';
    this.freeFlightSpawn = spawnKey;
    this.activeMission = null;
    this.elapsed = 0;
    this.timeRemaining = null;
    this.hasTakenOff = spawnKey === 'airborne';
    this.currentLegIndex = 0;
    this.bestTouchdown = null;
    this.completed = false;
    this.timedOut = false;
    this.landingsCount = 0;
    this.handoffActive = false;
    this.nextMissionQueued = null;
    this.radioTimer = 0;

    if (spawnKey === 'airborne') {
      return {
        x: -950,
        y: 365,
        z: 520,
        headingDeg: 70,
        speedMps: 56,
        airborne: true,
      };
    }

    const rwy = getRunwayById(spawnKey);
    return {
      ...getRunwaySpawn(rwy),
      speedMps: 0,
      airborne: false,
    };
  }

  getNextMission() {
    if (!this.activeMission) return null;
    const idx = MISSIONS.findIndex((m) => m.id === this.activeMission.id);
    if (idx === -1 || idx + 1 >= MISSIONS.length) return null;
    return MISSIONS[idx + 1];
  }

  getNextMissionId() {
    const next = this.getNextMission();
    return next ? next.id : null;
  }

  getCurrentLeg() {
    if (this.mode !== 'mission' || !this.activeMission) return null;
    const legs = this.activeMission.legs || [];
    return legs[this.currentLegIndex] || null;
  }

  /**
   * Returns active 3D navigation target (destination airfield or rescue trawler).
   */
  getCurrentTarget() {
    if (this.mode !== 'mission' || !this.activeMission || this.completed) return null;
    const leg = this.getCurrentLeg();
    if (!leg) return null;

    if (leg.type === 'flyover' || leg.type === 'water_drop' || leg.type === 'photo_pass') {
      return {
        x: leg.x,
        y: leg.y,
        z: leg.z,
        label: leg.markerLabel || 'Mission Target',
        isRunway: false,
        isRescue: leg.type === 'flyover' || leg.type === 'water_drop',
      };
    }

    const targetRwy = getRunwayById(leg.runwayId);
    return {
      x: targetRwy.x,
      y: targetRwy.elevation + 14,
      z: targetRwy.z,
      label: `${targetRwy.code} · ${targetRwy.name}`,
      isRunway: true,
      isRescue: false,
    };
  }

  needsRescueFlare() {
    const leg = this.getCurrentLeg();
    return Boolean(leg && leg.type === 'flyover');
  }

  getWildfireLevel() {
    if (this.mode !== 'mission' || !this.activeMission) return 0;
    const remainingDrops = (this.activeMission.legs || [])
      .slice(this.currentLegIndex)
      .filter((l) => l.type === 'water_drop').length;
    return remainingDrops; // 2 = full fire, 1 = half-extinguished, 0 = extinguished
  }

  /**
   * Steps story mission progress. Returns events:
   * { legAdvanced, waterDropped, photoTaken, missionComplete, autoStartNext, timedOut, radioTriggered }
   */
  update(dt, physics, physicsEvents, settings) {
    const out = {
      legAdvanced: false,
      waterDropped: false,
      photoTaken: false,
      missionComplete: false,
      autoStartNext: null,
      timedOut: false,
      radioTriggered: false,
    };

    if (this.radioTimer > 0) {
      this.radioTimer = Math.max(0, this.radioTimer - dt);
    }

    // Handle seamless automatic next-mission handoff countdown on the runway!
    if (this.handoffActive) {
      this.handoffTimer -= dt;
      if (this.handoffTimer <= 0 && this.nextMissionQueued) {
        const nextM = this.nextMissionQueued;
        this.handoffActive = false;
        this.nextMissionQueued = null;
        out.autoStartNext = nextM;
      }
      return out;
    }

    this.elapsed += dt;

    if (physicsEvents.tookOff) {
      this.hasTakenOff = true;
    }

    if (physicsEvents.touchdown && physicsEvents.touchdown.onRunway) {
      this.landingsCount += 1;
      this.bestTouchdown = physicsEvents.touchdown;
    }

    if (this.mode !== 'mission' || !this.activeMission || this.completed || this.timedOut) {
      return out;
    }

    // Optional urgency timer (e.g., Chilled Medicine delivery)
    if (this.timeRemaining !== null) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.timedOut = true;
        out.timedOut = true;
        return out;
      }
    }

    const leg = this.getCurrentLeg();
    if (!leg) return out;

    if (leg.type === 'flyover' || leg.type === 'water_drop' || leg.type === 'photo_pass') {
      const horizDist = Math.hypot(physics.position.x - leg.x, physics.position.z - leg.z);
      const altFt = physics.getAltitudeFeet();
      if (this.hasTakenOff && horizDist <= leg.radius && altFt <= (leg.maxAltFeet || 650)) {
        this.currentLegIndex += 1;
        out.legAdvanced = true;
        if (leg.type === 'water_drop') out.waterDropped = true;
        if (leg.type === 'photo_pass') out.photoTaken = true;
        if (leg.completeRadio) {
          this.triggerRadio(this.activeMission.client, leg.completeRadio, 8.0);
          out.radioTriggered = true;
        }
      }
      return out;
    }

    if (leg.type === 'touchdown') {
      if (
        this.hasTakenOff &&
        physicsEvents.touchdown &&
        physicsEvents.touchdown.runway &&
        physicsEvents.touchdown.runway.id === leg.runwayId
      ) {
        this.currentLegIndex += 1;
        out.legAdvanced = true;
        if (leg.completeRadio) {
          this.triggerRadio(this.activeMission.client, leg.completeRadio, 8.0);
          out.radioTriggered = true;
        }
      }
      return out;
    }

    if (leg.type === 'land_stop') {
      if (
        this.hasTakenOff &&
        physics.onGround &&
        physics.currentRunway &&
        physics.currentRunway.id === leg.runwayId &&
        physics.getKnots() < 8
      ) {
        this.completed = true;
        this.lastPayout = this.career.awardMission(this.activeMission, this.bestTouchdown?.grade);
        this.triggerRadio(this.activeMission.client, this.activeMission.radioComplete, 9.0);
        out.missionComplete = true;
        out.radioTriggered = true;

        // If seamless continuous career is enabled and there is a next mission, queue automatic handoff!
        const nextM = this.getNextMission();
        if (settings.autoNextMission && nextM) {
          this.handoffActive = true;
          this.handoffTimer = 5.5;
          this.nextMissionQueued = nextM;
        }
      }
    }

    return out;
  }

  getObjectiveDisplay(physics, usingGamepad, settings = null) {
    const isPedals = settings && settings.layout === 'pedals';
    const thrHint = usingGamepad ? (isPedals ? 'Push Right Stick ↑' : 'Hold RT') : 'Hold Shift';
    const gearHint = usingGamepad ? 'Y' : 'G';
    const flapHint = usingGamepad ? 'X' : 'F';
    const brakeHint = usingGamepad ? 'B' : 'Space';

    if (this.mode === 'freeflight') {
      const nearest = this.getNearestRunway(physics.position.x, physics.position.z);
      return {
        badge: 'Free Flight · Archipelago',
        text: physics.onGround
          ? `Parked at ${physics.currentRunway ? physics.currentRunway.name : 'ground'} — ${thrHint} to depart`
          : `Open skies · Landings logged: ${this.landingsCount}`,
        sub: `Nearest strip: ${nearest.runway.name} (${nearest.runway.code})`,
      };
    }

    const m = this.activeMission;
    if (this.handoffActive && this.nextMissionQueued) {
      const secs = Math.ceil(this.handoffTimer);
      const payoutStr = this.lastPayout ? `+$${this.lastPayout.total} earned` : 'Contract paid';
      return {
        badge: `${m.chapter} Complete · ${payoutStr}`,
        text: `Next Dispatch: ${this.nextMissionQueued.title} in ${secs}s…`,
        sub: usingGamepad
          ? 'Stay on the strip to continue automatically · Press Menu to visit Hangar & Upgrades'
          : 'Starting automatically · Press Esc to visit Hangar & buy Upgrades',
      };
    }

    const leg = this.getCurrentLeg();
    if (!this.hasTakenOff && physics.onGround) {
      const kts = Math.round(physics.airspeed * MPS_TO_KNOTS);
      return {
        badge: `${m.chapter} · ${m.title} ($${m.reward})`,
        text: `Depart ${getRunwayById(m.startRunway).name}`,
        sub:
          kts < 40
            ? `${thrHint} to power up · Flaps 15° (${flapHint}) optional`
            : 'Airspeed alive — pull back gently to lift off',
      };
    }

    if (!leg) {
      return { badge: m.chapter, text: m.title, sub: '' };
    }

    if (leg.type === 'flyover' || leg.type === 'water_drop' || leg.type === 'photo_pass') {
      const altFt = Math.round(physics.getAltitudeFeet());
      const maxAlt = leg.maxAltFeet || 600;
      const hint =
        leg.type === 'water_drop'
          ? 'Pass straight over the burning ridge to automatically dump water retardant'
          : leg.type === 'photo_pass'
            ? 'Good altitude — fly right past the landmark for the photo'
            : 'Good altitude — pass right over the trawler to drop the rescue buoy';
      return {
        badge: `${m.chapter} · ${m.title} ($${m.reward})`,
        text: leg.label,
        sub: altFt > maxAlt ? `Descend below ${maxAlt} ft as you approach` : hint,
      };
    }

    const targetRwy = getRunwayById(leg.runwayId);
    if (physics.onGround && physics.currentRunway?.id === targetRwy.id && leg.type === 'land_stop') {
      return {
        badge: `${m.chapter} · ${m.title}`,
        text: `Down on ${targetRwy.name}! Brake to a stop to unload`,
        sub: `Cut throttle and hold ${brakeHint} for wheel brakes`,
      };
    }

    const distToDest = Math.hypot(physics.position.x - targetRwy.x, physics.position.z - targetRwy.z);
    const prepBits = [];
    if (distToDest < 1350) {
      if (!physics.gearDown) prepBits.push(`Lower gear (${gearHint})`);
      if (physics.flapLevel === 0) prepBits.push(`Set flaps (${flapHint})`);
    } else if (physics.gearDown && physics.agl > 40) {
      prepBits.push(`Retract gear (${gearHint}) for faster cruise`);
    }

    return {
      badge: `${m.chapter} · ${m.title} ($${m.reward})`,
      text: leg.label,
      sub:
        prepBits.length > 0
          ? prepBits.join(' · ')
          : `Follow the amber marker to ${targetRwy.name} (${targetRwy.rwyLabel})`,
    };
  }

  getNearestRunway(x, z) {
    let best = RUNWAYS[0];
    let bestDist = Infinity;
    for (const rwy of RUNWAYS) {
      const d = Math.hypot(x - rwy.x, z - rwy.z);
      if (d < bestDist) {
        bestDist = d;
        best = rwy;
      }
    }
    return { runway: best, distMeters: bestDist };
  }
}
