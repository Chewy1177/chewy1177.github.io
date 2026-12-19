import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createWardrobePbrMaps,
  disposeWardrobePbrMaps,
  createBigBaseWordmarkTexture,
  createBoardWordmarkTexture,
} from './pocketPbrDataTextures.js';

export const MONTY_PIVOT_FORWARD_X = -0.023;

const BOARD_LEN_M = 1.55;
const HALF_LEN_M = BOARD_LEN_M / 2; // 0.775 m
const EE_HALF_M = 0.575; // 115 cm effective edge (Board #8)
const STANCE_PIN_Z = 0.275; // Binding stance pin half-span
const OUTER_START_M = 0.36; // Clear of ±0.275 m stance + binding rails
const OUTER_SPAN_M = HALF_LEN_M - OUTER_START_M; // 0.415 m
const BOARD_HALF_WIDTH_MAX_M = 0.148; // 29.6 cm nose max half-width
const SENSOR_Z = Object.freeze({ FRONT: 0.56, REAR: -0.56 });

export const POCKET_COLORWAYS = Object.freeze({
  'trackk-alpine': Object.freeze({
    id: 'trackk-alpine',
    label: 'Trackk Alpine (Mantis / Ochre)',
    shell: 0x1b332b,
    yoke: 0xc9781c,
    flank: 0x131a20,
    waistband: 0x9bcc15,
    sleeveLeft: 0xc9781c,
    sleeveRight: 0xc9781c,
    pants: 0x191f26,
    mogulBlockLeft: 0xc4e522,
    mogulBlockRight: 0xc4e522,
    mogulBorder: 0x0b0f13,
    lateralStripeLeft: 0x9bcc15,
    lateralStripeRight: 0x9bcc15,
    armStripeLeft: 0x9bcc15,
    armStripeRight: 0x9bcc15,
    scuffGuard: 0x0d1217,
    helmet: 0x181d23,
    goggleLens: 0x2ad4c5,
    goggleFrame: 0x101418,
    mask: 0x14191f,
    gloves: 0x1f242a,
    zipper: 0x0d1216,
    brand: 0x9bcc15,
  }),
  kai: Object.freeze({
    id: 'kai',
    label: 'KAI (Fluorescent Yellow / Graphite)',
    shell: 0xd4f522,
    yoke: 0xc6ea1b,
    flank: 0x94b41b,
    waistband: 0xaad01a,
    sleeveLeft: 0xd4f522,
    sleeveRight: 0xd4f522,
    pants: 0x262a24,
    mogulBlockLeft: 0x343931,
    mogulBlockRight: 0x343931,
    mogulBorder: 0x181b17,
    lateralStripeLeft: 0xd4f522,
    lateralStripeRight: 0xd4f522,
    armStripeLeft: 0xaad01a,
    armStripeRight: 0xaad01a,
    scuffGuard: 0x141714,
    helmet: 0x464a4e,
    goggleLens: 0xffc44d,
    goggleFrame: 0x161b1d,
    mask: 0x303329,
    gloves: 0x202220,
    zipper: 0x3a4042,
    brand: 0x1e211d,
  }),
  'canadian-mogul': Object.freeze({
    id: 'canadian-mogul',
    label: 'Canadian Mogul (Raisin / Slate)',
    shell: 0x7d1d29,
    yoke: 0x36414e,
    flank: 0x181e26,
    waistband: 0xefb412,
    sleeveLeft: 0x36414e,
    sleeveRight: 0x36414e,
    pants: 0x181d23,
    mogulBlockLeft: 0xefb412,
    mogulBlockRight: 0xefb412,
    mogulBorder: 0x0b0e12,
    lateralStripeLeft: 0xefb412,
    lateralStripeRight: 0xefb412,
    armStripeLeft: 0xefb412,
    armStripeRight: 0xefb412,
    scuffGuard: 0x0d1116,
    helmet: 0x20262f,
    goggleLens: 0xff9438,
    goggleFrame: 0x11151a,
    mask: 0x15191f,
    gloves: 0x1d2127,
    zipper: 0x0d1015,
    brand: 0xefb412,
  }),
  'glacier-teal': Object.freeze({
    id: 'glacier-teal',
    label: 'Glacier Petrol (Petrol / Rust)',
    shell: 0x144352,
    yoke: 0xb85224,
    flank: 0x151f27,
    waistband: 0x28cde8,
    sleeveLeft: 0xb85224,
    sleeveRight: 0xb85224,
    pants: 0x1b222a,
    mogulBlockLeft: 0x28cde8,
    mogulBlockRight: 0x28cde8,
    mogulBorder: 0x0a0f13,
    lateralStripeLeft: 0x28cde8,
    lateralStripeRight: 0x28cde8,
    armStripeLeft: 0x28cde8,
    armStripeRight: 0x28cde8,
    scuffGuard: 0x0f1419,
    helmet: 0x182129,
    goggleLens: 0x60d5ff,
    goggleFrame: 0x11161b,
    mask: 0x161c22,
    gloves: 0x21262c,
    zipper: 0x0e1318,
    brand: 0x9bcc15,
  }),
  'biomech-lr': Object.freeze({
    id: 'biomech-lr',
    label: 'L/R Biomech Carbon (Right Blue / Left Orange)',
    shell: 0x20262e,
    yoke: 0x38434f,
    flank: 0x161c23,
    waistband: 0x9bcc15,
    sleeveLeft: 0xf97316,
    sleeveRight: 0x0ea5e9,
    pants: 0x181e24,
    mogulBlockLeft: 0xf97316,
    mogulBlockRight: 0x0ea5e9,
    mogulBorder: 0x0b0f13,
    lateralStripeLeft: 0xf97316,
    lateralStripeRight: 0x0ea5e9,
    armStripeLeft: 0x0d131a,
    armStripeRight: 0x0d131a,
    scuffGuard: 0x0d1217,
    helmet: 0x1a2027,
    goggleLens: 0x6effe8,
    goggleFrame: 0x11151a,
    mask: 0x151b21,
    gloves: 0x20252a,
    zipper: 0x9bcc15,
    brand: 0x9bcc15,
  }),
});

const V6_LEG = [0.098, 0.106, 0.098, 0.082, 0.088, 0.087, 0.088];
const V6_RACE_LEG = [0.092, 0.099, 0.091, 0.075, 0.081, 0.084, 0.084];
const V6_SLEEVE = [0.06, 0.057, 0.052, 0.049, 0.049, 0.045, 0.044];
const V6_RACE_SLEEVE = [0.055, 0.052, 0.047, 0.044, 0.044, 0.041, 0.04];

const V6_JACKET = [
  [-0.145, 0.178, 0.12],
  [-0.11, 0.174, 0.118],
  [-0.05, 0.179, 0.121],
  [0.02, 0.188, 0.125],
  [0.09, 0.2, 0.129],
  [0.15, 0.212, 0.13],
  [0.21, 0.218, 0.122],
  [0.27, 0.194, 0.104],
  [0.31, 0.142, 0.086],
  [0.33, 0.108, 0.076],
];

const V6_RACE_JACKET = [
  [-0.138, 0.166, 0.112],
  [-0.105, 0.163, 0.11],
  [-0.05, 0.168, 0.113],
  [0.02, 0.178, 0.118],
  [0.09, 0.19, 0.122],
  [0.15, 0.202, 0.123],
  [0.21, 0.208, 0.116],
  [0.27, 0.186, 0.1],
  [0.31, 0.136, 0.082],
  [0.33, 0.104, 0.074],
];

function lerpArr(a, b, t) {
  return a.map((v, i) => THREE.MathUtils.lerp(v, b[i], t));
}

function lerpRows(a, b, t) {
  return a.map((row, i) => [
    THREE.MathUtils.lerp(row[0], b[i][0], t),
    THREE.MathUtils.lerp(row[1], b[i][1], t),
    THREE.MathUtils.lerp(row[2], b[i][2], t),
  ]);
}

function catmull(p0, p1, p2, p3, t) {
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  );
}

function smooth5(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function smooth5Deriv(t) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  const omx = 1 - x;
  return 30 * x * x * omx * omx;
}

function densifyRings(rings, steps) {
  if (!(steps > 0) || rings.length < 2) return rings;
  const out = [];
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[Math.max(0, i - 1)];
    const r1 = rings[i];
    const r2 = rings[i + 1];
    const r3 = rings[Math.min(rings.length - 1, i + 2)];
    out.push(r1);
    for (let s = 1; s <= steps; s++) {
      const t = s / (steps + 1);
      const at = (k) => catmull(r0.c[k], r1.c[k], r2.c[k], r3.c[k], t);
      out.push({
        c: new THREE.Vector3(at('x'), at('y'), at('z')),
        across: r1.across,
        w: Math.max(0.001, catmull(r0.w, r1.w, r2.w, r3.w, t)),
        d: Math.max(0.001, catmull(r0.d, r1.d, r2.d, r3.d, t)),
      });
    }
  }
  out.push(rings.at(-1));
  return out;
}

function smoothSample(values, section) {
  const n = Math.min(values.length - 2, Math.floor(section));
  const at = (k) => values[Math.min(values.length - 1, Math.max(0, k))];
  return catmull(at(n - 1), at(n), at(n + 1), at(n + 2), section - n);
}

// ============================================================================
// 1. RIGID SUBTREE COMPACTION (<= 6 VISIBLE MESHES PER FOOT, <= 12 TOTAL)
// ============================================================================

function isInsidePreservedSubgroup(node, container, preserve) {
  let cur = node;
  while (cur && cur !== container) {
    if (preserve.has(cur)) return true;
    cur = cur.parent;
  }
  return false;
}

function prepareMeshGeometryForContainer(mesh, containerInvWorld) {
  const relMatrix = containerInvWorld.clone().multiply(mesh.matrixWorld);
  const g = mesh.geometry.clone();

  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
    }
  }

  g.applyMatrix4(relMatrix);
  if (!g.getAttribute('normal')) {
    g.computeVertexNormals();
  }
  const posAttr = g.getAttribute('position');
  if (!g.getAttribute('uv')) {
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(posAttr.count * 2), 2));
  }

  if (!g.index) {
    const count = posAttr.count;
    const idxArray = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) idxArray[i] = i;
    g.setIndex(new THREE.BufferAttribute(idxArray, 1));
  }

  if (relMatrix.determinant() < 0 && g.index) {
    const idx = g.index;
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
  }

  return g;
}

/**
 * Collapses static child meshes inside `container` (excluding descendants inside `preserveSubgroups`)
 * into a single multi-material `THREE.Mesh` sorted by material so mobile WebGL stays lean.
 */
export function compactRigidSubtreeByMaterial(container, preserveSubgroups = new Set()) {
  container.updateWorldMatrix(true, true);
  const containerInvWorld = container.matrixWorld.clone().invert();

  const candidateMeshes = [];
  container.traverse((node) => {
    if (!node.isMesh || !node.visible) return;
    if (isInsidePreservedSubgroup(node, container, preserveSubgroups)) return;
    if (Array.isArray(node.material)) return;
    candidateMeshes.push(node);
  });

  if (candidateMeshes.length <= 1) {
    return { beforeMeshes: candidateMeshes.length, afterMeshes: candidateMeshes.length };
  }

  const byMat = new Map();
  for (const mesh of candidateMeshes) {
    const mat = mesh.material;
    const list = byMat.get(mat) ?? [];
    list.push(prepareMeshGeometryForContainer(mesh, containerInvWorld));
    byMat.set(mat, list);
  }

  const materials = [];
  const mergedPerMaterial = [];
  for (const [mat, geos] of byMat.entries()) {
    const sub = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (!sub) {
      for (const g of geos) g.dispose();
      return { beforeMeshes: candidateMeshes.length, afterMeshes: candidateMeshes.length };
    }
    if (geos.length > 1) {
      for (const g of geos) g.dispose();
    }
    materials.push(mat);
    mergedPerMaterial.push(sub);
  }

  const combined = mergeGeometries(mergedPerMaterial, true);
  for (const g of mergedPerMaterial) g.dispose();
  if (!combined) {
    return { beforeMeshes: candidateMeshes.length, afterMeshes: candidateMeshes.length };
  }

  for (const mesh of candidateMeshes) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }

  const compacted = new THREE.Mesh(combined, materials.length === 1 ? materials[0] : materials);
  compacted.name = `${container.name || 'Compacted'}_Batched`;
  compacted.castShadow = true;
  compacted.receiveShadow = true;
  container.add(compacted);

  return { beforeMeshes: candidateMeshes.length, afterMeshes: 1 };
}

function isEffectivelyVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

function countVisibleMeshes(root) {
  let n = 0;
  root.traverse((obj) => {
    if (obj.isMesh && isEffectivelyVisible(obj)) n++;
  });
  return n;
}

// ============================================================================
// 2. WATERTIGHT PRO SNOWBOARD BINDINGS & KITA DUAL-BOA BOOTS
// ============================================================================

function ensureOutwardWinding(positions, indices, refCenterFn) {
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();
  let score = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const i0 = indices[t];
    const i1 = indices[t + 1];
    const i2 = indices[t + 2];
    a.set(positions[i0 * 3], positions[i0 * 3 + 1], positions[i0 * 3 + 2]);
    b.set(positions[i1 * 3], positions[i1 * 3 + 1], positions[i1 * 3 + 2]);
    c.set(positions[i2 * 3], positions[i2 * 3 + 1], positions[i2 * 3 + 2]);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac);
    const mid = a
      .clone()
      .add(b)
      .add(c)
      .multiplyScalar(1 / 3);
    score += n.dot(mid.sub(refCenterFn(t)));
  }
  if (score < 0) {
    for (let t = 0; t < indices.length; t += 3) {
      const tmp = indices[t + 1];
      indices[t + 1] = indices[t + 2];
      indices[t + 2] = tmp;
    }
  }
}

function buildWatertightLoftGeo(
  sections,
  { sides = 32, square = 0.84, subdivide = 2, bevelInsetMm = 1.2 } = {},
) {
  const dense = [];
  for (let i = 0; i < sections.length - 1; i++) {
    const s0 = sections[Math.max(0, i - 1)];
    const s1 = sections[i];
    const s2 = sections[i + 1];
    const s3 = sections[Math.min(sections.length - 1, i + 2)];
    dense.push(s1);
    for (let k = 1; k <= subdivide; k++) {
      const t = k / (subdivide + 1);
      dense.push({
        center: [
          catmull(s0.center[0], s1.center[0], s2.center[0], s3.center[0], t),
          catmull(s0.center[1], s1.center[1], s2.center[1], s3.center[1], t),
          catmull(s0.center[2], s1.center[2], s2.center[2], s3.center[2], t),
        ],
        axisAlong: s1.axisAlong,
        halfW: Math.max(0.004, catmull(s0.halfW, s1.halfW, s2.halfW, s3.halfW, t)),
        halfH: Math.max(0.004, catmull(s0.halfH, s1.halfH, s2.halfH, s3.halfH, t)),
        crownBias: catmull(
          s0.crownBias ?? 0,
          s1.crownBias ?? 0,
          s2.crownBias ?? 0,
          s3.crownBias ?? 0,
          t,
        ),
      });
    }
  }
  dense.push(sections.at(-1));

  const bevelM = bevelInsetMm * 0.001;
  const first = dense[0];
  const second = dense[1];
  const dirStart = new THREE.Vector3(
    first.center[0] - second.center[0],
    first.center[1] - second.center[1],
    first.center[2] - second.center[2],
  ).normalize();
  const lastSec = dense.at(-1);
  const prevSec = dense.at(-2);
  const dirEnd = new THREE.Vector3(
    lastSec.center[0] - prevSec.center[0],
    lastSec.center[1] - prevSec.center[1],
    lastSec.center[2] - prevSec.center[2],
  ).normalize();

  const fullSections = [
    {
      ...first,
      center: [
        first.center[0] + dirStart.x * bevelM,
        first.center[1] + dirStart.y * bevelM,
        first.center[2] + dirStart.z * bevelM,
      ],
      halfW: Math.max(0.003, first.halfW - bevelM),
      halfH: Math.max(0.003, first.halfH - bevelM),
      crownBias: (first.crownBias ?? 0) * 0.6,
    },
    ...dense,
    {
      ...lastSec,
      center: [
        lastSec.center[0] + dirEnd.x * bevelM,
        lastSec.center[1] + dirEnd.y * bevelM,
        lastSec.center[2] + dirEnd.z * bevelM,
      ],
      halfW: Math.max(0.003, lastSec.halfW - bevelM),
      halfH: Math.max(0.003, lastSec.halfH - bevelM),
      crownBias: (lastSec.crownBias ?? 0) * 0.6,
    },
  ];

  const positions = [];
  const wallIndices = [];
  const round = (v) => Math.sign(v) * Math.abs(v) ** square;

  for (let i = 0; i < fullSections.length; i++) {
    const s = fullSections[i];
    const [cx, cy, cz] = s.center;
    const bias = s.crownBias ?? 0;
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const rx = round(Math.cos(a)) * s.halfW;
      const ry = round(Math.sin(a)) * s.halfH;
      if (s.axisAlong === 'z') {
        const yAdjust = Math.sin(a) > 0 ? ry + bias * Math.sin(a) : ry * 0.72;
        positions.push(cx + rx, cy + yAdjust, cz);
      } else {
        const zFrontLift = Math.sin(a) > 0 ? bias * Math.sin(a) : 0;
        positions.push(cx + rx, cy + zFrontLift, cz + ry);
      }
    }
  }

  for (let i = 0; i < fullSections.length - 1; i++) {
    const a0 = i * sides;
    const b0 = (i + 1) * sides;
    for (let j = 0; j < sides; j++) {
      const j1 = (j + 1) % sides;
      wallIndices.push(a0 + j, b0 + j, b0 + j1, a0 + j, b0 + j1, a0 + j1);
    }
  }

  const trisPerSlice = sides * 2;
  ensureOutwardWinding(positions, wallIndices, (triIdx) => {
    const slice = Math.min(fullSections.length - 2, Math.floor(triIdx / (3 * trisPerSlice)));
    const c0 = fullSections[slice].center;
    const c1 = fullSections[slice + 1].center;
    return new THREE.Vector3((c0[0] + c1[0]) * 0.5, (c0[1] + c1[1]) * 0.5, (c0[2] + c1[2]) * 0.5);
  });

  const startCap = positions.length / 3;
  const sc0 = fullSections[0].center;
  const sc1 = fullSections.at(-1).center;
  positions.push(...sc0, ...sc1);
  const lastRow = (fullSections.length - 1) * sides;

  const startCapIdx = [];
  const endCapIdx = [];
  for (let j = 0; j < sides; j++) {
    const j1 = (j + 1) % sides;
    startCapIdx.push(startCap, j1, j);
    endCapIdx.push(startCap + 1, lastRow + j, lastRow + j1);
  }
  const innerStartRef = new THREE.Vector3(...fullSections[2].center);
  const innerEndRef = new THREE.Vector3(...fullSections.at(-3).center);
  ensureOutwardWinding(positions, startCapIdx, () => innerStartRef);
  ensureOutwardWinding(positions, endCapIdx, () => innerEndRef);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex([...wallIndices, ...startCapIdx, ...endCapIdx]);
  geo.computeVertexNormals();
  return geo;
}

