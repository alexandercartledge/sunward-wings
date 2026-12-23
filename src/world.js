import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RESCUE_BOAT_POS, RUNWAYS, VOLCANO_POS, WILDFIRE_POS } from './config.js';

const propLoader = new GLTFLoader();
const propGlbCache = new Map();

function loadPropGlb(name) {
  if (!propGlbCache.has(name)) {
    const promise = new Promise((resolve, reject) => {
      propLoader.load(
        `/models/props/${name}.glb`,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });
    propGlbCache.set(name, promise);
  }
  return propGlbCache.get(name);
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function hash2D(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);

  const a = hash2D(ix, iz);
  const b = hash2D(ix + 1, iz);
  const c = hash2D(ix, iz + 1);
  const d = hash2D(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function fbm(x, z) {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * (valueNoise(x * freq, z * freq) * 2 - 1);
    freq *= 2.05;
    amp *= 0.48;
  }
  return v;
}

/**
 * Deterministic terrain height (meters above sea level; <= 0 is ocean floor).
 */
export function getTerrainHeight(x, z) {
  let h = -22;

  // 1. Main Harbor Island around (0, 0)
  const dxH = (x + 120) / 1450;
  const dzH = (z + 80) / 1050;
  const dHarbor = Math.hypot(dxH, dzH);
  if (dHarbor < 1.35) {
    const island = (1 - smoothstep(0.55, 1.25, dHarbor)) * 46;
    const hills =
      (1 - smoothstep(0.4, 1.15, dHarbor)) *
      (fbm(x * 0.0014 + 3.1, z * 0.0014 - 1.7) * 32 + 16);
    h = Math.max(h, -18 + island + hills);
  }

  // Scenic green hills north-west of Harbor Field (keeping approaches clear)
  const dNorthHill = Math.hypot((x + 650) / 620, (z + 820) / 480);
  if (dNorthHill < 1.2) {
    const peak = (1 - smoothstep(0.0, 1.15, dNorthHill)) * 125;
    h = Math.max(h, peak + fbm(x * 0.002, z * 0.002) * 24);
  }

  // 2. Lighthouse Island around (2450, -1950)
  const dLight = Math.hypot((x - 2480) / 860, (z + 1940) / 760);
  if (dLight < 1.3) {
    const dome = (1 - smoothstep(0.45, 1.22, dLight)) * 42;
    const ridge =
      (1 - smoothstep(0.3, 1.1, dLight)) *
      (fbm(x * 0.0018 - 4.2, z * 0.0018 + 2.4) * 26 + 10);
    h = Math.max(h, -14 + dome + ridge);
  }

  // 3. Canyon Mesa Island around (-2300, -2450) — dramatic flat-topped plateau
  const dMesa = Math.hypot((x + 2300) / 1280, (z + 2450) / 1360);
  if (dMesa < 1.35) {
    const baseIsland = (1 - smoothstep(0.75, 1.28, dMesa)) * 44;
    const cliffPlateau = (1 - smoothstep(0.42, 0.72, dMesa)) * 102;
    const detail = fbm(x * 0.0016 + 7.5, z * 0.0016 - 5.1) * 18;
    h = Math.max(h, -16 + Math.max(baseIsland, cliffPlateau) + detail * smoothstep(0.3, 0.9, dMesa));
  }

  // 4. Distant volcanic caldera islet south-west (Chapter 7 photo target!)
  const dVolc = Math.hypot((x + 2100) / 760, (z - 1750) / 760);
  if (dVolc < 1.2) {
    let cone = (1 - smoothstep(0.0, 1.15, dVolc)) * 225;
    // Carve dramatic volcanic crater bowl right at summit
    if (dVolc < 0.22) {
      cone -= (1 - dVolc / 0.22) * 48;
    }
    h = Math.max(h, -10 + cone + fbm(x * 0.0025, z * 0.0025) * 24);
  }

  // 5. Port Sol City Island around (3650, 950) — Urban Peninsula + Harbor Bay
  const dCity = Math.hypot((x - 3650) / 1180, (z - 950) / 1050);
  if (dCity < 1.25) {
    const urban = (1 - smoothstep(0.55, 1.18, dCity)) * 34;
    const hill = Math.max(0, (1 - smoothstep(0.1, 0.7, Math.hypot((x - 4180) / 520, (z - 750) / 520)))) * 46;
    h = Math.max(h, -14 + urban + hill + fbm(x * 0.0015, z * 0.0015) * 8);
  }

  // 6. Frostpeak Alpine Mountain Island around (-3650, 450) — Towering Snow Peaks + High Valley
  const dAlpine = Math.hypot((x + 3650) / 1380, (z - 450) / 1280);
  if (dAlpine < 1.32) {
    const base = (1 - smoothstep(0.65, 1.26, dAlpine)) * 82;
    const northPeak = (1 - smoothstep(0.0, 0.85, Math.hypot((x + 3820) / 680, (z - 960) / 560))) * 235;
    const southPeak = (1 - smoothstep(0.0, 0.85, Math.hypot((x + 3480) / 640, (z + 60) / 540))) * 215;
    const crags = Math.abs(fbm(x * 0.0022, z * 0.0022)) * 42;
    h = Math.max(h, -14 + Math.max(base, northPeak, southPeak) + crags * (1 - smoothstep(0.5, 1.2, dAlpine)));
  }

  // 7. Coral Atoll Resort around (-550, 3650) — Ring-shaped Sandy Atoll Enclosing Turquoise Lagoon!
  const dAtollCenter = Math.hypot(x + 550, z - 3650);
  if (dAtollCenter < 1220) {
    // Ring ridge around radius ~680m, shallow turquoise lagoon inside (< 440m)
    const ringDist = Math.abs(dAtollCenter - 660) / 340;
    const ringSand = (1 - smoothstep(0.2, 1.15, ringDist)) * 12;
    const lagoonFloor = dAtollCenter < 520 ? -2.2 : -18;
    h = Math.max(h, lagoonFloor + ringSand);
  }

  // Flatten safe level pads around each land runway
  for (const rwy of RUNWAYS) {
    if (rwy.isCarrier) continue;
    const rad = (rwy.headingDeg * Math.PI) / 180;
    const fwdX = Math.sin(rad);
    const fwdZ = -Math.cos(rad);
    const rightX = Math.cos(rad);
    const rightZ = Math.sin(rad);

    const rx = x - rwy.x;
    const rz = z - rwy.z;
    const along = Math.abs(rx * fwdX + rz * fwdZ);
    const across = Math.abs(rx * rightX + rz * rightZ);

    const halfL = rwy.length * 0.5 + 110;
    const halfW = rwy.width * 0.5 + 85;
    const blendL = 220;
    const blendW = 190;

    if (along < halfL + blendL && across < halfW + blendW) {
      const fAlong = 1 - smoothstep(halfL, halfL + blendL, along);
      const fAcross = 1 - smoothstep(halfW, halfW + blendW, across);
      const blend = fAlong * fAcross;
      h = h * (1 - blend) + (rwy.elevation - 0.15) * blend;
    }
  }

  return h;
}

/**
 * Checks if (x, z) is on a runway or carrier deck, returning exact surface height & metadata.
 */
export function getSurfaceInfo(x, z) {
  for (const rwy of RUNWAYS) {
    const rad = (rwy.headingDeg * Math.PI) / 180;
    const fwdX = Math.sin(rad);
    const fwdZ = -Math.cos(rad);
    const rightX = Math.cos(rad);
    const rightZ = Math.sin(rad);

    const rx = x - rwy.x;
    const rz = z - rwy.z;
    const along = rx * fwdX + rz * fwdZ;
    const across = rx * rightX + rz * rightZ;

    const halfL = rwy.length * 0.5 + (rwy.isCarrier ? 4 : 18);
    const halfW = rwy.width * 0.5 + (rwy.isCarrier ? 3 : 10);

    if (Math.abs(along) <= halfL && Math.abs(across) <= halfW) {
      return {
        height: rwy.elevation,
        runway: rwy,
        isRunway: true,
        isWater: false,
        along,
        across,
      };
    }
  }

  const terrainH = getTerrainHeight(x, z);
  return {
    height: Math.max(0, terrainH),
    runway: null,
    isRunway: false,
    isWater: terrainH <= 0.12,
    along: 0,
    across: 0,
  };
}

function createRunwayTexture(rwy) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d');

  // Base surface
  if (rwy.isCarrier) {
    ctx.fillStyle = '#333a44';
  } else if (rwy.surface === 'dirt-paved') {
    ctx.fillStyle = '#4f4944';
  } else {
    ctx.fillStyle = '#2d333b';
  }
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle asphalt grain
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let i = 0; i < 1600; i++) {
    ctx.fillRect(Math.random() * 512, Math.random() * 2048, 3, 6);
  }

  if (rwy.isCarrier) {
    // Carrier deck edge lines & foul line
    ctx.strokeStyle = '#f4b942';
    ctx.lineWidth = 8;
    ctx.strokeRect(24, 24, 464, 2000);

    // Center dashed landing strip
    ctx.strokeStyle = '#f5f7fa';
    ctx.lineWidth = 10;
    ctx.setLineDash([48, 36]);
    ctx.beginPath();
    ctx.moveTo(230, 120);
    ctx.lineTo(230, 1920);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrestor wire lines across aft deck
    ctx.strokeStyle = '#181d24';
    ctx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      const y = 1480 + i * 90;
      ctx.beginPath();
      ctx.moveTo(48, y);
      ctx.lineTo(440, y);
      ctx.stroke();
    }

    // Deck number "36"
    ctx.fillStyle = '#f5f7fa';
    ctx.font = 'bold 120px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('36', 230, 1890);
    ctx.fillText('7', 390, 260);
  } else {
    // Edge stripes
    ctx.fillStyle = 'rgba(244, 248, 252, 0.85)';
    ctx.fillRect(26, 20, 10, 2008);
    ctx.fillRect(476, 20, 10, 2008);

    // Threshold piano keys both ends
    for (let i = 0; i < 8; i++) {
      const x = 64 + i * 50;
      ctx.fillRect(x, 42, 26, 110);
      ctx.fillRect(x, 1896, 26, 110);
    }

    // Touchdown aim bars
    ctx.fillRect(105, 360, 48, 120);
    ctx.fillRect(359, 360, 48, 120);
    ctx.fillRect(105, 1568, 48, 120);
    ctx.fillRect(359, 1568, 48, 120);

    // Centerline dashes
    ctx.fillStyle = '#eef4f8';
    for (let y = 320; y < 1720; y += 110) {
      ctx.fillRect(249, y, 14, 62);
    }

    // Runway numbers
    const [numA, numB] = rwy.rwyLabel.split('/').map((s) => s.trim());
    ctx.fillStyle = '#eef4f8';
    ctx.font = 'bold 104px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(numA || '09', 256, 1840);
    ctx.save();
    ctx.translate(256, 210);
    ctx.rotate(Math.PI);
    ctx.fillText(numB || '27', 0, 0);
    ctx.restore();

    // Realistic rubber touchdown skid marks & centerline wear
    for (const zoneY of [420, 1520]) {
      for (let s = 0; s < 38; s++) {
        const sx = 175 + hash2D(s * 3.1, zoneY) * 162;
        const sy = zoneY - 120 + hash2D(zoneY, s * 7.4) * 260;
        const len = 45 + hash2D(s, zoneY * 0.1) * 110;
        const w = 3 + hash2D(s * 2.3, s) * 5;
        ctx.fillStyle = `rgba(12, 15, 19, ${(0.12 + hash2D(s, 9.2) * 0.16).toFixed(2)})`;
        ctx.fillRect(sx, sy, w, len);
      }
    }
    // Subtle dark rubber sheen along runway center
    const centerWear = ctx.createLinearGradient(150, 0, 362, 0);
    centerWear.addColorStop(0, 'rgba(14, 18, 22, 0)');
    centerWear.addColorStop(0.5, 'rgba(14, 18, 22, 0.22)');
    centerWear.addColorStop(1, 'rgba(14, 18, 22, 0)');
    ctx.fillStyle = centerWear;
    ctx.fillRect(150, 260, 212, 1528);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Tileable organic ground detail texture + bump map so meadows, sand,
 * and rock ridges look richly textured instead of flat-shaded triangles.
 */
function createTerrainDetailTextures() {
  const size = 512;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  // Neutral bright base so vertexColors drive biome hue accurately
  cCtx.fillStyle = '#f2f4ef';
  cCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  // Subtle macro meadow/earth dappling (wrapping safely across tile edges)
  for (let i = 0; i < 420; i++) {
    const x = hash2D(i * 1.37, 4.19) * size;
    const y = hash2D(7.23, i * 2.11) * size;
    const r = 14 + hash2D(i, 12.4) * 34;
    const dark = hash2D(i * 5.2, 1.8) > 0.5;
    const cVal = dark ? 'rgba(155, 168, 148, 0.13)' : 'rgba(255, 255, 245, 0.12)';
    const bVal = dark ? 'rgba(90, 90, 90, 0.18)' : 'rgba(175, 175, 175, 0.18)';

    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + r < 0 || x + ox - r > size || y + oy + r < 0 || y + oy - r > size) continue;
        cCtx.fillStyle = cVal;
        cCtx.beginPath();
        cCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        cCtx.fill();

        bCtx.fillStyle = bVal;
        bCtx.beginPath();
        bCtx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
        bCtx.fill();
      }
    }
  }

  // Fine organic grass-blade & pebble grain
  for (let i = 0; i < 3400; i++) {
    const x = hash2D(i * 3.17, 19.7) * size;
    const y = hash2D(29.3, i * 4.53) * size;
    const w = 1.5 + hash2D(i, 3.3) * 2.5;
    const h = 4 + hash2D(i * 2.1, 8.9) * 7;
    const light = hash2D(i * 7.1, 2.2) > 0.48;
    cCtx.fillStyle = light ? 'rgba(255, 255, 250, 0.14)' : 'rgba(115, 132, 108, 0.15)';
    cCtx.fillRect(x, y, w, h);
    bCtx.fillStyle = light ? 'rgba(205, 205, 205, 0.24)' : 'rgba(65, 65, 65, 0.24)';
    bCtx.fillRect(x, y, w, h);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(96, 96);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(96, 96);
  bumpMap.anisotropy = 4;

  return { map, bumpMap };
}

/**
 * Bakes terrain height + turquoise lagoon hint into a 384x384 DataTexture once at boot
 * so the custom Ocean GLSL shader knows exact water depth & shoreline foam everywhere!
 */
