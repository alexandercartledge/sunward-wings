import * as THREE from 'three';
import { METERS_TO_NM, MPS_TO_KNOTS, RADIO_STATIONS, RUNWAYS } from './config.js';

export class HudController {
  constructor(chart) {
    this.chart = chart;
    this.hudEl = document.getElementById('hud');
    this.hudCash = document.getElementById('hud-cash');
    this.hudClock = document.getElementById('hud-clock');
    this.hudWeather = document.getElementById('hud-weather');
    this.hudRadioName = document.getElementById('hud-radio-name');
    this.hintRadio = document.getElementById('hint-radio');

    this.compassTape = document.getElementById('compass-tape');
    this.compassHdg = document.getElementById('compass-hdg');

    this.missionBadge = document.getElementById('mission-badge');
    this.missionTimer = document.getElementById('mission-timer');
    this.objectiveText = document.getElementById('objective-text');
    this.objectiveSub = document.getElementById('objective-sub');

    this.radioComms = document.getElementById('radio-comms');
    this.commsSpeaker = document.getElementById('comms-speaker');
    this.commsText = document.getElementById('comms-text');

    this.pitchLadder = document.getElementById('pitch-ladder');
    this.bankPointer = document.getElementById('bank-pointer');
    this.warningStack = document.getElementById('warning-stack');
    this.landingToast = document.getElementById('landing-toast');
    this.landingGrade = document.getElementById('landing-grade');
    this.landingDetail = document.getElementById('landing-detail');

    this.waypointMarker = document.getElementById('waypoint-marker');
    this.waypointDiamond = document.getElementById('waypoint-diamond');
    this.waypointLabel = document.getElementById('waypoint-label');

    this.hudIas = document.getElementById('hud-ias');
    this.hudStallRef = document.getElementById('hud-stall-ref');
    this.throttleFill = document.getElementById('throttle-fill');
    this.hudThrottle = document.getElementById('hud-throttle');

    this.hudAlt = document.getElementById('hud-alt');
    this.hudAgl = document.getElementById('hud-agl');
    this.hudVsi = document.getElementById('hud-vsi');
    this.hudTrim = document.getElementById('hud-trim');

    this.gpHudPill = document.getElementById('gamepad-hud-pill');
    this.gpHudLabel = document.getElementById('gamepad-hud-label');
    this.runwayInfoPill = document.getElementById('runway-info-pill');

    this.annGear = document.getElementById('ann-gear');
    this.annGearVal = document.getElementById('ann-gear-val');
    this.annFlaps = document.getElementById('ann-flaps');
    this.annFlapsVal = document.getElementById('ann-flaps-val');
    this.annBrake = document.getElementById('ann-brake');
    this.annBrakeVal = document.getElementById('ann-brake-val');
    this.annSmoke = document.getElementById('ann-smoke');
    this.annSmokeVal = document.getElementById('ann-smoke-val');
    this.annCamVal = document.getElementById('ann-cam-val');

    this.hintGear = document.getElementById('hint-gear');
    this.hintFlaps = document.getElementById('hint-flaps');
    this.hintBrake = document.getElementById('hint-brake');
    this.hintSmoke = document.getElementById('hint-smoke');
    this.hintCam = document.getElementById('hint-cam');

    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');

    this.vizLs = document.getElementById('viz-ls');
    this.vizRs = document.getElementById('viz-rs');
    this.vizLt = document.getElementById('viz-lt');
    this.vizRt = document.getElementById('viz-rt');
    this.vizButtons = document.getElementById('viz-buttons');
    this.gpMenuStatus = document.getElementById('gamepad-menu-status');
    this.titleGpTag = document.getElementById('title-gp-tag');

    this.toastTimer = 0;
    this._projVec = new THREE.Vector3();
    this._lastCompassHtml = '';
    this._lastWarnHtml = '';
    this._radarTimer = 0;

    this._buildPitchLadderSvg();
  }

  _buildPitchLadderSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    this.pitchLadder.innerHTML = '';

    const hLine = document.createElementNS(ns, 'line');
    hLine.setAttribute('x1', '-115');
    hLine.setAttribute('x2', '115');
    hLine.setAttribute('y1', '0');
    hLine.setAttribute('y2', '0');
    hLine.setAttribute('stroke', 'rgba(92, 225, 230, 0.72)');
    hLine.setAttribute('stroke-width', '1.8');
    this.pitchLadder.appendChild(hLine);

