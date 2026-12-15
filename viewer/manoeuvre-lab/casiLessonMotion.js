import { staticEdgingMotion } from './staticEdgingMotion.js';
import * as THREE from 'three';
import { stanceTeachingMotion } from '/viewer/stanceTeachingMotion.js';
import { RIDER_REST_TORSO_YAW_DEG } from '/viewer/setupRider.js';
import { traverseTeachingMotion } from './traverseMotion.js';
import { garlandSequenceMotion } from './garlandMotion.js';
import { swivelPose } from './swivelMotion.js';
import { snowTrackRow } from './teachingSnowTrack.js';
import { computeProgressiveToeEdgeBonusDeg } from './pocketCasiBiomechanics.js';

const UP = new THREE.Vector3(0, 1, 0);
const bounded = (v, low, high, fallback) =>
  THREE.MathUtils.clamp(Number.isFinite(v) ? v : fallback, low, high);
const rad = THREE.MathUtils.degToRad;
const unit = (x, z) => {
  const length = Math.hypot(x, z);
  return length > 1e-10 ? { x: x / length, y: 0, z: z / length } : { x: 0, y: 0, z: 0 };
};

// Build the track from a unit travel direction: equal clock steps now cover
// equal snow distances, including flat-base transfer. Re-timing the old
// sinusoid's heading alone made its travel speed surge between the bends.
const QUADRATURE = [
  [0.1834346424956498, 0.362683783378362],
  [0.525532409916329, 0.3137066458778873],
  [0.7966664774136267, 0.2223810344533745],
  [0.9602898564975363, 0.1012285362903763],
];
function closedTurnPath(phase, cycles, distance, width, traverseRatio = 0, progressive = false) {
  const turn = phase * 2 * cycles,
    index = Math.min(2 * cycles - 1, Math.floor(turn));
  const cyclePhase = turn - index,
    localTime = cyclePhase * (1 + traverseRatio);
  const t = Math.min(1, localTime),
    traverseTime = Math.max(0, localTime - 1);
  const ease = progressive ? 0.25 : 0.08;
  const startHeading = Math.atan2(distance, width * 2 * Math.PI * cycles);
  const originalProgress = (u) => {
    const rounded = (v) =>
      (v / 2 - (ease * Math.sin((Math.PI * v) / ease)) / (2 * Math.PI)) / (1 - ease);
    return u < ease ? rounded(u) : u > 1 - ease ? 1 - rounded(1 - u) : (u - ease / 2) / (1 - ease);
  };
  // The short link is gently bowed, rather than a locked straight. Open the
  // exit ten degrees and carry matching heading velocity through both joins.
  const opening = traverseRatio > 0 ? rad(10) : 0;
  const entryHeading = startHeading + opening,
    span = Math.PI - 2 * entryHeading;
  const endpointRate =
    traverseRatio > 0 ? Math.min(0.35, (rad(6) * Math.PI) / (span * traverseRatio)) : 0;
  const arcProgress = (u) => endpointRate * u + (1 - endpointRate) * originalProgress(u);
  const linkBend = (span * traverseRatio * endpointRate) / Math.PI;
  const headingAt = (u) =>
    u <= 1
      ? entryHeading + span * arcProgress(u)
      : Math.PI - entryHeading + linkBend * Math.sin((Math.PI * (u - 1)) / traverseRatio);
  // Integrate each smooth span separately. No lookup-table chords, changing
  // frame step or external terrain data enter this authored path.
  const integrate = (end, directionAt = headingAt) => {
    let x = 0,
      z = 0,
      a = 0;
    for (const boundary of [ease, 1 - ease, 1, 1 + traverseRatio]) {
      const b = Math.min(end, boundary);
      if (b > a) {
        const midpoint = (a + b) / 2,
          half = (b - a) / 2;
        for (const [node, weight] of QUADRATURE)
          for (const sign of [-1, 1]) {
            const heading = directionAt(midpoint + sign * half * node);
            x += half * weight * Math.sin(heading);
            z += half * weight * Math.cos(heading);
          }
      }
      if (end <= boundary) break;
      a = boundary;
    }
    return { x, z };
  };
  const originalTotal = integrate(
    1,
    (u) => startHeading + (Math.PI - 2 * startHeading) * originalProgress(u),
  );
  const total = integrate(1 + traverseRatio),
    partial = integrate(localTime);
  const scale = distance / (2 * cycles * originalTotal.x),
    side = index % 2 ? -1 : 1;
  const heading = side > 0 ? headingAt(localTime) : Math.PI - headingAt(localTime);
  const linkPhase = traverseRatio > 0 ? traverseTime / traverseRatio : 0;
  // Change edges continuously through the middle of the bowed link; no
  // frozen flat-base pose. The posture clock also matches velocity at joins.
  const poseStart = (traverseRatio * endpointRate) / (2 * (1 + traverseRatio * endpointRate));
  const posePhase =
    traverseTime > 0
      ? 1 - poseStart + 2 * poseStart * linkPhase
      : poseStart + (1 - 2 * poseStart) * arcProgress(t);
  return {
    position: {
      x: scale * (index * total.x + partial.x),
      y: 0,
      z: scale * ((index % 2 ? total.z : 0) + side * partial.z),
    },
    heading,
    direction: unit(Math.sin(heading), Math.cos(heading)),
    side: side * (linkPhase > 0.5 ? -1 : 1),
    distancePerPhase: scale * 2 * cycles * (1 + traverseRatio),
    arcPhase: t,
    posePhase: traverseRatio > 0 ? posePhase : t,
    section: traverseTime > 0 ? 'short-traverse' : 'turn-arc',
  };
}

export const CASI_MOTION_FAMILIES = Object.freeze([
  'glide',
  'stance',
  'inclination',
  'angulation',
  'sideslip',
  'falling-leaf',
  'traverse',
  'garland',
  'j-turn',
  'linked',
  'carve',
  'dynamic',
  'counter',
  'pivot',
  'ollie',
  'ankle',
  'pendulum',
  'steering',
  'terrain',
  'open-posture',
]);

