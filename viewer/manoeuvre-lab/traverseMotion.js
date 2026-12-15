import * as THREE from 'three';
import { stanceTeachingMotion } from '/viewer/stanceTeachingMotion.js';

const UP = new THREE.Vector3(0, 1, 0);
const NOSE = new THREE.Vector3(0, 0, 1);
const clamp = (value, low, high, fallback) =>
  THREE.MathUtils.clamp(Number.isFinite(value) ? value : fallback, low, high);

// Authored flexion while travelling on one engaged edge. This illustrates a
// coaching exercise; it does not infer pressure, grip, forces or riding skill.
// motion is in the travel group's local frame. Put that group at position with
// headingRad around +Y; do not apply heading a second time to motion.board.
export function traverseTeachingMotion(values = {}) {
  const mode = values.mode === 'toe' ? 'toe' : 'heel';
  const edge = mode;
  const stance = values.stance === 'goofy' ? 'goofy' : 'regular';
  const phase = clamp(values.phase, 0, 1, 0);
  const intensity = clamp(values.intensity, 0, 1, 1);
  const maxEdgeDeg = clamp(values.maxEdgeAmplitudeDeg, 40, 68, 40);
  const edgeAmplitudeDeg = clamp(values.edgeAmplitudeDeg, 0, maxEdgeDeg, 20);
  // The cycle starts and finishes at the taller pose, with zero flex velocity.
  const flexPhase = Math.sin(Math.PI * phase) ** 2;
  const amount = flexPhase * intensity;
  const stanceValues = {
    mode: 'angulation',
    edge,
    stance,
    phase: 0.5,
    intensity: 1,
    edgeAmplitudeDeg,
    maxEdgeAmplitudeDeg: maxEdgeDeg,
    halfWidthM: values.halfWidthM,
  };
  const motion = stanceTeachingMotion(stanceValues);
  const toeSign = stance === 'goofy' ? 1 : -1;
  if (edgeAmplitudeDeg > 40) {
    const edgeSign = edge === 'toe' ? toeSign : -toeSign;
    const rollDeg = -edgeSign * edgeAmplitudeDeg;
    motion.board.setFromAxisAngle(NOSE, THREE.MathUtils.degToRad(rollDeg));
    motion.boardPosition.copy(motion.pivot).sub(motion.pivot.clone().applyQuaternion(motion.board));
    motion.target.edgeAmplitudeDeg = edgeAmplitudeDeg;
    motion.target.boardRollDeg = rollDeg;
  }
  let trunkFlexDeg, pelvisTiltDeg, heightM, posteriorM;
  if (edge === 'heel') {
    trunkFlexDeg = 4 + 28 * amount;
    pelvisTiltDeg = 5 * amount;
    heightM = 0.035 - 0.18 * amount;
    posteriorM = 0.1 * amount;
  } else {
    trunkFlexDeg = 4 - 2 * amount;
    pelvisTiltDeg = -20 * amount;
    heightM = 0.035 - 0.06 * amount;
    posteriorM = -0.01 * amount;
  }
  // +X is the common downhill cue. Reverse across-slope travel when the
  // local contact edge is +X, so the contact and lean are always uphill -X.
  // This preserves anatomical heel/toe identity rather than relabeling edges.
  const headingRad = motion.pivot.x > 0 ? Math.PI : 0;
  const travelSign = motion.pivot.x > 0 ? -1 : 1;
  const position = { x: 0, y: 0, z: travelSign * 8 * phase };
  const torsoYawRad = 0;
  const trunk = new THREE.Quaternion().setFromAxisAngle(
    NOSE,
    THREE.MathUtils.degToRad(-toeSign * trunkFlexDeg),
  );
  motion.pose = new THREE.Quaternion().setFromAxisAngle(UP, torsoYawRad).multiply(trunk);
  motion.model = {
    pelvisQuaternion: new THREE.Quaternion().setFromAxisAngle(
      NOSE,
      THREE.MathUtils.degToRad(-toeSign * pelvisTiltDeg),
    ),
    pelvisOffset: new THREE.Vector3(-toeSign * posteriorM, heightM, 0),
    modeledRest: true,
    verticalCue: 0,
  };
  motion.target = {
    ...motion.target,
    mode,
    phase,
    flexPhase,
    intensity,
    trunkFlexDeg,
    pelvisTiltDeg,
    pelvisHeightCm: heightM * 100,
    headingDeg: THREE.MathUtils.radToDeg(headingRad),
    counterLeanDeg: -toeSign * (trunkFlexDeg - 4),
    requestedEdgeAmplitudeDeg: edgeAmplitudeDeg,
    torsoYawDeg: THREE.MathUtils.radToDeg(torsoYawRad),
    baseline: 'provisional-traverse-reference',
    pressureMeasured: false,
    dynamicEquilibriumValidated: false,
  };
  motion.source = 'authored-traverse-teaching';
  motion.interpretation =
    'Generic constrained rider on an authored moving path. Edge angle, flexion and steering are drawn inputs; grip, pressure and turn forces are not solved.';
  const description = `${edge === 'toe' ? 'Toe' : 'Heel'} edge traverse: extend, flex, then extend while the board remains tipped on the uphill edge.`;
  return {
    stanceValues,
    motion,
    position,
    headingRad,
    torsoYawRad,
    flexPhase,
    description,
    travelDirection: { x: 0, y: 0, z: travelSign },
    downhillDirection: { x: 1, y: 0, z: 0 },
    loopReset: {
      travelRepeats: false,
      resetAtPhaseOne: true,
      displacementM: 8,
      interpretation:
        'Playback repeats an authored eight-metre path. Its position resets at the loop boundary; flexion, heading and edge pose are continuous.',
    },
  };
}