function buildClosedTubeGeo(curve, tubularSegs, radius, radialSegs = 10, scaleXYZ = [1, 1, 1]) {
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions = [];
  const wallIndices = [];
  const spineCenters = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const [sx, sy, sz] = scaleXYZ;

  for (let i = 0; i <= tubularSegs; i++) {
    curve.getPointAt(i / tubularSegs, p);
    spineCenters.push(new THREE.Vector3(p.x * sx, p.y * sy, p.z * sz));
    n.copy(frames.normals[i]);
    b.copy(frames.binormals[i]);
    for (let j = 0; j < radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(a);
      const cos = -Math.cos(a);
      const vx = (p.x + radius * (cos * n.x + sin * b.x)) * sx;
      const vy = (p.y + radius * (cos * n.y + sin * b.y)) * sy;
      const vz = (p.z + radius * (cos * n.z + sin * b.z)) * sz;
      positions.push(vx, vy, vz);
    }
  }

  for (let i = 0; i < tubularSegs; i++) {
    const a0 = i * radialSegs;
    const b0 = (i + 1) * radialSegs;
    for (let j = 0; j < radialSegs; j++) {
      const j1 = (j + 1) % radialSegs;
      wallIndices.push(a0 + j, b0 + j, b0 + j1, a0 + j, b0 + j1, a0 + j1);
    }
  }

  const trisPerSlice = radialSegs * 2;
  ensureOutwardWinding(positions, wallIndices, (triIdx) => {
    const seg = Math.min(tubularSegs - 1, Math.floor(triIdx / (3 * trisPerSlice)));
    return spineCenters[seg].clone().lerp(spineCenters[seg + 1], 0.5);
  });

  const startCap = positions.length / 3;
  const cStart = spineCenters[0];
  const cEnd = spineCenters.at(-1);
  positions.push(cStart.x, cStart.y, cStart.z, cEnd.x, cEnd.y, cEnd.z);
  const lastRow = tubularSegs * radialSegs;
  const startCapIdx = [];
  const endCapIdx = [];
  for (let j = 0; j < radialSegs; j++) {
    const j1 = (j + 1) % radialSegs;
    startCapIdx.push(startCap, j1, j);
    endCapIdx.push(startCap + 1, lastRow + j, lastRow + j1);
  }
  const refStart = spineCenters[1];
  const refEnd = spineCenters.at(-2);
  ensureOutwardWinding(positions, startCapIdx, () => refStart);
  ensureOutwardWinding(positions, endCapIdx, () => refEnd);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex([...wallIndices, ...startCapIdx, ...endCapIdx]);
  geo.computeVertexNormals();
  return geo;
}

function buildStrapGeo(curve, segs, halfW0, halfWMid, halfThick, refCenter) {
  const ringPts = 12;
  const profile = Array.from({ length: ringPts }, (_, j) => {
    const a = (j / ringPts) * Math.PI * 2;
    return [
      Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.72,
      Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.72,
    ];
  });
  const positions = [];
  const wallIndices = [];
  const spinePts = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const pt = curve.getPoint(u);
    spinePts.push(pt);
    const tan = curve.getTangent(u).normalize();
    const norm = pt.clone().sub(refCenter).normalize();
    norm.addScaledVector(tan, -norm.dot(tan)).normalize();
    const binorm = new THREE.Vector3().crossVectors(tan, norm).normalize();
    const hw = THREE.MathUtils.lerp(halfW0, halfWMid, Math.sin(Math.PI * u));
    for (let j = 0; j < ringPts; j++) {
      const [bx, ny] = profile[j];
      const v = pt
        .clone()
        .addScaledVector(binorm, bx * hw)
        .addScaledVector(norm, ny * halfThick);
      positions.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < segs; i++) {
    const a0 = i * ringPts;
    const b0 = (i + 1) * ringPts;
    for (let j = 0; j < ringPts; j++) {
      const j1 = (j + 1) % ringPts;
      wallIndices.push(a0 + j, b0 + j, b0 + j1, a0 + j, b0 + j1, a0 + j1);
    }
  }
  const trisPerSlice = ringPts * 2;
  ensureOutwardWinding(positions, wallIndices, (triIdx) => {
    const seg = Math.min(segs - 1, Math.floor(triIdx / (3 * trisPerSlice)));
    return spinePts[seg].clone().lerp(spinePts[seg + 1], 0.5);
  });

  const startCap = positions.length / 3;
  positions.push(spinePts[0].x, spinePts[0].y, spinePts[0].z);
  positions.push(spinePts.at(-1).x, spinePts.at(-1).y, spinePts.at(-1).z);
  const lastRow = segs * ringPts;
  const startCapIdx = [];
  const endCapIdx = [];
  for (let j = 0; j < ringPts; j++) {
    const j1 = (j + 1) % ringPts;
    startCapIdx.push(startCap, j1, j);
    endCapIdx.push(startCap + 1, lastRow + j, lastRow + j1);
  }
  ensureOutwardWinding(positions, startCapIdx, () => spinePts[1]);
  ensureOutwardWinding(positions, endCapIdx, () => spinePts.at(-2));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex([...wallIndices, ...startCapIdx, ...endCapIdx]);
  geo.computeVertexNormals();
  return geo;
}

function buildNideckerHadronHighbackGeo({
  outSign,
  halfThick = 0.0028,
  zOffset = 0,
  yMin = -0.006,
  yMax = 0.142,
  bottomHalfW = 0.074,
  topHalfW = 0.055,
  withWindows = true,
}) {
  const rows = 24;
  const cols = 24;
  const stride = cols + 1;
  const positions = [];
  const indices = [];

  const surfacePoint = (u, v, nShift) => {
    const archCurve = u < 0.25 ? 1 : 1 - Math.pow((u - 0.25) / 0.75, 1.25);
    const halfW = THREE.MathUtils.lerp(topHalfW, bottomHalfW, archCurve);
    const asymWing =
      u > 0.45 ? 0.007 * Math.sin(Math.PI * 0.5 * ((u - 0.45) / 0.55)) * (v * outSign) : 0;
    const yEdgeDrop = u > 0.74 ? Math.pow(Math.abs(v), 2.1) * 0.018 * ((u - 0.74) / 0.26) : 0;
    const y = THREE.MathUtils.lerp(yMin, yMax, u) + asymWing - yEdgeDrop;
    const x = v * halfW + Math.sign(v) * nShift * 0.28;

    const zSpine = THREE.MathUtils.lerp(0.0, 0.006, Math.pow(u, 0.92)) + zOffset;
    const cup = THREE.MathUtils.lerp(0.044, 0.036, u) * (v * v);
    const spineRib =
      nShift < 0 ? -0.0028 * Math.exp(-((v / 0.18) ** 2)) * Math.sin(Math.PI * u) : 0;
    const z = zSpine + cup + nShift + spineRib;
    return [x, y, z];
  };

  for (const nShift of [halfThick, -halfThick]) {
    for (let r = 0; r <= rows; r++) {
      const u = r / rows;
      for (let c = 0; c <= cols; c++) {
        const v = (c / cols) * 2 - 1;
        positions.push(...surfacePoint(u, v, nShift));
      }
    }
  }

  const frontIdx = (r, c) => r * stride + c;
  const backIdx = (r, c) => (rows + 1) * stride + r * stride + c;

  const isSolidQuad = (r, c) => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return false;
    if (!withWindows) return true;
    const inBand = r >= 7 && r <= 15;
    const inLeftWin = c >= 5 && c <= 9;
    const inRightWin = c >= 14 && c <= 18;
    return !(inBand && (inLeftWin || inRightWin));
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!isSolidQuad(r, c)) continue;
      const f00 = frontIdx(r, c);
      const f01 = frontIdx(r, c + 1);
      const f10 = frontIdx(r + 1, c);
      const f11 = frontIdx(r + 1, c + 1);
      const b00 = backIdx(r, c);
      const b01 = backIdx(r, c + 1);
      const b10 = backIdx(r + 1, c);
      const b11 = backIdx(r + 1, c + 1);

      indices.push(f00, f01, f11, f00, f11, f10);
      indices.push(b00, b11, b01, b00, b10, b11);

      if (!isSolidQuad(r - 1, c)) indices.push(f00, b00, b01, f00, b01, f01);
      if (!isSolidQuad(r + 1, c)) indices.push(f10, f11, b11, f10, b11, b10);
      if (!isSolidQuad(r, c - 1)) indices.push(f00, f10, b10, f00, b10, b00);
      if (!isSolidQuad(r, c + 1)) indices.push(f01, b01, b11, f01, b11, f11);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function orientBuckleAlongCurve(group, curve, u, normalOffset, refCenter) {
  const pt = curve.getPoint(u);
  const tan = curve.getTangent(u).normalize();
  if (tan.y < 0) tan.negate();
  const norm = pt.clone().sub(refCenter).normalize();
  norm.addScaledVector(tan, -norm.dot(tan)).normalize();
  const binorm = new THREE.Vector3().crossVectors(norm, tan).normalize();
  group.position.copy(pt).addScaledVector(norm, normalOffset);
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(norm, tan, binorm));
}

function buildKitaSnowboardBoot(side) {
  const outSign = side === 'Left' ? 1 : -1;
  const boot = new THREE.Group();
  boot.name = `NideckerKitaDualBoaBoot_${side}`;

  const matTread = new THREE.MeshStandardMaterial({
    color: 0x11151a,
    roughness: 0.8,
    metalness: 0.05,
  });
  const matMidsole = new THREE.MeshStandardMaterial({
    color: 0x748496,
    roughness: 0.56,
    metalness: 0.08,
  });
  const matRand = new THREE.MeshStandardMaterial({
    color: 0x181e26,
    roughness: 0.48,
    metalness: 0.12,
  });
  const matQuarter = new THREE.MeshStandardMaterial({
    color: 0x323d4a,
    roughness: 0.44,
    metalness: 0.1,
  });
  const matTongue = new THREE.MeshStandardMaterial({
    color: 0x222933,
    roughness: 0.46,
    metalness: 0.12,
  });
  const matLiner = new THREE.MeshStandardMaterial({
    color: 0x12161c,
    roughness: 0.65,
    metalness: 0.04,
  });
  const matMetal = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.86,
  });
  const matLime = new THREE.MeshStandardMaterial({
    color: 0x9bcc15,
    roughness: 0.36,
    metalness: 0.12,
  });
  const mats = [matTread, matMidsole, matRand, matQuarter, matTongue, matLiner, matMetal, matLime];

  // 1. Outsole & Midsole with 42-deg anti-heel-drag upward bevel nested inside ±0.0755 rails
  const treadGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.047, -0.064], axisAlong: 'z', halfW: 0.048, halfH: 0.0048 },
      { center: [0, -0.061, -0.038], axisAlong: 'z', halfW: 0.063, halfH: 0.006 },
      { center: [0, -0.061, 0.014], axisAlong: 'z', halfW: 0.071, halfH: 0.0065 },
      { center: [0, -0.061, 0.128], axisAlong: 'z', halfW: 0.0715, halfH: 0.0065 },
      { center: [0, -0.0595, 0.191], axisAlong: 'z', halfW: 0.045, halfH: 0.006 },
    ],
    { sides: 28, square: 0.72, subdivide: 1 },
  );
  boot.add(new THREE.Mesh(treadGeo, matTread));

  const midsoleGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.037, -0.067], axisAlong: 'z', halfW: 0.05, halfH: 0.0062 },
      { center: [0, -0.05, -0.036], axisAlong: 'z', halfW: 0.065, halfH: 0.008 },
      { center: [0, -0.05, 0.014], axisAlong: 'z', halfW: 0.0725, halfH: 0.0085 },
      { center: [0, -0.05, 0.128], axisAlong: 'z', halfW: 0.0725, halfH: 0.0085 },
      { center: [0, -0.049, 0.193], axisAlong: 'z', halfW: 0.046, halfH: 0.0075 },
    ],
    { sides: 28, square: 0.74, subdivide: 1 },
  );
  boot.add(new THREE.Mesh(midsoleGeo, matMidsole));

  const heelCushion = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.0055, 0.022), matLime);
  heelCushion.position.set(0, -0.043, -0.052);
  heelCushion.rotation.x = -0.46;
  boot.add(heelCushion);

  // 2. Continuous gap-free Lower Last / Vamp / Heel Counter
  const lowerShellGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.022, -0.066], axisAlong: 'z', halfW: 0.058, halfH: 0.025, crownBias: 0.003 },
      { center: [0, -0.01, -0.025], axisAlong: 'z', halfW: 0.0715, halfH: 0.044, crownBias: 0.006 },
      { center: [0, -0.014, 0.048], axisAlong: 'z', halfW: 0.072, halfH: 0.042, crownBias: 0.005 },
      { center: [0, -0.024, 0.118], axisAlong: 'z', halfW: 0.069, halfH: 0.031, crownBias: 0.004 },
      { center: [0, -0.034, 0.162], axisAlong: 'z', halfW: 0.061, halfH: 0.021, crownBias: 0.002 },
      { center: [0, -0.039, 0.191], axisAlong: 'z', halfW: 0.043, halfH: 0.013 },
    ],
    { sides: 32, square: 0.8, subdivide: 2 },
  );
  boot.add(new THREE.Mesh(lowerShellGeo, matQuarter));

  // Molded Armor-Tech Toe Cap & nested Heel Rand
  const toeCapGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.03, 0.122], axisAlong: 'z', halfW: 0.068, halfH: 0.022, crownBias: 0.004 },
      { center: [0, -0.035, 0.16], axisAlong: 'z', halfW: 0.061, halfH: 0.018, crownBias: 0.003 },
      { center: [0, -0.04, 0.194], axisAlong: 'z', halfW: 0.043, halfH: 0.012 },
    ],
    { sides: 28, square: 0.78, subdivide: 2 },
  );
  boot.add(new THREE.Mesh(toeCapGeo, matRand));

  const heelRandGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.028, -0.042], axisAlong: 'y', halfW: 0.062, halfH: 0.028 },
      { center: [0, 0.004, -0.041], axisAlong: 'y', halfW: 0.065, halfH: 0.033 },
      { center: [0, 0.028, -0.035], axisAlong: 'y', halfW: 0.064, halfH: 0.035 },
    ],
    { sides: 28, square: 0.82, subdivide: 1 },
  );
  boot.add(new THREE.Mesh(heelRandGeo, matRand));

  const ankleBellows = new THREE.Mesh(new THREE.SphereGeometry(0.064, 24, 18), matLiner);
  ankleBellows.position.set(0, 0.016, 0.008);
  ankleBellows.scale.set(1.03, 0.84, 1.08);
  boot.add(ankleBellows);

  // 3. Articulated Shin-Tracking Upper Quarter, Tongue, Inner Neoprene Liner & Dual-BOA
  const cuffPivot = new THREE.Group();
  cuffPivot.name = `KitaCuffPivot_${side}`;
  cuffPivot.position.set(0, 0.016, 0.008);

  const quarterGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.022, 0.002], axisAlong: 'y', halfW: 0.07, halfH: 0.072 },
      { center: [0, 0.032, 0.004], axisAlong: 'y', halfW: 0.069, halfH: 0.071 },
      { center: [0, 0.088, 0.006], axisAlong: 'y', halfW: 0.066, halfH: 0.067 },
      { center: [0, 0.146, 0.008], axisAlong: 'y', halfW: 0.064, halfH: 0.066 },
    ],
    { sides: 32, square: 0.84, subdivide: 2 },
  );
  cuffPivot.add(new THREE.Mesh(quarterGeo, matQuarter));

  const linerGeo = buildWatertightLoftGeo(
    [
      { center: [0, 0.1, 0.006], axisAlong: 'y', halfW: 0.056, halfH: 0.059 },
      { center: [0, 0.155, 0.006], axisAlong: 'y', halfW: 0.054, halfH: 0.057 },
      { center: [0, 0.194, 0.006], axisAlong: 'y', halfW: 0.05, halfH: 0.052 },
    ],
    { sides: 24, square: 0.88, subdivide: 1 },
  );
  cuffPivot.add(new THREE.Mesh(linerGeo, matLiner));

  for (const sx of [-1, 1]) {
    const panelCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.068, -0.02, 0.066),
      new THREE.Vector3(sx * 0.07, 0.028, 0.034),
      new THREE.Vector3(sx * 0.066, 0.095, 0.018),
    ]);
    const panelGeo = buildClosedTubeGeo(panelCurve, 14, 0.011, 10, [0.42, 1.25, 1]);
    cuffPivot.add(new THREE.Mesh(panelGeo, matRand));
  }

  const tongueGeo = buildWatertightLoftGeo(
    [
      { center: [0, -0.01, 0.058], axisAlong: 'y', halfW: 0.045, halfH: 0.028 },
      { center: [0, 0.065, 0.054], axisAlong: 'y', halfW: 0.044, halfH: 0.028 },
      { center: [0, 0.148, 0.05], axisAlong: 'y', halfW: 0.042, halfH: 0.026 },
    ],
    { sides: 24, square: 0.84, subdivide: 1 },
  );
  cuffPivot.add(new THREE.Mesh(tongueGeo, matTongue));

  for (const [ly, lz] of [
    [0.012, 0.088],
    [0.048, 0.084],
    [0.082, 0.08],
  ]) {
    const laceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.044, ly - 0.005, lz - 0.016),
      new THREE.Vector3(0, ly + 0.003, lz + 0.003),
      new THREE.Vector3(0.044, ly - 0.005, lz - 0.016),
    ]);
    cuffPivot.add(new THREE.Mesh(buildClosedTubeGeo(laceCurve, 12, 0.0022, 8), matMetal));
  }

  const pullLoop = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0032, 8, 16), matLime);
  pullLoop.position.set(0, 0.156, 0.056);
  pullLoop.rotation.y = Math.PI / 2;
  cuffPivot.add(pullLoop);

  const addBoaDial = (pos, rotEuler) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    g.rotation.set(...rotEuler);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.017, 0.007, 20), matRand);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.0135, 0.009, 20), matMetal);
    dial.position.y = 0.003;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.011, 16), matLime);
    cap.position.y = 0.004;
    g.add(housing, dial, cap);
    cuffPivot.add(g);
  };
  addBoaDial([0, 0.114, 0.074], [Math.PI * 0.44, 0, 0]);
  addBoaDial([outSign * 0.068, 0.048, -0.004], [0, 0, -outSign * Math.PI * 0.5]);

  boot.add(cuffPivot);
  return { boot, cuffPivot, toeGeos: [lowerShellGeo, toeCapGeo], mats };
}

