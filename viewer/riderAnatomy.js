import * as THREE from 'three';

// Animation envelopes, not individual medical ROM measurements. Source rationale
// and the distinction between anatomical facts and model policy: RIDER-ANATOMY.md.
// Anatomical frame: +Y up, +Z anterior, +X rider's left. Feet keep their bind yaw.
export const JOINT_LIMITS = Object.freeze({
  knee: { flexion: [0, 150], planeYawExtended: 2, planeYawFlexed: 25 },
  hip: {
    extension: 20,
    flexionStraightKnee: 90,
    flexionBentKnee: 135,
    adduction: 25,
    abduction: 55,
    rotation: 60,
  },
  ankle: { plantarflexion: 55, dorsiflexion: 30, sideTilt: 20 },
  trunk: { x: [-30, 65], y: [-45, 45], z: [-35, 35] },
  shoulder: { x: [-175, 65], y: [-90, 90], z: [-30, 175] },
  elbow: { flexion: [0, 155], pronation: 85, supination: 90 },
  wrist: { x: [-70, 80], y: [0, 0], z: [-20, 30] },
  neck: { x: [-50, 60], y: [-75, 75], z: [-40, 40] },
  head: { x: [-20, 20], y: [-5, 5], z: [-10, 10] },
});
const rad = THREE.MathUtils.degToRad,
  deg = THREE.MathUtils.radToDeg;
const clamp = THREE.MathUtils.clamp;
const v = (x, y, z) => new THREE.Vector3(x, y, z);

export function signedAngle(a, b, axis) {
  return Math.atan2(axis.dot(a.clone().cross(b)), clamp(a.dot(b), -1, 1));
}

export function limitJointRotation(quaternion, limits, mirror = 1) {
  const e = new THREE.Euler().setFromQuaternion(quaternion, 'YXZ');
  const raw = { x: deg(e.x), y: deg(e.y), z: deg(e.z) * mirror };
  const angles = Object.fromEntries(
    ['x', 'y', 'z'].map((axis) => [axis, clamp(raw[axis], ...limits[axis])]),
  );
  const result = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(rad(angles.x), rad(angles.y), rad(angles.z * mirror), 'YXZ'),
  );
  return { quaternion: result, angles, errorDeg: deg(result.angleTo(quaternion)) };
}

export function hipFlexionLimit(kneeFlexion) {
  const h = JOINT_LIMITS.hip;
  return THREE.MathUtils.lerp(
    h.flexionStraightKnee,
    h.flexionBentKnee,
    clamp(kneeFlexion / 90, 0, 1),
  );
}

// Frames specify the whole segment, not just one vector. A shortest-arc mapping
// alone leaves axial orientation undefined and lets the knee change hinge plane.
export function segmentFrame(down, anterior) {
  const y = down.clone().normalize().negate();
  const x = y.clone().cross(anterior).normalize();
  const z = x.clone().cross(y).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
}

