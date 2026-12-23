import { RUNWAYS, getRunwayById } from './config.js';
import { getTerrainHeight } from './world.js';

/**
 * Generates an accurate aeronautical sectional chart canvas by sampling
 * the real deterministic archipelago terrain heightmap (`getTerrainHeight`).
 */
export class ArchipelagoChart {
  constructor() {
    this.width = 480;
    this.height = 300;
    this.minX = -5100;
    this.maxX = 5200;
    this.minZ = -3750;
    this.maxZ = 4850;
    this.baseCanvas = document.createElement('canvas');
    this.baseCanvas.width = this.width;
    this.baseCanvas.height = this.height;
    this._baked = false;
  }

  worldToCanvas(wx, wz, targetW = this.width, targetH = this.height) {
    const nx = (wx - this.minX) / (this.maxX - this.minX);
    const nz = (wz - this.minZ) / (this.maxZ - this.minZ);
    return { x: nx * targetW, y: nz * targetH };
  }

  _bakeTerrain() {
    if (this._baked) return;
    const ctx = this.baseCanvas.getContext('2d');
    const w = this.width;
    const h = this.height;
    const img = ctx.createImageData(w, h);
    const data = img.data;

    const step = 2;
    for (let py = 0; py < h; py += step) {
      const wz = this.minZ + (py / h) * (this.maxZ - this.minZ);
      for (let px = 0; px < w; px += step) {
        const wx = this.minX + (px / w) * (this.maxX - this.minX);
        const elev = getTerrainHeight(wx, wz);

        let r, g, b;
        const isMesa = Math.hypot(wx + 2300, wz + 2450) < 1650;
        const isAlpine = Math.hypot(wx + 3650, wz - 450) < 1550;
        const isAtoll = Math.hypot(wx + 550, wz - 3650) < 1250;
        const isCity = Math.hypot(wx - 3650, wz - 950) < 1300;

        if (elev <= -6) {
          r = 12; g = 37; b = 60;
        } else if (elev <= 0.15) {
          // Bright turquoise lagoon inside Coral Atoll, classic coastal shelf elsewhere
          if (isAtoll) {
            r = 34; g = 165; b = 186;
          } else {
            r = 20; g = 68; b = 98;
          }
        } else if (isAtoll && elev <= 12) {
          r = 236; g = 222; b = 178; // bright tropical coral sand
        } else if (isAlpine && elev > 55) {
          r = 232; g = 240; b = 248; // snow-capped alpine peaks
        } else if (isAlpine && elev > 14) {
          r = 148; g = 168; b = 184; // rocky snowy slopes
        } else if (isCity && elev > 3.5 && elev < 22) {
          r = 126; g = 138; b = 150; // urban paved coastal peninsula
        } else if (elev <= 3.6) {
          r = 212; g = 188; b = 142;
        } else if (isMesa && elev > 36 && elev < 92) {
          r = 178; g = 110; b = 72;
        } else if (isMesa && elev >= 92) {
          r = 154; g = 158; b = 98;
        } else if (elev < 28) {
          r = 76; g = 138; b = 84;
        } else if (elev < 70) {
          r = 58; g = 114; b = 70;
        } else if (elev < 130) {
          r = 78; g = 104; b = 78;
        } else {
          r = 128; g = 132; b = 138;
        }

        if (elev > 4) {
          const mod = Math.abs(elev % 24);
          if (mod < 1.35) {
            r = Math.max(0, r - 22);
            g = Math.max(0, g - 22);
            b = Math.max(0, b - 22);
          }
        } else if (elev > -1.2 && elev <= 0.35) {
          r = 128; g = 204; b = 224;
        }

        for (let dy = 0; dy < step && py + dy < h; dy++) {
          for (let dx = 0; dx < step && px + dx < w; dx++) {
            const idx = ((py + dy) * w + (px + dx)) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = 255;
          }
        }
      }
    }

    ctx.putImageData(img, 0, 0);

    // Graticule grid
    ctx.strokeStyle = 'rgba(175, 220, 245, 0.1)';
    ctx.lineWidth = 1;
    for (let x = 60; x < w; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 50; y < h; y += 50) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Compass rose
    ctx.save();
    ctx.translate(28, h - 26);
    ctx.strokeStyle = 'rgba(255, 224, 150, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd466';
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(3.2, 2);
    ctx.lineTo(-3.2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('N', 0, -15);
    ctx.restore();

    this._baked = true;
  }

  render(canvas, { mission = null, highlightRunwayId = null } = {}) {
    if (!canvas) return;
    this._bakeTerrain();

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(this.baseCanvas, 0, 0, w, h);

    const activeRunwayIds = new Set();
    if (mission) {
      const startRwy = getRunwayById(mission.startRunway);
      activeRunwayIds.add(startRwy.id);
      const pts = [this.worldToCanvas(startRwy.x, startRwy.z, w, h)];

      for (const leg of mission.legs || []) {
        if (leg.type === 'flyover' || leg.type === 'water_drop' || leg.type === 'photo_pass') {
          pts.push(this.worldToCanvas(leg.x, leg.z, w, h));
        } else if (leg.runwayId) {
          const rwy = getRunwayById(leg.runwayId);
          activeRunwayIds.add(rwy.id);
          pts.push(this.worldToCanvas(rwy.x, rwy.z, w, h));
        }
      }

      ctx.save();
      ctx.strokeStyle = 'rgba(255, 212, 102, 0.34)';
      ctx.lineWidth = 5.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      ctx.strokeStyle = '#ffd466';
      ctx.lineWidth = 2.1;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 12) continue;
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(ang);
        ctx.fillStyle = '#ffd466';
        ctx.beginPath();
        ctx.moveTo(5.5, 0);
        ctx.lineTo(-3.8, -3.8);
        ctx.lineTo(-3.8, 3.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      for (const leg of mission.legs || []) {
        if (leg.type === 'flyover' || leg.type === 'water_drop' || leg.type === 'photo_pass') {
          const fp = this.worldToCanvas(leg.x, leg.z, w, h);
          const col = leg.type === 'photo_pass' ? '#55ccf2' : '#ff595e';
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(fp.x, fp.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Draw all 7 runways accurately
    for (const rwy of RUNWAYS) {
      const p = this.worldToCanvas(rwy.x, rwy.z, w, h);
      const rad = (rwy.headingDeg * Math.PI) / 180;
      const len = rwy.isCarrier ? 9 : 13;
      const dx = Math.sin(rad) * len * 0.5;
      const dy = -Math.cos(rad) * len * 0.5;

      const isHighlighted = highlightRunwayId === rwy.id || activeRunwayIds.has(rwy.id);
      const isFinalDest =
        mission &&
        mission.legs &&
        mission.legs[mission.legs.length - 1]?.runwayId === rwy.id;

      if (isHighlighted) {
        ctx.strokeStyle = isFinalDest ? 'rgba(60, 208, 112, 0.72)' : 'rgba(85, 204, 242, 0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.strokeStyle = '#091522';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(p.x - dx, p.y - dy);
      ctx.lineTo(p.x + dx, p.y + dy);
      ctx.stroke();

      ctx.strokeStyle = isFinalDest ? '#3cd070' : rwy.isCarrier ? '#55ccf2' : '#ffffff';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(p.x - dx, p.y - dy);
      ctx.lineTo(p.x + dx, p.y + dy);
      ctx.stroke();

      const label = isHighlighted ? `${rwy.code} · ${rwy.name.split(' ')[0]}` : rwy.code;
      ctx.font = 'bold 9.5px monospace';
      const tw = ctx.measureText(label).width;
      const lx = Math.max(6, Math.min(w - tw - 10, p.x - tw * 0.5));
      const ly = p.y > h - 28 ? p.y - 16 : p.y + 17;

      ctx.fillStyle = 'rgba(7, 16, 28, 0.84)';
      ctx.fillRect(lx - 3, ly - 9, tw + 6, 12);
      ctx.fillStyle = isFinalDest ? '#3cd070' : isHighlighted ? '#fff8ea' : '#9eb8cd';
      ctx.fillText(label, lx, ly + 1);
    }

    ctx.strokeStyle = 'rgba(255, 225, 160, 0.22)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, w - 2, h - 2);
  }
}