function buildSingleProBinding(side) {
  const outSign = side === 'Left' ? 1 : -1;
  const root = new THREE.Group();
  root.name = `NideckerHadronAndKita_${side}`;

  const syncGroup = new THREE.Group();
  syncGroup.name = `NideckerDeckSync_${side}`;
  root.add(syncGroup);

  const bindingGroup = new THREE.Group();
  bindingGroup.name = `NideckerBindingChassis_${side}`;
  syncGroup.add(bindingGroup);

  const matChassis = new THREE.MeshStandardMaterial({
    color: 0x1b2129,
    roughness: 0.4,
    metalness: 0.18,
  });
  const matBankBed = new THREE.MeshStandardMaterial({
    color: 0x13171d,
    roughness: 0.78,
    metalness: 0.04,
  });
  const matAlloy = new THREE.MeshStandardMaterial({
    color: 0x8a97a6,
    roughness: 0.26,
    metalness: 0.8,
  });
  const matHighback = new THREE.MeshStandardMaterial({
    color: 0x3b4654,
    roughness: 0.32,
    metalness: 0.36,
  });
  const matAuxStrap = new THREE.MeshStandardMaterial({
    color: 0x3b4859,
    roughness: 0.44,
    metalness: 0.18,
  });
  const matLime = new THREE.MeshStandardMaterial({
    color: 0x9bcc15,
    roughness: 0.36,
    metalness: 0.12,
  });
  const matChrome = new THREE.MeshStandardMaterial({
    color: 0xd4dde7,
    roughness: 0.2,
    metalness: 0.88,
  });

  const kita = buildKitaSnowboardBoot(side);
  syncGroup.add(kita.boot);
  const allMats = [
    matChassis,
    matBankBed,
    matAlloy,
    matHighback,
    matAuxStrap,
    matLime,
    matChrome,
    ...kita.mats,
  ];

  // 1. Snug Beveled Nidecker Axis Unibase
  const baseHullShape = new THREE.Shape();
  const basePts = [
    [-0.022, -0.0745],
    [0.146, -0.0745],
    [0.174, -0.058],
    [0.174, -0.053],
    [0.146, -0.068],
    [-0.02, -0.068],
    [-0.034, -0.057],
    [-0.038, -0.061],
  ];
  basePts.forEach(([z, y], idx) =>
    idx === 0 ? baseHullShape.moveTo(z, y) : baseHullShape.lineTo(z, y),
  );
  baseHullShape.closePath();
  const baseGeo = new THREE.ExtrudeGeometry(baseHullShape, {
    depth: 0.146,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  baseGeo.rotateY(-Math.PI / 2);
  baseGeo.translate(0.073, 0, 0);
  bindingGroup.add(new THREE.Mesh(baseGeo, matChassis));

  const bankShape = new THREE.Shape();
  const bankPts = [
    [-0.02, -0.068],
    [0.146, -0.068],
    [0.172, -0.0535],
    [0.172, -0.049],
    [0.146, -0.0635],
    [-0.02, -0.0635],
    [-0.034, -0.053],
    [-0.034, -0.057],
  ];
  bankPts.forEach(([z, y], idx) => (idx === 0 ? bankShape.moveTo(z, y) : bankShape.lineTo(z, y)));
  bankShape.closePath();
  const bankGeo = new THREE.ExtrudeGeometry(bankShape, {
    depth: 0.142,
    bevelEnabled: false,
  });
  bankGeo.rotateY(-Math.PI / 2);
  bankGeo.translate(0.071, 0, 0);
  const bankBed = new THREE.Mesh(bankGeo, matBankBed);
  bankBed.rotation.z = -outSign * 0.036;
  bindingGroup.add(bankBed);

  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.044, 0.004, 24), matAlloy);
  disc.position.set(0, -0.0645, 0.066);
  bindingGroup.add(disc);

  // Sidewalls with 50-deg swept rear anti-heel-drag bevel
  const railShape = new THREE.Shape();
  const railPts = [
    [-0.022, -0.0735],
    [0.146, -0.0735],
    [0.174, -0.056],
    [0.174, -0.044],
    [0.105, -0.028],
    [0.022, -0.01],
    [-0.018, 0.012],
    [-0.034, 0.011],
    [-0.046, -0.002],
    [-0.048, -0.024],
    [-0.036, -0.052],
  ];
  railPts.forEach(([z, y], idx) => (idx === 0 ? railShape.moveTo(z, y) : railShape.lineTo(z, y)));
  railShape.closePath();

  for (const sx of [-1, 1]) {
    const railGeo = new THREE.ExtrudeGeometry(railShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0014,
      bevelSize: 0.0014,
      bevelSegments: 3,
    });
    railGeo.rotateY(-Math.PI / 2);
    railGeo.translate(sx * 0.0755 + 0.003, 0, 0);
    bindingGroup.add(new THREE.Mesh(railGeo, matChassis));

    const limeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.0065, 0.0038, 0.152), matLime);
    limeTrim.position.set(sx * 0.0762, -0.069, 0.062);
    bindingGroup.add(limeTrim);

    const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.01, 16), matChrome);
    bolt.rotation.z = Math.PI / 2;
    bolt.position.set(sx * 0.0765, 0.003, -0.028);
    bindingGroup.add(bolt);
  }

  // 2. Elevated Beveled Chrome Heelcup Loop + Lime Accent Inlay & Side Release
  const vec = (x, y, z) => new THREE.Vector3(x, y, z);
  const heelRef = vec(0, 0.008, -0.02);
  const heelLoopCurve = new THREE.CatmullRomCurve3([
    vec(-0.0755, 0.002, -0.026),
    vec(-0.072, 0.007, -0.055),
    vec(-0.048, 0.011, -0.074),
    vec(0.0, 0.012 + 0.0015 * outSign, -0.078),
    vec(0.048, 0.011, -0.074),
    vec(0.072, 0.007, -0.055),
    vec(0.0755, 0.002, -0.026),
  ]);
  bindingGroup.add(
    new THREE.Mesh(buildStrapGeo(heelLoopCurve, 32, 0.0058, 0.0068, 0.0026, heelRef), matChrome),
  );

  const heelAccentCurve = new THREE.CatmullRomCurve3(
    [0.24, 0.37, 0.5, 0.63, 0.76].map((u) => {
      const pt = heelLoopCurve.getPoint(u);
      const outDir = pt.clone().sub(heelRef);
      outDir.y = 0;
      return pt.addScaledVector(outDir.normalize(), 0.002);
    }),
  );
  bindingGroup.add(
    new THREE.Mesh(buildStrapGeo(heelAccentCurve, 20, 0.0018, 0.0024, 0.0014, heelRef), matLime),
  );

  const rollerBar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0032, 0.0032, 0.052, 14),
    matChrome,
  );
  rollerBar.rotation.z = Math.PI / 2;
  rollerBar.position.set(0, 0.012, -0.0755);
  bindingGroup.add(rollerBar);

  const releasePedal = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.009, 0.028), matLime);
  releasePedal.position.set(-outSign * 0.0785, -0.044, 0.018);
  releasePedal.rotation.z = outSign * 0.18;
  bindingGroup.add(releasePedal);

  // 3. Articulated Reclining Asym Hadron Highback
  const highbackPivot = new THREE.Group();
  highbackPivot.name = `NideckerHadronHighback_${side}`;
  highbackPivot.position.set(0, 0.015, -0.076);

  const hbShell = new THREE.Mesh(
    buildNideckerHadronHighbackGeo({ outSign, withWindows: true }),
    matHighback,
  );
  const hbBackingPad = new THREE.Mesh(
    buildNideckerHadronHighbackGeo({
      outSign,
      halfThick: 0.0022,
      zOffset: 0.0045,
      yMin: 0.006,
      yMax: 0.136,
      bottomHalfW: 0.068,
      topHalfW: 0.052,
      withWindows: false,
    }),
    matBankBed,
  );
  const fladSpine = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.044, 0.0045), matAlloy);
  fladSpine.position.set(0, 0.036, -0.004);
  fladSpine.rotation.x = 0.08;
  const fladCam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.012, 0.007), matLime);
  fladCam.position.set(0, 0.026, -0.007);
  fladCam.rotation.x = 0.08;
  highbackPivot.add(hbShell, hbBackingPad, fladSpine, fladCam);
  bindingGroup.add(highbackPivot);

  // 4. Snug Nidecker AuxTech Dual-Rail Windowed Ankle Strap
  const ankleUpper = new THREE.CatmullRomCurve3([
    vec(-0.076, -0.002, 0.016),
    vec(-0.072, 0.028, 0.046),
    vec(-0.054, 0.058, 0.084),
    vec(0.0, 0.07, 0.098),
    vec(0.054, 0.058, 0.084),
    vec(0.072, 0.028, 0.046),
    vec(0.076, -0.002, 0.016),
  ]);
  const ankleLower = new THREE.CatmullRomCurve3([
    vec(-0.077, -0.022, 0.028),
    vec(-0.074, 0.008, 0.06),
    vec(-0.056, 0.036, 0.096),
    vec(0.0, 0.046, 0.11),
    vec(0.056, 0.036, 0.096),
    vec(0.074, 0.008, 0.06),
    vec(0.077, -0.022, 0.028),
  ]);
  const ankleMid = new THREE.CatmullRomCurve3(
    [0, 0.2, 0.35, 0.5, 0.65, 0.8, 1].map((t) =>
      ankleUpper.getPoint(t).add(ankleLower.getPoint(t)).multiplyScalar(0.5),
    ),
  );
  const ankleRef = vec(0, -0.014, 0.024);
  bindingGroup.add(
    new THREE.Mesh(buildStrapGeo(ankleUpper, 32, 0.0055, 0.0075, 0.0032, ankleRef), matAuxStrap),
    new THREE.Mesh(buildStrapGeo(ankleLower, 32, 0.0055, 0.0075, 0.0032, ankleRef), matAuxStrap),
    new THREE.Mesh(buildStrapGeo(ankleMid, 28, 0.004, 0.007, 0.002, ankleRef), matLime),
  );
  for (const uCross of [0.24, 0.38, 0.5, 0.62, 0.76]) {
    const ribCurve = new THREE.CatmullRomCurve3([
      ankleLower.getPoint(uCross),
      ankleMid.getPoint(uCross),
      ankleUpper.getPoint(uCross),
    ]);
    bindingGroup.add(
      new THREE.Mesh(buildStrapGeo(ribCurve, 6, 0.0032, 0.0038, 0.0028, ankleRef), matAuxStrap),
    );
  }

  const ankleBuckle = new THREE.Group();
  orientBuckleAlongCurve(ankleBuckle, ankleMid, outSign > 0 ? 0.79 : 0.21, 0.0022, ankleRef);
  const abSaddle = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.024, 0.019), matChassis);
  abSaddle.position.x = -0.001;
  const abFrame = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.022, 0.017), matChrome);
  abFrame.position.x = 0.0018;
  const abLever = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.015, 0.01), matLime);
  abLever.position.set(0.004, 0.002, 0);
  ankleBuckle.add(abSaddle, abFrame, abLever);
  bindingGroup.add(ankleBuckle);

  // 5. Snug Contact-Fitted Nidecker Hexo Toecap Strap + Toothed Ladder
  const roundToe = (x) => Math.sign(x) * Math.abs(x) ** 0.72;
  const toeCurve = new THREE.CatmullRomCurve3(
    [-1, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1].map((s) => {
      const th = Math.PI * 0.5 - s * (Math.PI * 0.5 + 0.02);
      const x = 0.0755 * roundToe(Math.cos(th));
      const y = -0.047 + 0.038 * roundToe(Math.sin(th));
      const z = 0.134 + Math.max(0, Math.sin(th)) ** 0.85 * (0.172 - 0.134);
      return vec(x, y, z);
    }),
  );
  const toeRef = vec(0, -0.075, 0.15);
  const toeHalfThick = 0.003;
  const toeStrap = new THREE.Mesh(
    buildStrapGeo(toeCurve, 32, 0.0066, 0.014, toeHalfThick, toeRef),
    matAuxStrap,
  );
  const toeSpineCurve = new THREE.CatmullRomCurve3(
    [0.16, 0.35, 0.5, 0.65, 0.84].map((u) => {
      const pt = toeCurve.getPoint(u);
      const radialNorm = pt.clone().sub(toeRef).normalize();
      return pt.addScaledVector(radialNorm, 0.0024);
    }),
  );
  const toeSpine = new THREE.Mesh(
    buildStrapGeo(toeSpineCurve, 22, 0.0032, 0.005, 0.0026, toeRef),
    matLime,
  );
  const ladderUs = outSign > 0 ? [0.75, 0.83, 0.92, 1.0] : [0.0, 0.08, 0.17, 0.25];
  const toeLadderCurve = new THREE.CatmullRomCurve3(
    ladderUs.map((u) => {
      const p = toeCurve.getPoint(u);
      const n = p.clone().sub(toeRef).normalize();
      return p.addScaledVector(n, -0.0008);
    }),
  );
  const toeLadder = new THREE.Mesh(
    buildStrapGeo(toeLadderCurve, 12, 0.0046, 0.0052, 0.0022, toeRef),
    matChassis,
  );
  bindingGroup.add(toeStrap, toeSpine, toeLadder);

  const toeBuckle = new THREE.Group();
  orientBuckleAlongCurve(toeBuckle, toeCurve, outSign > 0 ? 0.8 : 0.2, 0.0014, toeRef);
  const tbSaddle = new THREE.Mesh(new THREE.BoxGeometry(0.0044, 0.015, 0.0125), matChassis);
  tbSaddle.position.x = -0.0006;
  const tbFrame = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.0135, 0.011), matChrome);
  tbFrame.position.x = 0.0016;
  const tbLever = new THREE.Mesh(new THREE.BoxGeometry(0.0032, 0.0095, 0.0075), matLime);
  tbLever.position.set(0.0034, 0.0015, 0);
  toeBuckle.add(tbSaddle, tbFrame, tbLever);
  bindingGroup.add(toeBuckle);

  // Measure radial surface clearance between Hexo toe strap inner face and Kita toe-box meshes
  const toeTestMat = new THREE.MeshBasicMaterial();
  const toeTestMeshes = kita.toeGeos.map((g) => {
    const m = new THREE.Mesh(g, toeTestMat);
    m.updateMatrixWorld(true);
    return m;
  });
  const toeRay = new THREE.Raycaster();
  let minClearM = Infinity;
  for (let i = 4; i <= 28; i++) {
    const u = i / 32;
    const pt = toeCurve.getPoint(u);
    const tan = toeCurve.getTangent(u).normalize();
    const radialNorm = pt.clone().sub(toeRef).normalize();
    radialNorm.addScaledVector(tan, -radialNorm.dot(tan)).normalize();
    const innerPt = pt.clone().addScaledVector(radialNorm, -toeHalfThick);
    const target = vec(0, -0.036, innerPt.z);
    const dir = target.sub(innerPt).normalize();
    toeRay.set(innerPt.clone().addScaledVector(dir, -0.05), dir);
    const hits = toeRay.intersectObjects(toeTestMeshes, false);
    if (hits[0]) {
      minClearM = Math.min(minClearM, hits[0].distance - 0.05);
    }
  }
  toeTestMat.dispose();
  const minToeStrapClearanceMm = Number(
    ((Number.isFinite(minClearM) ? minClearM : 0) * 1000).toFixed(1),
  );

  let meshCount = 0;
  root.traverse((obj) => {
    if (obj.isMesh) {
      meshCount++;
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  return {
    side,
    root,
    syncGroup,
    bootGroup: kita.boot,
    cuffPivot: kita.cuffPivot,
    bindingGroup,
    highbackPivot,
    mats: allMats,
    meshCount,
    minToeStrapClearanceMm,
  };
}

/**
 * Mounts watertight Nidecker Supermatic / Asym Hadron bindings + Dual-BOA Kita boots
 * compacted via `compactRigidSubtreeByMaterial` (4 visible meshes per foot, 8 total <= 12).
 */
export function mountCompactProSnowboardBindings(rider, assembly = null) {
  const left = buildSingleProBinding('Left');
  const right = buildSingleProBinding('Right');
  rider.bones.LeftAnkle.add(left.root);
  rider.bones.RightAnkle.add(right.root);

  const pairs = { Left: left, Right: right };
  let compactedMeshCount = 0;
  for (const side of ['Left', 'Right']) {
    const pair = pairs[side];
    compactRigidSubtreeByMaterial(pair.bootGroup, new Set([pair.cuffPivot]));
    compactRigidSubtreeByMaterial(pair.cuffPivot);
    compactRigidSubtreeByMaterial(pair.bindingGroup, new Set([pair.highbackPivot]));
    compactRigidSubtreeByMaterial(pair.highbackPivot);
    compactedMeshCount += countVisibleMeshes(pair.root);
  }

  const allMats = [...left.mats, ...right.mats];
  const tmpKnee = new THREE.Vector3();
  const tmpShin = new THREE.Vector3();
  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const Z_AXIS = new THREE.Vector3(0, 0, 1);
  const qPitch = new THREE.Quaternion();
  const qCant = new THREE.Quaternion();
  const tmpBaseOffsetMat = new THREE.Matrix4().makeTranslation(0, -0.0016, 0);
  const tmpInvAsm = new THREE.Matrix4();
  const tmpAnkleAsm = new THREE.Matrix4();
  const tmpInvAnkleAsm = new THREE.Matrix4();
  const tmpDeformAsm = new THREE.Matrix4();
  const tmpSyncMat = new THREE.Matrix4();
  const tmpDetachedMat = new THREE.Matrix4();
  const tmpDeckEuler = new THREE.Euler(0, 0, 0, 'ZXY');
  const tmpDeckQuat = new THREE.Quaternion();
  const tmpPivot = new THREE.Vector3();
  const tmpRotPivot = new THREE.Vector3();
  const tmpDeformPos = new THREE.Vector3();
  const UNIT_SCALE = new THREE.Vector3(1, 1, 1);
  const tmpSyncScale = new THREE.Vector3(1, 1, 1);
  const deckPinY = boardBaseRestY(STANCE_PIN_Z) + boardThicknessAt(STANCE_PIN_Z);

  let lastSolid = true;
  let lastOp = 1;
  let detachedSide = null;
  let detachedRestMatrix = null;

  function setBindingVisibility(visible = true) {
    const show = visible !== false;
    left.bindingGroup.visible = show;
    right.bindingGroup.visible = show;
  }

  function setDetachedFreeSide(freeSide, targetAssembly, restMatrix) {
    if (detachedSide && detachedSide !== freeSide) {
      const prev = pairs[detachedSide];
      prev.syncGroup.add(prev.bindingGroup);
      prev.bindingGroup.position.set(0, 0, 0);
      prev.bindingGroup.quaternion.identity();
      prev.bindingGroup.scale.set(1, 1, 1);
      detachedSide = null;
      detachedRestMatrix = null;
    }
    if (freeSide && pairs[freeSide] && targetAssembly && restMatrix) {
      const pair = pairs[freeSide];
      if (pair.bindingGroup.parent !== targetAssembly) {
        targetAssembly.add(pair.bindingGroup);
      }
      detachedSide = freeSide;
      detachedRestMatrix = restMatrix;
    }
  }

  function buildBoardDeformMatrixAtZ(zBind, bendRad, twistRad, outMat) {
    const { localTwist, slopeY } = boardDeformAtZ(zBind, bendRad, twistRad);
    const slopeRad = Math.atan(slopeY);
    const rootLiftY = boardRootLiftY(bendRad);
    tmpDeckEuler.set(-slopeRad, 0, localTwist, 'ZXY');
    tmpDeckQuat.setFromEuler(tmpDeckEuler);
    tmpPivot.set(0, deckPinY, zBind);
    tmpRotPivot.copy(tmpPivot).applyQuaternion(tmpDeckQuat);
    tmpDeformPos.set(
      tmpPivot.x - tmpRotPivot.x,
      tmpPivot.y + rootLiftY - tmpRotPivot.y,
      tmpPivot.z - tmpRotPivot.z,
    );
    return outMat.compose(tmpDeformPos, tmpDeckQuat, UNIT_SCALE);
  }

  function updateSnowboardBootAndBinding(bendDeg = 0, twistDeg = 0) {
    const bendRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(Number.isFinite(bendDeg) ? bendDeg : 0, -10, 22),
    );
    const twistRad = THREE.MathUtils.degToRad(
      THREE.MathUtils.clamp(Number.isFinite(twistDeg) ? twistDeg : 0, -20, 20),
    );
    const isDeformed = Math.abs(bendRad) > 1e-7 || Math.abs(twistRad) > 1e-7;
    const asm = assembly ?? rider.root.parent;
    if (asm) {
      asm.updateWorldMatrix(true, false);
      tmpInvAsm.copy(asm.matrixWorld).invert();
    }

    for (const [side, pair] of [
      ['Left', left],
      ['Right', right],
    ]) {
      const ankle = rider.bones[`${side}Ankle`];
      const knee = rider.bones[`${side}Knee`];
      ankle.updateWorldMatrix(true, false);
      knee.updateWorldMatrix(true, false);
      knee.getWorldPosition(tmpKnee);
      tmpShin.copy(tmpKnee);
      ankle.worldToLocal(tmpShin);
      if (tmpShin.lengthSq() < 1e-8) continue;
      tmpShin.normalize();

      if (detachedSide === side && detachedRestMatrix) {
        pair.syncGroup.position.set(0, -0.0016, 0);
        pair.syncGroup.quaternion.identity();
      } else if (isDeformed && asm) {
        tmpAnkleAsm.multiplyMatrices(tmpInvAsm, ankle.matrixWorld);
        const zBind = tmpAnkleAsm.elements[14] >= 0 ? STANCE_PIN_Z : -STANCE_PIN_Z;
        buildBoardDeformMatrixAtZ(zBind, bendRad, twistRad, tmpDeformAsm);
        tmpInvAnkleAsm.copy(tmpAnkleAsm).invert();
        tmpSyncMat
          .copy(tmpInvAnkleAsm)
          .multiply(tmpDeformAsm)
          .multiply(tmpAnkleAsm)
          .multiply(tmpBaseOffsetMat);
        tmpSyncMat.decompose(pair.syncGroup.position, pair.syncGroup.quaternion, tmpSyncScale);
      } else {
        pair.syncGroup.position.set(0, -0.0016, 0);
        pair.syncGroup.quaternion.identity();
      }

      const foreRad = THREE.MathUtils.clamp(
        Math.atan2(tmpShin.z, Math.max(0.18, tmpShin.y)),
        THREE.MathUtils.degToRad(2),
        THREE.MathUtils.degToRad(36),
      );
      const cantZ = -THREE.MathUtils.clamp(
        Math.atan2(tmpShin.x, Math.max(0.18, tmpShin.y)),
        THREE.MathUtils.degToRad(-14),
        THREE.MathUtils.degToRad(14),
      );
      qPitch.setFromAxisAngle(X_AXIS, foreRad);
      qCant.setFromAxisAngle(Z_AXIS, cantZ);
      pair.cuffPivot.quaternion.copy(qCant).multiply(qPitch);

      if (detachedSide === side && detachedRestMatrix) {
        if (isDeformed) {
          const zBind = detachedRestMatrix.elements[14] >= 0 ? STANCE_PIN_Z : -STANCE_PIN_Z;
          buildBoardDeformMatrixAtZ(zBind, bendRad, twistRad, tmpDeformAsm);
          tmpDetachedMat.copy(tmpDeformAsm).multiply(detachedRestMatrix).multiply(tmpBaseOffsetMat);
        } else {
          tmpDetachedMat.multiplyMatrices(detachedRestMatrix, tmpBaseOffsetMat);
        }
        tmpDetachedMat.decompose(
          pair.bindingGroup.position,
          pair.bindingGroup.quaternion,
          pair.bindingGroup.scale,
        );
        pair.highbackPivot.rotation.set(THREE.MathUtils.degToRad(16), 0, 0);
      } else {
        pair.highbackPivot.rotation.set(
          THREE.MathUtils.clamp(
            foreRad * 0.9,
            THREE.MathUtils.degToRad(14),
            THREE.MathUtils.degToRad(32),
          ),
          0,
          cantZ * 0.35,
        );
      }
    }
  }

  updateSnowboardBootAndBinding(0, 0);

  return {
    left,
    right,
    meshCount: left.meshCount + right.meshCount,
    compactedMeshCount,
    minToeStrapClearanceMm: Math.min(left.minToeStrapClearanceMm, right.minToeStrapClearanceMm),
    updateSnowboardBootAndBinding,
    setBindingVisibility,
    setDetachedFreeSide,
    setEvidenceOpacity(opacity, solid) {
      if (solid === lastSolid && Math.abs(opacity - lastOp) < 1e-4) return;
      for (const m of allMats) {
        m.transparent = !solid;
        m.opacity = solid ? 1 : Math.max(0.55, opacity);
        m.depthWrite = solid;
        m.needsUpdate = true;
      }
      lastSolid = solid;
      lastOp = opacity;
    },
    dispose() {
      for (const pair of [left, right]) {
        if (pair.bindingGroup.parent && pair.bindingGroup.parent !== pair.syncGroup) {
          pair.bindingGroup.removeFromParent();
          pair.bindingGroup.traverse((obj) => {
            if (obj.isMesh) obj.geometry?.dispose();
          });
        }
        pair.root.removeFromParent();
        pair.root.traverse((obj) => {
          if (obj.isMesh) obj.geometry?.dispose();
        });
      }
      for (const m of allMats) m.dispose();
    },
  };
}

// ============================================================================
// 3. 155 CM #9BCC15 TRACKK BOARD #8 SNOWBOARD + P-TEX BASE + DUAL WIT PODS
// ============================================================================

function boardHalfWidthAt(z) {
  const absZ = Math.abs(z);
  const waist = 0.1235; // 24.7 cm waist (Board #8)
  const tipMax = z >= 0 ? 0.148 : 0.145; // 29.6 cm nose / 29.0 cm tail
  if (absZ <= EE_HALF_M) {
    const u = absZ / EE_HALF_M;
    return waist + (tipMax - waist) * u * u;
  }
  const tipLen = HALF_LEN_M - EE_HALF_M;
  const u = Math.min(1, (absZ - EE_HALF_M) / tipLen);
  return Math.max(0.012, tipMax * Math.sqrt(Math.max(0, 1 - u * u)));
}

const BOARD_STANCE_HALF_WIDTH_M = boardHalfWidthAt(STANCE_PIN_Z);

function boardBaseRestY(z) {
  const absZ = Math.abs(z);
  if (absZ <= EE_HALF_M) {
    const u = z / EE_HALF_M;
    return 0.006 * (1 - u * u); // 6 mm active camber
  }
  const tipLen = HALF_LEN_M - EE_HALF_M;
  const u = Math.min(1, (absZ - EE_HALF_M) / tipLen);
  const rise = z >= 0 ? 0.045 : 0.028; // 45 mm nose / 28 mm tail progressive radial kick
  return rise * (0.18 * u * u + 0.82 * Math.pow(u, 2.75));
}

function boardThicknessAt(z) {
  const u = Math.abs(z / HALF_LEN_M);
  return 0.012 - 0.0055 * Math.pow(u, 1.8);
}

function scaleZForLength(zRest, boardLengthCm) {
  const lenCm = Number.isFinite(boardLengthCm)
    ? THREE.MathUtils.clamp(boardLengthCm, 135, 180)
    : 155;
  const halfDeltaM = ((lenCm - 155) / 100) * 0.5;
  const absZ = Math.abs(zRest);
  if (Math.abs(halfDeltaM) < 1e-6 || absZ <= OUTER_START_M) {
    return { z: zRest, dzdz: 1 };
  }
  const u = THREE.MathUtils.clamp((absZ - OUTER_START_M) / OUTER_SPAN_M, 0, 1);
  const u2 = Math.min(1, u * 2);
  const s = smooth5(u2);
  const dsdu = u < 0.5 ? 2 * smooth5Deriv(u2) : 0;
  const ramp = u * s;
  const drampDu = s + u * dsdu;
  return {
    z: zRest + Math.sign(zRest) * halfDeltaM * ramp,
    dzdz: Math.max(0.15, 1 + (halfDeltaM / OUTER_SPAN_M) * drampDu),
  };
}

/** Convert Pocket Knife bendMm (arch depth in mm across effective edge) cleanly to bendDeg. */
export function bendMmToBendDeg(bendMm) {
  if (!Number.isFinite(bendMm)) return 0;
  const eeU = EE_HALF_M / HALF_LEN_M;
  const bendRad = (bendMm * 0.001) / (0.24 * eeU * eeU);
  return THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(bendRad), -10, 22);
}

