import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { AIRCRAFT_CONFIG, PLANES } from './config.js';

const GLB_MODELS = new Set([
  'sunbird',
  'biplane',
  'pelican',
  'floatplane',
  'hawk',
  'tanker',
  'viper',
]);
const gltfLoader = new GLTFLoader();
const glbCache = new Map();

function loadGlbScene(planeId) {
  if (!glbCache.has(planeId)) {
    const promise = new Promise((resolve, reject) => {
      gltfLoader.load(
        `/models/${planeId}.glb`,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });
    glbCache.set(planeId, promise);
  }
  return glbCache.get(planeId);
}

function hexToCss(hex) {
  return '#' + hex.toString(16).padStart(6, '0');
}

function createPropBlurTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(210, 225, 240, 0.0)');
  grad.addColorStop(0.25, 'rgba(200, 218, 235, 0.25)');
  grad.addColorStop(0.84, 'rgba(220, 232, 244, 0.36)');
  grad.addColorStop(0.92, 'rgba(255, 212, 102, 0.52)');
  grad.addColorStop(1, 'rgba(255, 212, 102, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(128, 128, 124, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural UV livery skin wrapped seamlessly onto the single LatheGeometry fuselage
 * (completely eliminates Z-fighting / intersecting stripe & cowling layers!).
 * In LatheGeometry: V = 0 is bottom of profile (tail), V = 1 is top of profile (nose).
 * U = 0..1 wraps around circumference (0.25 = starboard/port side, 0.75 = opposite side).
 */
function createFuselageSkinTexture(plane) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const body = hexToCss(plane.colors.body);
  const primary = hexToCss(plane.colors.primary);
  const accent = hexToCss(plane.colors.accent);
  const dark = hexToCss(plane.colors.dark);

  // Base body paint
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, 512, 512);

  // Nose cowling painted region (top of canvas = V near 1 = nose!)
  const noseCutY = plane.id === 'viper' ? 96 : plane.id === 'pelican' ? 88 : 112;
  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, 512, noseCutY);

  // Crisp accent collar separating nose cowl from fuselage body
  ctx.fillStyle = accent;
  ctx.fillRect(0, noseCutY, 512, 10);

  // Subtle dark engine vent louver line on nose
  ctx.fillStyle = dark;
  ctx.fillRect(0, noseCutY - 12, 512, 4);

  // Clean horizontal cheatlines painted right onto both flanks (no clipping boxes!)
  // Lathe seam sits at U=0; left/right flanks sit around U=0.25 (x=128) and U=0.75 (x=384)
  for (const fx of [128, 384]) {
    ctx.fillStyle = primary;
    ctx.fillRect(fx - 26, noseCutY + 10, 52, 340);
    ctx.fillStyle = accent;
    ctx.fillRect(fx - 34, noseCutY + 10, 7, 330);
    ctx.fillRect(fx + 27, noseCutY + 10, 7, 330);

    // Painted cabin side windows for commuter / floatplane / tanker
    if (plane.id === 'pelican' || plane.id === 'floatplane' || plane.id === 'tanker') {
      ctx.fillStyle = '#1d4d73';
      for (const wy of [190, 240, 290]) {
        ctx.fillRect(fx - 14, wy, 28, 32);
        ctx.strokeStyle = dark;
        ctx.lineWidth = 2;
        ctx.strokeRect(fx - 14, wy, 28, 32);
      }
    }
  }

  // Tail cone accent band
  ctx.fillStyle = primary;
  ctx.fillRect(0, 456, 512, 56);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Clean painted wing texture (no overlapping wingtip band boxes!).
 */
function createWingSkinTexture(plane) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = hexToCss(plane.colors.body);
  ctx.fillRect(0, 0, 512, 256);

  // Leading-edge subtle trim & outer wingtip livery stripe
  ctx.fillStyle = hexToCss(plane.colors.primary);
  ctx.fillRect(390, 0, 122, 256);
  ctx.fillStyle = hexToCss(plane.colors.accent);
  ctx.fillRect(374, 0, 16, 256);

  // Subtle panel seam lines
  ctx.strokeStyle = 'rgba(20, 35, 50, 0.14)';
  ctx.lineWidth = 2;
  for (let x = 80; x < 420; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDashTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#141f2a';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 152);

  const centers = [74, 162, 256, 350, 438];
  const accents = ['#52cef5', '#ffd466', '#3cd070', '#52cef5', '#f4b942'];
  centers.forEach((cx, i) => {
    const cy = 80;
    const r = i === 2 ? 42 : 34;

    ctx.fillStyle = '#091119';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (i === 2) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = '#2072a8';
      ctx.fillRect(cx - r, cy - r, r * 2, r);
      ctx.fillStyle = '#7c4e29';
      ctx.fillRect(cx - r, cy, r * 2, r);
      ctx.strokeStyle = '#ffd466';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy);
      ctx.lineTo(cx + 22, cy);
      ctx.stroke();
      ctx.restore();
    } else {
      ctx.strokeStyle = 'rgba(226, 238, 248, 0.65)';
      ctx.lineWidth = 1.6;
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * (r - 10), cy + Math.sin(ang) * (r - 10));
        ctx.lineTo(cx + Math.cos(ang) * (r - 4), cy + Math.sin(ang) * (r - 4));
        ctx.stroke();
      }
      ctx.strokeStyle = accents[i];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(-0.8 + i * 0.7) * (r - 8), cy + Math.sin(-0.8 + i * 0.7) * (r - 8));
      ctx.stroke();
    }
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  grad.addColorStop(0, 'rgba(6, 14, 24, 0.58)');
  grad.addColorStop(0.55, 'rgba(6, 14, 24, 0.25)');
  grad.addColorStop(1, 'rgba(6, 14, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/**
 * Clean tapered wing panel with normalized UVs so the painted wingtip stripe aligns smoothly!
 */
function createCleanWingMesh(side, rootChord, tipChord, span, sweepBack, thickness, mat) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -rootChord * 0.45);
  shape.lineTo(side * span, -tipChord * 0.45 + sweepBack);
  shape.lineTo(side * span, tipChord * 0.55 + sweepBack);
  shape.lineTo(0, rootChord * 0.55);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.3,
    bevelSize: 0.05,
    bevelSegments: 2,
  });

  // Normalize UVs cleanly along span (0=root -> 1=tip) so livery stripes never clip or stretch
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = Math.min(1, Math.max(0, Math.abs(pos.getX(i)) / span));
    const v = Math.min(1, Math.max(0, (pos.getY(i) + rootChord * 0.5) / (rootChord + sweepBack + 0.5)));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;

  geo.rotateX(Math.PI / 2);
  geo.translate(0, thickness * 0.5, 0);
  return new THREE.Mesh(geo, mat);
}