export function solveAnatomicalLeg({
  hip,
  foot,
  upper,
  lower,
  footRotation,
  pelvisRotation,
  desiredKnee,
  side,
}) {
  const l1 = upper.length(),
    l2 = lower.length();
  const axis = foot.clone().sub(hip),
    distance = axis.length();
  const minDistance = Math.sqrt(
    l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(rad(JOINT_LIMITS.knee.flexion[1])),
  );
  if (distance < minDistance || distance > l1 + l2 - 1e-7) return null;
  axis.normalize();
  const flexion = deg(
    Math.acos(clamp((distance * distance - l1 * l1 - l2 * l2) / (2 * l1 * l2), -1, 1)),
  );
  const along = (l1 * l1 - l2 * l2 + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const forward = v(0, 0, 1).applyQuaternion(footRotation);
  const pole = forward.clone().addScaledVector(axis, -forward.dot(axis));
  if (pole.lengthSq() < 1e-8) return null;
  pole.normalize();
  const request = desiredKnee.clone().sub(hip);
  request.addScaledVector(axis, -request.dot(axis));
  const requestedYaw =
    request.lengthSq() > 1e-10 ? signedAngle(pole, request.normalize(), axis) : 0;
  // A footprint-relative bending-plane envelope, NOT measured tibial rotation.
  // It tightens continuously near extension; there is no left/right turn input.
  const yawLimit = rad(
    THREE.MathUtils.lerp(
      JOINT_LIMITS.knee.planeYawExtended,
      JOINT_LIMITS.knee.planeYawFlexed,
      Math.sin(rad(Math.min(flexion, 90))),
    ),
  );
  // A rejected posterior pole must not jump from +limit to -limit at +/-pi.
  // Fade its lateral demand toward the foot-forward plane continuously.
  const forwardYaw = Math.atan2(Math.sin(requestedYaw), Math.max(0.25, Math.cos(requestedYaw)));
  const planeYaw = clamp(forwardYaw, -yawLimit, yawLimit);
  pole.applyAxisAngle(axis, planeYaw);
  const knee = hip.clone().addScaledVector(axis, along).addScaledVector(pole, height);
  const thigh = knee.clone().sub(hip),
    shank = foot.clone().sub(knee);
  const bindHinge = upper.clone().cross(lower).normalize();
  const hinge = thigh.clone().cross(shank).normalize();
  if (hinge.lengthSq() < 1e-8) return null;
  // Match upper-segment and hinge frames. The knee is then ONE signed hinge
  // rotation relative to its flexed bind pose, never a three-axis ball joint.
  const bindFrame = segmentFrame(upper, upper.clone().cross(bindHinge));
  const thighFrame = segmentFrame(thigh, thigh.clone().cross(hinge));
  const hipRotation = thighFrame.clone().multiply(bindFrame.clone().invert());
  const kneeRotation = new THREE.Quaternion().setFromAxisAngle(
    bindHinge,
    rad(flexion) - upper.angleTo(lower),
  );
  const legOrientation = hipRotation.clone().multiply(kneeRotation);
  const ankleRotation = legOrientation.clone().invert().multiply(footRotation);
  // Joint ranges are checked in anatomical parent frames, not world axes.
  const relativeThigh = thighFrame.clone().premultiply(pelvisRotation.clone().invert());
  const e = new THREE.Euler().setFromQuaternion(relativeThigh, 'YXZ');
  const hipAngles = { flexion: -deg(e.x), abduction: deg(e.z) * side, rotation: deg(e.y) };
  const upInFoot = shank
    .clone()
    .negate()
    .normalize()
    .applyQuaternion(footRotation.clone().invert());
  const ankleAngles = {
    dorsiflexion: deg(Math.atan2(upInFoot.z, upInFoot.y)),
    sideTilt: deg(Math.atan2(upInFoot.x, Math.hypot(upInFoot.y, upInFoot.z))),
  };
  const h = JOINT_LIMITS.hip,
    a = JOINT_LIMITS.ankle;
  const feasible =
    hipAngles.flexion >= -h.extension &&
    hipAngles.flexion <= hipFlexionLimit(flexion) &&
    hipAngles.abduction >= -h.adduction &&
    hipAngles.abduction <= h.abduction &&
    Math.abs(hipAngles.rotation) <= h.rotation &&
    ankleAngles.dorsiflexion >= -a.plantarflexion &&
    ankleAngles.dorsiflexion <= a.dorsiflexion &&
    Math.abs(ankleAngles.sideTilt) <= a.sideTilt;
  return {
    knee,
    hipRotation,
    kneeRotation,
    ankleRotation,
    feasible,
    flexion,
    hipAngles,
    ankleAngles,
    planeYawDeg: deg(planeYaw),
    shankErrorDeg: deg(shank.angleTo(foot.clone().sub(desiredKnee))),
  };
}

export function constrainElbow(desired, upper, lower) {
  const hinge = upper.clone().cross(lower).normalize();
  const request = lower.clone().normalize().applyQuaternion(desired);
  request.addScaledVector(hinge, -request.dot(hinge));
  const flexion =
    request.lengthSq() > 1e-10
      ? clamp(
          deg(signedAngle(upper.clone().normalize(), request.normalize(), hinge)),
          ...JOINT_LIMITS.elbow.flexion,
        )
      : deg(upper.angleTo(lower));
  const bend = new THREE.Quaternion().setFromAxisAngle(hinge, rad(flexion) - upper.angleTo(lower));
  // Radius/ulna axial rotation changes hand orientation, not elbow position.
  const residual = bend.clone().invert().multiply(desired);
  const direction = lower.clone().normalize();
  const projected = v(residual.x, residual.y, residual.z).dot(direction);
  let twist = 2 * Math.atan2(projected, residual.w);
  twist = Math.atan2(Math.sin(twist), Math.cos(twist));
  twist = clamp(twist, -rad(JOINT_LIMITS.elbow.pronation), rad(JOINT_LIMITS.elbow.supination));
  const quaternion = bend
    .clone()
    .multiply(new THREE.Quaternion().setFromAxisAngle(direction, twist));
  return { quaternion, flexion, twistDeg: deg(twist), errorDeg: deg(quaternion.angleTo(desired)) };
}

// A wrist orientation constrains the forearm, not the elbow alone. When no
// upper-arm sensor exists, solve the unmeasured shoulder AND the elbow. Choose
// the least departure from the bind pose among fits; this is a pose prior,
// not an additional measurement. A measured upper arm must bypass this solver.
export function solveWristDrivenArm(target, upper, lower, side) {
  const hinge = upper.clone().cross(lower).normalize();
  const restFlexion = deg(upper.angleTo(lower));
  const preferredFlexion = Math.max(restFlexion, 40);
  function candidate(flexion) {
    const elbow = new THREE.Quaternion().setFromAxisAngle(hinge, rad(flexion - restFlexion));
    const requestedShoulder = target.clone().multiply(elbow.clone().invert());
    const shoulder = limitJointRotation(requestedShoulder, JOINT_LIMITS.shoulder, side);
    const actual = shoulder.quaternion.clone().multiply(elbow);
    const errorDeg = deg(actual.angleTo(target));
    const effort = deg(shoulder.quaternion.angleTo(new THREE.Quaternion()));
    const outwardAbductDeg = Math.max(0, shoulder.angles.z);
    return {
      shoulder,
      elbow: { quaternion: elbow, flexion, twistDeg: 0, errorDeg },
      score:
        10000 * errorDeg ** 2 +
        effort ** 2 +
        1.6 * outwardAbductDeg ** 2 +
        0.55 * (flexion - preferredFlexion) ** 2,
    };
  }
  const [min, max] = JOINT_LIMITS.elbow.flexion;
  let best = candidate(restFlexion),
    bestAngle = restFlexion;
  for (let angle = min; angle <= max; angle += 5) {
    const next = candidate(angle);
    if (next.score < best.score) {
      best = next;
      bestAngle = angle;
    }
  }
  // Continuous refinement avoids visible five-degree elbow steps at slow speed.
  let lo = Math.max(min, bestAngle - 5),
    hi = Math.min(max, bestAngle + 5);
  const ratio = (Math.sqrt(5) - 1) / 2;
  let a = hi - ratio * (hi - lo),
    b = lo + ratio * (hi - lo);
  let left = candidate(a),
    right = candidate(b);
  for (let i = 0; i < 24; i++) {
    if (left.score < right.score) {
      hi = b;
      b = a;
      right = left;
      a = hi - ratio * (hi - lo);
      left = candidate(a);
    } else {
      lo = a;
      a = b;
      left = right;
      b = lo + ratio * (hi - lo);
      right = candidate(b);
    }
  }
  const refined = candidate((lo + hi) / 2);
  return refined.score < best.score ? refined : best;
}