// Four arcs per block, with centered riding between forward and aft. The last
// forward block joins the first; stance changes ease through edge-change links.
export function foreAftRidingSequence(value = 0) {
  const phase = bounded(value, 0, 1, 0),
    progress = 20 * phase,
    blendTurns = 0.22;
  const smooth = (t) => {
    t = THREE.MathUtils.clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const modes = ['forward', 'centered', 'aft', 'centered', 'forward'],
    biases = [1, 0, -1, 0, 1];
  const blockIndex = Math.min(4, Math.floor(progress / 4)),
    turnIndex = Math.min(19, Math.floor(progress));
  let bias = biases[blockIndex],
    transitioningTo = null;
  if (blockIndex > 0 && progress < blockIndex * 4 + blendTurns) {
    bias = THREE.MathUtils.lerp(
      biases[blockIndex - 1],
      bias,
      smooth((progress - blockIndex * 4) / blendTurns),
    );
    transitioningTo = modes[blockIndex];
  }
  const mode = modes[blockIndex];
  return {
    mode,
    label: mode[0].toUpperCase() + mode.slice(1),
    blockIndex,
    turnIndex,
    turnNumber: turnIndex + 1,
    turnInBlock: (turnIndex % 4) + 1,
    totalTurns: 20,
    turnsPerBlock: 4,
    bias,
    transitioningTo,
  };
}

// Authored curriculum recipes: no recording, sensor estimator or force solver.
// The scene places its travel group at position and headingRad, and applies
// motion.board/boardPosition only to the assembly inside that travel group.
// +X is the illustrated downhill direction; +Z is the board's nose.
export function casiLessonMotion(values = {}, extensions = {}) {
  const customMotion = extensions.motion?.(values);
  if (customMotion) return customMotion;
  if (values.family === 'static-edging') return staticEdgingMotion(values);
  const requestedFamily = values.family ?? 'stance';
  const family = CASI_MOTION_FAMILIES.includes(requestedFamily) ? requestedFamily : 'stance';
  const variant = typeof values.variant === 'string' ? values.variant : '';
  const phase = bounded(values.phase, 0, 1, 0);
  const downUnweighting =
    values.edgeChange === 'retraction' ||
    (values.edgeChange == null && ['retraction', 'down-unweighting'].includes(variant));
  const amplitudeLimit =
    variant === 'hop-traverse'
      ? 2.5
      : downUnweighting
        ? 3
        : values.pocketKnife === true || values.pocketToeEdgeBonus === true
          ? 2.2
          : family === 'linked' && variant === 'short' && values.exaggerateUnweighting === true
            ? 2
            : 1.4;
  const amplitude = bounded(values.amplitude, 0, amplitudeLimit, 1);
  const oneFootRear =
    family === 'pendulum' && variant === 'diagonal' && values.oneFootRear === true;
  const stance = !oneFootRear && values.stance === 'goofy' ? 'goofy' : 'regular';
  const edge = !oneFootRear && values.edge === 'toe' ? 'toe' : 'heel';
  const maxCycles =
    values.allowExtendedRunCycles === true ? 16 : variant === 'power-pendulum' ? 8 : 6;
  const cycles =
    variant === 'fore-aft-blocks' ? 10 : Math.round(bounded(values.cycles, 1, maxCycles, 4));
  const envelope = Math.sin(Math.PI * phase) ** 2;
  const maxEdgeDeg = values.pocketKnife === true || values.pocketToeEdgeBonus === true ? 68 : 40;
  const edgeAmplitudeDeg =
    bounded(values.edgeAmplitudeDeg, 0, maxEdgeDeg, 20) * Math.min(amplitude, 1);
  const common = {
    stance,
    halfWidthM: values.halfWidthM,
    edgeAmplitudeDeg,
    maxEdgeAmplitudeDeg: maxEdgeDeg,
  };
  let result;

  if (family === 'glide') {
    result = staticResult(
      stanceTeachingMotion({
        ...common,
        mode: 'ready',
        edge,
        phase: 0,
        intensity: 0.25,
        edgeAmplitudeDeg: 0,
      }),
    );
    result.position = { x: 6 * phase, y: 0, z: 0 };
    result.headingRad = Math.PI / 2;
    result.travelDirection = { x: 1, y: 0, z: 0 };
    result.description =
      'Glide along a straight authored path with the base flat on the teaching plane; snow contact and speed are not measured.';
  } else if (family === 'garland') {
    result = garlandSequenceMotion({
      ...common,
      edge,
      phase,
      cycles,
      intensity: Math.min(amplitude, 1),
      flexIntensity: 0.7,
      chickenOut: variant === 'chicken-out',
      steeringAmplitudeDeg: bounded(
        values.steeringAmplitudeDeg,
        0,
        variant === 'chicken-out' ? 70 : 45,
        40,
      ),
    });
    if (variant === 'chicken-out')
      result.trackEnvelope = teachingTrackEdges(result, values.halfWidthM ?? 0.145);
    if (variant === 'within-arc') {
      // Add an authored return-steer pulse within each same-edge arc, without
      // changing the engaged edge. This depicts a double-turn rhythm.
      const pulse = Math.sin(4 * Math.PI * result.sequence.cyclePhase);
      const yaw = rad(8) * pulse * amplitude;
      result.headingRad += yaw;
      result.motion.target.boardPathYawDifferenceDeg = THREE.MathUtils.radToDeg(yaw);
      result.description =
        'Add a smaller steering-and-release pulse inside each same-edge garland arc.';
    }
  } else if (family === 'traverse') {
    if (variant === 'hop-traverse') {
      const progress = phase * cycles;
      const cycleIndex = Math.min(cycles - 1, Math.floor(progress));
      const cyclePhase = progress - cycleIndex;
      const u = cyclePhase;
      const smooth = (t) => {
        t = Math.max(0, Math.min(1, t));
        return t * t * (3 - 2 * t);
      };
      // Clear preload crouch (0.12..0.25) -> explosive upward impulse (0.25..0.30) -> ballistic air (0.30..0.62) -> soft landing absorb (0.62..0.88)
      const airborne = u > 0.3 && u < 0.62;
      const airWindow = airborne ? (u - 0.3) / 0.32 : 0;
      const airArch = airborne ? Math.sin(Math.PI * airWindow) : 0;
      // Scale jump height directly with Steering amount up to 250% (amplitude = 2.5 -> ~0.288 m / 11.3 in clear air)
      const liftM = airborne ? 0.115 * airArch * amplitude : 0;
      const flexAmount =
        u <= 0.12
          ? 0.3
          : u <= 0.25
            ? 0.3 + 0.7 * smooth((u - 0.12) / 0.13)
            : u <= 0.3
              ? 1.0 - 0.92 * smooth((u - 0.25) / 0.05)
              : u < 0.62
                ? 0.08 + 0.26 * airArch
                : u <= 0.73
                  ? 0.08 + 0.82 * smooth((u - 0.62) / 0.11)
                  : u <= 0.88
                    ? 0.9 - 0.6 * smooth((u - 0.73) / 0.15)
                    : 0.3;
      const impulseWindow =
        u >= 0.22 && u <= 0.62 ? Math.sin(Math.PI * Math.max(0, Math.min(1, (u - 0.22) / 0.4))) : 0;
      const baseScale = Math.min(amplitude, 1);
      const maxBodyBoost = Math.min(1, amplitude / 2.5);
      result = traverseTeachingMotion({
        ...common,
        mode: edge,
        phase: 0.5,
        intensity: flexAmount * baseScale,
        edgeAmplitudeDeg,
      });
      const toeSign = stance === 'goofy' ? 1 : -1;
      const crouchExtra = Math.max(0, (flexAmount - 0.3) / 0.7) * maxBodyBoost;
      const popExtend = Math.max(0, (0.3 - flexAmount) / 0.22) * maxBodyBoost;
      if (edge === 'heel') {
        result.motion.model.pelvisOffset.y += -0.04 * crouchExtra + 0.044 * popExtend;
      } else {
        result.motion.model.pelvisOffset.y += -0.135 * crouchExtra + 0.044 * popExtend;
        result.motion.model.pelvisOffset.x -= toeSign * 0.15 * crouchExtra;
      }
      result.motion.target.pelvisHeightCm = result.motion.model.pelvisOffset.y * 100;
      const travelSign = result.motion.pivot.x > 0 ? -1 : 1;
      const distanceM = 11;
      result.position = { x: 0, y: 0, z: travelSign * distanceM * phase };
      result.travelDirection = { x: 0, y: 0, z: travelSign };
      result.motion.boardPosition.y += liftM;
      const stage =
        u <= 0.25
          ? 'Preload crouch · flex ankles, knees & hips'
          : u <= 0.3
            ? 'Upward two-foot pop impulse!'
            : u < 0.62
              ? 'Airborne · both feet level above flat track'
              : u <= 0.86
                ? 'Two-foot landing · absorb softly'
                : 'Balanced traverse · uphill edge held';
      result.sequence = { cycles, cycleIndex, cyclePhase };
      result.hopTraverse = {
        airborne,
        liftM,
        impulse: Number(impulseWindow.toFixed(3)),
        clearanceInches: Number((liftM / 0.0254).toFixed(2)),
        boardPitchDeg: 0,
        frontFootContact: !airborne,
        rearFootContact: !airborne,
        simultaneousTwoFootHop: true,
        stage,
        cycleIndex,
        cyclePhase,
        cycles,
      };
      result.motion.target = {
        ...result.motion.target,
        phase,
        flexPhase: flexAmount,
        armPulse: 0.55 * impulseWindow * Math.min(1.3, 0.7 + 0.24 * amplitude),
        hopStage: stage,
        hopAirborne: airborne,
        hopLiftM: liftM,
        hopCycleIndex: cycleIndex,
        hopCycles: cycles,
      };
      result.description = `Hop ${cycleIndex + 1} of ${cycles} · ${stage} · ${edge === 'toe' ? 'Toe' : 'Heel'} edge held uphill (${Math.abs(result.motion.target.boardRollDeg).toFixed(1)}°).`;
    } else {
      result = traverseTeachingMotion({
        ...common,
        mode: edge,
        phase,
        intensity: values.flex === false ? 0 : Math.min(amplitude, 1),
      });
    }
  } else if (family === 'sideslip' || family === 'falling-leaf' || family === 'pendulum') {
    if (family === 'pendulum' && variant === 'power-pendulum' && extensions.powerPendulum) {
      result = extensions.powerPendulum({ ...values, ...common, phase, amplitude, cycles, edge });
    } else if (family === 'pendulum' && variant === 'moustache') {
      const startEdge = edge;
      const endEdge = startEdge === 'heel' ? 'toe' : 'heel';
      const startRef = traverseTeachingMotion({
        ...common,
        mode: startEdge,
        phase: 0.5,
        intensity: 0,
        edgeAmplitudeDeg: 0,
      });
      const startEdgeSign = Math.sign(startRef.motion.pivot.x);
      const acrossSign = -startEdgeSign;
      const progress = phase * cycles;
      const cycleIndex = Math.min(cycles - 1, Math.floor(progress));
      const cyclePhase = progress - cycleIndex;
      const oddCycle = cycleIndex % 2 === 1;
      const cycleStartEdge = oddCycle ? endEdge : startEdge;
      const cycleEndEdge = oddCycle ? startEdge : endEdge;
      const isSecondHalf = cyclePhase >= 0.12;
      const smooth = (t) => {
        t = Math.max(0, Math.min(1, t));
        return t * t * (3 - 2 * t);
      };
      // Stop before releasing the old edge. Stay flat through the straight
      // downhill rollback; the new edge builds only as the next arc begins.
      const edgeWeight =
        cyclePhase < 0.12
          ? 1 - smooth((cyclePhase - 0.04) / 0.04)
          : cyclePhase < 0.24
            ? 0
            : smooth((cyclePhase - 0.24) / 0.14);
      const activeMode = edgeWeight < 1e-9 ? 'flat' : isSecondHalf ? cycleEndEdge : cycleStartEdge;
      result = traverseTeachingMotion({
        ...common,
        mode: isSecondHalf ? cycleEndEdge : cycleStartEdge,
        phase: 0.5,
        intensity: 0.32 * edgeWeight * Math.min(amplitude, 1),
        edgeAmplitudeDeg: edgeAmplitudeDeg * edgeWeight,
      });
      if (activeMode === 'flat') {
        result.motion.target.edge = 'flat';
        result.motion.target.boardRollDeg = 0;
        result.motion.pivot.set(0, 0, 0);
      }
      const clock = (t, m0, m1) => ({
        t: 3 * t * t - 2 * t * t * t + m0 * (t * t * t - 2 * t * t + t) + m1 * (t * t * t - t * t),
        rate: 6 * t - 6 * t * t + m0 * (3 * t * t - 4 * t + 1) + m1 * (3 * t * t - 2 * t),
      });
      const acrossPerCycleM = 4.6,
        downhillPerCycleM = 0.65,
        depthM = 2.3;
      let local,
        velocity,
        arcPhase = 0,
        arcHeading = 0;
      if (cyclePhase < 0.12) {
        local = { x: 0, z: 0 };
        velocity = { x: 0, z: 0 };
      } else if (cyclePhase < 0.24) {
        const t = (cyclePhase - 0.12) / 0.12;
        local = { x: 0.5 * t * t, z: 0 };
        velocity = { x: t / 0.12, z: 0 };
      } else if (cyclePhase < 0.9) {
        // One complete U between uphill points. A single semicircular
        // parameter removes the old two-curve join and its steering wiggle.
        const initialRate = ((1 / 0.12) * 0.66) / (depthM * Math.PI + downhillPerCycleM - 0.5);
        const c = clock((cyclePhase - 0.24) / 0.66, initialRate, 0);
        arcPhase = c.t;
        const angle = Math.PI * arcPhase;
        const dx = depthM * Math.PI * Math.cos(angle) + downhillPerCycleM - 0.5;
        const dz = ((acrossPerCycleM * Math.PI) / 2) * Math.sin(angle);
        local = {
          x: 0.5 + depthM * Math.sin(angle) + (downhillPerCycleM - 0.5) * arcPhase,
          z: (acrossPerCycleM / 2) * (1 - Math.cos(angle)),
        };
        velocity = { x: (dx * c.rate) / 0.66, z: (dz * c.rate) / 0.66 };
        arcHeading = Math.atan2(dz, dx);
      } else {
        local = { x: downhillPerCycleM, z: acrossPerCycleM };
        velocity = { x: 0, z: 0 };
        arcPhase = 1;
        arcHeading = Math.PI;
      }
      result.position = {
        x: cycleIndex * downhillPerCycleM + local.x,
        y: 0,
        z: acrossSign * (acrossPerCycleM * (cycleIndex - cycles / 2) + local.z),
      };
      const stopped = cyclePhase <= 0.12 || cyclePhase >= 0.9;
      result.travelDirection = stopped
        ? { x: 0, y: 0, z: 0 }
        : unit(velocity.x, acrossSign * velocity.z);
      result.headingRad = -Math.PI / 2 + startEdgeSign * (Math.PI * cycleIndex + arcHeading);
      const leadingEndSign = oddCycle ? 1 : -1;
      const lookProgress = smooth(cyclePhase / 0.12);
      const lookAngle = ((-leadingEndSign * Math.PI) / 2) * (1 - 2 * lookProgress);
      result.lookDirection = new THREE.Vector3(
        (stance === 'goofy' ? 1 : -1) * Math.cos(lookAngle),
        0,
        Math.sin(lookAngle),
      ).applyAxisAngle(UP, result.headingRad);
      const steerDir = leadingEndSign;
      const steerStrength = Math.sin(Math.PI * arcPhase) * edgeWeight * Math.min(amplitude, 1);
      const kneeSweepDeg = 11 * steerDir * steerStrength;
      const hipCueDeg = 5 * steerDir * steerStrength;
      result.motion.model.kneePoleYawDeg = kneeSweepDeg;
      result.motion.model.pelvisQuaternion.premultiply(
        new THREE.Quaternion().setFromAxisAngle(UP, rad(hipCueDeg)),
      );
      result.motion.pose.multiply(
        new THREE.Quaternion().setFromAxisAngle(
          UP,
          rad((stance === 'goofy' ? 1 : -1) * RIDER_REST_TORSO_YAW_DEG),
        ),
      );
      result.motion.pose.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, rad(hipCueDeg)));
      result.torsoYawRad = rad(hipCueDeg);
      result.motion.target.rotation = 'lower-body';
      result.motion.target.steeringCycles = cycles;
      result.motion.target.lowerBodySteeringDirectionSign = steerDir;
      result.motion.target.lowerBodySteering = {
        source: 'authored-moustache-uphill-reversal-steering',
        positionMeasured: false,
        ankleCueDeg: 5 * steerDir * steerStrength,
        kneeCueDeg: kneeSweepDeg,
        hipCueDeg,
        kneeSweepDeg,
        steeringStrength: steerStrength,
        steeringPhase: arcPhase,
        cyclePhase,
      };
      result.motion.target.requestedEdgeAmplitudeDeg = bounded(values.edgeAmplitudeDeg, 0, 40, 20);
      result.motion.target.startEdge = cycleStartEdge;
      result.motion.target.endEdge = cycleEndEdge;
      const stage =
        cyclePhase < 0.04
          ? 'Pause · hold uphill'
          : cyclePhase < 0.08
            ? 'Pause · release old edge'
            : cyclePhase <= 0.12
              ? 'Pause · flat base'
              : cyclePhase < 0.24
                ? `${oddCycle ? 'Nose' : 'Tail'}-first downhill · flat base`
                : cyclePhase < 0.38
                  ? 'Engage new edge · round the U'
                  : cyclePhase < 0.9
                    ? 'One continuous U · finish uphill'
                    : 'Pause · hold uphill';
      result.motion.target.moustacheStage = stage;
      result.sequence = { cycles, cycleIndex, cyclePhase, phase };
      result.description = `Moustache ${cycleIndex + 1} of ${cycles} · ${stage} · ${cycleStartEdge} → flat → ${cycleEndEdge}.`;
    } else {
      result = traverseTeachingMotion({ ...common, mode: edge, phase, intensity: 0.25 });
      const wave = 2 * Math.PI * phase;
      const lateral =
        family === 'sideslip' ? 0 : (oneFootRear ? 1.1 : variant === 'power' ? 4 : 2.5) * amplitude;
      const regulated = family === 'sideslip';
      const release = 0.5 + 0.5 * Math.cos(4 * Math.PI * phase);
      result.position = {
        x: regulated ? 5 * (phase + Math.sin(4 * Math.PI * phase) / (4 * Math.PI)) : 5 * phase,
        y: 0,
        z: lateral * Math.sin(wave),
      };
      result.travelDirection = unit(
        regulated ? 5 * (1 + Math.cos(4 * Math.PI * phase)) : 5,
        lateral * 2 * Math.PI * Math.cos(wave),
      );
      if (regulated) {
        const regulatedPose = traverseTeachingMotion({
          ...common,
          mode: edge,
          phase: 0.5,
          intensity: 0.25,
          edgeAmplitudeDeg: edgeAmplitudeDeg * (1.2 - 0.65 * release),
        });
        result.motion = regulatedPose.motion;
        result.motion.target.edgeReleaseCue = release;
        const stopPose = traverseTeachingMotion({
          ...common,
          mode: edge,
          phase: 0.5,
          intensity: 0.25,
          edgeAmplitudeDeg: edgeAmplitudeDeg * 1.2,
        });
        const stopOffset = stopPose.motion.pivot.clone().applyAxisAngle(UP, result.headingRad);
        result.motion.target.sideslipStops = [0.25, 0.75].map((p) => ({
          phase: p,
          headingRad: result.headingRad,
          centre: {
            x: 5 * (p + Math.sin(4 * Math.PI * p) / (4 * Math.PI)) + stopOffset.x,
            y: 0,
            z: stopOffset.z,
          },
        }));
      }
      // Board remains across the fall line while the drawn travel vector slides.
      if (variant === 'power') {
        const yaw = rad(14) * Math.cos(wave) * amplitude;
        result.headingRad += yaw;
        result.motion.target.boardPathYawDifferenceDeg = THREE.MathUtils.radToDeg(yaw);
      }
      if (oneFootRear) {
        // Regular one-foot exercise: the free rear boot rests beside the unused
        // binding, with its heel half over the heel edge. Leg lengths stay with
        // Monty's anatomical solver; the unused binding stays on the board.
        result.motion.model.authoredFootOffsets = { Right: [0.14, 0, 0.207] };
        // Move the carried pelvis modestly over the changed support, keeping
        // the requested ankle inside the existing anatomical limits.
        result.motion.model.pelvisOffset.x += 0.06;
        result.motion.model.pelvisOffset.y += 0.02;
        result.motion.target.oneFootRear = {
          strappedSide: 'Left',
          freeSide: 'Right',
          offsetBoardM: [0.14, 0, 0.207],
          source: 'authored-one-foot-heel-overhang',
          positionMeasured: false,
        };
        const baseHeading = result.headingRad,
          pivotM = 0.275;
        const shuffle = Math.sin(8 * Math.PI * phase),
          yaw = rad(5) * shuffle ** 3 * Math.min(amplitude, 1);
        const yawRate =
          rad(5) *
          24 *
          Math.PI *
          shuffle ** 2 *
          Math.cos(8 * Math.PI * phase) *
          Math.min(amplitude, 1);
        const reference = {
          x: result.position.x + pivotM * Math.sin(baseHeading),
          z: result.position.z + pivotM * Math.cos(baseHeading),
        };
        result.headingRad = baseHeading + yaw;
        result.position = {
          x: reference.x - pivotM * Math.sin(result.headingRad),
          y: 0,
          z: reference.z - pivotM * Math.cos(result.headingRad),
        };
        result.travelDirection = unit(
          5 - pivotM * Math.cos(result.headingRad) * yawRate,
          lateral * 2 * Math.PI * Math.cos(wave) + pivotM * Math.sin(result.headingRad) * yawRate,
        );
        result.motion.target.shuffleYawDeg = THREE.MathUtils.radToDeg(yaw);
        result.motion.target.shufflePivot = {
          pivotM,
          reference,
          source: 'authored-moving-front-binding-shuffle',
        };
      }
      result.description =
        family !== 'sideslip'
          ? 'Slide on the same uphill edge while moving alternately toward the nose and tail.'
          : 'Illustrate edge release and re-engagement with a stop-and-go sideslip down the drawn fall line. This timing is authored, not a friction model.';
      if (oneFootRear)
        result.description =
          'Regular one-foot diagonal drift: left boot strapped in, right boot braced beside the unused rear binding with its heel half over the heel edge. Follow a narrow zigzag with small shuffles around the moving front binding.';
      result.motion.target.slidingIllustrated = true;
    }
  } else if (family === 'j-turn') {
    const glideEnd = 0.22,
      turnEnd = 0.85;
    const turnWindow = (p) => THREE.MathUtils.clamp((p - glideEnd) / (turnEnd - glideEnd), 0, 1);
    const turnProgressAt = (p) => 0.5 - 0.5 * Math.cos(Math.PI * turnWindow(p));
    const u = turnWindow(phase),
      turnProgress = turnProgressAt(phase);
    const engagedEdgeDeg = edgeAmplitudeDeg * turnProgress;
    result = traverseTeachingMotion({
      ...common,
      mode: edge,
      phase: 0.5,
      intensity: (0.18 + 0.24 * turnProgress) * Math.min(amplitude, 1),
      edgeAmplitudeDeg: engagedEdgeDeg,
    });
    const edgeSign = Math.sign(result.motion.pivot.x);
    if (engagedEdgeDeg < 1e-6) {
      result.motion.target.edge = 'flat';
      result.motion.target.boardRollDeg = 0;
      result.motion.pivot.set(0, 0, 0);
    }
    const lowEdgeFraction = turnProgress * (1 - THREE.MathUtils.clamp(engagedEdgeDeg / 6, 0, 1));
    const bodyInclinationDeg = 10 * lowEdgeFraction;
    const uphillPelvisOffsetM = 0.03 * lowEdgeFraction;
    const bodyInclination = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 0, 1),
      rad(-edgeSign * bodyInclinationDeg),
    );
    result.motion.pose.premultiply(bodyInclination);
    result.motion.model.pelvisQuaternion.premultiply(bodyInclination);
    result.motion.model.pelvisOffset.x += edgeSign * uphillPelvisOffsetM;
    // Heel-side review: a knee-led pulse with quiet hips, easing into and out
    // of the steering phase so the across-hill finish returns to neutral.
    const heelKneeLead = edge === 'heel';
    const steerWave = Math.sin(Math.PI * u);
    const steerStrength = (heelKneeLead ? steerWave ** 2 : steerWave) * Math.min(amplitude, 1);
    const kneeSweepDeg = (heelKneeLead ? 18 : 12) * edgeSign * steerStrength;
    const hipCueDeg = (heelKneeLead ? 3 : 5) * edgeSign * steerStrength;
    result.motion.model.kneePoleYawDeg = kneeSweepDeg;
    result.motion.model.pelvisQuaternion.premultiply(
      new THREE.Quaternion().setFromAxisAngle(UP, rad(hipCueDeg)),
    );
    result.motion.pose.multiply(
      new THREE.Quaternion().setFromAxisAngle(
        UP,
        rad((stance === 'goofy' ? 1 : -1) * RIDER_REST_TORSO_YAW_DEG),
      ),
    );
    result.motion.pose.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, rad(hipCueDeg)));
    result.torsoYawRad = rad(hipCueDeg);
    const headingAt = (p) => Math.PI / 2 + edgeSign * (Math.PI / 2) * turnProgressAt(p);
    const speedAt = (p) => {
      // Reach zero as steering settles, then hold the same snow position.
      const decel = THREE.MathUtils.clamp((p - 0.72) / (turnEnd - 0.72), 0, 1);
      return 11 * (1 - decel * decel * (3 - 2 * decel));
    };
    let x = 0,
      z = 0,
      a = 0;
    for (const boundary of [glideEnd, 0.72, turnEnd, 1]) {
      const b = Math.min(phase, boundary);
      if (b > a) {
        const midpoint = (a + b) / 2,
          half = (b - a) / 2;
        for (const [node, weight] of QUADRATURE)
          for (const sign of [-1, 1]) {
            const sample = midpoint + sign * half * node;
            const speed = speedAt(sample),
              h = headingAt(sample);
            x += half * weight * speed * Math.sin(h);
            z += half * weight * speed * Math.cos(h);
          }
      }
      if (phase <= boundary) break;
      a = boundary;
    }
    // Turn toward the selected contact edge, starting along the fall line.
    const pathHeading = headingAt(phase);
    const slideEnvelope = Math.sin(Math.PI * u) ** 2 * Math.min(amplitude, 1);
    const slideYaw = edgeSign * rad(18) * slideEnvelope;
    const pivotM = 0.275;
    result.headingRad = pathHeading + slideYaw;
    // Same moving front-foot reference as Pocket Knife's front swivel:
    // the tail sweeps farther, while neither foot is pinned to the snow.
    const reference = {
      x: x + pivotM * Math.sin(pathHeading),
      z: z + pivotM * Math.cos(pathHeading),
    };
    result.position = {
      x: reference.x - pivotM * Math.sin(result.headingRad),
      y: 0,
      z: reference.z - pivotM * Math.cos(result.headingRad),
    };
    const pathRate =
      u > 0 && u < 1
        ? ((edgeSign * Math.PI ** 2) / (4 * (turnEnd - glideEnd))) * Math.sin(Math.PI * u)
        : 0;
    const slideRate =
      u > 0 && u < 1
        ? ((edgeSign * rad(18) * Math.PI * Math.sin(2 * Math.PI * u)) / (turnEnd - glideEnd)) *
          Math.min(amplitude, 1)
        : 0;
    const boardRate = pathRate + slideRate;
    const vx =
      speedAt(phase) * Math.sin(pathHeading) +
      pivotM * (pathRate * Math.cos(pathHeading) - boardRate * Math.cos(result.headingRad));
    const vz =
      speedAt(phase) * Math.cos(pathHeading) -
      pivotM * (pathRate * Math.sin(pathHeading) - boardRate * Math.sin(result.headingRad));
    result.travelDirection = unit(vx, vz);
    result.motion.target.jTurnSlide = {
      source: 'authored-moving-front-foot-pivot',
      yawDeg: THREE.MathUtils.radToDeg(slideYaw),
      pivotM,
      reference,
      slidingStrength: slideEnvelope,
    };
    result.motion.target.slidingTrackHalfLengthM = 0.88;
    result.motion.target.rotation = 'lower-body';
    result.motion.target.steeringCycles = 1;
    result.motion.target.lowerBodySteeringDirectionSign = edgeSign;
    result.motion.target.lowerBodySteering = {
      source: 'authored-j-turn-knee-steering',
      positionMeasured: false,
      arrowMotion: heelKneeLead ? 'directional-pulse' : null,
      steeringPhase: u,
      ankleCueDeg: 6 * edgeSign * steerStrength,
      kneeCueDeg: kneeSweepDeg,
      hipCueDeg,
      kneeSweepDeg,
      steeringStrength: slideEnvelope,
      cyclePhase: phase,
    };
    result.motion.target.requestedEdgeAmplitudeDeg = bounded(values.edgeAmplitudeDeg, 0, 40, 20);
    result.motion.target.jTurnStage =
      phase <= glideEnd ? 'fall-line-glide' : phase < turnEnd ? 'turn-and-edge' : 'stop-on-edge';
    result.motion.target.flatBaseGlide = phase <= glideEnd;
    result.sequence = { cycles: 1, cycleIndex: 0, cyclePhase: phase, phase };
    result.trackEnvelope = teachingTrackEdges(result, values.halfWidthM ?? 0.145);
    result.description =
      'Start in a straight fall-line glide, then steer around a moving front-foot reference so the tail slides outward and widens the snow track. Re-align across the hill and stop on the uphill edge.';
  } else if (['linked', 'carve', 'dynamic', 'counter'].includes(family)) {
    // These are composable illustration choices, not mutually exclusive
    // detected turn classes. Keep legacy variant names working.
    const turnStyle =
      values.turnStyle ??
      (family === 'carve' || ['carve', 'arc-to-arc'].includes(variant)
        ? 'carve'
        : variant === 'blend'
          ? 'blend'
          : 'sliding');
    const turnSize =
      values.turnSize ??
      (['short', 'medium', 'large'].includes(variant)
        ? variant
        : family === 'dynamic'
          ? 'short'
          : 'medium');
    const completion =
      values.completion ??
      (variant === 'closed-completion'
        ? 'closed'
        : variant === 'open-completion'
          ? 'open'
          : 'default');
    const edgeChange =
      values.edgeChange ??
      (['retraction', 'down-unweighting'].includes(variant)
        ? 'retraction'
        : ['extension', 'up-unweighting'].includes(variant)
          ? 'extension'
          : variant === 'mid-weighting'
            ? 'mid-weighting'
            : 'default');
    const rotation =
      values.rotation ??
      (variant === 'lower-body'
        ? 'lower-body'
        : variant === 'coupled'
          ? 'coupled'
          : variant === 'counter-rotation'
            ? 'counter'
            : family === 'counter'
              ? 'legacy-counter'
              : 'default');
    const exaggeratedShort =
      variant === 'short' &&
      values.exaggerateUnweighting === true &&
      ['extension', 'retraction', 'mid-weighting'].includes(edgeChange);
    const flexAmount =
      exaggeratedShort || edgeChange === 'retraction' ? amplitude : Math.min(amplitude, 1);
    const switchTravel = variant === 'switch' || values.switch === true;
    const midRunSwitchTurns = Math.round(bounded(values.midRunSwitchTurns, 0, 8, 0));
    const activeCycles = midRunSwitchTurns > 0 ? midRunSwitchTurns : cycles;
    const variable = variant === 'variable';
    const corridorExample = Number.isFinite(values.corridorWidthM) && family === 'linked';
    const widthBase = bounded(
      values.pathWidthM,
      0.3,
      corridorExample ? 20 : 5,
      turnSize === 'short' ? 0.9 : turnSize === 'large' ? 4 : 2.5,
    );
    const distance =
      (completion === 'closed' ? 5 : completion === 'open' ? 15 : 10) *
      activeCycles *
      (widthBase / 2.5);
    // Shared authoring clock: do not derive angular timing from a linear-X
    // sinusoid. Explicit false retains the historical path for comparison.
    const historicalCounter = rotation === 'counter' && values.counterCue !== 'mid-arc';
    const progressive =
      (values.progressiveTurnPacing ?? !historicalCounter) && !variable && completion !== 'closed';
    const constantTravel = (completion === 'closed' || progressive) && !variable;
    const traverseSec = bounded(values.traverseBetweenTurnsSec, 0, 2, 0);
    const arcSec = bounded(values.turnArcDurationSec, 0.1, 20, 2.5);
    const closedPath = constantTravel
      ? closedTurnPath(phase, activeCycles, distance, widthBase, traverseSec / arcSec, progressive)
      : null;
    const pathPhase = phase;
    const pace =
      pathPhase + (variable ? (0.16 * Math.sin(2 * Math.PI * phase)) / (2 * Math.PI) : 0);
    const theta =
      closedPath && traverseSec > 0
        ? Math.PI *
          (Math.min(2 * activeCycles - 1, Math.floor(phase * 2 * activeCycles)) +
            closedPath.posePhase)
        : 2 * Math.PI * activeCycles * pace;
    const sin = Math.sin(theta),
      cos = Math.cos(theta);
    const width = widthBase * (variable ? 1 + 0.35 * Math.sin(2 * Math.PI * phase) : 1);
    const widthDerivative = variable
      ? widthBase * 0.35 * 2 * Math.PI * Math.cos(2 * Math.PI * phase)
      : 0;
    const widthSecondDerivative = variable
      ? -widthBase * 0.35 * (2 * Math.PI) ** 2 * Math.sin(2 * Math.PI * phase)
      : 0;
    const thetaDerivative =
      2 * Math.PI * activeCycles * (variable ? 1 + 0.16 * Math.cos(2 * Math.PI * phase) : 1);
    const thetaSecondDerivative = variable
      ? -0.16 * (2 * Math.PI) ** 2 * activeCycles * Math.sin(2 * Math.PI * phase)
      : 0;
    // Completion changes how far the arc travels across the fall line. It
    // does not reverse downhill travel or prescribe one ideal turn shape.
    // Scale both axes together: making only a sinusoid wider would increase
    // its apex curvature and reverse the intended short/large radius labels.
    const dz = widthDerivative * sin + width * thetaDerivative * cos;
    const ddz =
      widthSecondDerivative * sin +
      2 * widthDerivative * thetaDerivative * cos +
      width * (thetaSecondDerivative * cos - thetaDerivative ** 2 * sin);
    const pathHeading = closedPath?.heading ?? Math.atan2(distance, dz);
    const edgeWave = variant === 'early-edge' ? Math.sin(theta + 0.2) : (closedPath?.side ?? -ddz);
    const curvatureSide = edgeWave >= 0 ? 1 : -1;
    const toeSign = stance === 'goofy' ? 1 : -1;
    // Mid-run Forward -> Switch mirror: N Regular turns [0, 0.5), smooth flat-base 180 spin around 0.5,
    // then N mirrored Switch turns [0.5, 1] keeping natural bindings fixed.
    const spinHalf = midRunSwitchTurns > 0 ? Math.min(0.035, 0.14 / (2 * activeCycles)) : 0;
    const uSpin =
      midRunSwitchTurns > 0
        ? Math.max(0, Math.min(1, (pathPhase - (0.5 - spinHalf)) / Math.max(1e-6, 2 * spinHalf)))
        : 0;
    const switchBlend =
      midRunSwitchTurns > 0
        ? uSpin * uSpin * uSpin * (uSpin * (uSpin * 6 - 15) + 10)
        : switchTravel
          ? 1
          : 0;
    const spinFlatGate = midRunSwitchTurns > 0 ? 1 - Math.sin(Math.PI * uSpin) ** 2 : 1;
    const inSwitchHalf = midRunSwitchTurns > 0 ? pathPhase >= 0.5 : switchTravel;
    const localContactSide = curvatureSide * (inSwitchHalf ? -1 : 1);
    const activeEdge = localContactSide === toeSign ? 'toe' : 'heel';
    const loadCue = Math.abs(variant === 'early-edge' ? Math.sin(theta + 0.2) : sin) * spinFlatGate;
    // Curvature picks the inside contact edge, not a fixed heel/toe label.
    // Signed yaw separation depicts steering/sliding; it is not a slip estimate.
    const carved = turnStyle === 'carve';
    const steeringDeg =
      family === 'counter' ? 15 : variant === 'beginner' ? 16 : variant === 'short' ? 12 : 8;
    // Pocket's small sliding yaw also eases to zero at transfer. Otherwise
    // the sinusoidal yaw derivative can reverse the board at the arc ends.
    const steerCue =
      variant === 'edge-pressure-steer'
        ? Math.sin(theta - 0.25) * loadCue
        : progressive
          ? sin ** 3
          : sin;
    // Blending fades the authored yaw separation towards zero at mid-arc,
    // then restores it smoothly. There is no inferred grip/slip transition.
    const slidingAmount = bounded(values.slidingAmount, 0, 1, 1);
    const steeringRad = carved
      ? 0
      : rad(steeringDeg) *
        steerCue *
        amplitude *
        slidingAmount *
        spinFlatGate *
        (turnStyle === 'blend' ? cos ** 2 : 1);
    const flexCue =
      edgeChange === 'retraction'
        ? cos ** 2
        : edgeChange === 'mid-weighting'
          ? cos ** 4
          : edgeChange === 'extension'
            ? sin ** 2
            : variant === 'edge-pressure-steer'
              ? Math.abs(Math.sin(theta - 0.25)) * loadCue
              : constantTravel
                ? sin ** 2
                : loadCue;
    const flexScale =
      variant === 'beginner'
        ? 0.25
        : family === 'dynamic' || edgeChange === 'retraction'
          ? 0.85
          : edgeChange === 'extension'
            ? 0.75
            : edgeChange === 'mid-weighting'
              ? 0.65
              : 0.55;
    let pocketToeBonusArcDeg = 0;
    if (values.pocketToeEdgeBonus === true && activeEdge === 'toe') {
      const fDeg = Number(values.frontBindingDeg);
      const rDeg = Number(values.rearBindingDeg);
      const posiSum = Number.isFinite(fDeg) && Number.isFinite(rDeg) ? fDeg + rDeg : 0;
      const posiFade = bounded(1 - Math.max(0, posiSum - 6) / 18, 0, 1, 1);
      pocketToeBonusArcDeg =
        posiFade * computeProgressiveToeEdgeBonusDeg(edgeAmplitudeDeg) * loadCue ** 3;
    }
    result = traverseTeachingMotion({
      ...common,
      mode: activeEdge,
      phase: 0.5,
      intensity: flexScale * flexCue * flexAmount,
      edgeAmplitudeDeg: edgeAmplitudeDeg * loadCue + pocketToeBonusArcDeg,
    });
    if (values.pocketToeEdgeBonus === true) {
      result.motion.target.toeEdgeBonusDeg = Number(pocketToeBonusArcDeg.toFixed(3));
    }
    const frontFootPivot = bounded(values.frontFootPivot, 0, 0.5, 0);
    if (frontFootPivot > 0 && Math.abs(steeringRad) > 1e-5) {
      // Shift boardPosition so steering yaw pivots slightly forward toward the leading foot
      // (Levels 1 & 2) while Level 3 & 4 remain pure center pivot (frontFootPivot = 0).
      const leadPivotM = (inSwitchHalf ? -1 : 1) * 0.45 * frontFootPivot;
      result.motion.boardPosition.x += -leadPivotM * Math.sin(steeringRad);
      result.motion.boardPosition.z += leadPivotM * (Math.cos(steeringRad) - 1);
    }
    result.motion.target.frontFootPivot = frontFootPivot;
    if (
      edgeChange !== 'retraction' &&
      activeEdge === 'heel' &&
      values.heelUpright > 0 &&
      Number.isFinite(values.heelUpright) &&
      Array.isArray(values.neutralPelvis) &&
      values.neutralPelvis.length === 3 &&
      values.neutralPelvis.every(Number.isFinite)
    ) {
      // Quiet the carried heel-side body lean without changing the board edge,
      // track, clock or fixed boots. Reference comes from this displayed rig's
      // shared neutral bones, not a copied body-height constant or calibration.
      const weight = bounded(values.heelUpright, 0, 1, 0) * sin ** 2;
      const reference = new THREE.Vector3(...values.neutralPelvis);
      const local = reference.clone().add(result.motion.model.pelvisOffset);
      const carried = local
        .clone()
        .applyQuaternion(result.motion.board)
        .add(result.motion.boardPosition);
      carried.x = THREE.MathUtils.lerp(carried.x, local.x, weight);
      result.motion.model.pelvisOffset.copy(
        carried
          .sub(result.motion.boardPosition)
          .applyQuaternion(result.motion.board.clone().invert())
          .sub(reference),
      );
      const quiet = (q) => {
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(
          result.motion.board.clone().multiply(q),
        );
        const roll = Math.atan2(-up.x, up.y);
        q.premultiply(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -roll * weight),
        );
      };
      quiet(result.motion.pose);
      quiet(result.motion.model.pelvisQuaternion);
      result.motion.target.heelUpright = {
        amount: weight,
        source: 'authored-body-upright-same-board-edge',
        reference: 'displayed-shared-neutral-rig',
        measured: false,
      };
    }
    if (['retraction', 'mid-weighting'].includes(edgeChange)) {
      // The low, flat-edge change must join across heel/toe without a sudden
      // pelvis jump. Blend a common flexed reference into the side-specific
      // arc posture; do not mirror the anatomical coordination on either side.
      const commonChange = stanceTeachingMotion({
        ...common,
        mode: 'ready',
        edge: activeEdge,
        phase: 0,
        intensity: (edgeChange === 'mid-weighting' ? 0.1 * cos ** 4 : 0.6 * cos ** 2) * flexAmount,
      });
      const sideWeight = sin ** 2;
      if (edgeChange === 'retraction' && activeEdge === 'toe') {
        // Carry the upper body inside while the legs lengthen out. The toe
        // side needs its own hip/chest coordination with the fixed bindings.
        result.motion.model.pelvisOffset.x = toeSign * 0.1 * Math.min(flexAmount, 1);
      }
      if (edgeChange === 'mid-weighting') {
        // CASI's combined movement uses a relatively tall arc posture. Carry
        // the body inside the arc, then unroll it over the board while the
        // lower joints retract. A low neutral hip marker alone makes the
        // whole-body model COM drop and cannot establish that coordination.
        // These bounded pelvis targets are illustration choices, not CASI
        // anatomical prescriptions or a sensor/pressure estimator.
        const amount = flexAmount;
        const insideSign = activeEdge === 'toe' ? toeSign : -toeSign;
        result.motion.model.pelvisOffset.y += 0.04 * sideWeight * amount;
        result.motion.model.pelvisOffset.x +=
          (0.08 * toeSign + 0.08 * insideSign * sideWeight) * amount;
        commonChange.model.pelvisOffset.y = 0.035 + 0.02 * amount;
        commonChange.model.pelvisOffset.x = 0.08 * toeSign * amount;
      }
      const sidePose = result.motion.pose.clone(),
        sideOffset = result.motion.model.pelvisOffset.clone();
      const sidePelvis = result.motion.model.pelvisQuaternion.clone();
      result.motion.pose.copy(commonChange.pose).slerp(sidePose, sideWeight);
      result.motion.model.pelvisOffset
        .copy(commonChange.model.pelvisOffset)
        .lerp(sideOffset, sideWeight);
      result.motion.model.pelvisQuaternion
        .copy(commonChange.model.pelvisQuaternion)
        .slerp(sidePelvis, sideWeight);
      result.motion.target.pelvisHeightCm = result.motion.model.pelvisOffset.y * 100;
      if (edgeChange === 'retraction') {
        // Keep the chest quiet in the snow frame; compensate the board roll
        // through the waist rather than carrying the whole trunk with the edge.
        const amount = Math.min(flexAmount, 1),
          extra = Math.max(0, amplitude - 1),
          boardRoll = result.motion.target.boardRollDeg;
        const bodyRoll = -6 * sin * amount,
          localRoll = bodyRoll - boardRoll;
        const highEdgeT = bounded((edgeAmplitudeDeg - 28) / 7, 0, 1, 0),
          highEdge = highEdgeT * highEdgeT * (3 - 2 * highEdgeT);
        const forwardBias = (20 + 1.2 * extra) * amount,
          toeExtension = sideWeight ** (6 - 3 * highEdge);
        const toeUprightDeg = activeEdge === 'toe' ? 4 * sideWeight * highEdge * amount : 0;
        result.motion.pose.setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          rad(localRoll - toeSign * (forwardBias - toeUprightDeg)),
        );
        // Ease out of the posterior ready tuck over the whole arc. A narrow
        // tuck at transfer reads as an extra hip kick through flat base.
        const pelvisBend = 25 - 30 * cos ** 2;
        result.motion.model.pelvisQuaternion.setFromAxisAngle(
          new THREE.Vector3(0, 0, 1),
          rad(localRoll - toeSign * (pelvisBend * amount - toeUprightDeg)),
        );
        const edgeBlend = bounded((edgeAmplitudeDeg - 24) / 4, 0, 1, 0);
        // At larger edge settings, keep the pelvis inside the reachable leg
        // envelope instead of letting a late joint projection create a kick.
        const heelOffset =
          0.075 +
          Math.max(0, 0.197 - (values.halfWidthM ?? 0.145)) * 0.8 * edgeBlend +
          0.07 * highEdge;
        const toeOffset =
          -0.03 * sideWeight +
          (0.15 + 0.01 * extra - 0.04 * highEdge) * toeExtension -
          0.08 * 4 * sideWeight * cos ** 2;
        result.motion.model.pelvisOffset.set(
          toeSign * (activeEdge === 'toe' ? toeOffset : heelOffset * sideWeight) * amount,
          0.1,
          0,
        );
        result.motion.target.quietTorsoDeg = bodyRoll;
        result.motion.target.athleticChestBiasDeg = forwardBias;
        result.motion.target.toeUprightDeg = toeUprightDeg;
        // Keep the teaching cycle in snow contact. An optional airborne snap
        // is a later authoring choice, not a hop on every edge change.
      }
    }
    if (
      variant === 'short' &&
      edgeChange !== 'retraction' &&
      activeEdge === 'toe' &&
      values.shortToeFlex === true
    ) {
      // Short feedback arcs need visible lower-joint work rather than carrying
      // the whole body with the board. Keep the edge, feet and travel recipe.
      const narrow = 1 - bounded((values.corridorWidthM - 2) / 1.5, 0, 1, 1);
      const weight = sin ** 2 * Math.min(amplitude, 1) * (0.5 + 0.5 * narrow);
      result.motion.model.pelvisOffset.y -= 0.12 * weight;
      result.motion.model.pelvisOffset.x -= toeSign * 0.14 * weight;
      const unroll = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 0, 1),
        -rad(result.motion.target.boardRollDeg) * 0.65 * weight,
      );
      result.motion.pose.premultiply(unroll);
      result.motion.model.pelvisQuaternion.premultiply(unroll);
      result.motion.target.shortToeFlex = {
        source: 'authored-short-toe-mid-arc-flex',
        weight,
        measured: false,
      };
      result.motion.target.pelvisHeightCm = result.motion.model.pelvisOffset.y * 100;
    }
    if (variant === 'fore-aft-blocks') {
      const sequence = foreAftRidingSequence(phase);
      const shift =
        bounded(values.foreAftAmplitudeM, 0, 0.07, 0.06) * sequence.bias * Math.min(amplitude, 1);
      result.motion.model.pelvisOffset.z += shift;
      result.motion.target.foreAftPelvisOffsetM = shift;
      result.motion.target.foreAftSource = 'authored-pelvis-displacement-not-load';
      const comTravelM = bounded(values.foreAftComTravelM, 0, 0.275, 0.045);
      result.motion.target.foreAftCom = {
        source: 'authored-whole-body-com-fore-aft',
        offsetM: sequence.bias * comTravelM,
        travelM: comTravelM,
        measured: false,
      };
      result.foreAftRiding = { ...sequence, pelvisShiftM: shift, comTravelM, measured: false };
    } else if (variant === 'fore-aft' || values.foreAft === true) {
      // Along-board movement is independent of the heel/toe flexion target.
      // Boots remain fixed; this is pelvis displacement, not a pressure ratio.
      const shift =
        bounded(values.foreAftAmplitudeM, 0, 0.07, 0.045) *
        Math.sin(theta) *
        Math.min(amplitude, 1);
      result.motion.model.pelvisOffset.z += shift;
      result.motion.target.foreAftPelvisOffsetM = shift;
      result.motion.target.foreAftSource = 'authored-pelvis-displacement-not-load';
    }
    result.position = closedPath?.position ?? {
      x: distance * pathPhase,
      y: 0,
      z: width * Math.sin(theta),
    };
    result.headingRad = pathHeading + steeringRad + Math.PI * switchBlend;
    result.travelDirection = closedPath?.direction ?? unit(distance, dz);
    if (values.pocketLookAhead === true) {
      const sampleTravelDirectionAt = (samplePhase) => {
        const p = ((samplePhase % 1) + 1) % 1;
        if (constantTravel) {
          return closedTurnPath(
            p,
            activeCycles,
            distance,
            widthBase,
            traverseSec / arcSec,
            progressive,
          ).direction;
        }
        const paceP = p + (variable ? (0.16 * Math.sin(2 * Math.PI * p)) / (2 * Math.PI) : 0);
        const thetaP = 2 * Math.PI * activeCycles * paceP;
        const widthP = widthBase * (variable ? 1 + 0.35 * Math.sin(2 * Math.PI * p) : 1);
        const widthDerivP = variable
          ? widthBase * 0.35 * 2 * Math.PI * Math.cos(2 * Math.PI * p)
          : 0;
        const thetaDerivP =
          2 * Math.PI * activeCycles * (variable ? 1 + 0.16 * Math.cos(2 * Math.PI * p) : 1);
        const dzP = widthDerivP * Math.sin(thetaP) + widthP * thetaDerivP * Math.cos(thetaP);
        return unit(distance, dzP);
      };
      const curDir = result.travelDirection;
      const aheadDir = sampleTravelDirectionAt(phase + 0.34 / (2 * activeCycles));
      const rawLookAheadRad = Math.atan2(
        curDir.z * aheadDir.x - curDir.x * aheadDir.z,
        curDir.x * aheadDir.x + curDir.z * aheadDir.z,
      );
      const rawLookAheadDeg = THREE.MathUtils.radToDeg(rawLookAheadRad) * spinFlatGate;
      const lookAheadYawDeg = 22 * Math.tanh(rawLookAheadDeg / 22);
      const laRad = rad(lookAheadYawDeg);
      const cosLa = Math.cos(laRad);
      const sinLa = Math.sin(laRad);
      result.lookDirection = {
        x: curDir.x * cosLa + curDir.z * sinLa,
        y: 0,
        z: -curDir.x * sinLa + curDir.z * cosLa,
      };
      result.motion.target.lookAheadYawDeg = Number(lookAheadYawDeg.toFixed(3));
    }
    result.motion.target.pathHeadingDeg = THREE.MathUtils.radToDeg(pathHeading);
    result.motion.target.boardPathYawDifferenceDeg =
      THREE.MathUtils.radToDeg(steeringRad) + 180 * switchBlend;
    result.motion.target.midRunSwitchTurns = midRunSwitchTurns;
    result.motion.target.inSwitchHalf = inSwitchHalf;
    result.motion.target.turnStyle = turnStyle;
    result.motion.target.slidingAmount = carved ? 0 : slidingAmount;
    result.motion.target.edgeAmplitudeDeg = edgeAmplitudeDeg;
    result.motion.target.turnSize = turnSize;
    result.motion.target.completion = completion;
    result.motion.target.turnPacing = progressive
      ? 'progressive-heading-ramp-v1'
      : constantTravel
        ? 'constant-travel-rounded-turns'
        : 'original-path-clock';
    result.motion.target.authoredPathLengthM = closedPath?.distancePerPhase ?? null;
    result.motion.target.closedTurnSection = closedPath?.section ?? null;
    result.motion.target.traverseBetweenTurnsSec = constantTravel ? traverseSec : 0;
    result.motion.target.pathPhase = pathPhase;
    result.motion.target.edgeChange = edgeChange;
    if (exaggeratedShort || edgeChange === 'retraction') {
      result.motion.target.unweightingMovementAmount = flexAmount;
      result.motion.target.unweightingForceValidated = false;
      result.motion.target.coordinationStatus = exaggeratedShort
        ? 'authored-exaggerated-short-turn-example'
        : 'authored-down-unweighting-example';
    }
    result.motion.target.rotation = rotation;
    result.motion.target.authoredFlexCue = flexCue;
    result.motion.target.pressureCue = variant === 'edge-pressure-steer' ? flexCue : null;
    result.motion.target.pressureCueSource =
      variant === 'edge-pressure-steer' ? 'authored-phase-cue-not-force' : null;
    result.sequence = {
      cycles: activeCycles,
      phase,
      turnIndex: Math.min(2 * activeCycles - 1, Math.floor(2 * activeCycles * phase)),
      turnPhase: phase === 1 ? 1 : (2 * activeCycles * pathPhase) % 1,
      clockTurnPhase: phase === 1 ? 1 : (2 * activeCycles * phase) % 1,
    };
    result.description = carved
      ? 'Follow the drawn arc with the board aligned to its tangent; this illustrates carving but does not solve snow contact.'
      : family === 'dynamic'
        ? 'Link turns with a stronger authored flexion rhythm through each arc.'
        : family === 'counter'
          ? 'Link turns while the upper body counters the authored board steering.'
          : 'Link alternating edges with a small drawn steering difference between the board and travel path.';
    if (turnStyle === 'blend')
      result.description =
        'Blend the drawn board-to-path steering difference into tangent-aligned mid-arc travel, then restore it. Grip and slip are not measured or solved.';
    if (constantTravel && !progressive)
      result.description =
        'Follow rounded closed turns at constant illustrated travel speed, carrying smooth angulation through each flat-base edge change. The path and timing are authored; snow forces are not simulated.';
    if (progressive)
      result.description +=
        ' The shared teaching clock spreads heading rotation through a broad arc, easing in and out while travel speed stays even. This timing is authored, not a reconstruction of one recorded ride.';
    if (closedPath && traverseSec > 0)
      result.description =
        closedPath.section === 'short-traverse'
          ? 'Follow a gently curved diagonal link, rolling smoothly through flat base into the next edge. Travel speed and traverse duration stay unchanged; this is authored teaching motion.'
          : 'Round the arc into a short diagonal traverse, then flow into the next arc. Turn duration and illustrated travel speed stay unchanged.';
    if (values.pocketOpenPosture === true && Number.isFinite(values.upperBodyOpenDeg)) {
      const opening = bounded(
        values.upperBodyOpenDeg,
        RIDER_REST_TORSO_YAW_DEG,
        60,
        RIDER_REST_TORSO_YAW_DEG,
      );
      const noseSign = stance === 'goofy' ? -1 : 1;
      const travelSign = 1 - 2 * switchBlend;
      const pelvisYawDeg =
        noseSign * travelSign * Math.max(0, opening - RIDER_REST_TORSO_YAW_DEG) * 0.25;
      const torsoYawDeg = noseSign * (travelSign * opening - RIDER_REST_TORSO_YAW_DEG);
      if (Math.abs(pelvisYawDeg) > 1e-4) {
        result.motion.model.pelvisQuaternion.premultiply(
          new THREE.Quaternion().setFromAxisAngle(UP, rad(pelvisYawDeg)),
        );
      }
      if (Math.abs(torsoYawDeg) > 1e-4) {
        result.motion.pose.premultiply(
          new THREE.Quaternion().setFromAxisAngle(UP, rad(torsoYawDeg)),
        );
        result.torsoYawRad = rad(torsoYawDeg);
      }
      result.motion.target.upperBodyOpenDeg = opening;
      result.motion.target.pelvisYawDeg = pelvisYawDeg;
      result.motion.target.torsoYawDeg = torsoYawDeg;
      result.motion.target.switchBlend = switchBlend;
      result.motion.target.openingSource = 'pocket-open-posture';
    } else if (
      ['open-completion', 'large'].includes(variant) &&
      Number.isFinite(values.upperBodyOpenDeg)
    ) {
      // Shared pose choice on each lesson's existing track. Cancel the rig's shared
      // neutral opening at zero; open hips less than trunk and shoulders.
      const opening = bounded(values.upperBodyOpenDeg, 0, 60, RIDER_REST_TORSO_YAW_DEG);
      const turnSign = stance === 'goofy' ? -1 : 1;
      const pelvisYawDeg = turnSign * opening * 0.2;
      const torsoYawDeg = turnSign * (opening - RIDER_REST_TORSO_YAW_DEG);
      result.motion.model.pelvisQuaternion.premultiply(
        new THREE.Quaternion().setFromAxisAngle(UP, rad(pelvisYawDeg)),
      );
      result.motion.pose.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, rad(torsoYawDeg)));
      result.torsoYawRad = rad(torsoYawDeg);
      result.motion.target.upperBodyOpenDeg = opening;
      result.motion.target.pelvisYawDeg = pelvisYawDeg;
      result.motion.target.torsoYawDeg = torsoYawDeg;
      result.motion.target.openingSource = 'authored-pose-independent-of-turn-shape';
    }
    if (variant === 'large' && values.shouldersLevelToSnow === true) {
      // Level the shoulder line against the flat snow plane, not the rolled
      // board. Side-bend around the chest's forward axis, preserving its
      // facing/pitch and the explicit pelvis/leg targets. Include setStance's
      // sideways frame and the shared neutral opening exactly once.
      const stanceSign = stance === 'goofy' ? 1 : -1;
      const chest = result.motion.board
        .clone()
        .multiply(result.motion.pose)
        .multiply(new THREE.Quaternion().setFromAxisAngle(UP, (stanceSign * Math.PI) / 2))
        .multiply(
          new THREE.Quaternion().setFromAxisAngle(UP, -stanceSign * rad(RIDER_REST_TORSO_YAW_DEG)),
        );
      const shoulder = new THREE.Vector3(1, 0, 0).applyQuaternion(chest);
      const chestUp = new THREE.Vector3(0, 1, 0).applyQuaternion(chest);
      const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(chest);
      const sideBend = Math.atan2(-shoulder.y, chestUp.y);
      const correction = result.motion.board
        .clone()
        .invert()
        .multiply(new THREE.Quaternion().setFromAxisAngle(forward, sideBend))
        .multiply(result.motion.board);
      result.motion.pose.premultiply(correction);
      result.motion.target.shouldersLevelToSnow = true;
      result.motion.target.shoulderSideBendDeg = THREE.MathUtils.radToDeg(sideBend);
      result.motion.target.shoulderLevelSource = 'authored-side-bend-flat-snow-reference';
      result.motion.target.ribContactValidated = false;
      result.description =
        'Keep the hips in the existing middle position and side-bend through the waist to level the shoulders with the flat teaching snow. Ribs move towards the hip as a visual cue; rib contact and rider biomechanics are not simulated.';
    }
    if (switchTravel)
      result.description =
        'Travel tail-first through authored linked sliding turns; switch is a teaching option, not a reassignment of recorded rider stance.';
    if (edgeChange === 'retraction') {
      result.motion.target.downUnweighting = {
        source: 'authored-steady-com-height-retraction',
        referenceIntensity: 0,
        loweringM: 0.006 * Math.max(0, amplitude - 1),
        stance,
        measured: false,
      };
      result.description =
        'Keep model COM at a steady height above the snow. Keep the upper body quiet as the legs retract underneath and extend out into the next arc. Keep the board on the snow.';
    }
    if (edgeChange === 'extension')
      result.description =
        'Extend towards edge change, then flex into the next arc; up-unweighting is an authored timing cue, not measured loading.';
    if (edgeChange === 'mid-weighting') {
      result.description =
        'From a tall in-arc posture, carry the generic model COM up and over while retracting the lower joints through edge transfer. Mid-weighting is an authored coordination example; snow forces and unweighting are not simulated.';
      result.motion.target.unweightingForceValidated = false;
      result.motion.target.coordinationStatus = 'authored-candidate-not-sensor-validated';
    }
    if (variant === 'variable')
      result.description =
        'Vary drawn turn width and rhythm rather than reproducing one ideal turn shape.';
    if (variant === 'edge-pressure-steer')
      result.description =
        'Build edge first, then a drawn flexion/loading cue and steering response. Timing is authored; pressure and grip are not measured or solved.';
    if (rotation !== 'default') {
      let rotationCue = steeringRad;
      if (rotation === 'counter') {
        // Keep the ordinary linked path, edge changes and lower-body targets.
        // Shift only the authored upper-body cue relative to each half-turn.
        // Zero retains the accepted edge-transfer timing. Actual world
        // opposition is bounded; a shifted cue is not proof of opposition.
        const counterSwingDeg = bounded(values.counterSwingDeg, 0, 29, 28) * Math.min(amplitude, 1);
        const counterTimingPercent = bounded(values.counterTimingPercent, -50, 50, 0);
        const counterTheta = theta - (Math.PI * counterTimingPercent) / 100;
        rotationCue = rad(counterSwingDeg / 2) * Math.sin(counterTheta);
        result.motion.target.counterReference = 'linked-path-tangent';
        result.motion.target.pathComposition = 'linked-turns-with-bounded-counter-cue';
        result.motion.target.counterSwingDeg = counterSwingDeg;
        result.motion.target.counterTimingPercent = counterTimingPercent;
        result.motion.target.counterTimingSource = 'authored-offset-relative-to-edge-change';
        result.motion.target.counterCuePhase = (((counterTheta / Math.PI) % 1) + 1) % 1;
        result.motion.target.counterPhase =
          Math.abs(Math.sin(counterTheta)) < 0.25
            ? counterTimingPercent === 0
              ? 'opposition-at-transfer'
              : 'shifted-upper-body-cue'
            : 'release-and-realign';
        result.motion.target.counterArmPulse = Math.cos(counterTheta) ** 2;
        if (values.counterCue === 'mid-arc') {
          // A sharper, smooth shoulder swing through quarters two and three.
          // Keep the transfer-era recipe above reproducible; this explicit
          // authored option never changes the board path or lower-body solve.
          const twistDeg = bounded(values.counterTwistDeg, 0, 90, 60) * Math.min(amplitude, 1);
          const swing = Math.tanh(3 * Math.cos(counterTheta)) / Math.tanh(3);
          rotationCue = -rad(twistDeg / 2) * swing;
          // Reserve equal axial room for the sharp swing. Only this authored
          // mid-arc pose centers the rig's nose-open rest, fading that offset
          // back out before transfer; the shared default and legs stay intact.
          const centreWeight =
            Math.min(1, 2 * Math.sin(counterTheta) ** 2) * Math.min(1, twistDeg / 30);
          const restOffsetDeg =
            (stance === 'goofy' ? 1 : -1) * RIDER_REST_TORSO_YAW_DEG * centreWeight;
          result.motion.pose.multiply(
            new THREE.Quaternion().setFromAxisAngle(UP, rad(restOffsetDeg)),
          );
          result.motion.target.counterCue = 'mid-arc';
          result.motion.target.counterTwistDeg = twistDeg;
          result.motion.target.counterRestOffsetDeg = restOffsetDeg;
          result.motion.target.counterTimingSource = 'authored-offset-relative-to-mid-turn';
          result.motion.target.counterPhase =
            result.motion.target.counterCuePhase >= 0.25 &&
            result.motion.target.counterCuePhase <= 0.75
              ? 'middle-turn-twist'
              : 'prepare-and-realign';
          result.motion.target.counterArmPulse = twistDeg > 0 ? Math.max(0, 1 - swing ** 2) : 0;
        }
      }
      const yaw =
        rotation === 'lower-body'
          ? -rotationCue
          : rotation === 'counter'
            ? -2 * rotationCue
            : rotation === 'legacy-counter'
              ? -0.5 * steeringRad
              : 0;
      result.motion.pose.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, yaw));
      result.torsoYawRad = yaw;
      result.motion.target.torsoYawDeg = THREE.MathUtils.radToDeg(yaw);
      result.motion.target.armPulse =
        (rotation === 'counter' ? result.motion.target.counterArmPulse : cos ** 2) *
        Math.min(amplitude, 1);
      if (rotation === 'lower-body') {
        // Authored ankle -> knee -> hip anticipation. Both knees sweep with
        // the board steering; the fixed-foot solver keeps bindings planted.
        // These phase offsets are illustration choices, not measured timing.
        const amount = Math.min(amplitude, 1);
        const ankleCueDeg = 6 * Math.sin(theta + 0.4) * amount;
        const kneeCueDeg = 12 * Math.sin(theta + 0.22) * amount;
        const hipCueDeg = 5 * Math.sin(theta + 0.08) * amount;
        const kneeSweepDeg = ankleCueDeg + kneeCueDeg;
        const kneeRate = (6 * Math.cos(theta + 0.4) + 12 * Math.cos(theta + 0.22)) * amount;
        // Keep the teaching arrow's direction for the entire flat -> edge ->
        // flat arc. The knee returns within that arc; its derivative is only
        // the visual emphasis, not a reason to reverse the steering arrow.
        const edgeCyclePhase = (((cycles * phase) % 1) + 1) % 1;
        const steeringDirectionSign = Math.floor(2 * edgeCyclePhase + 1e-10) % 2 === 0 ? 1 : -1;
        const steeringStrength = Math.min(1, Math.abs(kneeRate) / 18);
        result.motion.model.kneePoleYawDeg = kneeSweepDeg;
        result.motion.model.pelvisQuaternion.premultiply(
          new THREE.Quaternion().setFromAxisAngle(UP, rad(hipCueDeg)),
        );
        result.motion.target.lowerBodySteering = {
          source: 'authored-ankle-knee-hip-sequence',
          positionMeasured: false,
          ankleCueDeg,
          kneeCueDeg,
          hipCueDeg,
          kneeSweepDeg,
          kneeRate,
          edgeCyclePhase,
          steeringStrength,
          directionSource: 'authored-full-edge-cycle',
          phaseLeadRad: { ankles: 0.4, knees: 0.22, hips: 0.08, board: 0 },
        };
        result.motion.target.lowerBodySteeringRateSign = Math.sign(kneeRate);
        result.motion.target.lowerBodySteeringDirectionSign = steeringDirectionSign;
        result.motion.target.steeringCycles = cycles;
      }
      result.motion.target.torsoYawSource = 'authored-upper-body-relative-to-board';
      if (rotation === 'lower-body')
        result.description =
          'Ankles initiate the steering cue, knees sweep with it, then hips follow as the board turns beneath a steadier torso. This sequence is authored, not measured muscle timing or force.';
      if (rotation === 'coupled')
        result.description =
          'Carry the upper body with the authored board steering, retaining their relative heading.';
      if (rotation === 'counter')
        result.description =
          'Keep the ordinary linked lower-body turns while shifting the upper-body swing earlier or later relative to edge change. Zero keeps the original transfer cue. Opposing world rotation is bounded and is not guaranteed at every shifted point; muscular action, grip and reaction forces are not simulated.';
      if (rotation === 'counter' && values.counterCue === 'mid-arc')
        result.description =
          'Request a sharp upper-body twist against the board through the middle of each arc, spanning quarters two and three. Amount controls the requested twist; timing shifts its centre. Monty limits the achieved pose, so low amounts or shifted timing may not produce opposing world rotation. Muscular action, grip and turn forces are not simulated.';
    }
  } else if (family === 'pivot' || family === 'steering') {
    const yaw = rad(35) * Math.sin(2 * Math.PI * phase) * amplitude;
    const anchorM = bounded(values.pivotOffsetM, -0.3, 0.3, 0);
    result = staticResult(
      stanceTeachingMotion({ ...common, mode: 'ready', edge, intensity: 0.35, phase: 0 }),
    );
    result.headingRad = yaw;
    result.position = { x: -anchorM * Math.sin(yaw), y: 0, z: anchorM * (1 - Math.cos(yaw)) };
    result.motion.pose.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, -0.3 * yaw));
    result.motion.target.pivotOffsetM = anchorM;
    result.motion.target.torsoYawDeg = THREE.MathUtils.radToDeg(-0.3 * yaw);
    result.description =
      'Rotate the flat board around the drawn centre or binding-biased reference; grip and snow resistance are unmodeled.';
  } else if (family === 'terrain') {
    result = traverseTeachingMotion({
      ...common,
      mode: edge,
      phase,
      intensity: 0.7 * Math.min(amplitude, 1),
    });
    const terrainCue = 0.14 * Math.sin(Math.PI * phase) ** 2;
    result.position.y = terrainCue;
    result.motion.target.terrainHeightM = terrainCue;
    result.motion.target.contactReference = 'authored-local-raised-terrain-not-flat-plane';
    result.description =
      'Flex while the authored support rises, then extend as it lowers. Terrain absorption is drawn geometry; terrain contact forces are not solved.';
  } else if (family === 'open-posture') {
    result = staticResult(
      stanceTeachingMotion({ ...common, mode: 'ready', edge, intensity: 0.35, phase: 0 }),
    );
    const turnSign = stance === 'goofy' ? -1 : 1;
    const pelvisYawDeg =
      bounded(values.pelvisYawDeg, 0, 14, 10) * envelope * Math.min(amplitude, 1);
    const torsoYawDeg = bounded(values.torsoYawDeg, 0, 30, 22) * envelope * Math.min(amplitude, 1);
    result.motion.model.pelvisQuaternion.premultiply(
      new THREE.Quaternion().setFromAxisAngle(UP, rad(turnSign * pelvisYawDeg)),
    );
    result.motion.pose.premultiply(
      new THREE.Quaternion().setFromAxisAngle(UP, rad(turnSign * torsoYawDeg)),
    );
    result.torsoYawRad = rad(turnSign * torsoYawDeg);
    result.motion.target.pelvisYawDeg = turnSign * pelvisYawDeg;
    result.motion.target.torsoYawDeg = turnSign * torsoYawDeg;
    result.motion.target.rotationSource = 'authored-separate-pelvis-and-trunk-targets';
    result.description =
      'Open the pelvis and upper body towards the board nose, keeping both boots on their bindings. Requested joint rotations are constrained by the existing Monty rig.';
  } else if (family === 'ankle') {
    result = staticResult(
      stanceTeachingMotion({
        ...common,
        mode: 'angulation',
        edge,
        intensity: 0.6 * Math.min(amplitude, 1),
        phase,
      }),
    );
    result.description =
      edge === 'heel'
        ? 'Illustrate heel-edge engagement with dorsiflexion and a modest sitting action.'
        : 'Illustrate toe-edge engagement with knee-and-ankle flexion and a more open hip; this is coordinated motion, not an isolated measured ankle angle.';
  } else if (family === 'ollie') {
    result = staticResult(
      stanceTeachingMotion({
        ...common,
        mode: 'ready',
        edge,
        intensity: 0.25 + 0.35 * envelope,
        phase: 0,
      }),
    );
    const airbornePhase = THREE.MathUtils.clamp((phase - 0.25) / 0.5, 0, 1);
    const lift = 0.3 * amplitude * Math.sin(Math.PI * airbornePhase) ** 2;
    result.position = { x: 5 * phase, y: lift, z: 0 };
    result.headingRad = Math.PI / 2;
    result.travelDirection = { x: 1, y: 0, z: 0 };
    const pitch =
      phase < 0.5
        ? rad(12) * Math.sin(Math.PI * airbornePhase)
        : -rad(6) * Math.sin(Math.PI * airbornePhase);
    result.motion.board.setFromAxisAngle(new THREE.Vector3(1, 0, 0), pitch);
    // Ensure the pitched board is above the reference plane during takeoff.
    result.position.y += 0.88 * Math.abs(Math.sin(pitch));
    result.motion.target.airborneIllustrated = lift > 0;
    result.motion.target.boardPitchDeg = THREE.MathUtils.radToDeg(pitch);
    result.description =
      'An authored load, nose-first lift and level landing illustration; takeoff, contact impulses and board rebound are not simulated.';
  } else {
    const mode =
      family === 'stance'
        ? values.flex === false || variant === 'neutral'
          ? 'neutral'
          : 'ready'
        : family;
    result = staticResult(
      stanceTeachingMotion({
        ...common,
        mode,
        edge,
        intensity: mode === 'ready' ? 0.45 * Math.min(amplitude, 1) : Math.min(amplitude, 1),
        phase,
      }),
    );
    result.description =
      family === 'stance'
        ? 'Compare an authored stance reference and modest flexion.'
        : family === 'inclination'
          ? 'Tip the board and the carried posture together around the selected edge.'
          : 'Coordinate the heel-side sitting action or toe-side knee-and-ankle flexion while the board tips.';
  }

  const positionResets = [
    'glide',
    'sideslip',
    'falling-leaf',
    'pendulum',
    'traverse',
    'garland',
    'j-turn',
    'linked',
    'carve',
    'dynamic',
    'counter',
    'ollie',
    'terrain',
  ].includes(family);
  result.motion.source = 'authored-casi-curriculum-teaching';
  result.motion.interpretation =
    'Generic Monty joint-constrained teaching geometry. Paths, edge angles and flexion are authored. Snow contact, pressure, forces, skill and measured rider motion are not inferred.';
  result.motion.target = {
    ...result.motion.target,
    family,
    requestedFamily,
    variant,
    phase,
    amplitude,
    stance,
    positionMeasured: false,
    pressureMeasured: false,
    dynamicEquilibriumValidated: false,
    techniqueValidated: false,
  };
  result.downhillDirection = { x: 1, y: 0, z: 0 };
  result.activeEdge = result.motion.target.edge;
  result.loopReset = {
    resetAtPhaseOne: positionResets,
    travelRepeats: !positionResets,
    poseJoinsAtBoundary:
      !['j-turn'].includes(family) && (variant !== 'moustache' || cycles % 2 === 0),
    interpretation: positionResets
      ? 'The full authored travel path resets at replay end. This reset is not continuous rider travel.'
      : 'A stationary authored loop.',
  };
  if (result.foreAftRiding) {
    const s = result.foreAftRiding;
    result.description =
      `${s.label} · turn ${s.turnInBlock} of ${s.turnsPerBlock} · ${s.turnNumber} of ${s.totalTurns} overall. ` +
      (s.mode === 'centered'
        ? 'Bring the center of mass back between the bindings.'
        : s.mode === 'forward'
          ? 'Keep riding forward with the center of mass toward the nose.'
          : 'Keep riding forward with the center of mass toward the tail.') +
      (s.transitioningTo
        ? ' Ease the stance through the edge change.'
        : ' Hold this stance through the arc.');
  }
  return result;
}

