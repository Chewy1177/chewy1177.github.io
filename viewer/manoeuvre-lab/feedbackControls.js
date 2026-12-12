import {
  BINDING_STANCE_PRESETS,
  computeBindingFootTransforms,
  computePosiStanceKinematics,
  matchBindingPreset,
} from './pocketStanceKinematics.js';
import {
  COACH_MANEUVER_CATEGORIES,
  COACH_STORY_PRESETS,
  DEFAULT_SWITCH_TURN_COUNT,
  LEVEL_MANDATORY_TURNS,
  POCKET_DEFAULT_SPEED,
  POCKET_KNIFE_VERSION,
  POCKET_OUTFIT_PRESETS,
  POCKET_SPEED_STOPS,
  POCKET_SWITCH_TURN_COUNTS,
  findCoachMoveMeta,
  findCoachPresetById,
  findMandatoryTurnById,
  nextPocketSpeed,
} from './pocketCoachConfig.js';
import {
  solveCasiEdgingTorsoPelvisAngles,
  solvePocketCasiTurnBiomechanics,
} from './pocketCasiBiomechanics.js';
import { DEFAULT_SLOPE_SIDE_TURNS, SLOPE_SIDE_TURN_COUNTS } from './pocketSlopeSideCam.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));
const parseFinite = (val, fallback) =>
  val != null && val !== '' && Number.isFinite(Number(val)) ? Number(val) : fallback;
