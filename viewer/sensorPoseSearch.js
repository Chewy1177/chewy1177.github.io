import * as THREE from 'three';
import { solveAnatomicalLeg, JOINT_LIMITS, hipFlexionLimit } from './riderAnatomy.js';
const outside = (v, lo, hi) => Math.max(0, lo - v, v - hi);

// Search positions, not a blend back to standing. Rotation remains the supplied
// sensor target. This identifies a feasible estimate, not unique joint positions.
export function searchSensorPelvis(options) {
  const initial = searchFixedRotation(options);
  if (initial.feasible || !(options.maxPelvisAdjustmentDeg > 0))
    return { ...initial, pelvisAdjustmentDeg: 0 };
  let evaluations = initial.evaluations;
  // Search around the observation, never toward a standing quaternion. A
  // bounded correction is an explicit estimate, not a changed sensor sample.
  for (let degrees = 10; degrees <= options.maxPelvisAdjustmentDeg; degrees += 10) {
    let best = null;
    for (const axis of [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
    ])
      for (const sign of [-1, 1]) {
        const delta = new THREE.Quaternion().setFromAxisAngle(
          axis,
          THREE.MathUtils.degToRad(degrees * sign),
        );
        const result = searchFixedRotation({
          ...options,
          rotation: delta.clone().multiply(options.rotation),
          preferredRotation: delta.clone().multiply(options.preferredRotation ?? options.rotation),
        });
        evaluations += result.evaluations;
        if (result.feasible && (!best || result.score < best.score)) best = result;
      }
    if (best)
      return {
        ...best,
        evaluations,
        pelvisAdjustmentDeg: degrees,
        reason: `Anatomical sensor estimate; pelvis target adjusted ${degrees}°; position ambiguous`,
      };
  }
  return { ...initial, evaluations, pelvisAdjustmentDeg: 0 };
}

function searchFixedRotation({
  rotation,
  reference,
  feet,
  hipOffsets,
  upper,
  lower,
  footRotations,
  kneeTargets,
  thighDirections = null,
  preferredRotation = rotation,
}) {
  const centre = feet.Left.clone().add(feet.Right).multiplyScalar(0.5);
  const preferred = reference.clone().sub(centre).applyQuaternion(preferredRotation).add(centre);
  let evaluations = 0,
    bestFeasible = null;
  function evaluate(position) {
    evaluations++;
    const legs = {},
      errors = [];
    let violation = 0;
    for (const [side, sign] of [
      ['Left', 1],
      ['Right', -1],
    ]) {
      const hip = hipOffsets[side].clone().applyQuaternion(rotation).add(position);
      const desiredKnee = thighDirections
        ? hip.clone().add(thighDirections[side])
        : kneeTargets[side];
      const leg = solveAnatomicalLeg({
        hip,
        foot: feet[side],
        upper: upper[side],
        lower: lower[side],
        footRotation: footRotations[side],
        pelvisRotation: rotation,
        desiredKnee,
        side: sign,
      });
      if (!leg)
        return {
          position: position.clone(),
          rotation: rotation.clone(),
          legs,
          feasible: false,
          score: 1000 + position.distanceToSquared(preferred),
        };
      legs[side] = leg;
      errors.push(leg.knee.distanceToSquared(desiredKnee));
      const h = JOINT_LIMITS.hip,
        a = JOINT_LIMITS.ankle;
      violation +=
        outside(leg.hipAngles.flexion, -h.extension, hipFlexionLimit(leg.flexion)) ** 2 +
        outside(leg.hipAngles.abduction, -h.adduction, h.abduction) ** 2 +
        outside(leg.hipAngles.rotation, -h.rotation, h.rotation) ** 2 +
        outside(leg.ankleAngles.dorsiflexion, -a.plantarflexion, a.dorsiflexion) ** 2 +
        outside(leg.ankleAngles.sideTilt, -a.sideTilt, a.sideTilt) ** 2;
    }
    const kneeError = errors.reduce((a, b) => a + b, 0);
    const result = {
      position: position.clone(),
      rotation: rotation.clone(),
      legs,
      feasible: Object.values(legs).every((l) => l.feasible),
      score: kneeError + violation * 0.01 + position.distanceToSquared(preferred) * 0.0001,
      kneeErrorM: Math.sqrt(kneeError / 2),
      violation,
    };
    // Penalty scores guide the search, but cannot decide whether an already
    // discovered valid solution exists. Retain valid intermediate candidates.
    if (result.feasible && (!bestFeasible || result.score < bestFeasible.score))
      bestFeasible = result;
    return result;
  }
  const seeds = [preferred, reference];
  // A known leg-segment direction and pelvis rotation define two spheres
  // for the unmeasured segment. Examine their full intersection circle.
  const centres = ['Left', 'Right'].map((s) =>
    (thighDirections ? feet[s].clone().sub(thighDirections[s]) : kneeTargets[s].clone()).sub(
      hipOffsets[s].clone().applyQuaternion(rotation),
    ),
  );
  const radii = thighDirections ? lower : upper;
  const axis = centres[1].clone().sub(centres[0]),
    d = axis.length(),
    a = radii.Left.length(),
    b = radii.Right.length();
  if (d > 1e-6 && d < a + b && d > Math.abs(a - b)) {
    axis.normalize();
    const along = (a * a - b * b + d * d) / (2 * d),
      c = centres[0].clone().addScaledVector(axis, along);
    let u = preferred.clone().sub(c).addScaledVector(axis, -preferred.clone().sub(c).dot(axis));
    if (u.lengthSq() < 1e-8) u = new THREE.Vector3(1, 0, 0).cross(axis);
    if (u.lengthSq() < 1e-8) u = new THREE.Vector3(0, 1, 0).cross(axis);
    u.normalize();
    const v = axis.clone().cross(u),
      radius = Math.sqrt(Math.max(0, a * a - along * along));
    for (let i = 0; i < 36; i++) {
      const t = (i * Math.PI) / 18;
      seeds.push(
        c
          .clone()
          .addScaledVector(u, Math.cos(t) * radius)
          .addScaledVector(v, Math.sin(t) * radius),
      );
    }
  }
  // Full directional seeds allow recovery when noisy shanks do not intersect.
  for (const height of [0.3, 0.45, 0.6])
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6;
      seeds.push(
        centre
          .clone()
          .add(
            new THREE.Vector3(0, Math.cos(t) * height, Math.sin(t) * height).applyQuaternion(
              rotation,
            ),
          ),
      );
    }
  let candidates = seeds.map(evaluate).sort((a, b) => a.score - b.score),
    best = candidates[0];
  for (const seed of candidates.slice(0, 4)) {
    let p = seed;
    for (const step of [0.08, 0.04, 0.02, 0.01, 0.005])
      for (let repeat = 0; repeat < 2; repeat++) {
        for (const axis of ['x', 'y', 'z'])
          for (const sign of [-1, 1]) {
            const next = p.position.clone();
            next[axis] += step * sign;
            const candidate = evaluate(next);
            if (candidate.score < p.score) p = candidate;
          }
      }
    if (p.score < best.score) best = p;
  }
  best = bestFeasible ?? best;
  return {
    ...best,
    evaluations,
    positionMeasured: false,
    unique: false,
    reason: best.feasible
      ? 'Anatomical sensor estimate; position ambiguous; rotation retained'
      : 'No compatible pose found within the anatomical search; no standing replacement',
  };
}
