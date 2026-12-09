// Continuous Binding Angles & Posi-Posi Biomechanics for Trackk Pocket Knife.
// Adapted from the verified 140/140 V2 Posi-Posi Monty study (v2Solver.mjs) into
// setupRider.js's board frame (+Z nose, +Y up, Regular root.rotation.y = -pi/2).
import * as THREE from 'three';

const DEG2RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

// Exact setupRider.js bind constants (packages/replay/src/analyzer/viewer/setupRider.js:121-136)
const BIND_ANKLE_RAD = 0.18; // +/-10.3132 deg legacy Duck bind pose
const BIND_ANKLE_ROOT = Object.freeze({
  Left: new THREE.Vector3(0.275, 0.085, -0.08),
  Right: new THREE.Vector3(-0.275, 0.085, -0.08),
});
const BIND_ANKLE_QUAT = Object.freeze({
  Left: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), BIND_ANKLE_RAD),
  Right: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -BIND_ANKLE_RAD),
});
// Boot sole disc offset in ankle-local frame (0.08 m anterior, -0.069 m down)
export const BOOT_SOLE_OFFSET = Object.freeze(new THREE.Vector3(0, -0.069, 0.08));
const NOMINAL_STANCE_CM = 54;
const NOMINAL_DISC_HALF_X = 0.275; // Half-stance at 55 cm nominal deck spacing

export const BINDING_STANCE_PRESETS = Object.freeze([
  {
    id: 'duck',
    label: 'Duck',
    short: '+15°/-15°',
    frontDeg: 15,
    rearDeg: -15,
    widthCm: 54,
    frontLiftDeg: 0,
    rearLiftDeg: 0,
    frontCantDeg: 0,
    rearCantDeg: 0,
  },
  {
    id: 'freeride',
    label: 'Freeride',
    short: '+21°/-3°',
    frontDeg: 21,
    rearDeg: -3,
    widthCm: 54,
    frontLiftDeg: 0,
    rearLiftDeg: 0,
    frontCantDeg: 0,
    rearCantDeg: 0,
  },
  {
    id: 'posi',
    label: 'Posi',
    short: '+27°/+12°',
    frontDeg: 27,
    rearDeg: 12,
    widthCm: 52,
    frontLiftDeg: 0,
    rearLiftDeg: 0,
    frontCantDeg: 0,
    rearCantDeg: 0,
  },
  {
    id: 'sbx',
    label: 'SBX',
    short: '+33°/+15°',
    frontDeg: 33,
    rearDeg: 15,
    widthCm: 52,
    frontLiftDeg: 0,
    rearLiftDeg: 0,
    frontCantDeg: 1,
    rearCantDeg: 2,
  },
  {
    id: 'alpine',
    label: 'Alpine',
    short: '+54°/+48°',
    frontDeg: 54,
    rearDeg: 48,
    widthCm: 49,
    frontLiftDeg: 3,
    rearLiftDeg: 6,
    frontCantDeg: 2,
    rearCantDeg: 2,
  },
]);

export function matchBindingPreset(frontDeg, rearDeg) {
  return (
    BINDING_STANCE_PRESETS.find(
      (p) => Math.abs(p.frontDeg - frontDeg) <= 1 && Math.abs(p.rearDeg - rearDeg) <= 1,
    ) ?? null
  );
}

/**
 * Continuous Posi-Posi regime factor p in [0, 1].
 * 0 for Duck (+15/-15 or legacy +/-10.3), ~0.15 Freeride, ~0.58 Soft Posi, ~0.70 SBX, 1.0 Alpine GS.
 */
export function computePosiFactor(frontDeg, rearDeg) {
  const f = clamp(frontDeg, -30, 65);
  const r = clamp(rearDeg, -30, 60);
  const psiBis = 0.5 * (f + r);
  return clamp((0.5 * psiBis + 0.5 * Math.max(0, r + 3)) / 30, 0, 1);
}

/**
 * Continuous lift/cant helper matching V2 biomechanics without a hard step jump:
 * flat 0/0 for softboots, gentle cant for aggressive SBX, ramping smoothly from
 * rearDeg 27..45 deg up to Alpine GS (+3/+6 lift, +2/+2 cant).
 */