function staticResult(motion) {
  return {
    motion,
    position: { x: 0, y: 0, z: 0 },
    headingRad: 0,
    torsoYawRad: 0,
    travelDirection: { x: 0, y: 0, z: 0 },
  };
}

// Metres across the same mid-board edge projections drawn by the teaching
// snow track. This is an authored geometry witness, not GPS or circle radius.
export function teachingTrackEdges(result, halfWidthM) {
  const yaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    result.headingRad,
  );
  const halfLength = result.motion.target.slidingTrackHalfLengthM;
  if (Number.isFinite(halfLength)) {
    const v = result.travelDirection,
      speed = Math.hypot(v.x, v.z);
    const normal =
      speed > 1e-8
        ? new THREE.Vector3(v.z / speed, 0, -v.x / speed)
        : new THREE.Vector3(Math.cos(result.headingRad), 0, -Math.sin(result.headingRad));
    const centre = result.motion.boardPosition
      .clone()
      .applyQuaternion(yaw)
      .add(new THREE.Vector3(result.position.x, result.position.y, result.position.z));
    const offsets = [];
    for (const x of [-halfWidthM, halfWidthM])
      for (const z of [-halfLength, halfLength]) {
        offsets.push(
          new THREE.Vector3(x, 0, z)
            .applyQuaternion(result.motion.board)
            .applyQuaternion(yaw)
            .dot(normal),
        );
      }
    return [Math.min(...offsets), Math.max(...offsets)].map((offset) => {
      const p = centre.clone().addScaledVector(normal, offset);
      return { x: p.x, y: 0.009, z: p.z };
    });
  }
  return [-halfWidthM, halfWidthM].map((x) => {
    const point = new THREE.Vector3(x, 0, 0)
      .applyQuaternion(result.motion.board)
      .add(result.motion.boardPosition)
      .applyQuaternion(yaw)
      .add(new THREE.Vector3(result.position.x, result.position.y, result.position.z));
    return { x: point.x, y: 0.009, z: point.z };
  });
}