    const pxPerDeg = 4.2;
    for (let deg = -40; deg <= 40; deg += 10) {
      if (deg === 0) continue;
      const y = -deg * pxPerDeg;
      const g = document.createElementNS(ns, 'g');
      const dashed = deg < 0 ? '5,4' : '';

      for (const side of [-1, 1]) {
        const l = document.createElementNS(ns, 'line');
        l.setAttribute('x1', String(side * 18));
        l.setAttribute('x2', String(side * 46));
        l.setAttribute('y1', String(y));
        l.setAttribute('y2', String(y));
        l.setAttribute('stroke', 'rgba(232, 244, 248, 0.55)');
        l.setAttribute('stroke-width', '1.4');
        if (dashed) l.setAttribute('stroke-dasharray', dashed);
        g.appendChild(l);
      }

      const txt = document.createElementNS(ns, 'text');
      txt.setAttribute('x', '52');
      txt.setAttribute('y', String(y + 4));
      txt.setAttribute('fill', 'rgba(232, 244, 248, 0.65)');
      txt.setAttribute('font-size', '10');
      txt.setAttribute('font-family', 'monospace');
      txt.textContent = String(Math.abs(deg));
      g.appendChild(txt);

      this.pitchLadder.appendChild(g);
    }
  }

  setVisible(visible) {
    this.hudEl.classList.toggle('hidden', !visible);
  }

  showTouchdownToast(touchdown, payout = null) {
    this.landingGrade.textContent = payout ? `${touchdown.grade}  +$${payout.total}` : touchdown.grade;
    const place = touchdown.onWater
      ? 'Sunward Bay (Water Landing)'
      : touchdown.runway
        ? touchdown.runway.name
        : 'Off-Runway Terrain';
    this.landingDetail.textContent = `${place} · -${touchdown.fpm} fpm`;
    this.landingToast.classList.remove('hidden');
    this.toastTimer = 4.0;
  }

  formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  updateGamepadMonitor(liveGp) {
    if (liveGp.connected) {
      const label = `Gamepad: ${liveGp.name}`;
      this.gpMenuStatus.textContent = label;
      this.gpMenuStatus.classList.add('connected');
      if (this.titleGpTag) {
        this.titleGpTag.textContent = label;
        this.titleGpTag.classList.add('connected');
      }
      this.gpHudPill.classList.add('connected');
      this.gpHudPill.classList.remove('disconnected');
      this.gpHudLabel.textContent = liveGp.name || 'Controller Ready';
    } else {
      this.gpMenuStatus.textContent = 'No Controller';
      this.gpMenuStatus.classList.remove('connected');
      if (this.titleGpTag) {
        this.titleGpTag.textContent = 'No Controller';
        this.titleGpTag.classList.remove('connected');
      }
      this.gpHudPill.classList.remove('connected');
      this.gpHudPill.classList.add('disconnected');
      this.gpHudLabel.textContent = 'Keyboard Mode';
    }

    const lsX = Math.max(-1, Math.min(1, liveGp.lx)) * 20;
    const lsY = Math.max(-1, Math.min(1, liveGp.ly)) * 20;
    const rsX = Math.max(-1, Math.min(1, liveGp.rx)) * 20;
    const rsY = Math.max(-1, Math.min(1, liveGp.ry)) * 20;
    this.vizLs.style.transform = `translate(calc(-50% + ${lsX}px), calc(-50% + ${lsY}px))`;
    this.vizRs.style.transform = `translate(calc(-50% + ${rsX}px), calc(-50% + ${rsY}px))`;
    this.vizLt.style.transform = `scaleX(${Math.max(0, Math.min(1, liveGp.lt))})`;
    this.vizRt.style.transform = `scaleX(${Math.max(0, Math.min(1, liveGp.rt))})`;
    this.vizButtons.textContent =
      liveGp.pressedNames.length > 0
        ? `Pressed: ${liveGp.pressedNames.join(', ')}`
        : liveGp.connected
          ? 'Ready — move sticks or press buttons'
          : 'Press any button on your controller to wake';
  }

  update(dt, physics, missions, world, career, camera, cameraModeLabel, usingGamepad, settings, radioStatus = 'LIVE') {
    // Top-left Career & Atmosphere Status
    this.hudCash.textContent = `$${career.getMoney()}`;
    this.hudClock.textContent = world.getFormattedTime();
    const weatherLabels = { clear: 'Clear', cloudy: 'Cloudy', rain: 'Squall', mist: 'Alpine Mist' };
    this.hudWeather.textContent = weatherLabels[world.weather] || 'Clear';

    const stationObj = RADIO_STATIONS.find((s) => s.id === settings.radioStation) || RADIO_STATIONS[0];
    this.hudRadioName.textContent =
      stationObj.id === 'off' ? 'Radio Off' : `${stationObj.name} · ${radioStatus}`;
    this.hintRadio.textContent = usingGamepad ? 'D-Lt' : 'N';

    // 1. Primary numerical instruments
    const kts = Math.round(physics.getKnots());
    const stallKts = Math.round(physics.getStallSpeedMps() * MPS_TO_KNOTS);
    this.hudIas.textContent = String(kts);
    this.hudStallRef.textContent = `Stall ${stallKts} kts`;

    this.throttleFill.style.transform = `scaleY(${physics.throttle.toFixed(3)})`;
    this.hudThrottle.textContent = `${Math.round(physics.throttle * 100)}%`;

    this.hudAlt.textContent = String(Math.round(physics.getAltitudeFeet()));
    this.hudAgl.textContent = `AGL ${Math.round(physics.getAglFeet())} ft`;

    const vsi = Math.round(physics.getVsiFpm() / 10) * 10;
    this.hudVsi.textContent = vsi > 0 ? `+${vsi}` : String(vsi);
    this.hudTrim.textContent = `Trim ${(physics.trimPitch * 40).toFixed(1)}°`;

    // 2. Artificial Horizon
    const pitchPx = Math.max(-130, Math.min(130, physics.pitchDeg * 4.2));
    this.pitchLadder.setAttribute('transform', `rotate(${-physics.bankDeg.toFixed(2)}) translate(0 ${pitchPx.toFixed(2)})`);
    this.bankPointer.setAttribute('transform', `rotate(${Math.max(-55, Math.min(55, -physics.bankDeg)).toFixed(2)})`);

    // 3. Compass Tape & Target Pip
    const hdg = physics.headingDeg;
    this.compassHdg.textContent = `${String(Math.round(hdg) % 360).padStart(3, '0')}°`;

    const target = missions.getCurrentTarget();
    let targetBearing = null;
    if (target) {
      const brgRad = Math.atan2(target.x - physics.position.x, -(target.z - physics.position.z));
      targetBearing = (((brgRad * 180) / Math.PI) % 360 + 360) % 360;
    }
    this._renderCompass(hdg, targetBearing);

    // 4. Objective banner & optional urgent countdown
    const obj = missions.getObjectiveDisplay(physics, usingGamepad, settings);
    this.missionBadge.textContent = obj.badge;
    if (missions.timeRemaining !== null && !missions.completed) {
      this.missionTimer.textContent = `TEMP ${this.formatTime(missions.timeRemaining)}`;
      this.missionTimer.classList.toggle('urgent', missions.timeRemaining < 45);
    } else {
      this.missionTimer.textContent = this.formatTime(missions.elapsed);
      this.missionTimer.classList.remove('urgent');
    }
    this.objectiveText.textContent = obj.text;
    this.objectiveSub.textContent = obj.sub;

    // 5. Radio Comms Subtitle Box
    if (missions.radioTimer > 0 && missions.radioMessage) {
      this.radioComms.classList.remove('hidden');
      this.commsSpeaker.textContent = missions.radioSpeaker || 'Sunward Dispatch';
      this.commsText.textContent = missions.radioMessage;
    } else {
      this.radioComms.classList.add('hidden');
    }

    // 6. Nearest runway pill
    const nearest = missions.getNearestRunway(physics.position.x, physics.position.z);
    const nm = (nearest.distMeters * METERS_TO_NM).toFixed(1);
    this.runwayInfoPill.textContent = `Nearest: ${nearest.runway.name} (${nm} nm)`;

    // 7. Annunciators
    const gearText = physics.gearDeploy > 0.95 ? 'Down' : physics.gearDeploy < 0.05 ? 'Up' : 'Transit';
    this.annGearVal.textContent = gearText;
    this.annGear.className = 'ann-pill ' + (physics.gearWarning ? 'active-alert' : physics.gearDown ? 'active-good' : '');

    const flapDegs = ['0°', '15°', '30°'];
    this.annFlapsVal.textContent = flapDegs[physics.flapLevel];
    this.annFlaps.className = 'ann-pill ' + (physics.flapLevel > 0 ? 'active-warn' : '');

    this.annBrakeVal.textContent = physics.controls.brake ? (physics.onGround ? 'Wheel' : 'Airbrk') : 'Off';
    this.annBrake.className = 'ann-pill ' + (physics.controls.brake ? 'active-warn' : '');

    this.annSmokeVal.textContent = physics.smokeOn ? 'On' : 'Off';
    this.annSmoke.className = 'ann-pill ' + (physics.smokeOn ? 'active-good' : '');

    this.annCamVal.textContent = cameraModeLabel;

    this.hintGear.textContent = usingGamepad ? 'Y' : 'G';
    this.hintFlaps.textContent = usingGamepad ? 'X' : 'F';
    this.hintBrake.textContent = usingGamepad ? 'B' : 'Space';
    this.hintSmoke.textContent = usingGamepad ? 'D-Rt' : 'L';
    this.hintCam.textContent = usingGamepad ? 'View' : 'C';

    // 8. Warnings (update DOM only when changed)
    const warnings = [];
    if (physics.isStalling) warnings.push({ text: 'STALL — NOSE DOWN / ADD THROTTLE', cls: '' });
    if (physics.gearWarning) warnings.push({ text: `LANDING GEAR UP (${usingGamepad ? 'Y' : 'G'})`, cls: '' });
    if (!physics.onGround && physics.agl < 22 && physics.getVsiFpm() < -720) {
      warnings.push({ text: 'SINK RATE — PULL UP', cls: 'caution' });
    }
    const warnHtml = warnings.map((w) => `<div class="warning-chip ${w.cls}">${w.text}</div>`).join('');
    if (warnHtml !== this._lastWarnHtml) {
      this._lastWarnHtml = warnHtml;
      this.warningStack.innerHTML = warnHtml;
    }

    // 9. Touchdown Toast
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.landingToast.classList.add('hidden');
      }
    }

    // 10. 3D Projected Waypoint Marker
    this._updateWaypointMarker(target, physics, camera);

    // 11. Real Topographic Sectional Mini-Radar (throttled to ~18 Hz for buttery FPS)
    this._radarTimer -= dt;
    if (this._radarTimer <= 0) {
      this._radarTimer = 0.055;
      this._drawRadar(physics, target);
    }
  }

  _renderCompass(hdg, targetBearing) {
    const pxPerDeg = 3.2;
    const width = 340;
    const center = width / 2;
    const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    const qHdg = Math.round(hdg * 2) * 0.5;

    let html = '';
    const startDeg = Math.floor((qHdg - 58) / 15) * 15;
    for (let d = startDeg; d <= qHdg + 58; d += 15) {
      const norm = ((d % 360) + 360) % 360;
      const diff = d - qHdg;
      const x = center + diff * pxPerDeg;
      if (x < -10 || x > width + 10) continue;
      const label = cardinals[norm] || String(norm).padStart(3, '0');
      const cls = cardinals[norm] ? 'compass-tick cardinal' : 'compass-tick';
      html += `<span class="${cls}" style="left:${x.toFixed(0)}px">${label}</span>`;
    }

    if (targetBearing !== null) {
      const diff = ((targetBearing - qHdg + 540) % 360) - 180;
      const clamped = Math.max(-50, Math.min(50, diff));
      const tx = center + clamped * pxPerDeg;
      html += `<span class="compass-tick target-pip" style="left:${tx.toFixed(0)}px">◆</span>`;
    }

    if (html !== this._lastCompassHtml) {
      this._lastCompassHtml = html;
      this.compassTape.innerHTML = html;
    }
  }

  _updateWaypointMarker(target, physics, camera) {
    if (!target) {
      this.waypointMarker.classList.add('hidden');
      return;
    }

    this._projVec.set(target.x, target.y, target.z);
    const distMeters = physics.position.distanceTo(this._projVec);
    this._projVec.project(camera);

    const isBehind = this._projVec.z > 1;
    let sx = (this._projVec.x * 0.5 + 0.5) * window.innerWidth;
    let sy = (-this._projVec.y * 0.5 + 0.5) * window.innerHeight;

    if (isBehind) {
      sx = window.innerWidth - sx;
      sy = window.innerHeight - 154;
    }

    const padX = 225;
    const padTop = 132;
    const padBottom = 158;
    sx = Math.max(padX, Math.min(window.innerWidth - padX, sx));
    sy = Math.max(padTop, Math.min(window.innerHeight - padBottom, sy));

    this.waypointMarker.classList.remove('hidden');
    this.waypointDiamond.classList.toggle('rescue', Boolean(target.isRescue));
    this.waypointMarker.style.transform = `translate(${sx.toFixed(0)}px, ${sy.toFixed(0)}px) translate(-50%, -50%)`;

    const distText =
      distMeters < 1000
        ? `${Math.round(distMeters)} m`
        : `${(distMeters * METERS_TO_NM).toFixed(1)} nm`;
    this.waypointLabel.textContent = `${target.label} · ${distText}`;
  }

  _drawRadar(physics, target) {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = 0.0175; // meters -> pixels

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, cx - 2, 0, Math.PI * 2);
    ctx.clip();

    // Draw real baked island topography scrolled to aircraft position!
    if (this.chart) {
      this.chart._bakeTerrain();
      const mapSpanX = this.chart.maxX - this.chart.minX;
      const mapSpanZ = this.chart.maxZ - this.chart.minZ;
      const drawW = mapSpanX * scale;
      const drawH = mapSpanZ * scale;
      const ox = cx + (this.chart.minX - physics.position.x) * scale;
      const oy = cy + (this.chart.minZ - physics.position.z) * scale;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(this.chart.baseCanvas, ox, oy, drawW, drawH);
      ctx.globalAlpha = 1;
    }

    // Subtle radar range rings
    ctx.strokeStyle = 'rgba(200, 235, 255, 0.22)';
    ctx.lineWidth = 1;
    for (const r of [26, 52, 74]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Runways
    for (const rwy of RUNWAYS) {
      const rx = cx + (rwy.x - physics.position.x) * scale;
      const ry = cy + (rwy.z - physics.position.z) * scale;
      if (Math.hypot(rx - cx, ry - cy) > 76) continue;

      const rad = (rwy.headingDeg * Math.PI) / 180;
      const lenPx = Math.max(8, rwy.length * scale * 0.7);
      const dx = Math.sin(rad) * lenPx;
      const dy = -Math.cos(rad) * lenPx;

      ctx.strokeStyle = rwy.isCarrier ? '#55ccf2' : '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rx - dx, ry - dy);
      ctx.lineTo(rx + dx, ry + dy);
      ctx.stroke();

      ctx.fillStyle = '#fff9eb';
      ctx.font = 'bold 9px monospace';
      const nearRight = rx > w - 42;
      const nearCenter = Math.hypot(rx - cx, ry - cy) < 16;
      const lx = nearRight ? rx - 28 : rx + 5;
      const ly = nearCenter ? ry - 9 : ry + 4;
      ctx.fillText(rwy.code, lx, ly);
    }

    // Destination / Rescue beacon
    if (target) {
      let tx = cx + (target.x - physics.position.x) * scale;
      let ty = cy + (target.z - physics.position.z) * scale;
      const d = Math.hypot(tx - cx, ty - cy);
      if (d > 70) {
        tx = cx + ((tx - cx) / d) * 70;
        ty = cy + ((ty - cy) / d) * 70;
      }
      ctx.fillStyle = target.isRescue ? '#ea5455' : '#ffd466';
      ctx.beginPath();
      ctx.arc(tx, ty, 4.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player aircraft icon at center
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((physics.headingDeg * Math.PI) / 180);
    ctx.fillStyle = '#38c976';
    ctx.strokeStyle = '#09131e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5.5, 5.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-5.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
