import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1);
const bounded = (value, low, high, fallback = low) =>
  THREE.MathUtils.clamp(Number.isFinite(value) ? value : fallback, low, high);
const rotation = (degrees) =>
  new THREE.Quaternion().setFromAxisAngle(Z, THREE.MathUtils.degToRad(degrees));
export const STANCE_TEACHING_MODES = Object.freeze([
  'neutral',
  'ready',
  'inclination',
  'angulation',
]);

// Board +Z points to its nose, +Y is up. Regular riders face -X; goofy face +X.
// This is authored geometry, not a detector, contact simulation or balance test.
// The neutral/ready keys identify candidate stance illustrations, not separate
// established coaching standards. The project will choose one neutral/ready
// reference after visual review; these authored target angles are not a rubric.
export function stanceTeachingMotion(values = {}) {
  const mode = STANCE_TEACHING_MODES.includes(values.mode) ? values.mode : 'neutral';
  const stance = values.stance === 'goofy' ? 'goofy' : 'regular';
  const requestedEdge = ['heel', 'toe', 'mixed'].includes(values.edge) ? values.edge : 'heel';
  const intensity = bounded(values.intensity, 0, 1, 1);
  const phase = bounded(values.phase, 0, 1, 0.5);
  const mixed = requestedEdge === 'mixed';
  const edge = mixed ? (phase < 0.5 ? 'heel' : 'toe') : requestedEdge === 'toe' ? 'toe' : 'heel';
  const edgePhase = mixed ? (phase < 0.5 ? phase * 2 : (phase - 0.5) * 2) : phase;
  const envelope = Math.sin(Math.PI * edgePhase) ** 2;
  const amount = intensity * envelope;
  const halfWidthM = bounded(values.halfWidthM, 0.08, 0.25, 0.145);
  const toeSign = stance === 'goofy' ? 1 : -1;
  const edgeSign = edge === 'toe' ? toeSign : -toeSign;
  const edgeAmplitudeDeg = bounded(values.edgeAmplitudeDeg, 0, 40, 20);
  const rollDeg = -edgeSign * edgeAmplitudeDeg * amount;
  const board = rotation(rollDeg);
  const pivot = new THREE.Vector3(edgeSign * halfWidthM, 0, 0);
  const boardPosition = pivot.clone().sub(pivot.clone().applyQuaternion(board));
  // Illustration candidates, not prescribed joint angles. The tall and lower
  // variants differ through pelvis height and posterior displacement, while the
  // fixed-foot solver retains Monty's segment lengths and anatomical envelopes.
  // Inclination carries a moderately tall fixed posture through the entire roll.
  // CASI's heel-side sitting / toe-side knee-and-ankle flexion descriptions guide
  // distinct targets; they are not signed copies of the same trunk movement.
  let trunkFlexDeg = 0,
    pelvisTiltDeg = 0,
    heightM = 0.075 * intensity,
    posteriorM = 0;
  if (mode === 'ready') {
    trunkFlexDeg = 22 * intensity;
    pelvisTiltDeg = 4 * intensity;
    heightM = -0.14 * intensity;
    posteriorM = 0.085 * intensity;
  } else if (mode === 'inclination' || mode === 'angulation') {
    trunkFlexDeg = 4;
    pelvisTiltDeg = 0;
    heightM = 0.025;
    if (mode === 'angulation') {
      if (edge === 'heel') {
        trunkFlexDeg += 28 * amount;
        pelvisTiltDeg = 5 * amount;
        heightM -= 0.15 * amount;
        posteriorM = 0.1 * amount;
      } else {
        // Open the solved hip while letting knees/ankles take the flexion.
        // Pelvis orientation and chest target stay independent: the chest
        // approaches the board normal with a small authored forward lean.
        trunkFlexDeg -= 2 * amount;
        pelvisTiltDeg = -12 * amount;
        heightM -= 0.035 * amount;
        posteriorM = -0.01 * amount;
      }
    }
  }
  const pose = rotation(-toeSign * trunkFlexDeg);
  const pelvisQuaternion = rotation(-toeSign * pelvisTiltDeg);
  const pelvisOffset = new THREE.Vector3(-toeSign * posteriorM, heightM, 0);
  const compensationDeg = mode === 'angulation' ? -toeSign * (trunkFlexDeg - 4) : 0;
  const target = {
    mode,
    edge,
    requestedEdge,
    stance,
    intensity,
    phase,
    edgePhase,
    envelope,
    edgeAmplitudeDeg,
    boardRollDeg: rollDeg,
    trunkFlexDeg,
    pelvisTiltDeg,
    counterLeanDeg: compensationDeg,
    pelvisHeightCm: pelvisOffset.y * 100,
    baseline: ['inclination', 'angulation'].includes(mode)
      ? 'provisional-taller-fixed'
      : 'stance-candidate',
    positionMeasured: false,
    balanceValidated: false,
  };
  return {
    pose,
    board,
    slope: new THREE.Quaternion(),
    model: { pelvisQuaternion, pelvisOffset, modeledRest: true, verticalCue: 0 },
    boardPosition,
    pivot,
    target,
    source: 'authored-stance-teaching',
    interpretation:
      'Generic constrained rider-only model. Gravity projection is a static reference, not proof of balance, edge pressure, dynamic equilibrium or measured rider motion.',
  };
}

// Analyze achieved scene geometry after Monty's constraint solver. These are
// model readouts, not estimates from IMUs; no detector/quality score is returned.
export function analyzeStanceGeometry(snapshot, boardFrame, pivotWorld) {
  const finite = (vector) =>
    vector?.isVector3 === true && [vector.x, vector.y, vector.z].every(Number.isFinite);
  if (!finite(snapshot?.com) || !finite(pivotWorld) || !boardFrame?.isObject3D) return null;
  boardFrame.updateMatrixWorld(true);
  const normal = new THREE.Vector3(0, 1, 0).transformDirection(boardFrame.matrixWorld);
  const centre = boardFrame.localToWorld(new THREE.Vector3());
  if (!finite(normal) || !finite(centre)) return null;
  const height = snapshot.com.y - pivotWorld.y;
  if (!(height > 0)) return null;
  return {
    boardRollDeg: THREE.MathUtils.radToDeg(Math.atan2(-normal.x, normal.y)),
    comFromContactLeanDeg: THREE.MathUtils.radToDeg(
      Math.atan2(snapshot.com.x - pivotWorld.x, height),
    ),
    comHorizontalOffsetM: snapshot.com.x - centre.x,
    comFromContactOffsetM: snapshot.com.x - pivotWorld.x,
    comHeightM: height,
    gravityProjectionAcrossBoardM: finite(snapshot.projection?.board)
      ? snapshot.projection.board.x
      : null,
    source: 'achieved-generic-rider-geometry',
    positionMeasured: false,
    balanceValidated: false,
    interpretation:
      'Signed across-board geometry in the authored zero-yaw scene. Contact-to-model-COM line is not a torso angle or proof of equilibrium. Equipment mass is excluded.',
  };
}