export function teachingSnowTrackRow(result, halfWidthM) {
  const row = snowTrackRow(result, halfWidthM, teachingTrackEdges(result, halfWidthM));
  if (result.hopTraverse) {
    row.airborne = result.hopTraverse.airborne === true;
    row.liftM = result.hopTraverse.liftM;
    row.ghost = result.hopTraverse.ghost;
  }
  return row;
}

export function teachingCorridorBounds(motionAt, halfWidthM, samples = 256) {
  let minZ = Infinity,
    maxZ = -Infinity,
    minX = Infinity,
    maxX = -Infinity;
  for (let i = 0; i <= samples; i++) {
    for (const point of teachingTrackEdges(motionAt(i / samples), halfWidthM)) {
      minZ = Math.min(minZ, point.z);
      maxZ = Math.max(maxZ, point.z);
      minX = Math.min(minX, point.x);
      maxX = Math.max(maxX, point.x);
    }
  }
  return {
    minZ,
    maxZ,
    minX,
    maxX,
    widthM: maxZ - minZ,
    source: 'authored-mid-board-edge-track-corridor',
    positionMeasured: false,
  };
}

export function fitTeachingCorridor(motionAtWidth, requestedM, halfWidthM) {
  if (!Number.isFinite(requestedM) || requestedM < 2 || requestedM > 18)
    throw new Error('Teaching corridor must be 2–18 metres.');
  let halfPathWidthM = requestedM / 2,
    bounds,
    previous = null;
  // Both path axes scale together. The unchanged board adds a small margin,
  // so fit the actual drawn edge trace rather than label its centre half-width.
  for (let i = 0; i < 6; i++) {
    bounds = teachingCorridorBounds((phase) => motionAtWidth(phase, halfPathWidthM), halfWidthM);
    const error = requestedM - bounds.widthM;
    if (Math.abs(error) < 0.0005) break;
    // The rounded closed-turn recipe has a different width parameter from
    // the sinusoidal recipes. Infer its slope instead of assuming 2×.
    const slope =
      previous && Math.abs(halfPathWidthM - previous.pathWidthM) > 1e-8
        ? (bounds.widthM - previous.widthM) / (halfPathWidthM - previous.pathWidthM)
        : 2;
    previous = { pathWidthM: halfPathWidthM, widthM: bounds.widthM };
    halfPathWidthM = Math.max(
      0.3,
      Math.min(20, halfPathWidthM + error / (slope > 0.05 ? slope : 2)),
    );
  }
  bounds = teachingCorridorBounds((phase) => motionAtWidth(phase, halfPathWidthM), halfWidthM);
  if (Math.abs(bounds.widthM - requestedM) > 0.01)
    throw new Error('Teaching path could not fit the requested corridor.');
  return { ...bounds, requestedM, halfPathWidthM };
}

