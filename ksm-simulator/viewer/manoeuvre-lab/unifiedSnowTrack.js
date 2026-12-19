// Unified Trackk Snow-Track Standard (3D & 2D)
// Shared across Session Replay / Turn Analyzer, Manoeuvre Lab (CASI-25 / B01-B50),
// Feedback Animations, Live Website, and 3D Explainers.

export const DEFAULT_FLAT_BASE_DEG = 6.5;

export const UNIFIED_SNOW_TRACK_PALETTE = Object.freeze({
  // Studio / Dark-terrain luminous palette
  heelLightHex: 0x5ce1e6,
  heelDarkHex: 0x0284c7,
  toeLightHex: 0xff8a4c,
  toeDarkHex: 0xc2410c,
  neutralLightHex: 0x64748b,
  neutralDarkHex: 0x334155,
  flatBaseLightHex: 0x94a3b8,
  flatBaseDarkHex: 0x64748b,
  twistHex: 0xfbbf24,
  washoutHex: 0xff5c77,
  noseRailHex: 0x14b8a6,
  tailRailHex: 0xf59e0b,

  // Daylight / White-snow high-contrast outdoor palette
  daylight: Object.freeze({
    heelLightHex: 0x0ea5e9,
    heelDarkHex: 0x0369a1,
    toeLightHex: 0xf97316,
    toeDarkHex: 0xb91c1c,
    neutralLightHex: 0x475569,
    neutralDarkHex: 0x1e293b,
    flatBaseLightHex: 0x94a3b8,
    flatBaseDarkHex: 0x64748b,
    twistHex: 0xd97706,
    washoutHex: 0xe11d48,
    noseRailHex: 0x0d9488,
    tailRailHex: 0xd97706,
  }),

  // CSS string tokens for 2D Canvas / SVG maps
  css: Object.freeze({
    heelBed: 'rgba(56, 189, 248, 0.28)',
    heelRail: '#38bdf8',
    heelEdge: '#5ce1e6',
    heelDayBed: 'rgba(2, 132, 199, 0.30)',
    heelDayRail: '#0284c7',
    toeBed: 'rgba(255, 138, 76, 0.28)',
    toeRail: '#ff8a4c',
    toeEdge: '#fb923c',
    toeDayBed: 'rgba(234, 88, 12, 0.30)',
    toeDayRail: '#ea580c',
    neutralBed: 'rgba(100, 116, 139, 0.22)',
    neutralRail: 'rgba(148, 163, 184, 0.72)',
    flatBaseBed: 'rgba(148, 163, 184, 0.34)',
    flatBaseRail: '#64748b',
    noseRail: 'rgba(20, 184, 166, 0.88)',
    tailRail: 'rgba(245, 158, 11, 0.88)',
    twistAlert: '#fbbf24',
    washoutAlert: '#ff5c77',
    apexDot: 'rgba(253, 224, 71, 0.96)',
  }),
});

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
const smoothstep01 = (v) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const quintic01 = (v) => {
  const t = clamp01(v);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export function hexToRgb01(hex) {
  return [((hex >> 16) & 0xff) / 255, ((hex >> 8) & 0xff) / 255, (hex & 0xff) / 255];
}

export function lerpRgb01(a, b, t) {
  const u = clamp01(t);
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}

// Unified Physical + Croissant Width Law:
// - In a pure carve (slipDeg -> 0 / cutWeight -> 1), nose and tail share the same
//   2 cm (0.01m half-width) razor trench along the active working edge.
// - As slip angle / skidFactor increases, the swept footprint widens to the
//   physical 4-corner board projection, separating the Nose and Tail contact rails.
export function unifiedSnowTrackWidth({
  halfWidthM = 0.145,
  halfLengthM = 0.76,
  boardRollDeg = 0,
  slipYawDeg = 0,
  skidFactor = null,
  turnStyle = 'blend',
  envelope = 1,
} = {}) {
  const rollAbs = Math.abs(boardRollDeg || 0);
  const slipAbs =
    skidFactor != null && Number.isFinite(skidFactor)
      ? Math.max(Math.abs(slipYawDeg || 0), skidFactor * 18)
      : Math.abs(slipYawDeg || 0);
  const engagement = smoothstep01(rollAbs / 4);
  const alignment = 1 - quintic01(slipAbs / 4);
  const cutWeight = turnStyle === 'carve' ? 1 : turnStyle === 'sliding' ? 0 : alignment;

  const slipRad = (Math.min(85, slipAbs) * Math.PI) / 180;
  const physicalScrapeHalfM =
    Math.abs(halfWidthM * Math.cos(slipRad)) +
    Math.abs(halfLengthM * Math.sin(slipRad)) * Math.max(0.35, envelope);
  const razorHalfM = 0.01; // 2 cm total width when locked in a pure carve
  const effectiveHalfWidthM = razorHalfM + (physicalScrapeHalfM - razorHalfM) * (1 - cutWeight);

  return {
    halfWidthM: effectiveHalfWidthM,
    scrapeHalfM: physicalScrapeHalfM,
    razorHalfM,
    cutWeight,
    engagement,
    alignment,
  };
}

// Returns RGB [0..1] tuples for 3D BufferGeometry vertex colors on either
// bright daylight snow (Manoeuvre Lab / Feedback) or dark studio terrain.
// Includes the Squiggles V3 3-zone Silver-Gray flat-base transition within
// +/-flatBaseDeg (6.5 deg default), blending smoothly into Cyan Heelside or
// Orange Toeside outside the flat-base band.
export function unifiedSnowTrackVertexColors({
  edge = 'flat',
  boardRollDeg,
  cutWeight = 0,
  gForce = 1,
  twistDeg = 0,
  daylight = true,
  flatBaseDeg = DEFAULT_FLAT_BASE_DEG,
} = {}) {
  const pal = daylight ? UNIFIED_SNOW_TRACK_PALETTE.daylight : UNIFIED_SNOW_TRACK_PALETTE;
  const hasExplicitRoll = boardRollDeg !== undefined && Number.isFinite(boardRollDeg);
  const roll = hasExplicitRoll ? boardRollDeg : 0;
  const rollAbs = Math.abs(roll);
  const flatThreshold = Number.isFinite(flatBaseDeg)
    ? Math.max(0, flatBaseDeg)
    : DEFAULT_FLAT_BASE_DEG;
  const inFlatZone = hasExplicitRoll ? rollAbs <= flatThreshold : edge !== 'heel' && edge !== 'toe';

  let resolvedEdge;
  if (inFlatZone) {
    resolvedEdge = 'flat';
  } else if (edge === 'heel' || edge === 'toe') {
    resolvedEdge = edge;
  } else {
    resolvedEdge = roll < 0 ? 'heel' : roll > 0 ? 'toe' : 'flat';
  }

  const flatLight = hexToRgb01(pal.flatBaseLightHex ?? pal.neutralLightHex);
  const flatDark = hexToRgb01(pal.flatBaseDarkHex ?? pal.neutralDarkHex);
  const flatBedRgb = lerpRgb01(flatLight, flatDark, 0.22);
  const flatRailRgb = lerpRgb01(flatLight, flatDark, 0.72);

  const eng = clamp01((rollAbs - 2) / 28);
  const load = clamp01(((Number.isFinite(gForce) ? gForce : 1) - 1) / 1.4);
  const intensity = clamp01(0.28 + 0.72 * Math.max(eng, load, cutWeight * 0.85));
  const transitionFeatherDeg = 4.5;
  const edgeBlend = hasExplicitRoll
    ? smoothstep01((rollAbs - flatThreshold) / transitionFeatherDeg)
    : 1;

  let bedRgb;
  let railRgb;
  if (resolvedEdge === 'heel') {
    const light = hexToRgb01(pal.heelLightHex);
    const dark = hexToRgb01(pal.heelDarkHex);
    const edgeBed = lerpRgb01(light, dark, intensity * 0.75);
    const edgeRail = lerpRgb01(light, dark, Math.min(1, intensity + 0.25));
    bedRgb = lerpRgb01(flatBedRgb, edgeBed, edgeBlend);
    railRgb = lerpRgb01(flatRailRgb, edgeRail, edgeBlend);
  } else if (resolvedEdge === 'toe') {
    const light = hexToRgb01(pal.toeLightHex);
    const dark = hexToRgb01(pal.toeDarkHex);
    const edgeBed = lerpRgb01(light, dark, intensity * 0.75);
    const edgeRail = lerpRgb01(light, dark, Math.min(1, intensity + 0.25));
    bedRgb = lerpRgb01(flatBedRgb, edgeBed, edgeBlend);
    railRgb = lerpRgb01(flatRailRgb, edgeRail, edgeBlend);
  } else {
    bedRgb = flatBedRgb;
    railRgb = flatRailRgb;
  }

  const twistAbs = Math.abs(twistDeg || 0);
  if (twistAbs > 5) {
    const twistAmt = clamp01((twistAbs - 5) / 10);
    const twistRgb = hexToRgb01(pal.twistHex);
    bedRgb = lerpRgb01(bedRgb, twistRgb, twistAmt * 0.65);
    railRgb = lerpRgb01(railRgb, twistRgb, twistAmt * 0.9);
  }

  // Nose & Tail contact-point rails:
  // In a slide (cutWeight = 0), Nose is Teal and Tail is Amber so you see the
  // two ends sweeping different paths. As cutWeight -> 1 (carve), both converge
  // in position AND blend toward the active working-edge rail color!
  const noseBase = hexToRgb01(pal.noseRailHex);
  const tailBase = hexToRgb01(pal.tailRailHex);
  const noseRailRgb = lerpRgb01(noseBase, railRgb, cutWeight * 0.85);
  const tailRailRgb = lerpRgb01(tailBase, railRgb, cutWeight * 0.85);

  return {
    resolvedEdge,
    bedRgb,
    railRgb,
    noseRailRgb,
    tailRailRgb,
  };
}