export function resolveBindingLiftAndCant(frontDeg, rearDeg) {
  const sbxT = clamp(Math.min(frontDeg - 27, (rearDeg - 9) * 1.5) / 6, 0, 1);
  const alpT = clamp((rearDeg - 27) / 18, 0, 1);
  const s = alpT * alpT * (3 - 2 * alpT);
  return {
    frontLiftDeg: Number((3 * s).toFixed(2)),
    rearLiftDeg: Number((6 * s).toFixed(2)),
    frontCantDeg: Number((1 * sbxT + 1 * s).toFixed(2)),
    rearCantDeg: Number(Math.min(2, 2 * Math.max(sbxT, s)).toFixed(2)),
  };
}

/**
 * Canonical frame helpers between rider.root (+X=left, +Z=anterior) and board assembly (+Z=nose).
 * Regular: root.rotation.y = -pi/2 -> rider +X maps to board +Z (nose), rider +Z maps to board -X (toe).
 * Goofy:   root.rotation.y = +pi/2 -> rider -X maps to board +Z (nose), rider +Z maps to board +X (toe).
 */
export function rootQuaternionForStance(stance) {
  const angle = stance === 'goofy' ? Math.PI / 2 : -Math.PI / 2;
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
}

/**
 * Disc-centered boot & binding placement in board frame for setupRider.setModeledBody().
 * Eliminates the 3.2-3.6 cm heelward sole-offset drift at steep Posi-Posi angles.
 */
export function computeBindingFootTransforms({
  stance = 'regular',
  frontDeg = 15,
  rearDeg = -15,
  stanceWidthCm = NOMINAL_STANCE_CM,
  frontLiftDeg = null,
  rearLiftDeg = null,
  frontCantDeg = null,
  rearCantDeg = null,
} = {}) {
  const isGoofy = stance === 'goofy';
  const noseSignX = isGoofy ? -1 : 1; // +1 Regular (+X_root = nose), -1 Goofy (-X_root = nose)
  const physFrontSide = isGoofy ? 'Right' : 'Left';
  const fDeg = clamp(frontDeg, -30, 65);
  const rDeg = clamp(rearDeg, -30, 60);

  const autoLC = resolveBindingLiftAndCant(fDeg, rDeg);
  const fLift = Number.isFinite(frontLiftDeg) ? frontLiftDeg : autoLC.frontLiftDeg;
  const rLift = Number.isFinite(rearLiftDeg) ? rearLiftDeg : autoLC.rearLiftDeg;
  const fCant = Number.isFinite(frontCantDeg) ? frontCantDeg : autoLC.frontCantDeg;
  const rCant = Number.isFinite(rearCantDeg) ? rearCantDeg : autoLC.rearCantDeg;

  // Bounded stance half-width relative to nominal 54 cm (keeps leg IK comfortably reachable)
  const widthDeltaHalfM = clamp(
    0.045 * Math.tanh(((clamp(stanceWidthCm, 44, 64) - NOMINAL_STANCE_CM) * 0.005) / 0.045),
    -0.045,
    0.045,
  );
  const targetDiscHalfX = NOMINAL_DISC_HALF_X + widthDeltaHalfM;

  const qRoot = rootQuaternionForStance(stance);
  const qRootInv = qRoot.clone().invert();

  const authoredFootOffsets = {};
  const authoredFootRotationDeltas = {};
  const discCentersRoot = {};

  for (const [side, sideSign] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    const isPhysFront = side === physFrontSide;
    const psiFootDeg = noseSignX * (isPhysFront ? fDeg : rDeg);
    const alphaPitchDeg = isPhysFront ? -fLift : rLift;
    const gammaCantDeg = sideSign * (isPhysFront ? fCant : rCant);

    const qFootRoot = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(alphaPitchDeg * DEG2RAD, psiFootDeg * DEG2RAD, gammaCantDeg * DEG2RAD, 'YXZ'),
    );
    const hWedge =
      0.132 * Math.abs(Math.sin(alphaPitchDeg * DEG2RAD)) +
      0.079 * Math.abs(Math.sin(gammaCantDeg * DEG2RAD));
    const pDiscRoot = new THREE.Vector3(
      noseSignX * (isPhysFront ? 1 : -1) * targetDiscHalfX,
      0.016 + hWedge,
      0,
    );
    const rotSole = BOOT_SOLE_OFFSET.clone().applyQuaternion(qFootRoot);
    const pAnkleTargetRoot = pDiscRoot.clone().sub(rotSole);
    const offsetRoot = pAnkleTargetRoot.sub(BIND_ANKLE_ROOT[side]);
    const offsetBoard = offsetRoot.clone().applyQuaternion(qRoot);

    // setupRider.js applies: footRotation = boardToRoot(deltaBoard) * bindAnkleQuat.
    // Conjugate deltaRoot = qFootRoot * qBind^-1 into board frame so boardToRoot recovers deltaRoot.
    const deltaRoot = qFootRoot.clone().multiply(BIND_ANKLE_QUAT[side].clone().invert());
    const deltaBoard = qRoot.clone().multiply(deltaRoot).multiply(qRootInv);

    authoredFootOffsets[side] = [offsetBoard.x, offsetBoard.y, offsetBoard.z];
    authoredFootRotationDeltas[side] = deltaBoard;
    discCentersRoot[side] = pDiscRoot;
  }

  return {
    authoredFootOffsets,
    authoredFootRotationDeltas,
    discCentersRoot,
    liftAndCant: {
      frontLiftDeg: fLift,
      rearLiftDeg: rLift,
      frontCantDeg: fCant,
      rearCantDeg: rCant,
    },
  };
}