function createOceanHeightTexture() {
  const res = 384;
  const worldSize = 12200;
  const half = worldSize * 0.5;
  const data = new Uint8Array(res * res * 4);

  for (let iz = 0; iz < res; iz++) {
    const z = -half + (iz / (res - 1)) * worldSize;
    for (let ix = 0; ix < res; ix++) {
      const x = -half + (ix / (res - 1)) * worldSize;
      const h = getTerrainHeight(x, z);
      // Normalize [-22..+26] meters into [0..1] (sea level y=0 sits at 22/48 = 0.45833)
      const hNorm = Math.max(0, Math.min(1, (h + 22) / 48));
      const dAtoll = Math.hypot(x + 550, z - 3650);
      const tropical = 1 - smoothstep(420, 1280, dAtoll);

      const idx = (iz * res + ix) * 4;
      data[idx] = Math.round(hNorm * 255);
      data[idx + 1] = Math.round(tropical * 255);
      data[idx + 2] = 0;
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, res, res, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Clean 3-blade crossed coastal grass tuft geometry (low poly, 1 draw call via InstancedMesh).
 */
function createGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const blades = [
    { angle: 0.0, leanX: 0.14, leanZ: 0.04, h: 1.05, w: 0.28 },
    { angle: 1.05, leanX: -0.1, leanZ: 0.12, h: 0.92, w: 0.26 },
    { angle: 2.12, leanX: 0.08, leanZ: -0.13, h: 0.85, w: 0.24 },
  ];

  let vOffset = 0;
  for (const b of blades) {
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const hw = b.w * 0.5;
    const midW = b.w * 0.34;
    const midH = b.h * 0.54;

    // 5 vertices per tapered bent blade (base L/R, mid L/R, tip)
    const pts = [
      [-hw * c, 0, -hw * s, 0, 0],
      [hw * c, 0, hw * s, 1, 0],
      [-midW * c + b.leanX * 0.35, midH, -midW * s + b.leanZ * 0.35, 0, 0.54],
      [midW * c + b.leanX * 0.35, midH, midW * s + b.leanZ * 0.35, 1, 0.54],
      [b.leanX, b.h, b.leanZ, 0.5, 1],
    ];

    for (const p of pts) {
      positions.push(p[0], p[1], p[2]);
      // Soft upward normal so grass catches bright sunlit sky without harsh dark faces
      normals.push(0, 1, 0);
      uvs.push(p[3], p[4]);
    }

    indices.push(
      vOffset + 0, vOffset + 1, vOffset + 2,
      vOffset + 1, vOffset + 3, vOffset + 2,
      vOffset + 2, vOffset + 3, vOffset + 4
    );
    vOffset += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createSignTexture(text, bgColor = '#1e354d', fgColor = '#fff8ea', accent = '#f4b942') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 512, 12);
  ctx.fillRect(0, 116, 512, 12);

  ctx.fillStyle = fgColor;
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createWindowFacadeTexture(cols = 6, rows = 2, wallHex = '#eef2f6', glassHex = '#2a6f97') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 256);

  const padX = 24;
  const padY = 26;
  const cellW = (512 - padX * 2) / cols;
  const cellH = (256 - padY * 2) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = padX + c * cellW + 8;
      const wy = padY + r * cellH + 10;
      const ww = cellW - 16;
      const wh = cellH - 20;

      ctx.fillStyle = '#182534';
      ctx.fillRect(wx - 3, wy - 3, ww + 6, wh + 6);

      const grad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
      grad.addColorStop(0, glassHex);
      grad.addColorStop(1, '#1a3d58');
      ctx.fillStyle = grad;
      ctx.fillRect(wx, wy, ww, wh);

      // Subtle sky reflection diagonal
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + ww * 0.55, wy);
      ctx.lineTo(wx, wy + wh * 0.65);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Soft gradient alpha texture for volumetric lighthouse beams (fades cleanly at far tip).
 */
function createLighthouseBeamTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  // Cone UV: v=1 is apex (lantern), v=0 is wide far end -> canvas y=0 is apex!
  grad.addColorStop(0.0, 'rgba(255, 244, 198, 0.95)');
  grad.addColorStop(0.22, 'rgba(255, 238, 178, 0.45)');
  grad.addColorStop(0.62, 'rgba(255, 232, 160, 0.12)');
  grad.addColorStop(1.0, 'rgba(255, 230, 150, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Handcrafted tropical curved palm tree with arching tapered fronds & coconut cluster.
 */
function createCurvedPalmTree(seed, trunkMat, frondMat, coconutMat) {
  const palm = new THREE.Group();
  const leanDir = hash2D(seed * 3.7, 1.9) * Math.PI * 2;
  const leanAmt = 1.6 + hash2D(2.1, seed * 4.3) * 2.2;
  const height = 10.5 + hash2D(seed * 5.1, 8.2) * 4.5;

  // 4-segment gracefully curving tapered trunk
  const segs = 4;
  let prevX = 0;
  let prevY = 0;
  let prevZ = 0;
  for (let s = 0; s < segs; s++) {
    const t0 = s / segs;
    const t1 = (s + 1) / segs;
    const nextX = Math.cos(leanDir) * leanAmt * t1 * t1;
    const nextY = height * t1;
    const nextZ = Math.sin(leanDir) * leanAmt * t1 * t1;

    const dx = nextX - prevX;
    const dy = nextY - prevY;
    const dz = nextZ - prevZ;
    const segLen = Math.hypot(dx, dy, dz) + 0.15;
    const rBot = 0.56 - t0 * 0.24;
    const rTop = 0.56 - t1 * 0.24;

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segLen, 7), trunkMat);
    cyl.position.set((prevX + nextX) * 0.5, (prevY + nextY) * 0.5, (prevZ + nextZ) * 0.5);
    cyl.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(dx, dy, dz).normalize()
    );
    cyl.castShadow = true;
    palm.add(cyl);

    prevX = nextX;
    prevY = nextY;
    prevZ = nextZ;
  }

  // Crown group at top of curved trunk
  const crown = new THREE.Group();
  crown.position.set(prevX, prevY, prevZ);

  // Small cluster of 3 coconuts
  for (let c = 0; c < 3; c++) {
    const ca = (c / 3) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.36, 6, 5), coconutMat);
    nut.position.set(Math.cos(ca) * 0.42, -0.35, Math.sin(ca) * 0.42);
    crown.add(nut);
  }

  // 7 arching tapered palm fronds radiating around the crown
  const frondCount = 7;
  for (let f = 0; f < frondCount; f++) {
    const ang = (f / frondCount) * Math.PI * 2 + hash2D(seed, f * 3.1) * 0.35;
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = ang;

    const inner = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.12, 2.7), frondMat);
    inner.position.set(0, 0.35, 1.35);
    inner.rotation.x = -0.26;
    inner.castShadow = true;
    frondPivot.add(inner);

    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.1, 2.6), frondMat);
    outer.position.set(0, 0.08, 3.6);
    outer.rotation.x = 0.42;
    outer.castShadow = true;
    frondPivot.add(outer);

    crown.add(frondPivot);
  }

  palm.add(crown);
  return palm;
}

/**
 * Helper to convert runway-local (lx, lz) into local Y matching the real terrain height.
 */
