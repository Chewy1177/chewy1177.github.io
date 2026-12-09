export const FEEDBACK_DEFAULT_VERSION = 'feedback-defaults-2026-10-16-v8-athletic-down-300';

const common = {
  amountPercent: 100,
  speed: 0.5,
  zoom: 0.8,
  elevation: 35,
  azimuth: -55,
  joints: true,
  guides: true,
  showCorridor: true,
  trails: true,
  workingEdge: 'heel',
  boardFlexEnabled: true,
  boardBendMm: 4,
  boardTwistDeg: 6,
};

const lessons = {
  'movement-flat-base-glide': {
    boardBendMm: 0,
    boardTwistDeg: 0,
    edgeAmplitudeDeg: 0,
  },
  'movement-working-edge-traverse': {
    amountPercent: 75,
    zoom: 1,
    elevation: 25,
    edgeAmplitudeDeg: 20,
    mode: 'heel',
  },
  'movement-sideslip': {
    edgeAmplitudeDeg: 14,
  },
  'movement-diagonal-drift': {
    edgeAmplitudeDeg: 16,
  },
  'movement-linked-sliding-turns': {
    edgeAmplitudeDeg: 8,
    corridorWidthM: 8,
    heelUpright: 0.65,
  },
  'movement-carved-turns': {
    edgeAmplitudeDeg: 32,
    corridorWidthM: 11,
    heelUpright: 0.35,
  },
  'movement-blended-sliding-carving': {
    edgeAmplitudeDeg: 28,
    corridorWidthM: 8,
    heelUpright: 0.65,
  },
  'movement-switch-turns': {
    edgeAmplitudeDeg: 8,
    corridorWidthM: 8,
    heelUpright: 0.65,
  },
  'movement-short-radius': {
    edgeAmplitudeDeg: 24,
    corridorWidthM: 3.5,
    heelUpright: 0.85,
    shortToeFlex: true,
    unweighting: 'extension',
  },
  'movement-medium-radius': {
    edgeAmplitudeDeg: 28,
    corridorWidthM: 8,
    heelUpright: 0.65,
  },
  'movement-large-radius': {
    edgeAmplitudeDeg: 32,
    corridorWidthM: 11,
    heelUpright: 0.35,
    bodyOpenDeg: 35,
  },
  'movement-open-completion': {
    edgeAmplitudeDeg: 24,
    corridorWidthM: 4.5,
    heelUpright: 0.65,
    bodyOpenDeg: 35,
  },
  'movement-closed-completion': {
    edgeAmplitudeDeg: 28,
    corridorWidthM: 8,
    heelUpright: 0.65,
  },
  'movement-centre-biased-pivot': {
    boardBendMm: 0,
    boardTwistDeg: 0,
    edgeAmplitudeDeg: 0,
    mode: 'centre',
    upper: 'follow',
  },
  'movement-front-biased-pivot': {
    boardBendMm: 0,
    boardTwistDeg: 0,
    edgeAmplitudeDeg: 0,
    mode: 'front',
    upper: 'follow',
  },
  'movement-lower-body-steering': {
    edgeAmplitudeDeg: 18,
  },
  'movement-coupled-body-rotation': {
    edgeAmplitudeDeg: 18,
  },
  'movement-counter-rotation': {
    edgeAmplitudeDeg: 18,
    counterTimingPercent: 0,
    counterTwistDeg: 60,
  },
  'movement-inclination': {
    zoom: 1,
    elevation: 25,
    workingEdge: 'mixed',
    edgeAmplitudeDeg: 28,
    toeChestLeanDeg: 15,
    toeOpen: false,
    mode: 'inclination',
  },
  'movement-angulation': {
    zoom: 1,
    elevation: 25,
    workingEdge: 'mixed',
    edgeAmplitudeDeg: 28,
    toeChestLeanDeg: 15,
    toeOpen: false,
    mode: 'angulation',
  },
  'movement-fore-aft-body-movement': {
    edgeAmplitudeDeg: 18,
  },
  'movement-extension-transition': {
    edgeAmplitudeDeg: 28,
  },
  'movement-retraction-transition': {
    edgeAmplitudeDeg: 28,
  },
  'movement-mid-weighting': {
    edgeAmplitudeDeg: 24,
  },
  'movement-open': {
    boardBendMm: 0,
    boardTwistDeg: 0,
    edgeAmplitudeDeg: 0,
  },
};

export const FEEDBACK_DEFAULTS = Object.freeze(
  Object.fromEntries(
    Object.entries(lessons).map(([id, settings]) => [
      id,
      Object.freeze({
        ...common,
        ...settings,
        id,
        version: FEEDBACK_DEFAULT_VERSION,
        qualification: 'authored-feedback-draft',
      }),
    ]),
  ),
);

export function feedbackDefault(id) {
  return FEEDBACK_DEFAULTS[id] ?? null;
}
