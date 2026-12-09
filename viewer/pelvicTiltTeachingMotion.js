import * as THREE from 'three';
import { pelvicMovementExample } from './pelvicMovementExample.js';
import { stanceTeachingMotion } from './stanceTeachingMotion.js';
import { RIDER_NEUTRAL_ARM_SPREAD_DEG } from './riderStanceDefaults.js';

// One captured authored posture; only the pelvis target varies with phase.
// Relative trunk must compensate to preserve the chosen chest attitude.
export function pelvicTiltTeachingMotion(profile, phase = 0) {
  const p = Number.isFinite(phase) ? ((phase % 1) + 1) % 1 : 0;
  const tilt =
    profile.tiltMin + ((profile.tiltMax - profile.tiltMin) * (1 + Math.cos(2 * Math.PI * p))) / 2;
  const motion = pelvicMovementExample(
    {
      pelvisTilt: tilt,
      pelvisHeight: profile.pelvisHeight,
      edgeInclination: profile.edgeInclination,
    },
    profile.stance,
    { holdChest: true, chestPitchDeg: profile.heldChestAngle },
  );
  const edging = stanceTeachingMotion({
    stance: profile.stance,
    halfWidthM: profile.halfWidthM ?? 0.145,
    edge: profile.edgeInclination < 0 ? 'heel' : 'toe',
    edgeAmplitudeDeg: Math.abs(profile.edgeInclination),
    phase: 0.5,
  });
  return {
    ...motion,
    model: { ...motion.model, holdPelvisHeight: profile.holdPelvisHeight === true },
    boardPosition: edging.boardPosition,
    pivot: edging.pivot,
    target: { ...motion.target, boardRollDeg: edging.target.boardRollDeg },
    phase: p,
    source: 'captured-authored-pelvic-tilt-loop',
    positionMeasured: false,
  };
}

// Display-only shoulder placement, applied after each solved authored pose.
// Upper arms reach modestly forward/down in the chest's anatomical frame.
export function relaxedTeachingArmAxes(pulse = 0, restSpread = RIDER_NEUTRAL_ARM_SPREAD_DEG) {
  const spread = restSpread + 5 * THREE.MathUtils.clamp(Number.isFinite(pulse) ? pulse : 0, 0, 1);
  return { left: { z: spread }, right: { z: -spread } };
}

export function clearPelvicTeachingArms(rider, placement = 'forward-down') {
  for (const side of ['Left', 'Right'])
    rider.bones[side + 'Shoulder'].quaternion.setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -THREE.MathUtils.degToRad(placement === 'raised-forward' ? 60 : 25),
    );
  rider.root.updateMatrixWorld(true);
}
