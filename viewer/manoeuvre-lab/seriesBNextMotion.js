// deterministic authored CASI drills; no rider measurements.
import * as THREE from 'three';
import { traverseTeachingMotion } from './traverseMotion.js';

const UP = new THREE.Vector3(0, 1, 0),
  AXLE = new THREE.Vector3(1, 0, 0),
  NOSE = new THREE.Vector3(0, 0, 1);
const rad = THREE.MathUtils.degToRad,
  deg = THREE.MathUtils.radToDeg;
const clamp = (v, a, b, f = a) => THREE.MathUtils.clamp(Number.isFinite(v) ? v : f, a, b);
const smooth = (t) => {
  t = clamp(t, 0, 1);
  return t * t * (3 - 2 * t);
};
const unit = (x, z) => {
  const d = Math.hypot(x, z);
  return d > 1e-10 ? { x: x / d, y: 0, z: z / d } : { x: 0, y: 0, z: 0 };
};
const mod = (x, n) => ((x % n) + n) % n;
const edgeSide = (stance, edge) => (edge === 'toe' ? 1 : -1) * (stance === 'goofy' ? 1 : -1);
const namedEdge = (stance, side) => (side === (stance === 'goofy' ? 1 : -1) ? 'toe' : 'heel');
const Q = (axis, angle) => new THREE.Quaternion().setFromAxisAngle(axis, angle);
// One authored rhythm for B50's feet, arrows, companion and board deformation.
// Edge roll plus Version 2 torsion is a sine plus cosine at each binding.
// atan2 gives the actual phase offset, without reversing time on the next edge.
// The canonical binding centres are 0.275 m along a 1.55 m board.
export function pedallingFootInputs(phase, pedal = true, edgeDeg = 14, twistDeg = 20) {
  const theta = 8 * Math.PI * phase,
    footTwist = pedal ? (0.275 / 0.775) * twistDeg : 0,
    lag = 2 * Math.atan2(footTwist, Math.max(0, edgeDeg)),
    leadAngle = theta + lag / 2,
    rearAngle = theta - lag / 2;
  return {
    leadWave: Math.sin(leadAngle),
    rearWave: Math.sin(rearAngle),
    midWave: Math.sin(theta),
    twistRatio: pedal ? Math.cos(theta) : 0,
    leadPress: Math.cos(leadAngle) ** 8,
    rearPress: Math.cos(rearAngle) ** 8,
    leadPressSide: Math.cos(leadAngle) >= 0 ? 1 : -1,
    rearPressSide: Math.cos(rearAngle) >= 0 ? 1 : -1,
    leadRollProgress: mod(leadAngle + Math.PI / 2, Math.PI) / Math.PI,
    rearRollProgress: mod(rearAngle + Math.PI / 2, Math.PI) / Math.PI,
    phaseLeadPct: (lag / Math.PI) * 100,
    footEdgeRangeDeg: Math.hypot(edgeDeg, footTwist),
    bindingSectionU: 0.275 / 0.775,
  };
}
// A continuous half-swing: the quick version rises longer and lowers faster.
// Matching derivatives at both ends keep consecutive heel/toe swings fluid.
export const slapBaseEdgeRatio = (phase, quick = true) =>
  Math.sin(Math.PI * (phase - (quick ? 0.13 : 0) * (1 - Math.cos(2 * Math.PI * phase))));
// Each half-turn starts at the airborne crest. Landing flows straight into
// compression, then extension and the next crest; there is no resting stage.
export function dolphinTurnEnvelope(turnPhase, loadPercent = 100) {
  const u = clamp(turnPhase, 0, 1),
    load = clamp(loadPercent, 0, 200, 100);
  const airborne = u < 0.2 - 1e-10 || u > 0.8 + 1e-10;
  const flightT = u < 0.2 ? 0.5 + u / 0.4 : (u - 0.8) / 0.4;
  const arch = airborne ? Math.max(0, Math.sin(Math.PI * flightT)) ** 2 : 0;
  const loading = u <= 0.6,
    compression = airborne ? 0 : loading ? smooth((u - 0.2) / 0.4) : 1 - smooth((u - 0.6) / 0.2);
  const peakFlex = 0.18 + 0.8 * smooth(load / 200);
  const flex = airborne ? 0.18 + 0.7 * arch : 0.18 + (peakFlex - 0.18) * compression;
  // Round the tail pitch before takeoff, then keep rotating through the pop.
  // One periodic wave avoids the old zero-speed wheelie at the flight join.
  const pitchDeg = -10 * Math.sin(2 * Math.PI * u);
  return {
    airborne,
    flightT,
    arch,
    flex,
    pitchDeg,
    compression,
    bendEnvelope: airborne ? 0 : Math.min(1, load / 100) * compression,
    energyPhase: airborne ? 'flight' : loading ? 'load' : 'pop',
  };
}
const split = (phase, cycles) => {
  const q = phase * cycles,
    index = Math.min(cycles - 1, Math.floor(q));
  return { index, u: q - index };
};

// The existing traverse helper accepts independent flexion and edging inputs.
// It keeps the canonical rig and bindings rather than constructing a new rider.
function contactPose(v, edge, flex, edgeDeg) {
  return traverseTeachingMotion({
    stance: v.stance,
    halfWidthM: v.halfWidthM,
    mode: edge,
    phase: 0.5,
    intensity: clamp(flex, 0, 1),
    edgeAmplitudeDeg: edgeDeg,
  });
}
function flatPose(v, flex = 0.2) {
  const r = contactPose(v, 'heel', flex, 0);
  r.position = { x: 0, y: 0, z: 0 };
  r.headingRad = 0;
  r.travelDirection = { x: 0, y: 0, z: 0 };
  r.activeEdge = 'flat';
  r.motion.target.edge = 'flat';
  r.motion.pivot.set(0, 0, 0);
  r.motion.boardPosition.set(0, 0, 0);
  return r;
}
function setRoll(r, v, side, amountDeg) {
  const edge = namedEdge(v.stance, side),
    roll = -side * rad(amountDeg);
  r.motion.board.copy(Q(NOSE, roll));
  r.motion.pivot.set(side * v.halfWidthM, 0, 0);
  r.motion.boardPosition
    .copy(r.motion.pivot)
    .sub(r.motion.pivot.clone().applyQuaternion(r.motion.board));
  r.activeEdge = edge;
  r.motion.target.edge = edge;
  r.motion.target.boardRollDeg = deg(roll);
}
function steer(r, amount, phase, source, hipFraction = 0.14) {
  const knee = 18 * amount,
    hip = knee * hipFraction;
  r.motion.model.kneePoleYawDeg = knee;
  r.motion.model.pelvisQuaternion.premultiply(Q(UP, rad(hip)));
  r.motion.target.lowerBodySteering = {
    source,
    positionMeasured: false,
    arrowMotion: 'directional-pulse',
    ankleCueDeg: 5 * amount,
    kneeCueDeg: 13 * amount,
    hipCueDeg: hip,
    kneeSweepDeg: knee,
    steeringStrength: Math.abs(amount),
    steeringPhase: phase,
  };
  r.motion.target.rotation = 'lower-body';
  r.motion.target.lowerBodySteeringDirectionSign = Math.sign(amount) || 1;
}
function hopEnvelope(u) {
  const airborne = u > 0.3 && u < 0.68,
    t = airborne ? (u - 0.3) / 0.38 : 0,
    arch = airborne ? Math.sin(Math.PI * t) : 0;
  const flex =
    u < 0.23
      ? 0.25 + 0.65 * smooth(u / 0.23)
      : u < 0.3
        ? 0.9 - 0.8 * smooth((u - 0.23) / 0.07)
        : airborne
          ? 0.1 + 0.36 * arch
          : u < 0.82
            ? 0.1 + 0.7 * smooth((u - 0.68) / 0.14)
            : 0.8 - 0.55 * smooth((u - 0.82) / 0.18);
  return {
    airborne,
    t,
    arch,
    flex,
    stage:
      u < 0.23
        ? 'Preload'
        : u <= 0.3
          ? 'Two-foot extension'
          : airborne
            ? 'Airborne pivot'
            : u < 0.82
              ? 'Two-foot landing'
              : 'Balanced hold',
  };
}
const GAUSS = [
  [0.18343464249565, 0.36268378337836],
  [0.52553240991633, 0.31370664587789],
  [0.79666647741363, 0.22238103445337],
  [0.96028985649754, 0.10122853629038],
];
function integrateHeading(phase, headingAt, speed, breaks) {
  let x = 0,
    z = 0,
    a = 0;
  for (const boundary of breaks) {
    const b = Math.min(phase, boundary);
    if (b > a) {
      const middle = (a + b) / 2,
        half = (b - a) / 2;
      for (const [node, weight] of GAUSS)
        for (const sign of [-1, 1]) {
          const h = headingAt(middle + sign * half * node);
          x += half * weight * speed * Math.sin(h);
          z += half * weight * speed * Math.cos(h);
        }
    }
    if (phase <= boundary) break;
    a = boundary;
  }
  return { x, y: 0, z };
}
function finish(r, v, code, visual, stage, cue, details = {}) {
  const drill = {
    code,
    visual,
    stage,
    cue,
    airborne: false,
    contact: 'snow',
    liftM: 0,
    ...details,
  };
  r.drill = drill;
  r.sequence = { ...r.sequence, phase: v.phase };
  r.motion.source = 'authored-series-b-casi-teaching';
  r.motion.interpretation =
    'Generic Monty constrained teaching geometry. Path, posture, timing and contact are authored; no sensor inference, force simulation or rider grade.';
  r.motion.target = {
    ...r.motion.target,
    phase: v.phase,
    stance: v.stance,
    seriesBDrill: code,
    family: v.family,
    variant: v.variant,
    positionMeasured: false,
    pressureMeasured: false,
    techniqueValidated: false,
    dynamicEquilibriumValidated: false,
    qualification: 'authored-teaching-example-not-measured-or-certified',
    drill,
  };
  if (drill.trackStyle === 'pencil') {
    r.motion.target.turnStyle = 'carve';
    r.motion.target.boardPathYawDifferenceDeg = 0;
  }
  if (r.motion.target.lowerBodySteering)
    r.motion.target.lowerBodySteering.arrowMotion = 'directional-pulse';
  r.activeEdge ??= r.motion.target.edge;
  r.downhillDirection = { x: 1, y: 0, z: 0 };
  r.description = `${stage}. ${cue}`;
  const stationary = ['B08', 'B11', 'B19', 'B39', 'B40'].includes(code);
  r.loopReset = {
    resetAtPhaseOne: !stationary,
    travelRepeats: stationary,
    poseJoinsAtBoundary: ![
      'B10',
      'B12',
      'B20',
      'B21',
      'B25',
      'B26',
      'B27',
      'B29',
      'B30',
      'B31',
      'B32',
      'B33',
      'B34',
      'B35',
      'B36',
      'B39',
      'B40',
      'B41',
      'B42',
      'B43',
      'B44',
      'B45',
      'B46',
      'B47',
      'B48',
      'B49',
      'B50',
    ].includes(code),
    interpretation: stationary
      ? 'Stationary authored teaching loop.'
      : 'Authored teaching sequence. The full path resets at replay end; no continuous real rider travel is inferred.',
  };
  return r;
}