function boardDeformAtZ(z, bendRad, twistRad) {
  const eeU = EE_HALF_M / HALF_LEN_M;
  const D = bendRad * 0.24 * eeU * eeU;
  const pinDy = D * (STANCE_PIN_Z / EE_HALF_M) ** 2;
  const absZ = Math.abs(z);
  let rawDy;
  let slopeY;
  if (absZ <= EE_HALF_M) {
    rawDy = D * (z / EE_HALF_M) ** 2;
    slopeY = (2 * D * z) / (EE_HALF_M * EE_HALF_M);
  } else {
    rawDy = D + ((2 * D) / EE_HALF_M) * (absZ - EE_HALF_M);
    slopeY = Math.sign(z) * ((2 * D) / EE_HALF_M);
  }
  const dy = rawDy - pinDy;
  const localTwist = twistRad * THREE.MathUtils.clamp(z / EE_HALF_M, -1.2, 1.2);
  return { dy, localTwist, slopeY };
}

function boardRootLiftY(bendRad) {
  const centerDy = boardDeformAtZ(0, bendRad, 0).dy;
  return Math.max(0, -(boardBaseRestY(0) + centerDy));
}

function buildPodMesh() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.0324, 0.01144, 0.0234),
    new THREE.MeshStandardMaterial({ color: 0x17191c, roughness: 0.36, metalness: 0.2 }),
  );
  body.position.y = 0.00572;
  body.castShadow = true;
  g.add(body);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.029, 0.0022, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x3b4452, roughness: 0.35, metalness: 0.4 }),
  );
  cap.position.y = 0.0118;
  g.add(cap);

  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.02, 0.0026, 0.0052),
    new THREE.MeshStandardMaterial({
      color: 0x9bcc15,
      emissive: 0x65a30d,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  led.position.set(0, 0.0132, 0.005);
  g.add(led);
  return g;
}

/**
 * Create the watertight 158 cm #9BCC15 Trackk All-Mountain Snowboard with matte-black P-Tex
 * giant #9BCC15 TRACKK running base, #17251B topsheet decals, mandatory FRONT (+0.50 m) /
 * REAR (-0.50 m) WIT sensor pods, and real-time length/bend/twist deformation.
 */
export function createTrackkAllMountainBoard() {
  const root = new THREE.Group();
  root.name = 'TrackkAllMountainBoard';

  const stations = 220;
  const cols = 5;
  const positions = [];
  const uvs = [];
  const restVerts = [];
  const topDeckIndices = [];
  const railIndices = [];
  const baseIndices = [];

  // Top deck surface (material group 0) & dark ABS sidewall bevel rails (material group 2)
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const z = -HALF_LEN_M + t * BOARD_LEN_M;
    const hw = boardHalfWidthAt(z);
    const yBase = boardBaseRestY(z);
    const thick = boardThicknessAt(z);
    const yTop = yBase + thick;
    const xs = [-hw, -hw * 0.94, 0, hw * 0.94, hw];
    const ys = [yBase + thick * 0.5, yTop, yTop, yTop, yBase + thick * 0.5];
    for (let c = 0; c < cols; c++) {
      positions.push(xs[c], ys[c], z);
      uvs.push(c / (cols - 1), t);
      restVerts.push(xs[c], ys[c], z);
    }
  }
  for (let i = 0; i < stations; i++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = i * cols + c;
      const b = a + 1;
      const d = (i + 1) * cols + c;
      const e = d + 1;
      const target = c === 0 || c === cols - 2 ? railIndices : topDeckIndices;
      target.push(a, d, b, b, d, e);
    }
  }

  // Running base surface (material group 1) meeting deck cleanly along ±hw rails
  const baseOffset = (stations + 1) * cols;
  for (let i = 0; i <= stations; i++) {
    const t = i / stations;
    const z = -HALF_LEN_M + t * BOARD_LEN_M;
    const hw = boardHalfWidthAt(z);
    const yBase = boardBaseRestY(z);
    const thick = boardThicknessAt(z);
    const ring = [
      [-hw, yBase + thick * 0.5],
      [-hw * 0.96, yBase],
      [0, yBase],
      [hw * 0.96, yBase],
      [hw, yBase + thick * 0.5],
    ];
    for (let c = 0; c < cols; c++) {
      const [rx, ry] = ring[c];
      positions.push(rx, ry, z);
      uvs.push(t, 1 - c / (cols - 1));
      restVerts.push(rx, ry, z);
    }
  }
  for (let i = 0; i < stations; i++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = baseOffset + i * cols + c;
      const b = a + 1;
      const d = baseOffset + (i + 1) * cols + c;
      const e = d + 1;
      baseIndices.push(a, b, d, b, e, d);
    }
  }

  // Closed tail & nose end caps so the combined board shell is 100% watertight (+volume)
  const addEndCap = (stationIdx, isNose) => {
    const z = -HALF_LEN_M + (stationIdx / stations) * BOARD_LEN_M;
    const yBase = boardBaseRestY(z);
    const thick = boardThicknessAt(z);
    const centerIdx = positions.length / 3;
    positions.push(0, yBase + thick * 0.5, z);
    uvs.push(0.5, isNose ? 1 : 0);
    restVerts.push(0, yBase + thick * 0.5, z);

    const dRow = stationIdx * cols;
    const bRow = baseOffset + stationIdx * cols;
    const perimeter = [
      dRow + 0,
      dRow + 1,
      dRow + 2,
      dRow + 3,
      dRow + 4,
      bRow + 3,
      bRow + 2,
      bRow + 1,
    ];
    for (let k = 0; k < perimeter.length; k++) {
      const p0 = perimeter[k];
      const p1 = perimeter[(k + 1) % perimeter.length];
      if (isNose) {
        topDeckIndices.push(centerIdx, p1, p0);
      } else {
        topDeckIndices.push(centerIdx, p0, p1);
      }
    }
  };
  addEndCap(0, false);
  addEndCap(stations, true);

  const boardGeo = new THREE.BufferGeometry();
  boardGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  boardGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  boardGeo.setIndex([...topDeckIndices, ...baseIndices, ...railIndices]);
  boardGeo.clearGroups();
  boardGeo.addGroup(0, topDeckIndices.length, 0);
  boardGeo.addGroup(topDeckIndices.length, baseIndices.length, 1);
  boardGeo.addGroup(topDeckIndices.length + baseIndices.length, railIndices.length, 2);
  boardGeo.computeVertexNormals();

  const deckMat = new THREE.MeshPhysicalMaterial({
    color: 0x9bcc15,
    roughness: 0.36,
    metalness: 0.05,
    clearcoat: 0.32,
    clearcoatRoughness: 0.22,
    side: THREE.FrontSide,
  });
  const baseWordTex = createBigBaseWordmarkTexture({ width: 1024, height: 256, fontPx: 162 });
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: baseWordTex,
    roughness: 0.45,
    metalness: 0.14,
    side: THREE.FrontSide,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x181c22,
    roughness: 0.48,
    metalness: 0.08,
    side: THREE.FrontSide,
  });

  const boardMesh = new THREE.Mesh(boardGeo, [deckMat, baseMat, railMat]);
  boardMesh.name = 'TrackkAllMountainBoardMesh';
  boardMesh.castShadow = true;
  boardMesh.receiveShadow = true;
  root.add(boardMesh);

  // Dual topsheet #17251B TRACKK wordmark decal plates
  const wordTex = createBoardWordmarkTexture();
  const makeWordDecal = (zCenter, name) => {
    const mat = new THREE.MeshStandardMaterial({
      map: wordTex,
      roughness: 0.36,
      metalness: 0.05,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.062), mat);
    m.name = name;
    m.rotation.order = 'YXZ';
    m.rotation.y = Math.PI / 2;
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, boardBaseRestY(zCenter) + boardThicknessAt(zCenter) + 0.0014, zCenter);
    root.add(m);
    return m;
  };
  const wordCenter = makeWordDecal(0, 'TrackkTopsheetWordmark_CENTER');
  const wordFore = makeWordDecal(0.38, 'TrackkTopsheetWordmark_FORE');

  // Mandatory FRONT (+0.56 m) & REAR (-0.56 m) Trackk WIT sensor pods
  const frontPod = buildPodMesh();
  const rearPod = buildPodMesh();
  frontPod.name = 'SnowboardPod_FRONT';
  rearPod.name = 'SnowboardPod_REAR';
  root.add(frontPod);
  root.add(rearPod);

  const deckTopY = boardBaseRestY(0) + boardThicknessAt(0);
  root.userData.teachingAsset = 'trackk-all-mountain-155-v6';
  root.userData.teachingDeckY = deckTopY;
  root.userData.teachingHalfWidthM = BOARD_HALF_WIDTH_MAX_M;
  root.userData.stanceHalfWidthM = BOARD_STANCE_HALF_WIDTH_M;

  function deckSurfaceSlopeY(z) {
    const eps = 0.002;
    const y1 = boardBaseRestY(z + eps) + boardThicknessAt(z + eps);
    const y0 = boardBaseRestY(z - eps) + boardThicknessAt(z - eps);
    return (y1 - y0) / (2 * eps);
  }

  function updatePod(pod, zRest, bendRad, twistRad, lengthCm) {
    const { dy, localTwist, slopeY } = boardDeformAtZ(zRest, bendRad, twistRad);
    const { z, dzdz } = scaleZForLength(zRest, lengthCm);
    const totalSlope = (deckSurfaceSlopeY(zRest) + slopeY) / dzdz;
    pod.position.set(0, boardBaseRestY(zRest) + boardThicknessAt(zRest) + dy, z);
    pod.rotation.set(-Math.atan(totalSlope), 0, localTwist, 'YXZ');
  }

  let lastBendDeg = NaN;
  let lastTwistDeg = NaN;
  let lastLengthCm = NaN;

  function deform(bendDeg = 0, twistDeg = 0, boardLengthCm = 155) {
    const bDeg = THREE.MathUtils.clamp(Number.isFinite(bendDeg) ? bendDeg : 0, -10, 22);
    const tDeg = THREE.MathUtils.clamp(Number.isFinite(twistDeg) ? twistDeg : 0, -20, 20);
    const lCm = THREE.MathUtils.clamp(
      Number.isFinite(boardLengthCm) ? boardLengthCm : 155,
      135,
      180,
    );
    if (
      Math.abs(bDeg - lastBendDeg) < 1e-5 &&
      Math.abs(tDeg - lastTwistDeg) < 1e-5 &&
      Math.abs(lCm - lastLengthCm) < 1e-4
    ) {
      return;
    }
    lastBendDeg = bDeg;
    lastTwistDeg = tDeg;
    lastLengthCm = lCm;

    const bendRad = THREE.MathUtils.degToRad(bDeg);
    const twistRad = THREE.MathUtils.degToRad(tDeg);
    const posAttr = boardGeo.getAttribute('position');
    const vertCount = restVerts.length / 3;

    for (let i = 0; i < vertCount; i++) {
      const rx = restVerts[i * 3];
      const ry = restVerts[i * 3 + 1];
      const rz = restVerts[i * 3 + 2];
      const { dy, localTwist } = boardDeformAtZ(rz, bendRad, twistRad);
      const { z } = scaleZForLength(rz, lCm);
      const c = Math.cos(localTwist);
      const s = Math.sin(localTwist);
      posAttr.setXYZ(i, rx * c, ry + rx * s + dy, z);
    }
    posAttr.needsUpdate = true;
    boardGeo.computeVertexNormals();
    boardGeo.computeBoundingBox();
    boardGeo.computeBoundingSphere();

    const centerDeform = boardDeformAtZ(0, bendRad, twistRad);
    wordCenter.position.set(0, deckTopY + centerDeform.dy + 0.0014, 0);
    root.position.y = Math.max(0, -(boardBaseRestY(0) + centerDeform.dy));
    const foreDeform = boardDeformAtZ(0.38, bendRad, twistRad);
    const foreScale = scaleZForLength(0.38, lCm);
    wordFore.position.set(
      0,
      boardBaseRestY(0.38) + boardThicknessAt(0.38) + foreDeform.dy + 0.0014,
      foreScale.z,
    );
    wordFore.rotation.z = -Math.atan(foreDeform.slopeY / foreScale.dzdz);

    updatePod(frontPod, SENSOR_Z.FRONT, bendRad, twistRad, lCm);
    updatePod(rearPod, SENSOR_Z.REAR, bendRad, twistRad, lCm);
  }

  deform(0, 0, 155);

  return {
    root,
    boardMesh,
    deckMesh: boardMesh,
    baseMesh: boardMesh,
    frontPod,
    rearPod,
    deckTopY,
    eeHalfM: EE_HALF_M,
    halfWidthM: BOARD_HALF_WIDTH_MAX_M,
    stanceHalfWidthM: BOARD_STANCE_HALF_WIDTH_M,
    deform,
    dispose() {
      const disposedTextures = new Set();
      const disposeMat = (m) => {
        if (!m) return;
        if (m.map && !disposedTextures.has(m.map)) {
          disposedTextures.add(m.map);
          m.map.dispose();
        }
        m.dispose();
      };
      root.traverse((n) => {
        if (n.isMesh) {
          n.geometry?.dispose();
          if (Array.isArray(n.material)) {
            for (const m of n.material) disposeMat(m);
          } else {
            disposeMat(n.material);
          }
        }
      });
      root.removeFromParent();
    },
  };
}