// Reuse the existing moving-reference swivel geometry and its neutral-body
// mapping. This adapter changes coordinate frame, not the teaching mechanics.
export function pocketKnifeMotion(values = {}) {
  if (!values.pocketSwivel) {
    const percent = bounded(values.carvingPercent, 0, 100, values.turnStyle === 'carve' ? 100 : 0);
    return casiLessonMotion({
      ...values,
      progressiveTurnPacing: values.family === 'linked',
      pocketLookAhead: values.family === 'linked',
      pocketToeEdgeBonus: values.family === 'linked',
      turnStyle: percent === 100 ? 'carve' : values.turnStyle === 'blend' ? 'blend' : 'sliding',
      slidingAmount: 1 - percent / 100,
    });
  }
  const scale = 1.76 / 116,
    widthM = bounded(values.pathWidthM, 0.3, 20, 1.6);
  const time = bounded(values.phase, 0, 1, 0) * 16;
  const pose = swivelPose(time, values.variant, values.swivelUpper ?? 'quiet', {
    pathHalfWidth: widthM / scale,
    travelPerSecond: (45 * widthM) / (55 * scale),
    amount: bounded(values.swivelPercent, 0, 200, 100) / 100,
  });
  const result = casiLessonMotion({
    ...values,
    family: 'stance',
    variant: 'neutral',
    edgeAmplitudeDeg: 0,
    phase: 0,
  });
  const heading = pose.heading + Math.PI / 2;
  const separation = Math.atan2(
    Math.sin(pose.shoulderHeading - pose.heading),
    Math.cos(pose.shoulderHeading - pose.heading),
  );
  const restSign = values.stance === 'goofy' ? -1 : 1;
  result.position = { x: pose.boardCenter.y * scale, y: 0, z: -(pose.boardCenter.x - 210) * scale };
  result.headingRad = heading;
  result.travelDirection = { x: Math.cos(pose.pathHeading), y: 0, z: -Math.sin(pose.pathHeading) };
  result.motion.board.identity();
  result.motion.boardPosition.set(0, 0, 0);
  result.motion.pose.setFromAxisAngle(UP, separation - restSign * rad(RIDER_REST_TORSO_YAW_DEG));
  result.motion.model = {
    modeledRest: true,
    verticalCue: 0,
    pelvisQuaternion: new THREE.Quaternion(),
    pelvisOffset: new THREE.Vector3(
      (pose.bodyReference.y - pose.boardCenter.y) * scale,
      0,
      -(pose.bodyReference.x - pose.boardCenter.x) * scale,
    ).applyAxisAngle(UP, -heading),
  };
  result.motion.target = {
    ...result.motion.target,
    family: 'pocket-swivel',
    variant: values.variant,
    phase: values.phase,
    boardRollDeg: 0,
    armPulse: pose.armPulse,
    torsoYawDeg: THREE.MathUtils.radToDeg(separation),
    swivelYawDeg: THREE.MathUtils.radToDeg(pose.relativeYaw),
    pivotReferenceM:
      Math.hypot(pose.reference.x - pose.boardCenter.x, pose.reference.y - pose.boardCenter.y) *
      scale,
    swivelSource: 'existing-swivelPose-moving-reference',
    positionMeasured: false,
    pressureMeasured: false,
    techniqueValidated: false,
  };
  result.activeEdge = 'flat';
  result.description =
    'Existing centre/front-foot/tail swivel geometry, with moving reference and fixed boots. Course guides do not prescribe a metre band for isolated swivel; this is a custom illustration.';
  result.loopReset = {
    resetAtPhaseOne: true,
    travelRepeats: false,
    poseJoinsAtBoundary: true,
    interpretation:
      'The authored path resets after the complete loop; this is not continuous measured travel.',
  };
  return result;
}