function getRunwayLocalTerrainY(rwy, lx, lz) {
  const rad = (rwy.headingDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Runway group has rotation.y = -rad
  const wx = rwy.x + lx * cos - lz * sin;
  const wz = rwy.z + lx * sin + lz * cos;
  return getTerrainHeight(wx, wz) - rwy.elevation;
}

export class World {
  constructor(scene, renderer = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.animatedObjects = [];
    this.papiSets = [];
    this.clouds = [];
    this.cloudMat = null;
    this.ocean = null;
    this.oceanMat = null;
    this.grassUniforms = {
      uTime: { value: 0 },
      uWind: { value: 0.24 },
    };

    // Dynamic Time-of-Day & Weather Environment
    this.timeOfDay = 8.5; // hours 0..24
    this.targetTimeOfDay = 8.5;
    this.weather = 'clear'; // 'clear' | 'cloudy' | 'rain' | 'mist'
    this.nightFactor = 0;
    this.autoTimeCycle = false;

    this.hemiLight = null;
    this.sunLight = null;
    this.sunDisc = null;
    this.moonDisc = null;
    this.starField = null;
    this.skyDomeMat = null;
    this.rainSystem = null;
    this.rainMat = null;
    this.windSystem = null;
    this.windMat = null;
    this.runwayMaterials = [];
    this.rescueBeacon = null;

    // Storm lightning & thunder state
    this._lightningCooldown = 5.0;
    this._lightningFlash = 0;
    this._lightningPhase = 0;
    this._lightningDir = new THREE.Vector3(0.4, 0.35, -0.8).normalize();
    this._thunderTimer = -1;
    this._thunderStrength = 0;

    // Lightweight sky reflection environment map (PMREM)
    this._pmremGenerator = renderer ? new THREE.PMREMGenerator(renderer) : null;
    this._envRT = null;
    this._lastEnvBucket = '';
    this._sunDir = new THREE.Vector3(0.5, 0.7, 0.4).normalize();

    this.markerGroup = new THREE.Group();
    this.scene.add(this.markerGroup);
    this.activeBeacon = null;

    this._hangarSlots = [];
    this._atcTowerSlot = null;
    this._lighthouseSlot = null;
    this._cityTowerSlots = [];
    this._houseSlots = [];
    this._boatSlots = [];
    this._trawlerSlot = null;
    this._treeSlot = null;

    this._buildLightingAndSky();
    this._buildOcean();
    this._buildTerrain();
    this._buildRunwaysAndAirports();
    this._buildRunwayGrass();
    this._buildCoastalVillagesAndRescue();
    this._buildFoliageAndBoats();
    this._buildClouds();
    this._buildRainSystem();
    this._buildWindStreaks();
    this._applyEnvironment(0);
    this._upgradeWorldPropsWithGlbs();
  }

  _upgradeWorldPropsWithGlbs() {
    // 1. Multi-tiered sculpted pine trees (InstancedMesh per GLB mesh part)
    if (this._treeSlot && this._treeSlot.treePositions.length > 0) {
      loadPropGlb('pine_tree')
        .then((glbScene) => {
          glbScene.updateMatrixWorld(true);
          const { treePositions, oldTrunks, oldCrowns } = this._treeSlot;
          const meshes = [];
          glbScene.traverse((child) => {
            if (child.isMesh) meshes.push(child);
          });
          if (meshes.length === 0) return;

          const dummy = new THREE.Object3D();
          for (const m of meshes) {
            const geo = m.geometry.clone();
            geo.applyMatrix4(m.matrixWorld);
            const inst = new THREE.InstancedMesh(geo, m.material, treePositions.length);
            inst.castShadow = true;
            inst.receiveShadow = true;
            treePositions.forEach((tp, idx) => {
              dummy.position.set(tp.x, tp.y, tp.z);
              dummy.rotation.set(0, hash2D(tp.z, tp.x) * Math.PI * 2, 0);
              dummy.scale.setScalar(tp.scale);
              dummy.updateMatrix();
              inst.setMatrixAt(idx, dummy.matrix);
            });
            inst.instanceMatrix.needsUpdate = true;
            this.scene.add(inst);
          }
          if (oldTrunks) this.scene.remove(oldTrunks);
          if (oldCrowns) this.scene.remove(oldCrowns);
        })
        .catch((err) => console.warn('Failed to load pine_tree.glb:', err));
    }

    // 2. Sculpted sailboats in Sunward Bay
    if (this._boatSlots.length > 0) {
      loadPropGlb('sailboat')
        .then((glbScene) => {
          for (const boat of this._boatSlots) {
            while (boat.children.length > 0) boat.remove(boat.children[0]);
            boat.add(glbScene.clone(true));
          }
        })
        .catch((err) => console.warn('Failed to load sailboat.glb:', err));
    }

    // 3. Sculpted rescue fishing trawler (keeps distress flare beacon intact)
    if (this._trawlerSlot) {
      loadPropGlb('trawler')
        .then((glbScene) => {
          const { trawler, proceduralParts } = this._trawlerSlot;
          for (const p of proceduralParts) trawler.remove(p);
          trawler.add(glbScene.clone(true));
        })
        .catch((err) => console.warn('Failed to load trawler.glb:', err));
    }

    // 4. Charming coastal cottages (preserve per-house roof colors)
    if (this._houseSlots.length > 0) {
      loadPropGlb('coastal_house')
        .then((glbScene) => {
          for (const { group, roofColor } of this._houseSlots) {
            while (group.children.length > 0) group.remove(group.children[0]);
            const clone = glbScene.clone(true);
            clone.traverse((c) => {
              if (c.isMesh) {
                c.castShadow = true;
                c.receiveShadow = true;
              }
            });
            const roofMesh = clone.getObjectByName('roof');
            if (roofMesh && roofMesh.material) {
              roofMesh.material = roofMesh.material.clone();
              roofMesh.material.color.setHex(roofColor);
            }
            group.add(clone);
          }
        })
        .catch((err) => console.warn('Failed to load coastal_house.glb:', err));
    }

    // 5. Architectural arched hangars
    if (this._hangarSlots.length > 0) {
      loadPropGlb('hangar')
        .then((glbScene) => {
          for (const hg of this._hangarSlots) {
            while (hg.children.length > 0) hg.remove(hg.children[0]);
            const clone = glbScene.clone(true);
            clone.traverse((c) => {
              if (c.isMesh) {
                c.castShadow = true;
                c.receiveShadow = true;
              }
            });
            hg.add(clone);
          }
        })
        .catch((err) => console.warn('Failed to load hangar.glb:', err));
    }

    // 6. Sculpted Air Traffic Control tower with rotating radar
    if (this._atcTowerSlot) {
      loadPropGlb('atc_tower')
        .then((glbScene) => {
          const tower = this._atcTowerSlot;
          while (tower.children.length > 0) tower.remove(tower.children[0]);
          const clone = glbScene.clone(true);
          clone.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          tower.add(clone);
          const radar = clone.getObjectByName('radar_spin');
          if (radar) {
            this.animatedObjects.push((t) => {
              radar.rotation.y = t * 1.4;
            });
          }
        })
        .catch((err) => console.warn('Failed to load atc_tower.glb:', err));
    }

    // 7. Classic striped coastal lighthouse (grounded cleanly & keeps soft rotating searchlight beams)
    if (this._lighthouseSlot) {
      loadPropGlb('lighthouse')
        .then((glbScene) => {
          const { group, proceduralParts, lx, ly, lz } = this._lighthouseSlot;
          for (const p of proceduralParts) group.remove(p);
          const clone = glbScene.clone(true);
          clone.position.set(lx, ly, lz);
          clone.traverse((c) => {
            if (c.isMesh) {
              c.castShadow = true;
              c.receiveShadow = true;
            }
          });
          group.add(clone);
        })
        .catch((err) => console.warn('Failed to load lighthouse.glb:', err));
    }

    // 8. Port Sol City varied architectural skyscrapers (per-tower tint & shadow casting)
    if (this._cityTowerSlots.length > 0) {
      const facadePalette = [0xcad9e8, 0xe2d5c3, 0xb8c9d9, 0xd8dee6, 0xc7d2cb];
      loadPropGlb('city_tower')
        .then((glbScene) => {
          this._cityTowerSlots.forEach(({ group, proceduralParts, bx, bz, bw, bh, bd }, idx) => {
            for (const p of proceduralParts) group.remove(p);
            const clone = glbScene.clone(true);
            clone.position.set(bx, 0, bz);
            clone.scale.set(bw / 16, bh / 39, bd / 16);
            clone.rotation.y = (idx % 4) * (Math.PI / 2);
            const tint = facadePalette[idx % facadePalette.length];
            clone.traverse((c) => {
              if (!c.isMesh) return;
              c.castShadow = true;
              c.receiveShadow = true;
              if (c.material && /mid_tower|crown/i.test(c.name)) {
                c.material = c.material.clone();
                c.material.color.setHex(tint);
              }
            });
            group.add(clone);
          });
        })
        .catch((err) => console.warn('Failed to load city_tower.glb:', err));
    }
  }

  _buildLightingAndSky() {
    this.scene.background = new THREE.Color(0x7cc4f0);
    this.scene.fog = new THREE.FogExp2(0xa9daf5, 0.000145);

    this.hemiLight = new THREE.HemisphereLight(0xd9f2ff, 0x3b6e5c, 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4d8, 1.5);
    this.sunLight.position.set(220, 320, 160);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 20;
    this.sunLight.shadow.camera.far = 960;
    const sHalf = 145;
    this.sunLight.shadow.camera.left = -sHalf;
    this.sunLight.shadow.camera.right = sHalf;
    this.sunLight.shadow.camera.top = sHalf;
    this.sunLight.shadow.camera.bottom = -sHalf;
    this.sunLight.shadow.bias = -0.00045;
    this.sunLight.shadow.normalBias = 0.045;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Modern Atmospheric Scattering Sky Dome (Rayleigh gradient + Mie sun halo + scrolling cloud deck + storm lightning)
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        topColor: { value: new THREE.Color(0x2874c5) },
        horizonColor: { value: new THREE.Color(0xa9ddf7) },
        bottomColor: { value: new THREE.Color(0x1b4d74) },
        uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1cf) },
        uDaylight: { value: 1.0 },
        uSunset: { value: 0.0 },
        uCloudCover: { value: 0.24 },
        uStorm: { value: 0.0 },
        uMist: { value: 0.0 },
        uLightning: { value: 0.0 },
        uLightningDir: { value: new THREE.Vector3(0.4, 0.35, -0.8).normalize() },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 bottomColor;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uDaylight;
        uniform float uSunset;
        uniform float uCloudCover;
        uniform float uStorm;
        uniform float uMist;
        uniform float uLightning;
        uniform vec3 uLightningDir;
        varying vec3 vLocalDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float vNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float cloudFbm(vec2 p) {
          float v = 0.0;
          float a = 0.52;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * vNoise(p);
            p = rot * p * 2.08;
            a *= 0.48;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vLocalDir);
          float h = dir.y;
          vec3 sunD = normalize(uSunDir);
          float sunDot = max(dot(dir, sunD), 0.0);

          // Base Rayleigh zenith-to-horizon gradient + soft coastal horizon haze band
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.56))
            : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.45));

          float horizBand = exp(-abs(h) * mix(9.0, 4.2, uMist));
          vec3 warmHaze = mix(horizonColor, uSunColor, 0.24 * uSunset + 0.08 * uDaylight);
          col = mix(col, warmHaze, horizBand * (0.28 + 0.34 * uMist));

          // Soft Mie atmospheric scattering glow & crisp solar disc (dimmed cleanly by overcast/storm)
          float sunClear = (1.0 - uStorm * 0.85) * (1.0 - uCloudCover * 0.45) * smoothstep(-0.12, 0.14, sunD.y);
          float mieWide = pow(sunDot, 5.0) * (0.16 + 0.34 * uSunset);
          float mieHalo = pow(sunDot, 36.0) * 0.26;
          float sunCore = smoothstep(0.9985, 0.99945, dot(dir, sunD)) * (1.0 - uStorm * 0.95) * (1.0 - uMist * 0.65);
          col += uSunColor * (mieWide + mieHalo) * sunClear;
          col = mix(col, mix(uSunColor, vec3(1.0, 0.98, 0.92), 0.55), sunCore * smoothstep(-0.04, 0.08, sunD.y) * 0.88);

          // High-altitude scrolling cloud layer (cirrus streaks in clear -> overcast deck in cloudy/storm)
          if (h > 0.025) {
            vec2 skyUV = dir.xz / (h + 0.19);
            float drift = uTime * mix(0.008, 0.028, uStorm);
            vec2 uv1 = skyUV * vec2(0.55, 0.72) + vec2(drift, drift * 0.25);
            vec2 uv2 = skyUV * vec2(1.15, 0.95) - vec2(drift * 0.6, -drift * 0.35);

            float n = cloudFbm(uv1) * 0.68 + cloudFbm(uv2) * 0.32;
            float thresh = mix(0.66, 0.30, uCloudCover);
            float edge = mix(0.24, 0.14, uStorm);
            float density = smoothstep(thresh, thresh + edge, n);
            float horizonFade = smoothstep(0.025, 0.24, h);
            density *= horizonFade * mix(0.45, 0.94, uCloudCover);

            // Silver-lining Henyey-Greenstein sun scatter + darker storm undersides
            float silverRim = pow(sunDot, 8.0) * (1.0 - density * 0.45) * (0.28 + 0.42 * uDaylight) * (1.0 - uStorm * 0.55);
            vec3 cloudLit = mix(vec3(0.22, 0.28, 0.38), vec3(0.98, 0.98, 0.99), uDaylight);
            cloudLit = mix(cloudLit, vec3(1.0, 0.72, 0.52), uSunset * 0.58);
            vec3 cloudDark = mix(vec3(0.09, 0.13, 0.20), vec3(0.56, 0.64, 0.74), uDaylight);
            cloudDark = mix(cloudDark, vec3(0.24, 0.29, 0.36), uStorm * 0.78);

            float shadeVal = clamp(n * 1.15 - uStorm * 0.28, 0.0, 1.0);
            vec3 cloudCol = mix(cloudDark, cloudLit, shadeVal) + uSunColor * silverRim;

            // Localized sheet-lightning glow inside storm clouds
            if (uLightning > 0.01) {
              float boltSpot = pow(max(dot(dir, normalize(uLightningDir)), 0.0), 5.0);
              cloudCol += vec3(0.68, 0.82, 1.0) * uLightning * (0.28 + boltSpot * 1.15);
            }

            col = mix(col, cloudCol, density);
          }

          // Subtle sheet-lightning horizon flash during squalls
          col += vec3(0.55, 0.72, 0.96) * uLightning * 0.14;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(12500, 32, 20), this.skyDomeMat);
    this.scene.add(this.skyDome);

    // Orbital Sun & Moon reference anchors (sun rendered smoothly via Mie shader above)
    this.sunDisc = new THREE.Object3D();
    this.scene.add(this.sunDisc);

    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(140, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xe2eefc, fog: false })
    );
    this.scene.add(this.moonDisc);

    // Night Starfield Dome
    const starCount = 700;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = hash2D(i * 3.1, 7.2) * Math.PI * 2;
      const phi = Math.acos(0.08 + hash2D(2.9, i * 4.7) * 0.92);
      const r = 10500;
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({
        color: 0xf4f9ff,
        size: 38,
        transparent: true,
        opacity: 0,
        fog: false,
        depthWrite: false,
      })
    );
    this.scene.add(this.starField);
  }

  _buildOcean() {
    const oceanGeo = new THREE.PlaneGeometry(26000, 26000, 96, 96);
    oceanGeo.rotateX(-Math.PI / 2);
    this.oceanHeightTex = createOceanHeightTexture();

    this.oceanMat = new THREE.ShaderMaterial({
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uHeightMap: { value: this.oceanHeightTex },
        uSunDir: { value: new THREE.Vector3(0.5, 0.7, 0.4).normalize() },
        uSunColor: { value: new THREE.Color(0xfff4d6) },
        uShallowColor: { value: new THREE.Color(0x28b8b8) },
        uCoastalColor: { value: new THREE.Color(0x146c9e) },
        uDeepColor: { value: new THREE.Color(0x0a375c) },
        uSkyHorizon: { value: new THREE.Color(0xaadcf6) },
        uSkyTop: { value: new THREE.Color(0x2878cc) },
        uFogColor: { value: new THREE.Color(0xaadcf6) },
        uFogDensity: { value: 0.000135 },
        uDaylight: { value: 1.0 },
        uStorm: { value: 0.0 },
        uCloudCover: { value: 0.24 },
        uLightning: { value: 0.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uStorm;
        varying vec3 vWorldPos;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float camDist = length(cameraPosition - wp.xyz);
          // Fade vertex displacement gently in far distance so horizon line stays crisp & flat
          float distAtten = 1.0 - smoothstep(900.0, 4200.0, camDist);
          float amp = mix(0.18, 0.56, uStorm) * distAtten;
          float swell = sin(wp.x * 0.014 + uTime * 1.05) * cos(wp.z * 0.012 - uTime * 0.85) * amp;
          swell += sin((wp.x * 0.7 - wp.z * 0.8) * 0.024 + uTime * 1.45) * (amp * 0.38);
          wp.y += swell;
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform sampler2D uHeightMap;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform vec3 uShallowColor;
        uniform vec3 uCoastalColor;
        uniform vec3 uDeepColor;
        uniform vec3 uSkyHorizon;
        uniform vec3 uSkyTop;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uDaylight;
        uniform float uStorm;
        uniform float uCloudCover;
        uniform float uLightning;

        varying vec3 vWorldPos;

        // Organic non-periodic 2D value noise (eliminates parallel sine-wave Moire stripes!)
        float wHash(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.53);
          return fract(p.x * p.y);
        }

        float wNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
            mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        // Layered drifting organic ocean height field (2 octaves + fine detail faded by LOD)
        float waterHeight(vec2 p, float t, float detailWeight) {
          vec2 p1 = p * 0.022 + vec2(t * 0.24, t * 0.14);
          vec2 p2 = vec2(p.x * 0.036 - p.y * 0.028, p.x * 0.028 + p.y * 0.036) + vec2(-t * 0.19, t * 0.27);
          float h = wNoise(p1) * 0.62 + wNoise(p2) * 0.38;
          if (detailWeight > 0.02) {
            vec2 p3 = p * 0.095 + vec2(t * 0.42, -t * 0.36);
            h += (wNoise(p3) - 0.5) * 0.26 * detailWeight;
          }
          return h;
        }

        // Grazing-angle-safe analytical wave normal (zero aliasing or dark backfacing stripes!)
        vec3 computeWaveNormal(vec2 p, float t, float storm, float lodWeight) {
          float eps = mix(4.0, 0.85, lodWeight);
          float hC = waterHeight(p, t, lodWeight);
          float hX = waterHeight(p + vec2(eps, 0.0), t, lodWeight);
          float hZ = waterHeight(p + vec2(0.0, eps), t, lodWeight);
          float strength = mix(0.28, 0.58, storm) * lodWeight;
          vec3 n = normalize(vec3((hC - hX) / eps * strength * 12.0, 1.0, (hC - hZ) / eps * strength * 12.0));
          return n;
        }

        void main() {
          vec2 mapUV = (vWorldPos.xz + vec2(6100.0)) / 12200.0;
          float inside = step(0.0, mapUV.x) * step(mapUV.x, 1.0) * step(0.0, mapUV.y) * step(mapUV.y, 1.0);
          vec4 hSample = texture2D(uHeightMap, clamp(mapUV, 0.0, 1.0));
          float terrainH = mix(-22.0, hSample.r * 48.0 - 22.0, inside);
          float tropical = hSample.g * inside;
          float waterDepth = max(0.0, -terrainH);

          vec3 toCam = cameraPosition - vWorldPos;
          float camDist = length(toCam);
          vec3 V = toCam / max(camDist, 0.001);

          // Grazing-angle & distance LOD attenuation: flattens high-frequency ripples when looking
          // almost parallel to the water surface (V.y -> 0) so distant ocean looks silky & glassy!
          float grazingFade = smoothstep(0.025, 0.28, V.y);
          float distFade = 1.0 - smoothstep(450.0, 3400.0, camDist);
          float lodWeight = grazingFade * (0.18 + 0.82 * distFade);

          vec3 N = computeWaveNormal(vWorldPos.xz, uTime, uStorm, lodWeight);

          // Depth-driven coastal palette (vivid turquoise shallows -> rich cerulean -> deep pelagic)
          float shallowMask = 1.0 - smoothstep(0.0, 6.2 + tropical * 5.0, waterDepth);
          float coastalMask = 1.0 - smoothstep(3.5, 19.5, waterDepth);
          vec3 tropShallow = mix(uShallowColor, vec3(0.22, 0.88, 0.84) * (0.3 + 0.7 * uDaylight), tropical * 0.65);

          vec3 waterCol = mix(uDeepColor, uCoastalColor, coastalMask);
          waterCol = mix(waterCol, tropShallow, shallowMask * 0.88);

          // Subtle organic subsurface turquoise shimmer in sunlit wave crests
          float subCrest = wNoise(vWorldPos.xz * 0.018 + vec2(uTime * 0.2, -uTime * 0.15));
          waterCol += tropShallow * smoothstep(0.45, 0.9, subCrest) * (0.04 + shallowMask * 0.05) * uDaylight * grazingFade;

          // Horizon-stabilized Fresnel reflection (never flips into harsh stripes on wave back-slopes!)
          vec3 N_fresnel = normalize(mix(vec3(0.0, 1.0, 0.0), N, 0.42 * grazingFade));
          float ndotv = clamp(dot(N_fresnel, V), 0.02, 1.0);
          float fresnel = pow(1.0 - ndotv, 3.8);
          vec3 reflSky = mix(uSkyTop, uSkyHorizon, 0.45 + 0.55 * fresnel);
          vec3 col = mix(waterCol, reflSky, clamp(0.06 + fresnel * 0.52, 0.0, 0.58));

          // Tasteful, wave-broken sun/moon glint (smooth at grazing angles, diffused by clouds)
          vec3 L = normalize(uSunDir);
          vec3 H = normalize(L + V);
          float sparkleNoise = wNoise(vWorldPos.xz * 0.14 + vec2(uTime * 0.6, -uTime * 0.5));
          float specTight = pow(max(dot(N, H), 0.0), 190.0) * (0.35 + 0.65 * sparkleNoise) * (0.25 + 0.75 * grazingFade);
          float specBroad = pow(max(dot(N_fresnel, H), 0.0), 28.0) * 0.045;
          float sunVis = smoothstep(-0.08, 0.16, L.y) * (1.0 - uCloudCover * 0.72);
          col += uSunColor * (specTight * 0.32 + specBroad) * (0.25 + 0.75 * uDaylight) * sunVis;

          // Subtle organic offshore wind whitecaps during storms
          if (uStorm > 0.15 && lodWeight > 0.05) {
            float chop = wNoise(vWorldPos.xz * 0.045 + vec2(uTime * 0.55, uTime * 0.22));
            float whitecap = smoothstep(0.76, 0.92, chop) * uStorm * lodWeight;
            col = mix(col, vec3(0.76, 0.83, 0.89) * (0.35 + 0.65 * uDaylight), whitecap * 0.42);
          }

          // Subtle sheet-lightning sheen across dark storm ocean
          col += vec3(0.45, 0.62, 0.86) * uLightning * (0.07 + fresnel * 0.22);

          // Animated shoreline lapping surf & foam bands around every island & coral atoll
          if (inside > 0.5 && waterDepth < 4.4) {
            float waveNoise = (wNoise(vWorldPos.xz * 0.032 + vec2(uTime * 0.18, -uTime * 0.14)) - 0.5) * 1.1;
            float d = waterDepth + waveNoise * 0.45;
            float shoreRim = 1.0 - smoothstep(0.0, 0.95, d);
            float surfWave = sin(d * 3.6 - uTime * 2.0);
            float surfBand = smoothstep(0.55, 0.92, surfWave) * (1.0 - smoothstep(0.4, 3.6, waterDepth));
            float foam = clamp(shoreRim * 0.76 + surfBand * 0.48, 0.0, 0.86);
            vec3 foamCol = mix(vec3(0.42, 0.52, 0.64), vec3(0.92, 0.96, 0.99), uDaylight);
            foamCol = mix(foamCol, uSunColor, 0.14 * uDaylight);
            col = mix(col, foamCol, foam * (0.45 + 0.55 * distFade));
          }

          // Soft highlight roll-off so bright glints never clip harshly
          col = col / (vec3(1.0) + max(vec3(0.0), col - vec3(0.78)) * 0.85);

          // Analytical FogExp2 matching Three.js scene.fog
          float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * camDist * camDist);
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

    this.ocean = new THREE.Mesh(oceanGeo, this.oceanMat);
    this.ocean.position.y = 0;
    this.scene.add(this.ocean);
  }

  _buildTerrain() {
    const size = 12200;
    const segs = 184;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    const c2 = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      // Estimate local terrain slope for realistic rocky cliff faces
      const step = 36;
      const hx = getTerrainHeight(x + step, z);
      const hz = getTerrainHeight(x, z + step);
      const slope = Math.hypot(hx - y, hz - y) / step;

      const isMesaZone = Math.hypot(x + 2300, z + 2450) < 1650;
      const isAlpineZone = Math.hypot(x + 3650, z - 450) < 1550;
      const isAtollZone = Math.hypot(x + 550, z - 3650) < 1250;
      const isCityZone = Math.hypot(x - 3650, z - 950) < 1280;
      const isVolcZone = Math.hypot(x + 2100, z - 1750) < 920;

      const macroNoise = fbm(x * 0.0022 + 1.4, z * 0.0022 - 2.3);

      if (y < -2.4) {
        c.setHex(isAtollZone ? 0x1eb0c2 : 0x19536e);
      } else if (isAtollZone && y < 14) {
        // Sun-bleached tropical coral sand transitioning to lush lagoon grass
        c.setHex(0xf3e4ba);
        if (y > 4.2) c.lerp(c2.setHex(0x63a854), smoothstep(4.2, 10.5, y));
      } else if (isAlpineZone) {
        if (y < 3.5) {
          c.setHex(0x9ca7b0);
        } else {
          // Pine valley -> granite ridges -> bright alpine snow caps
          c.setHex(0x466d52);
          c.lerp(c2.setHex(0x7c8a96), smoothstep(14, 52, y));
          c.lerp(c2.setHex(0xf0f6fc), smoothstep(50, 95, y) * (1 - smoothstep(0.58, 1.05, slope)));
        }
      } else if (isVolcZone && y > 18) {
        // Dark volcanic basalt & ash slopes
        c.setHex(0x3f454d);
        c.lerp(c2.setHex(0x282c32), smoothstep(65, 160, y));
      } else if (isCityZone && y >= 2.8 && y < 26) {
        c.setHex(0x737f8c);
        c.lerp(c2.setHex(0x528d54), smoothstep(16, 25, y));
      } else if (y < 3.4) {
        // Wet shoreline sand -> warm dry beach
        c.setHex(0xc8b282).lerp(c2.setHex(0xead6a8), smoothstep(-0.8, 3.0, y));
      } else if (isMesaZone) {
        // Stratified red-rock canyon walls + warm sagebrush plateau
        const strata = 0.5 + 0.5 * Math.sin(y * 0.36 + macroNoise * 2.2);
        c.setHex(0xbd6e47).lerp(c2.setHex(0xd69362), strata * 0.65);
        if (y >= 88) {
          c.lerp(c2.setHex(0x8c9e59), smoothstep(88, 98, y));
        } else if (y < 34) {
          c.lerp(c2.setHex(0x759956), 1 - smoothstep(14, 34, y));
        }
      } else {
        // Lush sunlit coastal meadow -> deep hillside pines -> rocky ridges
        c.setHex(0x5da354).lerp(c2.setHex(0x478a4b), smoothstep(6, 46, y));
        c.lerp(c2.setHex(0x356c42), smoothstep(42, 102, y));
        c.lerp(c2.setHex(0x758089), smoothstep(105, 145, y));
        // Subtle warm golden meadow patches
        if (y > 4 && y < 38 && macroNoise > 0.08) {
          c.lerp(c2.setHex(0x7fb052), smoothstep(0.08, 0.52, macroNoise) * 0.45);
        }
      }

      // Blend exposed coastal granite rock onto steep cliffs
      if (y > 4 && !isMesaZone) {
        const rockBlend = smoothstep(0.38, 0.78, slope);
        c.lerp(c2.setHex(isVolcZone ? 0x3b4048 : 0x737d85), rockBlend * 0.82);
      }

      // Gentle mowed-lawn richness right around land runways
      const shade = 0.94 + macroNoise * 0.09 + hash2D(Math.floor(x * 0.04), Math.floor(z * 0.04)) * 0.06;
      colors[i * 3] = Math.min(1, Math.max(0, c.r * shade));
      colors[i * 3 + 1] = Math.min(1, Math.max(0, c.g * shade));
      colors[i * 3 + 2] = Math.min(1, Math.max(0, c.b * shade));
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const { map, bumpMap } = createTerrainDetailTextures();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 1.4,
      roughness: 0.91,
      metalness: 0.02,
      flatShading: false,
    });

    const terrainMesh = new THREE.Mesh(geo, mat);
    terrainMesh.receiveShadow = true;
    this.scene.add(terrainMesh);
  }

  /**
   * GPU-Instanced swaying grass & coastal wildflower clusters around every land runway,
   * taxiway verge, and village meadow (single draw call, zero FPS drop).
   */
  _buildRunwayGrass() {
    const tuftGeo = createGrassTuftGeometry();
    const grassMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });

    const uniforms = this.grassUniforms;
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = uniforms.uTime;
      shader.uniforms.uGrassWind = uniforms.uWind;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uGrassTime;
           uniform float uGrassWind;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float tipWeight = uv.y * uv.y;
           vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float wave = sin(uGrassTime * 2.1 + instOrigin.x * 0.085 + instOrigin.z * 0.072)
                      + 0.45 * cos(uGrassTime * 3.4 - instOrigin.x * 0.14);
           transformed.x += wave * uGrassWind * tipWeight;
           transformed.z += wave * uGrassWind * 0.55 * tipWeight;`
        );
    };

    const placements = [];
    const col = new THREE.Color();

    for (const rwy of RUNWAYS) {
      if (rwy.isCarrier) continue;
      const rad = (rwy.headingDeg * Math.PI) / 180;
      const fwdX = Math.sin(rad);
      const fwdZ = -Math.cos(rad);
      const rightX = Math.cos(rad);
      const rightZ = Math.sin(rad);

      const count = rwy.id === 'harbor' ? 1400 : rwy.id === 'city' ? 420 : 680;
      const spreadL = rwy.length * 0.65 + 150;
      const spreadW = rwy.width * 0.5 + 185;

      for (let i = 0; i < count; i++) {
        const s1 = hash2D(i * 1.73 + rwy.x * 0.01, rwy.z * 0.01 + 5.1);
        const s2 = hash2D(rwy.x * 0.02 + 9.4, i * 2.39 + rwy.z * 0.01);
        const s3 = hash2D(i * 4.11, rwy.x * 0.03 + 2.7);

        // Bias extra density close to runway verges where the player taxis & lands
        const along = (s1 * 2 - 1) * spreadL;
        const sideSign = s3 > 0.5 ? 1 : -1;
        const distOut = rwy.width * 0.5 + 5.5 + Math.pow(s2, 1.45) * spreadW;
        const across = sideSign * distOut;

        // Keep concrete hangar apron & taxiways at Harbor Field completely grass-free
        if (rwy.id === 'harbor' && across < -rwy.width * 0.5 - 2 && across > -96 && along > -220 && along < 175) {
          continue;
        }
        // Keep runway overrun clear
        if (Math.abs(along) < rwy.length * 0.5 + 16 && Math.abs(across) < rwy.width * 0.5 + 4.5) {
          continue;
        }

        const wx = rwy.x + fwdX * along + rightX * across;
        const wz = rwy.z + fwdZ * along + rightZ * across;
        const wy = getTerrainHeight(wx, wz);
        if (wy < 2.2) continue;
        if (rwy.id === 'alpine' && wy > 58) continue;

        const scaleH = 0.72 + hash2D(wx * 0.1, wz * 0.1) * 0.95;
        const scaleW = 0.85 + hash2D(wz * 0.13, wx * 0.07) * 0.8;
        const yaw = hash2D(wx * 0.21, wz * 0.17) * Math.PI * 2;

        // Biome-specific grass & wildflower tint
        const tintPick = hash2D(wx * 0.37, wz * 0.29);
        if (rwy.id === 'mesa') {
          col.setHex(tintPick > 0.55 ? 0x9aa656 : tintPick > 0.15 ? 0xb89f54 : 0xc97f4a);
        } else if (rwy.id === 'alpine') {
          col.setHex(tintPick > 0.45 ? 0x5c8056 : 0x7a9263);
        } else if (rwy.id === 'atoll') {
          col.setHex(tintPick > 0.4 ? 0x6cb556 : 0x8cc75e);
        } else if (tintPick > 0.945) {
          col.setHex(0xf3df7a); // coastal wildflower gold fleck
        } else if (tintPick > 0.91) {
          col.setHex(0xf2f4e8); // sea daisy white fleck
        } else {
          col.setHex(tintPick > 0.5 ? 0x559e49 : tintPick > 0.22 ? 0x6bb052 : 0x428444);
        }

        placements.push({ x: wx, y: wy - 0.06, z: wz, scaleW, scaleH, yaw, r: col.r, g: col.g, b: col.b });
      }
    }

    if (placements.length === 0) return;

    const inst = new THREE.InstancedMesh(tuftGeo, grassMat, placements.length);
    inst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const instCol = new THREE.Color();

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.yaw, 0);
      dummy.scale.set(p.scaleW, p.scaleH, p.scaleW);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      instCol.setRGB(p.r, p.g, p.b);
      inst.setColorAt(i, instCol);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    this.scene.add(inst);
  }

  _buildRunwaysAndAirports() {
    for (const rwy of RUNWAYS) {
      const group = new THREE.Group();
      group.position.set(rwy.x, rwy.elevation, rwy.z);
      group.rotation.y = -(rwy.headingDeg * Math.PI) / 180;

      // Runway deck surface
      const tex = createRunwayTexture(rwy);
      const rwyGeo = new THREE.BoxGeometry(rwy.width, 0.4, rwy.length);
      const rwyMat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: 0.82,
        metalness: 0.05,
      });
      this.runwayMaterials.push(rwyMat);
      const rwyMesh = new THREE.Mesh(rwyGeo, rwyMat);
      rwyMesh.position.y = -0.18;
      rwyMesh.receiveShadow = true;
      group.add(rwyMesh);

      // Soft weathered gravel/asphalt shoulder verges framing land runways
      if (!rwy.isCarrier) {
        const shoulderMat = new THREE.MeshStandardMaterial({
          color: rwy.id === 'mesa' ? 0x8f745c : rwy.id === 'atoll' ? 0xd9cb9e : 0x525a52,
          roughness: 0.96,
          metalness: 0.0,
        });
        const shoulder = new THREE.Mesh(
          new THREE.BoxGeometry(rwy.width + 9, 0.24, rwy.length + 22),
          shoulderMat
        );
        shoulder.position.y = -0.26;
        shoulder.receiveShadow = true;
        group.add(shoulder);
      }

      // Edge lights
      const lightGeo = new THREE.SphereGeometry(0.65, 6, 6);
      const whiteLightMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
      const greenLightMat = new THREE.MeshBasicMaterial({ color: 0x3cd070 });
      const redLightMat = new THREE.MeshBasicMaterial({ color: 0xf05d5e });

      const step = rwy.isCarrier ? 45 : 70;
      for (let z = -rwy.length * 0.48; z <= rwy.length * 0.48; z += step) {
        const isEnd = Math.abs(z) > rwy.length * 0.44;
        const mat = isEnd ? (z > 0 ? greenLightMat : redLightMat) : whiteLightMat;
        for (const side of [-1, 1]) {
          const bulb = new THREE.Mesh(lightGeo, mat);
          bulb.position.set(side * (rwy.width * 0.5 + 1.4), 0.65, z);
          group.add(bulb);
        }
      }

      if (rwy.isCarrier) {
        this._buildCarrierHull(group, rwy);
      } else {
        this._buildPapiLights(group, rwy);
        this._buildWindsock(group, rwy.width * 0.5 + 22, 0, rwy.length * 0.2);
      }

      if (rwy.id === 'harbor') {
        this._buildHarborStructures(group, rwy);
      } else if (rwy.id === 'lighthouse') {
        this._buildLighthouseStructures(group, rwy);
      } else if (rwy.id === 'mesa') {
        this._buildMesaStructures(group, rwy);
      } else if (rwy.id === 'city') {
        this._buildCityStructures(group, rwy);
      } else if (rwy.id === 'alpine') {
        this._buildAlpineStructures(group, rwy);
      } else if (rwy.id === 'atoll') {
        this._buildAtollStructures(group, rwy);
      }

      this.scene.add(group);
    }
  }

  _buildPapiLights(group, rwy) {
    // 4 PAPI approach lights on left side of primary landing threshold (+Z end in local runway coords)
    const papiLights = [];
    const baseZ = rwy.length * 0.34;
    const baseX = -(rwy.width * 0.5 + 11);

    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, 1.6), mat);
      box.position.set(baseX - i * 3.8, 1.0, baseZ);
      group.add(box);
      papiLights.push(mat);
    }

    // World position of PAPI aim point
    const rad = (rwy.headingDeg * Math.PI) / 180;
    const fwdX = Math.sin(rad);
    const fwdZ = -Math.cos(rad);
    this.papiSets.push({
      runway: rwy,
      aimX: rwy.x - fwdX * (rwy.length * 0.34),
      aimY: rwy.elevation,
      aimZ: rwy.z - fwdZ * (rwy.length * 0.34),
      fwdX,
      fwdZ,
      lights: papiLights,
    });
  }

  _buildWindsock(group, x, y, z) {
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.25, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xd9e2ec })
    );
    pole.position.set(x, y + 5, z);
    group.add(pole);

    const sockPivot = new THREE.Group();
    sockPivot.position.set(x, y + 9.5, z);

    const sock = new THREE.Mesh(
      new THREE.ConeGeometry(1.1, 5.2, 8, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xff6b35, side: THREE.DoubleSide })
    );
    sock.rotation.z = -Math.PI / 2;
    sock.position.x = 2.6;
    sockPivot.add(sock);
    group.add(sockPivot);

    this.animatedObjects.push((t) => {
      sockPivot.rotation.y = Math.sin(t * 1.4) * 0.22;
      sockPivot.rotation.z = Math.sin(t * 2.6) * 0.08;
    });
  }

  _buildHarborStructures(group) {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9aa5b1, roughness: 0.92 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf1f4f8, roughness: 0.68 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x1e354d, roughness: 0.55 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xc43b3b, roughness: 0.58, metalness: 0.15 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x9c2c2c, roughness: 0.6 });
    const doorMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.3 });
    const darkBayMat = new THREE.MeshStandardMaterial({ color: 0x111a24, roughness: 0.95 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x3b89b8,
      roughness: 0.14,
      metalness: 0.68,
    });
    const warmGlowMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.45 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.72 });

    // Paved Concrete Apron & Taxiways connecting hangars/terminal to Runway 09/27
    const apron = new THREE.Mesh(new THREE.BoxGeometry(58, 0.28, 360), concreteMat);
    apron.position.set(-56, -0.05, -20);
    apron.receiveShadow = true;
    group.add(apron);

    for (const tz of [-170, 85]) {
      const taxi = new THREE.Mesh(new THREE.BoxGeometry(36, 0.28, 22), concreteMat);
      taxi.position.set(-34, -0.05, tz);
      taxi.receiveShadow = true;
      group.add(taxi);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(36, 0.31, 0.9), yellowMat);
      stripe.position.set(-34, -0.04, tz);
      stripe.receiveShadow = true;
      group.add(stripe);
    }

    // ---- 1. TWO ARCHITECTURAL ARCHED AVIATION HANGARS ----
    const hangarSpecs = [
      { z: -130, label: 'HANGAR 01', openDoors: true },
      { z: -48, label: 'HANGAR 02', openDoors: false },
    ];

    for (const hs of hangarSpecs) {
      const hg = new THREE.Group();
      hg.position.set(-66, 0, hs.z);

      // Foundation concrete plinth
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(38, 1.0, 50), concreteMat);
      plinth.position.y = 0.5;
      hg.add(plinth);

      // Main hangar walls
      const mainBody = new THREE.Mesh(new THREE.BoxGeometry(34, 13, 46), wallMat);
      mainBody.position.set(-1, 7.2, 0);
      hg.add(mainBody);

      // Navy base wainscot trim stripe
      const wainscot = new THREE.Mesh(new THREE.BoxGeometry(34.6, 2.4, 46.6), trimMat);
      wainscot.position.set(-1, 2.1, 0);
      hg.add(wainscot);

      // Arched corrugated barrel roof + structural ribs
      const archRoof = new THREE.Mesh(
        new THREE.CylinderGeometry(17.6, 17.6, 48, 16, 1, false, 0, Math.PI),
        roofMat
      );
      archRoof.rotation.z = Math.PI / 2;
      archRoof.rotation.y = Math.PI / 2;
      archRoof.scale.set(1, 0.55, 1);
      archRoof.position.set(-1, 13.5, 0);
      hg.add(archRoof);

      for (let rz = -22; rz <= 22; rz += 8.8) {
        const rib = new THREE.Mesh(
          new THREE.TorusGeometry(17.7, 0.35, 6, 16, Math.PI),
          ribMat
        );
        rib.scale.set(1, 0.55, 1);
        rib.position.set(-1, 13.5, rz);
        hg.add(rib);
      }

      // Recessed runway-facing hangar bay door opening (+X face toward runway)
      const bayRecess = new THREE.Mesh(new THREE.BoxGeometry(1.2, 10.2, 32), darkBayMat);
      bayRecess.position.set(15.7, 6.0, 0);
      hg.add(bayRecess);

      // Sliding steel door panels
      const doorOffset = hs.openDoors ? 12.2 : 8.1;
      for (const side of [-1, 1]) {
        const panel = new THREE.Mesh(new THREE.BoxGeometry(0.6, 10.0, 15.8), doorMat);
        panel.position.set(16.3, 6.0, side * doorOffset);
        hg.add(panel);
      }

      // Hangar fascia signboard facing runway
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 3.6),
        new THREE.MeshBasicMaterial({ map: createSignTexture(hs.label) })
      );
      signMesh.rotation.y = Math.PI / 2;
      signMesh.position.set(16.6, 12.4, 0);
      hg.add(signMesh);

      // Rooftop turbine vents
      for (const vz of [-14, 0, 14]) {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 1.4, 8), metalMat);
        vent.position.set(-1, 23.4, vz);
        hg.add(vent);
      }

      // Side office annex with lit windows
      const annex = new THREE.Mesh(
        new THREE.BoxGeometry(10, 6.5, 18),
        new THREE.MeshStandardMaterial({ map: createWindowFacadeTexture(3, 1) })
      );
      annex.position.set(-19, 3.6, 10);
      hg.add(annex);

      group.add(hg);
      this._hangarSlots.push(hg);
    }

    // ---- 2. MODERN COASTAL TERMINAL BUILDING ----
    const term = new THREE.Group();
    term.position.set(-64, 0, 38);

    const facadeTex = createWindowFacadeTexture(6, 2, '#f1f5f9', '#3282b8');
    const termBody = new THREE.Mesh(
      new THREE.BoxGeometry(24, 11.5, 58),
      new THREE.MeshStandardMaterial({ map: facadeTex, roughness: 0.45 })
    );
    termBody.position.set(0, 6.0, 0);
    term.add(termBody);

    // Overhanging cantilevered aerodynamic terminal roof
    const termRoof = new THREE.Mesh(new THREE.BoxGeometry(30, 1.2, 64), trimMat);
    termRoof.position.set(1.5, 12.4, 0);
    termRoof.rotation.z = -0.05;
    term.add(termRoof);

    // Entrance canopy columns facing apron
    for (let cz = -24; cz <= 24; cz += 12) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 11.6, 8), metalMat);
      col.position.set(13.8, 5.8, cz);
      term.add(col);
    }

    // Rooftop Terminal Sign facing runway
    const termSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 4.2, 26),
      new THREE.MeshBasicMaterial({ map: createSignTexture('HARBOR FIELD · KHBF', '#12263a', '#fff8ea', '#f4b942') })
    );
    termSign.position.set(13.2, 15.0, 0);
    term.add(termSign);
    group.add(term);

    // ---- 3. SCULPTED AIR TRAFFIC CONTROL TOWER ----
    const tower = new THREE.Group();
    tower.position.set(-64, 0, 118);

    // Base operations building
    const opsBase = new THREE.Mesh(new THREE.BoxGeometry(20, 6.5, 20), wallMat);
    opsBase.position.y = 3.25;
    tower.add(opsBase);

    // Tapered octagonal concrete tower shaft
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 6.8, 22, 8), wallMat);
    shaft.position.y = 16.5;
    tower.add(shaft);

    // Recessed vertical glass stairwell strip facing runway
    const stairGlass = new THREE.Mesh(new THREE.BoxGeometry(1.4, 18, 2.2), glassMat);
    stairGlass.position.set(5.6, 16, 0);
    tower.add(stairGlass);

    // Cantilevered observation balcony deck + safety rail ring
    const balcony = new THREE.Mesh(new THREE.CylinderGeometry(9.6, 6.6, 2.2, 8), trimMat);
    balcony.position.y = 28.0;
    tower.add(balcony);

    const rail = new THREE.Mesh(new THREE.TorusGeometry(9.2, 0.22, 6, 8), metalMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.y = 30.2;
    tower.add(rail);

    // Angled panoramic tinted ATC cab (flared outward like real control towers!)
    const cab = new THREE.Mesh(new THREE.CylinderGeometry(9.8, 7.6, 6.4, 8), glassMat);
    cab.position.y = 32.2;
    tower.add(cab);

    // Warm interior ATC console glow visible inside glass cab
    const innerCore = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 4.8, 2.4, 8), warmGlowMat);
    innerCore.position.y = 30.8;
    tower.add(innerCore);

    // Overhanging sunshade roof cap + crimson rim
    const capLower = new THREE.Mesh(new THREE.CylinderGeometry(11.6, 10.2, 1.4, 8), roofMat);
    capLower.position.y = 36.0;
    tower.add(capLower);

    const capTop = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 9.5, 1.4, 8), wallMat);
    capTop.position.y = 37.3;
    tower.add(capTop);

    // Rotating airport beacon (green + white dual lens) & spinning radar lattice bar
    const radarMast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 5.2, 8), metalMat);
    radarMast.position.y = 40.4;
    tower.add(radarMast);

    const radarSpin = new THREE.Group();
    radarSpin.position.y = 42.6;
    const radarDish = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.8, 0.7), wallMat);
    radarSpin.add(radarDish);
    const radarRim = new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.35, 0.9), roofMat);
    radarRim.position.y = 0.85;
    radarSpin.add(radarRim);
    tower.add(radarSpin);

    const beaconPivot = new THREE.Group();
    beaconPivot.position.set(4.5, 38.6, 4.5);
    const greenLens = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), new THREE.MeshBasicMaterial({ color: 0x3cd070 }));
    greenLens.position.x = 0.8;
    beaconPivot.add(greenLens);
    const whiteLens = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    whiteLens.position.x = -0.8;
    beaconPivot.add(whiteLens);
    tower.add(beaconPivot);

    // Comms antennas
    for (const ax of [-4.5, -2.5]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, 7.5, 6), metalMat);
      ant.position.set(ax, 41.2, -3.5);
      tower.add(ant);
    }

    group.add(tower);
    this._atcTowerSlot = tower;

    // ---- 4. AVGAS FUEL DEPOT & PARKED FUEL TRUCK ----
    for (let i = 0; i < 2; i++) {
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 12, 12), wallMat);
      tank.rotation.z = Math.PI / 2;
      tank.position.set(-76, 3.2, -172 - i * 8);
      group.add(tank);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(2.86, 2.86, 2.2, 12), yellowMat);
      band.rotation.z = Math.PI / 2;
      band.position.set(-76, 3.2, -172 - i * 8);
      group.add(band);
    }

    // Parked yellow airport fuel truck on apron
    const truck = new THREE.Group();
    truck.position.set(-40, 0, -90);
    truck.rotation.y = 0.35;
    const cabMesh = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.6, 3.2), yellowMat);
    cabMesh.position.set(0, 1.8, 3.2);
    cabMesh.castShadow = true;
    truck.add(cabMesh);
    const tanker = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 6.2, 10), wallMat);
    tanker.rotation.x = Math.PI / 2;
    tanker.position.set(0, 2.1, -1.6);
    tanker.castShadow = true;
    truck.add(tanker);
    group.add(truck);

    // Two parked static charter GA planes on the apron tie-downs
    const parkedSpecs = [
      { x: -42, z: -14, rot: 1.35, color: 0x2b6cb0 },
      { x: -43, z: -148, rot: 1.72, color: 0xd97706 },
    ];
    for (const ps of parkedSpecs) {
      const pPlane = new THREE.Group();
      pPlane.position.set(ps.x, 1.15, ps.z);
      pPlane.rotation.y = ps.rot;
      const accentM = new THREE.MeshStandardMaterial({ color: ps.color, roughness: 0.42 });
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.72, 7.6, 8), wallMat);
      fuse.rotation.x = Math.PI / 2;
      fuse.castShadow = true;
      pPlane.add(fuse);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.5, 8), accentM);
      nose.rotation.x = -Math.PI / 2;
      nose.position.z = -4.55;
      pPlane.add(nose);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.22, 1.65), wallMat);
      wing.position.set(0, 0.65, -0.5);
      wing.castShadow = true;
      pPlane.add(wing);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(10.7, 0.24, 0.35), accentM);
      stripe.position.set(0, 0.66, 0.12);
      pPlane.add(stripe);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.1, 1.3), accentM);
      tail.position.set(0, 1.0, 3.2);
      tail.castShadow = true;
      pPlane.add(tail);
      const hStab = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.16, 0.9), wallMat);
      hStab.position.set(0, 0.25, 3.3);
      pPlane.add(hStab);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 2.1), glassMat);
      canopy.position.set(0, 0.42, -1.1);
      pPlane.add(canopy);
      group.add(pPlane);
    }

    this.animatedObjects.push((t) => {
      radarSpin.rotation.y = t * 1.45;
      beaconPivot.rotation.y = t * 2.8;
    });
  }

  _buildLighthouseStructures(group, rwy) {
    const lx = 58;
    const lz = -165;
    const ly = getRunwayLocalTerrainY(rwy, lx, lz);
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x76818c, roughness: 0.92 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f7f9, roughness: 0.66 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc93b3f, roughness: 0.58 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.48, metalness: 0.58 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5838, roughness: 0.88 });
    const darkTimberMat = new THREE.MeshStandardMaterial({ color: 0x4b3623, roughness: 0.92 });

    // Solid granite coastal masonry headland foundation extending cleanly into the hillside (never floats!)
    const headlandPlinth = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 16.5, 14, 10), stoneMat);
    headlandPlinth.position.set(lx, ly - 5.5, lz);
    headlandPlinth.castShadow = true;
    headlandPlinth.receiveShadow = true;
    group.add(headlandPlinth);

    const lhProcedural = [];
    // Octagonal stone masonry foundation base
    const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(8.2, 9.6, 5.5, 8), stoneMat);
    basePlinth.position.set(lx, ly + 2.5, lz);
    basePlinth.castShadow = true;
    group.add(basePlinth);
    lhProcedural.push(basePlinth);

    // Classic tapered red & white striped lighthouse shaft
    for (let i = 0; i < 6; i++) {
      const rBot = 7.2 - i * 0.62;
      const rTop = 7.2 - (i + 1) * 0.62;
      const seg = new THREE.Mesh(
        new THREE.CylinderGeometry(rTop, rBot, 6.8, 16),
        i % 2 === 0 ? whiteMat : redMat
      );
      seg.position.set(lx, ly + 8.2 + i * 6.8, lz);
      seg.castShadow = true;
      group.add(seg);
      lhProcedural.push(seg);
    }

    // Cantilevered iron gallery deck & guardrail ring
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.1, 1.6, 16), ironMat);
    gallery.position.set(lx, ly + 46.2, lz);
    group.add(gallery);
    lhProcedural.push(gallery);

    const railRing = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.2, 6, 16), ironMat);
    railRing.rotation.x = Math.PI / 2;
    railRing.position.set(lx, ly + 48.2, lz);
    group.add(railRing);
    lhProcedural.push(railRing);

    // Glazed lantern room + cupola dome
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(3.7, 3.7, 5.4, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    lantern.position.set(lx, ly + 49.6, lz);
    group.add(lantern);
    lhProcedural.push(lantern);

    const dome = new THREE.Mesh(new THREE.SphereGeometry(4.1, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), redMat);
    dome.position.set(lx, ly + 52.2, lz);
    group.add(dome);
    lhProcedural.push(dome);

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.28, 4.2, 8), ironMat);
    spire.position.set(lx, ly + 57.5, lz);
    group.add(spire);
    lhProcedural.push(spire);

    this._lighthouseSlot = { group, proceduralParts: lhProcedural, lx, ly, lz };

    // Soft gradient volumetric Fresnel light beams (subtle in daytime, dramatic at sunset/night/storm!)
    const beamPivot = new THREE.Group();
    beamPivot.position.set(lx, ly + 48.2, lz);
    this.lighthouseBeamMat = new THREE.MeshBasicMaterial({
      map: createLighthouseBeamTexture(),
      color: 0xfff2ba,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const dir of [-1, 1]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(18, 175, 16, 1, true), this.lighthouseBeamMat);
      cone.rotation.z = -dir * (Math.PI / 2);
      cone.position.x = -dir * 87.5;
      beamPivot.add(cone);
    }
    group.add(beamPivot);

    this.animatedObjects.push((t) => {
      beamPivot.rotation.y = t * 0.78;
    });

    // Grounded Lighthouse Keeper's Cottage with stone plinth, framed windows, porch & gabled roof
    const cx = lx - 22;
    const cz = lz + 20;
    const cy = getRunwayLocalTerrainY(rwy, cx, cz);
    const cottage = new THREE.Group();
    cottage.position.set(cx, cy, cz);

    const cPlinth = new THREE.Mesh(new THREE.BoxGeometry(17.5, 6.0, 23.5), stoneMat);
    cPlinth.position.y = -2.2;
    cPlinth.receiveShadow = true;
    cottage.add(cPlinth);

    const cottageFacade = createWindowFacadeTexture(3, 1, '#f4f1ea', '#2d5c7f');
    const walls = new THREE.Mesh(
      new THREE.BoxGeometry(16, 7.6, 22),
      new THREE.MeshStandardMaterial({ map: cottageFacade, roughness: 0.72 })
    );
    walls.position.y = 4.4;
    walls.castShadow = true;
    walls.receiveShadow = true;
    cottage.add(walls);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-9.6, 0);
    roofShape.lineTo(0, 6.0);
    roofShape.lineTo(9.6, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 24.4, bevelEnabled: false });
    roofGeo.translate(0, 0, -12.2);
    const pitchedRoof = new THREE.Mesh(roofGeo, redMat);
    pitchedRoof.position.y = 8.1;
    pitchedRoof.castShadow = true;
    cottage.add(pitchedRoof);

    const chimney = new THREE.Mesh(new THREE.BoxGeometry(2.2, 5.5, 2.2), stoneMat);
    chimney.position.set(4.2, 12.0, -5);
    chimney.castShadow = true;
    cottage.add(chimney);
    group.add(cottage);

    // Grounded Coastal Charter Hangar / Boathouse with gabled roof & apron pad
    const bhX = -46;
    const bhZ = 40;
    const bhY = getRunwayLocalTerrainY(rwy, bhX, bhZ);
    const boathouse = new THREE.Group();
    boathouse.position.set(bhX, bhY, bhZ);

    const bhPlinth = new THREE.Mesh(new THREE.BoxGeometry(24, 5.0, 32), stoneMat);
    bhPlinth.position.y = -2.1;
    bhPlinth.receiveShadow = true;
    boathouse.add(bhPlinth);

    const bhBody = new THREE.Mesh(new THREE.BoxGeometry(22, 8.6, 30), whiteMat);
    bhBody.position.y = 4.5;
    bhBody.castShadow = true;
    bhBody.receiveShadow = true;
    boathouse.add(bhBody);

    const bhRoofShape = new THREE.Shape();
    bhRoofShape.moveTo(-12.4, 0);
    bhRoofShape.lineTo(0, 6.2);
    bhRoofShape.lineTo(12.4, 0);
    bhRoofShape.closePath();
    const bhRoofGeo = new THREE.ExtrudeGeometry(bhRoofShape, { depth: 32, bevelEnabled: false });
    bhRoofGeo.translate(0, 0, -16);
    const bhRoof = new THREE.Mesh(bhRoofGeo, redMat);
    bhRoof.position.y = 8.7;
    bhRoof.castShadow = true;
    boathouse.add(bhRoof);

    const bhDoor = new THREE.Mesh(new THREE.BoxGeometry(0.6, 6.4, 16), ironMat);
    bhDoor.position.set(11.1, 3.4, 0);
    boathouse.add(bhDoor);
    group.add(boathouse);

    // Properly grounded Wooden Coastal Jetty extending right into the bay at water level!
    const pierDeckY = 1.6 - rwy.elevation;
    const pierGroup = new THREE.Group();
    pierGroup.position.set(-145, pierDeckY, 165);
    const pierDeck = new THREE.Mesh(new THREE.BoxGeometry(46, 0.75, 8.5), woodMat);
    pierDeck.castShadow = true;
    pierDeck.receiveShadow = true;
    pierGroup.add(pierDeck);
    for (let px = -20; px <= 20; px += 10) {
      for (const pz of [-3.4, 3.4]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 12, 7), darkTimberMat);
        piling.position.set(px, -4.6, pz);
        pierGroup.add(piling);
      }
    }
    group.add(pierGroup);
  }

  _buildMesaStructures(group) {
    const adobeMat = new THREE.MeshStandardMaterial({ color: 0xc98a5b, roughness: 0.86 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x7a5033, roughness: 0.9 });
    const steelRoofMat = new THREE.MeshStandardMaterial({ color: 0x52606d, roughness: 0.55, metalness: 0.35 });
    const darkBayMat = new THREE.MeshStandardMaterial({ color: 0x1a222b, roughness: 0.9 });
    const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.18, metalness: 0.7 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.65 });

    // Frontier Bush-Pilot Hangar with overhanging corrugated roof
    const outpost = new THREE.Group();
    outpost.position.set(52, 0, -42);

    const body = new THREE.Mesh(new THREE.BoxGeometry(28, 11, 42), adobeMat);
    body.position.y = 5.5;
    outpost.add(body);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(33, 1.2, 46), steelRoofMat);
    roof.position.set(-1.5, 11.8, 0);
    roof.rotation.z = 0.08;
    outpost.add(roof);

    const bay = new THREE.Mesh(new THREE.BoxGeometry(0.8, 8.5, 24), darkBayMat);
    bay.position.set(-14.1, 4.25, 0);
    outpost.add(bay);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 3.6),
      new THREE.MeshBasicMaterial({ map: createSignTexture('MESA OUTPOST · KCMS', '#4a2c1a', '#fff4e0', '#f4b942') })
    );
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(-14.2, 9.8, 0);
    outpost.add(sign);
    group.add(outpost);

    // Classic Wooden Water Tower on 4 stilts
    const wt = new THREE.Group();
    wt.position.set(54, 0, 2);
    for (const sx of [-3.2, 3.2]) {
      for (const sz of [-3.2, 3.2]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 14, 6), timberMat);
        leg.position.set(sx, 7, sz);
        wt.add(leg);
      }
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 7.5, 12), timberMat);
    tank.position.y = 17.5;
    wt.add(tank);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(5.8, 3.8, 12), steelRoofMat);
    cap.position.y = 23.1;
    wt.add(cap);
    group.add(wt);

    // Solar Panel Array angled to the sun
    for (let i = 0; i < 3; i++) {
      const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 2.5, 6), metalMat);
      stand.position.set(52, 1.25, 22 + i * 8);
      group.add(stand);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.2, 4.8), solarMat);
      panel.position.set(52, 2.8, 22 + i * 8);
      panel.rotation.z = -0.4;
      group.add(panel);
    }

    // Tall Steel Radio Tower with crossbars & blinking red beacon
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.2, 38, 4), metalMat);
    mast.position.set(54, 19, 54);
    group.add(mast);

    for (const my of [16, 26, 34]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(5.5 - my * 0.08, 0.4, 0.4), metalMat);
      bar.position.set(54, my, 54);
      group.add(bar);
    }

    const beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.25, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff4d4f })
    );
    beacon.position.set(54, 38.8, 54);
    group.add(beacon);

    this.animatedObjects.push((t) => {
      beacon.visible = Math.sin(t * 4.5) > -0.2;
    });
  }

  /**
   * Port Sol City: Downtown glass skyscrapers with lit windows, suspension bridge & modern terminal!
   */
  _buildCityStructures(group) {
    const skyTex = createWindowFacadeTexture(5, 8, '#cbd8e6', '#3a9ad9');
    const warmSkyTex = createWindowFacadeTexture(4, 7, '#dfd5c5', '#f4b942');
    const towerMat1 = new THREE.MeshStandardMaterial({ map: skyTex, roughness: 0.42, metalness: 0.14 });
    const towerMat2 = new THREE.MeshStandardMaterial({ map: warmSkyTex, roughness: 0.45, metalness: 0.12 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 });
    const bridgeRedMat = new THREE.MeshStandardMaterial({ color: 0xc93b3b, roughness: 0.5 });
    const beaconRedMat = new THREE.MeshBasicMaterial({ color: 0xff4d4f });

    // Modern City Airport Terminal beside runway
    const term = new THREE.Mesh(
      new THREE.BoxGeometry(28, 12, 74),
      new THREE.MeshStandardMaterial({ map: createWindowFacadeTexture(7, 2, '#eef4f8', '#2a85b8') })
    );
    term.position.set(-64, 6, 15);
    group.add(term);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(28, 4.4),
      new THREE.MeshBasicMaterial({ map: createSignTexture('PORT SOL INTL · KPSC', '#0f2236', '#fff8ea', '#55ccf2') })
    );
    sign.rotation.y = Math.PI / 2;
    sign.position.set(-49.6, 11.2, 15);
    group.add(sign);

    // Downtown Skyscraper District positioned inland (+X / -X well clear of runway approaches!)
    const buildings = [
      [-155, -180, 34, 92, 34, 1],
      [-195, -110, 40, 138, 36, 2],
      [-145, -50, 30, 74, 32, 1],
      [-210, 20, 42, 165, 40, 2], // Tallest landmark skyscraper with spire!
      [-155, 80, 32, 86, 30, 1],
      [-205, 145, 38, 118, 34, 1],
      [-265, -140, 36, 108, 36, 2],
      [-270, -40, 44, 148, 38, 1],
      [-260, 70, 36, 98, 36, 2],
      [-130, 165, 28, 62, 28, 1],
      [-320, 10, 40, 112, 40, 1],
      [-310, -100, 34, 84, 34, 2],
      [-325, 115, 34, 78, 34, 1],
      [-185, -245, 32, 68, 32, 2],
    ];

    buildings.forEach(([bx, bz, bw, bh, bd, type], idx) => {
      const procParts = [];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), type === 1 ? towerMat1 : towerMat2);
      mesh.position.set(bx, bh * 0.5, bz);
      group.add(mesh);
      procParts.push(mesh);

      // Rooftop mechanical crown + red aviation obstruction light on tall towers
      const crown = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.65, 4.5, bd * 0.65), concreteMat);
      crown.position.set(bx, bh + 2.2, bz);
      group.add(crown);
      procParts.push(crown);

      if (bh > 110) {
        const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 1.4, 24, 6), concreteMat);
        spire.position.set(bx, bh + 15, bz);
        group.add(spire);
        procParts.push(spire);
        const light = new THREE.Mesh(new THREE.SphereGeometry(1.5, 6, 6), beaconRedMat);
        light.position.set(bx, bh + 27.5, bz);
        group.add(light);
        if (idx === 3) {
          this.animatedObjects.push((t) => {
            light.visible = Math.sin(t * 4.0) > -0.2;
          });
        }
      }
      this._cityTowerSlots.push({ group, proceduralParts: procParts, bx, bz, bw, bh, bd });
    });

    // Iconic Red Suspension Bridge spanning the bay with sweeping catenary cables & concrete piers!
    const bridge = new THREE.Group();
    bridge.position.set(160, 14, -40);
    const cableMat = new THREE.MeshStandardMaterial({ color: 0xb83333, roughness: 0.45, metalness: 0.3 });
    const suspenderMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.4, metalness: 0.55 });
    const roadMat = new THREE.MeshStandardMaterial({ color: 0x38424d, roughness: 0.85 });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 2.4, 480), roadMat);
    deck.castShadow = true;
    deck.receiveShadow = true;
    bridge.add(deck);

    // Red deck side trusses
    for (const sx of [-9.2, 9.2]) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(0.8, 3.4, 480), bridgeRedMat);
      truss.position.set(sx, 0.6, 0);
      bridge.add(truss);
    }

    // Twin Art-Deco red steel towers with double cross-bracing & submerged concrete piers
    for (const tz of [-115, 115]) {
      const pierBase = new THREE.Mesh(new THREE.BoxGeometry(26, 26, 14), concreteMat);
      pierBase.position.set(0, -18, tz);
      bridge.add(pierBase);

      for (const sx of [-9, 9]) {
        const pylon = new THREE.Mesh(new THREE.BoxGeometry(3.4, 72, 4.0), bridgeRedMat);
        pylon.position.set(sx, 22, tz);
        pylon.castShadow = true;
        bridge.add(pylon);
      }
      for (const cy of [28, 44, 56]) {
        const cross = new THREE.Mesh(new THREE.BoxGeometry(20, 3.2, 3.2), bridgeRedMat);
        cross.position.set(0, cy, tz);
        bridge.add(cross);
      }
      const towerLight = new THREE.Mesh(new THREE.SphereGeometry(1.4, 6, 6), beaconRedMat);
      towerLight.position.set(0, 59, tz);
      bridge.add(towerLight);
    }

    // Sweeping catenary main cables & vertical suspender rods on both sides of the bridge
    for (const sx of [-9, 9]) {
      const mainCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, 2, -238),
        new THREE.Vector3(sx, 26, -175),
        new THREE.Vector3(sx, 56, -115),
        new THREE.Vector3(sx, 24, -55),
        new THREE.Vector3(sx, 11, 0),
        new THREE.Vector3(sx, 24, 55),
        new THREE.Vector3(sx, 56, 115),
        new THREE.Vector3(sx, 26, 175),
        new THREE.Vector3(sx, 2, 238),
      ]);
      const mainCable = new THREE.Mesh(new THREE.TubeGeometry(mainCurve, 44, 0.72, 6, false), cableMat);
      bridge.add(mainCable);

      // Vertical suspender cables linking catenary down to deck
      for (let z = -210; z <= 210; z += 22) {
        if (Math.abs(Math.abs(z) - 115) < 12) continue;
        const u = (z + 238) / 476;
        const pt = mainCurve.getPoint(Math.max(0.01, Math.min(0.99, u)));
        const h = Math.max(2, pt.y - 1);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, h, 4), suspenderMat);
        rod.position.set(sx, 1 + h * 0.5, z);
        bridge.add(rod);
      }
    }
    group.add(bridge);
  }

  /**
   * Frostpeak Alpine: Cozy glowing timber ski lodge, snow roofs & mountain lift towers!
   */
  _buildAlpineStructures(group) {
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 });
    const snowRoofMat = new THREE.MeshStandardMaterial({ color: 0xf1f7fc, roughness: 0.72 });
    const warmWinMat = new THREE.MeshBasicMaterial({ color: 0xffd27d });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5, metalness: 0.5 });

    // Grand Alpine Ski Lodge & Relief Base
    const lodge = new THREE.Group();
    lodge.position.set(52, 0, -35);

    const body = new THREE.Mesh(new THREE.BoxGeometry(26, 11, 44), timberMat);
    body.position.y = 5.5;
    lodge.add(body);

    const roofShape = new THREE.Shape();
    roofShape.moveTo(-16, 0);
    roofShape.lineTo(0, 10.5);
    roofShape.lineTo(16, 0);
    roofShape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 48, bevelEnabled: false });
    roofGeo.translate(0, 0, -24);
    const roof = new THREE.Mesh(roofGeo, snowRoofMat);
    roof.position.y = 10.8;
    lodge.add(roof);

    for (const wz of [-14, -5, 5, 14]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(26.6, 3.2, 4.2), warmWinMat);
      win.position.set(0, 5.2, wz);
      lodge.add(win);
    }

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 3.8),
      new THREE.MeshBasicMaterial({ map: createSignTexture('FROSTPEAK ALPINE · KFPA', '#1b2e42', '#f8fafc', '#55ccf2') })
    );
    sign.rotation.y = -Math.PI / 2;
    sign.position.set(-13.4, 9.5, 0);
    lodge.add(sign);
    group.add(lodge);

    // Ski-lift pylons climbing up the snowy slope
    for (let i = 0; i < 4; i++) {
      const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.75, 18, 6), metalMat);
      pylon.position.set(95 + i * 38, 9 + i * 11, 60 + i * 24);
      group.add(pylon);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(8, 0.6, 0.6), metalMat);
      bar.position.set(95 + i * 38, 17 + i * 11, 60 + i * 24);
      group.add(bar);
    }
  }

  /**
   * Coral Atoll Resort: Grounded over-water thatched bungalows on pilings, turquoise lagoon & curved-frond palm groves!
   */
  _buildAtollStructures(group, rwy) {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9c6e44, roughness: 0.85 });
    const pilingMat = new THREE.MeshStandardMaterial({ color: 0x5c3e24, roughness: 0.92 });
    const thatchMat = new THREE.MeshStandardMaterial({ color: 0xd9a85b, roughness: 0.92 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8eb, roughness: 0.65 });
    const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x8a6544, roughness: 0.9 });
    const palmFrondMat = new THREE.MeshStandardMaterial({ color: 0x2f8f46, roughness: 0.78 });
    const coconutMat = new THREE.MeshStandardMaterial({ color: 0x4f351e, roughness: 0.85 });
    const warmLanternMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });

    // Tropical beach terminal pavilion
    const pav = new THREE.Group();
    pav.position.set(-46, getRunwayLocalTerrainY(rwy, -46, -25), -25);
    const pavBody = new THREE.Mesh(
      new THREE.BoxGeometry(18, 6.5, 32),
      new THREE.MeshStandardMaterial({ map: createWindowFacadeTexture(4, 1, '#fff6e6', '#2a8599'), roughness: 0.68 })
    );
    pavBody.position.y = 3.25;
    pavBody.castShadow = true;
    pav.add(pavBody);
    const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(20, 6.5, 4), thatchMat);
    pavRoof.rotation.y = Math.PI / 4;
    pavRoof.scale.set(0.85, 1, 1.3);
    pavRoof.position.y = 9.5;
    pavRoof.castShadow = true;
    pav.add(pavRoof);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 3.6),
      new THREE.MeshBasicMaterial({ map: createSignTexture('CORAL ATOLL · KCAR', '#0d5c63', '#fff8eb', '#ffd466') })
    );
    sign.rotation.y = Math.PI / 2;
    sign.position.set(9.4, 5.2, 0);
    pav.add(sign);
    group.add(pav);

    // Over-water thatched resort bungalows stretching into the turquoise lagoon (with real wooden stilts!)
    const lagoonDeckY = 1.6 - rwy.elevation;
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(74, 0.65, 4.5), woodMat);
    walkway.position.set(78, lagoonDeckY, 30);
    walkway.castShadow = true;
    walkway.receiveShadow = true;
    group.add(walkway);

    for (let wx = 46; wx <= 112; wx += 11) {
      for (const wz of [28.2, 31.8]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.5, 6), pilingMat);
        post.position.set(wx, lagoonDeckY - 3.6, wz);
        group.add(post);
      }
    }

    for (let i = 0; i < 4; i++) {
      const bx = 56 + i * 20;
      const bz = i % 2 === 0 ? 18 : 42;
      const hut = new THREE.Group();
      hut.position.set(bx, lagoonDeckY + 0.3, bz);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.75, 10.8), woodMat);
      deck.castShadow = true;
      deck.receiveShadow = true;
      hut.add(deck);

      // 4 corner timber stilt pilings plunging down into the turquoise lagoon
      for (const sx of [-4.4, 4.4]) {
        for (const sz of [-4.4, 4.4]) {
          const stilt = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 8.5, 6), pilingMat);
          stilt.position.set(sx, -4.2, sz);
          hut.add(stilt);
        }
      }

      const room = new THREE.Mesh(new THREE.BoxGeometry(7.2, 4.4, 7.2), whiteMat);
      room.position.y = 2.5;
      room.castShadow = true;
      hut.add(room);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.4, 4.6, 8), thatchMat);
      roof.position.y = 6.9;
      roof.castShadow = true;
      hut.add(roof);

      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 6), warmLanternMat);
      lantern.position.set(0, 3.6, i % 2 === 0 ? 4.2 : -4.2);
      hut.add(lantern);

      group.add(hut);
    }

    // Lush curved-frond tropical palm groves lining the beach & coral atoll ring!
    for (let i = 0; i < 36; i++) {
      const side = i < 20 ? -1 : 1;
      const px =
        side < 0
          ? -52 - (i % 4) * 16 + Math.sin(i * 2.1) * 10
          : 44 + (i % 3) * 16 + Math.cos(i * 1.7) * 9;
      const pz = side < 0 ? -240 + i * 25 : -220 + (i - 20) * 26;
      const py = getRunwayLocalTerrainY(rwy, px, pz);
      if (py + rwy.elevation < 1.2) continue;
      // Keep bungalow walkway clear
      if (px > 36 && pz > 4 && pz < 58) continue;

      const palm = createCurvedPalmTree(i + 10, palmTrunkMat, palmFrondMat, coconutMat);
      palm.position.set(px, py - 0.15, pz);
      palm.scale.setScalar(0.85 + hash2D(i * 2.3, px) * 0.4);
      group.add(palm);
    }
  }

  _buildCarrierHull(group, rwy) {
    const hullMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.68, metalness: 0.3 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6, metalness: 0.4 });
    const keelMat = new THREE.MeshStandardMaterial({ color: 0x8f2d2d, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x2a6f97, roughness: 0.14, metalness: 0.72 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xf4b942, roughness: 0.45 });

    // Flared main hull + overhanging flight deck sponsons
    const upperHull = new THREE.Mesh(new THREE.BoxGeometry(rwy.width * 0.88, 9, rwy.length * 0.94), hullMat);
    upperHull.position.set(0, -4.8, 0);
    group.add(upperHull);

    const lowerHull = new THREE.Mesh(new THREE.BoxGeometry(rwy.width * 0.72, 7.5, rwy.length * 0.88), hullMat);
    lowerHull.position.set(0, -11.5, 4);
    group.add(lowerHull);

    // Tapered naval bow prow wedge pointing North (-Z)
    const bowShape = new THREE.Shape();
    bowShape.moveTo(-rwy.width * 0.36, 0);
    bowShape.lineTo(0, 34);
    bowShape.lineTo(rwy.width * 0.36, 0);
    bowShape.closePath();
    const bowGeo = new THREE.ExtrudeGeometry(bowShape, { depth: 15, bevelEnabled: false });
    bowGeo.rotateX(-Math.PI / 2);
    const bow = new THREE.Mesh(bowGeo, hullMat);
    bow.position.set(0, -14.8, -rwy.length * 0.44);
    group.add(bow);

    // Red waterline keel
    const keel = new THREE.Mesh(new THREE.BoxGeometry(rwy.width * 0.7, 3.4, rwy.length * 0.9), keelMat);
    keel.position.set(0, -14.6, 0);
    group.add(keel);

    // Perimeter catwalk galleries & white life-raft pods
    for (const side of [-1, 1]) {
      const catwalk = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, rwy.length * 0.9), darkSteelMat);
      catwalk.position.set(side * (rwy.width * 0.5 + 1.1), -0.8, 0);
      group.add(catwalk);

      for (let pz = -110; pz <= 110; pz += 55) {
        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.2, 8), whiteMat);
        pod.rotation.x = Math.PI / 2;
        pod.position.set(side * (rwy.width * 0.5 + 2.1), -0.2, pz);
        group.add(pod);
      }
    }

    // Port-side Optical Landing System ("Meatball" Fresnel Lens Box)
    const olsBox = new THREE.Mesh(new THREE.BoxGeometry(3.6, 3.2, 1.4), darkSteelMat);
    olsBox.position.set(-(rwy.width * 0.5 + 2.8), 2.2, 55);
    group.add(olsBox);
    const meatball = new THREE.Mesh(new THREE.SphereGeometry(0.85, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffbe0b }));
    meatball.position.set(-(rwy.width * 0.5 + 2.8), 2.2, 55.8);
    group.add(meatball);

    // Multi-Tier Carrier Island Superstructure on starboard (+X) edge
    const island = new THREE.Group();
    island.position.set(rwy.width * 0.5 + 2.2, 0, 14);

    const lowerTier = new THREE.Mesh(new THREE.BoxGeometry(11.5, 14, 48), hullMat);
    lowerTier.position.set(0, 7, 0);
    island.add(lowerTier);

    const upperTier = new THREE.Mesh(new THREE.BoxGeometry(9.6, 10, 32), hullMat);
    upperTier.position.set(0, 18.5, -2);
    island.add(upperTier);

    // Navigation bridge panoramic windows
    const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(11.4, 3.2, 15), glassMat);
    bridgeWin.position.set(-0.4, 15.5, -10);
    island.add(bridgeWin);

    // Elevated Pri-Fly control glass overlooking flight deck
    const priFly = new THREE.Mesh(new THREE.BoxGeometry(10.8, 3.0, 12), glassMat);
    priFly.position.set(-1.1, 21.8, -6);
    island.add(priFly);

    // Hull number "07" sign plaque on island
    const hullNum = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 6),
      new THREE.MeshBasicMaterial({ map: createSignTexture('07', '#374151', '#f8fafc', '#f4b942') })
    );
    hullNum.rotation.y = -Math.PI / 2;
    hullNum.position.set(-5.85, 9.5, -6);
    island.add(hullNum);

    // Phased-array radar panels
    const panel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 4.6, 0.6), darkSteelMat);
    panel.position.set(0, 19, -18.2);
    island.add(panel);

    // Tripod radar mast + rotating air-search dish + top warning light
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.5, 20, 6), darkSteelMat);
    mast.position.set(0, 33, 4);
    island.add(mast);

    const crossYard = new THREE.Mesh(new THREE.BoxGeometry(11, 0.6, 0.6), darkSteelMat);
    crossYard.position.set(0, 37, 4);
    island.add(crossYard);

    const dish = new THREE.Mesh(new THREE.BoxGeometry(9.5, 2.4, 0.9), whiteMat);
    dish.position.set(0, 42.5, 4);
    island.add(dish);

    const topLight = new THREE.Mesh(new THREE.SphereGeometry(0.75, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff4d4f }));
    topLight.position.set(0, 44.5, 4);
    island.add(topLight);

    // Small yellow deck tractor parked beside island
    const mule = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 4.4), yellowMat);
    mule.position.set(-7.6, 0.8, 22);
    island.add(mule);

    group.add(island);

    this.animatedObjects.push((t) => {
      dish.rotation.y = t * 1.75;
    });
  }

  _buildFoliageAndBoats() {
    // Lush clustered biome pine groves (organic FBM forest patches across Harbor, Lighthouse, Mesa & Frostpeak!)
    const treePositions = [];
    for (let i = 0; i < 3400; i++) {
      const rx = (hash2D(i * 1.73, 9.31) - 0.5) * 9400;
      const rz = (hash2D(4.17, i * 2.39) - 0.5) * 8800;
      const h = getTerrainHeight(rx, rz);
      if (h < 5.0 || h > 95) continue;

      // Skip tropical Coral Atoll (uses palms) & urban Port Sol downtown core
      if (Math.hypot(rx + 550, rz - 3650) < 1250) continue;
      if (Math.hypot(rx - 3650, rz - 950) < 880) continue;

      // Organic woodland grove clustering so hills have real forest canopies & open sunlit meadows
      const grove = fbm(rx * 0.0024 + 5.2, rz * 0.0024 - 3.7);
      if (grove < -0.14) continue;

      // Ensure generous clearance from all runways & approach corridors
      let tooClose = false;
      for (const rwy of RUNWAYS) {
        const dist = Math.hypot(rx - rwy.x, rz - rwy.z);
        if (dist < rwy.length * 0.56) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      treePositions.push({ x: rx, y: h - 0.3, z: rz, scale: 0.95 + hash2D(rx, rz) * 1.15 });
      if (treePositions.length >= 780) break;
    }

    if (treePositions.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.6, 0.9, 4, 5);
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4c35, roughness: 0.95 });
      const crownGeo = new THREE.ConeGeometry(4.2, 11.5, 6);
      const crownMat = new THREE.MeshStandardMaterial({ color: 0x2d6a4f, roughness: 0.85, flatShading: true });

      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
      const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
      const dummy = new THREE.Object3D();

      treePositions.forEach((tp, idx) => {
        dummy.position.set(tp.x, tp.y + 2 * tp.scale, tp.z);
        dummy.scale.setScalar(tp.scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(tp.x, tp.y + 8 * tp.scale, tp.z);
        dummy.updateMatrix();
        crowns.setMatrixAt(idx, dummy.matrix);
      });

      this.scene.add(trunks);
      this.scene.add(crowns);
      this._treeSlot = { treePositions, oldTrunks: trunks, oldCrowns: crowns };
    }

    // Instanced weathered coastal granite boulders & cliff rocks (1 draw call!)
    const rockSpots = [];
    for (let i = 0; i < 1200; i++) {
      const rx = (hash2D(i * 3.11, 2.71) - 0.5) * 9400;
      const rz = (hash2D(6.43, i * 1.97) - 0.5) * 8800;
      const h = getTerrainHeight(rx, rz);
      // Place along rocky shorelines, steep cliffs, and alpine/mesa ridges
      const step = 24;
      const slope = Math.hypot(getTerrainHeight(rx + step, rz) - h, getTerrainHeight(rx, rz + step) - h) / step;
      const isShore = h > 0.3 && h < 4.5 && hash2D(rx, rz) > 0.65;
      const isCliff = h > 8 && slope > 0.28;
      if (!isShore && !isCliff) continue;

      let tooClose = false;
      for (const rwy of RUNWAYS) {
        if (Math.hypot(rx - rwy.x, rz - rwy.z) < rwy.length * 0.52) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const isMesa = Math.hypot(rx + 2300, rz + 2450) < 1650;
      rockSpots.push({
        x: rx,
        y: h - 0.6,
        z: rz,
        sx: 3.5 + hash2D(i, 1.1) * 7.5,
        sy: 2.2 + hash2D(2.2, i) * 5.0,
        sz: 3.5 + hash2D(i * 1.5, 4.4) * 7.0,
        rot: hash2D(rx, rz) * Math.PI * 2,
        color: isMesa ? 0xa86442 : 0x6c757d,
      });
      if (rockSpots.length >= 260) break;
    }

    if (rockSpots.length > 0) {
      const rockGeo = new THREE.DodecahedronGeometry(1, 1);
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.93,
        metalness: 0.04,
        flatShading: true,
      });
      const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockSpots.length);
      rockInst.castShadow = true;
      rockInst.receiveShadow = true;
      const dummy = new THREE.Object3D();
      const rc = new THREE.Color();
      rockSpots.forEach((r, idx) => {
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(hash2D(idx, 7.1) * 0.5, r.rot, hash2D(3.3, idx) * 0.5);
        dummy.scale.set(r.sx, r.sy, r.sz);
        dummy.updateMatrix();
        rockInst.setMatrixAt(idx, dummy.matrix);
        rc.setHex(r.color).multiplyScalar(0.86 + hash2D(r.x, r.z) * 0.24);
        rockInst.setColorAt(idx, rc);
      });
      rockInst.instanceMatrix.needsUpdate = true;
      if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
      this.scene.add(rockInst);
    }

    // A few white sailboats scattered in Sunward Bay
    const boatSpots = [
      [850, -680],
      [1420, -1100],
      [620, 740],
      [1950, -320],
      [-780, 920],
    ];
    const hullMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.6 });
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xffd166, side: THREE.DoubleSide });

    boatSpots.forEach(([bx, bz], i) => {
      const boat = new THREE.Group();
      boat.position.set(bx, 0.4, bz);
      boat.rotation.y = i * 1.1;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(5.5, 2.2, 14), hullMat);
      boat.add(hull);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(4.5, 14, 3), sailMat);
      sail.position.set(0, 8.5, 0);
      boat.add(sail);
      this.scene.add(boat);
      this._boatSlots.push(boat);
      this.animatedObjects.push((t) => {
        boat.rotation.z = Math.sin(t * 1.3 + i) * 0.06;
        boat.position.y = 0.4 + Math.sin(t * 1.6 + i) * 0.25;
      });
    });
  }

  _buildCoastalVillagesAndRescue() {
    // Charming coastal harbor houses perched near Harbor Bay & Lighthouse Island
    const houseSpots = [
      { x: 520, z: 320, rot: 0.4, roof: 0xc94a3d },
      { x: 590, z: 270, rot: 0.1, roof: 0x2b6cb0 },
      { x: 460, z: 380, rot: -0.3, roof: 0xd97706 },
      { x: -490, z: 340, rot: 0.6, roof: 0xc94a3d },
      { x: -555, z: 290, rot: 0.2, roof: 0x2f855a },
      { x: 2150, z: -1780, rot: -0.5, roof: 0xc94a3d },
      { x: 2210, z: -1720, rot: 0.2, roof: 0x2b6cb0 },
    ];
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.78 });
    const glowWin = new THREE.MeshBasicMaterial({ color: 0xffe099 });

    for (const hs of houseSpots) {
      const y = getTerrainHeight(hs.x, hs.z);
      if (y < 2.2) continue;
      const g = new THREE.Group();
      g.position.set(hs.x, y, hs.z);
      g.rotation.y = hs.rot;

      const body = new THREE.Mesh(new THREE.BoxGeometry(11, 6.2, 9), wallMat);
      body.position.y = 3.1;
      g.add(body);

      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(8.5, 4.6, 4),
        new THREE.MeshStandardMaterial({ color: hs.roof, roughness: 0.7 })
      );
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 8.4;
      g.add(roof);

      const win = new THREE.Mesh(new THREE.BoxGeometry(11.3, 1.8, 2.4), glowWin);
      win.position.y = 3.4;
      g.add(win);
      this.scene.add(g);
      this._houseSlots.push({ group: g, roofColor: hs.roof });
    }

    // Stranded Fishing Trawler & Red Distress Flare (Chapter 4 Rescue Target!)
    const trawler = new THREE.Group();
    trawler.position.set(RESCUE_BOAT_POS.x, 0.8, RESCUE_BOAT_POS.z);
    const hull = new THREE.Mesh(
      new THREE.BoxGeometry(8.5, 4.2, 22),
      new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.7 })
    );
    hull.position.y = 1.6;
    trawler.add(hull);
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(6.2, 5.2, 7.5),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 })
    );
    cabin.position.set(0, 6.2, -2);
    trawler.add(cabin);
    const cabinGlow = new THREE.Mesh(new THREE.BoxGeometry(6.5, 1.8, 4.2), glowWin);
    cabinGlow.position.set(0, 6.8, -2);
    trawler.add(cabinGlow);
    this._trawlerSlot = { trawler, proceduralParts: [hull, cabin, cabinGlow] };

    // Tall pulsing crimson flare plume (toggled visible during rescue mission)
    this.rescueBeacon = new THREE.Group();
    const flareCol = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 5.5, 150, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff4d4f,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    flareCol.position.y = 80;
    this.rescueBeacon.add(flareCol);
    const flareOrb = new THREE.Mesh(
      new THREE.SphereGeometry(5.2, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff595e })
    );
    flareOrb.position.y = 22;
    this.rescueBeacon.add(flareOrb);
    this.rescueBeacon.visible = false;
    trawler.add(this.rescueBeacon);

    this.scene.add(trawler);
    this.animatedObjects.push((t) => {
      trawler.rotation.z = Math.sin(t * 1.4) * 0.08;
      trawler.position.y = 0.8 + Math.sin(t * 1.8) * 0.35;
      if (this.rescueBeacon.visible) {
        flareOrb.scale.setScalar(1 + Math.sin(t * 6) * 0.2);
      }
    });

    // ---- ANIMATED WILDFIRE & SMOKE PLUME ON HARBOR NORTH RIDGE (Chapter 6!) ----
    this.wildfireGroup = new THREE.Group();
    const fireY = getTerrainHeight(WILDFIRE_POS.x, WILDFIRE_POS.z);
    this.wildfireGroup.position.set(WILDFIRE_POS.x, fireY, WILDFIRE_POS.z);

    const flameMat1 = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
    const flameMat2 = new THREE.MeshBasicMaterial({ color: 0xffd166 });
    const flames = [];
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const r = 8 + (i % 3) * 14;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(7 + (i % 3) * 3, 22 + (i % 4) * 8, 6),
        i % 2 === 0 ? flameMat1 : flameMat2
      );
      cone.position.set(Math.cos(ang) * r, 10, Math.sin(ang) * r);
      this.wildfireGroup.add(cone);
      flames.push(cone);
    }
    const smokeCol = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 14, 240, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x2c333b,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    smokeCol.position.y = 125;
    this.wildfireGroup.add(smokeCol);
    this.wildfireGroup.visible = false;
    this.scene.add(this.wildfireGroup);

    // Subtle Volcanic Steam Plume rising over Southwest Volcano Crater
    const volcPlume = new THREE.Mesh(
      new THREE.CylinderGeometry(52, 18, 220, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xd9e2ec,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    volcPlume.position.set(VOLCANO_POS.x, VOLCANO_POS.y + 85, VOLCANO_POS.z);
    this.scene.add(volcPlume);

    this.animatedObjects.push((t) => {
      if (this.wildfireGroup.visible) {
        flames.forEach((f, idx) => {
          f.scale.y = 0.8 + Math.sin(t * 9 + idx * 1.4) * 0.28;
        });
      }
      volcPlume.rotation.y = t * 0.15;
    });
  }

  setWildfireLevel(level) {
    // 0 = off, 1 = half-extinguished, 2 = full blaze
    if (!this.wildfireGroup) return;
    this.wildfireGroup.visible = level > 0;
    this.wildfireGroup.scale.setScalar(level === 1 ? 0.55 : 1.0);
  }

  _buildClouds() {
    // Organic asymmetric cumulus banks (multi-lobe billowing formations, zero UFO symmetry!)
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    const pos = puffGeo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i);
      const t = smoothstep(-0.78, 0.72, ny);
      // Warm sunlit top crown -> cool sky-shadowed underside for soft volumetric depth
      cols[i * 3] = 0.72 + t * 0.28;
      cols[i * 3 + 1] = 0.77 + t * 0.23;
      cols[i * 3 + 2] = 0.86 + t * 0.14;
    }
    puffGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));

    this.cloudMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      vertexColors: true,
    });

    for (let i = 0; i < 40; i++) {
      const cloud = new THREE.Group();
      const cx = (hash2D(i * 3.7, 1.9) - 0.5) * 9800;
      const cz = (hash2D(8.2, i * 5.1) - 0.5) * 9800;
      const isHighDeck = i % 3 === 0;
      const cy = isHighDeck
        ? 560 + hash2D(i * 2.1, i * 4.4) * 260
        : 340 + hash2D(i * 2.1, i * 4.4) * 200;
      cloud.position.set(cx, cy, cz);
      cloud.rotation.y = hash2D(i * 6.3, 2.7) * Math.PI * 2;

      // Build an irregular wind-stretched cumulus cluster (8-12 overlapping puffs)
      const puffCount = 8 + Math.floor(hash2D(i, 7) * 5);
      const bankLen = 170 + hash2D(i * 1.9, 9.1) * 180;
      const bankWidth = 85 + hash2D(4.2, i * 2.3) * 95;

      for (let p = 0; p < puffCount; p++) {
        const puff = new THREE.Mesh(puffGeo, this.cloudMat);
        const along = (p / (puffCount - 1) - 0.5) * 2; // -1..+1 along wind axis
        const envelope = Math.max(0.32, 1 - along * along * 0.72);
        const hRand = hash2D(i * 13 + p * 3.1, p * 5.7);
        const isTower = Math.abs(along) < 0.45 && hRand > 0.48;

        const baseR = (30 + hash2D(i * 11 + p, p * 3) * 40) * envelope;
        const rx = baseR * (1.1 + hash2D(p * 2.1, i) * 0.55);
        const ry = baseR * (isTower ? 0.92 + hRand * 0.35 : 0.52 + hRand * 0.28);
        const rz = baseR * (0.95 + hash2D(i, p * 4.3) * 0.5);
        puff.scale.set(rx, ry, rz);

        const px = along * bankLen * 0.5 + (hash2D(i + p, 2) - 0.5) * 48;
        const py = isTower
          ? 14 + hash2D(p, i + 4) * 34
          : -6 + hash2D(p, i + 4) * 18;
        const pz = (hash2D(i * 2, p + 6) - 0.5) * bankWidth * envelope;
        puff.position.set(px, py, pz);
        cloud.add(puff);
      }

      const baseScale = 0.85 + hash2D(i * 5.4, 3.8) * 0.5;
      cloud.scale.setScalar(baseScale);
      this.scene.add(cloud);
      this.clouds.push({ mesh: cloud, baseScale, speed: 3.5 + hash2D(i, 12) * 4.5 });
    }
  }

  /**
   * GPU-driven slanted rain curtain (1,600 streaks recycled via vertex-shader mod() — zero CPU loop).
   */
  _buildRainSystem() {
    const dropCount = 1600;
    const positions = new Float32Array(dropCount * 6);
    const ends = new Float32Array(dropCount * 2); // 0 = head, 1 = tail
    const seeds = new Float32Array(dropCount * 2);

    for (let i = 0; i < dropCount; i++) {
      const x = (Math.random() - 0.5) * 210;
      const y = (Math.random() - 0.5) * 130;
      const z = (Math.random() - 0.5) * 210;
      const seed = Math.random();

      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z;

      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
      seeds[i * 2] = seed;
      seeds[i * 2 + 1] = seed;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.rainMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uSlant: { value: new THREE.Vector3(-4.5, -6.2, -2.0) },
        uColor: { value: new THREE.Color(0xcde2f5) },
        uOpacity: { value: 0.44 },
      },
      vertexShader: `
        attribute float aEnd;
        attribute float aSeed;
        uniform float uTime;
        uniform vec3 uSlant;
        varying float vAlpha;

        void main() {
          vec3 p = position;
          float speed = 58.0 + aSeed * 26.0;
          // Infinite vertical & lateral GPU wrap inside 210x130x210 volume around plane
          p.y = mod(p.y - uTime * speed + 65.0, 130.0) - 65.0;
          p.x = mod(p.x + uSlant.x * uTime * 2.2 + 105.0, 210.0) - 105.0;
          p.z = mod(p.z + uSlant.z * uTime * 2.2 + 105.0, 210.0) - 105.0;
          p += uSlant * aEnd * (0.75 + aSeed * 0.55);

          float radialFade = 1.0 - smoothstep(55.0, 105.0, length(p.xz));
          vAlpha = radialFade * (1.0 - aEnd * 0.55);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity * vAlpha);
        }
      `,
    });

    this.rainSystem = new THREE.LineSegments(geo, this.rainMat);
    this.rainSystem.frustumCulled = false;
    this.rainSystem.visible = false;
    this.scene.add(this.rainSystem);
  }

  /**
   * Subtle translucent airborne wind-slipstream streaks so crosswinds & storm gusts feel visible.
   */
  _buildWindStreaks() {
    const count = 130;
    const positions = new Float32Array(count * 6);
    const ends = new Float32Array(count * 2);
    const seeds = new Float32Array(count * 2);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 190;
      const y = (Math.random() - 0.5) * 85;
      const z = (Math.random() - 0.5) * 190;
      const seed = Math.random();
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x;
      positions[i * 6 + 4] = y;
      positions[i * 6 + 5] = z;
      ends[i * 2] = 0;
      ends[i * 2 + 1] = 1;
      seeds[i * 2] = seed;
      seeds[i * 2 + 1] = seed;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.windMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uWindDir: { value: new THREE.Vector3(1.0, -0.05, 0.35).normalize() },
        uOpacity: { value: 0.0 },
      },
      vertexShader: `
        attribute float aEnd;
        attribute float aSeed;
        uniform float uTime;
        uniform vec3 uWindDir;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 34.0 + aSeed * 18.0;
          p = mod(p + uWindDir * uTime * speed + vec3(95.0, 42.5, 95.0), vec3(190.0, 85.0, 190.0)) - vec3(95.0, 42.5, 95.0);
          p -= uWindDir * aEnd * (8.5 + aSeed * 7.5);
          float pulse = 0.5 + 0.5 * sin(uTime * 2.2 + aSeed * 18.0);
          float distFade = 1.0 - smoothstep(45.0, 95.0, length(p.xz));
          vAlpha = distFade * pulse * (1.0 - aEnd * 0.75);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          gl_FragColor = vec4(0.88, 0.94, 0.99, uOpacity * vAlpha);
        }
      `,
    });

    this.windSystem = new THREE.LineSegments(geo, this.windMat);
    this.windSystem.frustumCulled = false;
    this.windSystem.visible = false;
    this.scene.add(this.windSystem);
  }

  setEnvironment(timeOfDayHours, weather = 'clear', autoCycle = false) {
    this.targetTimeOfDay = ((timeOfDayHours % 24) + 24) % 24;
    this.timeOfDay = this.targetTimeOfDay;
    this.weather = weather;
    this.autoTimeCycle = autoCycle;
    this._applyEnvironment(0);
  }

  transitionEnvironment(timeOfDayHours, weather = 'clear', autoCycle = false) {
    this.targetTimeOfDay = ((timeOfDayHours % 24) + 24) % 24;
    this.weather = weather;
    this.autoTimeCycle = autoCycle;
  }

  setRescueFlareVisible(visible) {
    if (this.rescueBeacon) this.rescueBeacon.visible = Boolean(visible);
  }

  /**
   * Subtle glowing beacon pillar over destination airfield (replaces arcade hoops).
   */
  setDestinationBeacon(target) {
    while (this.markerGroup.children.length > 0) {
      this.markerGroup.remove(this.markerGroup.children[0]);
    }
    this.activeBeacon = null;
    if (!target || target.isRescue) return;

    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 4.5, 110, 10, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x3cd070,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    col.position.set(target.x, target.y + 55, target.z);
    this.markerGroup.add(col);
    this.activeBeacon = col;
  }

  getWeatherWind(elapsedTime) {
    if (this.weather === 'rain') {
      return {
        gustX: Math.sin(elapsedTime * 0.7) * 2.8 + Math.cos(elapsedTime * 1.9) * 1.2,
        gustZ: Math.cos(elapsedTime * 0.55) * 2.4,
        turbulence: 0.14,
      };
    }
    if (this.weather === 'cloudy') {
      return {
        gustX: Math.sin(elapsedTime * 0.4) * 0.9,
        gustZ: Math.cos(elapsedTime * 0.35) * 0.7,
        turbulence: 0.04,
      };
    }
    return { gustX: 0, gustZ: 0, turbulence: 0 };
  }

  getFormattedTime() {
    const totalMins = Math.floor(((this.timeOfDay % 24) + 24) % 24 * 60);
    const hh = String(Math.floor(totalMins / 60)).padStart(2, '0');
    const mm = String(totalMins % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  _applyEnvironment(dt) {
    if (this.autoTimeCycle && dt > 0) {
      // Gentle living sky: 24 in-game hours in ~8 minutes
      this.timeOfDay = (this.timeOfDay + dt * 0.05) % 24;
      this.targetTimeOfDay = this.timeOfDay;
    } else if (dt > 0) {
      // Smoothly transition toward mission target hour
      let diff = ((this.targetTimeOfDay - this.timeOfDay + 36) % 24) - 12;
      if (Math.abs(diff) > 0.02) {
        this.timeOfDay = (this.timeOfDay + Math.sign(diff) * Math.min(Math.abs(diff), dt * 2.4) + 24) % 24;
      }
    }

    // Sun orbital elevation angle: 6:00 sunrise (0), 12:00 zenith (+1), 18:00 sunset (0), 0:00 midnight (-1)
    const dayAngle = ((this.timeOfDay - 6) / 24) * Math.PI * 2;
    const sunElev = Math.sin(dayAngle);
    const sunHoriz = Math.cos(dayAngle);

    const sunDist = 7500;
    this.sunDisc.position.set(sunHoriz * sunDist * 0.75, sunElev * sunDist, -sunDist * 0.55);
    this.moonDisc.position.set(-sunHoriz * sunDist * 0.75, -sunElev * sunDist, sunDist * 0.55);
    this.moonDisc.visible = sunElev < 0.12 && this.weather !== 'rain';

    const daylight = smoothstep(-0.18, 0.25, sunElev);
    const sunsetFactor = Math.exp(-Math.pow((sunElev - 0.02) / 0.19, 2));
    this.nightFactor = 1 - daylight;

    // Sky gradient palette
    const topCol = new THREE.Color(0x050c1b).lerp(new THREE.Color(0x226ec4), daylight);
    const horizCol = new THREE.Color(0x0c1a30).lerp(new THREE.Color(0x9fd3f0), daylight);
    const sunsetTint = new THREE.Color(0xf07b42);
    horizCol.lerp(sunsetTint, sunsetFactor * 0.72);
    topCol.lerp(new THREE.Color(0x463a72), sunsetFactor * 0.42);

    // Weather mood adjustments
    const isRain = this.weather === 'rain';
    const isCloudy = this.weather === 'cloudy';
    const isMist = this.weather === 'mist';
    const cloudCover = isRain ? 0.9 : isCloudy ? 0.64 : isMist ? 0.48 : 0.24;
    const stormAmt = isRain ? 1.0 : 0.0;
    const mistAmt = isMist ? 1.0 : 0.0;

    if (isRain) {
      topCol.lerp(new THREE.Color(0x1f2d3c), 0.78);
      horizCol.lerp(new THREE.Color(0x405366), 0.78);
    } else if (isCloudy) {
      topCol.lerp(new THREE.Color(0x4b6580), 0.42);
      horizCol.lerp(new THREE.Color(0x97aec4), 0.42);
    } else if (isMist) {
      topCol.lerp(new THREE.Color(0x7c9eb8), 0.35);
      horizCol.lerp(new THREE.Color(0xd7e6f0), 0.56);
    }

    const flash = this._lightningFlash;

    // Directional Sun/Moon & Hemisphere Lighting
    if (sunElev >= -0.05) {
      this._sunDir.copy(this.sunDisc.position).normalize();
      this.sunLight.color.setHex(0xfff5dc).lerp(new THREE.Color(0xff9456), sunsetFactor * 0.75);
      this.sunLight.intensity = (0.35 + daylight * 1.32) * (isRain ? 0.42 : isCloudy ? 0.78 : isMist ? 0.72 : 1.0) + flash * 0.9;
    } else {
      // Crisp silver moonlight at night so islands & runways remain readable
      this._sunDir.copy(this.moonDisc.position).normalize();
      this.sunLight.color.setHex(0x7ca7d9);
      this.sunLight.intensity = 0.48 + flash * 0.9;
    }

    const skyU = this.skyDomeMat.uniforms;
    skyU.topColor.value.copy(topCol);
    skyU.horizonColor.value.copy(horizCol);
    skyU.bottomColor.value.copy(horizCol).multiplyScalar(0.35);
    skyU.uSunDir.value.copy(this.sunDisc.position).normalize();
    skyU.uSunColor.value.setHex(0xfff1cf).lerp(new THREE.Color(0xff8e4f), sunsetFactor * 0.8);
    skyU.uDaylight.value = daylight;
    skyU.uSunset.value = sunsetFactor;
    skyU.uCloudCover.value = cloudCover;
    skyU.uStorm.value = stormAmt;
    skyU.uMist.value = mistAmt;
    skyU.uLightning.value = flash;
    skyU.uLightningDir.value.copy(this._lightningDir);

    this.scene.background.copy(horizCol);
    this.scene.fog.color.copy(horizCol);
    this.scene.fog.density = isRain ? 0.00034 : isMist ? 0.00033 : isCloudy ? 0.00018 : 0.000125;

    this.hemiLight.color.copy(horizCol);
    this.hemiLight.groundColor.setHex(0x162636).lerp(new THREE.Color(0x4a755c), daylight);
    this.hemiLight.intensity = (0.38 + daylight * 0.65) * (isRain ? 0.78 : 1.0) + flash * 0.55;

    // Stars & Custom Ocean Shader & Cumulus Cloud Shade
    if (this.starField) {
      this.starField.material.opacity = isRain ? 0 : Math.max(0, this.nightFactor - 0.15) * (1 - cloudCover * 0.75) * 0.95;
    }
    if (this.oceanMat && this.oceanMat.uniforms) {
      const u = this.oceanMat.uniforms;
      u.uSunDir.value.copy(this._sunDir);
      u.uSunColor.value.copy(this.sunLight.color);
      u.uSkyHorizon.value.copy(horizCol);
      u.uSkyTop.value.copy(topCol);
      u.uFogColor.value.copy(horizCol);
      u.uFogDensity.value = this.scene.fog.density;
      u.uDaylight.value = daylight;
      u.uStorm.value = isRain ? 1.0 : isCloudy ? 0.35 : 0.0;
      u.uCloudCover.value = cloudCover;
      u.uLightning.value = flash;

      const shallowDay = new THREE.Color(isRain ? 0x1a5c6c : isMist ? 0x269ea0 : 0x22b4b2);
      const coastalDay = new THREE.Color(isRain ? 0x153b54 : 0x136999);
      const deepDay = new THREE.Color(isRain ? 0x0d2133 : 0x0a345a);
      u.uShallowColor.value.setHex(0x0b2a3c).lerp(shallowDay, daylight);
      u.uCoastalColor.value.setHex(0x071b2d).lerp(coastalDay, daylight);
      u.uDeepColor.value.setHex(0x040e1a).lerp(deepDay, daylight);
    }
    if (this.grassUniforms) {
      this.grassUniforms.uWind.value = isRain ? 0.66 : isCloudy ? 0.38 : isMist ? 0.18 : 0.22;
    }
    if (this.cloudMat) {
      const cCol = new THREE.Color(0x1b283a).lerp(new THREE.Color(0xfffdf8), daylight);
      cCol.lerp(new THREE.Color(0xffaa75), sunsetFactor * 0.6);
      if (isRain) cCol.lerp(new THREE.Color(0x3f4e5f), 0.76);
      else if (isCloudy) cCol.lerp(new THREE.Color(0x8899ab), 0.25);
      if (flash > 0.02) cCol.lerp(new THREE.Color(0xd2e4ff), flash * 0.55);
      this.cloudMat.color.copy(cCol);
    }
    // Scale 3D cloud deck density subtly with weather
    const cloudScaleBoost = isRain ? 1.24 : isCloudy ? 1.15 : isMist ? 0.92 : 0.88;
    for (let i = 0; i < this.clouds.length; i++) {
      const c = this.clouds[i];
      c.mesh.visible = isRain || isCloudy ? true : i % 3 !== 2;
      c.mesh.scale.setScalar(c.baseScale * cloudScaleBoost);
    }

    // Wet runway asphalt reflection sheen in rain!
    const targetRoughness = isRain ? 0.26 : isMist ? 0.62 : 0.82;
    for (const rMat of this.runwayMaterials) {
      rMat.roughness = targetRoughness;
    }

    // Lighthouse volumetric beam glows softly in daylight and dramatically at sunset/night/storm/mist!
    if (this.lighthouseBeamMat) {
      const darkBoost = Math.max(this.nightFactor, sunsetFactor * 0.65, isRain ? 0.72 : isMist ? 0.55 : 0);
      this.lighthouseBeamMat.opacity = 0.08 + darkBoost * 0.44;
    }

    if (this.rainSystem) {
      this.rainSystem.visible = isRain;
      if (this.rainMat) {
        this.rainMat.uniforms.uOpacity.value = 0.36 + daylight * 0.14 + flash * 0.22;
      }
    }
    if (this.windSystem && this.windMat) {
      const showWind = isRain || isCloudy;
      this.windSystem.visible = showWind;
      this.windMat.uniforms.uOpacity.value = isRain ? 0.24 : isCloudy ? 0.11 : 0.0;
    }

    // Refresh procedural sky reflection envMap whenever time bucket or weather shifts
    this._refreshSkyEnvMap(topCol, horizCol, this.hemiLight.groundColor);
  }

  _refreshSkyEnvMap(topCol, horizCol, groundCol) {
    if (!this._pmremGenerator) return;
    const bucket = `${Math.round(this.timeOfDay * 2)}_${this.weather}`;
    if (bucket === this._lastEnvBucket) return;
    this._lastEnvBucket = bucket;

    const envScene = new THREE.Scene();
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      uniforms: {
        topColor: { value: topCol.clone() },
        horizonColor: { value: horizCol.clone() },
        groundColor: { value: groundCol.clone() },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 horizonColor;
        uniform vec3 groundColor;
        varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 col = h >= 0.0
            ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.55))
            : mix(horizonColor, groundColor, pow(clamp(-h, 0.0, 1.0), 0.45));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(20, 16, 12), envMat);
    envScene.add(sphere);

    const nextRT = this._pmremGenerator.fromScene(envScene, 0.03);
    if (this._envRT) this._envRT.dispose();
    this._envRT = nextRT;
    this.scene.environment = nextRT.texture;
    if ('environmentIntensity' in this.scene) {
      this.scene.environmentIntensity = 0.62;
    }

    sphere.geometry.dispose();
    envMat.dispose();
  }

  update(dt, elapsedTime, planePos, planeVel = null) {
    // Stochastic double-pulse storm lightning & delayed rolling thunder in squalls
    let thunderIntensity = 0;
    if (this.weather === 'rain') {
      if (this._lightningPhase > 0) {
        this._lightningPhase = Math.max(0, this._lightningPhase - dt);
        // Quick double-flicker profile realistic for sheet lightning
        const p = this._lightningPhase;
        this._lightningFlash = p > 0.24 ? 1.0 : p > 0.16 ? 0.18 : p > 0.04 ? 0.72 : p * 12;
      } else {
        this._lightningFlash = 0;
        this._lightningCooldown -= dt;
        if (this._lightningCooldown <= 0) {
          this._lightningCooldown = 6.5 + Math.random() * 9.5;
          this._lightningPhase = 0.34;
          const ang = Math.random() * Math.PI * 2;
          this._lightningDir.set(Math.cos(ang), 0.25 + Math.random() * 0.35, Math.sin(ang)).normalize();
          this._thunderTimer = 0.55 + Math.random() * 1.45;
          this._thunderStrength = 0.45 + Math.random() * 0.55;
        }
      }
      if (this._thunderTimer >= 0) {
        this._thunderTimer -= dt;
        if (this._thunderTimer < 0) {
          thunderIntensity = this._thunderStrength;
        }
      }
    } else {
      this._lightningFlash = 0;
      this._lightningPhase = 0;
      this._thunderTimer = -1;
    }

    this._applyEnvironment(dt);

    if (this.skyDomeMat && this.skyDomeMat.uniforms) {
      this.skyDomeMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.oceanMat && this.oceanMat.uniforms) {
      this.oceanMat.uniforms.uTime.value = elapsedTime;
    }
    if (this.grassUniforms) {
      this.grassUniforms.uTime.value = elapsedTime;
    }

    // Snap directional sun shadow frustum smoothly around the player aircraft
    // (texel-quantized to prevent shadow shimmering!)
    if (planePos && this.sunLight) {
      const snap = 4.0;
      const tx = Math.round(planePos.x / snap) * snap;
      const ty = Math.round(Math.max(0, planePos.y) / snap) * snap;
      const tz = Math.round(planePos.z / snap) * snap;
      this.sunLight.target.position.set(tx, ty, tz);
      this.sunLight.position.set(
        tx + this._sunDir.x * 420,
        ty + Math.max(0.22, this._sunDir.y) * 420,
        tz + this._sunDir.z * 420
      );
      this.sunLight.target.updateMatrixWorld();
    }

    for (const fn of this.animatedObjects) {
      fn(elapsedTime);
    }

    // Keep sky dome & stars centered around player so horizon never shifts
    if (planePos && this.skyDome) {
      this.skyDome.position.set(planePos.x, 0, planePos.z);
      if (this.starField) this.starField.position.set(planePos.x, 0, planePos.z);
    }

    // GPU Rain Curtain follows aircraft & slants with wind + aircraft airspeed
    if (this.rainSystem && this.rainSystem.visible && planePos && this.rainMat) {
      this.rainSystem.position.set(planePos.x, planePos.y, planePos.z);
      this.rainMat.uniforms.uTime.value = elapsedTime;
      const vx = planeVel ? -planeVel.x * 0.12 : 0;
      const vz = planeVel ? -planeVel.z * 0.12 : 0;
      this.rainMat.uniforms.uSlant.value.set(-2.8 + vx, -6.5, -1.4 + vz);
    }

    // Subtle airborne wind-slipstream streaks
    if (this.windSystem && this.windSystem.visible && planePos && this.windMat) {
      this.windSystem.position.set(planePos.x, planePos.y, planePos.z);
      this.windMat.uniforms.uTime.value = elapsedTime;
    }

    // Gentle cloud drift
    const windMult = this.weather === 'rain' ? 2.6 : this.weather === 'cloudy' ? 1.45 : 1.0;
    for (const c of this.clouds) {
      c.mesh.position.x += c.speed * windMult * dt;
      if (c.mesh.position.x > 4900) c.mesh.position.x = -4900;
    }

    if (this.activeBeacon) {
      this.activeBeacon.material.opacity = 0.13 + Math.sin(elapsedTime * 3.0) * 0.05;
    }

    // Update PAPI lights based on aircraft approach glideslope (target ~3.5°)
    if (planePos) {
      for (const papi of this.papiSets) {
        const dx = planePos.x - papi.aimX;
        const dz = planePos.z - papi.aimZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 2600) continue;

        const altDiff = Math.max(0, planePos.y - papi.aimY);
        const angleDeg = (Math.atan2(altDiff, Math.max(10, dist)) * 180) / Math.PI;
        const thresholds = [2.4, 3.0, 3.8, 4.5];
        for (let i = 0; i < 4; i++) {
          const isHigh = angleDeg >= thresholds[i];
          papi.lights[i].color.setHex(isHigh ? 0xffffff : 0xff3b3b);
        }
      }
    }

    return { thunderIntensity };
  }
}
