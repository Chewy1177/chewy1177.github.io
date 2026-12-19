// Production V6.3 Pocket Knife snow track, biomechanics overlays, CoM Up/Down phase tube,
// and Horizon-Sprung Tail Low camera controller.

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const TURN_PAIR_SEC = 4.0;

// Calibrated to vertical CoM phase velocity in turn-period time (4.0 s per turn pair,
// invariant to playback speed and lesson cycle count).
// Rising/Extending -> Emerald Green, Dropping/Flexing -> Rose-Crimson, Apex/Inflection -> Slate.
export const COM_TUBE_THRESHOLDS = Object.freeze({
  deadbandMs: 0.022,
  fullScaleMs: 0.088,
  legDeadbandMs: 0.012,
  legFullScaleMs: 0.056,
  turnPairSec: TURN_PAIR_SEC,
});

export const COM_PHASE_PALETTE = Object.freeze({
  upHex: 0x16c968,
  neutralHex: 0x94a3b8,
  downHex: 0xf43f5e,
  rimHex: 0x0f172a,
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const wrapAnglePi = (rad) => {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// Convert sRGB hex into Three.js working linear RGB so SRGBColorSpace output stays vivid.
const hexToLinearRgb = (THREE, hex) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};

const hexToSrgb01 = (hex) => [
  ((hex >> 16) & 0xff) / 255,
  ((hex >> 8) & 0xff) / 255,
  (hex & 0xff) / 255,
];

const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

const srgbUp = hexToSrgb01(COM_PHASE_PALETTE.upHex);
const srgbNeutral = hexToSrgb01(COM_PHASE_PALETTE.neutralHex);
const srgbDown = hexToSrgb01(COM_PHASE_PALETTE.downHex);

/**
 * Pure helper mapping signed vertical CoM velocity (m/s) to linear RGB + phase tag.
 * Interpolates in perceptual sRGB before converting to linear RGB for Three.js vertex colors.
 */
export function comVelocityToLinearRgb(
  vyMs,
  deadbandMs = COM_TUBE_THRESHOLDS.deadbandMs,
  fullScaleMs = COM_TUBE_THRESHOLDS.fullScaleMs,
) {
  const vy = Number.isFinite(vyMs) ? vyMs : 0;
  let r = srgbNeutral[0];
  let g = srgbNeutral[1];
  let b = srgbNeutral[2];
  let phase = 'neutral';
  if (vy > deadbandMs) {
    const k = smoothstep(deadbandMs, fullScaleMs, vy);
    r = srgbNeutral[0] + (srgbUp[0] - srgbNeutral[0]) * k;
    g = srgbNeutral[1] + (srgbUp[1] - srgbNeutral[1]) * k;
    b = srgbNeutral[2] + (srgbUp[2] - srgbNeutral[2]) * k;
    phase = 'up';
  } else if (vy < -deadbandMs) {
    const k = smoothstep(deadbandMs, fullScaleMs, -vy);
    r = srgbNeutral[0] + (srgbDown[0] - srgbNeutral[0]) * k;
    g = srgbNeutral[1] + (srgbDown[1] - srgbNeutral[1]) * k;
    b = srgbNeutral[2] + (srgbDown[2] - srgbNeutral[2]) * k;
    phase = 'down';
  }
  return {
    rgb: [srgbToLinear(r), srgbToLinear(g), srgbToLinear(b)],
    phase,
  };
}

function createBoardTrackWashTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const W = 128;
  const H = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(W, H);
  const data = img.data;
  const hash = (a, b) => {
    const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  for (let y = 0; y < H; y++) {
    const v = y / H;
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      const innerFade = Math.min(1, u / 0.045);
      const outerFade = Math.min(1, (1 - u) / 0.025);
      const tailBerm = Math.exp(-Math.pow((u - 0.87) / 0.1, 2)) * 0.28;
      const baseDensity = Math.min(1, (0.84 + 0.14 * u + tailBerm) * innerFade * outerFade);
      const stripe =
        0.5 +
        0.5 *
          Math.sin(u * Math.PI * 15 + 0.55 * Math.sin(v * Math.PI * 4)) *
          (0.65 + 0.35 * Math.cos(v * Math.PI * 12));
      const grain = hash(Math.floor(x / 2), Math.floor(y / 3));
      const lum = Math.round(
        255 * clamp(0.82 + 0.14 * stripe - 0.08 * tailBerm + 0.05 * grain, 0.66, 1.0),
      );
      const alpha = Math.round(255 * clamp(baseDensity * (0.86 + 0.14 * stripe), 0, 1));
      const idx = (y * W + x) * 4;
      data[idx] = lum;
      data[idx + 1] = lum;
      data[idx + 2] = lum;
      data[idx + 3] = alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

function createOuterBellyGradientTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const W = 64;
  const H = 4;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(W, H);
  const data = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const u = x / (W - 1);
      const alpha = Math.round(255 * Math.pow(Math.max(0, 1 - u), 1.55));
      const idx = (y * W + x) * 4;
      data[idx] = 255;
      data[idx + 1] = 255;
      data[idx + 2] = 255;
      data[idx + 3] = alpha;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createCorduroySnowTexture(THREE) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#ebf2f8';
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 8) {
    ctx.fillStyle = y % 16 === 0 ? 'rgba(155, 184, 212, 0.26)' : 'rgba(255, 255, 255, 0.32)';
    ctx.fillRect(0, y, 512, 4);
  }
  for (let i = 0; i < 2200; i++) {
    const px = (i * 197) % 512;
    const py = (i * 353) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.45)' : 'rgba(162,188,214,0.22)';
    ctx.fillRect(px, py, 2, 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  // snowSurface.js uses 1 UV unit per 4 m; repeat=5 -> 0.8 m tile / 32 ridges = 2.5 cm groomer corduroy.
  tex.repeat.set(5, 5);
  tex.anisotropy = 4;
  return tex;
}

function ensureQuadBuffers(THREE, geo, state, maxVerts, withUv = true) {
  const needed = Math.max(maxVerts, 12);
  if (!state.posBuf || state.posBuf.length < needed * 3) {
    const prevCap = state.posBuf ? state.posBuf.length / 3 : 0;
    const cap = Math.max(needed, prevCap * 2, 2048);
    state.posBuf = new Float32Array(cap * 3);
    state.colBuf = new Float32Array(cap * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(state.posBuf, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(state.colBuf, 3));
    if (withUv) {
      state.uvBuf = new Float32Array(cap * 2);
      geo.setAttribute('uv', new THREE.BufferAttribute(state.uvBuf, 2));
    }
  }
  return state;
}

function writeTexturedQuad(state, vIdx, a, b, c, d, ca, cb, cc, cd, v0, v1) {
  const pts = [a, b, c, b, d, c];
  const cols = [ca, cb, cc, cb, cd, cc];
  const uvs = [
    [0, v0],
    [1, v0],
    [0, v1],
    [1, v0],
    [1, v1],
    [0, v1],
  ];
  for (let k = 0; k < 6; k++) {
    const o3 = (vIdx + k) * 3;
    state.posBuf[o3] = pts[k].x;
    state.posBuf[o3 + 1] = pts[k].y;
    state.posBuf[o3 + 2] = pts[k].z;
    state.colBuf[o3] = cols[k][0];
    state.colBuf[o3 + 1] = cols[k][1];
    state.colBuf[o3 + 2] = cols[k][2];
    if (state.uvBuf) {
      const o2 = (vIdx + k) * 2;
      state.uvBuf[o2] = uvs[k][0];
      state.uvBuf[o2 + 1] = uvs[k][1];
    }
  }
  return vIdx + 6;
}

export function createPocketV63Overlay(THREE, scene, environment) {
  const upY = new THREE.Vector3(0, 1, 0);
  const tmpDir = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();

  const orientCylinderBetween = (mesh, a, b, radiusScale = 1) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-5) {
      mesh.visible = false;
      return 0;
    }
    mesh.visible = true;
    mesh.position.set((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5);
    mesh.scale.set(radiusScale, len, radiusScale);
    tmpDir.set(dx / len, dy / len, dz / len);
    mesh.quaternion.setFromUnitVectors(upY, tmpDir);
    return len;
  };

  const root = new THREE.Group();
  root.name = 'PocketV63TrackAndComOverlay';
  scene.add(root);

  // Lazy-allocate canvas textures once on first active update so unused static scenes allocate zero GPU RAM.
  let texturesAttempted = false;
  let washTex = null;
  let sprayTex = null;
  let corduroyTex = null;
  const origGroundMap = environment?.ground?.material?.map ?? null;
  let corduroyApplied = false;
  const ensureTextures = () => {
    if (texturesAttempted) return;
    texturesAttempted = true;
    washTex = createBoardTrackWashTexture(THREE);
    if (washTex) {
      scrapeMesh.material.map = washTex;
      scrapeMesh.material.needsUpdate = true;
    }
    sprayTex = createOuterBellyGradientTexture(THREE);
    if (sprayTex) {
      sprayMesh.material.map = sprayTex;
      sprayMesh.material.needsUpdate = true;
    }
    corduroyTex = createCorduroySnowTexture(THREE);
  };

  // 1. L4 Snow Scrape + Tail Berm + Spray Wake + Dark-Cased Active Edge Groove
  const l4TrackGroup = new THREE.Group();
  l4TrackGroup.name = 'PocketL4SnowTrack';
  root.add(l4TrackGroup);

  const scrapeGeo = new THREE.BufferGeometry();
  const scrapeMesh = new THREE.Mesh(
    scrapeGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: washTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.64,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  scrapeMesh.frustumCulled = false;
  scrapeMesh.renderOrder = 2;

  const bermGeo = new THREE.BufferGeometry();
  const bermMesh = new THREE.Mesh(
    bermGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  bermMesh.frustumCulled = false;
  bermMesh.renderOrder = 3;

  const sprayGeo = new THREE.BufferGeometry();
  const sprayMesh = new THREE.Mesh(
    sprayGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      map: sprayTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  sprayMesh.frustumCulled = false;
  sprayMesh.renderOrder = 1;

  const carveUnderGeo = new THREE.BufferGeometry();
  const carveUnderMesh = new THREE.Mesh(
    carveUnderGeo,
    new THREE.MeshBasicMaterial({
      color: 0x111214,
      vertexColors: false,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  carveUnderMesh.frustumCulled = false;
  carveUnderMesh.renderOrder = 3;

  const carveCoreGeo = new THREE.BufferGeometry();
  const carveCoreMesh = new THREE.Mesh(
    carveCoreGeo,
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  carveCoreMesh.frustumCulled = false;
  carveCoreMesh.renderOrder = 4;

  l4TrackGroup.add(scrapeMesh, sprayMesh, bermMesh, carveUnderMesh, carveCoreMesh);
  const scrapeState = {};
  const bermState = {};
  const sprayState = {};
  const carveUnderState = {};
  const carveCoreState = {};

  // 2. 3D Resultant Force Triangle (Edge Contact -> CoM) + 3D Dashed Gravity Plumb
  const resultantGroup = new THREE.Group();
  resultantGroup.name = 'PocketResultantTriangle';
  root.add(resultantGroup);

  const unitCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  const resUnderMat = new THREE.MeshBasicMaterial({
    color: 0x111214,
    transparent: true,
    opacity: 0.84,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const resCoreMat = new THREE.MeshBasicMaterial({
    color: 0x9bcc15,
    transparent: true,
    opacity: 1,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const resShaftUnder = new THREE.Mesh(unitCylGeo, resUnderMat);
  resShaftUnder.renderOrder = 7;
  const resShaftCore = new THREE.Mesh(unitCylGeo, resCoreMat);
  resShaftCore.renderOrder = 8;

  const resHeadUnder = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.11, 12), resUnderMat);
  resHeadUnder.renderOrder = 7;
  const resHeadCore = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 12), resCoreMat);
  resHeadCore.renderOrder = 8;

  const resAnchorDisc = new THREE.Mesh(
    new THREE.RingGeometry(0.02, 0.044, 20),
    new THREE.MeshBasicMaterial({
      color: 0x9bcc15,
      side: THREE.DoubleSide,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  resAnchorDisc.rotation.x = -Math.PI / 2;
  resAnchorDisc.renderOrder = 8;

  resultantGroup.add(resShaftUnder, resShaftCore, resHeadUnder, resHeadCore, resAnchorDisc);

  const NUM_DASHES = 8;
  const dashUnderMat = new THREE.MeshBasicMaterial({
    color: 0x111214,
    transparent: true,
    opacity: 0.72,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const dashCoreMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.96,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const plumbDashes = [];
  for (let i = 0; i < NUM_DASHES; i++) {
    const under = new THREE.Mesh(unitCylGeo, dashUnderMat);
    under.renderOrder = 7;
    const core = new THREE.Mesh(unitCylGeo, dashCoreMat);
    core.renderOrder = 8;
    resultantGroup.add(under, core);
    plumbDashes.push({ under, core });
  }

  // 3. Snow-Plane Slip Angle & Travel Resultant Fork
  const slipGroup = new THREE.Group();
  slipGroup.name = 'PocketSlipVectorFork';
  root.add(slipGroup);

  const travelMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 1,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const boardMat = new THREE.MeshBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 1,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const arrowOutlineMat = new THREE.MeshBasicMaterial({
    color: 0x111214,
    transparent: true,
    opacity: 0.9,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const makeFlatArrow = (coreMat) => {
    const g = new THREE.Group();
    const shaftUnder = new THREE.Mesh(unitCylGeo, arrowOutlineMat);
    shaftUnder.renderOrder = 6;
    const shaftCore = new THREE.Mesh(unitCylGeo, coreMat);
    shaftCore.renderOrder = 7;
    const coneUnder = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.15, 12), arrowOutlineMat);
    coneUnder.renderOrder = 6;
    const coneCore = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.13, 12), coreMat);
    coneCore.renderOrder = 7;
    g.add(shaftUnder, shaftCore, coneUnder, coneCore);
    return { g, shaftUnder, shaftCore, coneUnder, coneCore, coreMat };
  };
  const travelVec = makeFlatArrow(travelMat);
  const boardVec = makeFlatArrow(boardMat);
  const wedgeGeo = new THREE.BufferGeometry();
  const WEDGE_SEGS = 16;
  const wedgePos = new Float32Array(WEDGE_SEGS * 3 * 3);
  wedgeGeo.setAttribute('position', new THREE.BufferAttribute(wedgePos, 3));
  const wedgeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.56,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const wedgeMesh = new THREE.Mesh(wedgeGeo, wedgeMat);
  wedgeMesh.frustumCulled = false;
  wedgeMesh.renderOrder = 5;
  slipGroup.add(wedgeMesh, travelVec.g, boardVec.g);

  // 4. 3D CoM Up/Down Phase Trailing Tube (Emerald = Up/Extending, Rose = Down/Flexing)
  const comTubeGroup = new THREE.Group();
  comTubeGroup.name = 'PocketComUpDownTube';
  root.add(comTubeGroup);

  const MAX_COM_HIST = 640;
  const TUBE_SIDES = 12;
  const makeTubeMesh = (side, order, fixedHex = null) => {
    const maxTris = MAX_COM_HIST * TUBE_SIDES * 2;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(maxTris * 3 * 3);
    const col = new Float32Array(maxTris * 3 * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (fixedHex === null) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setDrawRange(0, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: fixedHex === null ? 0xffffff : fixedHex,
      vertexColors: fixedHex === null,
      side,
      transparent: fixedHex !== null,
      opacity: fixedHex === null ? 1.0 : 0.72,
      depthWrite: fixedHex === null,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    return { mesh, geo, pos, col };
  };
  // Outward CCW winding: BackSide rim draws dark silhouette halo behind FrontSide vivid core.
  const comRimTube = makeTubeMesh(THREE.BackSide, 6, COM_PHASE_PALETTE.rimHex);
  const comCoreTube = makeTubeMesh(THREE.FrontSide, 7, null);
  comTubeGroup.add(comRimTube.mesh, comCoreTube.mesh);

  const ringCos = new Float32Array(TUBE_SIDES);
  const ringSin = new Float32Array(TUBE_SIDES);
  for (let s = 0; s < TUBE_SIDES; s++) {
    const a = (s / TUBE_SIDES) * Math.PI * 2;
    ringCos[s] = Math.cos(a);
    ringSin[s] = Math.sin(a);
  }

  let comHistory = [];
  let lastTrackKey = '';

  const colHeelScrape = hexToLinearRgb(THREE, 0x0369a1);
  const colToeScrape = hexToLinearRgb(THREE, 0xc2410c);
  const colHeelBerm = hexToLinearRgb(THREE, 0x082f49);
  const colToeBerm = hexToLinearRgb(THREE, 0x6c220c);
  const colHeelSpray = hexToLinearRgb(THREE, 0x38bdf8);
  const colToeSpray = hexToLinearRgb(THREE, 0xfb923c);
  const colHeelCarve = hexToLinearRgb(THREE, 0x38bdf8);
  const colToeCarve = hexToLinearRgb(THREE, 0xfb923c);
  const colFlatCarve = hexToLinearRgb(THREE, 0x94a3b8);

  function updateL4SnowTracks(samples, support, cutWeight, enabled, hidden, frontFootPivot = 0) {
    l4TrackGroup.visible = enabled && !hidden;
    if (!enabled || hidden || !Array.isArray(samples) || samples.length < 3) {
      scrapeGeo.setDrawRange(0, 0);
      bermGeo.setDrawRange(0, 0);
      sprayGeo.setDrawRange(0, 0);
      carveUnderGeo.setDrawRange(0, 0);
      carveCoreGeo.setDrawRange(0, 0);
      return;
    }

    const effCut = clamp(cutWeight, 0, 1);
    const skidScale = Math.max(0, 1 - effCut);
    const skidEnv = effCut >= 0.94 || skidScale <= 0.06 ? 0 : skidScale / (1 + 0.32 * skidScale);
    const n = samples.length;
    const maxVerts = (n + 4) * 6;

    ensureQuadBuffers(THREE, scrapeGeo, scrapeState, maxVerts, true);
    ensureQuadBuffers(THREE, bermGeo, bermState, maxVerts, false);
    ensureQuadBuffers(THREE, sprayGeo, sprayState, maxVerts, true);
    ensureQuadBuffers(THREE, carveUnderGeo, carveUnderState, maxVerts, false);
    ensureQuadBuffers(THREE, carveCoreGeo, carveCoreState, maxVerts, false);

    const underHalf = effCut >= 0.85 ? 0.025 : 0.017;
    const coreHalf = effCut >= 0.85 ? 0.013 : 0.009;

    const proj = (x, z, lift) => support.point({ x, y: lift, z });
    const rowSide = (row) => {
      if (!row || row.airborne) return 0;
      const roll = row.boardRollDeg ?? row._trackMeta?.boardRollDeg ?? 0;
      if (Math.abs(roll) < 2.2) return 0;
      const e = row.activeEdge ?? row._trackMeta?.activeEdge;
      if (e === 'heel') return -1;
      if (e === 'toe') return 1;
      return roll < 0 ? -1 : 1;
    };

    const txArr = new Float64Array(n);
    const tzArr = new Float64Array(n);
    const crossArr = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const p0 = samples[Math.max(0, i - 1)].centre;
      const p2 = samples[Math.min(n - 1, i + 1)].centre;
      const tx = p2.x - p0.x;
      const tz = p2.z - p0.z;
      const tl = Math.hypot(tx, tz) || 1;
      txArr[i] = tx / tl;
      tzArr[i] = tz / tl;
      if (i > 0 && i < n - 1) {
        const p1 = samples[i].centre;
        crossArr[i] = (p1.x - p0.x) * (p2.z - p1.z) - (p1.z - p0.z) * (p2.x - p1.x);
      }
    }
    crossArr[0] = crossArr[1];
    crossArr[n - 1] = crossArr[n - 2];

    // Partition into smooth curvature lobes at fractional inflection crossings so the outer
    // thin rail stays strictly single-inflection with zero double curves.
    const crossings = [0];
    const lobeSigns = [];
    let prevCrossIdx = 0;
    let prevCrossSign = 0;
    for (let i = 0; i < n; i++) {
      if (Math.abs(crossArr[i]) < 1e-7) continue;
      const s = -Math.sign(crossArr[i]);
      if (prevCrossSign === 0) {
        prevCrossSign = s;
        lobeSigns.push(s);
      } else if (s !== prevCrossSign) {
        const c0 = Math.abs(crossArr[prevCrossIdx]);
        const c1 = Math.abs(crossArr[i]);
        const frac =
          c0 + c1 > 0
            ? prevCrossIdx + (i - prevCrossIdx) * (c0 / (c0 + c1))
            : 0.5 * (prevCrossIdx + i);
        crossings.push(frac);
        prevCrossSign = s;
        lobeSigns.push(s);
      }
      prevCrossIdx = i;
    }
    crossings.push(n - 1);

    const signedOutOffset = new Float64Array(n);
    const signedInOffset = new Float64Array(n);
    const lobeU = new Float64Array(n);
    const lobeIdx = new Int32Array(n).fill(-1);
    const pPivot = clamp(Number.isFinite(frontFootPivot) ? frontFootPivot : 0, 0, 0.5) * skidScale;
    const pivotSkew = clamp(0.68 * pPivot, 0, 0.23);

    if (skidEnv > 0 && lobeSigns.length > 0) {
      for (let L = 0; L < lobeSigns.length; L++) {
        const i0 = crossings[L];
        const i1 = crossings[L + 1];
        const lastRoll = Math.abs(
          samples[n - 1].boardRollDeg ?? samples[n - 1]._trackMeta?.boardRollDeg ?? 0,
        );
        const span =
          L === lobeSigns.length - 1 && lobeSigns.length >= 2 && lastRoll > 4
            ? Math.max(1e-6, i1 - i0, crossings[L] - crossings[L - 1])
            : Math.max(1e-6, i1 - i0);
        const startSample = L === 0 ? 0 : Math.ceil(i0);
        const endSample = L === lobeSigns.length - 1 ? n - 1 : Math.floor(i1);
        for (let i = startSample; i <= endSample; i++) {
          const u = clamp((i - i0) / span, 0, 1);
          const arch = Math.sin(Math.PI * u) * (1 + pivotSkew * Math.cos(Math.PI * u));
          signedOutOffset[i] = lobeSigns[L] * 0.148 * skidEnv * arch;
          signedInOffset[i] = -lobeSigns[L] * 0.152 * skidEnv * arch;
          lobeU[i] = u;
          lobeIdx[i] = L;
        }
      }
    } else if (skidEnv > 0) {
      let runStart = -1;
      let runSide = 0;
      let runCount = 0;
      const flushStraightRun = (start, end, side) => {
        const count = end - start + 1;
        if (count < 3) return;
        const rIdx = runCount++;
        for (let k = 0; k < count; k++) {
          const i = start + k;
          const u = k / Math.max(1, count - 1);
          const taper = Math.sin(Math.PI * u);
          signedOutOffset[i] = side * 0.145 * skidEnv * taper;
          signedInOffset[i] = -side * 0.15 * skidEnv * taper;
          lobeU[i] = u;
          lobeIdx[i] = rIdx;
        }
      };
      for (let i = 0; i < n; i++) {
        const side = rowSide(samples[i]);
        if (side === 0) {
          if (runStart >= 0) flushStraightRun(runStart, i - 1, runSide);
          runStart = -1;
          runSide = 0;
        } else if (runStart < 0 || side !== runSide) {
          if (runStart >= 0) flushStraightRun(runStart, i - 1, runSide);
          runStart = i;
          runSide = side;
        }
      }
      if (runStart >= 0) flushStraightRun(runStart, n - 1, runSide);
    }

    let cuV = 0;
    let ccV = 0;
    let prevCU_L = null;
    let prevCU_R = null;
    let prevCC_L = null;
    let prevCC_R = null;
    let prevCol = colFlatCarve;

    // Place the thin crisp cased track on the outer boundary of the swept snow track.
    for (let i = 0; i < n; i++) {
      const row = samples[i];
      const nx = -tzArr[i];
      const nz = txArr[i];
      const s = rowSide(row);
      const col = s < 0 ? colHeelCarve : s > 0 ? colToeCarve : colFlatCarve;
      const ax = row.centre.x + nx * signedOutOffset[i];
      const az = row.centre.z + nz * signedOutOffset[i];
      const uL = proj(ax - nx * underHalf, az - nz * underHalf, 0.0062);
      const uR = proj(ax + nx * underHalf, az + nz * underHalf, 0.0062);
      const cL = proj(ax - nx * coreHalf, az - nz * coreHalf, 0.0074);
      const cR = proj(ax + nx * coreHalf, az + nz * coreHalf, 0.0074);
      if (prevCU_L) {
        cuV = writeTexturedQuad(
          carveUnderState,
          cuV,
          prevCU_L,
          prevCU_R,
          uL,
          uR,
          colFlatCarve,
          colFlatCarve,
          colFlatCarve,
          colFlatCarve,
          0,
          1,
        );
        ccV = writeTexturedQuad(
          carveCoreState,
          ccV,
          prevCC_L,
          prevCC_R,
          cL,
          cR,
          prevCol,
          prevCol,
          col,
          col,
          0,
          1,
        );
      }
      prevCU_L = uL;
      prevCU_R = uR;
      prevCC_L = cL;
      prevCC_R = cR;
      prevCol = col;
    }
    carveUnderGeo.attributes.position.needsUpdate = true;
    carveUnderGeo.setDrawRange(0, cuV);
    carveCoreGeo.attributes.position.needsUpdate = true;
    carveCoreGeo.attributes.color.needsUpdate = true;
    carveCoreGeo.setDrawRange(0, ccV);

    if (skidEnv <= 0) {
      scrapeGeo.setDrawRange(0, 0);
      bermGeo.setDrawRange(0, 0);
      sprayGeo.setDrawRange(0, 0);
      return;
    }

    const segments = [];
    let curSeg = null;
    for (let i = 0; i < n; i++) {
      const row = samples[i];
      const side = rowSide(row);
      const lid = lobeIdx[i];
      const active =
        side !== 0 &&
        lid >= 0 &&
        !row.airborne &&
        Math.abs(signedOutOffset[i] - signedInOffset[i]) > 1e-4;
      if (!active) {
        if (curSeg) segments.push(curSeg);
        curSeg = null;
        continue;
      }
      if (!curSeg || curSeg.lobe !== lid || curSeg.side !== side) {
        if (curSeg) segments.push(curSeg);
        curSeg = { lobe: lid, side, start: i, end: i };
      } else {
        curSeg.end = i;
      }
    }
    if (curSeg) segments.push(curSeg);

    let scV = 0;
    let bmV = 0;
    let spV = 0;

    for (const seg of segments) {
      const count = seg.end - seg.start + 1;
      if (count < 3) continue;

      const isHeel = seg.side < 0;
      const scrapeCol = isHeel ? colHeelScrape : colToeScrape;
      const bermCol = isHeel ? colHeelBerm : colToeBerm;
      const sprayCol = isHeel ? colHeelSpray : colToeSpray;

      let arcLen = 0;
      let prevV = 0;
      let prevIn = null;
      let prevOut = null;
      let prevBermIn = null;
      let prevBermOut = null;
      let prevSprayBase = null;
      let prevSprayOut = null;

      for (let k = 0; k < count; k++) {
        const idx = seg.start + k;
        const row = samples[idx];
        const prevRow = samples[Math.max(seg.start, idx - 1)];
        if (k > 0) {
          arcLen += Math.hypot(row.centre.x - prevRow.centre.x, row.centre.z - prevRow.centre.z);
        }

        const baseNx = -tzArr[idx];
        const baseNz = txArr[idx];
        const inOff = signedInOffset[idx];
        const outOff = signedOutOffset[idx];
        const outSign = outOff >= inOff ? 1 : -1;
        const outNx = outSign * baseNx;
        const outNz = outSign * baseNz;
        const spanM = Math.abs(outOff - inOff);

        const inX = row.centre.x + baseNx * inOff;
        const inZ = row.centre.z + baseNz * inOff;
        const outX = row.centre.x + baseNx * outOff;
        const outZ = row.centre.z + baseNz * outOff;

        const cutWidth = Math.min(spanM * 0.16, 0.018);
        const bermOutX = inX + outNx * cutWidth;
        const bermOutZ = inZ + outNz * cutWidth;

        const u = lobeU[idx];
        const apexFocus = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 2.2);
        const ageSamples = n - 1 - idx;
        const sprayRamp = smoothstep(2, 14, ageSamples);
        const sprayWidth = spanM * 0.16 * apexFocus * sprayRamp;
        const sprayOutX = outX + outNx * sprayWidth;
        const sprayOutZ = outZ + outNz * sprayWidth;

        const pIn = proj(inX, inZ, 0.0048);
        const pOut = proj(outX, outZ, 0.0048);
        const pBermIn = proj(inX, inZ, 0.0056);
        const pBermOut = proj(bermOutX, bermOutZ, 0.0056);
        const pSprayOut = proj(sprayOutX, sprayOutZ, 0.0042);

        const curV = arcLen * 0.72;
        if (prevIn) {
          scV = writeTexturedQuad(
            scrapeState,
            scV,
            prevIn,
            prevOut,
            pIn,
            pOut,
            scrapeCol,
            scrapeCol,
            scrapeCol,
            scrapeCol,
            prevV,
            curV,
          );
          bmV = writeTexturedQuad(
            bermState,
            bmV,
            prevBermIn,
            prevBermOut,
            pBermIn,
            pBermOut,
            bermCol,
            bermCol,
            bermCol,
            bermCol,
            prevV,
            curV,
          );
        }
        if (sprayWidth > 0.003) {
          if (prevSprayBase) {
            spV = writeTexturedQuad(
              sprayState,
              spV,
              prevSprayBase,
              prevSprayOut,
              pOut,
              pSprayOut,
              sprayCol,
              sprayCol,
              sprayCol,
              sprayCol,
              prevV,
              curV,
            );
          }
          prevSprayBase = pOut;
          prevSprayOut = pSprayOut;
        } else {
          prevSprayBase = null;
          prevSprayOut = null;
        }
        prevIn = pIn;
        prevOut = pOut;
        prevBermIn = pBermIn;
        prevBermOut = pBermOut;
        prevV = curV;
      }
    }

    scrapeGeo.attributes.position.needsUpdate = true;
    scrapeGeo.attributes.color.needsUpdate = true;
    scrapeGeo.attributes.uv.needsUpdate = true;
    scrapeGeo.setDrawRange(0, scV);

    bermGeo.attributes.position.needsUpdate = true;
    bermGeo.attributes.color.needsUpdate = true;
    bermGeo.setDrawRange(0, bmV);

    sprayGeo.attributes.position.needsUpdate = true;
    sprayGeo.attributes.color.needsUpdate = true;
    sprayGeo.attributes.uv.needsUpdate = true;
    sprayGeo.setDrawRange(0, spV);
  }

  function updateResultantTriangle(comWorld, comFoot, contactWorld, enabled, hidden) {
    let resultantTiltDeg = 0;
    if (comWorld && contactWorld) {
      const d = comWorld.clone().sub(contactWorld);
      resultantTiltDeg = Math.atan2(Math.hypot(d.x, d.z), Math.max(0.05, d.y)) * RAD2DEG;
    }
    resultantGroup.visible = enabled && !hidden && Boolean(comWorld && comFoot && contactWorld);
    if (!resultantGroup.visible) return { resultantTiltDeg };

    const from = contactWorld.clone();
    from.y += 0.014;
    const to = comWorld.clone();
    const diff = to.clone().sub(from);
    const totalLen = diff.length();
    if (totalLen < 0.08) {
      resultantGroup.visible = false;
      return { resultantTiltDeg: 0 };
    }
    const dir = diff.clone().divideScalar(totalLen);
    const shaftEnd = to.clone().addScaledVector(dir, -0.08);
    orientCylinderBetween(resShaftUnder, from, shaftEnd, 0.0155);
    orientCylinderBetween(resShaftCore, from, shaftEnd, 0.0095);

    const coneMid = to.clone().addScaledVector(dir, -0.045);
    resHeadUnder.position.copy(coneMid);
    resHeadUnder.quaternion.setFromUnitVectors(upY, dir);
    resHeadCore.position.copy(coneMid);
    resHeadCore.quaternion.setFromUnitVectors(upY, dir);
    resAnchorDisc.position.set(from.x, from.y + 0.004, from.z);

    const dropLen = Math.max(0, comWorld.y - comFoot.y);
    for (let i = 0; i < NUM_DASHES; i++) {
      const f0 = i / NUM_DASHES + 0.025;
      const f1 = (i + 0.62) / NUM_DASHES;
      tmpA.set(comWorld.x, comFoot.y + dropLen * f0, comWorld.z);
      tmpB.set(comWorld.x, comFoot.y + dropLen * f1, comWorld.z);
      orientCylinderBetween(plumbDashes[i].under, tmpA, tmpB, 0.012);
      orientCylinderBetween(plumbDashes[i].core, tmpA, tmpB, 0.0072);
    }

    const horiz = Math.hypot(diff.x, diff.z);
    resultantTiltDeg = Math.atan2(horiz, Math.max(0.05, diff.y)) * RAD2DEG;
    return { resultantTiltDeg };
  }

  function updateSlipFork(originSnow, travelDir, boardFwdDir, activeEdge, enabled, hidden) {
    let absDeg = 0;
    const tDir = travelDir ? new THREE.Vector3(travelDir.x, 0, travelDir.z) : new THREE.Vector3();
    const bDir = boardFwdDir
      ? new THREE.Vector3(boardFwdDir.x, 0, boardFwdDir.z)
      : new THREE.Vector3();
    const validDirs = tDir.lengthSq() >= 1e-6 && bDir.lengthSq() >= 1e-6;
    if (validDirs) {
      tDir.normalize();
      bDir.normalize();
      absDeg =
        Math.abs(wrapAnglePi(Math.atan2(bDir.x, bDir.z) - Math.atan2(tDir.x, tDir.z))) * RAD2DEG;
    }
    slipGroup.visible = enabled && !hidden && Boolean(originSnow) && validDirs;
    if (!slipGroup.visible) return { slipAngleDeg: absDeg };

    boardVec.coreMat.color.setHex(
      activeEdge === 'heel' ? 0x0ea5e9 : activeEdge === 'toe' ? 0xf97316 : 0x64748b,
    );

    const base = new THREE.Vector3(originSnow.x, originSnow.y + 0.032, originSnow.z);
    const len = 1.05;
    const placeArrow = (arr, dir) => {
      const shaftEnd = base.clone().addScaledVector(dir, len - 0.12);
      const conePos = base.clone().addScaledVector(dir, len - 0.06);
      orientCylinderBetween(arr.shaftUnder, base, shaftEnd, 0.02);
      orientCylinderBetween(arr.shaftCore, base, shaftEnd, 0.0155);
      arr.coneUnder.position.copy(conePos);
      arr.coneUnder.quaternion.setFromUnitVectors(upY, dir);
      arr.coneCore.position.copy(conePos);
      arr.coneCore.quaternion.setFromUnitVectors(upY, dir);
    };
    placeArrow(travelVec, tDir);
    placeArrow(boardVec, bDir);

    const aTravel = Math.atan2(tDir.x, tDir.z);
    const aBoard = Math.atan2(bDir.x, bDir.z);
    const delta = wrapAnglePi(aBoard - aTravel);

    if (absDeg < 1.5) {
      wedgeMesh.visible = false;
    } else {
      wedgeMesh.visible = true;
      const r = 0.82;
      const y = originSnow.y + 0.024;
      const posArr = wedgeGeo.attributes.position.array;
      for (let i = 0; i < WEDGE_SEGS; i++) {
        const ang0 = aTravel + (delta * i) / WEDGE_SEGS;
        const ang1 = aTravel + (delta * (i + 1)) / WEDGE_SEGS;
        const o = i * 9;
        posArr[o] = base.x;
        posArr[o + 1] = y;
        posArr[o + 2] = base.z;
        posArr[o + 3] = base.x + Math.sin(ang0) * r;
        posArr[o + 4] = y;
        posArr[o + 5] = base.z + Math.cos(ang0) * r;
        posArr[o + 6] = base.x + Math.sin(ang1) * r;
        posArr[o + 7] = y;
        posArr[o + 8] = base.z + Math.cos(ang1) * r;
      }
      wedgeGeo.attributes.position.needsUpdate = true;
    }
    return { slipAngleDeg: absDeg };
  }

  function updateComZTube(
    comWorld,
    signalM,
    phase,
    cycles,
    durationSec,
    trackKey,
    enabled,
    hidden,
    deadbandMs = COM_TUBE_THRESHOLDS.deadbandMs,
    fullScaleMs = COM_TUBE_THRESHOLDS.fullScaleMs,
  ) {
    comTubeGroup.visible = enabled && !hidden && Boolean(comWorld);
    if (!enabled || hidden || !comWorld) {
      comRimTube.geo.setDrawRange(0, 0);
      comCoreTube.geo.setDrawRange(0, 0);
      return {
        comTrailPoints: 0,
        comUpFraction: 0,
        comDownFraction: 0,
        comPeakVyMs: 0,
      };
    }

    const loopSec =
      Number.isFinite(durationSec) && durationSec > 0
        ? durationSec
        : Math.max(1, Number.isFinite(cycles) ? cycles : 4) * TURN_PAIR_SEC;
    const prev = comHistory.at(-1);
    const teleported = prev && prev.p.distanceToSquared(comWorld) > 2.25;
    const phaseJumped = prev && phase - prev.phase > 0.06;
    if (trackKey !== lastTrackKey || teleported || phaseJumped) {
      comHistory = [];
      lastTrackKey = trackKey;
    } else if (comHistory.length > 0 && phase < comHistory.at(-1).phase - 1e-5) {
      // Backwards scrub: trim history back to the scrubbed playhead so trail never goes stale.
      while (comHistory.length > 0 && comHistory.at(-1).phase > phase + 1e-5) {
        comHistory.pop();
      }
    }

    const latest = comHistory.at(-1);
    const dPhase = latest ? phase - latest.phase : 0;
    if (
      !latest ||
      (dPhase > 1e-5 &&
        (latest.p.distanceToSquared(comWorld) > 0.000225 || Math.abs(signalM - latest.h) > 0.002))
    ) {
      const dtAuthored = latest ? Math.max(0.008, dPhase * loopSec) : 0.033;
      const rawVy = latest ? clamp((signalM - latest.h) / dtAuthored, -1.5, 1.5) : 0;
      comHistory.push({
        p: comWorld.clone(),
        h: signalM,
        phase,
        vy: rawVy,
      });
      if (comHistory.length > MAX_COM_HIST) comHistory.shift();
    }

    const tailSaved = comHistory.at(-1);
    const tipDistSq = tailSaved ? tailSaved.p.distanceToSquared(comWorld) : 0;
    const hasLiveAdvance = Boolean(tailSaved && phase > tailSaved.phase + 1e-6 && tipDistSq > 1e-8);
    let renderPts = comHistory;
    if (hasLiveAdvance && comHistory.length >= 2) {
      const refPrev = tipDistSq < 0.000064 ? comHistory[comHistory.length - 2] : tailSaved;
      const liveVy = clamp(
        (signalM - refPrev.h) / Math.max(0.008, (phase - refPrev.phase) * loopSec),
        -1.5,
        1.5,
      );
      const livePt = { p: comWorld, h: signalM, phase, vy: liveVy };
      renderPts =
        tipDistSq < 0.000064 ? [...comHistory.slice(0, -1), livePt] : [...comHistory, livePt];
    }
    const m = renderPts.length;
    if (m < 3) {
      comRimTube.geo.setDrawRange(0, 0);
      comCoreTube.geo.setDrawRange(0, 0);
      return {
        comTrailPoints: m,
        comUpFraction: 0,
        comDownFraction: 0,
        comPeakVyMs: 0,
      };
    }

    // 3-point central-difference vertical CoM / leg velocity in turn-period time (speed-invariant)
    const smoothVy = new Float32Array(m);
    let upCount = 0;
    let downCount = 0;
    let peakVy = 0;
    for (let i = 0; i < m; i++) {
      const i0 = Math.max(0, i - 1);
      const i1 = Math.min(m - 1, i + 1);
      const dp = renderPts[i1].phase - renderPts[i0].phase;
      const vy =
        dp > 1e-5
          ? clamp((renderPts[i1].h - renderPts[i0].h) / (dp * loopSec), -1.5, 1.5)
          : renderPts[i].vy;
      smoothVy[i] = vy;
      if (Math.abs(vy) > peakVy) peakVy = Math.abs(vy);
      if (vy > deadbandMs) upCount++;
      else if (vy < -deadbandMs) downCount++;
    }

    const writeTube = (tube, radiusMul, useColor) => {
      let vi = 0;
      const maxVerts = tube.pos.length / 3;
      const tVec = new THREE.Vector3();
      const nVec = new THREE.Vector3();
      const bVec = new THREE.Vector3();
      const altRef = new THREE.Vector3(1, 0, 0);
      const prevRing = Array.from({ length: TUBE_SIDES }, () => new THREE.Vector3());
      const curRing = Array.from({ length: TUBE_SIDES }, () => new THREE.Vector3());
      let prevCol = comVelocityToLinearRgb(0, deadbandMs, fullScaleMs).rgb;

      for (let i = 0; i < m; i++) {
        const pPrev = renderPts[Math.max(0, i - 1)].p;
        const pNext = renderPts[Math.min(m - 1, i + 1)].p;
        tVec.subVectors(pNext, pPrev);
        if (tVec.lengthSq() < 1e-8) tVec.set(0, 0, 1);
        else tVec.normalize();
        const ref = Math.abs(tVec.y) > 0.92 ? altRef : upY;
        nVec.crossVectors(tVec, ref).normalize();
        bVec.crossVectors(tVec, nVec).normalize();

        const age = i / Math.max(1, m - 1);
        const radius = (0.007 + 0.019 * age) * radiusMul;
        const { rgb: col } = comVelocityToLinearRgb(smoothVy[i], deadbandMs, fullScaleMs);

        const c = renderPts[i].p;
        for (let s = 0; s < TUBE_SIDES; s++) {
          curRing[s]
            .copy(c)
            .addScaledVector(nVec, ringCos[s] * radius)
            .addScaledVector(bVec, ringSin[s] * radius);
        }
        if (i > 0) {
          if (vi + TUBE_SIDES * 6 > maxVerts) break;
          for (let s = 0; s < TUBE_SIDES; s++) {
            const sNext = (s + 1) % TUBE_SIDES;
            const a = prevRing[s];
            const b = prevRing[sNext];
            const d = curRing[s];
            const e = curRing[sNext];
            // Right-handed basis (n, b, t): (b-a) x (d-a) = +N_out (outward CCW FrontFace).
            const pts = [a, b, d, b, e, d];
            const cols = [prevCol, prevCol, col, prevCol, col, col];
            for (let k = 0; k < 6; k++) {
              const o = (vi + k) * 3;
              tube.pos[o] = pts[k].x;
              tube.pos[o + 1] = pts[k].y;
              tube.pos[o + 2] = pts[k].z;
              if (useColor) {
                tube.col[o] = cols[k][0];
                tube.col[o + 1] = cols[k][1];
                tube.col[o + 2] = cols[k][2];
              }
            }
            vi += 6;
          }
        }
        for (let s = 0; s < TUBE_SIDES; s++) prevRing[s].copy(curRing[s]);
        prevCol = col;
      }
      tube.geo.attributes.position.needsUpdate = true;
      if (useColor) tube.geo.attributes.color.needsUpdate = true;
      tube.geo.setDrawRange(0, vi);
    };

    writeTube(comRimTube, 1.38, false);
    writeTube(comCoreTube, 1.0, true);

    return {
      comTrailPoints: m,
      comUpFraction: Number((upCount / m).toFixed(2)),
      comDownFraction: Number((downCount / m).toFixed(2)),
      comPeakVyMs: Number(peakVy.toFixed(3)),
    };
  }

  function applyCorduroy(enabled) {
    if (!environment?.ground?.material) return;
    if (enabled) {
      if (!corduroyTex) return;
      if (!corduroyApplied) {
        environment.ground.material.map = corduroyTex;
        environment.ground.material.needsUpdate = true;
        corduroyApplied = true;
      }
      // Keep pure white tint every frame so traverseScene3d's base snow tint never flickers on frame 2+.
      environment.ground.material.color.setHex(0xffffff);
    } else if (corduroyApplied) {
      environment.ground.material.map = origGroundMap;
      environment.ground.material.color.setHex(0xe9f0f6);
      environment.ground.material.needsUpdate = true;
      corduroyApplied = false;
    }
  }

  return {
    update({
      samples,
      support,
      cutWeight,
      frontFootPivot = 0,
      comWorld,
      comFoot,
      comHeightM,
      comLegLengthM,
      edgeChange,
      contactWorld,
      worldPosition,
      travelDirection,
      boardForwardDirection,
      activeEdge,
      phase,
      cycles,
      durationSec,
      trackKey,
      hidden,
      airborne = false,
      layers = {},
      legacyNodes,
    }) {
      const L = {
        scrapeBerm: layers.scrapeBerm !== false,
        resultant3d: layers.resultant3d !== false,
        slipFork: layers.slipFork !== false,
        comZTube: layers.comZTube !== false,
        corduroy: layers.corduroy !== false,
        suppressLegacyWhenOff: layers.suppressLegacyWhenOff === true,
      };
      if (!hidden && (L.scrapeBerm || L.corduroy)) {
        ensureTextures();
      }

      // Keep corduroy ground stable even on airborne frames; only disable when overlay itself is hidden.
      applyCorduroy(Boolean(L.corduroy) && !hidden);
      const trackHidden = Boolean(hidden || airborne);
      const effPivot = clamp(Number.isFinite(frontFootPivot) ? frontFootPivot : 0, 0, 0.5);
      updateL4SnowTracks(samples, support, cutWeight, Boolean(L.scrapeBerm), trackHidden, effPivot);

      if (legacyNodes) {
        const useL4 = Boolean(L.scrapeBerm) && !trackHidden;
        const hideLegacyTracks = L.suppressLegacyWhenOff && !L.scrapeBerm;
        const showLegacyTracks = !useL4 && !trackHidden && !hideLegacyTracks;
        if (legacyNodes.squigglesBananaGroup) {
          legacyNodes.squigglesBananaGroup.visible = showLegacyTracks;
        }
        if (legacyNodes.apexDotGroup) {
          legacyNodes.apexDotGroup.visible = !trackHidden && !hideLegacyTracks;
        }
        if (legacyNodes.trackBand) legacyNodes.trackBand.visible = showLegacyTracks;
        if (legacyNodes.leftTrack) legacyNodes.leftTrack.visible = showLegacyTracks;
        if (legacyNodes.rightTrack) legacyNodes.rightTrack.visible = showLegacyTracks;
        if (legacyNodes.trail) legacyNodes.trail.visible = showLegacyTracks;
        const hideLegacyForce = L.suppressLegacyWhenOff && !L.resultant3d;
        if (legacyNodes.gravity) {
          legacyNodes.gravity.visible =
            !L.resultant3d && !hideLegacyForce && Boolean(comWorld) && !trackHidden;
        }
        if (legacyNodes.plumbTieGroup) {
          legacyNodes.plumbTieGroup.visible = !trackHidden && !hideLegacyForce;
        }
        const hideLegacySlip = L.suppressLegacyWhenOff && !L.slipFork;
        if (legacyNodes.travelArrow) {
          legacyNodes.travelArrow.visible = !L.slipFork && !hideLegacySlip && !trackHidden;
        }
      }

      const resInfo = updateResultantTriangle(
        comWorld,
        comFoot,
        contactWorld,
        Boolean(L.resultant3d),
        trackHidden,
      );
      const slipInfo = updateSlipFork(
        worldPosition,
        travelDirection,
        boardForwardDirection,
        activeEdge,
        Boolean(L.slipFork),
        trackHidden,
      );
      // Down-Unweighting (steady-CoM cross-under) colors by radial leg extension/flexion rate;
      // Up-Unweighting & Mid-Weighting color by world snow-normal CoM vertical velocity so the
      // visibly rising/falling 3D CoM wave stays vividly emerald/rose across Duck, Posi, Alpine,
      // and 0%-100% inclination.
      const useLegSignal = edgeChange === 'retraction' && Number.isFinite(comLegLengthM);
      const comSignalMode = useLegSignal ? 'leg-extension' : 'com-world-height';
      const comSignalM = useLegSignal
        ? comLegLengthM
        : Number.isFinite(comHeightM)
          ? comHeightM
          : (comLegLengthM ?? 0.9);
      const comDeadband = useLegSignal
        ? COM_TUBE_THRESHOLDS.legDeadbandMs
        : COM_TUBE_THRESHOLDS.deadbandMs;
      const comFullScale = useLegSignal
        ? COM_TUBE_THRESHOLDS.legFullScaleMs
        : COM_TUBE_THRESHOLDS.fullScaleMs;
      const comInfo = updateComZTube(
        comWorld,
        comSignalM,
        phase,
        cycles,
        durationSec,
        `${trackKey}|${comSignalMode}`,
        Boolean(L.comZTube),
        trackHidden,
        comDeadband,
        comFullScale,
      );

      return {
        layers: L,
        frontFootPivot: effPivot,
        comSignalMode,
        resultantTiltDeg: Number(resInfo.resultantTiltDeg.toFixed(1)),
        slipAngleDeg: Number(slipInfo.slipAngleDeg.toFixed(1)),
        ...comInfo,
      };
    },
    dispose() {
      applyCorduroy(false);
      washTex?.dispose();
      sprayTex?.dispose();
      corduroyTex?.dispose();
      const geos = new Set();
      const mats = new Set();
      root.traverse((obj) => {
        if (obj.geometry) geos.add(obj.geometry);
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m && mats.add(m));
        else if (obj.material) mats.add(obj.material);
      });
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      root.parent?.remove(root);
    },
  };
}

export function createTailLowCameraController(THREE) {
  let initialized = false;
  let sprungYaw = 0;
  let sprungRollRad = 0;
  let sprungHeaveY = 0;
  let lastTimeMs = 0;
  let lastPhase = -1;

  // Cam 1: Horizon-Sprung Tail Chase (15% roll coupling + smooth 0.26s yaw spring so short turns stay calm).
  // Positioned at hip height (yOffset >= targetY) so elevation stays >= 0 deg and drag exit to Orbit never jumps pitch.
  const spec = {
    name: 'Horizon-Sprung Tail Chase',
    zOffset: -2.48,
    yOffset: 0.92,
    targetY: 0.84,
    targetZ: 0.06,
    fov: 48,
    tauYaw: 0.26,
    tauRoll: 0.14,
    rollCoupling: 0.15,
    heaveCoupling: 0.25,
  };

  return {
    reset() {
      initialized = false;
    },
    apply({
      camera,
      support,
      worldPosition,
      headingRad,
      boardRollDeg,
      pelvisHeightM,
      zoom = 1,
      phase = 0,
      aspect = 1.5,
    }) {
      const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const wallDt = initialized ? clamp((nowMs - lastTimeMs) / 1000, 0.004, 0.08) : 0.016;
      const dPhase = initialized ? Math.abs(phase - lastPhase) : 0;
      const looped =
        initialized && (phase < lastPhase - 0.12 || dPhase > 0.15 || nowMs - lastTimeMs > 500);
      const dt = Math.max(wallDt, dPhase * 8.0);
      lastTimeMs = nowMs;
      lastPhase = phase;

      const targetRollRad = (boardRollDeg || 0) * DEG2RAD;
      const targetHeave = Number.isFinite(pelvisHeightM) ? pelvisHeightM - 0.84 : 0;

      if (!initialized || looped) {
        sprungYaw = headingRad;
        sprungRollRad = targetRollRad;
        sprungHeaveY = targetHeave;
        initialized = true;
      } else {
        const aYaw = 1 - Math.exp(-dt / spec.tauYaw);
        const aRoll = 1 - Math.exp(-dt / spec.tauRoll);
        sprungYaw = wrapAnglePi(sprungYaw + wrapAnglePi(headingRad - sprungYaw) * aYaw);
        sprungRollRad += (targetRollRad - sprungRollRad) * aRoll;
        sprungHeaveY += (targetHeave - sprungHeaveY) * aRoll;
      }

      // Mild portrait pull-back (pocketCameraZoom already scales zoom on aspect < 0.65).
      const aspectPull = clamp(0.76 / Math.max(0.45, aspect), 1.0, 1.14);
      const safeZoom = clamp(zoom || 1, 0.55, 2.2);
      const zDist = (spec.zOffset * aspectPull) / safeZoom;

      const yawQuat = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        sprungYaw,
      );
      const frameQuat = support.rotation.clone().multiply(yawQuat);

      const localPos = new THREE.Vector3(
        0,
        spec.yOffset + sprungHeaveY * spec.heaveCoupling * 0.4,
        zDist,
      );
      const localTarget = new THREE.Vector3(
        0,
        spec.targetY + sprungHeaveY * spec.heaveCoupling,
        spec.targetZ,
      );

      camera.fov = spec.fov;
      camera.aspect = aspect;
      camera.position.copy(localPos).applyQuaternion(frameQuat).add(worldPosition);
      const worldTarget = localTarget.clone().applyQuaternion(frameQuat).add(worldPosition);

      const coupledRoll = sprungRollRad * spec.rollCoupling;
      camera.up
        .set(-Math.sin(coupledRoll), Math.cos(coupledRoll), 0)
        .applyQuaternion(frameQuat)
        .normalize();
      camera.lookAt(worldTarget);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);

      // Compute equivalent orbit azimuth, elevation, and FOV-matched zoom so user drag exits Tail Low with zero snap.
      const relCam = camera.position.clone().sub(worldTarget);
      const dist3D = Math.max(0.4, relCam.length());
      const horizDist = Math.hypot(relCam.x, relCam.z) || 1;
      const orbitAzDeg = Number((Math.atan2(relCam.x, relCam.z) * RAD2DEG).toFixed(1));
      const orbitElDeg = Number(clamp(Math.atan2(relCam.y, horizDist) * RAD2DEG, 0, 88).toFixed(1));
      const fovRatio = Math.tan(spec.fov * 0.5 * DEG2RAD) / Math.tan(37 * 0.5 * DEG2RAD);
      const orbitZoom = Number(clamp(4.1 / (dist3D * fovRatio), 0.55, 2.6).toFixed(3));

      return {
        mode: 'tail-low',
        name: spec.name,
        fov: spec.fov,
        aspectPull: Number(aspectPull.toFixed(2)),
        orbitAzDeg,
        orbitElDeg,
        orbitZoom,
      };
    },
  };
}