// Full authored line, available before the first frame, independent of playback
// speed, frame drops, rewinds and loops. No finish-to-start connector.
export function completeTeachingTrack(
  motionAt,
  halfWidthM,
  samples = 768,
  { leadInOut = 0, visualTrack = false } = {},
) {
  const count = Math.max(16, Math.min(2048, Math.round(samples)));
  const baseRows = Array.from({ length: count + 1 }, (_, i) => {
    const phase = i / count,
      result = motionAt(phase);
    if (visualTrack) return { ...teachingSnowTrackRow(result, halfWidthM), phase };
    const [left, right] = teachingTrackEdges(result, halfWidthM);
    return { phase, centre: { x: result.position.x, y: 0.009, z: result.position.z }, left, right };
  });
  if (!(leadInOut > 0)) return baseRows;
  const start = baseRows[0].centre,
    end = baseRows.at(-1).centre;
  const dx = end.x - start.x,
    dz = end.z - start.z;
  const shiftRow = (row, sign) => ({
    ...row,
    phase: row.phase + sign,
    centre: { x: row.centre.x + sign * dx, y: row.centre.y, z: row.centre.z + sign * dz },
    left: { x: row.left.x + sign * dx, y: row.left.y, z: row.left.z + sign * dz },
    right: { x: row.right.x + sign * dx, y: row.right.y, z: row.right.z + sign * dz },
  });
  const extraCount = Math.round(count * Math.min(1, leadInOut));
  const before = baseRows.slice(count - extraCount, count).map((r) => shiftRow(r, -1));
  const after = baseRows.slice(1, extraCount + 1).map((r) => shiftRow(r, 1));
  return [...before, ...baseRows, ...after];
}