// Callback removes the dispatch key before entering the existing recipes. This
// module deliberately never imports casiLessonMotion, avoiding a browser cycle.
export function seriesBNextMotion(values = {}, baseMotion) {
  const code = values.seriesBDrill;
  if (!/^B(0[89]|[1-4]\d|50)$/.test(code ?? '')) return null;
  const v = {
    ...values,
    phase: clamp(values.phase, 0, 1, 0),
    stance: values.stance === 'goofy' ? 'goofy' : 'regular',
    edge: values.edge === 'toe' ? 'toe' : 'heel',
    halfWidthM: clamp(values.halfWidthM, 0.08, 0.25, 0.145),
    amplitude: clamp(values.amplitude, 0, 1.4, 1),
    edgeAmplitudeDeg: clamp(values.edgeAmplitudeDeg, 0, 40, 12),
  };
  const p = v.phase,
    a = Math.min(v.amplitude, 1),
    edgeDeg = v.edgeAmplitudeDeg * a;
  const base = (overrides) => baseMotion({ ...v, seriesBDrill: undefined, ...overrides });

  if (code === 'B08') {
    const wave = Math.sin(4 * Math.PI * p) * a,
      kneeRangePercent = clamp(values.kneeRangePercent, 0, 200, 100),
      range = kneeRangePercent / 100;
    const r = flatPose(v, 0.24),
      quietTorso = r.motion.pose.clone();
    if (range > 1)
      r.motion.model = flatPose(v, 0.24 + 0.22 * (range - 1) * wave * wave).motion.model;
    steer(r, wave, mod(2 * p, 1), 'authored-static-mason-jar-knee-steering', 0.1);
    r.motion.model.kneePoleYawDeg *= range;
    r.motion.model.kneePoleYawLimitDeg = 36;
    r.motion.target.lowerBodySteering.kneeCueDeg *= range;
    r.motion.target.lowerBodySteering.kneeSweepDeg *= range;
    r.motion.target.lowerBodySteering.steeringStrength = Math.min(1, Math.abs(wave) * range);
    const raisedEdge = wave >= 0 ? 'toe' : 'heel',
      contactEdge = raisedEdge === 'toe' ? 'heel' : 'toe';
    const rocking = smooth(Math.abs(wave));
    if (rocking > 1e-10) setRoll(r, v, edgeSide(v.stance, contactEdge), edgeDeg * rocking);
    // Let the board rock beneath the steering cue rather than carrying the
    // same roll into the upper body. The existing rig keeps both boots fixed.
    r.motion.pose.copy(quietTorso).premultiply(Q(NOSE, -rad(r.motion.target.boardRollDeg)));
    r.sequence = {
      cycles: 2,
      cycleIndex: Math.min(1, Math.floor(p * 2)),
      cyclePhase: mod(p * 2, 1),
    };
    return finish(
      r,
      v,
      code,
      'steering',
      wave >= 0 ? 'Toe edge up · turn the jar' : 'Heel edge up · reverse the jar',
      'Swivel the knees; lift the toe edge, then the heel edge. Keep both boots in their bindings.',
      {
        boardStationary: true,
        raisedEdge: rocking > 1e-10 ? raisedEdge : null,
        kneeRangePercent,
        kneeSweepDeg: 18 * wave * range,
      },
    );
  }
  if (code === 'B09') {
    const r = base({
      family: 'linked',
      variant: 'lower-body',
      rotation: 'lower-body',
      cycles: 3,
      turnStyle: 'sliding',
      pathWidthM: 2.1,
    });
    return finish(
      r,
      v,
      code,
      'headlights',
      'Shine the knees along the turn',
      'The cones follow the solved knee directions as the lower body steers.',
      { headlightsFollow: 'solved-knee-shank', trackStyle: 'sliding' },
    );
  }
  if (code === 'B10') {
    const boardOff = p < 0.4;
    if (boardOff) {
      const u = p / 0.4,
        wave = Math.sin(4 * Math.PI * u) * a,
        r = flatPose(v, 0.24);
      steer(r, wave, u, 'authored-board-off-foot-steering', 0.35);
      const turn = rad(8) * wave;
      r.motion.model.authoredFootRotationDeltas = { Left: Q(UP, turn), Right: Q(UP, turn) };
      r.motion.pose.premultiply(Q(UP, rad(12) * wave));
      // standOnDeck puts the sole on deckY + 6 mm of binding pad.
      r.motion.boardPosition.y = -clamp(values.deckY, 0, 0.3, 0.025) - 0.006;
      return finish(
        r,
        v,
        code,
        'disks',
        'Board-off foot analogy',
        'Finish the static rotation through the feet. Imagine loose disks.',
        { boardOffAnalogy: true, footYawDeg: 8 * wave, bindingsRotate: false },
      );
    }
    const u = (p - 0.4) / 0.6,
      r = base({
        family: 'linked',
        variant: 'lower-body',
        rotation: 'lower-body',
        cycles: 2,
        phase: u,
        turnStyle: 'sliding',
        pathWidthM: 1.8,
      });
    delete r.motion.model.authoredFootRotationDeltas;
    return finish(
      r,
      v,
      code,
      'disks',
      'Apply the analogy while riding',
      'Steer through the knees and feet; both bindings stay fixed.',
      { boardOffAnalogy: false, bindingsRotate: false, trackStyle: 'sliding' },
    );
  }
  if (code === 'B11') {
    const { index, u } = split(p, 4),
      h = hopEnvelope(u),
      from = index % 2 === 0 ? -rad(22) : rad(22),
      to = -from;
    const r = flatPose(v, h.flex * a),
      lift = 0.11 * h.arch * v.amplitude;
    r.headingRad = THREE.MathUtils.lerp(from, to, h.airborne ? smooth(h.t) : u >= 0.68 ? 1 : 0);
    r.motion.boardPosition.y = lift;
    r.sequence = { cycles: 4, cycleIndex: index, cyclePhase: u };
    const imprints = [{ headingRad: -rad(22), position: { x: 0, y: 0.006, z: 0 } }];
    for (let i = 0; i < 4; i++)
      if (p >= (i + 0.68) / 4)
        imprints.push({
          headingRad: i % 2 === 0 ? rad(22) : -rad(22),
          position: { x: 0, y: 0.006, z: 0 },
        });
    return finish(
      r,
      v,
      code,
      'x-turns',
      h.stage,
      'Hop around the board centre and alternate a small rotation.',
      {
        airborne: h.airborne && lift > 0,
        contact: h.airborne && lift > 0 ? 'air' : 'snow',
        liftM: lift,
        hopIndex: index + 1,
        totalHops: 4,
        pivot: 'centre',
        imprints,
        headingFromRad: from,
        headingToRad: to,
      },
    );
  }
  if (code === 'B12') {
    const { index, u } = split(p, 2),
      direction = values.drillVariant === 'downhill' ? 1 : -1;
    const hopSpan = 0.2,
      hopRaw = (u - 0.34) / hopSpan,
      hopIndex = clamp(Math.floor(hopRaw), 0, 2, 0),
      hu = clamp(hopRaw - hopIndex, 0, 1, 0);
    const isHop = u >= 0.34 && u < 0.94,
      h = isHop
        ? hopEnvelope(hu)
        : { airborne: false, arch: 0, flex: u < 0.22 ? 0.2 : 0.55, stage: 'Balance on edge', t: 0 };
    const lift = 0.075 * h.arch * v.amplitude;
    const edgeRamp = u < 0.22 ? 0.6 + 0.4 * smooth(u / 0.22) : 1,
      r = contactPose(v, v.edge, h.flex * a, edgeDeg * edgeRamp);
    const completed =
      u < 0.34
        ? 0
        : u >= 0.94
          ? 3
          : hopIndex + (hu <= 0.3 ? 0 : hu >= 0.68 ? 1 : smooth((hu - 0.3) / 0.38));
    r.position = {
      x: index * (2 + direction * 0.66) + 2 * smooth(u / 0.22) + direction * 0.22 * completed,
      y: 0,
      z: 0,
    };
    r.motion.boardPosition.y += lift;
    r.activeEdge = v.edge;
    r.travelDirection =
      u < 0.22
        ? { x: 1, y: 0, z: 0 }
        : h.airborne
          ? { x: direction, y: 0, z: 0 }
          : { x: 0, y: 0, z: 0 };
    const stage =
      u < 0.22
        ? 'Sideslip'
        : u < 0.34
          ? 'Stop and balance'
          : u < 0.94
            ? `${h.stage} · hop ${hopIndex + 1} of 3`
            : 'Balance after three hops';
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    return finish(
      r,
      v,
      code,
      'stop-hops',
      stage,
      'Keep the same named edge through the stop and three hops.',
      {
        airborne: h.airborne && lift > 0,
        contact: h.airborne && lift > 0 ? 'air' : 'snow',
        liftM: lift,
        hopIndex: isHop ? hopIndex + 1 : 0,
        totalHops: 3,
        cycleIndex: index,
        hopDirection: direction < 0 ? 'uphill' : 'downhill',
        workingEdge: v.edge,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B13') {
    const direction = values.drillVariant === 'counterclockwise' ? -1 : 1,
      rotation = direction * 2 * Math.PI * smooth(p),
      heading = Math.PI / 2 + rotation;
    const r = flatPose(v, 0.6 * a),
      side = Math.cos(heading) >= 0 ? -1 : 1;
    setRoll(r, v, side, Math.min(4, edgeDeg) * Math.abs(Math.cos(heading)));
    r.position = { x: 8 * p, y: 0, z: 0.3 * Math.sin(2 * Math.PI * p) };
    r.headingRad = heading;
    r.travelDirection = unit(8, 0.6 * Math.PI * Math.cos(2 * Math.PI * p));
    r.motion.pose.premultiply(Q(UP, direction * rad(10) * Math.sin(2 * Math.PI * p)));
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.motion.target.slidingIllustrated = true;
    return finish(
      r,
      v,
      code,
      'spin',
      'Grounded sliding 360',
      'Stay low and centred while looking through the full rotation.',
      {
        rotationRad: rotation,
        rotationDirection: direction > 0 ? 'clockwise' : 'counterclockwise',
        trackStyle: 'broad-slide',
      },
    );
  }
  if (code === 'B14') {
    const side = edgeSide(v.stance, v.edge);
    const state = (t) => {
      const { index, u } = split(t, 2),
        sign = index === 0 ? side : -side,
        arc = Math.min(1, u / 0.72),
        connector = smooth((u - 0.72) / 0.28);
      const pathHeading = Math.PI / 2 - sign * 0.65 + sign * 1.3 * smooth(arc);
      return {
        index,
        u,
        connector,
        pathHeading,
        heading: pathHeading - side * Math.PI * (index + connector),
      };
    };
    const s = state(p),
      arcPhase = Math.min(1, s.u / 0.72);
    const edgeEnvelope =
      s.u < 0.72 ? smooth(arcPhase / 0.1) * (1 - smooth((arcPhase - 0.9) / 0.1)) : 0;
    const r = contactPose(
      v,
      v.edge,
      0.25 + 0.22 * Math.sin(Math.PI * arcPhase) ** 2,
      edgeDeg * edgeEnvelope,
    );
    r.position = integrateHeading(p, (t) => state(t).pathHeading, 15, [0.36, 0.5, 0.86, 1]);
    r.headingRad = s.heading;
    r.travelDirection = unit(Math.sin(s.pathHeading), Math.cos(s.pathHeading));
    r.activeEdge = v.edge;
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.motion.target.boardPathYawDifferenceDeg = deg(s.heading - s.pathHeading);
    r.sequence = { cycles: 2, cycleIndex: s.index, cyclePhase: s.u };
    return finish(
      r,
      v,
      code,
      'same-edge',
      s.u < 0.72
        ? `${s.index === 0 ? 'Forward' : 'Switch'} ${v.edge}-edge arc`
        : 'Grounded sliding 180',
      'Release through the connector, then ride the same named edge in the other direction.',
      {
        workingEdge: v.edge,
        travelMode: s.index === 0 ? 'forward' : 'switch',
        connectorProgress: s.connector,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B15') {
    const theta = 6 * Math.PI * p,
      dx = 12,
      dz = 0.35 * 6 * Math.PI * Math.cos(theta),
      side = Math.sin(theta) >= 0 ? 1 : -1;
    const r = base({
      family: 'linked',
      variant: 'carve',
      turnStyle: 'carve',
      cycles: 3,
      pathWidthM: 0.6,
    });
    r.position = { x: 12 * p, y: 0, z: 0.35 * Math.sin(theta) };
    r.headingRad = Math.atan2(dx, dz);
    r.travelDirection = unit(dx, dz);
    setRoll(r, v, side, edgeDeg * Math.abs(Math.sin(theta)));
    delete r.motion.target.slidingTrackHalfLengthM;
    return finish(
      r,
      v,
      code,
      'rail',
      'Roll from rail to rail',
      'Brief shallow arcs leave a narrow pencil trace.',
      { trackStyle: 'pencil', turnCount: 6 },
    );
  }
  if (code === 'B16') {
    const r = base({
      family: 'linked',
      variant: 'large',
      cycles: 3,
      shouldersLevelToSnow: true,
      turnStyle: 'carve',
    });
    return finish(
      r,
      v,
      code,
      'shoulders',
      'Keep the drinks level',
      'Increase board edge angle while the solved shoulders remain level with the snow.',
      { shoulderReference: 'snow-plane', trackStyle: 'pencil' },
    );
  }
  if (code === 'B17') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const ramp = smooth(u / 0.26) * (1 - smooth((u - 0.88) / 0.12));
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 3,
      turnStyle: 'carve',
      pathWidthM: 2.5,
    });
    const pose = contactPose(v, edge, 0.36 * Math.sin(Math.PI * u) ** 2, edgeDeg * ramp);
    r.motion = pose.motion;
    r.activeEdge = edge;
    const established = u >= 0.18 && u <= 0.94,
      stage =
        u < 0.18
          ? 'Establish the new edge early'
          : u < 0.5
            ? 'New edge before the fall line'
            : u < 0.88
              ? 'Complete the edged arc'
              : 'Release toward the next edge';
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    return finish(
      r,
      v,
      code,
      'clock',
      stage,
      'Set the new edge in the upper clock sector before the fall line.',
      {
        clockPhase: u,
        clockHour: index % 2 === 0 ? 10 : 2,
        engagementMarkerPhase: 0.18,
        fallLinePhase: 0.5,
        edgeEstablished: established,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B18') {
    const theta = 6 * Math.PI * p,
      wave = Math.cos(theta),
      side = wave >= 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const q = 6 * p + 0.5,
      boundary = Math.round(q),
      delta = q - boundary,
      airWindow = Math.abs(delta) < 0.14,
      t = (delta + 0.14) / 0.28;
    const arch = airWindow ? Math.sin(Math.PI * t) : 0,
      lift = 0.12 * arch * v.amplitude;
    const r = contactPose(v, edge, 0.25 + 0.35 * arch, edgeDeg * Math.abs(wave));
    r.position = { x: 18 * p, y: 0, z: 1.4 * Math.cos(theta) };
    r.headingRad = Math.atan2(18, -1.4 * 6 * Math.PI * Math.sin(theta));
    r.travelDirection = unit(18, -1.4 * 6 * Math.PI * Math.sin(theta));
    r.motion.boardPosition.y += lift;
    r.activeEdge = edge;
    const oldSide = boundary % 2 === 1 ? 1 : -1;
    return finish(
      r,
      v,
      code,
      'hop-carve',
      airWindow ? 'Two-foot airborne edge change' : 'Carve on the landed edge',
      'Take off from both feet, change edges in the air, and land into a clean arc.',
      {
        airborne: airWindow && lift > 0,
        contact: airWindow && lift > 0 ? 'air' : 'snow',
        liftM: lift,
        hopIndex: clamp(boundary, 1, 6, 1),
        takeoffEdge: namedEdge(v.stance, oldSide),
        landingEdge: namedEdge(v.stance, -oldSide),
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B19') {
    const { index, u } = split(p, 2),
      popEnd =
        values.drillVariant === 'ollie'
          ? 'tail'
          : values.drillVariant === 'nollie'
            ? 'nose'
            : index === 0
              ? 'tail'
              : 'nose';
    const endSign = popEnd === 'tail' ? -1 : 1,
      loadZ = 0.88 * endSign,
      airborne = u > 0.32 && u < 0.7,
      t = airborne ? (u - 0.32) / 0.38 : 0;
    const arch = airborne ? Math.sin(Math.PI * t) : 0,
      lift = 0.23 * arch * v.amplitude;
    const preload = smooth((u - 0.06) / 0.18),
      release = 1 - smooth((u - 0.24) / 0.08),
      bend = preload * release;
    const flex =
      u < 0.24
        ? 0.22 + 0.65 * preload
        : u < 0.32
          ? 0.87 - 0.77 * smooth((u - 0.24) / 0.08)
          : airborne
            ? 0.1 + 0.46 * arch
            : u < 0.83
              ? 0.1 + 0.68 * smooth((u - 0.7) / 0.13)
              : 0.78 - 0.56 * smooth((u - 0.83) / 0.17);
    const r = flatPose(v, flex * a),
      pitch = endSign * rad(10) * a * (airborne ? 1 - smooth(t) : u <= 0.32 ? preload : 0);
    r.motion.board.copy(Q(AXLE, pitch));
    r.motion.pivot.set(0, 0, loadZ);
    if (airborne) {
      r.motion.boardPosition.set(
        0,
        0.88 * Math.abs(Math.sin(pitch)) + lift,
        loadZ * (1 - Math.cos(pitch)) * (1 - smooth(t)),
      );
    } else {
      r.motion.boardPosition
        .copy(r.motion.pivot)
        .sub(r.motion.pivot.clone().applyQuaternion(r.motion.board));
    }
    if (u >= 0.7) {
      r.motion.board.identity();
      r.motion.boardPosition.set(0, 0, 0);
      r.motion.pivot.set(0, 0, 0);
    }
    r.motion.model.pelvisOffset.z += endSign * 0.075 * bend * a;
    r.motion.target.boardPitchDeg = deg(pitch);
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    const contact = airborne && lift > 0 ? 'air' : Math.abs(pitch) > 1e-8 ? popEnd : 'snow';
    const stage =
      u < 0.06
        ? 'Centred ready stance'
        : u < 0.24
          ? `Load the ${popEnd}`
          : u <= 0.32
            ? `Release from the ${popEnd}`
            : airborne
              ? 'Retract both legs in flight'
              : u < 0.88
                ? 'Two-foot landing · absorb'
                : 'Return to centred stance';
    return finish(
      r,
      v,
      code,
      'pop',
      stage,
      'Use the end of the board as the spring, then land on both feet.',
      {
        airborne: airborne && lift > 0,
        contact,
        liftM: lift,
        popEnd,
        loadEnd: popEnd,
        bendEnvelope: bend,
        boardPitchDeg: deg(pitch),
        twoFootLanding: u >= 0.7 && u < 0.88,
      },
    );
  }
  if (code === 'B20') return bumpTraverse(v, finish);
  if (code === 'B21') {
    const slips = [15, 8, 4, 2, 0],
      turnDistance = 3.5,
      total = 46.5,
      q = p * total;
    let index = 0,
      start = 0;
    while (index < 4 && q >= start + slips[index] + turnDistance) {
      start += slips[index] + turnDistance;
      index++;
    }
    const inStage = q - start,
      inSlip = inStage < slips[index],
      u = inSlip ? 0 : clamp((inStage - slips[index]) / turnDistance, 0, 1);
    const initialSide = edgeSide(v.stance, v.edge),
      side = initialSide * (index % 2 === 0 ? 1 : -1),
      basePhase = side > 0 ? 0.25 : 0.75;
    const posePhase = mod(basePhase + (inSlip ? 0 : 0.5 * u), 1);
    const r = base({
      family: 'linked',
      variant: 'short',
      turnSize: 'short',
      cycles: 1,
      phase: posePhase,
      edgeChange: 'default',
      heelUpright: values.heelUpright ?? 0.85,
      shortToeFlex: true,
      pathWidthM: 0.6,
    });
    const startHeading = initialSide > 0 ? Math.PI : 0,
      turnProgress = smooth(u),
      turnRate = 6 * u * (1 - u);
    const headingFrom = index % 2 === 0 ? startHeading : Math.PI - startHeading,
      headingTo = Math.PI - headingFrom;
    r.position = {
      x: q,
      y: 0,
      z: 0.6 * (index % 2 === 0 ? 1 : -1) * (inSlip ? 1 : Math.cos(Math.PI * turnProgress)),
    };
    r.headingRad = THREE.MathUtils.lerp(headingFrom, headingTo, turnProgress);
    r.travelDirection = inSlip
      ? { x: 1, y: 0, z: 0 }
      : unit(
          turnDistance,
          -0.6 * (index % 2 === 0 ? 1 : -1) * Math.PI * Math.sin(Math.PI * turnProgress) * turnRate,
        );
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 5, turnIndex: index, turnPhase: u };
    return finish(
      r,
      v,
      code,
      'slip-progress',
      inSlip ? `Sideslip ${slips[index]} m` : 'Turn to the opposite edge',
      'Shorten each slip until the turns link in the narrow corridor.',
      {
        progressionIndex: index,
        slipDistanceM: slips[index],
        slipDistancesM: slips,
        turnNumber: index + 1,
        totalTurns: 5,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B22') {
    // B22 uses one differentiable path; sizes are labels, never separate clips.
    const width = 3.2 - 2.45 * smooth(p),
      widthD = -14.7 * p * (1 - p),
      widthDD = -14.7 * (1 - 2 * p);
    const theta = 2 * Math.PI * (2 * p + 2 * p * p),
      thetaD = 2 * Math.PI * (2 + 4 * p),
      thetaDD = 8 * Math.PI;
    const sin = Math.sin(theta),
      cos = Math.cos(theta),
      dz = widthD * sin + width * thetaD * cos;
    const ddz =
      widthDD * sin +
      2 * widthD * thetaD * cos +
      width * thetaDD * cos -
      width * thetaD * thetaD * sin;
    const side = ddz <= 0 ? 1 : -1,
      envelope = smooth(p / 0.05) * smooth((1 - p) / 0.05);
    const bank =
      clamp(
        Math.abs(ddz) / (width * thetaD * thetaD + Math.abs(2 * widthD * thetaD) + width * thetaDD),
        0,
        1,
      ) * envelope;
    const posePhase = (side > 0 ? 0 : 0.5) + Math.asin(bank) / (2 * Math.PI);
    const r = base({
      family: 'linked',
      variant: 'short',
      turnSize: 'short',
      cycles: 1,
      phase: posePhase,
      edgeChange: 'default',
      heelUpright: values.heelUpright ?? 0.85,
      shortToeFlex: true,
      pathWidthM: 0.6,
    });
    r.position = { x: 26 * p, y: 0, z: width * sin };
    r.headingRad = Math.atan2(26, dz);
    r.travelDirection = unit(26, dz);
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = {
      cycles: 4,
      turnIndex: Math.min(7, Math.floor(theta / Math.PI)),
      turnPhase: mod(theta / Math.PI, 1),
    };
    const size = p < 1 / 3 ? 'Large' : p < 2 / 3 ? 'Medium' : 'Short';
    return finish(
      r,
      v,
      code,
      'turn-size',
      `${size} turns · quicker rhythm`,
      'Increase the movement cadence as the corridor narrows.',
      {
        turnSize: size.toLowerCase(),
        pathHalfWidthM: width,
        turnsPerSecond: thetaD / Math.PI / (values.durationSec ?? 24),
        turnNumber: Math.min(8, Math.floor(theta / Math.PI) + 1),
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B23') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side),
      pump = values.drillVariant !== 'restrained';
    const ramp = Math.sin(Math.PI * u),
      entry = Math.sin(Math.PI * clamp(u / 0.38, 0, 1)) ** 2,
      drive = Math.sin(Math.PI * clamp((u - 0.32) / 0.5, 0, 1)) ** 2;
    const flex = pump ? 0.54 + 0.12 * entry - 0.42 * drive : 0.32 + 0.06 * entry - 0.1 * drive,
      bend = (pump ? 0.95 : 0.28) * drive * a;
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 3,
      turnStyle: 'carve',
      pathWidthM: 2.2,
    });
    const pose = contactPose(v, edge, flex * a, edgeDeg * ramp),
      flat = flatPose(v, flex * a);
    pose.motion.pose.slerp(flat.motion.pose, 1 - ramp);
    pose.motion.model.pelvisOffset.lerp(flat.motion.model.pelvisOffset, 1 - ramp);
    pose.motion.model.pelvisQuaternion.slerp(flat.motion.model.pelvisQuaternion, 1 - ramp);
    r.motion = pose.motion;
    r.activeEdge = ramp > 0.08 ? edge : 'flat';
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage =
      u < 0.35
        ? 'Turn entry · flex into the arc'
        : u < 0.78
          ? pump
            ? 'Second half · extend and load board'
            : 'Second half · restrained extension'
          : 'Transition · retract across edge change';
    return finish(
      r,
      v,
      code,
      'pump-turns',
      stage,
      'Flex at entry, extend to load the board through the second half, and retract at transition.',
      {
        pumpMode: pump ? 'pump' : 'restrained',
        bendEnvelope: bend,
        flexEnvelope: flex,
        turnIndex: index,
        turnPhase: u,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B24') {
    const { index, u } = split(p, 4),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side),
      stepped = values.drillVariant !== 'continuous';
    const q = u * 4,
      k = Math.min(3, Math.floor(q)),
      local = q - k,
      s = stepped ? smooth(local / 0.62) : local,
      w = (k + s) / 4;
    const tailRelease = u > 0.88 ? 1 - smooth((u - 0.88) / 0.12) : 1;
    const ramp =
      (k === 0 ? 0.25 * s : k === 1 ? 0.25 + 0.75 * s : k === 2 ? 1 : 0.85) * tailRelease;
    const flex =
      k === 0
        ? 0.24
        : k === 1
          ? 0.24 + 0.1 * s
          : k === 2
            ? 0.34 + 0.34 * s
            : 0.24 + 0.44 * tailRelease;
    const bend =
      (k === 2 ? 0.15 + 0.8 * s : k === 3 ? 0.55 * (1 - s) * tailRelease : k === 1 ? 0.15 * s : 0) *
      a;
    const steerPulse = (k === 3 ? Math.sin(Math.PI * clamp(local / 0.88, 0, 1)) : 0) * tailRelease;
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 2,
      turnStyle: 'carve',
      pathWidthM: 2.3,
    });
    const pose = contactPose(v, edge, flex * a, edgeDeg * ramp),
      flat = flatPose(v, flex * a);
    pose.motion.pose.slerp(flat.motion.pose, 1 - ramp);
    pose.motion.model.pelvisOffset.lerp(flat.motion.model.pelvisOffset, 1 - ramp);
    pose.motion.model.pelvisQuaternion.slerp(flat.motion.model.pelvisQuaternion, 1 - ramp);
    r.motion = pose.motion;
    r.activeEdge = ramp > 0.08 ? edge : 'flat';
    if (steerPulse > 1e-6)
      steer(r, side * steerPulse * a, u, 'authored-eps-lower-body-steering', 0.16);
    const labels = ['1 NEUTRAL', '2 EDGE', '3 PRESSURE', '4 STEER'];
    const stages = [
      '1 · Neutral transition',
      '2 · Establish the new edge',
      '3 · Illustrated pressure & board bend',
      '4 · Lower-body steering response',
    ];
    r.sequence = { cycles: 2, turnIndex: index, turnPhase: u };
    return finish(
      r,
      v,
      code,
      'eps-phases',
      stages[k],
      'Sequence neutral transition, early edge, mid-turn loading and steering response.',
      {
        epsPhase: k + 1,
        epsLabel: labels[k],
        epsLabels: labels,
        epsMode: stepped ? 'stepped' : 'continuous',
        stepProgress: w,
        bendEnvelope: bend,
        steerStrength: steerPulse,
        turnIndex: index,
        turnPhase: u,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B25') return bumpLineChoices(v, finish);
  if (code === 'B26') {
    const swap = values.drillVariant === 'swap',
      swapped = swap && p >= 0.5;
    const pathAt = (u) => {
      const t = clamp(u, 0, 1),
        width = 2.2 - 0.85 * smooth(t),
        widthD = -5.1 * t * (1 - t);
      const theta = 2 * Math.PI * (1.5 * t + 1.5 * t * t),
        thetaD = 2 * Math.PI * (1.5 + 3 * t);
      const sin = Math.sin(theta),
        cos = Math.cos(theta),
        dz = widthD * sin + width * thetaD * cos;
      return { x: 24 * t, y: 0, z: width * sin, headingRad: Math.atan2(24, dz), dz, theta, width };
    };
    const cur = pathAt(p),
      offset = swap ? 0.09 * (1 - 2 * smooth((p - 0.42) / 0.16)) : -0.09;
    const leadU = clamp(p - offset, 0, 1),
      partner = pathAt(leadU);
    const side = Math.sin(cur.theta) >= 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const r = contactPose(
      v,
      edge,
      0.26 + 0.28 * Math.sin(cur.theta) ** 2,
      edgeDeg * (0.35 + 0.65 * Math.abs(Math.sin(cur.theta))),
    );
    r.position = { x: cur.x, y: 0, z: cur.z };
    r.headingRad = cur.headingRad;
    r.travelDirection = unit(24, cur.dz);
    r.activeEdge = edge;
    const leaderTrace = Array.from({ length: 65 }, (_, i) => {
      const u = i / 64,
        pt = pathAt(u);
      return { x: pt.x, y: 0, z: pt.z, headingRad: pt.headingRad, phase: u };
    });
    const gapM = Math.hypot(partner.x - cur.x, partner.z - cur.z);
    r.sequence = {
      cycles: 4,
      turnIndex: Math.min(5, Math.floor(cur.theta / Math.PI)),
      turnPhase: mod(cur.theta / Math.PI, 1),
    };
    const rhythm = p < 0.5 ? 'Medium rhythm' : 'Tighter rhythm';
    const stage = swap
      ? swapped
        ? `Lead swapped · set ${rhythm.toLowerCase()}`
        : `Follow leader · ${rhythm.toLowerCase()}`
      : `Follow leader · ${rhythm.toLowerCase()}`;
    return finish(
      r,
      v,
      code,
      'top-gun',
      stage,
      'Match your partner’s turn line and rhythm shift at a steady gap.',
      {
        leaderPosition: { x: partner.x, y: 0, z: partner.z },
        leaderHeadingRad: partner.headingRad,
        leaderTrace,
        role: swapped ? 'leader' : 'follower',
        swappedLead: swapped,
        timingOffsetPhase: Math.abs(offset),
        gapM,
        rhythm,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B27') {
    const mode = values.drillVariant === 'count' ? 'count' : 'gates';
    const theta = 4 * Math.PI * p,
      sin = Math.sin(theta),
      cos = Math.cos(theta),
      ampZ = 1.65,
      dx = 20,
      dz = ampZ * 4 * Math.PI * cos;
    const { index, u } = split(p, 4),
      beatCount = Math.min(4, Math.floor(u * 4) + 1);
    const side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const r = contactPose(
      v,
      edge,
      0.24 + 0.32 * Math.sin(Math.PI * u) ** 2,
      edgeDeg * Math.abs(sin),
    );
    r.position = { x: dx * p, y: 0, z: ampZ * sin };
    r.headingRad = Math.atan2(dx, dz);
    r.travelDirection = unit(dx, dz);
    r.activeEdge = edge;
    const gates = [1, 2, 3, 4].map((k) => {
      const gp = (k - 0.5) / 4,
        gSide = k % 2 === 1 ? 1 : -1;
      return {
        index: k,
        x: dx * gp,
        y: 0,
        z: gSide * (ampZ - 0.32),
        side: gSide > 0 ? 'right' : 'left',
        passed: p >= gp,
      };
    });
    r.sequence = { cycles: 2, turnIndex: index, turnPhase: u };
    const stage =
      mode === 'count'
        ? `Turn ${index + 1} of 4 · beat ${beatCount} of 4`
        : `Gate ${index + 1} of 4 · beat ${beatCount}`;
    return finish(
      r,
      v,
      code,
      'gates-count',
      stage,
      'Count 1-2-3-4 through each turn to keep heel and toe arcs symmetrical around the gates.',
      {
        gates,
        beatCount,
        turnNumber: index + 1,
        totalTurns: 4,
        rhythmMode: mode,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B28') {
    const narrow = values.drillVariant === 'narrow',
      wave = 0.5 * (1 - Math.cos(6 * Math.PI * p)) * a;
    const maxFlex = narrow ? 0.36 : 0.82,
      minFlex = 0.16,
      flex = minFlex + (maxFlex - minFlex) * wave;
    const r = contactPose(v, v.edge, flex, edgeDeg * 0.65);
    r.position = { x: 1.2 * p, y: 0, z: 4.5 * p };
    r.headingRad = 0;
    r.travelDirection = unit(1.2, 4.5);
    r.activeEdge = v.edge;
    const kneeSpreadNorm = narrow ? 0.32 : 0.88,
      verticalRangeNorm = narrow ? 0.35 : 0.9;
    r.motion.model.kneePoleYawDeg = narrow ? -11 * (0.4 + 0.6 * wave) : 9 * (0.3 + 0.7 * wave);
    r.motion.model.pelvisOffset.y += (narrow ? 0.018 : -0.035) * wave;
    r.sequence = {
      cycles: 3,
      cycleIndex: Math.min(2, Math.floor(p * 3)),
      cyclePhase: mod(p * 3, 1),
    };
    const stage = narrow ? 'Constrained knees · restricted flexion' : 'Cowboy knees · room to flex';
    return finish(
      r,
      v,
      code,
      'cowboy-knees',
      stage,
      'Keep space between the knees so the lower joints can flex freely on fixed bindings.',
      {
        stanceMode: narrow ? 'narrow' : 'apart',
        kneeSpaceM: narrow ? 0.19 : 0.36,
        kneeSpreadNorm,
        verticalRangeNorm,
        flexionWave: wave,
        bindingsFixed: true,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B29') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const pourPhase = u < 0.32 ? 'start' : u < 0.72 ? 'hold' : 'release';
    const pourAmount = u < 0.32 ? smooth(u / 0.32) : u < 0.72 ? 1 : 1 - smooth((u - 0.72) / 0.28);
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 3,
      turnStyle: 'carve',
      pathWidthM: 2.0,
    });
    const pose = contactPose(v, edge, 0.22 + 0.26 * pourAmount * a, edgeDeg * pourAmount);
    r.motion = pose.motion;
    setRoll(r, v, side, edgeDeg * pourAmount);
    delete r.motion.target.slidingTrackHalfLengthM;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage =
      pourPhase === 'start'
        ? `Start pouring · roll onto ${edge} edge`
        : pourPhase === 'hold'
          ? `Hold pour · steady ${edge} edge`
          : `Release pour · flatten from ${edge} edge`;
    return finish(
      r,
      v,
      code,
      'pour-boots',
      stage,
      'Gradually tip the boots to pour onto the edge, hold through the arc, then release smoothly.',
      {
        pourPhase,
        pourAmount,
        workingEdge: edge,
        bootTiltDeg: edgeDeg * pourAmount * (side > 0 ? 1 : -1),
        turnIndex: index,
        turnPhase: u,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B30') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const neutral = u < 0.12 || u > 0.88,
      hold = u < 0.12 ? smooth(u / 0.12) : u > 0.88 ? 1 - smooth((u - 0.88) / 0.12) : 1;
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 3,
      turnStyle: 'carve',
      pathWidthM: 2.4,
    });
    const pose = contactPose(v, edge, 0.26 + 0.18 * hold * a, edgeDeg * hold);
    r.motion = pose.motion;
    if (hold > 1e-3) setRoll(r, v, side, edgeDeg * hold);
    else {
      r.activeEdge = 'flat';
      r.motion.target.edge = 'flat';
      r.motion.target.boardRollDeg = 0;
    }
    delete r.motion.target.slidingTrackHalfLengthM;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage = neutral ? 'Neutral flat base · transition' : `Held ${edge} edge · sidecut arc`;
    return finish(
      r,
      v,
      code,
      'sidecut',
      stage,
      'Hold a steady edge angle and let the sidecut shape the full round arc.',
      {
        heldEdgeDeg: edgeDeg * hold,
        inNeutral: neutral,
        workingEdge: hold > 1e-3 ? edge : 'flat',
        pathWidthM: 2.4,
        turnIndex: index,
        turnPhase: u,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B31') {
    const steeper = values.drillVariant === 'steeper',
      side = edgeSide(v.stance, v.edge);
    const entryHeading = steeper ? rad(34) : rad(14),
      endHeading = rad(6);
    const headingAt = (t) =>
      THREE.MathUtils.lerp(entryHeading, endHeading, smooth(Math.min(1, t / 0.65)));
    const ramp = smooth(Math.min(1, p / 0.12)),
      r = contactPose(v, v.edge, 0.28 * a, edgeDeg * ramp);
    setRoll(r, v, side, edgeDeg * ramp);
    const h = headingAt(p);
    r.position = integrateHeading(p, headingAt, 13, [0.25, 0.5, 0.75, 1]);
    r.headingRad = h;
    r.travelDirection = unit(Math.sin(h), Math.cos(h));
    r.activeEdge = v.edge;
    delete r.motion.target.slidingTrackHalfLengthM;
    r.sequence = { cycles: 1, cycleIndex: 0, cyclePhase: p };
    const stage = steeper
      ? p < 0.65
        ? `Steeper downhill entry · ${v.edge} edge carving up`
        : `Carved ${v.edge}-edge traverse`
      : `Across-hill carved ${v.edge}-edge traverse`;
    return finish(
      r,
      v,
      code,
      'carved-traverse',
      stage,
      'Ride a single clean edge along a narrow pencil track without skidding.',
      {
        entryVariant: steeper ? 'steeper' : 'shallow',
        entryAngleDeg: deg(entryHeading),
        headingDeg: deg(h),
        workingEdge: v.edge,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B32') {
    const { index, u } = split(p, 2),
      edgeMode = ['heel', 'toe'].includes(values.edge) ? values.edge : 'both';
    const firstEdge = edgeMode === 'toe' ? 'toe' : 'heel',
      oppositeEdge = firstEdge === 'toe' ? 'heel' : 'toe';
    const edge = edgeMode === 'both' && index === 1 ? oppositeEdge : firstEdge;
    const side = edgeSide(v.stance, edge),
      glideEnd = 0.2,
      stopPhase = 0.32,
      hopEnd = 0.93;
    const cycleSec = clamp(values.durationSec, 8, 80, 20) / 2,
      holdEnd = stopPhase + 1 / cycleSec;
    const turnU = clamp((u - glideEnd) / (stopPhase - glideEnd), 0, 1),
      turnProgress = smooth(turnU);
    const reset = smooth((u - hopEnd) / (1 - hopEnd)),
      edgeRamp = turnProgress * (1 - reset);
    const hopping = u >= holdEnd && u < hopEnd,
      hopSpan = (hopEnd - holdEnd) / 3;
    const hopNumber = clamp(Math.floor((u - holdEnd) / hopSpan), 0, 2, 0);
    const hu = clamp((u - holdEnd) / hopSpan - hopNumber, 0, 1, 0),
      takeoff = 0.26,
      landing = 0.72;
    const flightT = clamp((hu - takeoff) / (landing - takeoff), 0, 1);
    const airborne = hopping && hu > takeoff && hu < landing && a > 0;
    const lift = airborne ? 0.095 * Math.sin(Math.PI * flightT) ** 2 * a : 0;
    const deep = 0.96,
      ready = 0.18;
    const hopFlex =
      hu <= takeoff
        ? deep - (deep - 0.38) * smooth(hu / takeoff)
        : hu < landing
          ? 0.38 + 0.36 * Math.sin(Math.PI * flightT) ** 2
          : 0.38 + (deep - 0.38) * smooth((hu - landing) / (1 - landing));
    const flex = hopping
      ? hopFlex
      : u >= hopEnd
        ? deep - (deep - ready) * reset
        : ready + (deep - ready) * turnProgress;
    const r = contactPose(v, edge, flex * a, edgeDeg * edgeRamp),
      flat = flatPose(v, ready * a);
    const sidePose = r.motion.pose.clone();
    r.motion.pose.copy(flat.motion.pose).slerp(sidePose, edgeRamp);
    // A little more heel-side hip fold; open the toe-side trunk slightly.
    // Keep the approved deep pelvis/leg trajectory and fixed feet unchanged.
    r.motion.pose.premultiply(
      Q(
        NOSE,
        rad((v.stance === 'goofy' ? -1 : 1) * (edge === 'heel' ? 5 : -5) * flex * a * edgeRamp),
      ),
    );
    // Keep the shared ready pelvis orientation as the knees absorb. The old
    // traverse's toe-side hip tilt hits a solver boundary in this deeper squat.
    r.motion.model.pelvisQuaternion.copy(flat.motion.model.pelvisQuaternion);
    r.motion.model.pelvisOffset.set(
      (v.stance === 'goofy' ? -1 : 1) * (0.015 + 0.14 * flex) * a,
      0.035 - 0.3 * flex * a,
      0,
    );
    // Yaw the board around its centre while its centre keeps sliding straight
    // down the fall line. Edge tilt lifts the centre without moving it sideways.
    r.motion.boardPosition.x = 0;
    r.motion.boardPosition.z = 0;
    r.motion.boardPosition.y += lift;
    if (edgeRamp < 1e-9) {
      r.activeEdge = 'flat';
      r.motion.target.edge = 'flat';
      r.motion.target.boardRollDeg = 0;
    }
    r.headingRad = Math.PI / 2 + ((side * Math.PI) / 2) * turnProgress * (1 - reset);
    const steerPulse = Math.sin(Math.PI * clamp(turnU / 0.75, 0, 1)) ** 2 * a;
    steer(r, side * steerPulse, turnU, 'authored-centre-pivot-fall-line-stop', 0.12);
    const speed = 10,
      span = stopPhase - glideEnd;
    // Integral of a speed ramp to zero; rotation does not bend the centre path.
    const fallDistance =
      speed * (Math.min(u, glideEnd) + span * (turnU - turnU ** 3 + 0.5 * turnU ** 4));
    const stopDistance = speed * (glideEnd + span / 2),
      hopStep = 0.26 * a;
    const direction = edge === 'heel' ? -1 : 1,
      firstDirection = firstEdge === 'heel' ? -1 : 1;
    const startX = index * (stopDistance + firstDirection * 3 * hopStep);
    const completed = hopping ? hopNumber + smooth(flightT) : u >= hopEnd ? 3 : 0;
    r.position = { x: startX + fallDistance + direction * hopStep * completed, y: 0, z: 0 };
    const approachMoving = u < stopPhase;
    r.travelDirection = approachMoving
      ? { x: 1, y: 0, z: 0 }
      : airborne
        ? { x: direction, y: 0, z: 0 }
        : { x: 0, y: 0, z: 0 };
    // Finish facing down the fall line on heel, up it on toe. Turn the head
    // smoothly with the pivot; takeoff and landing never change this target.
    const lookHeading = Math.PI / 2 + (edge === 'toe' ? side * Math.PI * edgeRamp : 0);
    r.lookDirection = { x: Math.sin(lookHeading), y: 0, z: Math.cos(lookHeading) };
    r.motion.target.boardPathYawDifferenceDeg = deg(r.headingRad - Math.PI / 2);
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.motion.target.pivotMode = 'centre';
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    const held = u >= stopPhase && u < holdEnd,
      completedHops = u >= hopEnd ? 3 : hopping ? hopNumber + (hu >= landing ? 1 : 0) : 0;
    const hopDirection = direction < 0 ? 'uphill' : 'downhill';
    const stage =
      u <= glideEnd
        ? `Cycle ${index + 1} · flat-base fall-line glide`
        : u < stopPhase
          ? `Centre pivot · absorb sharply onto ${edge} edge`
          : held
            ? `Deep ${edge} stop · hold for 1 second`
            : hopping
              ? `Hop ${hopNumber + 1} of 3 · ${hopDirection} · ${edge} edge`
              : 'Three hops complete · release flat for the next stop';
    const stopPoint = { x: startX + stopDistance, y: 0, z: 0 };
    const stopLines = [0, 1].map((cycle) => {
      const stopEdge = edgeMode === 'both' && cycle === 1 ? oppositeEdge : firstEdge;
      return {
        id: `b32-stop-${cycle}`,
        phase: (cycle + stopPhase) / 2,
        centre: {
          x:
            cycle * (stopDistance + firstDirection * 3 * hopStep) +
            stopDistance -
            v.halfWidthM * Math.cos(rad(edgeDeg)),
          y: 0,
          z: 0,
        },
        headingRad: Math.PI / 2 + (edgeSide(v.stance, stopEdge) * Math.PI) / 2,
      };
    });
    return finish(
      r,
      v,
      code,
      'fall-line-stops',
      stage,
      'Pivot around the board centre, squat deeply and stop completely. Hold for one second, then make three hops: heel side uphill, toe side downhill. Release flat to repeat.',
      {
        airborne,
        contact: airborne ? 'air' : 'snow',
        liftM: lift,
        cycleIndex: index,
        cyclePhase: u,
        workingEdge: edge,
        edgeMode,
        initialEdge: firstEdge,
        oppositeEdge,
        pivot: 'centre',
        glideEndPhase: glideEnd,
        edgeOnPhase: glideEnd,
        absorbStartPhase: glideEnd,
        stopPhase,
        holdEndPhase: holdEnd,
        hopEndPhase: hopEnd,
        stopped: held,
        stopHoldSec: 1,
        edgeRamp,
        absorptionEnvelope: clamp((flex - ready) / (deep - ready), 0, 1),
        flexAmount: flex,
        bendEnvelope: airborne ? 0 : edgeRamp * clamp((flex - ready) / (deep - ready), 0, 1) * a,
        headingChangeDeg: Math.abs(deg(r.headingRad - Math.PI / 2)),
        hopIndex: hopping ? hopNumber + 1 : 0,
        hopPhase: hopping ? hu : 0,
        totalHops: 3,
        completedHops,
        hopDirection,
        stopPoint,
        stopLines,
        hopLandings: [1, 2, 3].map((n) => ({
          x: stopPoint.x + direction * hopStep * n,
          y: 0,
          z: 0,
        })),
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B33') {
    const fullStop = values.drillVariant === 'stop',
      side = edgeSide(v.stance, v.edge);
    const { index, u } = split(p, 2);
    const checkStart = 0.24,
      checkPeak = 0.5,
      checkEnd = 0.76;
    const inCheck = u >= checkStart && u <= checkEnd;
    const checkWindow = clamp((u - checkStart) / (checkEnd - checkStart), 0, 1);
    const stopProgress = smooth(clamp((u - checkStart) / (0.72 - checkStart), 0, 1));
    const checkPulse = fullStop ? stopProgress : Math.sin(Math.PI * checkWindow) ** 2;
    const returnPulse =
      !fullStop && u > checkPeak
        ? Math.sin(Math.PI * clamp((u - checkPeak) / (checkEnd - checkPeak), 0, 1))
        : 0;
    const flex = (0.2 + 0.52 * checkPulse) * a,
      edgeRamp = checkPulse;
    const r = contactPose(v, v.edge, flex, edgeDeg * edgeRamp);
    if (edgeRamp < 1e-6) {
      r.activeEdge = 'flat';
      r.motion.target.edge = 'flat';
      r.motion.target.boardRollDeg = 0;
      r.motion.board.identity();
      r.motion.pivot.set(0, 0, 0);
      r.motion.boardPosition.set(0, 0, 0);
    } else r.activeEdge = v.edge;
    const steerDir = fullStop
      ? side * Math.sin(Math.PI * stopProgress)
      : side * Math.sin(2 * Math.PI * checkWindow) * (inCheck ? 1 : 0);
    steer(r, steerDir * a, checkWindow, 'authored-speed-check-steering', 0.16);
    r.motion.model.pelvisOffset.y -= 0.055 * checkPulse * a;
    const maxYawDeg = fullStop ? 82 : 46,
      yawExcursionDeg = side * maxYawDeg * checkPulse * a;
    const pathDeflectRad =
      side *
      rad(fullStop ? 76 : 16) *
      (fullStop ? stopProgress : Math.sin(Math.PI * checkWindow) ** 2);
    const pathHeadingAt = (t) => {
      const cw = clamp((t - checkStart) / (checkEnd - checkStart), 0, 1);
      const sp = smooth(clamp((t - checkStart) / (0.72 - checkStart), 0, 1));
      return (
        Math.PI / 2 + side * rad(fullStop ? 76 : 16) * (fullStop ? sp : Math.sin(Math.PI * cw) ** 2)
      );
    };
    const speedFactorAt = (t) => {
      if (fullStop) return 1 - smooth(clamp((t - 0.46) / (0.74 - 0.46), 0, 1));
      const cw = clamp((t - checkStart) / (checkEnd - checkStart), 0, 1);
      return 1 - 0.42 * Math.sin(Math.PI * cw) ** 2;
    };
    const integrateCheck = (end) => {
      let x = 0,
        z = 0,
        t0 = 0;
      for (const boundary of [checkStart, checkPeak, 0.74, checkEnd, 1]) {
        const b = Math.min(end, boundary);
        if (b > t0) {
          const mid = (t0 + b) / 2,
            half = (b - t0) / 2;
          for (const [node, weight] of GAUSS)
            for (const sign of [-1, 1]) {
              const sample = mid + sign * half * node,
                h = pathHeadingAt(sample),
                spd = 9 * speedFactorAt(sample);
              x += half * weight * spd * Math.sin(h);
              z += half * weight * spd * Math.cos(h);
            }
        }
        if (end <= boundary) break;
        t0 = boundary;
      }
      return { x, y: 0, z };
    };
    const cycleSpan = integrateCheck(1),
      local = integrateCheck(u);
    const pathHeading = Math.PI / 2 + pathDeflectRad,
      stopped = fullStop && u >= 0.74;
    r.position = { x: index * cycleSpan.x + local.x, y: 0, z: index * cycleSpan.z + local.z };
    r.headingRad = Math.PI / 2 + rad(yawExcursionDeg);
    r.travelDirection = stopped
      ? { x: 0, y: 0, z: 0 }
      : unit(Math.sin(pathHeading), Math.cos(pathHeading));
    r.motion.target.boardPathYawDifferenceDeg = deg(r.headingRad - pathHeading);
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    const stage =
      u < checkStart
        ? 'Fall-line travel'
        : fullStop
          ? u < 0.74
            ? `Full stop comparison · set ${v.edge} edge`
            : 'Full stop held across fall line'
          : u <= checkPeak
            ? `Speed check · ${v.edge} edge & flex pulse`
            : u <= checkEnd
              ? 'Release check · return to travel line'
              : 'Resume fall-line travel';
    return finish(
      r,
      v,
      code,
      'speed-check',
      stage,
      fullStop
        ? 'Comparison mode: turn completely across the fall line into a full stop.'
        : 'Make a brief across-fall-line edge check with lower-joint flexion, then return to the travel line.',
      {
        drillMode: fullStop ? 'stop' : 'check',
        workingEdge: v.edge,
        cycleIndex: index,
        checkPhase: u,
        checkPulse,
        returnPulse,
        yawExcursionDeg: Math.abs(yawExcursionDeg),
        signedYawExcursionDeg: yawExcursionDeg,
        boardPathYawDifferenceDeg: r.motion.target.boardPathYawDifferenceDeg,
        stopped,
        returnToTravel: !fullStop && u >= checkPeak,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B34') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const r = base({
      family: 'linked',
      variant: 'lower-body',
      rotation: 'lower-body',
      cycles: 3,
      turnStyle: 'sliding',
      pathWidthM: 2.3,
    });
    const edgeBuild =
      smooth(u / 0.24) * (1 + 0.28 * smooth((u - 0.42) / 0.36)) * (1 - smooth((u - 0.9) / 0.1));
    const sprayWindow = u >= 0.42 && u <= 0.92 ? Math.sin((Math.PI * (u - 0.42)) / 0.5) ** 2 : 0;
    const sprayStrength = sprayWindow * a,
      spraySide = side > 0 ? 'right' : 'left';
    const flex = 0.24 + 0.38 * Math.sin(Math.PI * u) ** 2 + 0.12 * sprayWindow;
    const pose = contactPose(v, edge, flex * a, Math.min(34, edgeDeg * edgeBuild));
    r.motion = pose.motion;
    r.activeEdge = edge;
    steer(
      r,
      side * (0.45 + 0.55 * sprayWindow) * Math.sin(Math.PI * u) * a,
      u,
      'authored-spray-trees-lower-body-steering',
      0.18,
    );
    const outwardYaw = r.headingRad - (side * Math.PI) / 2;
    const sprayVector = unit(Math.sin(outwardYaw), Math.cos(outwardYaw));
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage =
      u < 0.42
        ? `Initiate ${edge}-edge turn`
        : u <= 0.9
          ? `Build ${edge} edge · spray toward ${spraySide} trees`
          : 'Release into next turn';
    return finish(
      r,
      v,
      code,
      'spray-trees',
      stage,
      'Build edge angle and steer through turn completion to direct spray outward toward the trees.',
      {
        turnIndex: index,
        turnPhase: u,
        workingEdge: edge,
        sprayStrength,
        spraySide,
        spraySign: side,
        sprayVector,
        edgeBuildEnvelope: edgeBuild,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B35') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const earlyRamp =
      smooth(u / 0.18) * (1 - 0.15 * smooth((u - 0.55) / 0.3)) * (1 - smooth((u - 0.88) / 0.12));
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 3,
      turnStyle: 'carve',
      pathWidthM: 2.6,
    });
    const pose = contactPose(
      v,
      edge,
      0.32 + 0.28 * Math.sin(Math.PI * u) ** 2,
      edgeDeg * earlyRamp,
    );
    r.motion = pose.motion;
    r.activeEdge = edge;
    const sponsorTargets = Array.from({ length: 6 }, (_, i) => ({
      x: 3 * (i + 0.32),
      z: (i % 2 === 0 ? 1 : -1) * 3.35,
      side: i % 2 === 0 ? 1 : -1,
      turnIndex: i,
    }));
    const activeTarget = sponsorTargets[index];
    const showWindow = u >= 0.1 && u <= 0.52;
    const stage =
      u < 0.1
        ? 'Roll onto new edge'
        : u <= 0.52
          ? 'Show base to side-of-run sponsor target'
          : u < 0.88
            ? 'Hold carved arc past fall line'
            : 'Release toward next turn';
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    return finish(
      r,
      v,
      code,
      'sponsor-turns',
      stage,
      'Establish a high edge angle early so the board base faces the side-of-run panel in the first half of the turn.',
      {
        sponsorTargets,
        activeTargetIndex: index,
        activeTarget,
        showingBase: showWindow,
        earlyEdgePhase: u,
        fallLinePhase: 0.5,
        targetBaseRollDeg: edgeDeg * earlyRamp,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B36') {
    const { index, u } = split(p, 2);
    const uphillEdge = v.edge,
      downhillEdge = uphillEdge === 'heel' ? 'toe' : 'heel';
    const upSide = edgeSide(v.stance, uphillEdge),
      downSide = -upSide;
    const zSign = index % 2 === 0 ? 1 : -1;
    const inUphill = u < 0.52,
      inFlat = u >= 0.52 && u < 0.68;
    const signedEdge = inUphill
      ? upSide * (1 - smooth((u - 0.42) / 0.12))
      : inFlat
        ? upSide * (1 - smooth((u - 0.52) / 0.08)) - downSide * smooth((u - 0.6) / 0.08)
        : downSide * smooth((u - 0.62) / 0.14);
    const activeSide = Math.abs(signedEdge) < 0.08 ? 0 : signedEdge >= 0 ? 1 : -1;
    const currentEdge = activeSide === 0 ? 'flat' : namedEdge(v.stance, activeSide);
    const rollAmount = Math.abs(signedEdge) * edgeDeg;
    const flex =
      0.24 + 0.22 * Math.exp(-(((u - 0.6) / 0.12) ** 2)) + 0.14 * smooth((u - 0.68) / 0.25);
    const r =
      activeSide === 0 ? flatPose(v, flex * a) : contactPose(v, currentEdge, flex * a, rollAmount);
    const arcU = clamp((u - 0.6) / 0.4, 0, 1),
      arcSweep = smooth(arcU);
    const baseHeading = zSign > 0 ? 0.16 : Math.PI - 0.16;
    const heading = baseHeading + zSign * 0.72 * arcSweep * arcSweep;
    const xStart = index * 5.4,
      xTraverse = (1.5 * Math.min(u, 0.6)) / 0.6,
      xArc = 3.9 * arcSweep * arcSweep;
    const zTraverse = zSign * (7.2 * u - 1.35 * arcSweep * arcSweep);
    const dx = u < 0.6 ? 2.5 : 2.5 + 14 * arcSweep,
      dz = zSign * (7.2 - 4.2 * arcSweep);
    r.position = { x: xStart + xTraverse + xArc, y: 0, z: zTraverse };
    r.headingRad = heading;
    r.travelDirection = unit(dx, dz);
    r.activeEdge = currentEdge;
    r.motion.target.edge = currentEdge;
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    const stage = inUphill
      ? `Traverse across slope · uphill (${uphillEdge}) edge`
      : inFlat
        ? 'Roll smoothly through flat base'
        : `Commit to new downhill (${downhillEdge}) edge · arc into turn`;
    return finish(
      r,
      v,
      code,
      'inverse-traverse',
      stage,
      'Establish the new downhill edge while still travelling across the slope before entering the fall line.',
      {
        uphillEdge,
        downhillEdge,
        activeEdgeState: inUphill ? 'uphill' : inFlat ? 'flat' : 'downhill',
        transitionPhase: u,
        flatWindow: [0.52, 0.68],
        downhillCommitPhase: 0.68,
        signedEdgeRatio: signedEdge / Math.max(1, Math.abs(upSide)),
        traverseDirection: zSign > 0 ? 'right' : 'left',
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B37') {
    const quick = values.drillVariant !== 'gradual';
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1;
    const ratio = slapBaseEdgeRatio(u, quick),
      signedRatio = side * ratio;
    const activeSide = Math.abs(signedRatio) < 1e-9 ? 0 : Math.sign(signedRatio);
    const currentEdge = activeSide === 0 ? 'flat' : namedEdge(v.stance, activeSide);
    const rollMag = Math.abs(ratio) * edgeDeg,
      releaseStart = quick ? 0.68 : 0.5;
    const release = clamp((u - releaseStart) / (1 - releaseStart), 0, 1),
      snapPulse = Math.sin(Math.PI * release) ** 2 * (quick ? 1 : 0.35);
    const inTransitionWindow = u > releaseStart,
      flex = 0.3 + 0.16 * ratio * ratio + 0.06 * snapPulse;
    const r = base({
      family: 'linked',
      variant: 'medium',
      cycles: 3,
      turnStyle: 'sliding',
      pathWidthM: 2.0,
    });
    const flat = flatPose(v, 0.3 * a),
      pose = activeSide === 0 ? flat : contactPose(v, currentEdge, flex * a, rollMag);
    const sidePose = pose.motion.pose.clone(),
      sideOffset = pose.motion.model.pelvisOffset.clone(),
      sidePelvis = pose.motion.model.pelvisQuaternion.clone(),
      bodyWeight = ratio * ratio;
    r.motion = pose.motion;
    r.motion.pose.copy(flat.motion.pose).slerp(sidePose, bodyWeight);
    r.motion.model.pelvisOffset.copy(flat.motion.model.pelvisOffset).lerp(sideOffset, bodyWeight);
    r.motion.model.pelvisQuaternion
      .copy(flat.motion.model.pelvisQuaternion)
      .slerp(sidePelvis, bodyWeight);
    if (activeSide !== 0) setRoll(r, v, activeSide, rollMag);
    r.activeEdge = currentEdge;
    r.motion.target.edge = currentEdge;
    steer(
      r,
      signedRatio * (0.28 + 0.4 * snapPulse) * a,
      u,
      'authored-slap-base-ankle-edge-change',
      0.12,
    );
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage =
      activeSide === 0
        ? 'Through flat · keep the rhythm'
        : inTransitionWindow
          ? quick
            ? 'Lower the edge quickly into the snow'
            : 'Lower smoothly toward flat'
          : `Build ${currentEdge} edge · keep moving`;
    return finish(
      r,
      v,
      code,
      'slap-base',
      stage,
      quick
        ? 'Build the edge, lower it briskly, then flow through flat into the opposite swing. Keep the legs and body moving.'
        : 'Roll continuously from heel to toe through a rounded, even rhythm.',
      {
        drillMode: quick ? 'quick' : 'gradual',
        turnIndex: index,
        turnPhase: u,
        workingEdge: currentEdge,
        signedTiltDeg: signedRatio * edgeDeg,
        transitionCenterPhase: (releaseStart + 1) / 2,
        transitionWindowHalf: (1 - releaseStart) / 2,
        releaseStartPhase: releaseStart,
        inTransitionWindow,
        ankleSnapPulse: snapPulse,
        signedEdgeRatio: signedRatio,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B38') {
    const { index, u } = split(p, 4),
      side = index % 2 === 0 ? 1 : -1;
    const heightCm = clamp(values.dolphinHeightCm, 0, 60, 25),
      loadPercent = clamp(values.dolphinLoadPercent, 0, 200, 100);
    const kneeDelayPercent = clamp(values.dolphinKneeDelayPercent, 0, 25, 10),
      delay = kneeDelayPercent / 100;
    const h = dolphinTurnEnvelope(u, loadPercent),
      signedRatio = side * Math.sin(Math.PI * u);
    const frontFlex = dolphinTurnEnvelope(mod(u + delay / 2, 1), loadPercent).flex;
    const rearFlex = dolphinTurnEnvelope(mod(u - delay / 2, 1), loadPercent).flex;
    // Ease toward the pelvis limit at high load/offset rather than letting the
    // leg solver abruptly shorten the requested pose at its joint boundary.
    const flexDifference = frontFlex - rearFlex,
      kneeTimingPitch = rad(12 * Math.tanh((32 * flexDifference) / 12)) * a;
    const currentEdge = Math.abs(signedRatio) < 1e-9 ? 'flat' : namedEdge(v.stance, side);
    const fromEdge = namedEdge(v.stance, side),
      toEdge = namedEdge(v.stance, -side);
    const lift = (heightCm / 100) * h.arch,
      airborne = h.airborne && heightCm > 0;
    const pitchDeg = 1.4 * h.pitchDeg * a,
      pitchRad = -rad(pitchDeg),
      rollRad = -signedRatio * rad(edgeDeg);
    const r = base({
      family: 'linked',
      variant: 'short',
      cycles: 2,
      turnStyle: 'sliding',
      pathWidthM: 1.85,
    });
    // Use one centred body reference on both edges, avoiding a heel/toe pose
    // switch in flight. The legs do the large movement under a quieter torso.
    r.motion = flatPose(v, 0.2 * a).motion;
    if (currentEdge !== 'flat') setRoll(r, v, side, Math.abs(signedRatio) * edgeDeg);
    r.activeEdge = currentEdge;
    r.motion.target.edge = currentEdge;
    r.motion.target.boardRollDeg = deg(rollRad);
    r.motion.board.premultiply(Q(AXLE, pitchRad));
    const low = Math.min(
      ...[-v.halfWidthM, v.halfWidthM].flatMap((x) =>
        [-0.88, 0.88].map((z) => new THREE.Vector3(x, 0, z).applyQuaternion(r.motion.board).y),
      ),
    );
    r.motion.boardPosition.y = -low + lift;
    r.motion.model.pelvisOffset.y = 0.035 - 0.27 * h.flex * a;
    r.motion.model.pelvisOffset.x = (v.stance === 'goofy' ? -1 : 1) * (0.015 + 0.14 * h.flex) * a;
    r.motion.model.pelvisOffset.z =
      (-0.02 * pitchDeg) / 14 - 0.025 * h.compression * a + (0.04 * deg(kneeTimingPitch)) / 32;
    r.motion.pose.premultiply(Q(NOSE, -0.65 * rollRad)).premultiply(Q(AXLE, -0.85 * pitchRad));
    // Tilt the pelvis beneath the quiet chest so the existing fixed-boot leg
    // solve gives the front knee a head start, rather than moving either boot.
    r.motion.model.pelvisQuaternion
      .premultiply(Q(NOSE, -0.45 * rollRad))
      .premultiply(Q(AXLE, -0.85 * pitchRad + kneeTimingPitch));
    steer(
      r,
      signedRatio * (0.32 + 0.38 * h.compression) * a,
      u,
      'authored-dolphin-turn-redirect',
      0.12,
    );
    const contact = airborne
      ? 'air'
      : pitchDeg > 1e-6
        ? 'tail'
        : pitchDeg < -1e-6
          ? 'nose'
          : 'snow';
    r.motion.target.boardPitchDeg = pitchDeg;
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 2, turnIndex: index, turnPhase: u };
    const stage =
      h.energyPhase === 'flight'
        ? 'Retract the knees · change edges in the air'
        : h.energyPhase === 'load'
          ? `Lead foot absorbs → load the ${fromEdge} edge`
          : `Rear foot extends → pop toward ${toEdge}`;
    return finish(
      r,
      v,
      code,
      'dolphin-turns',
      stage,
      'Front knee flexes, then extends while the rear knee is still flexing. Follow through the rear foot into the pop and keep the rhythm flowing back into the next landing.',
      {
        airborne,
        contact,
        liftM: lift,
        boardPitchDeg: pitchDeg,
        pitchDeg,
        energyPhase: h.energyPhase,
        flexAmount: h.flex,
        bendEnvelope: h.bendEnvelope * a,
        twistEnvelope: h.bendEnvelope * a,
        dolphinHeightCm: heightCm,
        dolphinLoadPercent: loadPercent,
        dolphinKneeDelayPercent: kneeDelayPercent,
        frontFlexCue: frontFlex,
        rearFlexCue: rearFlex,
        kneeTimingPelvisPitchDeg: deg(kneeTimingPitch),
        landingFoot: v.stance === 'goofy' ? 'Right' : 'Left',
        takeoffFoot: v.stance === 'goofy' ? 'Left' : 'Right',
        tailLoadEnvelope: h.compression,
        noseLandEnvelope: u >= 0.2 && u < 0.4 ? 1 - smooth((u - 0.2) / 0.2) : 0,
        archEnvelope: h.arch,
        fromEdge,
        toEdge,
        workingEdge: currentEdge,
        turnIndex: index,
        turnPhase: u,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B39') {
    const { index, u } = split(p, 4),
      activeSide = index % 2 === 0 ? 'toe' : 'heel',
      side = edgeSide(v.stance, activeSide);
    const projectEnv = u >= 0.14 && u < 0.54 ? Math.sin((Math.PI * (u - 0.14)) / 0.4) ** 2 : 0;
    const retractionPulse = u >= 0.46 && u < 0.86 ? Math.sin((Math.PI * (u - 0.46)) / 0.4) ** 2 : 0;
    const edgeEnv = clamp(0.85 * projectEnv + 0.55 * retractionPulse, 0, 1);
    const flex = clamp(0.26 + 0.14 * projectEnv + 0.42 * retractionPulse, 0.24, 0.72);
    const r =
      edgeEnv > 0.04
        ? contactPose(v, activeSide, flex * a, edgeDeg * edgeEnv)
        : flatPose(v, flex * a);
    r.position = { x: 0, y: 0, z: 0 };
    r.headingRad = 0;
    r.travelDirection = { x: 0, y: 0, z: 0 };
    if (edgeEnv > 0.04) setRoll(r, v, side, edgeDeg * edgeEnv);
    else {
      r.activeEdge = 'flat';
      r.motion.target.edge = 'flat';
      r.motion.target.boardRollDeg = 0;
    }
    const boardPullM = 0.042 * retractionPulse * a;
    r.motion.boardPosition.y += boardPullM;
    r.motion.model.pelvisOffset.y -= 0.024 * retractionPulse * a;
    r.motion.model.pelvisOffset.x = clamp(
      r.motion.model.pelvisOffset.x + side * 0.022 * projectEnv * a,
      -0.08,
      0.08,
    );
    r.sequence = {
      cycles: 2,
      cycleIndex: Math.floor(index / 2),
      cyclePhase: u,
      halfCycleIndex: index,
    };
    const stage =
      u < 0.14
        ? `Stationary one-foot setup · prepare ${activeSide} side`
        : u < 0.5
          ? `Project hips & knees over ${activeSide} edge`
          : u < 0.86
            ? `Down-unweight · retract legs & pull board up (${activeSide})`
            : 'Reset balanced stance over board';
    return finish(
      r,
      v,
      code,
      'static-down',
      stage,
      'Project over the working edge, then rapidly retract the legs to pull the board up toward the body centre.',
      {
        boardStationary: true,
        supportMode: 'one-foot-rehearsal',
        activeSide,
        workingEdge: edgeEnv > 0.04 ? activeSide : 'flat',
        retractionPulse,
        projectionEnvelope: projectEnv,
        boardPullM,
        bodyCenterHeightM: 0.88 - (0.06 * projectEnv + 0.14 * retractionPulse) * a,
        boardHeightM: boardPullM,
        strappedFoot: v.stance === 'goofy' ? 'right-front' : 'left-front',
        supportFoot: v.stance === 'goofy' ? 'left-free' : 'right-free',
        cyclePhase: u,
      },
    );
  }
  if (code === 'B40') {
    const { index, u } = split(p, 2),
      supportEnd = index === 0 ? 'nose' : 'tail',
      liftedEnd = supportEnd === 'nose' ? 'tail' : 'nose';
    const endSign = supportEnd === 'nose' ? 1 : -1,
      pivotZ = 0.88 * endSign,
      rotational = values.drillVariant === 'rotational';
    const pressEnv = smooth((u - 0.08) / 0.2) * (1 - smooth((u - 0.74) / 0.18));
    const flex = 0.24 + 0.52 * pressEnv;
    const r = flatPose(v, flex * a),
      pitch = endSign * rad(11) * pressEnv * a;
    r.motion.board.copy(Q(AXLE, pitch));
    r.motion.pivot.set(0, 0, pivotZ);
    r.motion.boardPosition
      .copy(r.motion.pivot)
      .sub(r.motion.pivot.clone().applyQuaternion(r.motion.board));
    const hipShiftM = endSign * 0.052 * pressEnv * a;
    r.motion.model.pelvisOffset.z += hipShiftM;
    r.motion.pose.premultiply(Q(AXLE, -endSign * rad(14) * pressEnv * a));
    r.motion.model.pelvisQuaternion.premultiply(Q(AXLE, endSign * rad(5) * pressEnv * a));
    const rotWave = rotational
      ? Math.sin(2 * Math.PI * clamp((u - 0.2) / 0.56, 0, 1)) * pressEnv
      : 0;
    const yawRad = endSign * rad(32) * rotWave * a;
    r.headingRad = yawRad;
    if (rotational) r.motion.pose.premultiply(Q(UP, endSign * rad(10) * rotWave * a));
    r.motion.target.boardPitchDeg = deg(pitch);
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    const activePress = pressEnv > 0.12,
      contact = activePress ? supportEnd : 'snow';
    const hipShiftNorm = endSign * 0.78 * pressEnv * a,
      comShiftNorm = endSign * 0.46 * pressEnv * a;
    const stage =
      u < 0.08
        ? 'Centred flatland stance'
        : u < 0.28
          ? `Deep crouch · shift hips over ${supportEnd}`
          : u <= 0.74
            ? rotational
              ? `Hold ${supportEnd} press · controlled rotation`
              : `Hold ${supportEnd} press · torso counterbalance`
            : 'Return to centred flatland stance';
    return finish(
      r,
      v,
      code,
      'butter-yoga',
      stage,
      'Sink into a deep crouch so the hips move over the support end while the torso counterbalances.',
      {
        boardStationary: true,
        contact,
        supportEnd,
        liftedEnd,
        pressEnvelope: pressEnv,
        bendEnvelope: pressEnv * a,
        boardPitchDeg: deg(pitch),
        hipShiftM,
        hipShiftNorm,
        comShiftNorm,
        drillMode: rotational ? 'rotational' : 'press',
        rotationDeg: deg(yawRad),
      },
    );
  }
  if (code === 'B41') {
    const { index, u } = split(p, 2),
      supportEnd = index === 0 ? 'nose' : 'tail',
      liftedEnd = supportEnd === 'nose' ? 'tail' : 'nose';
    const endSign = supportEnd === 'nose' ? 1 : -1,
      pivotZ = 0.88 * endSign,
      butter = values.drillVariant === 'butter';
    const pressEnv = smooth((u - 0.12) / 0.18) * (1 - smooth((u - 0.74) / 0.16));
    const flex = 0.26 + 0.38 * pressEnv;
    const r = flatPose(v, flex * a),
      pitch = endSign * rad(9.5) * pressEnv * a;
    r.motion.board.copy(Q(AXLE, pitch));
    r.motion.pivot.set(0, 0, pivotZ);
    r.motion.boardPosition
      .copy(r.motion.pivot)
      .sub(r.motion.pivot.clone().applyQuaternion(r.motion.board));
    const hipShiftM = endSign * 0.048 * pressEnv * a;
    r.motion.model.pelvisOffset.z += hipShiftM;
    r.motion.pose.premultiply(Q(AXLE, -endSign * rad(10) * pressEnv * a));
    r.motion.model.pelvisQuaternion.premultiply(Q(AXLE, endSign * rad(4) * pressEnv * a));
    const spinProgress = butter ? index + smooth(clamp((u - 0.16) / 0.56, 0, 1)) : 0;
    const heading = Math.PI / 2 + Math.PI * spinProgress;
    const zWave = 0.32 * Math.sin(2 * Math.PI * p),
      dz = butter ? 0.32 * 2 * Math.PI * Math.cos(2 * Math.PI * p) : 0;
    r.position = { x: 16 * p, y: 0, z: butter ? zWave : 0 };
    r.headingRad = heading;
    r.travelDirection = unit(16, dz);
    r.motion.target.boardPitchDeg = deg(pitch);
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 2, cycleIndex: index, cyclePhase: u };
    const activePress = pressEnv > 0.12,
      contact = activePress ? supportEnd : 'snow';
    const hipShiftNorm = endSign * 0.7 * pressEnv * a,
      comShiftNorm = endSign * 0.44 * pressEnv * a;
    const stage = !activePress
      ? 'Centred flat-base slide transition'
      : butter
        ? `Sliding ${supportEnd} press · 180° butter`
        : `Sliding ${supportEnd} press`;
    return finish(
      r,
      v,
      code,
      'sliding-press',
      stage,
      butter
        ? 'Slide on one end while blending a smooth 180° flatland butter through the press.'
        : 'Carry nose and tail press balance into a moving flatland slide, transitioning cleanly through flat base.',
      {
        contact,
        supportEnd: activePress ? supportEnd : 'full',
        targetEnd: supportEnd,
        liftedEnd: activePress ? liftedEnd : null,
        pressEnvelope: pressEnv,
        bendEnvelope: pressEnv * a,
        boardPitchDeg: deg(pitch),
        hipShiftM,
        hipShiftNorm,
        comShiftNorm,
        drillMode: butter ? 'butter' : 'press',
        butterYawDeg: deg(Math.PI * spinProgress),
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B42') {
    const x = 18 * p,
      crestX = 7.5,
      rollerSpan = 2.35;
    const rollerH = (px) => 0.28 * Math.exp(-(((px - crestX) / rollerSpan) ** 2));
    const rollerSlope = (px) => rollerH(px) * ((-2 * (px - crestX)) / (rollerSpan * rollerSpan));
    const airWindow = p > 0.42 && p < 0.66,
      t = airWindow ? (p - 0.42) / 0.24 : 0,
      arch = airWindow ? Math.sin(Math.PI * t) : 0;
    const lift = 0.24 * arch * v.amplitude,
      airborne = airWindow && lift > 1e-4;
    const flex =
      p < 0.3
        ? 0.3 + 0.24 * smooth((p - 0.12) / 0.18)
        : p <= 0.42
          ? 0.54 - 0.34 * smooth((p - 0.3) / 0.12)
          : airborne
            ? 0.2 + 0.42 * arch
            : p < 0.82
              ? 0.2 + 0.5 * smooth((p - 0.66) / 0.16)
              : 0.7 - 0.4 * smooth((p - 0.82) / 0.18);
    const r = flatPose(v, flex * a);
    const slopePitch = -Math.atan(rollerSlope(x)),
      pitch = airborne ? slopePitch * (1 - 0.75 * arch) : slopePitch;
    r.motion.board.copy(Q(AXLE, pitch));
    r.motion.boardPosition.set(0, 0, 0);
    const yaw = Q(UP, Math.PI / 2),
      samples = [];
    let support = -Infinity;
    for (let i = 0; i <= 64; i++)
      for (const bx of [-v.halfWidthM, v.halfWidthM]) {
        const point = new THREE.Vector3(bx, 0, -0.88 + (1.76 * i) / 64)
          .applyQuaternion(r.motion.board)
          .applyQuaternion(yaw);
        const required = rollerH(x + point.x) - point.y;
        support = Math.max(support, required);
        samples.push(point);
      }
    r.position = { x, y: support + lift, z: 0 };
    r.headingRad = Math.PI / 2;
    r.travelDirection = { x: 1, y: 0, z: 0 };
    r.activeEdge = 'flat';
    r.motion.pose.premultiply(Q(AXLE, -pitch * 0.7));
    r.motion.model.pelvisQuaternion.premultiply(Q(AXLE, -pitch * 0.7));
    const profile = Array.from({ length: 161 }, (_, i) => {
      const px = -1.25 + (20.5 * i) / 160;
      return { x: px, y: rollerH(px), z: 0 };
    });
    const contacts = airborne
      ? []
      : samples
          .filter((point) => Math.abs(support + point.y - rollerH(x + point.x)) < 0.0003)
          .map((point) => ({ x: x + point.x, y: support + point.y, z: point.z }));
    const phaseName =
      p < 0.3 ? 'APPROACH' : p <= 0.42 ? 'TAKE-OFF' : airborne ? 'FLIGHT' : 'LANDING';
    const stage =
      p < 0.3
        ? 'Approach roller · athletic centred stance'
        : p <= 0.42
          ? 'Crest take-off · two-foot extension'
          : airborne
            ? 'Straight air · retract legs over board'
            : p < 0.82
              ? 'Two-foot landing · soft joint absorption'
              : 'Ride out · return to balanced stance';
    r.motion.target.boardPitchDeg = deg(pitch);
    r.motion.target.terrainHeightM = rollerH(x);
    r.motion.target.contactReference = airborne
      ? 'authored-airborne-trajectory-over-roller'
      : 'authored-rigid-board-over-roller';
    return finish(
      r,
      v,
      code,
      'straight-air',
      stage,
      'Extend near the roller crest, retract slightly in flight, and absorb the two-foot landing on the transition.',
      {
        airborne,
        contact: airborne ? 'air' : 'snow',
        liftM: lift,
        phaseName,
        crestX,
        terrainProfile: profile,
        terrainHalfWidthM: 0.95,
        terrainCenterHeightM: rollerH(x),
        boardCenterHeightM: support + lift,
        boardPitchDeg: deg(pitch),
        supportContacts: contacts,
        twoFootLanding: p >= 0.66 && p < 0.82,
      },
    );
  }
  if (code === 'B43') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const mode = values.drillVariant === 'hip-holster' ? 'hip-holster' : 'lead-hand';
    const r = base({
      family: 'linked',
      variant: 'lower-body',
      rotation: 'lower-body',
      cycles: 3,
      turnStyle: 'sliding',
      pathWidthM: 2.0,
      shouldersLevelToSnow: true,
    });
    const edgeRamp = smooth(u / 0.22) * (1 - smooth((u - 0.86) / 0.14));
    const flex = 0.24 + 0.32 * Math.sin(Math.PI * u) ** 2;
    const pose = contactPose(v, edge, flex * a, edgeDeg * edgeRamp);
    r.motion = pose.motion;
    r.activeEdge = edge;
    const steerPulse = side * Math.sin(Math.PI * u) * a;
    steer(r, steerPulse, u, 'authored-switching-hands-lower-body-steering', 0.15);
    const quietYawDiffDeg = 2.5 * side * Math.sin(Math.PI * u) * (mode === 'hip-holster' ? 0.7 : 1);
    r.motion.pose.premultiply(Q(UP, rad(quietYawDiffDeg)));
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    const switchWindow = u < 0.18 || u > 0.82;
    const activeHandCue = switchWindow
      ? 'switch-at-transition'
      : edge === 'toe'
        ? 'front-hand-over-toe-edge'
        : 'lead-hand-aligned-over-nose';
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage = switchWindow
      ? `Transition ${index + 1} · switch hand cue (${mode})`
      : `Turn ${index + 1} (${edge} edge) · lower body steers, torso aligned`;
    return finish(
      r,
      v,
      code,
      'switching-hands',
      stage,
      'Steer with the knees and feet while keeping the shoulders aligned with the board through the hand-switch cue.',
      {
        drillMode: mode,
        turnIndex: index,
        turnPhase: u,
        workingEdge: edge,
        switchWindow,
        activeHandCue,
        torsoBoardYawDiffDeg: quietYawDiffDeg,
        lowerSteerDeg: 18 * steerPulse,
        shouldersLevelToSnow: true,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B44') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const mode = values.drillVariant === 'hips' ? 'hips' : 'folded';
    const r = base({
      family: 'linked',
      variant: 'carve',
      cycles: 3,
      turnStyle: 'carve',
      pathWidthM: 2.2,
      shouldersLevelToSnow: true,
    });
    const carveHold = smooth(u / 0.18) * (1 - smooth((u - 0.84) / 0.16));
    const flex = 0.24 + 0.28 * Math.sin(Math.PI * u) ** 2;
    const pose = contactPose(v, edge, flex * a, edgeDeg * carveHold);
    const quietTorso = flatPose(v, flex * a).motion.pose.clone();
    r.motion = pose.motion;
    setRoll(r, v, side, edgeDeg * carveHold);
    steer(
      r,
      side * 0.55 * Math.sin(Math.PI * u) * a,
      u,
      'authored-arms-restricted-lower-steering',
      0.12,
    );
    r.motion.pose.copy(quietTorso).premultiply(Q(NOSE, -rad(r.motion.target.boardRollDeg * 0.88)));
    delete r.motion.target.slidingTrackHalfLengthM;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage =
      u < 0.18 || u > 0.84
        ? `Transition · arms ${mode === 'hips' ? 'on hips' : 'folded'} & torso quiet`
        : `Carved ${edge} arc · quiet upper body, active lower joints`;
    return finish(
      r,
      v,
      code,
      'arms-restricted',
      stage,
      'Restrict arm swing so all edging and steering happen cleanly underneath a quiet upper body.',
      {
        armMode: mode,
        turnIndex: index,
        turnPhase: u,
        workingEdge: edge,
        upperBodyYawDiffDeg: 0,
        shoulderTiltDeg: 0,
        boardRollDeg: edgeDeg * carveHold,
        lowerJointSteerDeg: 10 * side * Math.sin(Math.PI * u) * a,
        shouldersLevelToSnow: true,
        trackStyle: 'pencil',
      },
    );
  }
  if (code === 'B45') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const switchOnly = values.drillVariant === 'switch-only';
    const isSwitch = switchOnly || p >= 0.5;
    const travelStance = isSwitch ? 'switch' : 'forward';
    const naturalLead = v.stance === 'goofy' ? 'right' : 'left';
    const leadFoot = isSwitch ? (naturalLead === 'left' ? 'right' : 'left') : naturalLead;
    const leadEnd = isSwitch ? 'tail' : 'nose';
    const r = base({
      family: 'linked',
      variant: 'lower-body',
      rotation: 'lower-body',
      cycles: 3,
      turnStyle: 'sliding',
      pathWidthM: 1.9,
    });
    const edgeRamp = smooth(u / 0.22) * (1 - smooth((u - 0.84) / 0.16));
    const flex = 0.25 + 0.3 * Math.sin(Math.PI * u) ** 2;
    const pose = contactPose(v, edge, flex * a, edgeDeg * edgeRamp);
    r.motion = pose.motion;
    r.activeEdge = edge;
    steer(
      r,
      (isSwitch ? -side : side) * 0.65 * Math.sin(Math.PI * u) * a,
      u,
      'authored-switch-balance-steering',
      0.16,
    );
    if (isSwitch) {
      r.headingRad = mod(r.headingRad + Math.PI, 2 * Math.PI);
    }
    const pathHeading = Math.atan2(r.travelDirection.x, r.travelDirection.z);
    r.motion.target.boardPathYawDifferenceDeg = deg(r.headingRad - pathHeading);
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const stage = `${travelStance === 'switch' ? 'Switch' : 'Forward'} turn ${index + 1} of 6 · ${leadEnd.toUpperCase()} lead (${leadFoot} foot)`;
    return finish(
      r,
      v,
      code,
      'switch-balance',
      stage,
      'Maintain centred balance and matched turn size when riding switch with the opposite foot leading.',
      {
        drillMode: switchOnly ? 'switch-only' : 'matched',
        travelStance,
        leadFoot,
        leadEnd,
        turnIndex: index,
        turnPhase: u,
        workingEdge: edge,
        pathWidthM: 1.9,
        matchedSymmetry: true,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B46') {
    const { index, u } = split(p, 4),
      dirSign = index % 2 === 0 ? 1 : -1;
    const inDrift = u < 0.68,
      driftU = inDrift ? u / 0.68 : 1,
      slipU = inDrift ? 0 : (u - 0.68) / 0.32;
    const driftPulse = inDrift ? Math.sin(Math.PI * driftU) : 0;
    const foreAftShift = 0.034 * dirSign * driftPulse * a;
    const edgeHold = edgeDeg * (0.88 + 0.12 * (1 - driftPulse));
    const flex = 0.24 + 0.14 * driftPulse + 0.08 * Math.sin(Math.PI * slipU);
    const r = contactPose(v, v.edge, flex * a, edgeHold);
    const baseSign = r.travelDirection.z || 1,
      baseHeading = r.headingRad;
    const zSpan = 3.6,
      zStart = dirSign > 0 ? -zSpan / 2 : zSpan / 2;
    const zLocal = zStart + dirSign * zSpan * smooth(driftU);
    const z = baseSign * zLocal;
    const xPass = 2.8,
      xLocal = inDrift ? 1.85 * smooth(driftU) : 1.85 + 0.95 * smooth(slipU);
    const x = index * xPass + xLocal;
    const dDrift = inDrift ? (6 * driftU * (1 - driftU)) / 0.68 : 0;
    const dSlip = inDrift ? 0 : (6 * slipU * (1 - slipU)) / 0.32;
    const dx = inDrift ? 1.85 * dDrift : 0.95 * dSlip,
      dz = inDrift ? baseSign * dirSign * zSpan * dDrift : 0;
    const yaw = baseSign * dirSign * rad(14) * driftPulse * a;
    r.position = { x, y: 0, z };
    r.headingRad = baseHeading + yaw;
    r.travelDirection = Math.hypot(dx, dz) > 1e-8 ? unit(dx, dz) : { x: 1, y: 0, z: 0 };
    r.activeEdge = v.edge;
    r.motion.target.edge = v.edge;
    r.motion.model.pelvisOffset.z = clamp(
      r.motion.model.pelvisOffset.z + foreAftShift,
      -0.04,
      0.04,
      0,
    );
    steer(r, dirSign * 0.35 * driftPulse * a, u, 'authored-pendulum-diagonal-control', 0.16);
    r.sequence = { cycles: 2, cycleIndex: Math.floor(index / 2), passIndex: index, passPhase: u };
    const stage = inDrift
      ? dirSign > 0
        ? `Forward diagonal drift · ${v.edge} edge`
        : `Reverse diagonal drift · ${v.edge} edge`
      : `Centred sideslip return · ${v.edge} edge`;
    return finish(
      r,
      v,
      code,
      'pendulum-leaf',
      stage,
      'Shift subtly toward the leading foot to start diagonal travel, then re-centre over both feet to return to a sideslip on the same uphill edge.',
      {
        workingEdge: v.edge,
        passIndex: index,
        passPhase: u,
        directionSign: dirSign,
        pendulumPhase: inDrift ? 'diagonal-drift' : 'centred-sideslip',
        foreAftOffsetM: foreAftShift,
        supportState: inDrift ? (dirSign > 0 ? 'fore' : 'aft') : 'centred',
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B47') {
    const skatePhase = p < 0.28 ? 'push-1' : p < 0.56 ? 'push-2' : 'glide';
    const freeFootState = p < 0.56 ? 'pushing' : 'on-deck-beside-binding';
    const pushU = p < 0.28 ? p / 0.28 : p < 0.56 ? (p - 0.28) / 0.28 : (p - 0.56) / 0.44;
    const pushPulse = p < 0.56 ? Math.sin(Math.PI * pushU) : 0;
    const flex = (p < 0.56 ? 0.24 + 0.28 * pushPulse : 0.26 - 0.04 * smooth(pushU)) * a;
    const r = flatPose(v, flex);
    const x = 10 * smooth(p);
    const dx = Math.max(0.2, 10 * 6 * p * (1 - p));
    r.position = { x, y: 0, z: 0 };
    r.headingRad = 0;
    r.travelDirection = unit(dx, 0);
    r.activeEdge = 'flat';
    r.motion.target.edge = 'flat';
    r.motion.model.pelvisOffset.z = clamp(
      r.motion.model.pelvisOffset.z + 0.026 * pushPulse * a,
      -0.04,
      0.04,
      0,
    );
    r.motion.pose.premultiply(Q(AXLE, rad(4) * pushPulse * a));
    const pushSide = v.stance === 'goofy' ? -1 : 1;
    const footsteps = [
      {
        x: 1.45,
        z: pushSide * 0.28,
        side: v.stance === 'goofy' ? 'left' : 'right',
        headingRad: 0,
        label: 'PUSH 1',
        phase: 0.14,
      },
      {
        x: 4.35,
        z: pushSide * 0.28,
        side: v.stance === 'goofy' ? 'left' : 'right',
        headingRad: 0,
        label: 'PUSH 2',
        phase: 0.42,
      },
    ];
    r.sequence = { cycles: 1, phase: p, stagePhase: pushU };
    const stage =
      skatePhase === 'push-1'
        ? 'Push 1 · skate beside board'
        : skatePhase === 'push-2'
          ? 'Push 2 · build flatland momentum'
          : 'Place rear foot beside binding · neutral glide';
    return finish(
      r,
      v,
      code,
      'push-glide',
      stage,
      'Make two smooth pushes with the free foot, then place it on the deck beside the rear binding for a balanced flat-base glide.',
      {
        skatePhase,
        freeFootState,
        stagePhase: pushU,
        pushPulse,
        footsteps,
        frontFootAttached: true,
        rearFootAttached: false,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B48') {
    const x = 12 * p,
      theta = 2 * Math.PI * p;
    const z = 1.4 * Math.sin(theta) * a;
    const dx = 12,
      dz = 1.4 * 2 * Math.PI * Math.cos(theta) * a;
    const heading = Math.atan2(dx, dz);
    const turnWave = Math.sin(theta) * a;
    const stepWave = Math.sin(12 * Math.PI * p);
    const flex = 0.22 + 0.08 * (stepWave * stepWave);
    const r = flatPose(v, flex);
    steer(r, turnWave, mod(2 * p, 1), 'authored-board-off-walking-turns', 0.35);
    const footYaw = rad(9) * turnWave;
    r.motion.model.authoredFootRotationDeltas = { Left: Q(UP, footYaw), Right: Q(UP, footYaw) };
    r.motion.pose.premultiply(Q(UP, rad(10) * turnWave));
    r.motion.boardPosition.y = -clamp(values.deckY, 0, 0.3, 0.025) - 0.006;
    r.position = { x, y: 0, z };
    r.headingRad = heading;
    r.travelDirection = unit(dx, dz);
    r.activeEdge = 'flat';
    r.motion.target.edge = 'flat';
    const footsteps = Array.from({ length: 12 }, (_, i) => {
      const fp = (i + 0.5) / 12,
        ft = 2 * Math.PI * fp;
      const fx = 12 * fp,
        fz = 1.4 * Math.sin(ft) * a;
      const fdz = 1.4 * 2 * Math.PI * Math.cos(ft) * a,
        fh = Math.atan2(12, fdz);
      const sideSign = i % 2 === 0 ? -1 : 1;
      return {
        x: fx - Math.cos(fh) * sideSign * 0.13,
        z: fz + Math.sin(fh) * sideSign * 0.13,
        side: i % 2 === 0 ? 'left' : 'right',
        headingRad: fh,
        stepIndex: i,
        phase: fp,
      };
    });
    const turnSide =
      turnWave >= 0
        ? v.stance === 'goofy'
          ? 'toe'
          : 'heel'
        : v.stance === 'goofy'
          ? 'heel'
          : 'toe';
    r.sequence = { cycles: 2, turnIndex: p < 0.5 ? 0 : 1, turnPhase: mod(2 * p, 1) };
    const stage =
      p < 0.5 ? `Walk ${turnSide}-turn arc · board off` : `Walk opposite turn arc · board off`;
    return finish(
      r,
      v,
      code,
      'walking-turns',
      stage,
      'With the snowboard off, walk through the toe and heel turn paths while rotating head, hips, knees and feet in the intended direction.',
      {
        boardOffWalking: true,
        boardOffAnalogy: true,
        bindingsRotate: false,
        footYawDeg: 9 * turnWave,
        ghostBoardHeadingRad: heading,
        footsteps,
        activeStepIndex: Math.min(11, Math.floor(p * 12)),
      },
    );
  }
  if (code === 'B49') {
    const { index, u } = split(p, 6),
      side = index % 2 === 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const boardUnder = values.drillVariant !== 'body-over-board';
    const r = base({
      family: 'linked',
      variant: 'lower-body',
      rotation: 'lower-body',
      cycles: 3,
      turnStyle: 'sliding',
      pathWidthM: 2.0,
    });
    const edgeRamp = Math.sin(Math.PI * u),
      flex = 0.28 + 0.26 * Math.sin(Math.PI * u) ** 2 + 0.1 * Math.cos(2 * Math.PI * u);
    const pose = contactPose(v, edge, flex * a, edgeDeg * edgeRamp),
      flat = flatPose(v, flex * a);
    pose.motion.pose.slerp(flat.motion.pose, 1 - edgeRamp);
    pose.motion.model.pelvisOffset.lerp(flat.motion.model.pelvisOffset, 1 - edgeRamp);
    pose.motion.model.pelvisQuaternion.slerp(flat.motion.model.pelvisQuaternion, 1 - edgeRamp);
    r.motion = pose.motion;
    r.activeEdge = edgeRamp > 0.08 ? edge : 'flat';
    const foreAftWave = Math.cos(2 * Math.PI * u) * a;
    const boardShiftM = boardUnder ? 0.14 * foreAftWave : 0.025 * foreAftWave;
    const bodyShiftM = boardUnder ? 0.02 * Math.sin(2 * Math.PI * u) * a : 0.13 * foreAftWave;
    const pelvisZDelta = clamp(
      boardUnder ? -0.038 * foreAftWave : 0.044 * foreAftWave,
      -0.048,
      0.048,
    );
    r.motion.model.pelvisOffset.z = clamp(
      r.motion.model.pelvisOffset.z + pelvisZDelta,
      -0.05,
      0.05,
    );
    const pitchCueRad = rad(boardUnder ? 2.2 : -4.5) * foreAftWave;
    r.motion.pose.premultiply(Q(AXLE, pitchCueRad));
    steer(r, side * Math.sin(Math.PI * u) * a, u, 'authored-fore-aft-board-body-steering', 0.16);
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 3, turnIndex: index, turnPhase: u };
    const phaseLabel =
      u < 0.25
        ? 'Entry · nose-ward shift'
        : u < 0.75
          ? 'Mid-arc · centred platform'
          : 'Transition · tail-ward draw';
    const stage = boardUnder
      ? `Board under quiet body · ${phaseLabel}`
      : `Body sways over board · ${phaseLabel}`;
    return finish(
      r,
      v,
      code,
      'fore-aft-traces',
      stage,
      boardUnder
        ? 'Keep the upper body quiet along the snow path while the legs shift the board fore and aft underneath.'
        : 'Comparison mode: the upper body sways fore and aft over the board reference.',
      {
        coordinationMode: boardUnder ? 'board-under-body' : 'body-over-board',
        boardShiftM,
        bodyShiftM,
        pelvisOffsetZ: r.motion.model.pelvisOffset.z,
        turnIndex: index,
        turnPhase: u,
        workingEdge: r.activeEdge,
        trackStyle: 'sliding',
      },
    );
  }
  if (code === 'B50') {
    const { index, u } = split(p, 8),
      pedal = values.drillVariant !== 'simultaneous';
    const twistInputDeg =
      values.boardFlexEnabled === false
        ? 0
        : clamp(values.boardTwistInputDeg ?? values.feedback?.boardTwistDeg, -20, 20, 20);
    const input = pedallingFootInputs(p, pedal, edgeDeg, twistInputDeg * a),
      { leadWave, rearWave, midWave } = input;
    const side = midWave >= 0 ? 1 : -1,
      edge = namedEdge(v.stance, side);
    const r = base({
      family: 'linked',
      variant: 'short',
      turnSize: 'short',
      cycles: 4,
      heelUpright: values.heelUpright ?? 0.85,
      shortToeFlex: true,
      pathWidthM: 0.9,
    });
    const flex = 0.3 + 0.24 * (1 - midWave * midWave) + 0.12 * (leadWave - rearWave) ** 2;
    const rollAmt = edgeDeg * Math.abs(midWave);
    const pose = contactPose(v, edge, flex * a, rollAmt),
      flat = flatPose(v, flex * a),
      blend = Math.abs(midWave);
    pose.motion.pose.slerp(flat.motion.pose, 1 - blend);
    pose.motion.model.pelvisOffset.lerp(flat.motion.model.pelvisOffset, 1 - blend);
    pose.motion.model.pelvisQuaternion.slerp(flat.motion.model.pelvisQuaternion, 1 - blend);
    r.motion = pose.motion;
    setRoll(r, v, side, rollAmt);
    if (blend < 1e-9) {
      r.activeEdge = 'flat';
      r.motion.target.edge = 'flat';
    }
    // B50 exaggerates the feet while keeping only 40% of the carried body
    // inclination. The board edge and lead/rear timing stay unchanged.
    const inclinationScale = clamp(values.inclinationScale, 0, 1, 0.4),
      quietAmount = 1 - inclinationScale;
    for (const q of [r.motion.pose, r.motion.model.pelvisQuaternion]) {
      const up = UP.clone().applyQuaternion(r.motion.board.clone().multiply(q));
      const bank = Math.atan2(-up.x, up.y);
      q.premultiply(Q(NOSE, -bank * quietAmount));
    }
    if (
      Array.isArray(values.neutralPelvis) &&
      values.neutralPelvis.length === 3 &&
      values.neutralPelvis.every(Number.isFinite)
    ) {
      const reference = new THREE.Vector3(...values.neutralPelvis),
        local = reference.clone().add(r.motion.model.pelvisOffset),
        carried = local.clone().applyQuaternion(r.motion.board).add(r.motion.boardPosition);
      carried.x = THREE.MathUtils.lerp(carried.x, local.x, quietAmount);
      r.motion.model.pelvisOffset.copy(
        carried
          .sub(r.motion.boardPosition)
          .applyQuaternion(r.motion.board.clone().invert())
          .sub(reference),
      );
    }
    r.motion.target.inclinationScale = inclinationScale;
    // The pelvis rocks beneath the unchanged chest target. The existing
    // fixed-binding leg solve turns that into alternating knee flexion.
    const kneeTimingPitchDeg = (8 * input.twistRatio * a * twistInputDeg) / 20;
    r.motion.model.pelvisQuaternion.premultiply(Q(AXLE, rad(kneeTimingPitchDeg)));
    const frontFootEdgeDeg = input.footEdgeRangeDeg * leadWave,
      rearFootEdgeDeg = input.footEdgeRangeDeg * rearWave;
    const torsionRatio = input.twistRatio * a,
      torsionTwistDeg = twistInputDeg * torsionRatio;
    steer(
      r,
      side * (0.12 + 0.16 * Math.abs(leadWave - rearWave)) * Math.sin(Math.PI * u) * a,
      u,
      'authored-pedalling-short-turn-steering',
      0.14,
    );
    r.motion.target.boardTwistDeg = torsionTwistDeg;
    r.motion.target.slidingTrackHalfLengthM = 0.88;
    r.sequence = { cycles: 4, turnIndex: index, turnPhase: u };
    const stage = pedal
      ? input.leadPress > 0.2 && input.leadPress > input.rearPress
        ? `Front ankle rolls toward ${namedEdge(v.stance, input.leadPressSide)} edge`
        : input.rearPress > 0.2
          ? `Rear ankle follows toward ${namedEdge(v.stance, input.rearPressSide)} edge`
          : Math.abs(input.twistRatio) < 0.35
            ? 'Ride the board’s lengthwise camber'
            : `Ease the twist · ${edge} turn`
      : `Simultaneous baseline · locked ${edge}-edge timing`;
    return finish(
      r,
      v,
      code,
      'pedalling-lanes',
      stage,
      pedal
        ? 'Lower the front edge first, then follow with the rear foot. Repeat front → rear on the next edge; keep the upper body quiet.'
        : 'Simultaneous baseline: front and rear feet tip onto the new edge at the same instant.',
      {
        pedalMode: pedal ? 'pedal' : 'simultaneous',
        turnSize: 'short',
        pathWidthM: 0.9,
        frontFootEdgeDeg,
        rearFootEdgeDeg,
        torsionTwistDeg,
        torsionRatio,
        inputEdgeDeg: edgeDeg,
        inputTwistDeg: twistInputDeg * a,
        bindingSectionU: input.bindingSectionU,
        bendEnvelope: Math.abs(midWave) * a,
        boardRollDeg: r.motion.target.boardRollDeg,
        kneeTimingPitchDeg,
        footRollInputs: {
          lead: input.leadPress * a,
          rear: input.rearPress * a,
          leadSide: input.leadPressSide,
          rearSide: input.rearPressSide,
          leadProgress: input.leadRollProgress,
          rearProgress: input.rearRollProgress,
        },
        phaseLeadPct: input.phaseLeadPct,
        turnIndex: index,
        turnPhase: u,
        workingEdge: r.activeEdge,
        trackStyle: 'sliding',
      },
    );
  }
}

const terrainHeight = (z) => 0.09 * (1 - Math.cos((2 * Math.PI * z) / 4.5));
function bumpTraverse(v, done) {
  const z = 14 * v.phase,
    crest = terrainHeight(z) / 0.18,
    active = v.drillVariant !== 'passive';
  const flex = 0.15 + (active ? 0.58 : 0.27) * crest,
    r = contactPose(
      v,
      v.edge,
      flex * Math.min(v.amplitude, 1),
      v.edgeAmplitudeDeg * Math.min(v.amplitude, 1),
    );
  const pitch = -Math.atan(0.09 * ((2 * Math.PI) / 4.5) * Math.sin((2 * Math.PI * z) / 4.5));
  r.motion.board.premultiply(Q(AXLE, pitch));
  r.motion.boardPosition.set(0, 0, 0);
  // A rigid board bridges a trough. Raise its centre to the highest required
  // support along its full underside; a centre-point sample would sink its ends.
  const samples = [];
  let support = -Infinity;
  for (let i = 0; i <= 64; i++)
    for (const x of [-v.halfWidthM, v.halfWidthM]) {
      const point = new THREE.Vector3(x, 0, -0.88 + (1.76 * i) / 64).applyQuaternion(
        r.motion.board,
      );
      const required = terrainHeight(z + point.z) - point.y;
      support = Math.max(support, required);
      samples.push(point);
    }
  r.position = { x: 0, y: support, z };
  r.headingRad = 0;
  r.travelDirection = { x: 0, y: 0, z: 1 };
  r.activeEdge = v.edge;
  // Active absorption retracts farther as the support rises; passive absorption
  // allows more terrain motion into the upper body. Neither represents forces.
  r.motion.model.pelvisOffset.y -= (active ? 0.2 : 0.08) * support;
  r.motion.pose.premultiply(Q(AXLE, -pitch));
  r.motion.model.pelvisQuaternion.premultiply(Q(AXLE, -pitch));
  const profile = Array.from({ length: 161 }, (_, i) => {
    const pz = -1.25 + (16.5 * i) / 160;
    return { x: 0, y: terrainHeight(pz), z: pz };
  });
  const contacts = samples
    .filter((point) => Math.abs(support + point.y - terrainHeight(z + point.z)) < 0.0003)
    .map((point) => ({ x: point.x, y: support + point.y, z: z + point.z }));
  r.motion.target.boardPitchDeg = deg(pitch);
  r.motion.target.terrainHeightM = terrainHeight(z);
  r.motion.target.contactReference = 'authored-rigid-board-over-rolling-snow';
  return done(
    r,
    v,
    'B20',
    'terrain',
    `${active ? 'Active' : 'Passive'} absorption · ${crest > 0.5 ? 'retract over crest' : 'extend into trough'}`,
    'Keep the board following the terrain while the lower joints absorb the rolling support.',
    {
      terrainProfile: profile,
      terrainHalfWidthM: 0.65,
      terrainCenterHeightM: terrainHeight(z),
      boardCenterHeightM: support,
      boardPitchDeg: deg(pitch),
      supportContacts: contacts,
      absorption: active ? 'active' : 'passive',
      retractionEnvelope: crest,
    },
  );
}

const bumpFieldHeight = (x) => 0.065 * (1 - Math.cos((2 * Math.PI * x) / 3));
function bumpLineChoices(v, done) {
  const p = v.phase,
    x = 18 * p,
    tops = v.drillVariant !== 'troughs',
    theta = 6 * Math.PI * p,
    a = Math.min(v.amplitude, 1);
  const z = tops ? 0.95 * Math.sin(theta) : 1.05 * Math.cos(theta);
  const dz = tops ? 0.95 * 6 * Math.PI * Math.cos(theta) : -1.05 * 6 * Math.PI * Math.sin(theta);
  const heading = Math.atan2(18, dz),
    crest = bumpFieldHeight(x) / 0.13,
    trough = 1 - crest;
  const wave = tops ? Math.sin(theta) : -Math.cos(theta),
    side = wave >= 0 ? 1 : -1,
    edge = namedEdge(v.stance, side);
  const edgeRoll =
    v.edgeAmplitudeDeg *
    a *
    (tops ? 0.35 + 0.55 * Math.abs(wave) : 0.3 + 0.7 * trough * Math.abs(wave));
  const flex = tops ? 0.2 + 0.42 * crest : 0.22 + 0.32 * crest + 0.12 * trough;
  const r = contactPose(v, edge, flex * a, edgeRoll),
    flat = flatPose(v, flex * a),
    blend = Math.abs(wave);
  r.motion.pose.slerp(flat.motion.pose, 1 - blend);
  r.motion.model.pelvisOffset.lerp(flat.motion.model.pelvisOffset, 1 - blend);
  r.motion.model.pelvisQuaternion.slerp(flat.motion.model.pelvisQuaternion, 1 - blend);
  if (tops)
    steer(r, side * crest * Math.abs(wave) * a, mod(3 * p, 1), 'authored-bump-top-pivot', 0.18);
  const dhdx = 0.065 * ((2 * Math.PI) / 3) * Math.sin((2 * Math.PI * x) / 3),
    pitch = -Math.atan(dhdx * Math.sin(heading));
  r.motion.board.premultiply(Q(AXLE, pitch));
  r.motion.boardPosition.set(0, 0, 0);
  const yaw = Q(UP, heading),
    samples = [];
  let support = -Infinity;
  for (let i = 0; i <= 64; i++)
    for (const bx of [-v.halfWidthM, v.halfWidthM]) {
      const point = new THREE.Vector3(bx, 0, -0.88 + (1.76 * i) / 64)
        .applyQuaternion(r.motion.board)
        .applyQuaternion(yaw);
      const required = bumpFieldHeight(x + point.x) - point.y;
      support = Math.max(support, required);
      samples.push(point);
    }
  r.position = { x, y: support, z };
  r.headingRad = heading;
  r.travelDirection = unit(18, dz);
  r.activeEdge = edge;
  r.motion.model.pelvisOffset.y -= (tops ? 0.07 : 0.04) * support;
  r.motion.pose.premultiply(Q(AXLE, -pitch));
  r.motion.model.pelvisQuaternion.premultiply(Q(AXLE, -pitch));
  const profile = Array.from({ length: 161 }, (_, i) => {
    const px = -1.25 + (20.5 * i) / 160;
    return { x: px, y: bumpFieldHeight(px), z: 0 };
  });
  const topsLine = Array.from({ length: 97 }, (_, i) => {
    const t = i / 96,
      px = 18 * t;
    return { x: px, y: bumpFieldHeight(px), z: 0.95 * Math.sin(6 * Math.PI * t) };
  });
  const troughsLine = Array.from({ length: 97 }, (_, i) => {
    const t = i / 96,
      px = 18 * t;
    return { x: px, y: bumpFieldHeight(px), z: 1.05 * Math.cos(6 * Math.PI * t) };
  });
  const turnPoints = tops
    ? [1, 3, 5, 7, 9, 11].map((k) => {
        const t = k / 12,
          px = 18 * t;
        return { x: px, y: bumpFieldHeight(px), z: 0.95 * Math.sin(6 * Math.PI * t) };
      })
    : [0, 1, 2, 3, 4, 5, 6].map((k) => {
        const t = k / 6,
          px = 18 * t;
        return { x: px, y: bumpFieldHeight(px), z: 1.05 * Math.cos(6 * Math.PI * t) };
      });
  const contacts = samples
    .filter((point) => Math.abs(support + point.y - bumpFieldHeight(x + point.x)) < 0.0003)
    .map((point) => ({ x: x + point.x, y: support + point.y, z: z + point.z }));
  r.motion.target.boardPitchDeg = deg(pitch);
  r.motion.target.terrainHeightM = bumpFieldHeight(x);
  r.motion.target.contactReference = 'authored-rigid-board-over-rolling-bumps';
  const stage = tops
    ? crest > 0.5
      ? 'Bump top · retract and pivot early'
      : 'Between crests · extend into next top'
    : trough > 0.5
      ? 'Trough · bank through the low line'
      : 'Crest · absorb between trough turns';
  return done(
    r,
    v,
    'B25',
    'bump-lines',
    stage,
    'Compare early crest-top pivots with banked trough turns over the same bumps.',
    {
      lineChoice: tops ? 'tops' : 'troughs',
      topsLine,
      troughsLine,
      turnPoints,
      terrainProfile: profile,
      terrainHalfWidthM: 1.85,
      terrainCenterHeightM: bumpFieldHeight(x),
      boardCenterHeightM: support,
      boardPitchDeg: deg(pitch),
      supportContacts: contacts,
      retractionEnvelope: crest,
    },
  );
}