// ============================================================================
// 4. MONTY V6 TRACKK ALPINE GARMENTS (SKINNED TO 17-BONE SETUPRIDER SKELETON)
// ============================================================================

/**
 * Build Monty V6 airtight Svelte Mogul-Block PBR snowboard outerwear bound in
 * rider.root-local space to the 17-bone setupRider skeleton.
 */
export function buildMontyV6Garments(root, bones, opts = {}) {
  const snugness = THREE.MathUtils.clamp(opts.snugness ?? 1.0, 0, 1.25);
  const cw =
    typeof opts.colorway === 'string'
      ? (POCKET_COLORWAYS[opts.colorway] ?? POCKET_COLORWAYS['trackk-alpine'])
      : (opts.colorway ?? POCKET_COLORWAYS['trackk-alpine']);
  const showMogulBlocks = opts.showMogulBlocks ?? true;
  const showLateralStripes = opts.showLateralStripes ?? true;
  const showArmStripes = opts.showArmStripes ?? true;
  const usePbrMaps = opts.usePbrMaps ?? true;
  const pbrSize = opts.pbrSize ?? 256;

  const pbr = usePbrMaps ? createWardrobePbrMaps(pbrSize) : null;

  const raceT = Math.max(0, (snugness - 1) / 0.25);
  const legProfile = raceT > 0 ? lerpArr(V6_LEG, V6_RACE_LEG, raceT) : V6_LEG;
  const sleeveProfile = raceT > 0 ? lerpArr(V6_SLEEVE, V6_RACE_SLEEVE, raceT) : V6_SLEEVE;
  const jacketRows = raceT > 0 ? lerpRows(V6_JACKET, V6_RACE_JACKET, raceT) : V6_JACKET;

  const jacketAt = (y) => {
    const hi = jacketRows.findIndex((r) => r[0] >= y);
    const k = hi < 0 ? jacketRows.length - 2 : Math.max(0, hi - 1);
    const [y0, w0, d0] = jacketRows[k];
    const [y1, w1, d1] = jacketRows[Math.min(k + 1, jacketRows.length - 1)];
    const t = y1 === y0 ? 0 : THREE.MathUtils.clamp((y - y0) / (y1 - y0), 0, 1);
    return {
      w: THREE.MathUtils.lerp(w0, w1, t),
      d: THREE.MathUtils.lerp(d0, d1, t),
    };
  };

  const makeMat = (
    name,
    color,
    roughness,
    metalness = 0,
    {
      mapKind = null,
      sheen = 0,
      clearcoat = 0,
      clearcoatRoughness = 0.25,
      normalScale = 0.12,
      envMapIntensity = 0.85,
      useAlbedo = true,
    } = {},
  ) => {
    const m = new THREE.MeshPhysicalMaterial({
      name,
      color,
      roughness,
      metalness,
      vertexColors: true,
      envMapIntensity,
    });
    if (clearcoat > 0) {
      m.clearcoat = clearcoat;
      m.clearcoatRoughness = clearcoatRoughness;
    }
    if (sheen > 0) {
      m.sheen = sheen;
      m.sheenRoughness = 0.72;
      m.sheenColor = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.3);
    }
    if (pbr && mapKind) {
      if (useAlbedo) m.map = pbr[mapKind].albedoMap;
      m.normalMap = pbr[mapKind].normalMap;
      m.normalScale = new THREE.Vector2(normalScale, normalScale);
      m.roughnessMap = pbr[mapKind].roughnessMap;
    }
    return m;
  };

  const mats = {
    shell: makeMat('v6 technical shell', cw.shell, 0.62, 0.02, {
      mapKind: 'ripstop',
      sheen: 0.36,
      clearcoat: 0.08,
      clearcoatRoughness: 0.44,
      normalScale: 0.173,
    }),
    yoke: makeMat('v6 shoulder yoke', cw.yoke, 0.62, 0.02, {
      mapKind: 'ripstop',
      sheen: 0.32,
      clearcoat: 0.07,
      clearcoatRoughness: 0.46,
      normalScale: 0.157,
    }),
    flank: makeMat('v6 flank gusset', cw.flank, 0.7, 0.02, {
      mapKind: 'twill',
      sheen: 0.3,
      normalScale: 0.146,
    }),
    waistband: makeMat('v6 waist hem band', cw.waistband, 0.58, 0.04, {
      mapKind: 'kevlar',
      sheen: 0.24,
      normalScale: 0.157,
    }),
    sleeveLeft: makeMat('v6 left sleeve', cw.sleeveLeft, 0.62, 0.02, {
      mapKind: 'ripstop',
      sheen: 0.34,
      clearcoat: 0.07,
      clearcoatRoughness: 0.46,
      normalScale: 0.157,
    }),
    sleeveRight: makeMat('v6 right sleeve', cw.sleeveRight, 0.62, 0.02, {
      mapKind: 'ripstop',
      sheen: 0.34,
      clearcoat: 0.07,
      clearcoatRoughness: 0.46,
      normalScale: 0.157,
    }),
    pants: makeMat('v6 softshell pants', cw.pants, 0.7, 0.01, {
      mapKind: 'twill',
      sheen: 0.4,
      clearcoat: 0.05,
      clearcoatRoughness: 0.54,
      normalScale: 0.146,
    }),
    reinforcement: makeMat('v6 kevlar scuff guard', cw.scuffGuard, 0.82, 0.02, {
      mapKind: 'kevlar',
      sheen: 0.2,
      normalScale: 0.216,
    }),
    mogulLeft: makeMat('v6 left mogul knee block', cw.mogulBlockLeft, 0.55, 0.04, {
      mapKind: 'kevlar',
      sheen: 0.26,
      clearcoat: 0.09,
      clearcoatRoughness: 0.38,
      normalScale: 0.2,
    }),
    mogulRight: makeMat('v6 right mogul knee block', cw.mogulBlockRight, 0.55, 0.04, {
      mapKind: 'kevlar',
      sheen: 0.26,
      clearcoat: 0.09,
      clearcoatRoughness: 0.38,
      normalScale: 0.2,
    }),
    mogulBorder: makeMat('v6 mogul knee border', cw.mogulBorder, 0.8, 0.02, {
      mapKind: 'kevlar',
      normalScale: 0.227,
    }),
    stripeLeft: makeMat('v6 left lateral stripe', cw.lateralStripeLeft, 0.52, 0.05, {
      mapKind: 'ripstop',
      clearcoat: 0.12,
      normalScale: 0.157,
    }),
    stripeRight: makeMat('v6 right lateral stripe', cw.lateralStripeRight, 0.52, 0.05, {
      mapKind: 'ripstop',
      clearcoat: 0.12,
      normalScale: 0.157,
    }),
    armStripeLeft: makeMat('v6 left arm stripe', cw.armStripeLeft, 0.52, 0.05, {
      mapKind: 'ripstop',
      clearcoat: 0.12,
      normalScale: 0.157,
    }),
    armStripeRight: makeMat('v6 right arm stripe', cw.armStripeRight, 0.52, 0.05, {
      mapKind: 'ripstop',
      clearcoat: 0.12,
      normalScale: 0.157,
    }),
    gloves: makeMat('v6 technical gloves', cw.gloves, 0.44, 0.02, {
      mapKind: 'kevlar',
      sheen: 0.26,
      clearcoat: 0.12,
      normalScale: 0.13,
    }),
    helmet: makeMat('v6 satin freeride helmet', cw.helmet, 0.42, 0.06, {
      clearcoat: 0.18,
      clearcoatRoughness: 0.34,
      envMapIntensity: 1.05,
      useAlbedo: false,
    }),
    rubber: makeMat('goggle gasket and strap', 0x15181c, 0.72),
    lens: makeMat('v6 flat-toric shield lens', cw.goggleLens, 0.14, 0.22, {
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.5,
      useAlbedo: false,
    }),
    reflective: makeMat('3M cuff trim', 0xdde3ea, 0.24, 0.35, {
      envMapIntensity: 1.2,
      useAlbedo: false,
    }),
    brand: makeMat('trackk lime trim', cw.brand, 0.44, 0.06, { useAlbedo: false }),
    zipper: makeMat('aquaguard center zipper', cw.zipper, 0.32, 0.25, {
      clearcoat: 0.4,
      useAlbedo: false,
    }),
    skin: makeMat('skin', 0xc4957a, 0.58, 0, { useAlbedo: false }),
    mask: makeMat('mfi merino storm mask', cw.mask, 0.86, 0, {
      mapKind: 'twill',
      sheen: 0.38,
      normalScale: 0.146,
    }),
    earPad: makeMat('v6 softshell helmet ear pads', 0x151a20, 0.86, 0, {
      mapKind: 'twill',
      sheen: 0.3,
      normalScale: 0.151,
    }),
  };
  mats.lens.emissive.setHex(cw.goggleLens);
  mats.lens.emissiveIntensity = 0.22;

  root.updateMatrixWorld(true);
  const boneList = Object.values(bones);
  const parts = [];
  const labels = [];

  const world = (name, xyz = [0, 0, 0]) =>
    new THREE.Vector3(...xyz).applyMatrix4(bones[name].matrixWorld);
  const fixed = (name) => () => [[boneList.indexOf(bones[name]), 1]];
  const weightsBetween = (a, b, amount) => [
    [boneList.indexOf(bones[a]), 1 - amount],
    [boneList.indexOf(bones[b]), amount],
  ];

  const torsoWeight = (p) => {
    const y = bones.Chest.worldToLocal(p.clone()).y;
    if (y < -0.09)
      return weightsBetween('Hips', 'Spine', THREE.MathUtils.smoothstep(y, -0.28, -0.09));
    return weightsBetween('Spine', 'Chest', THREE.MathUtils.smoothstep(y, -0.09, 0.2));
  };

  function add(geometry, mat, name, weights, shade = () => 1) {
    const pos = geometry.attributes.position;
    const count = pos.count;
    const colors = [];
    const indices = [];
    const skin = [];
    for (let i = 0; i < count; i++) {
      const p = new THREE.Vector3().fromBufferAttribute(pos, i);
      const up = geometry.attributes.normal ? geometry.attributes.normal.getY(i) : 0;
      const ao = 0.92 + 0.08 * (0.5 + 0.5 * up);
      const tone = shade(p, i) * ao;
      colors.push(tone, tone, tone);
      const row = weights(p, i);
      for (let j = 0; j < 4; j++) {
        indices.push(row[j]?.[0] ?? 0);
        skin.push(row[j]?.[1] ?? 0);
      }
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(indices, 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skin, 4));
    if (!geometry.attributes.uv) {
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    }
    parts.push({ geometry, mat });
    labels.push(name);
  }

  const loftSides = 48;

  function loft(
    name,
    rings,
    mat,
    weights,
    {
      sides = loftSides,
      square = 0.92,
      fold = 0,
      phase = (along) => along * 30,
      subdivide = 0,
      hemDrop = null,
      tone = null,
      uvScale = 1,
      noCaps = false,
    } = {},
  ) {
    rings = densifyRings(rings, subdivide);
    const vertices = [];
    const uv = [];
    const triangles = [];
    const tones = [];

    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      const tangent = rings[Math.min(i + 1, rings.length - 1)].c
        .clone()
        .sub(rings[Math.max(0, i - 1)].c)
        .normalize();
      const across = ring.across || new THREE.Vector3(1, 0, 0);
      const u = across.clone().addScaledVector(tangent, -tangent.dot(across)).normalize();
      if (u.lengthSq() < 0.5) u.set(0, 0, 1).addScaledVector(tangent, -tangent.z).normalize();
      const v = tangent.clone().cross(u).normalize();
      const along = i / (rings.length - 1);

      for (let j = 0; j < sides; j++) {
        const a = (j * Math.PI * 2) / sides;
        const round = (val) => Math.sign(val) * Math.abs(val) ** square;
        const amp = typeof fold === 'function' ? fold(along, a) : fold * Math.sin(Math.PI * along);
        const wave = Math.sin(phase(along) + Math.sin(a * 3) * 1.4);
        const crease = 1 + amp * wave;
        const p = ring.c
          .clone()
          .addScaledVector(u, round(Math.cos(a)) * ring.w * crease)
          .addScaledVector(v, round(Math.sin(a)) * ring.d * crease);
        if (i === 0 && hemDrop) p.addScaledVector(tangent, -hemDrop(a));
        vertices.push(...p.toArray());
        uv.push((j / sides) * uvScale, along * uvScale);
        tones.push((tone ? tone(along, a) : 1) * (1 + 0.3 * amp * wave));
        if (i < rings.length - 1) {
          const k = i * sides + j;
          const n = i * sides + ((j + 1) % sides);
          triangles.push(k, n, k + sides, n, n + sides, k + sides);
        }
      }
    }
    const start = vertices.length / 3;
    const capMap = new Map();
    if (!noCaps) {
      const capTone = name.includes('pant leg') ? 0.34 : 0.95;
      const startRingIdx = start + 2;
      const endRingIdx = startRingIdx + sides;
      const last = (rings.length - 1) * sides;

      vertices.push(...rings[0].c.toArray(), ...rings.at(-1).c.toArray());
      uv.push(0.5, 0, 0.5, 1);
      tones.push(capTone, capTone);

      for (let j = 0; j < sides; j++) {
        vertices.push(vertices[j * 3], vertices[j * 3 + 1], vertices[j * 3 + 2]);
        uv.push(uv[j * 2], uv[j * 2 + 1]);
        tones.push(capTone);
        capMap.set(startRingIdx + j, j);
      }
      for (let j = 0; j < sides; j++) {
        const src = last + j;
        vertices.push(vertices[src * 3], vertices[src * 3 + 1], vertices[src * 3 + 2]);
        uv.push(uv[src * 2], uv[src * 2 + 1]);
        tones.push(capTone);
        capMap.set(endRingIdx + j, src);
      }

      const vAt = (idx) =>
        new THREE.Vector3(vertices[idx * 3], vertices[idx * 3 + 1], vertices[idx * 3 + 2]);
      const t0 = rings[1].c.clone().sub(rings[0].c);
      const tEnd = rings.at(-1).c.clone().sub(rings.at(-2).c);
      const flipStart = vAt(1).sub(rings[0].c).cross(vAt(0).sub(rings[0].c)).dot(t0) > 0;
      const flipEnd =
        vAt(last)
          .sub(rings.at(-1).c)
          .cross(vAt(last + 1).sub(rings.at(-1).c))
          .dot(tEnd) < 0;

      for (let j = 0; j < sides; j++) {
        const n = (j + 1) % sides;
        if (flipStart) triangles.push(start, startRingIdx + j, startRingIdx + n);
        else triangles.push(start, startRingIdx + n, startRingIdx + j);

        if (flipEnd) triangles.push(start + 1, endRingIdx + n, endRingIdx + j);
        else triangles.push(start + 1, endRingIdx + j, endRingIdx + n);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(
      g,
      mat,
      name,
      (p, index) =>
        weights(
          p,
          !noCaps && index === start
            ? 0
            : !noCaps && index === start + 1
              ? (rings.length - 1) * sides
              : !noCaps && capMap.has(index)
                ? capMap.get(index)
                : index,
        ),
      (_p, i) => tones[i],
    );
  }

  function profile(name, bone, rows, mat, weights = fixed(bone), options = {}) {
    const { frame: customFrame, ...loftOpts } = options;
    const frame = customFrame ?? bones[bone].matrixWorld;
    const across = new THREE.Vector3(1, 0, 0).transformDirection(frame);
    loft(
      name,
      rows.map(([y, w, d, z = 0]) => ({
        c: new THREE.Vector3(0, y, z).applyMatrix4(frame),
        w,
        d,
        across,
      })),
      mat,
      weights,
      { subdivide: 3, ...loftOpts },
    );
  }

  function band(
    name,
    bone,
    { y, z, ax, az, from, to, count = 32, taper = 0, droop = 0, noseNotch = 0 },
    halfHeight,
    halfThick,
    mat,
    square = 0.35,
    tone = null,
  ) {
    const up = new THREE.Vector3(0, 1, 0).transformDirection(bones[bone].matrixWorld);
    const rings = Array.from({ length: count }, (_, i) => {
      const t = from + ((to - from) * i) / (count - 1);
      const f = ((2 * i) / (count - 1) - 1) ** 2;
      const notch = noseNotch * Math.max(0, 1 - Math.abs(t) / 0.38) ** 2;
      return {
        c: world(bone, [ax * Math.sin(t), y - droop * f + notch / 2, z + az * Math.cos(t)]),
        w: halfHeight * (1 - taper * f * f) - notch / 2,
        d: halfThick,
        across: up,
      };
    });
    loft(name, rings, mat, fixed(bone), { sides: 18, square, tone });
  }

  function detail(
    name,
    bone,
    xyz,
    scale,
    mat,
    rotation = [0, 0, 0],
    tone = 1,
    frame = bones[bone].matrixWorld,
  ) {
    const g = new THREE.SphereGeometry(1, 28, 18);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...xyz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(...scale),
      ),
    );
    g.applyMatrix4(frame);
    add(g, mat, name, bone === 'Chest' ? torsoWeight : fixed(bone), () => tone);
  }

  function capsule(
    name,
    bone,
    xyz,
    radius,
    length,
    mat,
    rotation = [0, 0, 0],
    frame = bones[bone].matrixWorld,
  ) {
    const g = new THREE.CapsuleGeometry(radius, length, 4, 10);
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...xyz),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        new THREE.Vector3(1, 1, 1),
      ),
    );
    g.applyMatrix4(frame);
    add(g, mat, name, fixed(bone));
  }

  function seam(
    name,
    bone,
    points,
    radius,
    mat,
    weights = bone === 'Chest' ? torsoWeight : fixed(bone),
    tone = 1,
    worldPoints = false,
  ) {
    const curve = new THREE.CatmullRomCurve3(
      worldPoints ? points.map((p) => new THREE.Vector3(...p)) : points.map((p) => world(bone, p)),
    );
    add(new THREE.TubeGeometry(curve, 24, radius, 10, false), mat, name, weights, () => tone);
  }

  const jacketFront = (y, x, lift = 0.003) => {
    const { w, d } = jacketAt(y);
    const c = Math.min(1, (Math.abs(x) / w) ** (1 / 0.92));
    return d * Math.sqrt(Math.max(0, 1 - c * c)) ** 0.92 + lift;
  };

  function frontPatch(name, [x0, y0], [halfW, halfH], mat, lift = 0.004, tone = 1) {
    const nx = 10;
    const ny = 6;
    const vertices = [];
    const uvs = [];
    const triangles = [];
    for (let j = 0; j <= ny; j++) {
      for (let i = 0; i <= nx; i++) {
        const x = x0 + halfW * ((2 * i) / nx - 1);
        const y = y0 + halfH * ((2 * j) / ny - 1);
        vertices.push(...world('Chest', [x, y, jacketFront(y, x, lift)]).toArray());
        uvs.push(i / nx, j / ny);
      }
    }
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * (nx + 1) + i;
        triangles.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(g, mat, name, torsoWeight, () => tone);
  }

  function curvedLimbPatch(
    name,
    frameFn,
    [t0, t1],
    [a0, a1],
    mat,
    offsetM = 0.003,
    square = 0.88,
    cornerRound = 0,
    tone = 1,
  ) {
    const nt = 14;
    const na = 14;
    const vertices = [];
    const uvs = [];
    const triangles = [];
    const rows = [];
    const round = (val) => Math.sign(val) * Math.abs(val) ** square;

    for (let r = 0; r <= nt; r++) {
      const uFrac = r / nt;
      const f = frameFn(t0 + (t1 - t0) * uFrac);
      rows.push(f);
      for (let c = 0; c <= na; c++) {
        const vFrac = c / na;
        let a = a0 + (a1 - a0) * vFrac;
        let radialOffset = offsetM;
        if (cornerRound > 0) {
          const dx = Math.max(0, Math.abs(vFrac * 2 - 1) - (1 - cornerRound));
          const dy = Math.max(0, Math.abs(uFrac * 2 - 1) - (1 - cornerRound));
          const cornerDist = Math.hypot(dx, dy) / Math.max(1e-4, cornerRound);
          if (cornerDist > 0.85) {
            radialOffset *= Math.max(0.25, 1 - (cornerDist - 0.85) * 1.4);
          }
          a = THREE.MathUtils.lerp(a, 0.5 * (a0 + a1), Math.max(0, cornerDist - 0.9) * 0.14);
        }
        const dir = f.u
          .clone()
          .multiplyScalar(round(Math.cos(a)))
          .addScaledVector(f.v, round(Math.sin(a)));
        const surface = f.c
          .clone()
          .addScaledVector(f.u, round(Math.cos(a)) * f.w)
          .addScaledVector(f.v, round(Math.sin(a)) * f.d)
          .addScaledVector(dir.normalize(), radialOffset);
        vertices.push(...surface.toArray());
        uvs.push(vFrac, uFrac);
      }
    }
    for (let r = 0; r < nt; r++) {
      for (let c = 0; c < na; c++) {
        const k = r * (na + 1) + c;
        triangles.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(triangles);
    g.computeVertexNormals();
    add(
      g,
      mat,
      name,
      (p, i) => rows[Math.floor(i / (na + 1))].weight(p),
      () => tone,
    );
  }

  // =========================================================================
  // 4A. V6 JACKET SHELL, YOKE, FLANKS, WAISTBAND & HIGH-RISE PELVIS/BIB SEAL
  // =========================================================================
  profile('v6 technical shell jacket', 'Chest', jacketRows, mats.shell, torsoWeight, {
    square: 0.9,
    fold: (along, a) => {
      const waistBias = Math.exp(-(((along - 0.22) / 0.18) ** 2));
      return 0.004 * waistBias * (0.5 + 0.5 * Math.sin(a));
    },
    hemDrop: (a) => 0.018 * THREE.MathUtils.smoothstep(Math.sin(a), -0.2, 1),
    uvScale: 1.4,
    noCaps: false,
  });

  const hemY = jacketRows[0][0];
  const bandTopY = hemY + 0.036;
  const hemSize = jacketAt(hemY);
  const bandSize = jacketAt(bandTopY);
  profile(
    'v6 contrast waist hem band',
    'Chest',
    [
      [hemY - 0.003, hemSize.w + 0.0035, hemSize.d + 0.0035],
      [bandTopY, bandSize.w + 0.0035, bandSize.d + 0.0035],
    ],
    mats.waistband,
    torsoWeight,
    {
      square: 0.9,
      subdivide: 2,
      noCaps: true,
      hemDrop: (a) => 0.018 * THREE.MathUtils.smoothstep(Math.sin(a), -0.2, 1),
    },
  );

  const yokeRows = jacketRows
    .filter(([y]) => y >= 0.14)
    .map(([y, w, d]) => [y, w + 0.0045, d + 0.0045]);
  profile('v6 contrast shoulder yoke', 'Chest', yokeRows, mats.yoke, torsoWeight, {
    square: 0.9,
    subdivide: 2,
    noCaps: true,
  });

  const torsoFrame = (t) => {
    const y = THREE.MathUtils.lerp(hemY + 0.038, 0.17, t);
    const sz = jacketAt(y);
    const frame = bones.Chest.matrixWorld;
    return {
      c: world('Chest', [0, y, 0]),
      u: new THREE.Vector3(1, 0, 0).transformDirection(frame),
      v: new THREE.Vector3(0, 0, -1).transformDirection(frame),
      w: sz.w,
      d: sz.d,
      weight: (p) => torsoWeight(p),
    };
  };
  curvedLimbPatch(
    'v6 left flank panel',
    torsoFrame,
    [0, 1],
    [-0.52, 0.52],
    mats.flank,
    0.0032,
    0.9,
    0.25,
  );
  curvedLimbPatch(
    'v6 right flank panel',
    torsoFrame,
    [0, 1],
    [Math.PI - 0.52, Math.PI + 0.52],
    mats.flank,
    0.0032,
    0.9,
    0.25,
  );

  const zipPts = [];
  for (let k = 0; k <= 8; k++) {
    const y = THREE.MathUtils.lerp(hemY, 0.36, k / 8);
    zipPts.push([0, y, y <= 0.3 ? jacketFront(y, 0, 0.0045) : 0.095]);
  }
  seam('v6 aquaguard center zip', 'Chest', zipPts, 0.0045, mats.zipper, torsoWeight);

  // Bonded AquaGuard chest pocket + raglan yoke seam piping
  const pocketZipPts = [
    [0.074, 0.025, jacketFront(0.025, 0.074, 0.0045)],
    [0.082, 0.08, jacketFront(0.08, 0.082, 0.0045)],
    [0.092, 0.132, jacketFront(0.132, 0.092, 0.0045)],
  ];
  seam('v6 chest pocket aquaguard zip', 'Chest', pocketZipPts, 0.0032, mats.zipper, torsoWeight);
  frontPatch('v6 chest pocket welt', [0.096, 0.078], [0.006, 0.056], mats.flank, 0.0032);
  frontPatch('v6 chest pocket pull tab', [0.092, 0.132], [0.006, 0.006], mats.brand, 0.0065);
  frontPatch('v6 waist vernier alignment tab', [0, hemY + 0.018], [0.01, 0.018], mats.brand, 0.006);
  frontPatch('v6 trackk chest emblem', [-0.084, 0.118], [0.024, 0.01], mats.brand, 0.007);

  const yokeSize = jacketAt(0.151);
  const yokeSeamPts = [];
  for (let k = 0; k <= 12; k++) {
    const th = (k / 12) * Math.PI * 2;
    yokeSeamPts.push([
      Math.sin(th) * (yokeSize.w + 0.004),
      0.151 + 0.006 * Math.cos(th),
      Math.cos(th) * (yokeSize.d + 0.004),
    ]);
  }
  seam('v6 yoke seam piping', 'Chest', yokeSeamPts, 0.0024, mats.zipper, torsoWeight);

  // Airtight high-rise pelvis / bib bridge
  const pelvisWeight = (p) => {
    const lp = bones.Hips.worldToLocal(p.clone());
    if (lp.y < -0.05) {
      const hipSide = lp.x >= 0 ? 'LeftHip' : 'RightHip';
      return weightsBetween('Hips', hipSide, THREE.MathUtils.smoothstep(-lp.y, 0.05, 0.14) * 0.48);
    }
    if (lp.y > 0.04) {
      const amt = THREE.MathUtils.smoothstep(lp.y, 0.04, 0.165);
      return weightsBetween('Hips', 'Spine', amt * 0.85);
    }
    return fixed('Hips')();
  };
  profile(
    'v6 airtight high-rise pant waist & pelvis',
    'Hips',
    [
      [-0.14, legProfile[0] * 1.15, legProfile[0] * 0.86, 0.002],
      [-0.085, legProfile[0] * 1.54, legProfile[0] * 1.05, 0.004],
      [-0.015, legProfile[0] * 1.66, legProfile[0] * 1.13, 0.004],
      [0.055, legProfile[0] * 1.67, legProfile[0] * 1.14, 0.004],
      [0.115, legProfile[0] * 1.62, legProfile[0] * 1.11, 0.004],
      [0.165, legProfile[0] * 1.54, legProfile[0] * 1.06, 0.004],
    ],
    mats.pants,
    pelvisWeight,
    { square: 0.88, subdivide: 3, noCaps: false },
  );
  seam(
    'v6 pant fly vernier alignment seam',
    'Hips',
    [
      [0, -0.08, legProfile[0] * 1.05 + 0.005],
      [0, 0.0, legProfile[0] * 1.13 + 0.006],
      [0, 0.075, legProfile[0] * 1.14 + 0.006],
    ],
    0.0042,
    mats.brand,
    fixed('Hips'),
  );

  // Raised jacket collar + stowed StormHood bolster
  profile(
    'raised jacket collar',
    'Chest',
    [
      [0.27, 0.122, 0.102],
      [0.31, 0.109, 0.094],
      [0.345, 0.098, 0.088],
      [0.374, 0.096, 0.087],
      [0.384, 0.091, 0.081],
    ],
    mats.yoke,
    torsoWeight,
    { fold: 0.003 },
  );
  const upChest = new THREE.Vector3(0, 1, 0).transformDirection(bones.Chest.matrixWorld);
  const hoodCount = 24;
  const hoodRings = Array.from({ length: hoodCount }, (_, i) => {
    const a = 0.58 + ((Math.PI * 2 - 1.16) * i) / (hoodCount - 1);
    const rearWeight = Math.max(0, -Math.cos(a));
    return {
      c: world('Chest', [
        0.116 * Math.sin(a),
        0.318 - 0.008 * rearWeight,
        -0.012 + 0.104 * Math.cos(a),
      ]),
      w: 0.021 + 0.008 * rearWeight,
      d: 0.017 + 0.006 * rearWeight,
      across: upChest,
    };
  });
  loft('v6 stowed stormhood collar', hoodRings, mats.yoke, torsoWeight, { sides: 16, square: 0.7 });

  // =========================================================================
  // 4B. FACE, MFI STORM BALACLAVA, 2027 FREERIDE HELMET & FRAMELESS GOGGLES
  // =========================================================================
  profile(
    'face',
    'Head',
    [
      [-0.054, 0.034, 0.038, 0.036],
      [-0.036, 0.054, 0.06, 0.025],
      [-0.006, 0.068, 0.075, 0.015],
      [0.03, 0.078, 0.083, 0.008],
      [0.07, 0.088, 0.088, 0.003],
      [0.13, 0.086, 0.084],
      [0.165, 0.061, 0.067],
    ],
    mats.skin,
    fixed('Head'),
    { square: 1 },
  );
  profile(
    'neck gaiter',
    'Neck',
    [
      [-0.095, 0.09, 0.084],
      [-0.045, 0.084, 0.078],
      [0.0, 0.079, 0.075],
      [0.04, 0.076, 0.074],
      [0.075, 0.073, 0.07],
    ],
    mats.mask,
    (p) => {
      const y = bones.Neck.worldToLocal(p.clone()).y;
      return weightsBetween('Chest', 'Neck', THREE.MathUtils.smoothstep(y, -0.095, 0.02));
    },
    { fold: 0.003 },
  );
  profile(
    'v6 mfi storm balaclava',
    'Head',
    [
      [-0.112, 0.066, 0.064, 0],
      [-0.085, 0.064, 0.065, 0.004],
      [-0.052, 0.062, 0.064, 0.02],
      [-0.022, 0.067, 0.072, 0.021],
      [0.004, 0.074, 0.082, 0.015],
      [0.024, 0.076, 0.085, 0.012],
      [0.036, 0.072, 0.082, 0.01],
    ],
    mats.mask,
    fixed('Head'),
    { square: 0.9, fold: 0.002 },
  );
  detail(
    'v6 mfi nose vent patch',
    'Head',
    [0, 0.032, 0.094],
    [0.015, 0.011, 0.006],
    mats.zipper,
    [-0.15, 0, 0],
  );

  // Low-profile 2027 freeride helmet + visor micro-brim + AirEvac brow vents + 3D matte ear pads
  profile(
    'v6 2027 freeride helmet shell',
    'Head',
    [
      [0.095, 0.096, 0.109, -0.012],
      ...[0, 20, 38, 54, 68, 80, 88].map((deg) => {
        const phi = (deg * Math.PI) / 180;
        return [
          0.1 + 0.091 * Math.sin(phi),
          0.0985 * Math.cos(phi) + 0.001,
          0.111 * Math.cos(phi) + 0.001,
          -0.012 - 0.006 * Math.sin(phi),
        ];
      }),
    ],
    mats.helmet,
    fixed('Head'),
    {
      square: 0.95,
      hemDrop: (a) => 0.044 * THREE.MathUtils.smoothstep(Math.sin(a), -0.94, -0.45),
    },
  );
  band(
    'v6 helmet micro brim',
    'Head',
    { y: 0.099, z: -0.01, ax: 0.099, az: 0.121, from: -0.98, to: 0.98, taper: 0.45, droop: 0.003 },
    0.009,
    0.0065,
    mats.helmet,
    0.55,
  );
  band(
    'v6 helmet airevac brow vents',
    'Head',
    { y: 0.093, z: -0.01, ax: 0.097, az: 0.116, from: -0.92, to: 0.92, taper: 0.25, droop: 0.003 },
    0.0045,
    0.005,
    mats.zipper,
    0.45,
  );
  for (const sx of [-1, 1]) {
    detail(
      sx > 0 ? 'v6 left helmet ear pad' : 'v6 right helmet ear pad',
      'Head',
      [sx * 0.086, 0.068, -0.016],
      [0.017, 0.033, 0.031],
      mats.earPad,
      [0, 0, sx * 0.08],
    );
    detail(
      sx > 0 ? 'v6 left goggle outrigger clip' : 'v6 right goggle outrigger clip',
      'Head',
      [sx * 0.091, 0.066, 0.038],
      [0.007, 0.019, 0.015],
      mats.zipper,
      [0, sx * 0.42, 0],
    );
  }

  // Frameless flat-toric goggles + face gasket + wide strap + pinstripe + rear clip
  band(
    'v6 goggle face gasket',
    'Head',
    {
      y: 0.066,
      z: -0.011,
      ax: 0.095,
      az: 0.107,
      from: -1.1,
      to: 1.1,
      taper: 0.2,
      droop: 0.003,
      noseNotch: 0.019,
    },
    0.031,
    0.008,
    mats.rubber,
    0.55,
  );
  band(
    'v6 frameless flat-toric lens',
    'Head',
    {
      y: 0.066,
      z: -0.011,
      ax: 0.0995,
      az: 0.1155,
      from: -1.12,
      to: 1.12,
      taper: 0.18,
      droop: 0.003,
      noseNotch: 0.018,
    },
    0.0335,
    0.0042,
    mats.lens,
    0.62,
    (_along, a) => 1.0 + 0.12 * Math.sin(a) * 0.5,
  );
  band(
    'v6 wide goggle strap',
    'Head',
    { y: 0.066, z: -0.012, ax: 0.1045, az: 0.121, from: 1.12, to: Math.PI * 2 - 1.12 },
    0.018,
    0.0038,
    mats.rubber,
    0.6,
  );
  band(
    'v6 goggle strap pinstripe',
    'Head',
    { y: 0.066, z: -0.012, ax: 0.1055, az: 0.1225, from: 1.14, to: Math.PI * 2 - 1.14 },
    0.004,
    0.0022,
    mats.brand,
    0.6,
  );
  detail(
    'v6 rear goggle strap clip',
    'Head',
    [0, 0.066, -0.132],
    [0.012, 0.022, 0.007],
    mats.zipper,
  );

  // =========================================================================
  // 4C. LIMBS: PANT LEGS, LOWERED MOGUL KNEE BLOCKS, SLEEVES, ARM STRIPES & GLOVES
  // =========================================================================
  function limb(
    name,
    startBone,
    midBone,
    endBone,
    widths,
    mat,
    isLeg,
    { end = 1, fold = 0, phase } = {},
  ) {
    const a = world(startBone);
    const b = world(midBone);
    const c = world(endBone);
    const curve = new THREE.CatmullRomCurve3([a, b, c], false, 'catmullrom', 0.3);
    const rows = 64;
    const rings = Array.from({ length: rows }, (_, i) => {
      const t = i / (rows - 1);
      const section = t * (widths.length - 1);
      const width = smoothSample(widths, section);
      const gaiterEase = isLeg ? 1 + 0.045 * THREE.MathUtils.smoothstep(t, 0.84, 1) : 1;
      return {
        c: curve.getPoint(t * end),
        w: width * gaiterEase,
        d: width * gaiterEase * (isLeg ? 0.94 : 0.9),
      };
    });

    const sign = bones[startBone].position.x < 0 ? -1 : 1;
    const attachmentRows = 2;
    if (isLeg) {
      rings.unshift(
        { c: world('Hips', [sign * 0.055, 0.01, 0]), w: widths[0] * 0.88, d: widths[0] * 0.84 },
        { c: world('Hips', [sign * 0.1, -0.025, 0]), w: widths[0] * 0.98, d: widths[0] * 0.93 },
      );
      for (const ring of rings) ring.across = new THREE.Vector3(1, 0, 0);
    } else {
      rings.unshift(
        { c: world('Chest', [sign * 0.12, 0.2, 0]), w: 0.052, d: 0.052 },
        { c: world('Chest', [sign * 0.165, 0.23, 0]), w: widths[0] * 1.06, d: widths[0] * 1.02 },
      );
      for (const ring of rings) ring.across = new THREE.Vector3(0, 0, 1);
    }

    const weight = (p, index) => {
      const row = Math.floor(index / loftSides) - attachmentRows;
      const t = Math.min(rows - 1, Math.max(0, row)) / (rows - 1);
      if (row < 0) {
        if (isLeg) {
          const frac = (row + attachmentRows) / attachmentRows;
          return weightsBetween('Hips', startBone, frac * 0.45);
        }
        const amount = THREE.MathUtils.smoothstep(row, -attachmentRows, 0.15 * (rows - 1));
        return [
          ...torsoWeight(p).map(([bone, value]) => [bone, value * (1 - amount)]),
          [boneList.indexOf(bones[startBone]), amount],
        ];
      }
      if (t < 0.15) {
        if (isLeg)
          return weightsBetween(
            'Hips',
            startBone,
            0.45 + 0.55 * THREE.MathUtils.smoothstep(t, 0, 0.15),
          );
        const amount = THREE.MathUtils.smoothstep(row, -attachmentRows, 0.15 * (rows - 1));
        return [
          ...torsoWeight(p).map(([bone, value]) => [bone, value * (1 - amount)]),
          [boneList.indexOf(bones[startBone]), amount],
        ];
      }
      if (t > 0.88)
        return weightsBetween(midBone, endBone, THREE.MathUtils.smoothstep(t, 0.88, 1) * 0.65);
      return weightsBetween(startBone, midBone, THREE.MathUtils.smoothstep(t, 0.37, 0.63));
    };

    loft(name, rings, mat, weight, {
      square: 0.93,
      fold,
      ...(phase ? { phase } : {}),
      uvScale: isLeg ? 1.5 : 1.2,
    });

    return (t) => {
      const i = Math.min(rings.length - 1, Math.round(t * (rows - 1)) + attachmentRows);
      const ring = rings[i];
      const tangent = rings[Math.min(i + 1, rings.length - 1)].c
        .clone()
        .sub(rings[Math.max(0, i - 1)].c)
        .normalize();
      const across = ring.across || new THREE.Vector3(1, 0, 0);
      const u = across.clone().addScaledVector(tangent, -tangent.dot(across)).normalize();
      return {
        c: ring.c.clone(),
        u,
        v: tangent.clone().cross(u).normalize(),
        w: ring.w,
        d: ring.d,
        weight: (p) => weight(p, i * loftSides),
      };
    };
  }

  for (const [side, sign] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    const hip = `${side}Hip`;
    const knee = `${side}Knee`;
    const ankle = `${side}Ankle`;
    const arm = `${side}Shoulder`;
    const elbow = `${side}Elbow`;
    const wrist = `${side}Wrist`;

    const shin = world(knee).distanceTo(world(ankle));
    const legEnd = 1 - (0.54 * 0.095) / shin;

    const leg = limb(
      `${side} continuous snow pant leg`,
      hip,
      knee,
      ankle,
      legProfile,
      mats.pants,
      true,
      {
        end: legEnd,
        fold: (along, a) => {
          const backOfKnee = Math.max(0, -Math.sin(a)) * Math.exp(-(((along - 0.56) / 0.07) ** 2));
          const ankleBreak = THREE.MathUtils.smoothstep(along, 0.84, 1);
          return 0.008 * backOfKnee + 0.011 * ankleBreak;
        },
        phase: (along) => along * 24 + along ** 4 * 34,
      },
    );

    if (showMogulBlocks) {
      const tKnee = 0.5 / legEnd;
      const mogulMat = side === 'Left' ? mats.mogulLeft : mats.mogulRight;
      curvedLimbPatch(
        `${side} mogul knee border`,
        leg,
        [tKnee - 0.13, tKnee + 0.16],
        [Math.PI / 2 - 1.06, Math.PI / 2 + 1.06],
        mats.mogulBorder,
        0.0026,
        0.88,
        0.18,
      );
      curvedLimbPatch(
        `${side} mogul knee block`,
        leg,
        [tKnee - 0.115, tKnee + 0.145],
        [Math.PI / 2 - 0.94, Math.PI / 2 + 0.94],
        mogulMat,
        0.0046,
        0.88,
        0.18,
      );
    }

    if (showLateralStripes) {
      const outAngle = sign > 0 ? 0.05 : Math.PI - 0.05;
      const stripeMat = side === 'Left' ? mats.stripeLeft : mats.stripeRight;
      curvedLimbPatch(
        `${side} lateral seam stripe`,
        leg,
        [0.05, 0.96],
        [outAngle - 0.095, outAngle + 0.095],
        stripeMat,
        0.0022,
        0.88,
        0,
      );
    }

    const inAngle = sign > 0 ? Math.PI : 0;
    curvedLimbPatch(
      `${side} medial cuff scuff guard`,
      leg,
      [0.76, 0.99],
      [inAngle - 0.65, inAngle + 0.65],
      mats.reinforcement,
      0.0026,
      0.88,
      0.15,
    );

    // Raglan Sleeves + Outer-Arm Biomech Stripes
    const sleeveMat = side === 'Left' ? mats.sleeveLeft : mats.sleeveRight;
    const armFrame = limb(
      `${side} continuous raglan sleeve`,
      arm,
      elbow,
      wrist,
      sleeveProfile,
      sleeveMat,
      false,
      {
        fold: 0.005,
        phase: (along) => along * 26,
      },
    );
    if (showArmStripes) {
      const outerArmAngle = sign > 0 ? -Math.PI / 2 : Math.PI / 2;
      const armStripeMat = side === 'Left' ? mats.armStripeLeft : mats.armStripeRight;
      curvedLimbPatch(
        `${side} arm lateral stripe`,
        armFrame,
        [0.1, 0.93],
        [outerArmAngle - 0.145, outerArmAngle + 0.145],
        armStripeMat,
        0.0024,
        0.88,
        0,
      );
    }

    const cuff = sleeveProfile.at(-1);
    const wristAt = world(wrist);
    const elbowAt = world(elbow);
    const forearmDir = bones[wrist].worldToLocal(elbowAt.clone()).negate().normalize();
    const qForearm = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, -1, 0),
      forearmDir,
    );
    const qPronate = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      -sign * 0.42,
    );
    const handFrame = bones[wrist].matrixWorld
      .clone()
      .multiply(new THREE.Matrix4().makeRotationFromQuaternion(qForearm.multiply(qPronate)));

    // Coaxial tailored jacket cuff + under-cuff elliptical wrist gauntlet + palmarly curled fingers
    const sleeveAcross = new THREE.Vector3(0, 0, 1);
    const sleeveCuffTs = [-0.026, 0.006, 0.042, 0.09];
    loft(
      `${side} v6 tailored jacket cuff`,
      sleeveCuffTs.map((t) => ({
        c: wristAt.clone().lerp(elbowAt, t),
        w: cuff + 0.0035,
        d: (cuff + 0.003) * 0.88,
        across: sleeveAcross,
      })),
      mats.shell,
      (_p, i) => {
        const row = Math.min(3, Math.floor(i / loftSides));
        return weightsBetween(wrist, elbow, THREE.MathUtils.smoothstep(row, 0, 3) * 0.45);
      },
      { square: 0.92 },
    );
    loft(
      `${side} reflective sleeve band`,
      [0.19, 0.215].map((t) => ({
        c: wristAt.clone().lerp(elbowAt, t),
        w: sleeveProfile.at(-2) + 0.002,
        d: (sleeveProfile.at(-2) + 0.002) * 0.9,
        across: sleeveAcross,
      })),
      mats.reflective,
      fixed(elbow),
    );
    detail(
      `${side} velcro cuff tab`,
      elbow,
      [sign * (cuff + 0.004), -0.195, 0.068],
      [0.005, 0.014, 0.022],
      mats.zipper,
      [0.2, 0, 0],
    );
    profile(
      `${side} v6 glove wrist gauntlet`,
      wrist,
      [
        [-0.032, 0.041, 0.025, 0.004],
        [-0.004, 0.039, 0.028, 0.002],
        [0.02, 0.038, 0.028, 0.001],
        [0.048, 0.035, 0.027, 0.0],
      ],
      mats.gloves,
      (p) => {
        const hp = p.clone().applyMatrix4(handFrame.clone().invert());
        const blend = THREE.MathUtils.smoothstep(hp.y, 0.0, 0.048) * 0.45;
        return weightsBetween(wrist, elbow, blend);
      },
      { square: 0.92, subdivide: 2, tone: () => 0.9, frame: handFrame },
    );
    detail(
      `${side} glove palm`,
      wrist,
      [0, -0.046, 0.005],
      [0.043, 0.045, 0.023],
      mats.gloves,
      [0, 0, 0],
      1,
      handFrame,
    );
    for (const [n, x] of [
      [1, -0.025],
      [2, -0.0085],
      [3, 0.0085],
      [4, 0.025],
    ]) {
      capsule(
        `${side} glove finger ${n}`,
        wrist,
        [x, -0.095 + Math.abs(x) * 0.2, 0.019],
        0.011,
        n === 4 || n === 1 ? 0.032 : 0.04,
        mats.gloves,
        [-0.45, 0, 0],
        handFrame,
      );
    }
    capsule(
      `${side} glove thumb`,
      wrist,
      [sign * 0.032, -0.062, 0.021],
      0.0108,
      0.026,
      mats.gloves,
      [-0.45, 0, -sign * 0.22],
      handFrame,
    );
  }

  const geometry = mergeGeometries(
    parts.map((p) => p.geometry),
    true,
  );
  for (const p of parts) p.geometry.dispose();

  const materials = [...new Set(parts.map((p) => p.mat))];
  const originalGroups = geometry.groups.map((group, i) => ({
    ...group,
    materialIndex: materials.indexOf(parts[i].mat),
  }));
  const originalIndex = geometry.index.array;
  const batchedIndex = new originalIndex.constructor(originalIndex.length);
  const batchedGroups = [];
  let offset = 0;
  for (let materialIndex = 0; materialIndex < materials.length; materialIndex++) {
    const start = offset;
    for (const group of originalGroups) {
      if (group.materialIndex !== materialIndex) continue;
      batchedIndex.set(originalIndex.subarray(group.start, group.start + group.count), offset);
      offset += group.count;
    }
    batchedGroups.push({ start, count: offset - start, materialIndex });
  }

  let transparent = null;
  let drawGroups = originalGroups;
  Object.defineProperty(geometry, 'groups', {
    configurable: true,
    enumerable: true,
    get() {
      const next = materials.some((mat) => mat.transparent);
      if (next !== transparent) {
        transparent = next;
        geometry.index.array = transparent ? originalIndex : batchedIndex;
        geometry.index.needsUpdate = true;
        drawGroups = transparent ? originalGroups : batchedGroups;
      }
      return drawGroups;
    },
    set(groups) {
      drawGroups = groups;
    },
  });

  const mesh = new THREE.SkinnedMesh(geometry, materials);
  mesh.name = 'TrackkRiderSkin_v6';
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  mesh.userData = {
    garmentVersion: 6,
    colorway: cw.id,
    parts: labels,
    partGeometry: (i) => ({ range: originalGroups[i], index: originalIndex }),
  };
  root.add(mesh);
  mesh.bind(new THREE.Skeleton(boneList));

  let currentColorwayId = cw.id;
  const whiteTint = new THREE.Color(0xffffff);
  const colorwayMaterialMap = [
    ['shell', 'shell'],
    ['yoke', 'yoke'],
    ['flank', 'flank'],
    ['waistband', 'waistband'],
    ['sleeveLeft', 'sleeveLeft'],
    ['sleeveRight', 'sleeveRight'],
    ['pants', 'pants'],
    ['reinforcement', 'scuffGuard'],
    ['mogulLeft', 'mogulBlockLeft'],
    ['mogulRight', 'mogulBlockRight'],
    ['mogulBorder', 'mogulBorder'],
    ['stripeLeft', 'lateralStripeLeft'],
    ['stripeRight', 'lateralStripeRight'],
    ['armStripeLeft', 'armStripeLeft'],
    ['armStripeRight', 'armStripeRight'],
    ['gloves', 'gloves'],
    ['helmet', 'helmet'],
    ['lens', 'goggleLens'],
    ['brand', 'brand'],
    ['zipper', 'zipper'],
    ['mask', 'mask'],
  ];

  function setColorway(nextColorway) {
    const nextCw =
      typeof nextColorway === 'string'
        ? (POCKET_COLORWAYS[nextColorway] ?? POCKET_COLORWAYS['trackk-alpine'])
        : (nextColorway ?? POCKET_COLORWAYS['trackk-alpine']);
    if (!nextCw || nextCw.id === currentColorwayId) return currentColorwayId;
    currentColorwayId = nextCw.id;
    for (const [matKey, cwField] of colorwayMaterialMap) {
      const m = mats[matKey];
      const hex = nextCw[cwField];
      if (!m || !Number.isFinite(hex)) continue;
      m.color.setHex(hex);
      if (matKey === 'lens' && m.emissive) {
        m.emissive.setHex(hex);
      }
      if (m.sheen > 0 && m.sheenColor) {
        m.sheenColor.setHex(hex).lerp(whiteTint, 0.3);
      }
    }
    mesh.userData.colorway = currentColorwayId;
    return currentColorwayId;
  }

  return {
    mesh,
    materials,
    pbrMaps: pbr,
    get colorway() {
      return currentColorwayId;
    },
    setColorway,
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      for (const m of materials) m.dispose();
      disposeWardrobePbrMaps(pbr);
    },
  };
}

