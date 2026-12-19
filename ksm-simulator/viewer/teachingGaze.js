import * as THREE from 'three';
import { JOINT_LIMITS, limitJointRotation } from './riderAnatomy.js';

export function teachingFacingSnapshot(rider, boardFrame) {
  if (!rider?.bones?.Chest || !boardFrame?.isObject3D) return null;
  boardFrame.updateWorldMatrix(true, true);
  const boardInverse = boardFrame.getWorldQuaternion(new THREE.Quaternion()).invert();
  const chestForward = new THREE.Vector3(0, 0, 1).applyQuaternion(
    boardInverse.clone().multiply(rider.bones.Chest.getWorldQuaternion(new THREE.Quaternion())),
  );
  const left = rider.bones.LeftShoulder.getWorldPosition(new THREE.Vector3()),
    right = rider.bones.RightShoulder.getWorldPosition(new THREE.Vector3());
  const centre = left.clone().add(right).multiplyScalar(0.5);
  const leadSide = rider.root.userData.leadSide === 'right' ? 'right' : 'left';
  const lead = (leadSide === 'left' ? left : right)
    .clone()
    .sub(centre)
    .applyQuaternion(boardInverse);
  return {
    source: 'achieved-authored-chest-and-shoulder-geometry',
    positionMeasured: false,
    chestForwardBoard: chestForward.toArray(),
    leadingShoulderFromCentreBoard: lead.toArray(),
    leadingShoulderHeelOffsetM: lead.x * (leadSide === 'left' ? 1 : -1),
    leadSide,
  };
}

// Use after setModeledBody and after assigning scene transforms. This follows
// the existing rig's modeled gaze policy, but aims at the horizontal travel
// tangent rather than letting setModeledBody carry a chest-facing rest head.
// The generic neck/head limits stay authoritative; an unreachable request is
// shown with its achieved residual rather than forcing the bones past limits.
export function applyTeachingHeadLook(rider, result, requestedDirection = null) {
  if (!rider?.bones?.Neck?.parent || !rider?.bones?.Head?.parent) return null;
  // An authored look direction never overrides a recorded head/neck stream.
  if (rider.root.userData.fusedRoles?.some((role) => ['rider-head', 'rider-neck'].includes(role)))
    return null;
  const heading = Number.isFinite(result?.headingRad) ? result.headingRad : 0;
  const target = requestedDirection?.isVector3
    ? requestedDirection.clone()
    : new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  if (!target.toArray().every(Number.isFinite) || target.lengthSq() < 1e-12) return null;
  target.normalize();
  rider.root.updateWorldMatrix(true, true);
  const joints = {};
  for (const [name, limits] of [
    ['Neck', JOINT_LIMITS.neck],
    ['Head', JOINT_LIMITS.head],
  ]) {
    const bone = rider.bones[name];
    const parentWorld = bone.parent.getWorldQuaternion(new THREE.Quaternion());
    const localTarget = target.clone().applyQuaternion(parentWorld.invert());
    const requested = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(
        -Math.atan2(localTarget.y, Math.hypot(localTarget.x, localTarget.z)),
        Math.atan2(localTarget.x, Math.max(0.25, localTarget.z)),
        0,
        'YXZ',
      ),
    );
    const constrained = limitJointRotation(requested, limits);
    bone.quaternion.copy(constrained.quaternion);
    bone.updateWorldMatrix(false, true);
    joints[name] = { angles: constrained.angles, errorDeg: constrained.errorDeg, modeled: true };
    if (rider.root.userData.anatomy?.joints)
      rider.root.userData.anatomy.joints[name] = joints[name];
  }
  const actual = new THREE.Vector3(0, 0, 1)
    .applyQuaternion(rider.bones.Head.getWorldQuaternion(new THREE.Quaternion()))
    .normalize();
  const residualDeg = THREE.MathUtils.radToDeg(actual.angleTo(target));
  const receipt = {
    source: 'authored-travel-facing-gaze',
    modeled: true,
    sensorRoles: [],
    requestedWorldDirection: target.toArray(),
    achievedWorldDirection: actual.toArray(),
    residualDeg,
    limited: residualDeg > 1e-6,
    joints,
  };
  rider.root.userData.headGaze = receipt;
  return receipt;
}
