import * as THREE from 'three';

const AXIS = new THREE.Vector3(0, 0, 1);
// Selected from a bounded actual-Monty search with exact boot contacts, fixed
// segment lengths, feasible pelvis targets, and knee/ankle flexion retained.
// These are geometry previews, not CASI-prescribed angles or anatomical ROM.
// 170 remains a requested target: the available candidate reaches about 167
// degrees on both legs. Do not relabel that solved result as 170.
export const TOE_ANGLE_CANDIDATES = Object.freeze({
  150: Object.freeze({ heightM: -0.025, posteriorM: 0.04, pelvisTiltDeg: -10, trunkFlexDeg: -10 }),
  165: Object.freeze({ heightM: -0.025, posteriorM: 0, pelvisTiltDeg: -30, trunkFlexDeg: -30 }),
  170: Object.freeze({ heightM: -0.025, posteriorM: 0.09, pelvisTiltDeg: -35, trunkFlexDeg: -35 }),
});

export function includedAngleDeg(femurVector, trunkVector) {
  const valid = (v) => v?.isVector3 && v.toArray().every(Number.isFinite) && v.lengthSq() > 1e-12;
  if (!valid(femurVector) || !valid(trunkVector)) return null;
  return THREE.MathUtils.radToDeg(femurVector.angleTo(trunkVector));
}

// Replaces only authored body transforms of a toe lesson. Travel, edge angle,
// board asset and heel lessons are retained. The shared neutral is exact at
// both phase endpoints; no numerical search occurs during playback.
export function applyToeAngleCandidate(result, values = {}) {
  const candidate = TOE_ANGLE_CANDIDATES[values.targetDeg];
  if (!candidate || result?.motion?.target?.edge !== 'toe') return result;
  const stance = values.stance === 'goofy' ? 'goofy' : 'regular',
    toeSign = stance === 'goofy' ? 1 : -1;
  const fallbackPhase = Number.isFinite(result.motion.target.phase)
    ? result.motion.target.phase
    : 0;
  const fallbackIntensity = Number.isFinite(result.motion.target.intensity)
    ? result.motion.target.intensity
    : 1;
  const phase = THREE.MathUtils.clamp(
    Number.isFinite(values.phase) ? values.phase : fallbackPhase,
    0,
    1,
  );
  const intensity = THREE.MathUtils.clamp(
    Number.isFinite(values.intensity) ? values.intensity : fallbackIntensity,
    0,
    1,
  );
  const amount = Math.sin(Math.PI * phase) ** 2 * intensity;
  const trunkFlexDeg = THREE.MathUtils.lerp(4, candidate.trunkFlexDeg, amount);
  const pelvisTiltDeg = candidate.pelvisTiltDeg * amount;
  const heightM = THREE.MathUtils.lerp(0.035, candidate.heightM, amount),
    posteriorM = candidate.posteriorM * amount;
  const yaw = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 1, 0),
    Number.isFinite(result.torsoYawRad) ? result.torsoYawRad : 0,
  );
  const pose = yaw.multiply(
    new THREE.Quaternion().setFromAxisAngle(
      AXIS,
      THREE.MathUtils.degToRad(-toeSign * trunkFlexDeg),
    ),
  );
  const targetDeg = Number(values.targetDeg);
  const candidateMetadata = {
    peakTargetDeg: targetDeg,
    amount,
    trajectoryReferenceDeg: THREE.MathUtils.lerp(151.2, targetDeg, amount),
    requestedIncludedAngleDeg: THREE.MathUtils.lerp(151.2, targetDeg, amount),
    targetApplicable: amount > 0.999999,
    source: 'authored-toe-angle-preview',
    positionMeasured: false,
    interpretation:
      'Peak target is reviewed against achieved whole femur-to-trunk angles. The interpolated reference is authored, not a guarantee of solved geometry.',
  };
  return {
    ...result,
    toeCandidate: candidateMetadata,
    motion: {
      ...result.motion,
      pose,
      model: {
        ...result.motion.model,
        pelvisQuaternion: new THREE.Quaternion().setFromAxisAngle(
          AXIS,
          THREE.MathUtils.degToRad(-toeSign * pelvisTiltDeg),
        ),
        pelvisOffset: new THREE.Vector3(-toeSign * posteriorM, heightM, 0),
      },
      target: {
        ...result.motion.target,
        trunkFlexDeg,
        pelvisTiltDeg,
        pelvisHeightCm: heightM * 100,
        toeCandidate: candidateMetadata,
      },
    },
  };
}

export function readToeCandidateGeometry(rider, targetDeg, metadata = {}) {
  const position = (name) => rider?.bones?.[name]?.getWorldPosition(new THREE.Vector3());
  const hips = position('Hips'),
    chest = position('Chest');
  if (!hips || !chest) return null;
  const trunk = chest.sub(hips),
    angles = {};
  for (const side of ['Left', 'Right']) {
    const hip = position(side + 'Hip'),
      knee = position(side + 'Knee');
    angles[side] = hip && knee ? includedAngleDeg(knee.sub(hip), trunk) : null;
  }
  if (Object.values(angles).some((value) => value === null)) return null;
  const peakTargetDeg = Number.isFinite(targetDeg) ? targetDeg : null;
  const residualDeg =
    peakTargetDeg === null
      ? null
      : Object.fromEntries(
          Object.entries(angles).map(([side, angle]) => [side, angle - peakTargetDeg]),
        );
  const targetApplicable = metadata.targetApplicable === true;
  const trajectoryResidualDeg = Number.isFinite(metadata.requestedIncludedAngleDeg)
    ? Object.fromEntries(
        Object.entries(angles).map(([side, angle]) => [
          side,
          angle - metadata.requestedIncludedAngleDeg,
        ]),
      )
    : null;
  const peakLimited =
    targetApplicable &&
    residualDeg !== null &&
    Object.values(residualDeg).some((value) => Math.abs(value) > 1);
  return {
    angles,
    residualDeg,
    trajectoryResidualDeg,
    peakTargetDeg,
    targetApplicable,
    peakLimited,
    source: 'achieved-monty-femur-to-trunk-geometry',
    positionMeasured: false,
    definition:
      'Each hip-to-knee femur direction versus the common Hips-to-Chest trunk direction. Straight is 180 degrees; this is not the hip joint rotation or percent of anatomical ROM.',
  };
}