// ============================================================================
// 5. UNIFIED MOUNT ENTRYPOINT FOR TRACKK POCKET KNIFE
// ============================================================================

function restoreRiderBindPose(rider) {
  const skeleton = rider.bodyMesh?.skeleton;
  if (skeleton?.bones?.length && skeleton.boneInverses?.length === skeleton.bones.length) {
    const worldByBone = new Map();
    for (let i = 0; i < skeleton.bones.length; i++) {
      worldByBone.set(skeleton.bones[i], skeleton.boneInverses[i].clone().invert());
    }
    const localMat = new THREE.Matrix4();
    const invParent = new THREE.Matrix4();
    for (const bone of skeleton.bones) {
      const worldMat = worldByBone.get(bone);
      if (!worldMat) continue;
      const parentWorld = worldByBone.get(bone.parent);
      if (parentWorld) {
        invParent.copy(parentWorld).invert();
        localMat.multiplyMatrices(invParent, worldMat);
      } else {
        localMat.copy(worldMat);
      }
      localMat.decompose(bone.position, bone.quaternion, bone.scale);
    }
    return;
  }
  rider.setRelative?.(null, { modeledRest: false });
}

function captureBoneTransforms(bones) {
  return Object.fromEntries(
    Object.entries(bones).map(([name, bone]) => [
      name,
      {
        position: bone.position.clone(),
        quaternion: bone.quaternion.clone(),
        scale: bone.scale.clone(),
      },
    ]),
  );
}