const quinticSmooth = (t) => {
  const u = clamp(t, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

// Argentina Full-Corpus KSM (6,046 turns) + 36-Clip DJI Video-Coach
// Trackk "Fun & Smooth Aspirational Neutral" (TrackkGoldenNeutralV1):
// 3-Harmonic Fourier surf rhythm, +14.4° (0.04 cycle) ankle->knee->hip phase lead,
// 24° transition knee floor -> 38°–42° shaping flexion, +6.8° ± 2.4° fore/aft wave,
// heelUpright = 0.82 heelside anti-fold, and 0.31x centripetal-balanced lateral stack.
export const KSM_AUTOTUNE_SPEC = Object.freeze({
  schema: 'TrackkGoldenNeutralV1',
  version: 'TrackkGoldenNeutralV1',
  legacyVersion: 'ksm-argentina-6046-v3',
  whipK: 1.08,
  foreAftNeutralDeg: 6.8,
  foreAftSwingDeg: 2.4,
  foreAftEntryPeakDeg: 9.2,
  foreAftExitReleaseDeg: 5.8,
  foreAftCeilingDeg: 12.0,
  sideLeanRatio: 0.31,
  sideLeanNominalDeg: 9.2,
  sideLeanCeilingDeg: 16.0,
  counterFollowRatio: 0.384,
  counterAnticipatoryDeg: 7.6,
  counterYawCeilingDeg: 14.4,
  lowGTransitionEdgeDeg: 8.0,
  kneeFlexFloorDeg: 24.0,
  kneeFlexShapingPeakDeg: 40.2,
  ankleFlexFloorDeg: 16.0,
  ankleFlexPeakDeg: 26.5,
  ankleKneePhaseLeadDeg: 14.4,
  ankleKneePhaseLeadCycle: 0.04,
  heelUpright: 0.82,
  boardTwistCeilingDeg: 20.0,
  boardBendCeilingMm: 28.0,
});

export function whippedSin(theta, whipK = KSM_AUTOTUNE_SPEC.whipK) {
  if (!Number.isFinite(theta)) return 0;
  const k = Number.isFinite(whipK) && whipK > 0.05 ? whipK : KSM_AUTOTUNE_SPEC.whipK;
  const s = Math.sin(theta);
  const shaped = Math.tanh(k * s) / Math.tanh(k);
  // Low-G |edge| < 8° C2 quintic inflection across flat-board zero crossings
  const lowGFrac = clamp(Math.abs(s) / 0.28, 0, 1);
  const c2 = quinticSmooth(lowGFrac);
  return shaped * (0.84 + 0.16 * c2);
}

export function evaluateGoldenNeutralWaveform(uRaw = 0, boardRollDeg = null) {
  const u = (((Number.isFinite(uRaw) ? uRaw : 0) % 1) + 1) % 1;
  const theta = 2 * Math.PI * u;
  const wSin = whippedSin(theta, KSM_AUTOTUNE_SPEC.whipK);
  const effectiveEdgeDeg = Number.isFinite(boardRollDeg) ? boardRollDeg : 28.0 * wSin;
  const absEdge = Math.abs(effectiveEdgeDeg);
  const lowGWeight =
    1 - quinticSmooth(clamp(absEdge / KSM_AUTOTUNE_SPEC.lowGTransitionEdgeDeg, 0, 1));

  // 1. Ankle + Knee + Hip 3-Harmonic Surf Rhythm (+14.4° = 0.04 cycle phase lead, 24° knee floor -> 40.2° peak)
  const phiKnee = 0.06 * Math.PI;
  const phiAnkle = phiKnee - 2 * Math.PI * KSM_AUTOTUNE_SPEC.ankleKneePhaseLeadCycle;
  const phiHip = phiKnee + 2 * Math.PI * 0.02;

  const threeHarmonicFlex = (phi, c1 = 0.46, s1 = 0.06, c2 = 0.04) => {
    const raw =
      0.5 -
      c1 * Math.cos(2 * theta - phi) +
      s1 * Math.sin(2 * theta - phi) -
      c2 * Math.cos(4 * theta - 2 * phi);
    return clamp((raw - 0.075) / 0.925, 0, 1);
  };

  const wKnee = threeHarmonicFlex(phiKnee, 0.46, 0.06, 0.04);
  const wAnkle = threeHarmonicFlex(phiAnkle, 0.46, 0.07, 0.04);
  const wHip = threeHarmonicFlex(phiHip, 0.45, 0.05, 0.05);

  const kneeFlexDeg =
    KSM_AUTOTUNE_SPEC.kneeFlexFloorDeg +
    (KSM_AUTOTUNE_SPEC.kneeFlexShapingPeakDeg - KSM_AUTOTUNE_SPEC.kneeFlexFloorDeg) * wKnee;
  const ankleFlexDeg =
    KSM_AUTOTUNE_SPEC.ankleFlexFloorDeg +
    (KSM_AUTOTUNE_SPEC.ankleFlexPeakDeg - KSM_AUTOTUNE_SPEC.ankleFlexFloorDeg) * wAnkle;
  const hipFlexDeg = 18.5 + 8.5 * wHip;

  // 2. 3-Harmonic Fore/Aft Surf Flow (+6.8° baseline, +9.2° entry nose engagement at u≈0.15 -> +5.8° tail release at u≈0.42)
  const rawForeWave =
    0.82 * Math.sin(2 * theta - 0.32) +
    0.22 * Math.sin(4 * theta - 0.34) +
    0.06 * Math.cos(6 * theta - 0.15);
  const foreAftDeg =
    rawForeWave >= 0
      ? KSM_AUTOTUNE_SPEC.foreAftNeutralDeg +
        KSM_AUTOTUNE_SPEC.foreAftSwingDeg * clamp(rawForeWave / 0.945, 0, 1)
      : KSM_AUTOTUNE_SPEC.foreAftNeutralDeg - 1.0 * clamp(-rawForeWave / 0.925, 0, 1);

  // 3. Centripetal-Balanced Lateral Stack: side(u) = 0.31 * edge(u) with soft tanh ceiling (±9.2° nominal, ±16° max)
  const sideLeanDeg = buildAttenuatedStream(effectiveEdgeDeg * KSM_AUTOTUNE_SPEC.sideLeanRatio, {
    ceiling: KSM_AUTOTUNE_SPEC.sideLeanCeilingDeg,
    knee: KSM_AUTOTUNE_SPEC.sideLeanNominalDeg / KSM_AUTOTUNE_SPEC.sideLeanCeilingDeg,
  });

  // 4. Progressive Torso Lead/Follow (+0.384 follow ratio + 7.6° anticipatory opening across |edge| < 8°)
  const anticipatoryWave = whippedSin(theta + 2 * Math.PI * 0.033, KSM_AUTOTUNE_SPEC.whipK);
  const anticipatoryYawDeg = KSM_AUTOTUNE_SPEC.counterAnticipatoryDeg * anticipatoryWave;

  return {
    u,
    wKnee,
    wAnkle,
    wHip,
    lowGWeight,
    foreAftDeg,
    sideLeanDeg,
    anticipatoryYawDeg,
    kneeFlexDeg,
    ankleFlexDeg,
    hipFlexDeg,
    heelUpright: KSM_AUTOTUNE_SPEC.heelUpright,
  };
}

export function buildAttenuatedStream(
  rawValue,
  optionsOrChannel = {},
  legacyCeiling = 20,
  legacyKnee = 0.72,
) {
  if (!Number.isFinite(rawValue)) return 0;
  const opts =
    typeof optionsOrChannel === 'string'
      ? { ceiling: legacyCeiling, knee: legacyKnee }
      : optionsOrChannel || {};
  const { ceiling = 20, knee = 0.72, deadband = 0.02, prevValue = null, alpha = 0.38 } = opts;
  const sign = Math.sign(rawValue);
  const absRaw = Math.abs(rawValue);
  // Stage 1: micro-jitter deadband
  const stage1 = absRaw <= deadband ? absRaw * (absRaw / Math.max(1e-6, deadband)) : absRaw;
  // Stage 2: >2 Hz high-frequency damping when previous sample is provided
  const stage2 =
    Number.isFinite(prevValue) && alpha > 0 && alpha < 1
      ? Math.abs(prevValue) + alpha * (stage1 - Math.abs(prevValue))
      : stage1;
  // Stage 3: soft-knee tanh saturation
  const cap = Math.max(1e-4, ceiling);
  const kneeVal = cap * clamp(knee, 0.2, 0.95);
  const headroom = Math.max(1e-4, cap - kneeVal);
  const stage3 =
    stage2 <= kneeVal ? stage2 : kneeVal + headroom * Math.tanh((stage2 - kneeVal) / headroom);
  // Stage 4: physical safety clamp
  return sign * Math.min(cap, stage3);
}

export function applyKsmAutoTuneToBoardFlex(
  flex,
  {
    ksmAutoTune = false,
    riderHeightCm = 178,
    riderWeightKg = 76,
    stanceWidthCm,
    boardLengthCm,
  } = {},
) {
  if (!ksmAutoTune || !flex || typeof flex !== 'object') return flex;
  const hCm = clamp(Number(riderHeightCm) || 178, 145, 205);
  const wKg = clamp(Number(riderWeightKg) || 76, 40, 120);
  const propStanceCm = Math.round(hCm * 0.305);
  const sCm = clamp(Number(stanceWidthCm) || propStanceCm, 44, 64);
  const propBoardCm = clamp(Math.round(155 + (hCm - 178) * 0.42 + (wKg - 76) * 0.18), 135, 180);
  const bCm = clamp(Math.round(Number(boardLengthCm) || propBoardCm), 135, 180);
  const loadScale = Math.pow(wKg / 76, 0.65);
  const statureTwistScale = Math.pow(178 / hCm, 0.25);
  const stanceTwistScale = Math.pow(sCm / propStanceCm, 0.35);
  const boardTwistScale = Math.pow(155 / bCm, 0.25);
  const boardBendScale = Math.pow(bCm / 155, 0.45);
  const tunedTwist = buildAttenuatedStream(
    (flex.twist ?? 0) * loadScale * statureTwistScale * stanceTwistScale * boardTwistScale,
    {
      ceiling: KSM_AUTOTUNE_SPEC.boardTwistCeilingDeg,
      knee: 0.72,
    },
  );
  const tunedBend = Math.max(
    0,
    buildAttenuatedStream((flex.bend ?? 0) * loadScale * boardBendScale, {
      ceiling: KSM_AUTOTUNE_SPEC.boardBendCeilingMm,
      knee: 0.75,
    }),
  );
  return {
    ...flex,
    twist: tunedTwist,
    bend: tunedBend,
    riderHeightCm: hCm,
    riderWeightKg: wKg,
    stanceWidthCm: sCm,
    boardLengthCm: bCm,
    ksmAutoTuned: true,
  };
}

export function applyKsmAutoTuneToMotion(result, opts = {}, lesson = {}) {
  if (!opts?.ksmAutoTune || !result?.motion) return result;
  const motion = result.motion;
  const target = motion.target ?? {};
  const boardRollDeg = Number.isFinite(target.boardRollDeg) ? target.boardRollDeg : 0;
  const stanceSign = (opts.stance ?? target.stance) === 'goofy' ? 1 : -1;
  const activeEdge =
    result.activeEdge ?? target.edge ?? opts.edge ?? (boardRollDeg >= 0 ? 'heel' : 'toe');

  const riderHeightCm = clamp(
    Number(opts.riderHeightCm ?? target.riderHeightCm ?? 178) || 178,
    145,
    205,
  );
  const riderWeightKg = clamp(
    Number(opts.riderWeightKg ?? target.riderWeightKg ?? 76) || 76,
    40,
    120,
  );
  const propStanceCm = Math.round(riderHeightCm * 0.305);
  const stanceWidthCm = clamp(
    Math.round(Number(opts.stanceWidthCm ?? target.stanceWidthCm ?? propStanceCm) || propStanceCm),
    44,
    64,
  );
  const stanceDeltaCm = stanceWidthCm - propStanceCm;
  const propBoardCm = clamp(
    Math.round(155 + (riderHeightCm - 178) * 0.42 + (riderWeightKg - 76) * 0.18),
    135,
    180,
  );
  const boardLengthCm = clamp(
    Math.round(Number(opts.boardLengthCm ?? target.boardLengthCm ?? propBoardCm) || propBoardCm),
    135,
    180,
  );
  const hasExplicitInclination =
    opts.inclinationPercent !== undefined &&
    opts.inclinationPercent !== null &&
    opts.inclinationPercent !== '';
  const inclinationPercent = clamp(
    parseFinite(opts.inclinationPercent ?? target.inclinationPercent, 0),
    0,
    100,
  );
  const hasExplicitBindings =
    Number.isFinite(Number(opts.frontBindingDeg)) ||
    Number.isFinite(Number(opts.rearBindingDeg)) ||
    Number.isFinite(Number(target.frontBindingDeg)) ||
    Number.isFinite(Number(target.rearBindingDeg));
  const frontBindingDeg = hasExplicitBindings
    ? clamp(Math.round(parseFinite(opts.frontBindingDeg ?? target.frontBindingDeg, 15)), -30, 65)
    : null;
  const rearBindingDeg = hasExplicitBindings
    ? clamp(Math.round(parseFinite(opts.rearBindingDeg ?? target.rearBindingDeg, -15)), -30, 60)
    : null;
  const inclRatio = inclinationPercent / 100;
  const angRatio = 1 - inclRatio;
  // Low-grip (sliding) athletic flexion boost: when grip is lower, bend ankle/knee/hip more
  // while inclining to keep CoM closer; vanishes identically at 0% and 100% slider endpoints.
  const slidingAmt = clamp(
    Number.isFinite(target.slidingAmount)
      ? target.slidingAmount
      : 1 - clamp(parseFinite(opts.carvingPercent, 50), 0, 100) / 100,
    0,
    1,
  );
  const effAng = clamp(angRatio + 0.16 * slidingAmt * 4 * inclRatio * angRatio, 0, 1);
  const effIncl = 1 - effAng;
  const corridorM = clamp(
    parseFinite(opts.corridorWidthM ?? target.corridorWidthM ?? lesson?.corridorDefaultM, 6.5),
    2,
    18,
  );
  // Squiggles-grounded short-radius dynamic flexion factor: identically 0 for >= 6.0m medium/wide turns,
  // ramping smoothly into deep athletic knee/hip flexion and vertical pump for 2.5m-5.5m short turns.
  const shortness = clamp((6.0 - corridorM) / 3.5, 0, 1);
  const customBody =
    Math.abs(riderHeightCm - 178) > 0.5 ||
    Math.abs(riderWeightKg - 76) > 0.5 ||
    Math.abs(stanceDeltaCm) > 0.5 ||
    Math.abs(boardLengthCm - 155) > 0.5 ||
    inclRatio > 0.01 ||
    hasExplicitBindings;
  const heightRatio = riderHeightCm / 178;
  const statureScale = Math.pow(178 / riderHeightCm, 0.35);
  const massScale = Math.pow(riderWeightKg / 76, 0.18);
  const loadScale = Math.pow(riderWeightKg / 76, 0.65);

  // Evaluate 3-Harmonic TrackkGoldenNeutralV1 ("Fun & Smooth Aspirational Neutral") across normalized turn-pair phase u in [0, 1)
  const phase = Number.isFinite(target.phase) ? target.phase : (opts.phase ?? 0);
  const cycles = Math.max(1, Number(lesson?.cycles ?? opts?.cycles ?? 4));
  const u = (((cycles * phase) % 1) + 1) % 1;
  const golden = evaluateGoldenNeutralWaveform(u, boardRollDeg);
  const lowGWeight = golden.lowGWeight;

  // 1. Centripetal-Balanced Lateral Stack: side(u) = 0.31 * edge(u) with soft tanh ceiling (±9.2° nominal at 28° edge, ±16° max)
  // Down-Unweighting (retraction) already solves steady-COM-height pelvis projection, posterior pelvic tilt,
  // and snow-frame quiet torso in casiLessonMotion.js + feedbackBodyFit.js; preserve its authored pose & pelvis.
  const isRetraction =
    target.downUnweighting?.source === 'authored-steady-com-height-retraction' ||
    Number.isFinite(target.quietTorsoDeg) ||
    opts.edgeChange === 'retraction' ||
    opts.variant === 'retraction';
  const tunedLateralDeg = golden.sideLeanDeg * statureScale * massScale * angRatio;

  // 2. 3-Harmonic Fore/Aft Surf Envelope (+6.8° baseline ± 2.4°: +9.2° early nose engagement at u≈0.15 -> +5.8° tail release at u≈0.42)
  const cyclicForeAftDeg = buildAttenuatedStream(golden.foreAftDeg, {
    ceiling: KSM_AUTOTUNE_SPEC.foreAftCeilingDeg,
    knee: 0.78,
  });

  // 3. Progressive Torso Lead/Follow (+0.384 follow ratio + 7.6° anticipatory opening across |edge|<8°, WHIP_K = 1.08)
  const rawTorsoYawDeg = Number.isFinite(target.torsoYawDeg)
    ? target.torsoYawDeg
    : Number.isFinite(result.torsoYawRad)
      ? (result.torsoYawRad * 180) / Math.PI
      : 0;
  const edgeDecay = 1 - 0.55 * lowGWeight;
  const blendedYawInputDeg =
    Math.abs(rawTorsoYawDeg) > 0.5
      ? rawTorsoYawDeg * KSM_AUTOTUNE_SPEC.counterFollowRatio * edgeDecay +
        0.25 * golden.anticipatoryYawDeg
      : golden.anticipatoryYawDeg * (0.45 + 0.55 * (1 - lowGWeight));
  const tunedTorsoYawDeg = buildAttenuatedStream(blendedYawInputDeg, {
    ceiling: KSM_AUTOTUNE_SPEC.counterYawCeilingDeg,
    knee: 0.74,
  });
  const yawDeltaRad = ((tunedTorsoYawDeg - rawTorsoYawDeg) * Math.PI) / 180;

  // 4. Unified Bend-While-Inclining Kinematics across Up (extension), Mid (swoop), and Pocket Down (retraction)
  const isPocketLesson = Boolean(opts.pocketKnife || lesson?.pocketKnife || lesson?.isPocketKnife);
  const useUnifiedDown = isRetraction && isPocketLesson && hasExplicitInclination;
  const isNormalRiding =
    (!isRetraction || useUnifiedDown) &&
    !result.staticEdging &&
    !result.drill &&
    !target.oneFootRear &&
    !opts.pocketSwivel &&
    target.family !== 'pocket-swivel' &&
    target.family !== 'stance';
  let updatedPelvisHeightCm = target.pelvisHeightCm;
  let updatedHeelUpright = target.heelUpright;
  if (
    isNormalRiding &&
    motion.model?.pelvisOffset?.set &&
    motion.pose?.copy &&
    motion.model?.pelvisQuaternion?.set
  ) {
    const absRoll = Math.abs(boardRollDeg);
    const refAmp = Math.max(8, parseFinite(opts.edgeAmplitudeDeg ?? target.edgeAmplitudeDeg, 20));
    const absLoad = clamp(absRoll / refAmp, 0, 1);
    const smoothLoad = absLoad * absLoad * (3 - 2 * absLoad);
    const ec = opts.edgeChange ?? target.edgeChange ?? 'extension';
    const isDown = useUnifiedDown;
    const posi = hasExplicitBindings
      ? computePosiStanceKinematics({
          stance: stanceSign > 0 ? 'goofy' : 'regular',
          frontDeg: frontBindingDeg,
          rearDeg: rearBindingDeg,
          boardRollDeg,
          inclinationPercent,
          smoothLoad,
        })
      : null;
    const posiP = posi?.posiFactor ?? 0;
    const angUse = isPocketLesson ? effAng : angRatio;
    const inclUse = isPocketLesson ? effIncl : inclRatio;

    let px = 0;
    let py = 0;
    let pz = 0;
    let trunkZDeg = 0;
    let pelvZDeg = 0;
    let pelvZEdgingDeg = 0;
    let pelvSagittalTuckDeg = 0;
    let pelvisCoronalDeg = 0;
    let bioCompletionPulse = 0;

    if (isPocketLesson) {
      const switchTravelSign = Number.isFinite(target.switchBlend)
        ? 1 - 2 * target.switchBlend
        : target.inSwitchHalf
          ? -1
          : 1;
      const bio = solvePocketCasiTurnBiomechanics({
        phase,
        cycles,
        midRunSwitchTurns: Math.round(
          parseFinite(opts.midRunSwitchTurns ?? target.midRunSwitchTurns, 0),
        ),
        travelSign: switchTravelSign,
        stanceSign,
        boardRollDeg,
        refAmpDeg: refAmp,
        corridorM,
        halfWidthM: clamp(parseFinite(opts.halfWidthM ?? target.halfWidthM, 0.1235), 0.1, 0.16),
        edgeChange: isDown ? 'retraction' : ec,
        effAng,
        effIncl,
        amplitude: parseFinite(opts.amplitude ?? target.amplitude, 1),
        riderHeightCm,
        stanceDeltaCm,
        loadScale,
        boardLengthCm,
        cyclicForeAftDeg,
        foreAftNeutralDeg: KSM_AUTOTUNE_SPEC.foreAftNeutralDeg,
        goldenKneeWeight: golden.wKnee,
        posi,
      });
      px = bio.px;
      py = bio.py;
      pz = buildAttenuatedStream(
        motion.model.pelvisOffset.z + bio.foreSurfShiftM + (posi?.pelvisAdvanceBoardZ ?? 0),
        {
          ceiling: bio.pzCeiling,
          knee: 0.78,
        },
      );
      trunkZDeg = bio.trunkZDeg;
      pelvZDeg = bio.pelvZDeg;
      pelvZEdgingDeg = bio.pelvZEdgingDeg ?? pelvZDeg;
      pelvSagittalTuckDeg = bio.pelvSagittalTuckDeg ?? 0;
      pelvisCoronalDeg = bio.pelvisCoronalDeg ?? 0;
      bioCompletionPulse = bio.completionPulse ?? 0;
    } else {
      const toeSign = stanceSign;
      const insideRoll = -boardRollDeg;
      const insideSign = insideRoll >= 0 ? 1 : -1;
      const heelBlend = clamp((-toeSign * insideRoll) / 3.0, -1, 1) * 0.5 + 0.5;
      const isMid = ec === 'mid-weighting';
      const coneEnvelope = clamp(1 - 1.35 * posiP, 0, 1);
      const shortAng = shortness * angUse * coneEnvelope;
      const pxTrans = toeSign * (isMid ? (-0.026 + 0.026 * inclUse) * (1 - 0.65 * posiP) : 0.085);
      const pyTrans = isMid
        ? (-0.056 + 0.048 * inclUse) * (1 - 0.8 * posiP) + 0.028 * posiP
        : 0.062 + 0.006 * inclUse + 0.02 * shortAng;
      const pxInclToe =
        (isMid ? 0.068 * (1 - 0.85 * posiP) : 0.175 * (1 - 0.48 * posiP)) +
        0.0018 * absRoll * (isMid ? 0.3 * (1 - 0.5 * posiP) : 1);
      const pxInclApex =
        insideSign * (pxInclToe * (1 - heelBlend) + (0.015 + 0.0018 * absRoll) * heelBlend);
      const pyInclApex = isMid
        ? 0.044 * (1 - heelBlend) + 0.048 * heelBlend
        : 0.05 * (1 - heelBlend) + 0.068 * heelBlend;
      const pyShortDrop = (isMid ? -0.04 : -0.088) * shortAng;
      const shortHeelwardConeX =
        -toeSign * (0.088 * (1 - heelBlend) + 0.055 * heelBlend) * shortAng;
      const pxAngApex =
        (isMid
          ? insideSign *
            (0.062 * (1 - 0.6 * posiP) * (1 - heelBlend) +
              (0.036 * (1 - 0.45 * posiP) + 0.0015 * absRoll) * heelBlend)
          : insideSign *
            (0.014 * (1 - heelBlend) +
              (0.045 * (1 - 0.35 * posiP) + 0.0015 * absRoll) * heelBlend)) + shortHeelwardConeX;
      const pyAngApex =
        (isMid
          ? 0.038 * (1 - heelBlend) + 0.042 * heelBlend
          : (-0.032 * (1 - heelBlend) + -0.056 * heelBlend) * (1 - 0.65 * posiP)) + pyShortDrop;
      const toeBlendArch = 4 * inclUse * angUse * (1 - heelBlend);
      const pxApex = pxAngApex * angUse + pxInclApex * inclUse - insideSign * 0.032 * toeBlendArch;
      const pyApex = pyAngApex * angUse + pyInclApex * inclUse;
      const lateralHeightScale = clamp(Math.pow(178 / riderHeightCm, 0.3), 0.88, 1.12);
      const pxBase =
        pxTrans * (1 - 0.45 * posiP) + (pxApex - pxTrans * (1 - 0.45 * posiP)) * smoothLoad;
      px = clamp(
        pxTrans * (1 - 0.45 * posiP) +
          (pxBase - pxTrans * (1 - 0.45 * posiP)) * lateralHeightScale +
          (posi?.pelvisLateralShiftBoardX ?? 0),
        -0.24,
        0.24,
      );
      const pyStatureShift = (heightRatio - 1) * 0.032;
      const pyStanceShift = -stanceDeltaCm * 0.001;
      const pyMassCompression = (loadScale - 1) * -0.016 * smoothLoad * angUse;
      const surfRhythmY =
        (golden.wKnee - smoothLoad) *
        (isMid ? 0.012 : -0.015) *
        angUse *
        4 *
        smoothLoad *
        (1 - smoothLoad);
      py = clamp(
        pyTrans +
          (pyApex - pyTrans) * smoothLoad +
          surfRhythmY +
          pyStatureShift +
          pyStanceShift +
          pyMassCompression +
          (posi?.pelvisHeightDeltaY ?? 0) * (1 - 0.55 * inclUse * smoothLoad),
        -0.24,
        posiP > 0.05 ? 0.072 : 0.12,
      );
      if (shortAng > 1e-4 && py < 0.01) {
        const minHeelwardM = Math.max(0, (0.01 - py) * 0.82 + 0.01 * shortAng);
        if (-toeSign * px < minHeelwardM) {
          px = clamp(-toeSign * minHeelwardM, -0.24, 0.24);
        }
      }
      const legL0 = 0.682;
      const maxRadialReach = isMid ? 0.728 : 0.752;
      const curRadial = Math.hypot(px, legL0 + py);
      if (curRadial > maxRadialReach) {
        const k = maxRadialReach / curRadial;
        px *= k;
        py = (legL0 + py) * k - legL0;
      }
      const stanceMobilityScale = clamp(1 - stanceDeltaCm * 0.015, 0.75, 1.2);
      const boardSurfScale = Math.pow(boardLengthCm / 155, 0.35);
      const foreSurfShiftM =
        ((cyclicForeAftDeg - KSM_AUTOTUNE_SPEC.foreAftNeutralDeg) / 2.4) *
        0.012 *
        stanceMobilityScale *
        boardSurfScale;
      const pzCeiling = 0.055 + 0.045 * posiP;
      pz = buildAttenuatedStream(
        motion.model.pelvisOffset.z + foreSurfShiftM + (posi?.pelvisAdvanceBoardZ ?? 0),
        {
          ceiling: pzCeiling,
          knee: 0.78,
        },
      );
      const solvedLegacy = solveCasiEdgingTorsoPelvisAngles({
        boardRollDeg,
        stanceSign,
        heelBlend,
        smoothLoad,
        shortAng,
        effAng: angUse,
        posiP,
        trunkSideBendExtraDeg: posi?.trunkSideBendExtraDeg ?? 0,
      });
      trunkZDeg = solvedLegacy.trunkZDeg;
      pelvZDeg = solvedLegacy.pelvZDeg;
      pelvZEdgingDeg = solvedLegacy.pelvZDeg;
      pelvSagittalTuckDeg = 0;
      pelvisCoronalDeg = 0;
      bioCompletionPulse = 0;
    }
    motion.model.pelvisOffset.set(px, py, pz);
    updatedPelvisHeightCm = py * 100;

    const travelSign = Number.isFinite(target.switchBlend)
      ? 1 - 2 * target.switchBlend
      : target.inSwitchHalf
        ? -1
        : 1;
    const lookAheadYawDeg =
      isPocketLesson && Number.isFinite(target.lookAheadYawDeg) ? target.lookAheadYawDeg : 0;
    // World-turn-direction signed cue (+1 left turn, -1 right turn; switch-consistent in Pocket Knife)
    const turnSignSmooth = Math.tanh(-boardRollDeg / 6.0);
    const worldTurnSmooth = isPocketLesson ? travelSign * turnSignSmooth : turnSignSmooth;
    const deepSquatSteerFade =
      quinticSmooth(clamp((py + 0.115) / 0.065, 0, 1)) * (1 - 0.55 * posiP);
    // Corridor-aware sequential knee steering + Posi-Posi rear-knee-behind-front-knee-pit tuck
    if (motion.model.kneePoleYawDeg == null && motion.model.kneePoleYawBySide == null) {
      const corridorSteerM = clamp(parseFinite(opts.corridorWidthM, 6.5), 2, 18);
      const agilityGain = clamp((13 - corridorSteerM) / 9.5, 0.28, 1.0);
      if (isPocketLesson) {
        const baseSteerScale = 7.0 * agilityGain * (0.4 + 0.6 * angUse) * (1 - 0.5 * posiP);
        const lookNorm = Math.tanh(lookAheadYawDeg / 14.0);
        const leadSteerDeg =
          baseSteerScale * (0.55 * worldTurnSmooth + 0.45 * lookNorm * deepSquatSteerFade);
        const tailSweepDeg =
          2.6 *
          shortness *
          slidingAmt *
          bioCompletionPulse *
          worldTurnSmooth *
          (1 - posiP) *
          deepSquatSteerFade;
        const rearSteerDeg = baseSteerScale * 0.82 * worldTurnSmooth + tailSweepDeg;
        const leftLeadWeight = clamp(0.5 * (1 - stanceSign * travelSign), 0, 1);
        const leftSteer = clamp(
          (posi?.kneePoleYawBySide?.Left ?? 0) +
            leftLeadWeight * leadSteerDeg +
            (1 - leftLeadWeight) * rearSteerDeg,
          -14,
          14,
        );
        const rightSteer = clamp(
          (posi?.kneePoleYawBySide?.Right ?? 0) +
            (1 - leftLeadWeight) * leadSteerDeg +
            leftLeadWeight * rearSteerDeg,
          -14,
          14,
        );
        motion.model.kneePoleYawBySide = {
          Left: Number(leftSteer.toFixed(2)),
          Right: Number(rightSteer.toFixed(2)),
        };
        if (!posi?.kneePoleYawBySide) {
          motion.model.kneePoleYawDeg = Number((0.5 * (leftSteer + rightSteer)).toFixed(2));
        }
      } else {
        const steerYawDeg = 7.0 * agilityGain * turnSignSmooth * (0.4 + 0.6 * angUse);
        if (posi?.kneePoleYawBySide) {
          motion.model.kneePoleYawBySide = {
            Left: Number(
              (posi.kneePoleYawBySide.Left + steerYawDeg * (1 - 0.5 * posiP)).toFixed(2),
            ),
            Right: Number(
              (posi.kneePoleYawBySide.Right + steerYawDeg * (1 - 0.5 * posiP)).toFixed(2),
            ),
          };
        } else {
          motion.model.kneePoleYawDeg = Number(steerYawDeg.toFixed(2));
        }
      }
    }
    if (!Number.isFinite(target.armPulse) || target.armPulse === 0) {
      target.armPulse = Number((0.12 + 0.24 * smoothLoad * (0.65 + 0.35 * angUse)).toFixed(3));
    }

    const Ctor = motion.pose.constructor;
    if (typeof Ctor === 'function') {
      const twistLen = Math.hypot(motion.pose.y, motion.pose.w);
      const qYawOrig =
        twistLen > 1e-8
          ? new Ctor(0, motion.pose.y / twistLen, 0, motion.pose.w / twistLen)
          : new Ctor(0, 0, 0, 1);
      const trunkZRad = (trunkZDeg * Math.PI) / 180;
      const pelvZRad = (pelvZDeg * Math.PI) / 180;
      // Single-owner pelvis yaw: turn openness fades out as Posi bisector yaw takes ownership.
      const openDeg = clamp(
        parseFinite(opts.upperBodyOpenDeg ?? target.upperBodyOpenDeg, 0),
        0,
        60,
      );
      const effOpenDeg =
        target.openingSource === 'pocket-open-posture'
          ? Math.max(0, openDeg - 15) * travelSign
          : openDeg;
      const pelvOpenDeg = -stanceSign * effOpenDeg * 0.22 * (1 - posiP);
      const pelvAnticipationDeg = isPocketLesson
        ? (worldTurnSmooth * 2.4 * (0.45 + 0.55 * angUse) +
            0.12 * lookAheadYawDeg * deepSquatSteerFade) *
          (1 - 0.4 * posiP)
        : turnSignSmooth * 3.2 * (0.45 + 0.55 * angUse) * (1 - 0.4 * posiP);
      const pelvYawDeg = pelvOpenDeg + pelvAnticipationDeg + (posi?.pelvisYawBoardDeg ?? 0);
      const pelvYawRad = (pelvYawDeg * Math.PI) / 180;
      const chestCoronalDeg = isPocketLesson
        ? travelSign * (cyclicForeAftDeg - KSM_AUTOTUNE_SPEC.foreAftNeutralDeg) * 0.14 * angUse +
          0.35 * pelvisCoronalDeg
        : stanceSign * cyclicForeAftDeg * 0.14 * angUse;
      const halfPitch = ((chestCoronalDeg * Math.PI) / 180) * 0.5;
      const posiChestYawRad = ((posi?.chestExtraYawBoardDeg ?? 0) * Math.PI) / 180;
      const lookAheadChestRad = isPocketLesson
        ? (0.35 * lookAheadYawDeg * (1 - 0.35 * posiP) * Math.PI) / 180
        : 0;
      const halfYaw =
        (yawDeltaRad * (0.35 * angUse + 0.15 * inclUse) * (1 - 0.5 * posiP) +
          lookAheadChestRad +
          posiChestYawRad) *
        0.5;
      const qRoll = new Ctor(0, 0, Math.sin(trunkZRad * 0.5), Math.cos(trunkZRad * 0.5));
      const qPitch = new Ctor(Math.sin(halfPitch), 0, 0, Math.cos(halfPitch));
      const qYaw = new Ctor(0, Math.sin(halfYaw), 0, Math.cos(halfYaw));
      motion.pose.copy(qYawOrig).multiply(qYaw).premultiply(qPitch).premultiply(qRoll);
      const qPelvY = new Ctor(0, Math.sin(pelvYawRad * 0.5), 0, Math.cos(pelvYawRad * 0.5));
      if (isPocketLesson) {
        const pelvCoronalRad = (pelvisCoronalDeg * Math.PI) / 180;
        const pelvZEdgingRad = (pelvZEdgingDeg * Math.PI) / 180;
        const pelvTuckRad = (pelvSagittalTuckDeg * Math.PI) / 180;
        const qPelvX = new Ctor(
          Math.sin(pelvCoronalRad * 0.5),
          0,
          0,
          Math.cos(pelvCoronalRad * 0.5),
        );
        const qPelvZ = new Ctor(
          0,
          0,
          Math.sin(pelvZEdgingRad * 0.5),
          Math.cos(pelvZEdgingRad * 0.5),
        );
        const qPelvTuck = new Ctor(0, 0, Math.sin(pelvTuckRad * 0.5), Math.cos(pelvTuckRad * 0.5));
        motion.model.pelvisQuaternion
          .copy(qPelvX)
          .multiply(qPelvZ)
          .multiply(qPelvY)
          .multiply(qPelvTuck);
      } else {
        const qPelvZ = new Ctor(0, 0, Math.sin(pelvZRad * 0.5), Math.cos(pelvZRad * 0.5));
        motion.model.pelvisQuaternion.copy(qPelvZ).multiply(qPelvY);
      }
    }

    // Clear legacy heelUpright source so fitFeedbackBodyToRig does not re-shrink pelvisOffset
    updatedHeelUpright =
      activeEdge === 'heel' && angUse > 0.01
        ? {
            amount: Number((KSM_AUTOTUNE_SPEC.heelUpright * angUse).toFixed(3)),
            source: 'ksm-golden-neutral-v1-anti-fold',
            reference: 'displayed-shared-neutral-rig',
            measured: false,
          }
        : undefined;
    if (isDown && target.downUnweighting) {
      target.downUnweighting = {
        ...target.downUnweighting,
        source: 'ksm-pocket-down-unweighting-inclined-angulated',
        fitFallback: false,
      };
    }
  } else if (isRetraction && (customBody || shortness > 1e-4) && motion.model?.pelvisOffset?.set) {
    // Keep retraction's solved lateral pelvis inside the reachable leg envelope across all inclinations.
    const lateralHeightScale = clamp(Math.pow(178 / riderHeightCm, 0.3), 0.9, 1.1);
    motion.model.pelvisOffset.x = clamp(
      motion.model.pelvisOffset.x * lateralHeightScale,
      -0.2,
      0.2,
    );
    if (hasExplicitBindings) {
      const posi = computePosiStanceKinematics({
        stance: stanceSign > 0 ? 'goofy' : 'regular',
        frontDeg: frontBindingDeg,
        rearDeg: rearBindingDeg,
        boardRollDeg,
        inclinationPercent,
        smoothLoad: clamp(Math.abs(boardRollDeg) / 28, 0, 1),
      });
      if (posi.posiFactor > 1e-4) {
        const pF = posi.posiFactor;
        // Ease Duck's deep sagittal lateral/posterior retraction into Posi's open-hip envelope
        motion.model.pelvisOffset.x =
          motion.model.pelvisOffset.x * (1 - 0.72 * pF) + posi.pelvisLateralShiftBoardX * 0.65;
        motion.model.pelvisOffset.y = clamp(0.03 + 0.025 * pF, -0.02, 0.068);
        motion.model.pelvisOffset.z = clamp(
          motion.model.pelvisOffset.z + posi.pelvisAdvanceBoardZ * 0.65,
          -0.08,
          0.085,
        );
        const Ctor = motion.pose?.constructor;
        if (typeof Ctor === 'function') {
          const pelvYawRad = (posi.pelvisYawBoardDeg * Math.PI) / 180;
          const chestYawRad = (posi.chestExtraYawBoardDeg * Math.PI) / 180;
          const qId = new Ctor(0, 0, 0, 1);
          const qPelvY = new Ctor(0, Math.sin(pelvYawRad * 0.5), 0, Math.cos(pelvYawRad * 0.5));
          const qChestY = new Ctor(0, Math.sin(chestYawRad * 0.5), 0, Math.cos(chestYawRad * 0.5));
          // Soften Duck sagittal pelvis tilt under Posi, then apply yaw on right (roll stays LEFT of yaw).
          motion.model.pelvisQuaternion.slerp(qId, 0.85 * pF).multiply(qPelvY);
          motion.pose.multiply(qChestY);
        }
        if (posi.kneePoleYawBySide) {
          motion.model.kneePoleYawBySide = posi.kneePoleYawBySide;
        }
      }
    }
    if (target.downUnweighting) {
      const pDown = hasExplicitBindings
        ? computePosiStanceKinematics({
            stance: stanceSign > 0 ? 'goofy' : 'regular',
            frontDeg: frontBindingDeg,
            rearDeg: rearBindingDeg,
          }).posiFactor
        : 0;
      const shortRetractBoost = 0.026 * shortness * angRatio * (1 - 0.78 * pDown);
      if (shortness > 1e-4 && pDown < 0.2) {
        motion.model.pelvisOffset.x = clamp(
          motion.model.pelvisOffset.x - stanceSign * 0.018 * shortness * angRatio * (1 - pDown),
          -0.2,
          0.2,
        );
      }
      target.downUnweighting = {
        ...target.downUnweighting,
        loweringM:
          ((target.downUnweighting.loweringM ?? 0) * heightRatio +
            (1 - heightRatio) * 0.032 +
            (loadScale - 1) * 0.014) *
            angRatio *
            (1 - 0.8 * pDown) +
          shortRetractBoost,
      };
    }
  }

  // 5. +14.4° (0.04 cycle) Ankle -> Knee -> Hip Kinematic Phase Lead on Lower-Body Steering Cues
  if (target.lowerBodySteering) {
    const phaseLeadBoost = (golden.wAnkle - golden.wKnee) * 2.2;
    target.lowerBodySteering = {
      ...target.lowerBodySteering,
      ankleCueDeg: buildAttenuatedStream(
        (target.lowerBodySteering.ankleCueDeg ?? 0) + phaseLeadBoost,
        {
          ceiling: 8,
          knee: 0.75,
        },
      ),
      kneeCueDeg: buildAttenuatedStream(target.lowerBodySteering.kneeCueDeg ?? 0, {
        ceiling: 14,
        knee: 0.75,
      }),
      hipCueDeg: buildAttenuatedStream(target.lowerBodySteering.hipCueDeg ?? 0, {
        ceiling: 7,
        knee: 0.75,
      }),
      ankleKneePhaseLeadDeg: KSM_AUTOTUNE_SPEC.ankleKneePhaseLeadDeg,
    };
  }

  // 6. Couple binding angles (disc-centered) or legacy stanceWidthCm to authoredFootOffsets / RotationDeltas
  const canAdjustFeet =
    motion.model &&
    !target.oneFootRear &&
    !result.staticEdging &&
    !result.drill?.boardOffAnalogy &&
    !result.drill?.boardOffWalking;
  if (canAdjustFeet && hasExplicitBindings) {
    const footTransforms = computeBindingFootTransforms({
      stance: stanceSign > 0 ? 'goofy' : 'regular',
      frontDeg: frontBindingDeg,
      rearDeg: rearBindingDeg,
      stanceWidthCm,
    });
    const prev = motion.model.authoredFootOffsets ?? {};
    const leftPrev = Array.isArray(prev.Left) ? prev.Left : [0, 0, 0];
    const rightPrev = Array.isArray(prev.Right) ? prev.Right : [0, 0, 0];
    motion.model.authoredFootOffsets = {
      ...prev,
      Left: [
        leftPrev[0] + footTransforms.authoredFootOffsets.Left[0],
        leftPrev[1] + footTransforms.authoredFootOffsets.Left[1],
        leftPrev[2] + footTransforms.authoredFootOffsets.Left[2],
      ],
      Right: [
        rightPrev[0] + footTransforms.authoredFootOffsets.Right[0],
        rightPrev[1] + footTransforms.authoredFootOffsets.Right[1],
        rightPrev[2] + footTransforms.authoredFootOffsets.Right[2],
      ],
    };
    motion.model.authoredFootRotationDeltas = footTransforms.authoredFootRotationDeltas;
  } else {
    const stanceHalfShiftM = clamp(
      0.045 * Math.tanh(((stanceWidthCm - 54) * 0.005) / 0.045),
      -0.045,
      0.045,
    );
    if (Math.abs(stanceHalfShiftM) > 1e-5 && canAdjustFeet) {
      // In regular stance Left is +Z (nose) and Right is -Z (tail); goofy swaps them.
      const leftZSign = -stanceSign;
      const prev = motion.model.authoredFootOffsets ?? {};
      const leftPrev = Array.isArray(prev.Left) ? prev.Left : [0, 0, 0];
      const rightPrev = Array.isArray(prev.Right) ? prev.Right : [0, 0, 0];
      motion.model.authoredFootOffsets = {
        ...prev,
        Left: [leftPrev[0], leftPrev[1], leftPrev[2] + leftZSign * stanceHalfShiftM],
        Right: [rightPrev[0], rightPrev[1], rightPrev[2] - leftZSign * stanceHalfShiftM],
      };
    }
  }

  const edgeCos = Math.max(0.45, Math.cos((Math.min(65, Math.abs(boardRollDeg)) * Math.PI) / 180));
  const vertG = 1 + 0.35 * golden.wKnee;
  const edgeForceN = Math.round((riderWeightKg * 9.81 * vertG) / edgeCos);
  const edgeForceLbs = Math.round(edgeForceN * 0.224809);
  const comHeightCm = Math.round(riderHeightCm * 0.56 - 6.5 * heightRatio * golden.wKnee);

  const ksmSummary = {
    ksmAutoTune: true,
    schema: KSM_AUTOTUNE_SPEC.schema,
    version: KSM_AUTOTUNE_SPEC.version,
    u: Number(u.toFixed(3)),
    riderHeightCm,
    riderWeightKg,
    stanceWidthCm,
    boardLengthCm,
    inclinationPercent,
    edgeForceN,
    edgeForceLbs,
    comHeightCm,
    foreAftDeg: Number(cyclicForeAftDeg.toFixed(1)),
    sideDeg: Number(Math.abs(tunedLateralDeg).toFixed(1)),
    sideLeanDeg: Number(tunedLateralDeg.toFixed(1)),
    torsoYawDeg: Number(tunedTorsoYawDeg.toFixed(1)),
    kneeFlexDeg: Number((golden.kneeFlexDeg + (loadScale - 1) * 14).toFixed(1)),
    ankleFlexDeg: Number((golden.ankleFlexDeg + (loadScale - 1) * 8).toFixed(1)),
    hipFlexDeg: Number(golden.hipFlexDeg.toFixed(1)),
    ankleKneePhaseLeadDeg: KSM_AUTOTUNE_SPEC.ankleKneePhaseLeadDeg,
    heelUpright: Number((KSM_AUTOTUNE_SPEC.heelUpright * angRatio).toFixed(2)),
    lowGTransitionSmooth: Number(lowGWeight.toFixed(2)),
    wiggleAttenuated: true,
    badge: `⚡ KSM Golden Neutral: Fore +${KSM_AUTOTUNE_SPEC.foreAftNeutralDeg}°±${KSM_AUTOTUNE_SPEC.foreAftSwingDeg}° · Side ≤${KSM_AUTOTUNE_SPEC.sideLeanNominalDeg}° · Knee ${KSM_AUTOTUNE_SPEC.kneeFlexFloorDeg}°–40° (+14° Ankle Lead) · HeelUpright ${KSM_AUTOTUNE_SPEC.heelUpright}`,
  };
  motion.target = {
    ...target,
    riderHeightCm,
    riderWeightKg,
    stanceWidthCm,
    boardLengthCm,
    inclinationPercent,
    frontBindingDeg,
    rearBindingDeg,
    pelvisHeightCm: updatedPelvisHeightCm,
    heelUpright: updatedHeelUpright,
    ksmAutoTune: true,
    ksmSummary,
  };
  return result;
}

export function applyFeedbackControls(doc, preset, ids = {}) {
  if (!preset) return;
  const twist = doc.getElementById('board-twist');
  if (twist) {
    const limit = preset.boardTwistLimitDeg ?? 20;
    twist.min = -limit;
    twist.max = limit;
    twist.disabled = preset.boardTwistLocked === true;
  }
  const values = {
    amount: preset.amountPercent,
    edge: preset.edgeAmplitudeDeg,
    speed: preset.speed,
    zoom: preset.zoom,
    elevation: preset.elevation,
    azimuth: preset.azimuth,
    'body-open': preset.bodyOpenDeg ?? 15,
    'static-foot-distance': preset.freeFootDistanceM,
    'fore-aft-com': preset.foreAftComTravelCm,
    'drill-variant': preset.drillVariant,
    'knee-range': preset.kneeRangePercent,
    'dolphin-height': preset.dolphinHeightCm,
    'dolphin-load': preset.dolphinLoadPercent,
    'dolphin-knee-delay': preset.dolphinKneeDelayPercent,
    'counter-timing': preset.counterTimingPercent ?? 0,
    'counter-twist': preset.counterTwistDeg ?? 60,
    'toe-chest-lean': preset.toeChestLeanDeg ?? 15,
    'board-bend': preset.boardBendMm,
    'board-twist': preset.boardTwistDeg,
  };
  for (const [id, value] of Object.entries(values)) {
    const input = doc.getElementById(ids[id] ?? id);
    if (!input || value === undefined) continue;
    const option =
      input.tagName === 'SELECT' ? [...input.options].find((o) => Number(o.value) === value) : null;
    input.value = option ? option.value : String(value);
  }
  for (const [id, value] of Object.entries({
    joints: preset.joints,
    'movement-guides': preset.guides,
    'toe-open': preset.toeOpen,
    'show-corridor': preset.showCorridor,
    trails: preset.trails,
    'board-flex-enabled': preset.boardFlexEnabled,
  })) {
    if (typeof value !== 'boolean') continue;
    const input = doc.getElementById(id);
    if (input) input.checked = value;
  }
  for (const [id, value] of Object.entries({
    'working-edge': preset.workingEdge,
    mode: preset.mode,
    upper: preset.upper,
    'toe-preview': 'current',
    'render-view': '3d',
  })) {
    const input = doc.getElementById(ids[id] ?? id);
    if (
      input &&
      value !== undefined &&
      (input.tagName !== 'SELECT' ||
        [...input.options].some((option) => option.value === String(value)))
    )
      input.value = value;
  }
}
export function updateFeedbackNotch(doc, preset, ids = {}) {
  const input = doc.getElementById(ids.amount ?? 'amount'),
    status = doc.getElementById('feedback-default-readout');
  if (!preset) return;
  if (input) input.setAttribute('list', 'feedback-amount-notches');
  let ticks = doc.getElementById('feedback-amount-notches');
  if (!ticks) {
    ticks = doc.createElement('datalist');
    ticks.id = 'feedback-amount-notches';
    doc.body.append(ticks);
  }
  if (input && ticks.firstElementChild?.value !== String(preset.amountPercent)) {
    const option = doc.createElement('option');
    option.value = String(preset.amountPercent);
    option.label = 'Feedback default';
    ticks.replaceChildren(option);
  }
  const values = {
    amount: preset.amountPercent,
    edge: preset.edgeAmplitudeDeg,
    speed: preset.speed,
    zoom: preset.zoom,
    elevation: preset.elevation,
    azimuth: preset.azimuth,
    'body-open': preset.bodyOpenDeg ?? 15,
    'static-foot-distance': preset.freeFootDistanceM,
    'fore-aft-com': preset.foreAftComTravelCm,
    'knee-range': preset.kneeRangePercent,
    'counter-timing': preset.counterTimingPercent ?? 0,
    'counter-twist': preset.counterTwistDeg ?? 60,
    'toe-chest-lean': preset.toeChestLeanDeg ?? 15,
    'dolphin-height': preset.dolphinHeightCm,
    'dolphin-load': preset.dolphinLoadPercent,
    'dolphin-knee-delay': preset.dolphinKneeDelayPercent,
    'corridor-width': preset.corridorWidthM,
    'board-bend': preset.boardBendMm,
    'board-twist': preset.boardTwistDeg,
  };
  let adjusted = Object.entries(values).some(([id, value]) => {
    const e = doc.getElementById(ids[id] ?? id);
    return Number.isFinite(value) && e && Number(e.value) !== value;
  });
  for (const [id, value] of Object.entries({
    joints: preset.joints,
    'movement-guides': preset.guides,
    'toe-open': preset.toeOpen,
    'show-corridor': preset.showCorridor,
    trails: preset.trails,
    'board-flex-enabled': preset.boardFlexEnabled,
  })) {
    const e = doc.getElementById(id);
    if (e && typeof value === 'boolean' && e.checked !== value) adjusted = true;
  }
  for (const [id, value] of Object.entries({
    'working-edge': preset.workingEdge,
    'drill-variant': preset.drillVariant,
    upper: preset.upper,
    mode: preset.mode,
    'toe-preview': 'current',
    'render-view': '3d',
  })) {
    const e = doc.getElementById(ids[id] ?? id);
    if (e && value !== undefined && e.value !== value) adjusted = true;
  }
  if (preset.unweighting) {
    const active = doc.querySelector('[data-short-unweight][aria-pressed="true"]');
    if (active && active.dataset.shortUnweight !== preset.unweighting) adjusted = true;
  }
  if (preset.pocketSettings) {
    const s = preset.pocketSettings;
    for (const [id, value] of Object.entries({
      'pocket-course': s.course,
      'pocket-movement': s.movement,
      'corridor-reference': s.referenceId,
      'pocket-upper': s.upper,
      'pocket-mix': s.carvingPercent,
      'pocket-swivel': s.swivelPercent,
    })) {
      const input = doc.getElementById(id);
      if (input && input.value !== String(value)) adjusted = true;
    }
    const lock = doc.getElementById('pocket-lock');
    if (lock && lock.checked !== s.locked) adjusted = true;
  }
  if (
    typeof preset.staticFootClose === 'boolean' &&
    doc.getElementById('static-foot-close')?.getAttribute('aria-pressed') !==
      String(preset.staticFootClose)
  )
    adjusted = true;
  const mainScene = doc.getElementById('scene');
  if (mainScene) {
    mainScene.dataset.feedbackDefaultVersion = preset.version;
    mainScene.dataset.feedbackAdjusted = String(adjusted);
  }
  const label = `${adjusted ? 'Adjusted · ' : 'Feedback default · '}${input ? preset.amountPercent + '% notch' : 'fixed view'}`;
  if (status) status.textContent = label;
  const win = doc.defaultView;
  if (win && win.parent !== win && doc.body.dataset.feedbackDefaultLabel !== label) {
    doc.body.dataset.feedbackDefaultLabel = label;
    win.parent.postMessage(
      { type: 'teaching-feedback-state', label, version: preset.version, adjusted },
      win.location.origin,
    );
  }
}
export function mountPocketKsm3Dial(
  doc,
  {
    window: win = doc?.defaultView || globalThis.window,
    onToggleKsm: _onToggleKsm,
    onSync,
    onSelectLesson,
    isKsmAutoTune,
  } = {},
) {
  if (!doc || typeof doc.createElement !== 'function') {
    return {
      root: null,
      sync() {},
      unlockAndFullScale() {},
      setAdvancedOpen() {},
      isAdvancedOpen: () => false,
    };
  }
  let syncCallback = onSync;
  let selectLessonCallback = onSelectLesson;
  const existing = doc.getElementById?.('pocket-ksm-3dial');
  if (existing && existing._pkController) {
    if (onSync) existing._pkController.setOnSync?.(onSync);
    if (onSelectLesson) existing._pkController.setOnSelectLesson?.(onSelectLesson);
    return existing._pkController;
  }

  const href =
    win?.location?.href ||
    doc.defaultView?.location?.href ||
    globalThis.location?.href ||
    'http://127.0.0.1/';
  let advancedOpen = false;
  let fullCoachMode = false;
  try {
    const initParams = new URL(href).searchParams;
    advancedOpen = initParams.get('authoring') === '1';
    fullCoachMode = initParams.get('coach') === 'full';
  } catch {}

  const fireInput = (el) => {
    if (!el) return;
    if (typeof el.dispatchEvent === 'function' && win?.Event) {
      el.dispatchEvent(new win.Event('input', { bubbles: true }));
    } else if (typeof el.oninput === 'function') {
      el.oninput({ target: el });
    }
  };
  const fireChange = (el) => {
    if (!el) return;
    if (typeof el.dispatchEvent === 'function' && win?.Event) {
      el.dispatchEvent(new win.Event('change', { bubbles: true }));
    } else if (typeof el.onchange === 'function') {
      el.onchange({ target: el });
    }
  };
  const fireClick = (el) => {
    if (!el) return;
    if (typeof el.click === 'function') {
      el.click();
    } else if (typeof el.onclick === 'function') {
      el.onclick();
    }
  };

  const make = (tag, className, text) => {
    const el = doc.createElement(tag);
    if (className) {
      el.className = className;
      el.setAttribute?.('class', className);
    }
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const root = existing || make('section', 'pocket-ksm-3dial');
  root.id = 'pocket-ksm-3dial';
  root.setAttribute('aria-label', '3-Dial KSM Pocket Knife Controller');

  // Clean Single-Row Top Header (KSM Simulator title + Reset)
  const headerRow = make('div', 'pk-3dial-header');
  const brandWrap = make('div', 'pk-3dial-brand');
  const titleBadge = make('span', 'pk-3dial-title', 'KSM Simulator');
  titleBadge.id = 'pk-3dial-title';
  const basicResetBtn = make('button', 'pk-basic-reset-btn', '↺ Reset');
  basicResetBtn.id = 'pk-basic-turns-reset';
  basicResetBtn.type = 'button';
  basicResetBtn.setAttribute(
    'aria-label',
    'Reset to Basic Turns (Sliding 0%, Medium 6.5m, Up-Unweight, Balanced 50%, Duck +15/-15, 1.0x speed)',
  );
  const movesToggleBtn = make('button', 'pk-moves-toggle-btn', 'CASI Maneuvers · 54 Moves');
  movesToggleBtn.id = 'pk-moves-toggle';
  movesToggleBtn.type = 'button';
  movesToggleBtn.setAttribute('aria-expanded', 'false');
  movesToggleBtn.setAttribute('aria-controls', 'pk-maneuver-drawer');
  movesToggleBtn.setAttribute('aria-label', 'Open CASI Coach Mode maneuver switcher');
  const brandActions = make('div', 'pk-brand-actions');
  brandActions.append(basicResetBtn);
  const comLegend = make('div', 'pk-com-legend');
  comLegend.id = 'pk-com-legend';
  comLegend.innerHTML =
    '<span class="pk-com-key"><i class="pk-com-dot pk-com-dot-up"></i><span data-pk-com-up>CoM Up</span></span>' +
    '<span class="pk-com-key"><i class="pk-com-dot pk-com-dot-dn"></i><span data-pk-com-dn>CoM Down</span></span>' +
    '<span class="pk-com-key"><i class="pk-com-dot pk-com-dot-mid"></i><span data-pk-com-mid>Apex</span></span>';
  const telemetryPill = make(
    'span',
    'pk-ksm-telemetry',
    'Edge 24° · Corridor 6.5m · Stance 54cm · Bend 6.2mm · Twist 4.8°',
  );
  telemetryPill.id = 'pk-ksm-telemetry';
  brandWrap.append(titleBadge, brandActions);

  const riderStrip = make('div', 'pk-rider-strip');
  riderStrip.id = 'pk-rider-strip';
  riderStrip.setAttribute('role', 'group');
  riderStrip.setAttribute('aria-label', 'Rider height and weight profile');

  const heightPill = make('div', 'pk-pill-slider');
  const heightLabel = make('label', 'pk-pill-slider-label', 'Height');
  heightLabel.setAttribute('for', 'pk-rider-height');
  const heightSlider = make('input', 'pk-range pk-range-rider');
  heightSlider.id = 'pk-rider-height';
  heightSlider.setAttribute('type', 'range');
  heightSlider.setAttribute('min', '145');
  heightSlider.setAttribute('max', '205');
  heightSlider.setAttribute('step', '1');
  heightSlider.setAttribute('value', '178');
  heightSlider.setAttribute('aria-label', 'Rider height in centimetres');
  const heightValue = make('output', 'pk-dial-badge pk-badge-rider', '178 cm · 5\'10"');
  heightValue.id = 'pk-rider-height-value';
  heightValue.setAttribute('for', 'pk-rider-height');
  heightPill.append(heightLabel, heightSlider, heightValue);

  const weightPill = make('div', 'pk-pill-slider');
  const weightLabel = make('label', 'pk-pill-slider-label', 'Weight');
  weightLabel.setAttribute('for', 'pk-rider-weight');
  const weightSlider = make('input', 'pk-range pk-range-rider');
  weightSlider.id = 'pk-rider-weight';
  weightSlider.setAttribute('type', 'range');
  weightSlider.setAttribute('min', '40');
  weightSlider.setAttribute('max', '115');
  weightSlider.setAttribute('step', '1');
  weightSlider.setAttribute('value', '76');
  weightSlider.setAttribute('aria-label', 'Rider weight in kilograms');
  const weightValue = make('output', 'pk-dial-badge pk-badge-rider', '76 kg · 168 lb');
  weightValue.id = 'pk-rider-weight-value';
  weightValue.setAttribute('for', 'pk-rider-weight');
  weightPill.append(weightLabel, weightSlider, weightValue);

  const stancePill = make('div', 'pk-pill-slider');
  const stanceLabel = make('label', 'pk-pill-slider-label', 'Stance');
  stanceLabel.setAttribute('for', 'pk-rider-stance');
  const stanceSlider = make('input', 'pk-range pk-range-rider');
  stanceSlider.id = 'pk-rider-stance';
  stanceSlider.setAttribute('type', 'range');
  stanceSlider.setAttribute('min', '44');
  stanceSlider.setAttribute('max', '64');
  stanceSlider.setAttribute('step', '1');
  stanceSlider.setAttribute('value', '54');
  stanceSlider.setAttribute('aria-label', 'Rider stance width in centimetres');
  const stanceValue = make('output', 'pk-dial-badge pk-badge-rider', '54 cm · 21.3"');
  stanceValue.id = 'pk-rider-stance-value';
  stanceValue.setAttribute('for', 'pk-rider-stance');
  stancePill.append(stanceLabel, stanceSlider, stanceValue);

  const boardPill = make('div', 'pk-pill-slider');
  const boardLabel = make('label', 'pk-pill-slider-label', 'Board');
  boardLabel.setAttribute('for', 'pk-rider-board-length');
  const boardSlider = make('input', 'pk-range pk-range-rider');
  boardSlider.id = 'pk-rider-board-length';
  boardSlider.setAttribute('type', 'range');
  boardSlider.setAttribute('min', '135');
  boardSlider.setAttribute('max', '180');
  boardSlider.setAttribute('step', '1');
  boardSlider.setAttribute('value', '155');
  boardSlider.setAttribute('aria-label', 'Snowboard length in centimetres');
  const boardValue = make('output', 'pk-dial-badge pk-badge-rider', '155 cm');
  boardValue.id = 'pk-rider-board-length-value';
  boardValue.setAttribute('for', 'pk-rider-board-length');
  boardPill.append(boardLabel, boardSlider, boardValue);

  const inclinationPill = make(
    'div',
    fullCoachMode
      ? 'pk-pill-slider pk-pill-slider-wide pk-pill-slider-inclination'
      : 'pk-dial-card pk-dial-inclination pk-pill-slider pk-pill-slider-wide pk-pill-slider-inclination',
  );
  const inclinationHead = make('div', 'pk-incl-head');
  const inclinationLabel = make(
    'label',
    'pk-pill-slider-label pk-incl-center-label',
    'ANG · INCLINED',
  );
  inclinationLabel.setAttribute('for', 'pk-rider-inclination');
  const inclinationValue = make('output', 'pk-dial-badge pk-badge-rider', 'Balanced · 50%');
  inclinationValue.id = 'pk-rider-inclination-value';
  inclinationValue.setAttribute('for', 'pk-rider-inclination');
  inclinationHead.append(inclinationLabel, inclinationValue);

  const inclinationTrackRow = make('div', 'pk-incl-track-row');
  const angCapBtn = make('button', 'pk-incl-endcap', 'A');
  angCapBtn.type = 'button';
  angCapBtn.setAttribute('data-pk-incl-end', '0');
  angCapBtn.setAttribute('aria-label', 'Pure Angulation');
  const sliderWrap = make('div', 'pk-incl-slider-wrap');
  const midTick = make('span', 'pk-incl-mid-tick');
  midTick.setAttribute('aria-hidden', 'true');
  const inclinationSlider = make('input', 'pk-range pk-range-rider');
  inclinationSlider.id = 'pk-rider-inclination';
  inclinationSlider.setAttribute('type', 'range');
  inclinationSlider.setAttribute('min', '0');
  inclinationSlider.setAttribute('max', '100');
  inclinationSlider.setAttribute('step', '5');
  inclinationSlider.setAttribute('value', '50');
  inclinationSlider.value = '50';
  inclinationSlider.setAttribute('aria-label', 'Angulation to pure inclination percentage');
  sliderWrap.append(midTick, inclinationSlider);
  const inclCapBtn = make('button', 'pk-incl-endcap', 'I');
  inclCapBtn.type = 'button';
  inclCapBtn.setAttribute('data-pk-incl-end', '100');
  inclCapBtn.setAttribute('aria-label', 'Pure Inclination');
  inclinationTrackRow.append(angCapBtn, sliderWrap, inclCapBtn);
  inclinationPill.append(inclinationHead, inclinationTrackRow);

  // Binding Angles & Posi-Posi Stance Selector (Duck · Freeride · Posi · SBX · Alpine + Front/Rear 3 deg)
  const bindingCard = make('div', 'pk-binding-card');
  bindingCard.id = 'pk-binding-card';
  const bindingHead = make('div', 'pk-binding-head');
  const bindingTitle = make('span', 'pk-pill-slider-label', 'Bindings');
  const bindingValue = make('output', 'pk-dial-badge pk-badge-rider', 'Duck · +15° / -15°');
  bindingValue.id = 'pk-binding-angles-value';
  bindingHead.append(bindingTitle, bindingValue);

  const bindingPresetRow = make('div', 'pk-binding-presets');
  bindingPresetRow.id = 'pk-binding-presets';
  bindingPresetRow.setAttribute('role', 'group');
  bindingPresetRow.setAttribute('aria-label', 'Binding angle presets');
  const bindingPresetButtons = BINDING_STANCE_PRESETS.map((preset) => {
    const btn = make('button', 'pk-binding-chip', preset.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-binding-preset', preset.id);
    btn.setAttribute('aria-pressed', String(preset.id === 'duck'));
    bindingPresetRow.append(btn);
    return { btn, preset };
  });

  const bindingSliders = make('div', 'pk-binding-sliders');
  const frontWrap = make('label', 'pk-binding-mini');
  const frontLbl = make('span', '', 'F');
  const frontBindingSlider = make('input', 'pk-range pk-range-rider');
  frontBindingSlider.id = 'pk-binding-front';
  frontBindingSlider.setAttribute('type', 'range');
  frontBindingSlider.setAttribute('min', '-15');
  frontBindingSlider.setAttribute('max', '60');
  frontBindingSlider.setAttribute('step', '3');
  frontBindingSlider.setAttribute('value', '15');
  frontBindingSlider.value = '15';
  frontBindingSlider.setAttribute('aria-label', 'Front binding angle in degrees');
  frontWrap.append(frontLbl, frontBindingSlider);

  const rearWrap = make('label', 'pk-binding-mini');
  const rearLbl = make('span', '', 'R');
  const rearBindingSlider = make('input', 'pk-range pk-range-rider');
  rearBindingSlider.id = 'pk-binding-rear';
  rearBindingSlider.setAttribute('type', 'range');
  rearBindingSlider.setAttribute('min', '-30');
  rearBindingSlider.setAttribute('max', '54');
  rearBindingSlider.setAttribute('step', '3');
  rearBindingSlider.setAttribute('value', '-15');
  rearBindingSlider.value = '-15';
  rearBindingSlider.setAttribute('aria-label', 'Rear binding angle in degrees');
  rearWrap.append(rearLbl, rearBindingSlider);

  bindingSliders.append(frontWrap, rearWrap);
  bindingCard.append(bindingHead, bindingPresetRow, bindingSliders);

  const armSwingPill = make('div', 'pk-pill-slider pk-pill-slider-wide');
  const armSwingLabel = make('label', 'pk-pill-slider-label', 'Arm Swing');
  armSwingLabel.setAttribute('for', 'pk-arm-swing');
  const armSwingSlider = make('input', 'pk-range pk-range-rider');
  armSwingSlider.id = 'pk-arm-swing';
  armSwingSlider.setAttribute('type', 'range');
  armSwingSlider.setAttribute('min', '0');
  armSwingSlider.setAttribute('max', '150');
  armSwingSlider.setAttribute('step', '10');
  armSwingSlider.setAttribute('value', '100');
  armSwingSlider.value = '100';
  armSwingSlider.setAttribute('aria-label', 'Arm swing and open-turn swivel amount');
  const armSwingValue = make('output', 'pk-dial-badge pk-badge-rider', 'Relaxed · 100%');
  armSwingValue.id = 'pk-arm-swing-value';
  armSwingValue.setAttribute('for', 'pk-arm-swing');
  armSwingPill.append(armSwingLabel, armSwingSlider, armSwingValue);

  if (fullCoachMode) {
    riderStrip.append(
      heightPill,
      weightPill,
      stancePill,
      boardPill,
      inclinationPill,
      armSwingPill,
      bindingCard,
    );
  } else {
    riderStrip.append(heightPill, weightPill, stancePill, boardPill, armSwingPill, bindingCard);
  }

  const modeSection = make('div', 'pk-mode-section');
  modeSection.id = 'pk-mode-section';
  const modeEyebrow = make('span', 'pk-strip-eyebrow', 'Rider View');
  modeEyebrow.id = 'pk-mode-eyebrow';

  const modeRow = make('div', 'pk-mode-row');
  modeRow.id = 'pk-mode-row';

  const lookGroup = make('div', 'pk-look-group');
  lookGroup.id = 'pk-look-group';
  lookGroup.setAttribute('role', 'group');
  lookGroup.setAttribute('aria-label', 'Rider view mode');
  const lookPresets = [
    { label: 'Clothes', mode: 'solid' },
    { label: 'X-Ray', mode: 'xray' },
    { label: 'Wireframe', mode: 'wireframe' },
  ];
  const lookButtons = lookPresets.map((preset) => {
    const btn = make('button', 'pk-look-pill', preset.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-look', preset.mode);
    btn.setAttribute('aria-pressed', String(preset.mode === 'solid'));
    lookGroup.append(btn);
    return { btn, preset };
  });

  const stanceToggle = make('button', 'pk-stance-toggle', 'Regular');
  stanceToggle.id = 'pk-stance-toggle';
  stanceToggle.type = 'button';
  stanceToggle.setAttribute('data-pk-stance', 'regular');
  stanceToggle.setAttribute('aria-pressed', 'false');
  stanceToggle.setAttribute('aria-label', 'Toggle stance direction between Regular and Switch');
  modeRow.append(lookGroup, stanceToggle);

  const outfitEyebrow = make('span', 'pk-strip-eyebrow pk-outfit-eyebrow', "Monty's Outfit");
  const outfitRow = make('div', 'pk-outfit-row');
  outfitRow.id = 'pk-outfit-row';
  outfitRow.setAttribute('role', 'group');
  outfitRow.setAttribute('aria-label', 'Monty snowboarder outfit');
  const outfitButtons = POCKET_OUTFIT_PRESETS.map((preset) => {
    const btn = make('button', 'pk-outfit-pill', preset.label);
    btn.type = 'button';
    btn.title = preset.title;
    btn.setAttribute('data-pk-outfit', preset.id);
    btn.setAttribute('aria-pressed', String(preset.id === 'trackk-alpine'));
    outfitRow.append(btn);
    return { btn, preset };
  });

  modeSection.append(modeEyebrow, modeRow, outfitEyebrow, outfitRow);

  const advBtn = make('button', 'pk-authoring-toggle', '🔧 Advanced');
  advBtn.id = 'pocket-authoring-toggle';
  advBtn.type = 'button';
  advBtn.hidden = !advancedOpen;
  advBtn.setAttribute('aria-pressed', String(advancedOpen));
  advBtn.setAttribute('aria-label', 'Toggle full 28-control authoring drawer');
  headerRow.append(brandWrap, advBtn);

  // CASI Maneuver Library Trigger & Roomy 2-Column Coach Presets
  const coachPresetsWrap = make('div', 'pk-coach-presets-wrap');
  coachPresetsWrap.id = 'pk-coach-presets-wrap';
  const coachPresetsLabel = make('span', 'pk-strip-eyebrow', 'CASI Presets & Library');
  const coachPresetsRow = make('div', 'pk-coach-presets');
  coachPresetsRow.id = 'pk-coach-presets';
  coachPresetsRow.setAttribute('role', 'group');
  coachPresetsRow.setAttribute('aria-label', 'One-tap Coach Story Presets');
  const coachPresetButtons = COACH_STORY_PRESETS.map((preset) => {
    const btn = make('button', 'pk-coach-card');
    btn.type = 'button';
    btn.setAttribute('data-pk-coach-preset', preset.id);
    btn.setAttribute('aria-pressed', 'false');
    btn.title = preset.summary;
    const tag = make('span', 'pk-coach-card-tag', preset.tag);
    const lbl = make('span', 'pk-coach-card-label', preset.label);
    btn.append(tag, lbl);
    coachPresetsRow.append(btn);
    return { btn, preset };
  });
  coachPresetsWrap.append(coachPresetsLabel, movesToggleBtn, coachPresetsRow);

  // Upgrade 5b: Coach Mode Maneuver Switcher (54 CASI-25 + Series B snowboard moves)
  const maneuverDrawer = make('section', 'pk-maneuver-drawer');
  maneuverDrawer.id = 'pk-maneuver-drawer';
  maneuverDrawer.hidden = true;
  maneuverDrawer.setAttribute('aria-label', 'Coach Mode Maneuver Switcher');
  const maneuverCatTabs = make('div', 'pk-maneuver-tabs');
  maneuverCatTabs.setAttribute('role', 'tablist');
  let activeManeuverCatId = COACH_MANEUVER_CATEGORIES[0].id;
  const maneuverGrid = make('div', 'pk-maneuver-grid');
  maneuverGrid.id = 'pk-maneuver-grid';
  const maneuverCatButtons = COACH_MANEUVER_CATEGORIES.map((cat) => {
    const tab = make('button', 'pk-maneuver-tab', cat.label);
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('data-pk-move-cat', cat.id);
    tab.setAttribute('aria-selected', String(cat.id === activeManeuverCatId));
    maneuverCatTabs.append(tab);
    return { tab, cat };
  });
  const maneuverButtonsById = new Map();
  const renderManeuverCategory = (catId) => {
    activeManeuverCatId = catId;
    const cat =
      COACH_MANEUVER_CATEGORIES.find((c) => c.id === catId) ?? COACH_MANEUVER_CATEGORIES[0];
    for (const { tab, cat: c } of maneuverCatButtons) {
      tab.setAttribute('aria-selected', String(c.id === cat.id));
    }
    maneuverGrid.replaceChildren();
    maneuverButtonsById.clear();
    const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
    for (const move of cat.moves) {
      const btn = make('button', 'pk-move-chip');
      btn.type = 'button';
      btn.setAttribute('data-pk-move-id', move.id);
      btn.setAttribute('aria-pressed', String(move.id === curId));
      const tag = make('span', 'pk-move-tag', move.tag);
      const name = make('span', 'pk-move-name', move.title);
      btn.append(tag, name);
      btn.onclick = () => {
        activeCoachPresetId = null;
        activeMandatoryTurnId = null;
        if (move.id === 'pocket-knife') {
          selectLessonCallback?.('pocket-knife');
          syncBodyOpenFromCurrent();
        } else {
          selectLessonCallback?.(move.id);
        }
        maneuverDrawer.hidden = true;
        movesToggleBtn.setAttribute('aria-expanded', 'false');
        sync();
        syncCallback?.();
      };
      maneuverGrid.append(btn);
      maneuverButtonsById.set(move.id, btn);
    }
  };
  for (const { tab, cat } of maneuverCatButtons) {
    tab.onclick = () => renderManeuverCategory(cat.id);
  }
  maneuverDrawer.append(maneuverCatTabs, maneuverGrid);
  movesToggleBtn.after(maneuverDrawer);

  // Active Maneuver Banner shown when inspecting a specific CASI/Series B move outside the Turn Sandbox
  const activeMoveBanner = make('div', 'pk-active-move-banner');
  activeMoveBanner.id = 'pk-active-move-banner';
  activeMoveBanner.hidden = true;
  const activeMoveHead = make('div', 'pk-active-move-head');
  const activeMoveTitle = make('span', 'pk-active-move-title', '3-Dial Turn Sandbox');
  activeMoveTitle.id = 'pk-active-move-title';
  const backSandboxBtn = make('button', 'pk-back-sandbox-btn', '← Turn Sandbox');
  backSandboxBtn.id = 'pk-back-sandbox';
  backSandboxBtn.type = 'button';
  activeMoveHead.append(activeMoveTitle, backSandboxBtn);
  const activeMoveCue = make('p', 'pk-active-move-cue', '');
  activeMoveCue.id = 'pk-active-move-cue';
  const activeMoveEdgeRow = make('div', 'pk-active-move-edge');
  activeMoveEdgeRow.id = 'pk-active-move-edge';
  activeMoveEdgeRow.hidden = true;
  const moveHeelBtn = make('button', 'pk-mini-btn', 'Heel Edge');
  moveHeelBtn.type = 'button';
  moveHeelBtn.setAttribute('data-pk-move-edge', 'heel');
  const moveToeBtn = make('button', 'pk-mini-btn', 'Toe Edge');
  moveToeBtn.type = 'button';
  moveToeBtn.setAttribute('data-pk-move-edge', 'toe');
  const moveBothBtn = make('button', 'pk-mini-btn', 'Both');
  moveBothBtn.type = 'button';
  moveBothBtn.setAttribute('data-pk-move-edge', 'both');
  moveBothBtn.hidden = true;
  activeMoveEdgeRow.append(moveHeelBtn, moveToeBtn, moveBothBtn);
  activeMoveBanner.append(activeMoveHead, activeMoveCue, activeMoveEdgeRow);

  // Dial 1 · Turn Style (Slide <-> Carve)
  const dial1Card = make('div', 'pk-dial-card pk-dial-style');
  const dial1Head = make('div', 'pk-dial-head');
  const dial1Label = make('label', 'pk-dial-label', 'Turn Style');
  dial1Label.setAttribute('for', 'pk-dial-carve');
  const dial1Value = make('output', 'pk-dial-badge pk-badge-style', '0% Sliding · 16°');
  dial1Value.id = 'pk-dial-carve-value';
  dial1Value.setAttribute('for', 'pk-dial-carve');
  dial1Head.append(dial1Label, dial1Value);

  const dial1Pills = make('div', 'pk-preset-pills');
  dial1Pills.setAttribute('role', 'group');
  dial1Pills.setAttribute('aria-label', 'Turn style presets');
  const stylePresets = [
    { label: 'Sliding', carve: 0, movement: 'sliding', edge: 16 },
    { label: 'Blend', carve: 50, movement: 'blend', edge: 22 },
    { label: 'Carved', carve: 100, movement: 'carve', edge: 28 },
  ];
  const styleButtons = stylePresets.map((preset) => {
    const btn = make('button', 'pk-pill pk-pill-style', preset.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-carve', String(preset.carve));
    btn.setAttribute('data-pk-movement', preset.movement);
    btn.setAttribute('data-pk-edge', String(preset.edge));
    btn.setAttribute('aria-pressed', String(preset.carve === 0));
    dial1Pills.append(btn);
    return { btn, preset };
  });

  const carveSlider = make('input', 'pk-range pk-range-style');
  carveSlider.id = 'pk-dial-carve';
  carveSlider.setAttribute('type', 'range');
  carveSlider.setAttribute('min', '0');
  carveSlider.setAttribute('max', '100');
  carveSlider.setAttribute('step', '5');
  carveSlider.setAttribute('value', '0');
  carveSlider.setAttribute('aria-label', 'Turn style Slide to Carve percent');
  dial1Card.append(dial1Head, dial1Pills, carveSlider);

  // Dial 2 · Turn Size / Snow Corridor (2.0 m - 16.0 m)
  const dial2Card = make('div', 'pk-dial-card pk-dial-corridor');
  const dial2Head = make('div', 'pk-dial-head');
  const dial2Label = make('label', 'pk-dial-label', 'Turn Size');
  dial2Label.setAttribute('for', 'pk-dial-width');
  const dial2Value = make('output', 'pk-dial-badge pk-badge-corridor', '3.5 m');
  dial2Value.id = 'pk-dial-width-value';
  dial2Value.setAttribute('for', 'pk-dial-width');
  dial2Head.append(dial2Label, dial2Value);

  const dial2Pills = make('div', 'pk-preset-pills');
  dial2Pills.setAttribute('role', 'group');
  dial2Pills.setAttribute('aria-label', 'Snow corridor width presets');
  const widthPresets = [
    { label: 'Short · 3.5m', width: 3.5 },
    { label: 'Med · 6.5m', width: 6.5 },
    { label: 'Wide · 12m', width: 12 },
  ];
  const widthButtons = widthPresets.map((preset) => {
    const btn = make('button', 'pk-pill pk-pill-width pk-pill-corridor', preset.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-width', String(preset.width));
    btn.setAttribute('aria-pressed', String(preset.width === 3.5));
    dial2Pills.append(btn);
    return { btn, preset };
  });

  const widthSlider = make('input', 'pk-range pk-range-corridor');
  widthSlider.id = 'pk-dial-width';
  widthSlider.setAttribute('type', 'range');
  widthSlider.setAttribute('min', '2');
  widthSlider.setAttribute('max', '16');
  widthSlider.setAttribute('step', '0.5');
  widthSlider.setAttribute('value', '3.5');
  widthSlider.setAttribute('aria-label', 'Snow corridor width in metres');
  dial2Card.append(dial2Head, dial2Pills, widthSlider);

  // Dial 3 · Turn Weighting (Up · Mid (Swoop) · Down)
  const dial3Card = make('div', 'pk-dial-card pk-dial-weight');
  const dial3Head = make('div', 'pk-dial-head');
  const dial3Label = make('span', 'pk-dial-label', 'Turn Weighting');
  const dial3Value = make('output', 'pk-dial-badge pk-badge-weight', 'Up · 100%');
  dial3Value.id = 'pk-dial-weight-value';
  dial3Head.append(dial3Label, dial3Value);

  const dial3Pills = make('div', 'pk-preset-pills');
  dial3Pills.id = 'pk-dial-weight';
  dial3Pills.setAttribute('role', 'group');
  dial3Pills.setAttribute('aria-label', 'Turn weighting coordination');
  const weightPresets = [
    { label: 'Up', shortLabel: 'Up', mode: 'extension', amount: 100 },
    { label: 'Mid (Swoop)', shortLabel: 'Mid (Swoop)', mode: 'mid-weighting', amount: 120 },
    { label: 'Down', shortLabel: 'Down', mode: 'retraction', amount: 160 },
  ];
  const weightButtons = weightPresets.map((preset) => {
    const btn = make('button', 'pk-pill pk-pill-weight', preset.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-weight', preset.mode);
    btn.setAttribute('data-pk-amount', String(preset.amount));
    btn.setAttribute('aria-pressed', String(preset.mode === 'extension'));
    dial3Pills.append(btn);
    return { btn, preset };
  });
  dial3Card.append(dial3Head, dial3Pills);

  // Camera Vantages (primary) + Fine Playback Speed (tucked inside Setup to avoid doubling up the on-stage Quick Pill)
  const transportStrip = make('div', 'pk-transport-strip');
  const cameraEyebrow = make('span', 'pk-strip-eyebrow', 'Camera View');

  const fineSpeedCard = make('div', 'pk-dial-card pk-dial-speed');
  const fineSpeedHead = make('div', 'pk-dial-head');
  const fineSpeedLabel = make('label', 'pk-dial-label', 'Fine Playback Speed');
  fineSpeedLabel.setAttribute('for', 'pk-speed-slider');
  const speedValue = make('output', 'pk-dial-badge pk-badge-speed', '1.0×');
  speedValue.id = 'pk-speed-value';
  speedValue.setAttribute('for', 'pk-speed-slider');
  fineSpeedHead.append(fineSpeedLabel, speedValue);

  const speedRow = make('div', 'pk-speed-row');
  const playBtn = make('button', 'pk-transport-btn pk-play-btn', '⏸');
  playBtn.id = 'pk-play-toggle';
  playBtn.type = 'button';
  playBtn.setAttribute('aria-pressed', 'true');
  playBtn.setAttribute('aria-label', 'Play or pause animation');

  const speedSlider = make('input', 'pk-range pk-range-speed');
  speedSlider.id = 'pk-speed-slider';
  speedSlider.setAttribute('type', 'range');
  speedSlider.setAttribute('min', '0.25');
  speedSlider.setAttribute('max', '3');
  speedSlider.setAttribute('step', '0.25');
  speedSlider.setAttribute('value', String(POCKET_DEFAULT_SPEED));
  speedSlider.setAttribute('aria-label', 'Playback speed from 0.25x to 3x');

  speedRow.append(playBtn, speedSlider);
  fineSpeedCard.append(fineSpeedHead, speedRow);

  const viewGroup = make('div', 'pk-view-row');
  viewGroup.id = 'pk-view-row';
  viewGroup.setAttribute('role', 'group');
  viewGroup.setAttribute('aria-label', 'Camera vantage');
  const viewPresets = [
    { label: 'Frontside', view: 'frontside', el: 8, az: 0 },
    { label: 'Backside', view: 'backside', el: 8, az: 180 },
    { label: 'Front 45°', view: 'angle', el: 35, az: -55 },
    { label: 'Back 45°', view: 'back-angle', el: 35, az: -125 },
    { label: 'Overhead', view: 'overhead', el: 90, az: 0 },
    { label: 'Tail Low', view: 'tail-low', el: 10, az: 180 },
    { label: 'Slope Side', view: 'slope-side', el: 8, az: -65 },
  ];
  const viewButtons = viewPresets.map((vp) => {
    const btn = make('button', 'pk-transport-btn pk-view-btn', vp.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-view', vp.view);
    btn.setAttribute('aria-pressed', String(vp.view === 'angle'));
    viewGroup.append(btn);
    return { btn, vp };
  });

  let activeSlopeTurns = SLOPE_SIDE_TURN_COUNTS.includes(
    Number(doc.body?.dataset?.pocketSlopeTurns),
  )
    ? Number(doc.body.dataset.pocketSlopeTurns)
    : DEFAULT_SLOPE_SIDE_TURNS;
  if (doc.body?.dataset && !doc.body.dataset.pocketSlopeTurns) {
    doc.body.dataset.pocketSlopeTurns = String(activeSlopeTurns);
  }
  const slopeTurnsRow = make('div', 'pk-slope-turns-row');
  slopeTurnsRow.id = 'pk-slope-turns-row';
  slopeTurnsRow.hidden = doc.body?.dataset?.pocketCameraView !== 'slope-side';
  const slopeTurnsEyebrow = make('span', 'pk-strip-eyebrow pk-slope-turns-eyebrow', 'Run Loop');
  const slopeTurnsBtnsWrap = make('div', 'pk-slope-turns-btns');
  slopeTurnsBtnsWrap.setAttribute('role', 'group');
  slopeTurnsBtnsWrap.setAttribute('aria-label', 'Slope Side run loop length');
  const slopeTurnButtons = SLOPE_SIDE_TURN_COUNTS.map((turns) => {
    const btn = make('button', 'pk-transport-btn pk-slope-turn-btn', `${turns} Turns`);
    btn.type = 'button';
    btn.setAttribute('data-pk-slope-turns', String(turns));
    btn.setAttribute('aria-pressed', String(turns === activeSlopeTurns));
    slopeTurnsBtnsWrap.append(btn);
    return { btn, turns };
  });
  slopeTurnsRow.append(slopeTurnsEyebrow, slopeTurnsBtnsWrap);

  transportStrip.append(cameraEyebrow, viewGroup, slopeTurnsRow);

  // Interactive Overlay Filter Strip (Tracks · Force Triangle · CoM Trail) + CoM legend tucked underneath
  const overlaySection = make('div', 'pk-overlay-section');
  const overlayEyebrow = make('span', 'pk-strip-eyebrow', '3D Overlays');
  const overlayStrip = make('div', 'pk-overlay-strip');
  overlayStrip.id = 'pk-overlay-strip';
  overlayStrip.setAttribute('role', 'group');
  overlayStrip.setAttribute('aria-label', '3D visual overlay filters');
  const overlaySpecs = [
    { key: 'tracks', label: 'Tracks', datasetKey: 'pocketOverlayTracks' },
    { key: 'force', label: 'Force Triangle', datasetKey: 'pocketOverlayForce' },
    { key: 'com', label: 'CoM Trail', datasetKey: 'pocketOverlayCom' },
  ];
  const overlayState = {
    tracks: doc.body?.dataset?.pocketOverlayTracks !== 'off',
    force: doc.body?.dataset?.pocketOverlayForce !== 'off',
    com: doc.body?.dataset?.pocketOverlayCom !== 'off',
  };
  const overlayButtons = overlaySpecs.map((spec) => {
    const btn = make('button', 'pk-overlay-chip', spec.label);
    btn.type = 'button';
    btn.setAttribute('data-pk-overlay', spec.key);
    btn.setAttribute('aria-pressed', String(overlayState[spec.key]));
    overlayStrip.append(btn);
    return { btn, spec };
  });
  overlaySection.append(overlayEyebrow, overlayStrip, comLegend);

  // Clean V6.6 Level 1-4 Mandatory Turns progression (default when ?coach=full is not set)
  const levelTurnsWrap = make('div', 'pk-level-turns-wrap');
  levelTurnsWrap.id = 'pk-level-turns-wrap';
  levelTurnsWrap.hidden = fullCoachMode;
  const levelTurnsEyebrow = make('span', 'pk-strip-eyebrow', 'Mandatory Turns');
  const levelTabsRow = make('div', 'pk-level-tabs');
  levelTabsRow.id = 'pk-level-tabs';
  levelTabsRow.setAttribute('role', 'tablist');
  levelTabsRow.setAttribute('aria-label', 'Mandatory turns by riding level');
  let activeLevelId = LEVEL_MANDATORY_TURNS[0].id;
  const levelGrid = make('div', 'pk-level-grid');
  levelGrid.id = 'pk-level-grid';
  levelGrid.setAttribute('role', 'group');
  levelGrid.setAttribute('aria-label', 'Mandatory turns for selected level');

  const levelTabButtons = LEVEL_MANDATORY_TURNS.map((lvl) => {
    const tab = make('button', 'pk-level-tab', lvl.label);
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.setAttribute('data-pk-level-tab', lvl.id);
    tab.setAttribute('aria-selected', String(lvl.id === activeLevelId));
    levelTabsRow.append(tab);
    return { tab, lvl };
  });

  let activeCoachPresetId = null;
  let activeMandatoryTurnId = null;
  let applyingCoachPreset = false;
  let midRunSwitchTurns = 0;
  let activeFrontFootPivot = 0;
  let preferredSwitchCount = DEFAULT_SWITCH_TURN_COUNT;
  const mandatoryTurnButtonsById = new Map();
  let mandatoryTurnClickHandler = null;
  let switchCountClickHandler = null;

  const switchCountRow = make('div', 'pk-switch-count-row');
  switchCountRow.id = 'pk-switch-count-row';
  switchCountRow.hidden = true;
  const switchCountLabel = make('span', 'pk-switch-count-label', 'Turns (Reg → Sw)');
  const switchCountPills = make('div', 'pk-switch-count-pills');
  switchCountPills.setAttribute('role', 'group');
  switchCountPills.setAttribute('aria-label', 'Number of mirrored turns before mid-run flip');
  const switchCountButtons = POCKET_SWITCH_TURN_COUNTS.map((n) => {
    const btn = make('button', 'pk-switch-count-btn', `${n} + ${n}`);
    btn.type = 'button';
    btn.setAttribute('data-pk-switch-count', String(n));
    btn.setAttribute('aria-pressed', String(n === preferredSwitchCount));
    btn.onclick = () => switchCountClickHandler?.(n);
    switchCountPills.append(btn);
    return { btn, count: n };
  });
  switchCountRow.append(switchCountLabel, switchCountPills);

  const renderMandatoryLevel = (levelId) => {
    activeLevelId = levelId;
    const lvl = LEVEL_MANDATORY_TURNS.find((l) => l.id === levelId) ?? LEVEL_MANDATORY_TURNS[0];
    for (const { tab, lvl: item } of levelTabButtons) {
      tab.setAttribute('aria-selected', String(item.id === lvl.id));
    }
    levelGrid.dataset.count = String(lvl.turns.length);
    levelGrid.replaceChildren();
    mandatoryTurnButtonsById.clear();
    for (const turn of lvl.turns) {
      const btn = make('button', 'pk-level-card');
      btn.type = 'button';
      btn.setAttribute('data-pk-mandatory-turn', turn.id);
      btn.setAttribute('aria-pressed', String(activeMandatoryTurnId === turn.id));
      const meta = make('span', 'pk-level-card-meta', turn.meta);
      const lbl = make('span', 'pk-level-card-label', turn.label);
      btn.append(meta, lbl);
      btn.onclick = () => mandatoryTurnClickHandler?.(turn.id);
      levelGrid.append(btn);
      mandatoryTurnButtonsById.set(turn.id, btn);
    }
  };
  for (const { tab, lvl } of levelTabButtons) {
    tab.onclick = () => renderMandatoryLevel(lvl.id);
  }
  levelTurnsWrap.append(levelTurnsEyebrow, levelTabsRow, levelGrid, switchCountRow);
  coachPresetsWrap.hidden = !fullCoachMode;

  // Collapse Rider Sizing, Binding Angles, Look/Stance, Dial 3, Fine Speed & Telemetry under "Setup & Stance"
  const setupAccordion = make('details', 'pk-setup-accordion');
  setupAccordion.id = 'pk-setup-accordion';
  const setupSummary = make('summary', 'pk-setup-summary', '⚙ Setup & Stance · Duck · Up · 50%');
  setupSummary.id = 'pk-setup-summary';
  const setupBody = make('div', 'pk-setup-body');
  if (fullCoachMode) {
    setupBody.append(modeSection, dial3Card, riderStrip, fineSpeedCard, telemetryPill);
  } else {
    setupBody.append(
      overlaySection,
      modeSection,
      dial3Card,
      riderStrip,
      fineSpeedCard,
      telemetryPill,
    );
  }
  setupAccordion.append(setupSummary, setupBody);

  renderManeuverCategory(activeManeuverCatId);
  renderMandatoryLevel(activeLevelId);

  const isPocketAppSurface = Boolean(
    doc.documentElement?.classList?.contains?.('pocket-app') ||
    doc.defaultView?.__FORCE_POCKET_APP__ ||
    href.includes('app=pocket'),
  );
  const installCard = make('div', 'pk-install-card');
  installCard.id = 'pk-install-card';
  installCard.hidden = !isPocketAppSurface;
  const installBtn = make('button', 'pk-install-btn', '📲 Install on Home Screen');
  installBtn.id = 'pk-install-btn';
  installBtn.type = 'button';
  installBtn.dataset.installState = 'guide';
  const installStatus = make(
    'p',
    'pk-install-status',
    'Tap above to add KSM Simulator to your Home Screen',
  );
  installStatus.id = 'pocket-install-status';
  installStatus.setAttribute('role', 'status');
  const installSheet = make('div', 'pk-install-sheet');
  installSheet.id = 'pk-install-sheet';
  installSheet.hidden = true;
  installCard.append(installBtn, installStatus, installSheet);

  const versionFooter = make('div', 'pk-version-footer');
  versionFooter.id = 'pk-version-footer';
  const versionLeft = make(
    'span',
    'pk-version-main',
    `v${POCKET_KNIFE_VERSION.version} · Build #${POCKET_KNIFE_VERSION.buildNumber}`,
  );
  const versionRight = make('span', 'pk-version-meta', `KSM Sim ${POCKET_KNIFE_VERSION.engine}`);
  versionFooter.append(versionLeft, versionRight);

  if (fullCoachMode) {
    root.replaceChildren(
      headerRow,
      activeMoveBanner,
      coachPresetsWrap,
      dial1Card,
      dial2Card,
      transportStrip,
      overlaySection,
      setupAccordion,
      installCard,
      versionFooter,
    );
  } else {
    root.replaceChildren(
      headerRow,
      activeMoveBanner,
      dial2Card,
      dial1Card,
      inclinationPill,
      levelTurnsWrap,
      coachPresetsWrap,
      transportStrip,
      setupAccordion,
      installCard,
      versionFooter,
    );
  }

  // KSM Golden Neutral is active by default in the Pocket Knife gift experience
  const initialKsmActive = typeof isKsmAutoTune === 'function' ? Boolean(isKsmAutoTune()) : true;
  doc.documentElement?.classList?.toggle('ksm-autotune-active', initialKsmActive);
  doc.body?.classList?.toggle('ksm-autotune-active', initialKsmActive);
  let initialLook = doc.body?.dataset?.pocketXrayMode;
  let initialStance = doc.body?.dataset?.pocketStance || doc.getElementById('stance')?.value;
  let initialOutfit = doc.body?.dataset?.pocketColorway || 'trackk-alpine';
  const validOutfitIds = new Set(POCKET_OUTFIT_PRESETS.map((p) => p.id));
  try {
    const parsedUrl = new URL(href);
    const qXray = parsedUrl.searchParams.get('xray') || parsedUrl.searchParams.get('look');
    if (['solid', 'xray', 'wireframe'].includes(qXray)) initialLook = qXray;
    const qStance = parsedUrl.searchParams.get('stance');
    if (qStance === 'goofy' || qStance === 'regular') initialStance = qStance;
    const qOutfit = parsedUrl.searchParams.get('outfit') || parsedUrl.searchParams.get('colorway');
    if (validOutfitIds.has(qOutfit)) initialOutfit = qOutfit;
  } catch {}
  let lookMode = ['solid', 'xray', 'wireframe'].includes(initialLook) ? initialLook : 'solid';
  let stanceMode = initialStance === 'goofy' ? 'goofy' : 'regular';
  let outfitMode = validOutfitIds.has(initialOutfit) ? initialOutfit : 'trackk-alpine';
  if (doc.body?.dataset) {
    doc.body.dataset.ksmAutoTune = initialKsmActive ? 'on' : 'off';
    doc.body.dataset.pocketXrayMode = lookMode;
    doc.body.dataset.pocketStance = stanceMode;
    doc.body.dataset.pocketColorway = outfitMode;
    doc.body.dataset.pocketOverlayTracks = overlayState.tracks ? 'on' : 'off';
    doc.body.dataset.pocketOverlayForce = overlayState.force ? 'on' : 'off';
    doc.body.dataset.pocketOverlayCom = overlayState.com ? 'on' : 'off';
    doc.body.dataset.pocketArmSwing = doc.body.dataset.pocketArmSwing || '100';
  }

  const formatSpeedBadge = (spd) => {
    const snapped = clamp(Math.round(Number(spd) * 4) / 4, 0.25, 3);
    return snapped.toFixed(2).replace(/0$/, '') + '×';
  };

  const applyAdvancedState = (open) => {
    advancedOpen = Boolean(open);
    doc.documentElement?.classList?.toggle('pocket-ksm-simplified', !advancedOpen);
    doc.body?.classList?.toggle('pocket-ksm-simplified', !advancedOpen);
    doc.documentElement?.classList?.toggle('pocket-authoring-open', advancedOpen);
    doc.body?.classList?.toggle('pocket-authoring-open', advancedOpen);
    advBtn.setAttribute('aria-pressed', String(advancedOpen));
    advBtn.textContent = advancedOpen ? '✨ 3-Dial KSM' : '🔧 Advanced';
  };
  applyAdvancedState(advancedOpen);

  const unlockAndFullScale = () => {
    const lockEl = doc.getElementById('pocket-lock');
    if (lockEl && lockEl.checked) {
      lockEl.disabled = false;
      lockEl.checked = false;
      fireChange(lockEl);
    }
    const scaleToggle = doc.getElementById('corridor-scale-toggle');
    if (scaleToggle && scaleToggle.getAttribute('aria-pressed') === 'false') {
      fireClick(scaleToggle);
    }
    const corridorInput = doc.getElementById('corridor-width');
    if (corridorInput) {
      corridorInput.disabled = false;
      if (Number(corridorInput.max) < 16) {
        corridorInput.min = '2';
        corridorInput.max = '18';
      }
    }
    const mixInput = doc.getElementById('pocket-mix');
    if (mixInput) mixInput.disabled = false;
    const speedOrig = doc.getElementById('speed');
    if (speedOrig && Number(speedOrig.max) < 3) speedOrig.max = '3';
    const speedSide = doc.getElementById('speed-side');
    if (speedSide && Number(speedSide.max) < 3) speedSide.max = '3';
  };

  const formatHeightBadge = (cm) => {
    const h = clamp(Math.round(Number(cm) || 178), 145, 205);
    const totalIn = Math.round(h / 2.54);
    const ft = Math.floor(totalIn / 12);
    const inch = totalIn % 12;
    return `${h} cm · ${ft}'${inch}"`;
  };
  const formatWeightBadge = (kg) => {
    const w = clamp(Math.round(Number(kg) || 76), 40, 115);
    const lbs = Math.round(w * 2.20462);
    return `${w} kg · ${lbs} lb`;
  };
  const formatStanceBadge = (cm) => {
    const s = clamp(Math.round(Number(cm) || 54), 44, 64);
    const inches = (s / 2.54).toFixed(1);
    return `${s} cm · ${inches}"`;
  };
  const formatBoardBadge = (cm) => {
    const b = clamp(Math.round(Number(cm) || 155), 135, 180);
    return `${b} cm`;
  };
  const formatInclinationBadge = (pct) => {
    const p = clamp(Math.round(parseFinite(pct, 50) / 5) * 5, 0, 100);
    if (p <= 0) return 'Angulated · 0%';
    if (p >= 100) return 'Inclined · 100%';
    if (p === 50) return 'Balanced · 50%';
    return `Ang · Incl · ${p}%`;
  };
  const formatArmSwingBadge = (pct) => {
    const v = clamp(Math.round(parseFinite(pct, 100) / 10) * 10, 0, 150);
    if (v <= 0) return 'Quiet · 0%';
    if (v === 100) return 'Relaxed · 100%';
    if (v >= 150) return 'Racy · 150%';
    return `${v}%`;
  };
  const computeBodyOpenDeg = (widthM, carvePct) => {
    if (widthM < 5 && carvePct < 50) return 15;
    const widthFactor = clamp((widthM - 5.5) / 6.5, 0, 1);
    const carveFactor = clamp(carvePct / 100, 0, 1);
    const extra = 12 * widthFactor + 8 * carveFactor * (0.35 + 0.65 * widthFactor);
    return clamp(15 + Math.round(extra / 5) * 5, 15, 35);
  };
  const writeBodyOpenDeg = (widthM, carvePct) => {
    const openDeg = computeBodyOpenDeg(widthM, carvePct);
    const bodyOpenInput = doc.getElementById('body-open');
    if (bodyOpenInput) {
      bodyOpenInput.disabled = false;
      bodyOpenInput.value = String(openDeg);
      fireInput(bodyOpenInput);
    }
  };
  const syncBodyOpenFromCurrent = () => {
    const curWidth = clamp(
      parseFinite(doc.getElementById('corridor-width')?.value ?? widthSlider.value, 3.5),
      2,
      18,
    );
    const curCarve = clamp(
      Math.round(parseFinite(doc.getElementById('pocket-mix')?.value ?? carveSlider.value, 0)),
      0,
      100,
    );
    writeBodyOpenDeg(curWidth, curCarve);
  };

  let stanceCustom = false;
  let boardCustom = false;
  let bendCustom = false;
  let writingFlexInputs = false;
  let syncing = false;
  const sync = () => {
    if (syncing) return;
    syncing = true;
    let initializedBendInput = null;
    try {
      const mixInput = doc.getElementById('pocket-mix');
      const corridorInput = doc.getElementById('corridor-width');
      const edgeInput = doc.getElementById('edge');
      const amountInput = doc.getElementById('amount');
      const bendInput = doc.getElementById('board-bend');
      const twistInput = doc.getElementById('board-twist');
      const playOrig = doc.getElementById('play');
      const speedOrig = doc.getElementById('speed');
      const elOrig = doc.getElementById('elevation');
      const azOrig = doc.getElementById('azimuth');

      const riderHeightCm = clamp(Math.round(Number(heightSlider.value) || 178), 145, 205);
      const riderWeightKg = clamp(Math.round(Number(weightSlider.value) || 76), 40, 115);
      const propStanceCm = clamp(Math.round(riderHeightCm * 0.305), 44, 64);
      const stanceWidthCm = stanceCustom
        ? clamp(Math.round(Number(stanceSlider.value) || propStanceCm), 44, 64)
        : propStanceCm;
      const propBoardCm = clamp(
        Math.round(155 + (riderHeightCm - 178) * 0.42 + (riderWeightKg - 76) * 0.18),
        135,
        180,
      );
      const boardLengthCm = boardCustom
        ? clamp(Math.round(Number(boardSlider.value) || propBoardCm), 135, 180)
        : propBoardCm;
      const inclinationPct = clamp(
        Math.round(parseFinite(inclinationSlider.value, 50) / 5) * 5,
        0,
        100,
      );
      const armSwingPct = clamp(
        Math.round(parseFinite(armSwingSlider.value, 100) / 10) * 10,
        0,
        150,
      );
      const frontDeg = clamp(
        Math.round(parseFinite(frontBindingSlider.value, 15) / 3) * 3,
        -15,
        60,
      );
      const rearDeg = clamp(Math.round(parseFinite(rearBindingSlider.value, -15) / 3) * 3, -30, 54);
      const fmtDeg = (d) => (d > 0 ? `+${d}°` : `${d}°`);
      const matchedBinding = matchBindingPreset(frontDeg, rearDeg);

      heightSlider.value = String(riderHeightCm);
      heightValue.textContent = formatHeightBadge(riderHeightCm);
      weightSlider.value = String(riderWeightKg);
      weightValue.textContent = formatWeightBadge(riderWeightKg);
      stanceSlider.value = String(stanceWidthCm);
      stanceValue.textContent = formatStanceBadge(stanceWidthCm);
      boardSlider.value = String(boardLengthCm);
      boardValue.textContent = formatBoardBadge(boardLengthCm);
      inclinationSlider.value = String(inclinationPct);
      inclinationValue.textContent = formatInclinationBadge(inclinationPct);
      armSwingSlider.value = String(armSwingPct);
      armSwingValue.textContent = formatArmSwingBadge(armSwingPct);
      if (doc.body?.dataset) {
        doc.body.dataset.pocketArmSwing = String(armSwingPct);
      }
      angCapBtn.setAttribute('aria-pressed', String(inclinationPct <= 0));
      inclCapBtn.setAttribute('aria-pressed', String(inclinationPct >= 100));
      frontBindingSlider.value = String(frontDeg);
      rearBindingSlider.value = String(rearDeg);
      bindingValue.textContent = `${matchedBinding ? matchedBinding.label : 'Custom'} · ${fmtDeg(frontDeg)} / ${fmtDeg(rearDeg)}`;
      for (const { btn, preset } of bindingPresetButtons) {
        btn.setAttribute('aria-pressed', String(matchedBinding?.id === preset.id));
      }

      const carvePct = clamp(Math.round(Number(mixInput?.value ?? carveSlider.value ?? 0)), 0, 100);
      const widthM = clamp(Number(corridorInput?.value ?? widthSlider.value ?? 3.5), 2, 18);
      const edgeDeg = Math.round(Number(edgeInput?.value ?? Math.round(16 + 0.14 * carvePct)));
      const amountPct = Math.round(Number(amountInput?.value ?? 100));
      const nominalBendMm = Number((10 + 6 * (carvePct / 100)).toFixed(1));
      const nominalTwistDeg = Number((6 - 2.4 * (carvePct / 100)).toFixed(1));
      const pocketActive = !root.hidden && doc.body?.dataset?.pocketKnife !== 'false';
      if (pocketActive && !bendCustom && bendInput && Number(bendInput.value) === 4) {
        bendInput.value = String(nominalBendMm);
        initializedBendInput = bendInput;
      }
      const baseBendMm = Number.isFinite(Number(bendInput?.value))
        ? Number(bendInput.value)
        : nominalBendMm;
      const baseTwistDeg = Number.isFinite(Number(twistInput?.value))
        ? Math.abs(Number(twistInput.value))
        : nominalTwistDeg;
      const ksmState = doc.body?.dataset?.ksmAutoTune;
      const ksmAutoTune =
        typeof isKsmAutoTune === 'function'
          ? Boolean(isKsmAutoTune())
          : ksmState === 'off'
            ? false
            : ksmState === 'on'
              ? true
              : Boolean(doc.documentElement?.classList?.contains?.('ksm-autotune-active'));
      const displayFlex = applyKsmAutoTuneToBoardFlex(
        { bend: baseBendMm, twist: baseTwistDeg },
        { ksmAutoTune, riderHeightCm, riderWeightKg, stanceWidthCm, boardLengthCm },
      );
      const displayBendMm = Math.max(0, Number(displayFlex.bend) || 0);
      const displayTwistDeg = Math.abs(Number(displayFlex.twist) || 0);

      carveSlider.value = String(carvePct);
      const styleWord = carvePct <= 5 ? 'Sliding' : carvePct >= 95 ? 'Carved' : 'Blend';
      dial1Value.textContent = `${carvePct}% ${styleWord} · ${edgeDeg}°`;
      for (const { btn, preset } of styleButtons) {
        btn.setAttribute('aria-pressed', String(Math.abs(carvePct - preset.carve) <= 2));
      }

      widthSlider.value = String(clamp(widthM, 2, 16));
      dial2Value.textContent = `${widthM.toFixed(1)} m`;
      for (const { btn, preset } of widthButtons) {
        btn.setAttribute('aria-pressed', String(Math.abs(widthM - preset.width) < 0.26));
      }

      const activeUnweightEl = doc.querySelector?.('[data-short-unweight][aria-pressed="true"]');
      const activeMode =
        activeUnweightEl?.dataset?.shortUnweight ||
        activeUnweightEl?.getAttribute?.('data-short-unweight') ||
        'extension';
      const activePreset = weightPresets.find((p) => p.mode === activeMode) || weightPresets[0];
      dial3Value.textContent = `${activePreset.shortLabel} · ${amountPct}%`;
      for (const { btn, preset } of weightButtons) {
        btn.setAttribute('aria-pressed', String(preset.mode === activeMode));
      }
      const comUpLbl = comLegend.querySelector('[data-pk-com-up]');
      const comDnLbl = comLegend.querySelector('[data-pk-com-dn]');
      const comMidLbl = comLegend.querySelector('[data-pk-com-mid]');
      if (activeMode === 'retraction') {
        if (comUpLbl) comUpLbl.textContent = 'Legs Extend';
        if (comDnLbl) comDnLbl.textContent = 'Legs Retract';
        if (comMidLbl) comMidLbl.textContent = 'Hold';
      } else {
        if (comUpLbl) comUpLbl.textContent = 'CoM Up';
        if (comDnLbl) comDnLbl.textContent = 'CoM Down';
        if (comMidLbl) comMidLbl.textContent = 'Apex';
      }

      telemetryPill.textContent = `Edge ${edgeDeg}° · Corridor ${widthM.toFixed(1)}m · Board ${boardLengthCm}cm · Stance ${stanceWidthCm}cm (${fmtDeg(frontDeg)}/${fmtDeg(rearDeg)}) · Bend ${displayBendMm.toFixed(1)}mm · Twist ${displayTwistDeg.toFixed(1)}°`;

      const rawSpeed = Number(speedOrig?.value ?? speedSlider.value ?? POCKET_DEFAULT_SPEED);
      const isPlaying = playOrig
        ? playOrig.getAttribute('aria-pressed') !== 'false' &&
          playOrig.textContent !== 'Play' &&
          rawSpeed > 0
        : rawSpeed > 0;
      playBtn.setAttribute('aria-pressed', String(isPlaying));
      playBtn.textContent = isPlaying ? '⏸' : '▶';

      const curSpeed = clamp(
        rawSpeed > 0 ? rawSpeed : Number(speedSlider.value || POCKET_DEFAULT_SPEED),
        0.25,
        3,
      );
      speedSlider.value = String(Math.round(curSpeed * 4) / 4);
      speedValue.textContent = formatSpeedBadge(curSpeed);

      const curEl = Number(elOrig?.value ?? 25);
      const curAz = Number(azOrig?.value ?? -55);
      const camViewDs = doc.body?.dataset?.pocketCameraView;
      const activeView =
        camViewDs === 'tail-low' || camViewDs === 'slope-side'
          ? camViewDs
          : curEl >= 75
            ? 'overhead'
            : curEl <= 18 && Math.abs(curAz) <= 45
              ? 'frontside'
              : curEl <= 18 && Math.abs(Math.abs(curAz) - 180) <= 45
                ? 'backside'
                : curAz <= -90 || curAz >= 90
                  ? 'back-angle'
                  : 'angle';
      for (const { btn, vp } of viewButtons) {
        btn.setAttribute('aria-pressed', String(vp.view === activeView));
      }
      slopeTurnsRow.hidden = camViewDs !== 'slope-side';
      const dsSlopeTurns = Number(doc.body?.dataset?.pocketSlopeTurns);
      if (SLOPE_SIDE_TURN_COUNTS.includes(dsSlopeTurns)) {
        activeSlopeTurns = dsSlopeTurns;
      }
      for (const { btn, turns } of slopeTurnButtons) {
        btn.setAttribute('aria-pressed', String(turns === activeSlopeTurns));
      }

      const rawLook = doc.body?.dataset?.pocketXrayMode;
      if (['solid', 'xray', 'wireframe'].includes(rawLook)) lookMode = rawLook;
      else if (doc.body?.dataset) doc.body.dataset.pocketXrayMode = lookMode;
      for (const { btn, preset } of lookButtons) {
        btn.setAttribute('aria-pressed', String(preset.mode === lookMode));
      }

      const rawOutfit = doc.body?.dataset?.pocketColorway;
      if (validOutfitIds.has(rawOutfit)) outfitMode = rawOutfit;
      else if (doc.body?.dataset) doc.body.dataset.pocketColorway = outfitMode;
      for (const { btn, preset } of outfitButtons) {
        btn.setAttribute('aria-pressed', String(preset.id === outfitMode));
      }

      const stanceSelect = doc.getElementById('stance');
      const rawStance = stanceSelect?.value || doc.body?.dataset?.pocketStance;
      if (rawStance === 'goofy' || rawStance === 'regular') stanceMode = rawStance;
      if (doc.body?.dataset) {
        doc.body.dataset.pocketStance = stanceMode;
        doc.body.dataset.pocketFrontFootPivot = String(activeFrontFootPivot);
      }
      stanceToggle.setAttribute('data-pk-stance', stanceMode);
      stanceToggle.setAttribute('aria-pressed', String(stanceMode === 'goofy'));
      stanceToggle.textContent = stanceMode === 'goofy' ? 'Switch' : 'Regular';

      // Sync Overlay Filter Strip + CoM legend
      for (const { btn, spec } of overlayButtons) {
        if (doc.body?.dataset) {
          const dsVal = doc.body.dataset[spec.datasetKey];
          if (dsVal === 'on' || dsVal === 'off') overlayState[spec.key] = dsVal === 'on';
          else doc.body.dataset[spec.datasetKey] = overlayState[spec.key] ? 'on' : 'off';
        }
        btn.setAttribute('aria-pressed', String(overlayState[spec.key]));
      }
      comLegend.hidden = !overlayState.com;

      // Sync Setup & Stance accordion summary badge
      const bindShort = matchedBinding
        ? matchedBinding.label
        : `${fmtDeg(frontDeg)}/${fmtDeg(rearDeg)}`;
      const stanceShort = stanceMode === 'goofy' ? 'Switch' : 'Regular';
      setupSummary.textContent = `⚙ Setup & Stance · ${bindShort} · ${activePreset.shortLabel} · ${inclinationPct}% · ${stanceShort}`;

      // Sync Coach Cards active highlight + Coach Mode Maneuver Switcher banner
      const currentSceneLesson = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
      const isSandbox = currentSceneLesson === 'pocket-knife' || currentSceneLesson === '';
      dial1Card.hidden = !isSandbox;
      dial2Card.hidden = !isSandbox;
      dial3Card.hidden = !isSandbox;
      if (!fullCoachMode) {
        inclinationPill.hidden = !isSandbox;
      }
      activeMoveBanner.hidden = isSandbox;
      if (!isSandbox) {
        const meta = findCoachMoveMeta(currentSceneLesson);
        const rawTitle =
          doc.getElementById('title')?.textContent?.split(' · ')[0] || currentSceneLesson;
        activeMoveTitle.textContent = meta ? `${meta.move.tag} · ${meta.move.title}` : rawTitle;
        activeMoveCue.textContent = doc.getElementById('cue')?.textContent || '';
        const edgeSwitchEl = doc.getElementById('lesson-edge-switch');
        const showEdgeSwitch = Boolean(edgeSwitchEl && !edgeSwitchEl.hidden);
        activeMoveEdgeRow.hidden = !showEdgeSwitch;
        if (showEdgeSwitch) {
          const curEdge = doc.getElementById('working-edge')?.value || 'heel';
          const origBoth = doc.getElementById('lesson-edge-both');
          moveBothBtn.hidden = !origBoth || origBoth.hidden;
          moveHeelBtn.setAttribute('aria-pressed', String(curEdge === 'heel'));
          moveToeBtn.setAttribute('aria-pressed', String(curEdge === 'toe'));
          moveBothBtn.setAttribute('aria-pressed', String(curEdge === 'both'));
        }
      }
      for (const [id, btn] of maneuverButtonsById.entries()) {
        btn.setAttribute('aria-pressed', String(id === currentSceneLesson));
      }
      for (const { btn, preset } of coachPresetButtons) {
        btn.setAttribute('aria-pressed', String(isSandbox && activeCoachPresetId === preset.id));
      }
      for (const [turnId, btn] of mandatoryTurnButtonsById.entries()) {
        btn.setAttribute('aria-pressed', String(isSandbox && activeMandatoryTurnId === turnId));
      }
      switchCountRow.hidden = !(isSandbox && midRunSwitchTurns > 0);
      for (const { btn, count } of switchCountButtons) {
        btn.setAttribute('aria-pressed', String(midRunSwitchTurns === count));
      }
      if (doc.body?.dataset) {
        doc.body.dataset.pocketActivePreset = activeCoachPresetId || '';
        doc.body.dataset.pocketActiveMandatoryTurn = activeMandatoryTurnId || '';
        doc.body.dataset.pocketMidRunSwitchTurns = String(isSandbox ? midRunSwitchTurns : 0);
      }
      // Keep on-stage Quick Pill and upper-left mini HUD in sync whenever drawer controls update
      doc.getElementById('pk-stage-quick-pill')?._syncQuickPill?.();
      doc.getElementById('pk-stage-hud')?._syncStageHud?.();
    } finally {
      syncing = false;
    }
    if (initializedBendInput) {
      writingFlexInputs = true;
      try {
        fireInput(initializedBendInput);
      } finally {
        writingFlexInputs = false;
      }
    }
  };

  const writeNominalBoardFlex = (carvePct) => {
    const bendMm = Number((10 + 6 * (carvePct / 100)).toFixed(1));
    const twistDeg = Number((6 - 2.4 * (carvePct / 100)).toFixed(1));
    const bendInput = doc.getElementById('board-bend');
    const twistInput = doc.getElementById('board-twist');
    writingFlexInputs = true;
    try {
      if (bendInput) {
        bendInput.value = String(bendMm);
        fireInput(bendInput);
      }
      if (twistInput) {
        twistInput.value = String(twistDeg);
        fireInput(twistInput);
      }
    } finally {
      writingFlexInputs = false;
    }
  };

  const applyCarve = (rawCarvePct, explicitMovement, explicitEdge) => {
    if (!applyingCoachPreset) {
      activeCoachPresetId = null;
      activeMandatoryTurnId = null;
      activeFrontFootPivot = 0;
    }
    const carvePct = clamp(Math.round(parseFinite(rawCarvePct, 0) / 5) * 5, 0, 100);
    const savedWidth = clamp(
      Number(doc.getElementById('corridor-width')?.value ?? widthSlider.value ?? 3.5),
      2,
      18,
    );
    unlockAndFullScale();

    const movSelect = doc.getElementById('pocket-movement');
    if (movSelect && !['sliding', 'blend', 'carve'].includes(movSelect.value)) {
      movSelect.value = 'sliding';
      fireChange(movSelect);
      unlockAndFullScale();
    }

    const corridorInput = doc.getElementById('corridor-width');
    if (corridorInput && Math.abs(Number(corridorInput.value) - savedWidth) > 0.05) {
      corridorInput.value = String(savedWidth);
      fireInput(corridorInput);
    }

    const mixInput = doc.getElementById('pocket-mix');
    if (mixInput) {
      mixInput.disabled = false;
      mixInput.value = String(carvePct);
      fireInput(mixInput);
      fireChange(mixInput);
    }

    const edgeDeg = Number.isFinite(explicitEdge) ? explicitEdge : Math.round(16 + 0.14 * carvePct);
    const edgeInput = doc.getElementById('edge');
    if (edgeInput) {
      edgeInput.value = String(edgeDeg);
      fireInput(edgeInput);
      fireChange(edgeInput);
    }

    writeBodyOpenDeg(savedWidth, carvePct);
    writeNominalBoardFlex(carvePct);

    sync();
    syncCallback?.();
  };

  const applyRiderProfile = (source = 'height') => {
    if (!applyingCoachPreset) {
      activeCoachPresetId = null;
      activeMandatoryTurnId = null;
    }
    const riderHeightCm = clamp(Math.round(Number(heightSlider.value) || 178), 145, 205);
    const riderWeightKg = clamp(Math.round(Number(weightSlider.value) || 76), 40, 115);
    const propStanceCm = clamp(Math.round(riderHeightCm * 0.305), 44, 64);
    if (source === 'stance') {
      stanceCustom = true;
    } else if (!stanceCustom) {
      stanceSlider.value = String(propStanceCm);
    }
    const stanceWidthCm = stanceCustom
      ? clamp(Math.round(Number(stanceSlider.value) || propStanceCm), 44, 64)
      : propStanceCm;
    const propBoardCm = clamp(
      Math.round(155 + (riderHeightCm - 178) * 0.42 + (riderWeightKg - 76) * 0.18),
      135,
      180,
    );
    if (source === 'board') {
      boardCustom = true;
    } else if (!boardCustom) {
      boardSlider.value = String(propBoardCm);
    }
    const boardLengthCm = boardCustom
      ? clamp(Math.round(Number(boardSlider.value) || propBoardCm), 135, 180)
      : propBoardCm;
    const inclinationPct = clamp(
      Math.round(parseFinite(inclinationSlider.value, 50) / 5) * 5,
      0,
      100,
    );
    const frontDeg = clamp(Math.round(parseFinite(frontBindingSlider.value, 15) / 3) * 3, -15, 60);
    const rearDeg = clamp(Math.round(parseFinite(rearBindingSlider.value, -15) / 3) * 3, -30, 54);
    heightSlider.value = String(riderHeightCm);
    weightSlider.value = String(riderWeightKg);
    stanceSlider.value = String(stanceWidthCm);
    boardSlider.value = String(boardLengthCm);
    inclinationSlider.value = String(inclinationPct);
    frontBindingSlider.value = String(frontDeg);
    rearBindingSlider.value = String(rearDeg);
    if (doc.body?.dataset) {
      doc.body.dataset.riderHeightCm = String(riderHeightCm);
      doc.body.dataset.riderWeightKg = String(riderWeightKg);
      doc.body.dataset.stanceWidthCm = String(stanceWidthCm);
      doc.body.dataset.boardLengthCm = String(boardLengthCm);
      doc.body.dataset.inclinationPercent = String(inclinationPct);
      doc.body.dataset.frontBindingDeg = String(frontDeg);
      doc.body.dataset.rearBindingDeg = String(rearDeg);
    }
    const mixInput = doc.getElementById('pocket-mix');
    const carvePct = clamp(
      Math.round(parseFinite(mixInput?.value ?? carveSlider.value, 0)),
      0,
      100,
    );
    writeNominalBoardFlex(carvePct);
    sync();
    syncCallback?.();
  };
  heightSlider.oninput = () => applyRiderProfile('height');
  heightSlider.onchange = () => applyRiderProfile('height');
  heightPill.ondblclick = () => {
    heightSlider.value = '178';
    applyRiderProfile('height');
  };
  weightSlider.oninput = () => applyRiderProfile('weight');
  weightSlider.onchange = () => applyRiderProfile('weight');
  weightPill.ondblclick = () => {
    weightSlider.value = '76';
    applyRiderProfile('weight');
  };
  stanceSlider.oninput = () => applyRiderProfile('stance');
  stanceSlider.onchange = () => applyRiderProfile('stance');
  stancePill.ondblclick = () => {
    stanceCustom = false;
    applyRiderProfile('height');
  };
  boardSlider.oninput = () => applyRiderProfile('board');
  boardSlider.onchange = () => applyRiderProfile('board');
  boardPill.ondblclick = () => {
    boardCustom = false;
    applyRiderProfile('height');
  };
  inclinationSlider.oninput = () => applyRiderProfile('inclination');
  inclinationSlider.onchange = () => applyRiderProfile('inclination');
  angCapBtn.onclick = () => {
    inclinationSlider.value = '0';
    applyRiderProfile('inclination');
  };
  inclCapBtn.onclick = () => {
    inclinationSlider.value = '100';
    applyRiderProfile('inclination');
  };
  inclinationLabel.onclick = () => {
    inclinationSlider.value = '50';
    applyRiderProfile('inclination');
  };
  inclinationPill.ondblclick = (event) => {
    if (event?.target?.closest?.('.pk-incl-endcap')) return;
    inclinationSlider.value = '50';
    applyRiderProfile('inclination');
  };
  const applyArmSwing = () => {
    const pct = clamp(Math.round(parseFinite(armSwingSlider.value, 100) / 10) * 10, 0, 150);
    armSwingSlider.value = String(pct);
    if (doc.body?.dataset) doc.body.dataset.pocketArmSwing = String(pct);
    sync();
    syncCallback?.();
  };
  armSwingSlider.oninput = applyArmSwing;
  armSwingSlider.onchange = applyArmSwing;
  armSwingPill.ondblclick = () => {
    armSwingSlider.value = '100';
    applyArmSwing();
  };
  frontBindingSlider.oninput = () => applyRiderProfile('bindings');
  frontBindingSlider.onchange = () => applyRiderProfile('bindings');
  rearBindingSlider.oninput = () => applyRiderProfile('bindings');
  rearBindingSlider.onchange = () => applyRiderProfile('bindings');
  const setOverlays = (patch = {}) => {
    for (const { spec } of overlayButtons) {
      if (typeof patch[spec.key] === 'boolean') {
        overlayState[spec.key] = patch[spec.key];
      }
      if (doc.body?.dataset) {
        doc.body.dataset[spec.datasetKey] = overlayState[spec.key] ? 'on' : 'off';
      }
    }
    sync();
    syncCallback?.();
  };
  for (const { btn, spec } of overlayButtons) {
    btn.onclick = () => {
      if (!applyingCoachPreset) {
        activeCoachPresetId = null;
        activeMandatoryTurnId = null;
      }
      setOverlays({ [spec.key]: !overlayState[spec.key] });
    };
  }

  movesToggleBtn.onclick = () => {
    const nextOpen = maneuverDrawer.hidden;
    maneuverDrawer.hidden = !nextOpen;
    movesToggleBtn.setAttribute('aria-expanded', String(nextOpen));
    if (nextOpen) {
      const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
      const meta = findCoachMoveMeta(curId);
      renderManeuverCategory(meta?.category?.id || activeManeuverCatId);
    }
  };

  backSandboxBtn.onclick = () => {
    selectLessonCallback?.('pocket-knife');
    syncBodyOpenFromCurrent();
    sync();
    syncCallback?.();
  };

  for (const [btn, edgeVal] of [
    [moveHeelBtn, 'heel'],
    [moveToeBtn, 'toe'],
    [moveBothBtn, 'both'],
  ]) {
    btn.onclick = () => {
      const origEdgeBtn = doc.querySelector?.(`[data-lesson-edge="${edgeVal}"]`);
      if (origEdgeBtn) {
        fireClick(origEdgeBtn);
      } else {
        const edgeSel = doc.getElementById('working-edge');
        if (edgeSel) {
          edgeSel.value = edgeVal;
          fireChange(edgeSel);
        }
      }
      sync();
      syncCallback?.();
    };
  }

  const resetBasicTurns = () => {
    activeCoachPresetId = null;
    activeMandatoryTurnId = null;
    midRunSwitchTurns = 0;
    activeFrontFootPivot = 0;
    if (doc.body?.dataset) {
      doc.body.dataset.pocketMidRunSwitchTurns = '0';
      doc.body.dataset.pocketFrontFootPivot = '0';
    }
    const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
    if (curId && curId !== 'pocket-knife') {
      selectLessonCallback?.('pocket-knife');
    }
    heightSlider.value = '178';
    weightSlider.value = '76';
    stanceCustom = false;
    boardCustom = false;
    inclinationSlider.value = '50';
    armSwingSlider.value = '100';
    frontBindingSlider.value = '15';
    rearBindingSlider.value = '-15';
    stanceMode = 'regular';
    lookMode = 'solid';
    overlayState.tracks = true;
    overlayState.force = true;
    overlayState.com = true;
    const stanceSelect = doc.getElementById('stance');
    if (stanceSelect && stanceSelect.value !== 'regular') {
      stanceSelect.value = 'regular';
      fireChange(stanceSelect);
    }
    if (doc.body?.dataset) {
      doc.body.dataset.pocketStance = 'regular';
      doc.body.dataset.pocketXrayMode = 'solid';
      doc.body.dataset.pocketCameraView = 'orbit';
      doc.body.dataset.pocketSlopeTurns = String(DEFAULT_SLOPE_SIDE_TURNS);
      doc.body.dataset.pocketOverlayTracks = 'on';
      doc.body.dataset.pocketOverlayForce = 'on';
      doc.body.dataset.pocketOverlayCom = 'on';
      doc.body.dataset.pocketArmSwing = '100';
    }
    activeSlopeTurns = DEFAULT_SLOPE_SIDE_TURNS;
    const lockInput = doc.getElementById('pocket-lock');
    if (lockInput?.checked) {
      lockInput.checked = false;
      fireChange(lockInput);
    }
    const movSelect = doc.getElementById('pocket-movement');
    if (movSelect && movSelect.value !== 'sliding') {
      movSelect.value = 'sliding';
      fireChange(movSelect);
    }
    const zoomOrig = doc.getElementById('zoom');
    if (zoomOrig) {
      zoomOrig.value = '1';
      fireInput(zoomOrig);
      fireChange(zoomOrig);
    }
    const speedOrig = doc.getElementById('speed');
    if (speedOrig) {
      speedOrig.value = String(POCKET_DEFAULT_SPEED);
      fireInput(speedOrig);
      fireChange(speedOrig);
    }
    const speedSide = doc.getElementById('speed-side');
    if (speedSide) speedSide.value = String(POCKET_DEFAULT_SPEED);
    applyRiderProfile('height');
    applyCarve(0, 'sliding', 16);
    applyWidth(6.5);
    const upBtn = weightButtons.find((w) => w.preset.mode === 'extension')?.btn;
    if (upBtn) upBtn.onclick?.();
    const angleView = viewButtons.find((v) => v.vp.view === 'angle')?.btn;
    if (angleView) angleView.onclick?.();
    sync();
    syncCallback?.();
  };
  basicResetBtn.onclick = resetBasicTurns;

  for (const { btn, preset } of bindingPresetButtons) {
    btn.onclick = () => {
      frontBindingSlider.value = String(preset.frontDeg);
      rearBindingSlider.value = String(preset.rearDeg);
      if (preset.id === 'duck') {
        stanceCustom = false;
      } else {
        stanceCustom = true;
        stanceSlider.value = String(preset.widthCm);
      }
      applyRiderProfile('bindings');
    };
  }

  const applyWidth = (rawWidth) => {
    if (!applyingCoachPreset) {
      activeCoachPresetId = null;
      activeMandatoryTurnId = null;
      activeFrontFootPivot = 0;
    }
    const widthM = clamp(Math.round(Number(rawWidth) * 2) / 2, 2, 16);
    unlockAndFullScale();

    const corridorInput = doc.getElementById('corridor-width');
    const exactInput = doc.getElementById('corridor-exact');
    if (corridorInput) {
      corridorInput.disabled = false;
      corridorInput.min = '2';
      corridorInput.max = '18';
      corridorInput.value = String(widthM);
      fireInput(corridorInput);
      fireChange(corridorInput);
    }
    if (exactInput) {
      exactInput.value = widthM.toFixed(1);
    }

    // Couple bodyOpenDeg to both turn width and carve style (15° neutral up to 35° wide carves)
    const curCarvePct = clamp(
      Math.round(parseFinite(doc.getElementById('pocket-mix')?.value ?? carveSlider.value, 0)),
      0,
      100,
    );
    writeBodyOpenDeg(widthM, curCarvePct);

    sync();
    syncCallback?.();
  };

  const applyWeight = (mode, canonicalAmount) => {
    if (!applyingCoachPreset) {
      activeCoachPresetId = null;
      activeMandatoryTurnId = null;
      activeFrontFootPivot = 0;
    }
    const unweightBtns = doc.querySelectorAll?.('[data-short-unweight]') ?? [];
    const targetBtn = [...unweightBtns].find(
      (b) => b.dataset?.shortUnweight === mode || b.getAttribute?.('data-short-unweight') === mode,
    );
    if (targetBtn) {
      fireClick(targetBtn);
    }
    const amountInput = doc.getElementById('amount');
    if (amountInput) {
      if (Number(amountInput.max) < canonicalAmount) {
        amountInput.max = String(Math.max(300, canonicalAmount));
      }
      amountInput.value = String(canonicalAmount);
      fireInput(amountInput);
      fireChange(amountInput);
    }
    sync();
    syncCallback?.();
  };

  for (const { btn, preset } of styleButtons) {
    btn.onclick = () => applyCarve(preset.carve, preset.movement, preset.edge);
  }
  carveSlider.oninput = () => applyCarve(carveSlider.value);
  carveSlider.onchange = () => applyCarve(carveSlider.value);

  for (const { btn, preset } of widthButtons) {
    btn.onclick = () => applyWidth(preset.width);
  }
  widthSlider.oninput = () => applyWidth(widthSlider.value);
  widthSlider.onchange = () => applyWidth(widthSlider.value);

  for (const { btn, preset } of weightButtons) {
    btn.onclick = () => applyWeight(preset.mode, preset.amount);
  }

  playBtn.onclick = () => {
    const playOrig = doc.getElementById('play');
    if (playOrig) fireClick(playOrig);
    sync();
    syncCallback?.();
  };

  const applySpeed = (rawSpeed) => {
    const spd = clamp(Math.round(Number(rawSpeed) * 4) / 4, 0.25, 3);
    const speedOrig = doc.getElementById('speed');
    const speedSide = doc.getElementById('speed-side');
    if (speedOrig) {
      if (Number(speedOrig.max) < 3) speedOrig.max = '3';
      speedOrig.value = String(spd);
      fireInput(speedOrig);
      fireChange(speedOrig);
    }
    if (speedSide) {
      if (Number(speedSide.max) < 3) speedSide.max = '3';
      speedSide.value = String(spd);
    }
    sync();
    syncCallback?.();
  };
  speedSlider.oninput = () => applySpeed(speedSlider.value);
  speedSlider.onchange = () => applySpeed(speedSlider.value);

  for (const { btn, vp } of viewButtons) {
    btn.onclick = () => {
      const staticFootCloseBtn = doc.getElementById('static-foot-close');
      if (staticFootCloseBtn?.getAttribute('aria-pressed') === 'true') {
        fireClick(staticFootCloseBtn);
      }
      const isSpecialCam = vp.view === 'tail-low' || vp.view === 'slope-side';
      if (doc.body?.dataset) {
        doc.body.dataset.pocketCameraView = isSpecialCam ? vp.view : 'orbit';
        if (vp.view === 'slope-side' && !doc.body.dataset.pocketSlopeTurns) {
          doc.body.dataset.pocketSlopeTurns = String(activeSlopeTurns);
        }
      }
      if (!isSpecialCam) {
        const elOrig = doc.getElementById('elevation');
        const azOrig = doc.getElementById('azimuth');
        if (elOrig) {
          elOrig.value = String(vp.el);
          fireInput(elOrig);
          fireChange(elOrig);
        }
        if (azOrig) {
          azOrig.value = String(vp.az);
          fireInput(azOrig);
          fireChange(azOrig);
        }
      }
      sync();
      syncCallback?.();
    };
  }
  const applySlopeTurns = (turns) => {
    const nextTurns = SLOPE_SIDE_TURN_COUNTS.includes(Number(turns))
      ? Number(turns)
      : DEFAULT_SLOPE_SIDE_TURNS;
    activeSlopeTurns = nextTurns;
    if (doc.body?.dataset) {
      doc.body.dataset.pocketSlopeTurns = String(nextTurns);
    }
    for (const { btn, turns: t } of slopeTurnButtons) {
      btn.setAttribute('aria-pressed', String(t === activeSlopeTurns));
    }
    sync();
    syncCallback?.();
  };
  for (const { btn, turns } of slopeTurnButtons) {
    btn.onclick = () => applySlopeTurns(turns);
  }
  const applyLookMode = (nextMode) => {
    lookMode = ['solid', 'xray', 'wireframe'].includes(nextMode) ? nextMode : 'solid';
    if (doc.body?.dataset) doc.body.dataset.pocketXrayMode = lookMode;
    for (const { btn, preset } of lookButtons) {
      btn.setAttribute('aria-pressed', String(preset.mode === lookMode));
    }
    sync();
    syncCallback?.();
  };
  for (const { btn, preset } of lookButtons) {
    btn.onclick = () => applyLookMode(preset.mode);
  }

  const applyOutfitMode = (nextOutfit) => {
    outfitMode = validOutfitIds.has(nextOutfit) ? nextOutfit : 'trackk-alpine';
    if (doc.body?.dataset) doc.body.dataset.pocketColorway = outfitMode;
    for (const { btn, preset } of outfitButtons) {
      btn.setAttribute('aria-pressed', String(preset.id === outfitMode));
    }
    sync();
    syncCallback?.();
  };
  for (const { btn, preset } of outfitButtons) {
    btn.onclick = () => applyOutfitMode(preset.id);
  }

  const applyStanceMode = (nextStance) => {
    if (!applyingCoachPreset) {
      activeCoachPresetId = null;
      activeMandatoryTurnId = null;
      midRunSwitchTurns = 0;
      activeFrontFootPivot = 0;
      if (doc.body?.dataset) {
        doc.body.dataset.pocketMidRunSwitchTurns = '0';
        doc.body.dataset.pocketFrontFootPivot = '0';
      }
    }
    stanceMode = nextStance === 'goofy' ? 'goofy' : 'regular';
    if (doc.body?.dataset) doc.body.dataset.pocketStance = stanceMode;
    const stanceSelect = doc.getElementById('stance');
    if (stanceSelect && stanceSelect.value !== stanceMode) {
      stanceSelect.value = stanceMode;
      fireChange(stanceSelect);
    }
    sync();
    syncCallback?.();
  };
  stanceToggle.onclick = () => applyStanceMode(stanceMode === 'goofy' ? 'regular' : 'goofy');

  advBtn.onclick = () => {
    applyAdvancedState(!advancedOpen);
    syncCallback?.();
  };

  for (const id of [
    'pocket-mix',
    'pocket-movement',
    'pocket-lock',
    'corridor-width',
    'edge',
    'amount',
    'board-bend',
    'board-twist',
    'speed',
    'elevation',
    'azimuth',
    'stance',
  ]) {
    const el = doc.getElementById(id);
    if (id === 'board-bend') {
      const onBendInput = () => {
        if (!writingFlexInputs) bendCustom = true;
        sync();
      };
      el?.addEventListener?.('input', onBendInput);
      el?.addEventListener?.('change', onBendInput);
    } else {
      el?.addEventListener?.('input', sync);
      el?.addEventListener?.('change', sync);
    }
  }
  doc.getElementById('play')?.addEventListener?.('click', sync);

  const applyCoachPreset = (presetId) => {
    const preset = findCoachPresetById(presetId);
    if (!preset) return;
    const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
    if (curId && curId !== 'pocket-knife') {
      selectLessonCallback?.('pocket-knife');
    }
    applyingCoachPreset = true;
    try {
      activeCoachPresetId = preset.id;
      activeMandatoryTurnId = null;
      midRunSwitchTurns = 0;
      activeFrontFootPivot = 0;
      if (doc.body?.dataset) {
        doc.body.dataset.pocketMidRunSwitchTurns = '0';
        doc.body.dataset.pocketFrontFootPivot = '0';
      }
      maneuverDrawer.hidden = true;
      movesToggleBtn.setAttribute('aria-expanded', 'false');
      inclinationSlider.value = String(preset.inclinationPct);
      frontBindingSlider.value = String(preset.frontDeg);
      rearBindingSlider.value = String(preset.rearDeg);
      const bindMeta = BINDING_STANCE_PRESETS.find((b) => b.id === preset.bindingPreset);
      if (preset.bindingPreset === 'duck') {
        stanceCustom = false;
      } else if (bindMeta) {
        stanceCustom = true;
        stanceSlider.value = String(bindMeta.widthCm);
      }
      applyRiderProfile('bindings');
      applyCarve(preset.carvePct, preset.movement, preset.edgeDeg);
      applyWidth(preset.widthM);
      applyWeight(preset.weightMode, preset.weightAmount);
      if (preset.overlays) setOverlays(preset.overlays);
      const targetView = viewButtons.find((v) => v.vp.view === preset.view)?.btn;
      if (targetView) targetView.onclick?.();
    } finally {
      applyingCoachPreset = false;
    }
    sync();
    syncCallback?.();
  };
  for (const { btn, preset } of coachPresetButtons) {
    btn.onclick = () => applyCoachPreset(preset.id);
  }

  const applyMandatoryTurn = (turnId) => {
    const match = findMandatoryTurnById(turnId);
    if (!match) return;
    const { level, turn } = match;
    const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
    if (curId && curId !== 'pocket-knife') {
      selectLessonCallback?.('pocket-knife');
    }
    applyingCoachPreset = true;
    try {
      activeMandatoryTurnId = turn.id;
      activeCoachPresetId = null;
      midRunSwitchTurns = turn.midRunSwitchTurns > 0 ? preferredSwitchCount : 0;
      activeFrontFootPivot = Number.isFinite(turn.frontFootPivot) ? turn.frontFootPivot : 0;
      if (doc.body?.dataset) {
        doc.body.dataset.pocketMidRunSwitchTurns = String(midRunSwitchTurns);
        doc.body.dataset.pocketFrontFootPivot = String(activeFrontFootPivot);
      }
      if (activeLevelId !== level.id) {
        renderMandatoryLevel(level.id);
      }
      stanceCustom = false;
      frontBindingSlider.value = '15';
      rearBindingSlider.value = '-15';
      inclinationSlider.value = String(turn.inclinationPct);
      applyRiderProfile('bindings');
      applyCarve(turn.carvePct, turn.movement, turn.edgeDeg);
      applyWidth(turn.widthM);
      applyWeight(turn.weightMode, turn.weightAmount);
      applyStanceMode(turn.stance === 'goofy' ? 'goofy' : 'regular');
    } finally {
      applyingCoachPreset = false;
    }
    sync();
    syncCallback?.();
  };
  mandatoryTurnClickHandler = applyMandatoryTurn;

  const applySwitchTurnCount = (rawCount) => {
    const count = POCKET_SWITCH_TURN_COUNTS.includes(Number(rawCount))
      ? Number(rawCount)
      : DEFAULT_SWITCH_TURN_COUNT;
    preferredSwitchCount = count;
    if (midRunSwitchTurns > 0) {
      midRunSwitchTurns = count;
      if (doc.body?.dataset) {
        doc.body.dataset.pocketMidRunSwitchTurns = String(midRunSwitchTurns);
      }
    }
    sync();
    syncCallback?.();
  };
  switchCountClickHandler = applySwitchTurnCount;

  const QUICK_VIEW_CYCLE_ORDER = Object.freeze([
    'angle',
    'tail-low',
    'slope-side',
    'frontside',
    'backside',
    'back-angle',
    'overhead',
  ]);
  const toggleCameraQuick = () => {
    const { activeViewKey } = getQuickPillState();
    const idx = QUICK_VIEW_CYCLE_ORDER.indexOf(activeViewKey);
    const nextView =
      QUICK_VIEW_CYCLE_ORDER[(idx >= 0 ? idx + 1 : 1) % QUICK_VIEW_CYCLE_ORDER.length];
    const targetBtn = viewButtons.find((v) => v.vp.view === nextView)?.btn;
    if (targetBtn) targetBtn.onclick?.();
  };

  const cycleSpeed = () => {
    const cur = Number(
      doc.getElementById('speed')?.value ?? speedSlider.value ?? POCKET_DEFAULT_SPEED,
    );
    const next = nextPocketSpeed(cur, POCKET_SPEED_STOPS);
    applySpeed(next);
  };

  const getQuickPillState = () => {
    const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
    const isSandbox = curId === 'pocket-knife' || curId === '';
    const mandatoryMeta = activeMandatoryTurnId
      ? findMandatoryTurnById(activeMandatoryTurnId)
      : null;
    const presetMeta = activeCoachPresetId ? findCoachPresetById(activeCoachPresetId) : null;
    const moveMeta = !isSandbox ? findCoachMoveMeta(curId) : null;
    const modeLabel = !isSandbox
      ? moveMeta?.move?.title || doc.getElementById('title')?.textContent?.split(' · ')[0] || 'Move'
      : mandatoryMeta?.turn?.shortLabel || presetMeta?.shortLabel || 'Basic';
    const camViewDs = doc.body?.dataset?.pocketCameraView;
    const isTail = camViewDs === 'tail-low';
    const isSlopeSide = camViewDs === 'slope-side';
    const curEl = Number(doc.getElementById('elevation')?.value ?? 25);
    const curAz = Number(doc.getElementById('azimuth')?.value ?? -55);
    const activeViewKey = isTail
      ? 'tail-low'
      : isSlopeSide
        ? 'slope-side'
        : curEl >= 75
          ? 'overhead'
          : curEl <= 18 && Math.abs(curAz) <= 45
            ? 'frontside'
            : curEl <= 18 && Math.abs(Math.abs(curAz) - 180) <= 45
              ? 'backside'
              : curAz <= -90 || curAz >= 90
                ? 'back-angle'
                : 'angle';
    const activeViewLabel =
      viewPresets.find((vp) => vp.view === activeViewKey)?.label || 'Front 45°';
    const rawSpd = Number(
      doc.getElementById('speed')?.value ?? speedSlider.value ?? POCKET_DEFAULT_SPEED,
    );
    const playOrig = doc.getElementById('play');
    const isPlaying = playOrig
      ? playOrig.getAttribute('aria-pressed') !== 'false' &&
        playOrig.textContent !== 'Play' &&
        rawSpd > 0
      : rawSpd > 0;
    return {
      modeLabel,
      isTailLow: isTail,
      isSlopeSide,
      activeViewKey,
      viewLabel: activeViewLabel,
      speedLabel: formatSpeedBadge(rawSpd > 0 ? rawSpd : POCKET_DEFAULT_SPEED),
      isPlaying,
      isSandbox,
    };
  };

  const getHudState = () => {
    const curId = doc.getElementById('scene')?.dataset?.lesson || 'pocket-knife';
    const isSandbox = curId === 'pocket-knife' || curId === '';
    const mandatoryMeta = activeMandatoryTurnId
      ? findMandatoryTurnById(activeMandatoryTurnId)
      : null;
    const presetMeta = activeCoachPresetId ? findCoachPresetById(activeCoachPresetId) : null;
    const moveMeta = !isSandbox ? findCoachMoveMeta(curId) : null;
    let levelBadge = 'Custom';
    // Pocket Knife labels stanceMode ('regular'/'goofy') as Regular/Switch to match #pk-stance-toggle
    let turnLabel = stanceMode === 'goofy' ? 'Switch' : 'Regular';
    if (!isSandbox) {
      levelBadge = moveMeta?.move?.tag || 'Move';
      turnLabel =
        moveMeta?.move?.title || doc.getElementById('title')?.textContent?.split(' · ')[0] || curId;
    } else if (mandatoryMeta) {
      levelBadge = mandatoryMeta.level.label;
      turnLabel =
        midRunSwitchTurns > 0
          ? `${mandatoryMeta.turn.label} · ${midRunSwitchTurns}+${midRunSwitchTurns}`
          : mandatoryMeta.turn.label;
    } else if (presetMeta) {
      levelBadge = presetMeta.tag;
      turnLabel = presetMeta.label;
    }
    const carvePct = clamp(
      Math.round(parseFinite(doc.getElementById('pocket-mix')?.value ?? carveSlider.value, 0)),
      0,
      100,
    );
    const widthM = clamp(
      parseFinite(doc.getElementById('corridor-width')?.value ?? widthSlider.value, 3.5),
      2,
      18,
    );
    const inclinationPct = clamp(
      Math.round(parseFinite(inclinationSlider.value, 50) / 5) * 5,
      0,
      100,
    );
    const styleWord = carvePct <= 5 ? 'Sliding' : carvePct >= 95 ? 'Carved' : 'Blend';
    return {
      levelBadge,
      turnLabel,
      sizeText: `${widthM.toFixed(1)} m`,
      styleText: `${styleWord} · ${carvePct}%`,
      angText: formatInclinationBadge(inclinationPct).replace(/^Ang · Incl · /, 'Blend · '),
      jointsOn: doc.getElementById('joints')?.checked !== false,
      isSandbox,
    };
  };

  const controller = {
    root,
    sync,
    unlockAndFullScale,
    setAdvancedOpen: applyAdvancedState,
    isAdvancedOpen: () => advancedOpen,
    applyCoachPreset,
    applyMandatoryTurn,
    setOverlays,
    getOverlays: () => ({ ...overlayState }),
    resetBasicTurns,
    toggleCameraQuick,
    cycleSpeed,
    getQuickPillState,
    getHudState,
    setOnSync(fn) {
      syncCallback = fn;
    },
    setOnSelectLesson(fn) {
      selectLessonCallback = fn;
    },
  };
  root._pkController = controller;
  if (doc.getElementById('body-open')) syncBodyOpenFromCurrent();
  sync();
  return controller;
}

export function mountStudentFeedbackLayout(
  doc,
  { lessons = [], onSelectLesson, onRestoreMemorized, onToggleKsm, onToggleLayout } = {},
) {
  const stage = doc.querySelector?.('.stage');
  const headingTools = doc.querySelector?.('.heading-tools');
  const footer = doc.getElementById?.('animation-footer');
  if (!stage || !headingTools || !footer) {
    return {
      sync() {},
      isStudentLayout: () => false,
      isKsmAutoTune: () => false,
      setKsmAutoTune() {},
      getRecordedState: () => null,
    };
  }
  const href = doc.defaultView?.location?.href || globalThis.location?.href || 'http://127.0.0.1/';
  let initialUrl;
  try {
    initialUrl = new URL(href, 'http://127.0.0.1/');
  } catch {
    initialUrl = new URL('http://127.0.0.1/');
  }
  const isPocketAppUrl =
    initialUrl.searchParams.get('app') === 'pocket' ||
    Boolean(
      doc.defaultView?.__FORCE_POCKET_APP__ ||
      globalThis.window?.__FORCE_POCKET_APP__ ||
      doc.documentElement?.classList?.contains?.('pocket-app'),
    );
  const isInitialPocketLesson =
    isPocketAppUrl ||
    initialUrl.searchParams.get('lesson') === 'pocket-knife' ||
    initialUrl.searchParams.get('tool') === 'pocket-knife';
  let active =
    initialUrl.searchParams.get('layout') === 'student' ||
    initialUrl.searchParams.get('student') === '1' ||
    initialUrl.searchParams.get('feedback') === '1';
  let ksmExplicitOff =
    initialUrl.searchParams.get('ksm') === '0' || initialUrl.searchParams.get('ksm') === 'false';
  let ksmActive =
    initialUrl.searchParams.get('ksm') === '1' ||
    initialUrl.searchParams.get('ksm') === 'true' ||
    initialUrl.searchParams.get('autotune') === '1' ||
    ((isPocketAppUrl || isInitialPocketLesson) && !ksmExplicitOff);

  const recordedMap = new Map();
  if (typeof fetch === 'function') {
    let statesUrl = './feedbackStates.json';
    try {
      statesUrl = new URL('./feedbackStates.json', import.meta.url).href;
    } catch {}
    fetch(statesUrl)
      .then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.records)) {
          for (const rec of data.records) {
            if (rec && rec.id) recordedMap.set(rec.id, rec);
          }
          if (active) onRestoreMemorized?.();
        }
      })
      .catch(() => {});
  }

  const cardLessons = Array.isArray(lessons)
    ? lessons.filter((item) => item && !item.isPocketKnife)
    : [];
  const pocketLesson = Array.isArray(lessons)
    ? lessons.find((item) => item && item.isPocketKnife)
    : null;

  let toggle = doc.getElementById('student-layout-toggle');
  if (!toggle) {
    toggle = doc.createElement('button');
    toggle.id = 'student-layout-toggle';
    toggle.type = 'button';
    toggle.className = 'student-layout-pill';
    toggle.setAttribute('aria-label', 'Toggle customer phone feedback layout');
    headingTools.prepend(toggle);
  }

  let topBar = doc.getElementById('student-top-bar');
  let prevBtn = doc.getElementById('student-prev-card');
  let nextBtn = doc.getElementById('student-next-card');
  let cardSelect = doc.getElementById('student-card-select');
  let ksmBtn = doc.getElementById('ksm-autotune-toggle');

  if (!topBar) {
    topBar = doc.createElement('nav');
    topBar.id = 'student-top-bar';
    topBar.className = 'student-top-bar';
    topBar.setAttribute('aria-label', 'Customer card navigation and KSM Auto-Tune switch');

    prevBtn = doc.createElement('button');
    prevBtn.id = 'student-prev-card';
    prevBtn.type = 'button';
    prevBtn.className = 'student-nav-btn';
    prevBtn.setAttribute('aria-label', 'Previous feedback animation card');
    prevBtn.textContent = '◀';

    cardSelect = doc.createElement('select');
    cardSelect.id = 'student-card-select';
    cardSelect.className = 'student-card-select';
    cardSelect.setAttribute('aria-label', 'Select feedback animation card (1 to 25)');

    if (cardLessons.length > 0) {
      const group25 = doc.createElement('optgroup');
      group25.label = '25 Feedback Animations (Memorized State)';
      cardLessons.forEach((item, idx) => {
        const opt = doc.createElement('option');
        opt.value = item.id;
        opt.textContent = `${String(idx + 1).padStart(2, '0')}/25 · ${item.title}`;
        group25.append(opt);
      });
      cardSelect.append(group25);
    }
    if (pocketLesson) {
      const groupSandbox = doc.createElement('optgroup');
      groupSandbox.label = 'Sandbox Mode (Separate)';
      const opt = doc.createElement('option');
      opt.value = pocketLesson.id;
      opt.textContent = `★ #26 ${pocketLesson.title} (Sandbox)`;
      groupSandbox.append(opt);
      cardSelect.append(groupSandbox);
    }

    nextBtn = doc.createElement('button');
    nextBtn.id = 'student-next-card';
    nextBtn.type = 'button';
    nextBtn.className = 'student-nav-btn';
    nextBtn.setAttribute('aria-label', 'Next feedback animation card');
    nextBtn.textContent = '▶';

    ksmBtn = doc.createElement('button');
    ksmBtn.id = 'ksm-autotune-toggle';
    ksmBtn.type = 'button';
    ksmBtn.className = 'ksm-autotune-pill';
    ksmBtn.setAttribute('aria-label', 'Toggle KSM Auto-Tune biomechanical transfer function');

    topBar.append(prevBtn, cardSelect, nextBtn, ksmBtn);
    const stageHeading = stage.querySelector?.('.stage-heading');
    if (stageHeading && stageHeading.after) {
      stageHeading.after(topBar);
    } else {
      stage.prepend(topBar);
    }
  }

  let dock = doc.getElementById('student-feedback-dock');
  if (!dock) {
    dock = doc.createElement('section');
    dock.id = 'student-feedback-dock';
    dock.className = 'student-feedback-dock';
    dock.setAttribute('aria-label', 'Locked memorized state badge and coaching cue');

    const statusRow = doc.createElement('div');
    statusRow.className = 'student-status-row';

    const stateBadge = doc.createElement('span');
    stateBadge.id = 'student-state-badge';
    stateBadge.className = 'student-state-badge';

    const telemetryBadge = doc.createElement('span');
    telemetryBadge.id = 'student-ksm-telemetry';
    telemetryBadge.className = 'student-ksm-telemetry';

    statusRow.append(stateBadge, telemetryBadge);

    const cueBar = doc.createElement('div');
    cueBar.className = 'student-cue-bar';
    const badge = doc.createElement('span');
    badge.className = 'student-cue-badge';
    badge.textContent = 'CUE';
    const cueText = doc.createElement('p');
    cueText.id = 'student-cue';
    cueText.className = 'student-cue-text';
    cueBar.append(badge, cueText);

    dock.append(statusRow, cueBar);
    footer.before(dock);
  }

  const pk3Dial = mountPocketKsm3Dial(doc, {
    window: doc.defaultView || globalThis.window,
    isKsmAutoTune: () => ksmActive,
    onSelectLesson,
    onToggleKsm(next) {
      ksmActive = Boolean(next);
      ksmExplicitOff = !ksmActive;
      syncUrlParams();
      onToggleKsm?.(ksmActive);
      applyMode();
    },
    onSync() {
      onToggleKsm?.(ksmActive);
    },
  });
  if (pk3Dial.root && !pk3Dial.root.parentNode) {
    const aside = doc.querySelector?.('aside');
    if (isPocketAppUrl && aside) {
      aside.hidden = true;
      aside.append(pk3Dial.root);
    } else {
      pk3Dial.root.hidden = true;
      footer.before(pk3Dial.root);
    }
  }

  let currentLessonId = isInitialPocketLesson ? 'pocket-knife' : cardLessons[0]?.id || '';
  let pocketUnlockedInStudent = false;

  const stepCard = (delta) => {
    if (!cardLessons.length) return;
    const idx = Math.max(
      0,
      cardLessons.findIndex((item) => item.id === currentLessonId),
    );
    const nextIdx = (idx + delta + cardLessons.length) % cardLessons.length;
    const target = cardLessons[nextIdx];
    if (target) {
      currentLessonId = target.id;
      onSelectLesson?.(target.id);
    }
  };

  if (prevBtn) prevBtn.onclick = () => stepCard(-1);
  if (nextBtn) nextBtn.onclick = () => stepCard(1);
  if (cardSelect) {
    cardSelect.onchange = () => {
      if (cardSelect.value) {
        currentLessonId = cardSelect.value;
        onSelectLesson?.(cardSelect.value);
      }
    };
  }

  const syncUrlParams = () => {
    try {
      const url = new URL(doc.defaultView?.location?.href || globalThis.location?.href);
      if (active) url.searchParams.set('layout', 'student');
      else url.searchParams.delete('layout');
      if (ksmActive) url.searchParams.set('ksm', '1');
      else url.searchParams.delete('ksm');
      (doc.defaultView?.history || globalThis.history)?.replaceState?.(null, '', url);
    } catch {}
  };

  const applyMode = (lesson, result) => {
    if (lesson && lesson.id) {
      currentLessonId = lesson.id;
      if (cardSelect && cardSelect.value !== lesson.id) {
        cardSelect.value = lesson.id;
      }
    }
    const isPocketKnife = currentLessonId === 'pocket-knife' || Boolean(lesson?.pocketKnife);
    if (isPocketKnife && !ksmExplicitOff && !ksmActive) {
      ksmActive = true;
    }
    if ((active || isPocketAppUrl) && isPocketKnife && !pocketUnlockedInStudent) {
      pocketUnlockedInStudent = true;
      pk3Dial.unlockAndFullScale();
    } else if (!isPocketKnife) {
      pocketUnlockedInStudent = false;
    }

    doc.documentElement?.classList?.toggle('student-layout', active);
    doc.body?.classList?.toggle('student-layout', active);
    doc.documentElement?.classList?.toggle('ksm-autotune-active', ksmActive);
    doc.body?.classList?.toggle('ksm-autotune-active', ksmActive);
    doc.body?.classList?.toggle('student-pocket-knife', active && isPocketKnife);
    if (doc.body?.dataset) {
      doc.body.dataset.layoutMode = active ? 'student' : 'authoring';
      doc.body.dataset.ksmAutoTune = ksmActive ? 'on' : 'off';
      doc.body.dataset.customerAdjustments =
        active && !isPocketKnife ? 'locked-memorized' : 'authoring';
      doc.body.dataset.pocketKnife = String(isPocketKnife);
    }
    toggle.setAttribute('aria-pressed', String(active));
    toggle.textContent = active
      ? isPocketKnife
        ? '📱 Customer · 3-Dial'
        : '📱 Customer · Locked'
      : '📱 Customer';
    if (topBar) topBar.hidden = !active;
    dock.hidden = !active;

    if (
      pk3Dial.root &&
      !doc.documentElement?.classList?.contains?.('pocket-app') &&
      !isPocketAppUrl
    ) {
      pk3Dial.root.hidden = !(active && isPocketKnife);
    }

    if (ksmBtn) {
      ksmBtn.setAttribute('aria-pressed', String(ksmActive));
      ksmBtn.dataset.ksmState = ksmActive ? 'on' : 'off';
      ksmBtn.textContent = ksmActive ? '⚡ KSM Auto-Tune ON' : '📌 Memorized';
    }

    const stateBadge = doc.getElementById('student-state-badge');
    if (stateBadge) {
      stateBadge.dataset.stateMode = ksmActive ? 'ksm-autotune' : 'memorized';
      stateBadge.textContent = ksmActive ? '⚡ KSM Auto-Tuned' : '📌 Memorized State';
    }
    const telemetryBadge = doc.getElementById('student-ksm-telemetry');
    if (telemetryBadge) {
      const summary = result?.motion?.target?.ksmSummary;
      if (ksmActive) {
        telemetryBadge.textContent = summary
          ? `Fore ${summary.foreAftDeg >= 0 ? '+' : ''}${summary.foreAftDeg}° · Side ${summary.sideDeg}° (≤9.2° Canceled) · |Edge|<8° Smooth · Wiggle Damped`
          : '⚡ KSM Auto-Tune: Fore +6.9° · Side ≤9.2° Canceled · |Edge|<8° Smooth · Wiggle Damped';
      } else {
        const edgeVal = (doc.getElementById('working-edge')?.value || 'heel').toUpperCase();
        const amtVal = Math.round(Number(doc.getElementById('amount')?.value || 100));
        telemetryBadge.textContent = `Memorized Preset (${edgeVal} · ${amtVal}%) · Adjustments Locked`;
      }
    }
    pk3Dial.sync();
  };

  if (ksmBtn) {
    ksmBtn.onclick = () => {
      ksmActive = !ksmActive;
      ksmExplicitOff = !ksmActive;
      syncUrlParams();
      if (!currentLessonId || currentLessonId !== 'pocket-knife') {
        onRestoreMemorized?.();
      }
      onToggleKsm?.(ksmActive);
      applyMode();
    };
  }

  toggle.onclick = () => {
    active = !active;
    syncUrlParams();
    if (active) onRestoreMemorized?.();
    applyMode();
    onToggleLayout?.(active);
  };

  doc.defaultView?.addEventListener?.('pagehide', () => {
    if (doc.body?.dataset) doc.body.dataset.rafActive = 'false';
  });

  applyMode();
  return {
    isStudentLayout: () => active,
    isKsmAutoTune: () => ksmActive,
    setKsmAutoTune(next) {
      ksmActive = Boolean(next);
      ksmExplicitOff = !ksmActive;
      syncUrlParams();
      if (!currentLessonId || currentLessonId !== 'pocket-knife') {
        onRestoreMemorized?.();
      }
      onToggleKsm?.(ksmActive);
      applyMode();
    },
    getRecordedState: (id) => recordedMap.get(id) ?? null,
    sync(lesson, result) {
      applyMode(lesson, result);
      const cueSource = doc.getElementById('cue');
      const cueTarget = doc.getElementById('student-cue');
      if (cueTarget && cueSource) cueTarget.textContent = cueSource.textContent || '';
    },
  };
}
