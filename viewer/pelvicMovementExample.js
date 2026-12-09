import * as THREE from 'three';
import { stanceTeachingMotion } from './stanceTeachingMotion.js';

const rad = THREE.MathUtils.degToRad,
  deg = THREE.MathUtils.radToDeg;
const bounded = (value, min, max) =>
  THREE.MathUtils.clamp(Number.isFinite(value) ? value : 0, min, max);
const sagittal = (q) => deg(new THREE.Euler().setFromQuaternion(q, 'YXZ').x);

// Authored anatomical targets. +X is rider-left: positive rotation pitches the
// superior pelvis/trunk axis toward anterior +Z. These are not sensor measures.
export function pelvicMovementExample(
  values = {},
  stance = 'regular',
  { holdChest = false, chestPitchDeg = 0 } = {},
) {
  const target = {
    pelvisTiltDeg: bounded(values.pelvisTilt, -15, 15),
    trunkFlexDeg: bounded(values.trunkFlex, -15, 35),
    pelvisHeightCm: bounded(values.pelvisHeight, -10, 5),
    inclinationDeg: bounded(values.edgeInclination, -35, 35),
  };
  // Neutral chest attitude is an authored reference, not anatomical calibration.
  if (holdChest) target.trunkFlexDeg = bounded(chestPitchDeg, 0, 30) - target.pelvisTiltDeg;
  const root = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    stance === 'goofy' ? Math.PI / 2 : -Math.PI / 2,
  );
  const toBoard = (angle) =>
    root
      .clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad(angle)))
      .multiply(root.clone().invert());
  // Reuse the existing stance-aware edge pivot; preserve all joint targets in
  // the board frame as the entire rider and equipment incline together.
  const edgeMotion = stanceTeachingMotion({
    mode: 'inclination',
    stance,
    edge: target.inclinationDeg < 0 ? 'heel' : 'toe',
    edgeAmplitudeDeg: Math.abs(target.inclinationDeg),
    phase: 0.5,
  });
  return {
    pose: toBoard(target.pelvisTiltDeg + target.trunkFlexDeg),
    board: edgeMotion.board,
    boardPosition: edgeMotion.boardPosition,
    slope: new THREE.Quaternion(),
    model: {
      pelvisQuaternion: toBoard(target.pelvisTiltDeg),
      pelvisOffset: new THREE.Vector3(0, target.pelvisHeightCm / 100, 0),
      modeledRest: false,
      verticalCue: 0,
    },
    target,
  };
}

// Report the solved rig, not the requested pose. Spine + chest are aggregate
// handles: their combined relative rotation is not an isolated lumbar measure.
export function pelvicMovementReceipt(rider, target) {
  rider.root.updateMatrixWorld(true);
  const b = rider.bones;
  const rootWorld = rider.root.getWorldQuaternion(new THREE.Quaternion());
  const pelvisWorld = b.Hips.getWorldQuaternion(new THREE.Quaternion());
  const chestWorld = b.Chest.getWorldQuaternion(new THREE.Quaternion());
  const pelvis = rootWorld.clone().invert().multiply(pelvisWorld);
  const trunk = pelvisWorld.clone().invert().multiply(chestWorld);
  // Fixed boots and unchanged bind offsets expose the neutral pelvis height
  // without hard-coding Monty's proportions or mutating the live pose.
  const foot = rider.root.worldToLocal(b.LeftAnkle.getWorldPosition(new THREE.Vector3()));
  const neutralY = foot.y - b.LeftHip.position.y - b.LeftKnee.position.y - b.LeftAnkle.position.y;
  const applied = {
    pelvisTiltDeg: sagittal(pelvis),
    trunkFlexDeg: sagittal(trunk),
    pelvisHeightCm: 100 * (b.Hips.position.y - neutralY),
  };
  const boardNormal = new THREE.Vector3(0, 1, 0).applyQuaternion(
    rider.root.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion(),
  );
  applied.inclinationDeg =
    deg(Math.atan2(-boardNormal.x, boardNormal.y)) *
    (rider.root.userData.leadSide === 'right' ? -1 : 1);
  const hips = Object.fromEntries(
    ['Left', 'Right'].map((side) => [
      side.toLowerCase(),
      rider.root.userData.anatomy?.joints?.[`${side}Hip`]?.flexion ?? null,
    ]),
  );
  const limited =
    Object.keys(applied).some((key) => Math.abs(applied[key] - target[key]) > 0.05) ||
    rider.root.userData.legConstraintFeasible === false;
  return {
    requested: { ...target },
    applied,
    hips,
    limited,
    positionMeasured: false,
    source: 'solved-teaching-model',
    chestPitchDeg: sagittal(rootWorld.clone().invert().multiply(chestWorld)),
    pelvisFit: rider.root.userData.anatomy?.pelvisFit ?? null,
    interpretation:
      'Anatomical-frame model angles; trunk relative to pelvis is not isolated lumbar flexion. Generic rig, not rider measurement or a safe-angle assessment.',
  };
}