function applyBoneTransforms(bones, snapshot) {
  for (const [name, saved] of Object.entries(snapshot)) {
    const bone = bones[name];
    if (!bone) continue;
    bone.position.copy(saved.position);
    bone.quaternion.copy(saved.quaternion);
    bone.scale.copy(saved.scale);
  }
}

function resolveFreeSide(oneFootRear, stance) {
  if (!oneFootRear) return null;
  if (oneFootRear === true) return stance === 'goofy' ? 'Left' : 'Right';
  if (typeof oneFootRear === 'object') {
    if (oneFootRear.freeSide === 'Left' || oneFootRear.freeSide === 'Right') {
      return oneFootRear.freeSide;
    }
    if (oneFootRear.strappedSide === 'Left') return 'Right';
    if (oneFootRear.strappedSide === 'Right') return 'Left';
  }
  return null;
}

/**
 * Mount Emperor's New Clothes (Monty V6 Trackk Alpine garments), the new 158 cm #9BCC15
 * Trackk All-Mountain Snowboard (+ matte-black P-Tex giant TRACKK base + dual WIT pods),
 * and compacted watertight Nidecker Hadron / Kita Dual-BOA bindings onto a setupRider + assembly.
 */
export function mountPocketEmperorsRig(
  rider,
  assembly,
  {
    stance = 'regular',
    boardLengthCm = 155,
    pbrSize = 256,
    colorway = 'trackk-alpine',
    snugness = 1.0,
    showMogulBlocks = true,
    showLateralStripes = true,
    showArmStripes = true,
  } = {},
) {
  if (!rider?.root || !rider?.bones) {
    throw new Error('mountPocketEmperorsRig requires a valid setupRider instance');
  }
  if (!assembly) {
    throw new Error('mountPocketEmperorsRig requires a target assembly Object3D');
  }

  // 1. Hide legacy TrackkRiderSkin* meshes while leaving rider.bodyMesh untouched for legacy callers
  const hiddenLegacySkins = [];
  rider.root.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.name.startsWith('TrackkRiderSkin')) {
      hiddenLegacySkins.push({ mesh: obj, prevVisible: obj.visible });
      obj.visible = false;
    }
  });

  // 2. Mount the new 158 cm #9BCC15 Trackk All-Mountain Snowboard onto assembly
  const board = createTrackkAllMountainBoard();
  assembly.add(board.root);

  // 3. Snapshot caller transforms & build Monty V6 garments + bindings in exact bind pose
  const savedParent = rider.root.parent;
  const savedRootPos = rider.root.position.clone();
  const savedRootQuat = rider.root.quaternion.clone();
  const savedRootScale = rider.root.scale.clone();
  const savedBones = captureBoneTransforms(rider.bones);

  if (savedParent) savedParent.remove(rider.root);
  rider.root.position.set(0, 0, 0);
  rider.root.quaternion.identity();
  rider.root.scale.set(1, 1, 1);
  restoreRiderBindPose(rider);
  rider.root.updateWorldMatrix(true, true);

  const garments = buildMontyV6Garments(rider.root, rider.bones, {
    colorway,
    snugness,
    showMogulBlocks,
    showLateralStripes,
    showArmStripes,
    usePbrMaps: true,
    pbrSize,
  });
  const bindings = mountCompactProSnowboardBindings(rider, assembly);

  // 4. Attach rider to assembly & capture rest ankle matrices for both stances (for oneFootRear)
  const targetParent = savedParent && savedParent !== assembly ? savedParent : assembly;
  targetParent.add(rider.root);
  rider.root.scale.copy(savedRootScale);

  const restAnklesByStance = { regular: {}, goofy: {} };
  const pivotXForStance = (s) => (s === 'goofy' ? -MONTY_PIVOT_FORWARD_X : MONTY_PIVOT_FORWARD_X);

  for (const s of ['regular', 'goofy']) {
    rider.setStance(s);
    rider.standOnDeck(board.deckTopY);
    rider.root.position.x = pivotXForStance(s);
    assembly.updateWorldMatrix(true, true);
    const invAsm = assembly.matrixWorld.clone().invert();
    for (const side of ['Left', 'Right']) {
      restAnklesByStance[s][side] = invAsm
        .clone()
        .multiply(rider.bones[`${side}Ankle`].matrixWorld);
    }
  }

  // Restore saved bone pose and apply requested initial stance & centering
  applyBoneTransforms(rider.bones, savedBones);
  let currentStance = stance === 'goofy' ? 'goofy' : 'regular';
  let currentLengthCm = THREE.MathUtils.clamp(
    Number.isFinite(boardLengthCm) ? boardLengthCm : 155,
    135,
    180,
  );
  rider.setStance(currentStance);
  rider.standOnDeck(board.deckTopY);
  rider.root.position.x = pivotXForStance(currentStance);
  assembly.updateWorldMatrix(true, true);
  bindings.updateSnowboardBootAndBinding(0, 0);

  let disposed = false;

  /**
   * Implements ExternalKitOpacity for wireframe/X-Ray overlays: updates external Kita boot &
   * Nidecker binding materials without clobbering `garments.materials` opacity set by `setMode`.
   */
  function setEvidenceOpacity(opacity = 1, solid = true) {
    if (disposed) return;
    bindings.setEvidenceOpacity(opacity, solid);
  }

  function setColorway(nextColorway) {
    if (disposed) return garments.colorway;
    return garments.setColorway(nextColorway);
  }

  function update({
    bendMm,
    bendDeg,
    twistDeg = 0,
    boardLengthCm: nextLengthCm,
    stance: nextStance,
    colorway: nextColorway,
    visible = true,
    oneFootRear = null,
  } = {}) {
    if (disposed) return;

    if (nextColorway) {
      garments.setColorway(nextColorway);
    }

    // Keep legacy skins hidden even if rider.setFigure was invoked externally
    for (const entry of hiddenLegacySkins) {
      if (entry.mesh.visible) entry.mesh.visible = false;
    }

    if (nextStance === 'regular' || nextStance === 'goofy') {
      if (nextStance !== currentStance) {
        currentStance = nextStance;
        rider.setStance(currentStance);
      }
    }
    rider.root.position.x = pivotXForStance(currentStance);

    if (Number.isFinite(nextLengthCm)) {
      currentLengthCm = THREE.MathUtils.clamp(nextLengthCm, 135, 180);
    }

    const resolvedBendDeg = Number.isFinite(bendMm)
      ? bendMmToBendDeg(bendMm)
      : Number.isFinite(bendDeg)
        ? bendDeg
        : 0;
    const resolvedTwistDeg = Number.isFinite(twistDeg) ? twistDeg : 0;

    board.root.visible = visible !== false;
    board.deform(resolvedBendDeg, resolvedTwistDeg, currentLengthCm);

    const freeSide = resolveFreeSide(oneFootRear, currentStance);
    bindings.setBindingVisibility(visible !== false);
    bindings.setDetachedFreeSide(
      freeSide,
      assembly,
      freeSide ? restAnklesByStance[currentStance][freeSide] : null,
    );
    bindings.updateSnowboardBootAndBinding(resolvedBendDeg, resolvedTwistDeg);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    bindings.dispose();
    garments.dispose();
    board.dispose();
    for (const entry of hiddenLegacySkins) {
      entry.mesh.visible = entry.prevVisible;
    }
    rider.root.position.x = savedRootPos.x;
    if (savedParent === null && rider.root.parent === assembly) {
      assembly.remove(rider.root);
      rider.root.quaternion.copy(savedRootQuat);
    }
  }

  return {
    board,
    garments,
    bindings,
    deckTopY: board.deckTopY,
    halfWidthM: board.halfWidthM,
    update,
    setColorway,
    setEvidenceOpacity,
    dispose,
  };
}