/**
 * Compute continuous Posi-Posi upper/lower body biomechanical adjustments in board frame.
 * Identically zero when p === 0 (Duck baseline), scaling smoothly into Freeride -> Posi -> SBX -> Alpine GS.
 */
export function computePosiStanceKinematics({
  stance = 'regular',
  frontDeg = 15,
  rearDeg = -15,
  boardRollDeg = 0,
  inclinationPercent = 50,
  smoothLoad = 0,
  restTorsoYawDeg = 15,
} = {}) {
  const fDeg = clamp(frontDeg, -30, 65);
  const rDeg = clamp(rearDeg, -30, 60);
  const p = computePosiFactor(fDeg, rDeg);
  const psiBis = 0.5 * (fDeg + rDeg);
  const isGoofy = stance === 'goofy';
  const noseSign = isGoofy ? -1 : 1; // +1 Regular, -1 Goofy (also Y-yaw sign toward nose)

  if (p <= 1e-4) {
    // Handle strongly negative bisector (e.g., tail-biased custom angles like -15/-30) cleanly
    // without disturbing standard Duck (+15/-15, bisector = 0).
    const negBisYaw = psiBis < -6 ? noseSign * clamp(0.65 * psiBis, -28, 0) : 0;
    return {
      posiFactor: 0,
      bisectorDeg: psiBis,
      pelvisYawBoardDeg: Number(negBisYaw.toFixed(2)),
      chestExtraYawBoardDeg: 0,
      pelvisAdvanceBoardZ: 0,
      pelvisHeightDeltaY: 0,
      pelvisLateralShiftBoardX: 0,
      trunkSideBendExtraDeg: 0,
      kneePoleYawBySide: null,
    };
  }

  // Empirical edge sign in Pocket Knife:
  // Regular: boardRollDeg < 0 = Heel, > 0 = Toe. Goofy: boardRollDeg < 0 = Toe, > 0 = Heel.
  // Signed edgeV2Deg: < 0 Heel, > 0 Toe (matches v2Solver.mjs exactly).
  const edgeV2Deg = noseSign * (Number.isFinite(boardRollDeg) ? boardRollDeg : 0);
  const absRoll = Math.abs(edgeV2Deg);
  const fE = clamp(absRoll / 55, 0, 1);
  const sE = Math.tanh(edgeV2Deg / 7);
  const wToe = 0.5 * (1 + sE);
  const wHeel = 1 - wToe;

  const styleBias = clamp(0.85 - 0.75 * (clamp(inclinationPercent, 0, 100) / 100), 0.1, 0.85);
  const fAng = clamp(styleBias * fE, 0, 1);
  const { rearLiftDeg } = resolveBindingLiftAndCant(fDeg, rDeg);
  const dLift = p * clamp((4 - rearLiftDeg) / 4, 0, 1);

  // 1. Open pelvis naturally with binding bisector (~0.78 * bisector), bounded inside hip ROM
  const pelvMagDeg = clamp(
    0.78 * psiBis + 3.5 * p + 3.0 * wToe * fE * p - 3.5 * wHeel * fAng * p,
    -35,
    48,
  );
  const pelvisYawBoardDeg = noseSign * pelvMagDeg;

  // 2. Open chest slightly ahead of pelvis (single owner: subtract setupRider's built-in restTorsoYawDeg)
  const dPsiChest = (13 - 3 * p) * (0.7 + 0.3 * wHeel);
  const targetChestYawMag = clamp(pelvMagDeg + dPsiChest, -45, 58);
  // Extra yaw relative to setupRider's existing noseSign * restTorsoYawDeg
  const chestExtraYawBoardDeg = noseSign * Math.max(0, targetChestYawMag - restTorsoYawDeg) * p;

  // 3. Travel-axis hip advance along board +Z (noseward) & leg-length / rear-lift compensation
  const pelvisAdvanceBoardZ =
    (0.018 + 0.048 * p * (0.65 + 0.35 * wToe) - 0.022 * wHeel * fAng * p - 0.01 * dLift * wHeel) *
    p;
  // Slightly taller pelvis in steep Posi avoids rear-ankle >30 deg dorsiflexion wall
  const pelvisHeightDeltaY = (0.032 * p + 0.016 * dLift) * (0.6 + 0.4 * smoothLoad);
  // Subtle lateral neutralization in steep Posi keeps rear ankle comfortably < 28 deg
  const toeBoardSign = isGoofy ? 1 : -1;
  const pelvisLateralShiftBoardX =
    -toeBoardSign * (0.042 * p * (1 - 0.45 * wToe * smoothLoad) + 0.012 * dLift * wHeel);

  // 4. Extra thoracic-lumbar lateral C-bend on heelside angulation (reduces waist fold in Posi)
  // Applied in board roll direction (opposite board roll when angulating)
  const insideSign = -boardRollDeg >= 0 ? 1 : -1;
  const trunkSideBendExtraDeg = insideSign * (6.5 * p * styleBias * smoothLoad * wHeel);

  // 5. Rear-knee-behind-front-knee-pit tuck (per-side knee pole yaw in rotated foot frame)
  // Front foot: subtle outward tracking (-3 deg toward heel edge); Rear foot: +12..14 deg tuck behind front knee pit!
  const frontSide = isGoofy ? 'Right' : 'Left';
  const rearSide = isGoofy ? 'Left' : 'Right';
  const frontKneeYaw = -noseSign * (2.5 * p + 2.5 * wToe * fE * p);
  const rearKneeYaw = noseSign * (13.0 * p * (0.55 + 0.45 * fE) * (0.45 + 0.55 * styleBias));
  const kneePoleYawBySide = {
    [frontSide]: Number(frontKneeYaw.toFixed(2)),
    [rearSide]: Number(rearKneeYaw.toFixed(2)),
  };

  return {
    posiFactor: Number(p.toFixed(3)),
    bisectorDeg: Number(psiBis.toFixed(1)),
    pelvisYawBoardDeg: Number(pelvisYawBoardDeg.toFixed(2)),
    chestExtraYawBoardDeg: Number(chestExtraYawBoardDeg.toFixed(2)),
    pelvisAdvanceBoardZ: Number(pelvisAdvanceBoardZ.toFixed(4)),
    pelvisHeightDeltaY: Number(pelvisHeightDeltaY.toFixed(4)),
    pelvisLateralShiftBoardX: Number(pelvisLateralShiftBoardX.toFixed(4)),
    trunkSideBendExtraDeg: Number(trunkSideBendExtraDeg.toFixed(2)),
    kneePoleYawBySide,
  };
}
