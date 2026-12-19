// Local comparison bench. These are authored shape requests, not sensor readings.
export const BOARD_FLEX_COMPARISON_VERSION = 'board-flex-comparison-v2-base-camber';
export const BOARD_FLEX_VARIANTS = Object.freeze([
  {
    id: 'rigid',
    title: 'Rigid reference',
    detail: 'Original red Trackk board. Keeps its saved shape.',
    source: 'teachingBoardSource.js',
  },
  {
    id: 'replay',
    title: 'Current replay',
    detail:
      'Your Trackk geometry and replay twist; tuned running-base camber and restrained bend in millimetres.',
    source: 'boardFlexComparison.js; twist retained from app.js',
  },
  {
    id: 'five',
    title: '5-segment model',
    detail:
      'Existing procedural model; cosine pitch, opposite twist sign, built-in 2× twist / 3× bend.',
    source: 'boardSegments.js: updateSegmentedBoard',
  },
  {
    id: 'fifty',
    title: '50-segment model',
    detail:
      'Historical exaggerated reference: 45 mm camber, 5× bend / 3.5× twist. Not the proposed bend range.',
    source: 'boardSegments50.js: updateFlexibleBoard',
  },
  {
    id: 'candidate',
    title: 'Smooth Trackk candidate',
    detail:
      'Same base-camber correction as number 2, preserved tip curls, one endpoint twist difference.',
    source: 'boardFlexComparison.js: comparisonSection',
  },
]);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// Base samples come from below the unchanged GLB. Top-sheet thickness is not
// camber. A C1 interpolant keeps flattening smooth at sample boundaries.
export function createBaseProfile(samples, halfSpanM) {
  if (
    !Number.isFinite(halfSpanM) ||
    halfSpanM <= 0 ||
    samples.length < 3 ||
    samples.some((p, i) => ![p.z, p.y].every(Number.isFinite) || (i && p.z <= samples[i - 1].z)) ||
    samples[0].z > -halfSpanM ||
    samples.at(-1).z < halfSpanM
  )
    throw new Error('Invalid running-base profile');
  const points = samples.map((p) => ({ ...p }));
  const slopes = points.map((p, i) => {
    const a = points[Math.max(0, i - 1)],
      b = points[Math.min(points.length - 1, i + 1)];
    return (b.y - a.y) / (b.z - a.z);
  });
  const at = (z) => {
    if (!Number.isFinite(z)) throw new Error('Invalid base sample location');
    let i = 0;
    while (i < points.length - 2 && points[i + 1].z < z) i++;
    const a = points[i],
      b = points[i + 1],
      h = b.z - a.z,
      t = (z - a.z) / h;
    if (t < 0) return { height: a.y + slopes[i] * (z - a.z), slope: slopes[i] };
    if (t > 1) return { height: b.y + slopes[i + 1] * (z - b.z), slope: slopes[i + 1] };
    const ma = slopes[i],
      mb = slopes[i + 1];
    return {
      height:
        (2 * t ** 3 - 3 * t * t + 1) * a.y +
        (t ** 3 - 2 * t * t + t) * h * ma +
        (-2 * t ** 3 + 3 * t * t) * b.y +
        (t ** 3 - t * t) * h * mb,
      slope:
        ((6 * t * t - 6 * t) * a.y + (-6 * t * t + 6 * t) * b.y) / h +
        (3 * t * t - 4 * t + 1) * ma +
        (3 * t * t - 2 * t) * mb,
    };
  };
  return Object.freeze({ halfSpanM, at });
}
export function longitudinalOffset(
  z,
  { bend = 4, load = 100, camberMm = 6, baseProfile, bendLimitMm = 10 },
  lengthM = 1.55,
) {
  const span = baseProfile?.halfSpanM ?? lengthM * 0.35;
  const source = baseProfile?.at ?? (() => ({ height: 0, slope: 0 }));
  const left = source(-span),
    right = source(span),
    chordSlope = (right.height - left.height) / (2 * span);
  // The comparison bench retains its 10 mm range. Teaching lessons can opt
  // into a larger authored range; this is not a measured on-snow maximum.
  // Visual twist gain never amplifies longitudinal bend.
  const heightM =
    (clamp(camberMm, 0, 12) / 1000) * (1 - clamp(load, 0, 100) / 100) -
    clamp(bend, 0, clamp(bendLimitMm, 10, 60)) / 1000;
  const q = clamp(z / span, -1, 1),
    contact = q * span;
  const target = left.height + (contact + span) * chordSlope + heightM * (1 - q * q);
  const targetSlope = chordSlope - (2 * heightM * q) / span;
  // Outside the running span, carry the original nose/tail curl on the new
  // tangent. Do not apply a full-board flattening parabola to the tip shapes.
  const offsetM =
    Math.abs(z) <= span
      ? target - source(z).height
      : target - source(contact).height + (targetSlope - source(contact).slope) * (z - contact);
  return { offsetM, baseCentreHeightM: heightM, halfSpanM: span };
}
export function comparisonSection(
  kind,
  u,
  { twist = 6, bend = 4, gain = 1, load = 100, camberMm = 6, baseProfile, bendLimitMm = 10 } = {},
  lengthM = 1.55,
) {
  if (
    ![u, twist, bend, gain, load, camberMm, lengthM, bendLimitMm].every(Number.isFinite) ||
    lengthM <= 0
  )
    throw new Error('Invalid board comparison input');
  u = clamp(u, -1, 1);
  gain = clamp(gain, 0, 6);
  if (kind === 'rigid') return { twistDeg: 0, offsetM: 0, pitchDeg: 0 };
  if (kind === 'replay')
    return {
      twistDeg: -twist * u * gain,
      ...longitudinalOffset(
        (u * lengthM) / 2,
        { bend, load, camberMm, baseProfile, bendLimitMm },
        lengthM,
      ),
      pitchDeg: 0,
    };
  if (kind === 'five')
    return {
      twistDeg: twist * u * gain,
      pitchDeg: -bend * 3 * gain * Math.cos((u * Math.PI) / 2),
      offsetM: 0,
    };
  if (kind === 'fifty')
    return {
      twistDeg: twist * 1.75 * u * gain,
      offsetM: (0.045 - (5 * gain * Math.sin((bend * Math.PI) / 180) * lengthM) / 8) * (1 - u * u),
      pitchDeg: 0,
    };
  if (kind !== 'candidate') throw new Error('Unknown board shape variant');
  // Keep the user's accepted twist inputs and both comparison laws unchanged.
  return {
    twistDeg: -0.5 * twist * u * gain,
    ...longitudinalOffset(
      (u * lengthM) / 2,
      { bend, load, camberMm, baseProfile, bendLimitMm },
      lengthM,
    ),
    pitchDeg: 0,
  };
}
export function comparisonPoint(kind, point, input, lengthM = 1.55) {
  const u = point.z / (lengthM / 2),
    section = comparisonSection(kind, u, input, lengthM);
  const a = (section.twistDeg * Math.PI) / 180,
    co = Math.cos(a),
    si = Math.sin(a);
  return {
    x: point.x * co - point.y * si,
    y: point.x * si + point.y * co + section.offsetM,
    z: point.z,
  };
}
export function pinComparisonPoint(point, restAnchors, movedAnchors, referenceZ = point.z) {
  if (restAnchors.length !== movedAnchors.length || !restAnchors.length)
    throw new Error('Invalid comparison anchors');
  if (restAnchors.length === 1) {
    const a = restAnchors[0],
      b = movedAnchors[0];
    return { x: point.x + a.x - b.x, y: point.y + a.y - b.y, z: point.z + a.z - b.z };
  }
  const [a, b] = restAnchors,
    [ma, mb] = movedAnchors;
  const t = (referenceZ - a.z) / (b.z - a.z);
  return {
    x: point.x + (a.x - ma.x) * (1 - t) + (b.x - mb.x) * t,
    y: point.y + (a.y - ma.y) * (1 - t) + (b.y - mb.y) * t,
    z: point.z + (a.z - ma.z) * (1 - t) + (b.z - mb.z) * t,
  };
}