export class AircraftVisual {
  constructor(scene, initialPlane = PLANES[0]) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.scene.add(this.root);

    this.modelContainer = new THREE.Group();
    this.root.add(this.modelContainer);

    this.propBlurTex = createPropBlurTexture();
    this.dashTex = createDashTexture();

    this.propGroups = [];
    this.propDiscs = [];
    this.jetFlames = [];
    this.leftAileron = null;
    this.rightAileron = null;
    this.leftFlap = null;
    this.rightFlap = null;
    this.elevator = null;
    this.rudders = [];
    this.leftSpoiler = null;
    this.rightSpoiler = null;
    this.gearParts = [];
    this.landingLight = null;
    this.headlightBeam = null;
    this.strobeLight = null;
    this.pilotGroup = null;
    this.currentPlaneId = null;

    this.groundShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(13.5, 11.2),
      new THREE.MeshBasicMaterial({
        map: createShadowTexture(),
        transparent: true,
        depthWrite: false,
        opacity: 0.62,
      })
    );
    this.groundShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.groundShadow);

    // Particle pool (smoke trail, touchdown puffs, water-drop cascade, ocean spray!)
    this.particles = [];
    this.particleGeo = new THREE.DodecahedronGeometry(0.65, 0);
    this.smokeTimer = 0;

    this.setPlane(initialPlane);
  }

  setPlane(planeConfig) {
    if (!planeConfig || this.currentPlaneId === planeConfig.id) return;
    this.currentPlaneId = planeConfig.id;

    while (this.modelContainer.children.length > 0) {
      this.modelContainer.remove(this.modelContainer.children[0]);
    }
    this.propGroups = [];
    this.propDiscs = [];
    this.jetFlames = [];
    this.rudders = [];
    this.gearParts = [];
    this.leftAileron = null;
    this.rightAileron = null;
    this.leftFlap = null;
    this.rightFlap = null;
    this.elevator = null;
    this.leftSpoiler = null;
    this.rightSpoiler = null;

    this._buildPlaneModel(planeConfig);
    this._enableAircraftShadows(this.modelContainer);

    if (GLB_MODELS.has(planeConfig.id)) {
      const targetId = planeConfig.id;
      loadGlbScene(targetId)
        .then((sceneTemplate) => {
          if (this.currentPlaneId !== targetId) return;
          this._applyGlbModel(sceneTemplate.clone(true), planeConfig);
        })
        .catch((err) => {
          console.warn(`Failed to load GLB for ${targetId}, keeping procedural model:`, err);
        });
    }
  }

  _enableAircraftShadows(root) {
    root.traverse((child) => {
      if (!child.isMesh) return;
      const mat = child.material;
      const isEffect = mat && (mat.transparent && mat.depthWrite === false);
      if (!isEffect) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
  }

  _applyGlbModel(glbRoot, plane) {
    while (this.modelContainer.children.length > 0) {
      this.modelContainer.remove(this.modelContainer.children[0]);
    }
    this.propGroups = [];
    this.propDiscs = [];
    this.jetFlames = [];
    this.rudders = [];
    this.gearParts = [];
    this.leftAileron = null;
    this.rightAileron = null;
    this.leftFlap = null;
    this.rightFlap = null;
    this.elevator = null;
    this.leftSpoiler = null;
    this.rightSpoiler = null;
    this.pilotGroup = null;
    this.strobeLight = null;

    this.modelContainer.add(glbRoot);
    this._enableAircraftShadows(glbRoot);

    // Bind single or twin propellers and attach blur discs
    const isTwin = plane.id === 'pelican' || plane.id === 'tanker';
    const isFloat = plane.id === 'floatplane';
    const isJet = plane.id === 'viper';
    const propRadius = isTwin ? 1.12 : 1.34;

    for (const pName of ['propeller', 'propeller_l', 'propeller_r']) {
      const propNode = glbRoot.getObjectByName(pName);
      if (propNode) {
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(propRadius, 24),
          new THREE.MeshBasicMaterial({
            map: this.propBlurTex,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        disc.position.z = -0.14;
        propNode.add(disc);
        this.propGroups.push(propNode);
        this.propDiscs.push(disc);
      }
    }

    // Bind animated afterburner flames for Horizon Viper Jet
    if (isJet) {
      for (const side of [-1, 1]) {
        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.27, 1.5, 12),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
        );
        flame.rotation.x = Math.PI / 2;
        flame.position.set(side * 1.18, 0.44, 5.15);
        this.modelContainer.add(flame);
        this.jetFlames.push(flame);
      }
    }

    this.leftAileron = glbRoot.getObjectByName('left_aileron') || null;
    this.rightAileron = glbRoot.getObjectByName('right_aileron') || null;
    this.leftFlap = glbRoot.getObjectByName('left_flap') || null;
    this.rightFlap = glbRoot.getObjectByName('right_flap') || null;
    this.leftSpoiler = glbRoot.getObjectByName('left_spoiler') || null;
    this.rightSpoiler = glbRoot.getObjectByName('right_spoiler') || null;
    this.elevator = glbRoot.getObjectByName('elevator') || null;

    for (const rName of ['rudder', 'rudder_l', 'rudder_r']) {
      const rud = glbRoot.getObjectByName(rName);
      if (rud) this.rudders.push(rud);
    }

    if (isFloat) {
      for (const gName of ['nose_gear_l', 'nose_gear_r', 'left_gear', 'right_gear']) {
        const gNode = glbRoot.getObjectByName(gName);
        if (gNode) this.gearParts.push({ pivot: gNode, foldAxis: 'x', foldSign: -1 });
      }
    } else {
      const noseGear = glbRoot.getObjectByName('nose_gear');
      if (noseGear) this.gearParts.push({ pivot: noseGear, foldAxis: 'x', foldSign: -1 });
      const leftGear = glbRoot.getObjectByName('left_gear');
      if (leftGear) this.gearParts.push({ pivot: leftGear, foldAxis: 'z', foldSign: 1 });
      const rightGear = glbRoot.getObjectByName('right_gear');
      if (rightGear) this.gearParts.push({ pivot: rightGear, foldAxis: 'z', foldSign: -1 });
    }

    this.pilotGroup = glbRoot.getObjectByName('pilot') || null;
    this.strobeLight = glbRoot.getObjectByName('strobe') || null;

    // Keep night landing light & headlight beam cone
    this.landingLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    this.landingLight.position.set(0, -0.34, -3.55);
    this.modelContainer.add(this.landingLight);

    const beamGeo = new THREE.ConeGeometry(5.5, 48, 14, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -24);
    this.headlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff4c2,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.headlightBeam.position.set(0, -0.36, -3.65);
    this.headlightBeam.rotation.x = -0.06;
    this.modelContainer.add(this.headlightBeam);
  }

  _createPropellerUnit(radius, metalMat, darkMat, accentMat) {
    const group = new THREE.Group();
    const spinnerPts = [
      new THREE.Vector2(0.0, 0.7),
      new THREE.Vector2(0.15, 0.54),
      new THREE.Vector2(0.28, 0.28),
      new THREE.Vector2(0.34, 0.0),
    ];
    const spinnerGeo = new THREE.LatheGeometry(spinnerPts, 14);
    spinnerGeo.rotateX(-Math.PI / 2);
    group.add(new THREE.Mesh(spinnerGeo, metalMat));

    const bladeLen = radius * 0.84;
    for (let i = 0; i < 3; i++) {
      const bp = new THREE.Group();
      bp.rotation.z = (i * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.15, bladeLen, 0.042), darkMat);
      blade.position.y = bladeLen * 0.58;
      blade.rotation.y = 0.24;
      bp.add(blade);

      // Tip butt-jointed cleanly past blade end (zero overlap!)
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.16, 0.042), accentMat);
      tip.position.y = bladeLen + 0.14;
      tip.rotation.y = 0.24;
      bp.add(tip);
      group.add(bp);
    }

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(radius, 24),
      new THREE.MeshBasicMaterial({
        map: this.propBlurTex,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    disc.position.z = -0.05;
    group.add(disc);

    this.propGroups.push(group);
    this.propDiscs.push(disc);
    return group;
  }

  _buildPlaneModel(plane) {
    const isBiplane = plane.id === 'biplane';
    const isTwin = plane.id === 'pelican';
    const isFloat = plane.id === 'floatplane';
    const isHawk = plane.id === 'hawk';
    const isTanker = plane.id === 'tanker';
    const isJet = plane.id === 'viper';

    const fuseMat = new THREE.MeshStandardMaterial({
      map: createFuselageSkinTexture(plane),
      roughness: isJet ? 0.24 : 0.32,
      metalness: isJet ? 0.38 : 0.16,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      map: createWingSkinTexture(plane),
      roughness: isJet ? 0.24 : 0.32,
      metalness: isJet ? 0.35 : 0.15,
    });
    const bodyMat = new THREE.MeshStandardMaterial({
      color: plane.colors.body,
      roughness: 0.32,
      metalness: 0.16,
    });
    const primaryMat = new THREE.MeshStandardMaterial({
      color: plane.colors.primary,
      roughness: 0.3,
      metalness: isHawk || isJet ? 0.36 : 0.2,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: plane.colors.accent,
      roughness: 0.32,
      metalness: 0.32,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: plane.colors.dark,
      roughness: 0.38,
      metalness: 0.28,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.72 });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: isJet ? 0x67b8e8 : 0x4ca6d6,
      roughness: 0.08,
      metalness: 0.72,
      transparent: true,
      opacity: 0.54,
    });
    const darkInteriorMat = new THREE.MeshStandardMaterial({ color: 0x16202a, roughness: 0.85 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.24, metalness: 0.82 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181d23, roughness: 0.92 });

    // ---- 1. SINGLE CONTINUOUS SCULPTED FUSELAGE (UV-PAINTED, ZERO CLIPPING!) ----
    let fuseProfile;
    if (isJet) {
      fuseProfile = [
        new THREE.Vector2(0.18, -6.1),
        new THREE.Vector2(0.42, -4.5),
        new THREE.Vector2(0.72, -1.6),
        new THREE.Vector2(0.82, 0.8),
        new THREE.Vector2(0.68, 2.5),
        new THREE.Vector2(0.42, 3.8),
        new THREE.Vector2(0.15, 4.65),
        new THREE.Vector2(0.01, 4.95),
      ];
    } else if (isTanker) {
      // Pod-style central cargo fuselage (short tapered tail since twin booms carry the tail!)
      fuseProfile = [
        new THREE.Vector2(0.08, -3.4),
        new THREE.Vector2(0.65, -2.4),
        new THREE.Vector2(1.06, -1.2),
        new THREE.Vector2(1.08, 1.8),
        new THREE.Vector2(0.88, 3.1),
        new THREE.Vector2(0.45, 3.9),
        new THREE.Vector2(0.06, 4.2),
      ];
    } else if (isTwin || isFloat) {
      fuseProfile = [
        new THREE.Vector2(0.08, -6.7),
        new THREE.Vector2(0.32, -5.3),
        new THREE.Vector2(0.66, -3.1),
        new THREE.Vector2(0.95, -1.3),
        new THREE.Vector2(0.98, 1.7),
        new THREE.Vector2(0.84, 3.1),
        new THREE.Vector2(0.44, 4.0),
        new THREE.Vector2(0.05, 4.25),
      ];
    } else if (isBiplane) {
      // Vintage blunt radial-engine barnstormer body
      fuseProfile = [
        new THREE.Vector2(0.08, -5.8),
        new THREE.Vector2(0.28, -4.6),
        new THREE.Vector2(0.56, -2.5),
        new THREE.Vector2(0.76, -0.4),
        new THREE.Vector2(0.78, 2.0),
        new THREE.Vector2(0.76, 3.15),
        new THREE.Vector2(0.62, 3.35),
        new THREE.Vector2(0.05, 3.4),
      ];
    } else {
      fuseProfile = [
        new THREE.Vector2(0.06, -6.45),
        new THREE.Vector2(0.24, -5.5),
        new THREE.Vector2(0.45, -3.7),
        new THREE.Vector2(0.68, -1.8),
        new THREE.Vector2(0.84, -0.3),
        new THREE.Vector2(0.86, 1.35),
        new THREE.Vector2(0.79, 2.55),
        new THREE.Vector2(0.64, 3.45),
        new THREE.Vector2(0.40, 3.9),
        new THREE.Vector2(0.04, 3.96),
      ];
    }

    const fuseGeo = new THREE.LatheGeometry(fuseProfile, 20);
    fuseGeo.rotateX(-Math.PI / 2);
    const scaleX = isTwin || isTanker ? 1.04 : 0.94;
    const scaleY = isTwin || isTanker ? 1.12 : 1.05;
    fuseGeo.scale(scaleX, scaleY, 1.0);
    const fuselage = new THREE.Mesh(fuseGeo, fuseMat);
    fuselage.position.set(0, 0.14, 0);
    this.modelContainer.add(fuselage);

    // Biplane sculpted radial engine cylinder heads around nose ring!
    if (isBiplane) {
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 8), darkMat);
        cyl.position.set(Math.cos(ang) * 0.72, 0.14 + Math.sin(ang) * 0.72, -3.02);
        cyl.rotation.z = ang - Math.PI / 2;
        this.modelContainer.add(cyl);
      }
    }

    // Skyfire Tanker belly water-retardant drop tank pod
    if (isTanker) {
      const tankPod = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.48, 3.6), primaryMat);
      tankPod.position.set(0, -0.92, -0.15);
      this.modelContainer.add(tankPod);
    }

    // ---- 2. CLEAN NON-CLIPPING CANOPY, DASHBOARD & PILOT ----
    const canopyY = isTwin || isFloat || isTanker ? 0.88 : 0.72;
    if (isBiplane) {
      // Vintage open cockpit with angled glass windscreen
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.44, 0.05), canopyMat);
      screen.position.set(0, 1.04, -0.82);
      screen.rotation.x = 0.45;
      this.modelContainer.add(screen);
    } else {
      const canopyGeo = new THREE.SphereGeometry(0.74, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
      canopyGeo.scale(isTwin || isTanker ? 0.98 : 0.84, isJet ? 0.74 : 0.82, isJet ? 2.55 : 2.15);
      const canopy = new THREE.Mesh(canopyGeo, canopyMat);
      canopy.position.set(0, canopyY, isJet ? -0.65 : -0.15);
      this.modelContainer.add(canopy);
    }

    const dashBody = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.34, 0.45), darkInteriorMat);
    dashBody.position.set(0, 0.58, -1.24);
    this.modelContainer.add(dashBody);

    const dashFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.98, 0.28),
      new THREE.MeshBasicMaterial({ map: this.dashTex })
    );
    dashFace.position.set(0, 0.59, -1.01);
    this.modelContainer.add(dashFace);

    // Pilot silhouette (hidden in Cockpit view!)
    this.pilotGroup = new THREE.Group();
    const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.62, 0.12), darkMat);
    seatBack.position.set(0, 0.66, 0.3);
    this.pilotGroup.add(seatBack);
    const pilotHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 12, 10),
      new THREE.MeshStandardMaterial({ color: isBiplane ? 0x6b4423 : 0x334155, roughness: 0.45 })
    );
    pilotHead.position.set(0, 1.02, 0.04);
    this.pilotGroup.add(pilotHead);
    const visor = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 10, 8, 0, Math.PI, 0, Math.PI * 0.6),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.1, metalness: 0.9 })
    );
    visor.rotation.y = Math.PI;
    visor.position.set(0, 1.03, 0.01);
    this.pilotGroup.add(visor);
    this.modelContainer.add(this.pilotGroup);

    // ---- 3. CLEAN NON-OVERLAPPING WINGS (High-Wing, Low-Wing, Biplane, Swept Jet!) ----
    const wingSpan = isTwin || isTanker ? 6.5 : isFloat ? 6.1 : isBiplane ? 5.15 : isHawk ? 5.2 : isJet ? 5.4 : 5.8;
    const wingSweep = isJet ? 1.55 : isHawk ? 0.5 : isBiplane ? 0.08 : 0.22;
    const rootChord = isJet ? 2.4 : isTwin || isTanker ? 2.1 : isBiplane ? 1.45 : 1.88;
    const tipChord = isJet ? 0.92 : isBiplane ? 1.35 : 1.08;
    const dihedralRad = isJet ? 0.02 : isBiplane ? 0.03 : 0.05;
    const highWing = isTwin || isFloat || isTanker;
    const wingY = highWing ? 0.92 : isBiplane ? -0.28 : -0.14;
    const rootOffsetX = highWing ? 0.45 : 0.68;

    for (const side of [-1, 1]) {
      const wingHolder = new THREE.Group();
      wingHolder.position.set(side * rootOffsetX, wingY, -0.45);
      wingHolder.rotation.z = side * dihedralRad;

      const mainWing = createCleanWingMesh(side, rootChord, tipChord, wingSpan, wingSweep, 0.18, wingMat);
      wingHolder.add(mainWing);

      // Butt-jointed upturned winglet (except vintage biplane!)
      if (!isBiplane) {
        const winglet = new THREE.Mesh(new THREE.BoxGeometry(0.1, isJet ? 0.8 : 0.6, tipChord * 0.85), primaryMat);
        winglet.position.set(side * (wingSpan + 0.06), 0.3, wingSweep + tipChord * 0.06);
        winglet.rotation.z = side * -0.28;
        winglet.rotation.x = -0.15;
        wingHolder.add(winglet);
      }

      // Diagonal wing support strut for high-wing Floatplane!
      if (isFloat) {
        const vStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 3.1, 6), metalMat);
        vStrut.position.set(side * 1.4, -0.78, 0.12);
        vStrut.rotation.z = side * 1.02;
        wingHolder.add(vStrut);
      }

      this.modelContainer.add(wingHolder);
    }

    // BIPLANE SECOND UPPER WING + INTERPLANE WOODEN STRUTS!
    if (isBiplane) {
      const upperSpan = 5.45;
      const upperY = 1.42;
      const upperWing = new THREE.Mesh(new THREE.BoxGeometry(upperSpan * 2, 0.16, 1.48), wingMat);
      upperWing.position.set(0, upperY, -0.68);
      this.modelContainer.add(upperWing);

      // Outer interplane struts + center cabane struts connecting upper & lower wings cleanly
      for (const sx of [-4.2, -1.1, 1.1, 4.2]) {
        const isInner = Math.abs(sx) < 2;
        const h = isInner ? 0.92 : 1.56;
        const cy = isInner ? 0.96 : 0.64;
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, h, 6), woodMat);
        strut.position.set(sx, cy, -0.58);
        this.modelContainer.add(strut);
      }
    }

    // Animated Ailerons, Flaps & Spoilers (cleanly behind wing trailing edge — zero clipping!)
    const aileronGeo = new THREE.BoxGeometry(1.9, 0.09, 0.36);
    aileronGeo.translate(0, 0, 0.18);
    const ailX = rootOffsetX + wingSpan * 0.72;
    const ailZ = -0.45 + rootChord * 0.56 + wingSweep * 0.72;
    const ailY = wingY + Math.sin(dihedralRad) * (wingSpan * 0.72);
    this.leftAileron = new THREE.Mesh(aileronGeo, primaryMat);
    this.leftAileron.position.set(-ailX, ailY, ailZ);
    this.leftAileron.rotation.z = -dihedralRad;
    this.modelContainer.add(this.leftAileron);

    this.rightAileron = new THREE.Mesh(aileronGeo, primaryMat);
    this.rightAileron.position.set(ailX, ailY, ailZ);
    this.rightAileron.rotation.z = dihedralRad;
    this.modelContainer.add(this.rightAileron);

    const flapGeo = new THREE.BoxGeometry(2.1, 0.1, 0.42);
    flapGeo.translate(0, 0, 0.21);
    const flapX = rootOffsetX + 1.55;
    const flapZ = -0.45 + rootChord * 0.58 + wingSweep * 0.22;
    const flapY = wingY + Math.sin(dihedralRad) * 1.55;
    this.leftFlap = new THREE.Mesh(flapGeo, darkMat);
    this.leftFlap.position.set(-flapX, flapY, flapZ);
    this.leftFlap.rotation.z = -dihedralRad;
    this.modelContainer.add(this.leftFlap);

    this.rightFlap = new THREE.Mesh(flapGeo, darkMat);
    this.rightFlap.position.set(flapX, flapY, flapZ);
    this.rightFlap.rotation.z = dihedralRad;
    this.modelContainer.add(this.rightFlap);

    const spoilerGeo = new THREE.BoxGeometry(1.35, 0.055, 0.4);
    spoilerGeo.translate(0, 0, 0.2);
    this.leftSpoiler = new THREE.Mesh(spoilerGeo, primaryMat);
    this.leftSpoiler.position.set(-flapX, flapY + 0.15, -0.35);
    this.modelContainer.add(this.leftSpoiler);

    this.rightSpoiler = new THREE.Mesh(spoilerGeo, primaryMat);
    this.rightSpoiler.position.set(flapX, flapY + 0.15, -0.35);
    this.modelContainer.add(this.rightSpoiler);

    // ---- 4. PROPULSION & TWIN TAIL BOOMS (Jet / Twin-Prop / Twin-Boom Tanker / Single Prop) ----
    if (isJet) {
      for (const side of [-1, 1]) {
        const nac = new THREE.Group();
        nac.position.set(side * 1.18, 0.44, 2.95);

        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 2.6, 16), darkMat);
        pod.rotation.x = Math.PI / 2;
        nac.add(pod);

        const intakeLip = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.055, 8, 16), metalMat);
        intakeLip.position.z = -1.32;
        nac.add(intakeLip);

        const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.4, 0.5, 14), metalMat);
        nozzle.rotation.x = Math.PI / 2;
        nozzle.position.z = 1.55;
        nac.add(nozzle);

        const flame = new THREE.Mesh(
          new THREE.ConeGeometry(0.27, 1.5, 12),
          new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 })
        );
        flame.rotation.x = Math.PI / 2;
        flame.position.z = 2.45;
        nac.add(flame);
        this.jetFlames.push(flame);

        const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 1.2), primaryMat);
        pylon.position.set(side * -0.42, -0.05, -0.1);
        nac.add(pylon);
        this.modelContainer.add(nac);
      }
    } else if (isTwin || isTanker) {
      for (const side of [-1, 1]) {
        const nacX = side * 2.55;
        const nac = new THREE.Group();
        nac.position.set(nacX, wingY - 0.18, -1.15);

        const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 2.25, 14), primaryMat);
        pod.rotation.x = Math.PI / 2;
        nac.add(pod);

        const prop = this._createPropellerUnit(1.12, metalMat, darkMat, accentMat);
        prop.position.set(0, 0, -1.2);
        nac.add(prop);

        // Twin cylindrical tail booms extending aft on Skyfire Tanker C-12!
        if (isTanker) {
          const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 6.8, 10), bodyMat);
          boom.rotation.x = Math.PI / 2;
          boom.position.set(0, 0.12, 4.45);
          nac.add(boom);
        }

        this.modelContainer.add(nac);
      }
    } else {
      const propZ = isBiplane ? -3.46 : isFloat ? -4.28 : -3.98;
      const prop = this._createPropellerUnit(1.34, metalMat, darkMat, accentMat);
      prop.position.set(0, 0.14, propZ);
      this.modelContainer.add(prop);
    }

    // ---- 5. CLEAN NON-CLIPPING EMPENNAGE (TAIL & RUDDERS) ----
    const buildVerticalFin = (xPos, yPos, zPos, cantAngle, height = 2.05) => {
      const finHolder = new THREE.Group();
      finHolder.position.set(xPos, yPos, zPos);
      finHolder.rotation.z = cantAngle;

      const finShape = new THREE.Shape();
      finShape.moveTo(0, 0);
      finShape.lineTo(1.5, 0);
      finShape.lineTo(0.75, 0.42);
      finShape.lineTo(-0.08, height);
      finShape.lineTo(-0.74, height);
      finShape.lineTo(-0.86, 0);
      finShape.closePath();

      const finGeo = new THREE.ExtrudeGeometry(finShape, {
        depth: 0.13,
        bevelEnabled: true,
        bevelThickness: 0.025,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
      finGeo.rotateY(Math.PI / 2);
      finGeo.translate(-0.065, 0, 0);
      finHolder.add(new THREE.Mesh(finGeo, primaryMat));

      const rudGeo = new THREE.BoxGeometry(0.11, height * 0.9, 0.48);
      rudGeo.translate(0, 0, 0.24);
      const rud = new THREE.Mesh(rudGeo, bodyMat);
      rud.position.set(0, height * 0.48, 0.92);
      finHolder.add(rud);
      this.rudders.push(rud);

      this.modelContainer.add(finHolder);
    };

    if (isTanker) {
      // Twin vertical tails at ends of the two booms + high bridge horizontal stabilizer!
      buildVerticalFin(-2.55, wingY - 0.05, 5.5, 0, 2.15);
      buildVerticalFin(2.55, wingY - 0.05, 5.5, 0, 2.15);

      const bridgeStab = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.14, 1.0), bodyMat);
      bridgeStab.position.set(0, wingY + 1.85, 5.95);
      this.modelContainer.add(bridgeStab);

      const elevGeo = new THREE.BoxGeometry(4.7, 0.09, 0.4);
      elevGeo.translate(0, 0, 0.2);
      this.elevator = new THREE.Mesh(elevGeo, primaryMat);
      this.elevator.position.set(0, wingY + 1.85, 6.5);
      this.modelContainer.add(this.elevator);
    } else {
      const tailZ = isBiplane ? 4.9 : 5.45;
      for (const side of [-1, 1]) {
        const hStab = createCleanWingMesh(side, 1.0, 0.54, isJet ? 2.15 : 1.95, isJet ? 0.5 : 0.3, 0.11, bodyMat);
        hStab.position.set(side * 0.22, 0.24, tailZ);
        this.modelContainer.add(hStab);
      }

      const elevGeo = new THREE.BoxGeometry(3.8, 0.085, 0.38);
      elevGeo.translate(0, 0, 0.19);
      this.elevator = new THREE.Mesh(elevGeo, primaryMat);
      this.elevator.position.set(0, 0.28, tailZ + 0.62);
      this.modelContainer.add(this.elevator);

      if (isJet) {
        buildVerticalFin(-0.92, 0.38, 5.1, 0.22, 2.0);
        buildVerticalFin(0.92, 0.38, 5.1, -0.22, 2.0);
      } else {
        buildVerticalFin(0, 0.38, tailZ - 0.2, 0, isTwin || isFloat ? 2.3 : 2.0);
      }
    }

    // ---- 6. AMPHIBIOUS PONTOONS (Floatplane) OR RETRACTABLE TRICYCLE GEAR ----
    if (isFloat) {
      // Twin sculpted amphibious floats/pontoons suspended cleanly below the fuselage!
      for (const side of [-1, 1]) {
        const floatGroup = new THREE.Group();
        floatGroup.position.set(side * 1.55, -1.25, -0.45);

        const hull = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.46, 5.0), bodyMat);
        floatGroup.add(hull);

        const bow = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.25, 4), primaryMat);
        bow.rotation.x = -Math.PI / 2;
        bow.rotation.y = Math.PI / 4;
        bow.position.set(0, 0.02, -3.1);
        floatGroup.add(bow);

        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.1, 4.9), accentMat);
        stripe.position.y = 0.08;
        floatGroup.add(stripe);

        // Two angled support struts attaching pontoon up to lower fuselage
        for (const sz of [-1.2, 1.1]) {
          const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.45, 6), metalMat);
          strut.position.set(side * -0.48, 0.68, sz);
          strut.rotation.z = side * 0.55;
          floatGroup.add(strut);
        }
        this.modelContainer.add(floatGroup);
      }
    }

    const makeGearLeg = (x, y, z, foldAxis, foldSign, isNose = false) => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, z);

      const legLen = isFloat ? 0.35 : 0.66;
      const upperStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.075, legLen, 8), darkMat);
      upperStrut.position.y = -legLen * 0.5;
      pivot.add(upperStrut);

      if (!isFloat) {
        const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.56, 8), metalMat);
        piston.position.y = -0.82;
        pivot.add(piston);
      }

      const wheelR = isFloat ? 0.22 : isNose ? 0.28 : 0.36;
      const wheelY = isFloat ? -0.36 : -1.14;
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 16), tireMat);
      tire.rotation.z = Math.PI / 2;
      tire.position.y = wheelY;
      pivot.add(tire);

      const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelR * 0.5, wheelR * 0.5, 0.24, 10), metalMat);
      hub.rotation.z = Math.PI / 2;
      hub.position.y = wheelY;
      pivot.add(hub);

      this.modelContainer.add(pivot);
      this.gearParts.push({ pivot, foldAxis, foldSign });
    };

    if (isFloat) {
      // Compact amphibious wheels beneath the twin pontoons
      makeGearLeg(-1.55, -1.32, -2.1, 'x', -1, true);
      makeGearLeg(1.55, -1.32, -2.1, 'x', -1, true);
      makeGearLeg(-1.55, -1.32, 0.4, 'x', -1, false);
      makeGearLeg(1.55, -1.32, 0.4, 'x', -1, false);
    } else {
      makeGearLeg(0, -0.38, -2.45, 'x', -1, true);
      makeGearLeg(-2.05, -0.22, -0.3, 'z', 1, false);
      makeGearLeg(2.05, -0.22, -0.3, 'z', -1, false);
    }

    // ---- 7. NAV LIGHTS, STROBE & NIGHT LANDING HEADLIGHT BEAM CONE ----
    const tipX = rootOffsetX + wingSpan + 0.06;
    const tipY = wingY + Math.sin(dihedralRad) * wingSpan + 0.1;
    const tipZ = -0.45 + wingSweep + 0.1;

    const portNav = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xff3b3b })
    );
    portNav.position.set(-tipX, tipY, tipZ);
    this.modelContainer.add(portNav);

    const stbdNav = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0x3cd070 })
    );
    stbdNav.position.set(tipX, tipY, tipZ);
    this.modelContainer.add(stbdNav);

    this.strobeLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    this.strobeLight.position.set(isTanker ? 2.55 : isJet ? 0.92 : 0, isTanker ? wingY + 2.2 : 2.55, 5.6);
    this.modelContainer.add(this.strobeLight);

    this.landingLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0 })
    );
    this.landingLight.position.set(0, -0.34, -3.55);
    this.modelContainer.add(this.landingLight);

    const beamGeo = new THREE.ConeGeometry(5.5, 48, 14, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -24);
    this.headlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff4c2,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    this.headlightBeam.position.set(0, -0.36, -3.65);
    this.headlightBeam.rotation.x = -0.06;
    this.modelContainer.add(this.headlightBeam);
  }

  emitPuff(worldPos, colorHex, initialScale = 0.9, life = 1.4, velY = 0) {
    if (this.particles.length > 110) {
      const oldest = this.particles.shift();
      this.scene.remove(oldest.mesh);
      oldest.mesh.material.dispose();
    }
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.copy(worldPos);
    mesh.scale.setScalar(initialScale);
    this.scene.add(mesh);
    this.particles.push({ mesh, age: 0, maxAge: life, initialScale, velY });
  }

  emitTouchdownSmoke(isWater = false) {
    const color = isWater ? 0xdbf4ff : 0xe8eef2;
    const offsets = [
      new THREE.Vector3(-1.8, -1.5, -0.3),
      new THREE.Vector3(1.8, -1.5, -0.3),
    ];
    for (const off of offsets) {
      const wp = off.clone().applyQuaternion(this.root.quaternion).add(this.root.position);
      this.emitPuff(wp, color, isWater ? 1.8 : 1.35, 1.2, isWater ? 2.5 : 0);
    }
  }

  /**
   * Dramatic blue-white fire-retardant water cascade dropped during wildfire passes!
   */
  emitWaterDrop() {
    for (let i = 0; i < 16; i++) {
      const off = new THREE.Vector3((Math.random() - 0.5) * 3.5, -1.2 - i * 0.6, (Math.random() - 0.5) * 4.0);
      const wp = off.applyQuaternion(this.root.quaternion).add(this.root.position);
      this.emitPuff(wp, i % 2 === 0 ? 0x90e0ef : 0xf1faff, 1.8 + Math.random() * 1.2, 2.4, -18 - Math.random() * 8);
    }
  }

  clearParticles() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material.dispose();
    }
    this.particles = [];
  }

  update(dt, elapsedTime, state, isCockpit = false, nightFactor = 0) {
    this.root.position.copy(state.position);
    this.root.quaternion.copy(state.quaternion);

    if (this.pilotGroup) this.pilotGroup.visible = !isCockpit;

    // Ground contact shadow
    const agl = state.agl || 0;
    if (agl < 45) {
      const groundY = state.position.y - AIRCRAFT_CONFIG.gearHeight - agl + 0.08;
      this.groundShadow.visible = true;
      this.groundShadow.position.set(state.position.x, groundY, state.position.z);
      this.groundShadow.rotation.z = -(state.headingDeg * Math.PI) / 180;
      const fade = Math.max(0, 1 - agl / 45);
      this.groundShadow.material.opacity = (0.26 - nightFactor * 0.14) * fade * fade;
      this.groundShadow.scale.setScalar(1 + agl * 0.03);
    } else {
      this.groundShadow.visible = false;
    }

    // Propellers & jet flames
    const spinSpeed = 14 + state.throttle * 54 + state.airspeed * 0.25;
    this.propGroups.forEach((pg, idx) => {
      pg.rotation.z += (idx % 2 === 0 ? 1 : -1) * spinSpeed * dt;
    });
    const blurOp = Math.min(0.46, 0.08 + state.throttle * 0.34);
    for (const pd of this.propDiscs) pd.material.opacity = blurOp;

    for (const flame of this.jetFlames) {
      const thr = state.throttle;
      flame.visible = thr > 0.08;
      const flicker = 0.9 + Math.sin(elapsedTime * 38) * 0.1;
      flame.scale.set(0.65 + thr * 0.45, (0.35 + thr * 1.35) * flicker, 0.65 + thr * 0.45);
      flame.material.color.setHex(thr > 0.78 ? 0xffb703 : 0x38bdf8);
      flame.material.opacity = 0.25 + thr * 0.6;
    }

    // Animated control surfaces
    const aileronDeflect = state.controls.roll * 0.45;
    if (this.leftAileron) this.leftAileron.rotation.x = aileronDeflect;
    if (this.rightAileron) this.rightAileron.rotation.x = -aileronDeflect;
    if (this.elevator) this.elevator.rotation.x = -state.controls.pitch * 0.42;
    for (const r of this.rudders) r.rotation.y = state.controls.yaw * 0.45;

    const targetFlapRad = state.flapLevel * 0.36;
    if (this.leftFlap) {
      this.leftFlap.rotation.x += (targetFlapRad - this.leftFlap.rotation.x) * Math.min(1, dt * 6);
      if (this.rightFlap) this.rightFlap.rotation.x = this.leftFlap.rotation.x;
    }

    const targetSpoiler = !state.onGround && state.controls.brake ? -0.82 : 0;
    if (this.leftSpoiler) {
      this.leftSpoiler.rotation.x += (targetSpoiler - this.leftSpoiler.rotation.x) * Math.min(1, dt * 10);
      if (this.rightSpoiler) this.rightSpoiler.rotation.x = this.leftSpoiler.rotation.x;
    }

    const foldRad = (1 - state.gearDeploy) * (Math.PI * 0.52);
    for (const gp of this.gearParts) {
      if (gp.foldAxis === 'x') gp.pivot.rotation.x = foldRad * gp.foldSign;
      else gp.pivot.rotation.z = foldRad * gp.foldSign;
      gp.pivot.visible = state.gearDeploy > 0.08;
    }

    if (this.strobeLight) this.strobeLight.visible = Math.sin(elapsedTime * 7.5) > 0.72;
    const lightsOn = state.gearDown || state.smokeOn || nightFactor > 0.3;
    if (this.landingLight) this.landingLight.visible = lightsOn;
    if (this.headlightBeam) {
      this.headlightBeam.visible = lightsOn && nightFactor > 0.25 && !isCockpit;
      this.headlightBeam.material.opacity = Math.min(0.22, nightFactor * 0.22);
    }

    // Smoke trail OR floatplane water-wake spray!
    if (state.onGround && state.onWater && state.airspeed > 6) {
      this.smokeTimer += dt;
      if (this.smokeTimer >= 0.07) {
        this.smokeTimer = 0;
        const wakePos = new THREE.Vector3((Math.random() - 0.5) * 2.8, -1.4, 2.2)
          .applyQuaternion(this.root.quaternion)
          .add(this.root.position);
        this.emitPuff(wakePos, 0xd8f3ff, 1.1, 0.9, 1.2);
      }
    } else if (state.smokeOn && state.airspeed > 14) {
      this.smokeTimer += dt;
      if (this.smokeTimer >= 0.045) {
        this.smokeTimer = 0;
        const tailPos = new THREE.Vector3(0, -0.05, 6.8)
          .applyQuaternion(this.root.quaternion)
          .add(this.root.position);
        this.emitPuff(tailPos, 0xfff8eb, 1.0, 2.2, 0);
      }
    }

    // Update particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      } else {
        const t = p.age / p.maxAge;
        if (p.velY) p.mesh.position.y += p.velY * dt;
        p.mesh.scale.setScalar(p.initialScale * (1 + t * 3.2));
        p.mesh.material.opacity = 0.58 * (1 - t);
      }
    }
  }
}
