const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));

const quinticUnit = (x) => {
  const u = clamp(x, 0, 1);
  return u * u * u * (u * (u * 6 - 15) + 10);
};

const smoothMin = (a, b, eps = 0.75) => 0.5 * (a + b - Math.hypot(a - b, eps));

export const CASI_BIOMECHANICS_SPEC = Object.freeze({
  schema: 'TrackkCasiBiomechanicsV1',
  revision: 'V8.7',
  sources: Object.freeze([
    'CASI Reference Guide Ch.4 Skills Concept pp. 43-59',
    'CASI Reference Guide App.3 Physics & Biomechanics pp. 143-150',
    'CASI Reference Guide App.4 Basic Anatomy & Movements pp. 154-158',
    'CASI YouTube Wireframe Ground-Truth Study (L1-L4 5-clip bodywave_v3 + nic-624)',
  ]),
  bootTongueDorsiflexionMaxDeg: 30,
  posteriorPelvicTuckThresholdPyM: -0.105,
  posteriorPelvicTuckMaxDeg: 11.5,
  extremeRetractionPelvicTuckMaxDeg: 23.0,
  maxEuroCarveEdgeDeg: 62,
  maxRadialReachM: 0.726,
  inclinationExcessPastBoardDeg: 0,
  progressiveToeEdgeBonusMaxDeg: 5.0,
});

export function computePocketDynamicEdgeDeg({
  carvePct = 0,
  inclinationPct = 50,
  widthM = 6.5,
  weightMode = 'extension',
  weightAmountPct = 100,
} = {}) {
  const c = clamp(carvePct, 0, 100);
  const incl = clamp(inclinationPct, 0, 100);
  const w = clamp(widthM, 2, 18);
  const amt = clamp(weightAmountPct, 60, 240);
  const baseEdge = 16 + 0.14 * c;
  const carveT = quinticUnit((c - 65) / 35);
  const inclT = quinticUnit((incl - 60) / 40);
  const wideT = quinticUnit((w - 4.5) / 6.5);
  const euroBonus = 30.0 * carveT * inclT * (0.35 + 0.65 * wideT);
  const shortT = quinticUnit((3.6 - w) / 1.6);
  const downT =
    weightMode === 'retraction'
      ? quinticUnit((amt - 120) / 100)
      : weightMode === 'mid-weighting'
        ? 0.75 * quinticUnit((amt - 120) / 100)
        : 0;
  const shortDynBonus = (4.5 + 4.5 * (c / 100)) * shortT * downT;
  return Math.round(
    clamp(baseEdge + euroBonus + shortDynBonus, 14, CASI_BIOMECHANICS_SPEC.maxEuroCarveEdgeDeg),
  );
}

export function computeProgressiveToeEdgeBonusDeg(baseEdgeAmpDeg = 0) {
  const e = clamp(baseEdgeAmpDeg, 0, 45);
  if (e <= 1e-4) return 0;
  const lowFade = clamp(e / 16, 0, 1);
  const progT = clamp((e - 14) / 13, 0, 1);
  const progS = progT * progT * (3 - 2 * progT);
  return lowFade * lowFade * (0.65 + 4.35 * progS);
}

export function computeEffectiveEdgingBlend({ inclinationPercent = 0, slidingAmount = 0 } = {}) {
  const inclRatio = clamp(inclinationPercent / 100, 0, 1);
  const angRatio = 1 - inclRatio;
  const sliding = clamp(slidingAmount, 0, 1);
  const effAng = clamp(angRatio + 0.16 * sliding * 4 * inclRatio * angRatio, 0, 1);
  return {
    inclRatio,
    angRatio,
    effAng,
    effIncl: 1 - effAng,
  };
}

// Pure CASI p.50 Inclination aligns torso & pelvis with board normal (0 deg excess past board).
// Angulation counter-tilts upright using +insideSign on BOTH heelside and toeside.
export function solveCasiEdgingTorsoPelvisAngles({
  boardRollDeg = 0,
  stanceSign = -1,
  heelBlend = 0.5,
  smoothLoad = 0,
  shortAng = 0,
  shortGeom = 0,
  effAng = 1,
  tuckEngage = effAng,
  posiP = 0,
  balancedSpineFoldDeg = 0,
  crossoverSpineFoldDeg = 0,
  posteriorPelvicTuckRawDeg = 0,
  trunkSideBendExtraDeg = 0,
  flatCenterHingeDeg = 0,
} = {}) {
  const insideRoll = -boardRollDeg;
  const absRoll = Math.abs(boardRollDeg);
  const insideSign = Math.tanh(insideRoll / 3.5);
  const duckHinge = clamp(1 - 1.6 * posiP, 0, 1);
  const trunkAngToeDeg = smoothMin(
    absRoll * (0.45 - 0.05 * duckHinge),
    3.5 -
      0.5 * duckHinge +
      (0.24 - 0.05 * duckHinge) * absRoll +
      (2.5 - 0.7 * duckHinge) * shortAng,
    0.75,
  );
  const medLong = 1 - 0.91 * shortGeom;
  const pelvMedLong = 1 - shortGeom;
  const trunkAngHeelDeg = smoothMin(
    absRoll * (0.65 + 0.22 * duckHinge * medLong) - 0.4 * duckHinge * shortGeom,
    5.0 +
      3.0 * duckHinge * medLong +
      (0.31 + 0.22 * duckHinge * medLong) * absRoll +
      (1.0 - 1.1 * duckHinge) * shortGeom,
    0.95,
  );
  const pelvHeelRefDeg = smoothMin(
    absRoll * (0.65 + 0.22 * duckHinge * pelvMedLong) - 0.3 * duckHinge * shortGeom,
    5.0 +
      3.0 * duckHinge * pelvMedLong +
      (0.31 + 0.22 * duckHinge * pelvMedLong) * absRoll +
      0.7 * shortGeom,
    0.95,
  );
  const pelvAngToeDeg = trunkAngToeDeg * 0.65 * (1 - 0.65 * posiP);
  const pelvAngHeelDeg =
    pelvHeelRefDeg * (0.48 + 0.08 * duckHinge * pelvMedLong) * (1 - 0.65 * posiP);

  // Taper posterior pelvic tuck slightly at loaded heelside apex so pelvZ keeps hip abduction
  // <= 25 deg while lumbar fold stays <= 16 deg and trunkZ remains strictly upright (+insideSign).
  const activePelvicTuckDeg = posteriorPelvicTuckRawDeg * (1 - 0.08 * heelBlend * smoothLoad);
  // Flat-base forward centering hinge vanishes cleanly (C2 quintic) by |roll| = 6 deg so it never adds reverse-lean at >= 8 deg.
  const flatT = clamp(absRoll / 6.0, 0, 1);
  const flatOnlyWeight = 1 - flatT * flatT * flatT * (flatT * (flatT * 6 - 15) + 10);
  const flatHingeTerm = -stanceSign * flatCenterHingeDeg * flatOnlyWeight;
  const trunkZ_Ang =
    insideSign * (trunkAngToeDeg * (1 - heelBlend) + trunkAngHeelDeg * heelBlend) * smoothLoad +
    flatHingeTerm -
    stanceSign * balancedSpineFoldDeg;
  const pelvZEdgingDeg =
    (insideSign * (pelvAngToeDeg * (1 - heelBlend) + pelvAngHeelDeg * heelBlend) * smoothLoad +
      0.55 * flatHingeTerm) *
      effAng || 0;
  const pelvSagittalTuckDeg = stanceSign * activePelvicTuckDeg * tuckEngage || 0;

  const trunkZDeg =
    trunkZ_Ang * effAng - stanceSign * crossoverSpineFoldDeg + trunkSideBendExtraDeg;
  const pelvZDeg = pelvZEdgingDeg + pelvSagittalTuckDeg;

  return {
    trunkZDeg: trunkZDeg || 0,
    pelvZDeg: pelvZDeg || 0,
    pelvZEdgingDeg,
    pelvSagittalTuckDeg,
  };
}

export function solvePocketCasiTurnBiomechanics({
  phase,
  cycles,
  midRunSwitchTurns = 0,
  travelSign = 1,
  stanceSign,
  boardRollDeg,
  refAmpDeg,
  corridorM,
  halfWidthM = 0.1235,
  edgeChange = 'extension',
  effAng,
  effIncl,
  amplitude = 1,
  riderHeightCm = 178,
  stanceDeltaCm = 0,
  loadScale = 1,
  boardLengthCm = 155,
  cyclicForeAftDeg = 6.8,
  foreAftNeutralDeg = 6.8,
  goldenKneeWeight = 0.5,
  posi = null,
}) {
  const toeSign = stanceSign;
  const insideRoll = -boardRollDeg;
  const absRoll = Math.abs(boardRollDeg);
  const insideSign = Math.tanh(insideRoll / 3.5);

  const heelBlend = 0.5 * (1 + Math.tanh((-toeSign * insideRoll) / 3.2));

  const absLoad = clamp(absRoll / Math.max(8, refAmpDeg), 0, 1);
  const smoothLoad = absLoad * absLoad * (3 - 2 * absLoad);

  const posiP = posi?.posiFactor ?? 0;
  const duckOnly = clamp(1 - 1.6 * posiP, 0, 1);
  const coneEnvelope = clamp(1 - 1.35 * posiP, 0, 1);

  const shortness = clamp((6.0 - corridorM) / 3.5, 0, 1);
  const shortAng = shortness * effAng * coneEnvelope;
  const dynShort = Math.pow(shortness, 1.3) * effAng * coneEnvelope;
  const ampGain = clamp(amplitude, 0.6, 2.4);
  const retractionDrive = clamp(0.85 + 0.28 * (Math.min(ampGain, 2.0) - 1), 0.75, 1.22);
  const midWeightDrive = clamp(1 + 0.25 * (ampGain - 1.25), 0.84, 1.24);
  const upWeightDrive = clamp(1 + 0.3 * (ampGain - 1.0), 0.82, 1.36);

  // Law 1: CASI Clock-Face Phase & Resultant GRF Asymmetry (CASI pp. 53, 56, 146-148, 175).
  // Above fall line gravity accelerates the rider; below fall line gravity adds to centripetal load.
  const activeCycles = midRunSwitchTurns > 0 ? midRunSwitchTurns : Math.max(1, cycles);
  const spinHalf = midRunSwitchTurns > 0 ? Math.min(0.035, 0.14 / (2 * activeCycles)) : 0;
  const uSpin =
    midRunSwitchTurns > 0
      ? clamp((phase - (0.5 - spinHalf)) / Math.max(1e-6, 2 * spinHalf), 0, 1)
      : 0;
  const spinGate = midRunSwitchTurns > 0 ? 1 - Math.pow(Math.sin(Math.PI * uSpin), 2) : 1;

  const twoTheta = 4 * Math.PI * activeCycles * phase;
  const turnSin2 = 0.5 * (1 - Math.cos(twoTheta)) * spinGate;
  const lateClockT = 0.5 * (1 - Math.sin(twoTheta));
  const earlyClockT = 1 - lateClockT;
  const completionPulse = turnSin2 * turnSin2 * lateClockT * lateClockT;
  const initiationOpen = turnSin2 * turnSin2 * earlyClockT * earlyClockT;
  const reboundRetractWave = turnSin2 * Math.pow(lateClockT, 3);

  const isMid = edgeChange === 'mid-weighting';
  const isDown = edgeChange === 'retraction';
  const isCompactTrans = isMid || isDown;

  const highDownDrive = isDown ? quinticUnit((ampGain - 1.62) / 0.58) : 0;
  const euroEnv = quinticUnit((refAmpDeg - 41) / 17) * quinticUnit((effIncl - 0.55) / 0.45);
  const euroDownCross = isDown
    ? euroEnv * quinticUnit((ampGain - 1.15) / 0.45) * (1 + 0.18 * highDownDrive)
    : 0;
  const shortDownPunch = isDown ? highDownDrive * shortness * duckOnly : 0;

  // Law 2: CASI Unweighting & Pressure Modalities (CASI pp. 51-54, 148, 187).
  const weightLoad = isDown
    ? 1 - (1 - smoothLoad) * (1 - smoothLoad)
    : isMid
      ? 0.65 * smoothLoad + 0.35 * (1 - (1 - smoothLoad) * (1 - smoothLoad))
      : smoothLoad;

  const pxTrans =
    toeSign *
    (isDown
      ? (-0.055 +
          0.019 * duckOnly +
          (0.035 + 0.014 * duckOnly) * effIncl -
          (0.024 - 0.002 * duckOnly) * dynShort) *
        (1 - 0.55 * posiP)
      : isMid
        ? (-0.022 +
            0.026 * duckOnly +
            (0.02 + 0.014 * duckOnly) * effIncl -
            (0.018 - 0.002 * duckOnly) * dynShort) *
          (1 - 0.65 * posiP)
        : (0.022 + 0.028 * duckOnly + 0.006 * duckOnly * effIncl) * (1 - 0.5 * posiP));

  const pyTrans = isDown
    ? (-0.088 * retractionDrive +
        0.032 * effIncl -
        0.048 * shortAng -
        0.032 * dynShort * retractionDrive -
        0.056 * shortDownPunch -
        (0.145 + 0.022 * highDownDrive) * euroDownCross) *
        (1 - 0.88 * posiP) +
      0.006 * posiP
    : isMid
      ? (-0.046 * midWeightDrive +
          0.024 * effIncl -
          (0.036 + 0.018 * heelBlend) * shortAng -
          0.038 * dynShort * midWeightDrive) *
          (1 - 0.85 * posiP) +
        0.006 * posiP
      : (0.041 * upWeightDrive + 0.005 * effIncl + 0.012 * shortAng) * (1 - 0.75 * posiP);

  // Law 3: CASI Edging Decomposition, Inclination plus Angulation (CASI pp. 49-50, 148).
  const pxInclToe =
    (0.034 + 0.024 * duckOnly) * (1 - 0.85 * posiP) + 0.0005 * absRoll * (1 - 0.6 * posiP);
  const pxInclHeel = 0.018 - 0.011 * duckOnly + (0.0009 - 0.0003 * duckOnly) * absRoll;
  const pxInclApex = insideSign * (pxInclToe * (1 - heelBlend) + pxInclHeel * heelBlend);
  const pyInclApex =
    (isDown
      ? 0.026 * (1 - heelBlend) + 0.024 * heelBlend
      : isMid
        ? 0.027 * (1 - heelBlend) + 0.025 * heelBlend
        : 0.03 * (1 - heelBlend) + 0.028 * heelBlend) *
    (1 - 0.85 * posiP);

  const pyShortArcDrop =
    (isMid
      ? (-0.014 + 0.004 * duckOnly) * (1 - heelBlend) - 0.018 * heelBlend
      : isDown
        ? (-0.024 + 0.008 * duckOnly) * (1 - heelBlend) - 0.034 * heelBlend
        : (-0.046 + 0.022 * duckOnly) * (1 - heelBlend) - 0.086 * heelBlend) * shortAng;
  const shortHeelwardConeX =
    -toeSign *
    ((0.032 - 0.022 * duckOnly) * (1 - heelBlend) + (0.042 - 0.022 * duckOnly) * heelBlend) *
    shortAng;

  const pxAngToe = (0.01 + 0.034 * duckOnly) * (1 - 0.8 * posiP) + 0.0004 * absRoll * duckOnly;
  const pxAngHeel =
    (0.038 - 0.022 * duckOnly) * (1 - 0.4 * posiP) + (0.001 - 0.0004 * duckOnly) * absRoll;
  const pxAngApex =
    insideSign * (pxAngToe * (1 - heelBlend) + pxAngHeel * heelBlend) + shortHeelwardConeX;

  const pyToeAng = -0.034 + 0.035 * duckOnly;
  const pyAngApex =
    (isDown
      ? ((-0.037 + 0.031 * duckOnly) * (1 - heelBlend) - 0.046 * heelBlend) * (1 - 0.85 * posiP)
      : isMid
        ? ((-0.034 + 0.027 * duckOnly) * (1 - heelBlend) - 0.046 * heelBlend) * (1 - 0.85 * posiP)
        : (pyToeAng * (1 - heelBlend) - 0.054 * heelBlend) * (1 - 0.85 * posiP)) + pyShortArcDrop;

  const alpineT = clamp((posiP - 0.72) / 0.28, 0, 1);
  const alpineS = alpineT * alpineT * (3 - 2 * alpineT);
  // Law 4: CASI App. 4 Coupled Squat, Wall-Sit vs Sprinter & Posterior Pelvic Tilt (pp. 154-158).
  const toeBlendArch = 4 * effIncl * effAng * (1 - heelBlend) * (1 - alpineS);
  const pxApex =
    pxAngApex * effAng +
    pxInclApex * effIncl -
    insideSign * (0.032 - 0.018 * duckOnly) * toeBlendArch;
  const pyApex = pyAngApex * effAng + pyInclApex * effIncl;

  const heightRatio = riderHeightCm / 178;
  const lateralHeightScale = clamp(Math.pow(178 / riderHeightCm, 0.3), 0.88, 1.12);
  const pxBase =
    pxTrans * (1 - 0.45 * posiP) + (pxApex - pxTrans * (1 - 0.45 * posiP)) * weightLoad;
  // Steep Alpine stances (+45..+54 deg with +6 deg rear lift) need heelward pelvis clearance
  // so the forward-angled rear boot stays cleanly under Monty's 30 deg ankle ceiling at athletic knee bend.
  const posiHeelwardClearance =
    -toeSign *
    (0.018 * posiP * posiP * (1 - heelBlend) +
      0.044 * alpineS * (1 - 0.68 * heelBlend * smoothLoad));
  let px = clamp(
    pxTrans * (1 - 0.45 * posiP) +
      (pxBase - pxTrans * (1 - 0.45 * posiP)) * lateralHeightScale +
      (posi?.pelvisLateralShiftBoardX ?? 0) +
      posiHeelwardClearance,
    -0.25,
    0.25,
  );

  const resultantVerticalWave =
    (dynShort > 1e-4
      ? isCompactTrans
        ? dynShort *
          (0.028 * initiationOpen -
            (0.026 + 0.036 * heelBlend) *
              (isDown ? retractionDrive : midWeightDrive * 1.15) *
              reboundRetractWave)
        : dynShort *
          (0.026 * (0.35 + 0.65 * heelBlend) * initiationOpen -
            (0.014 + 0.058 * heelBlend) * completionPulse)
      : 0) -
    0.015 * shortDownPunch * reboundRetractWave;

  const surfRhythmY =
    (goldenKneeWeight - weightLoad) *
    (isCompactTrans ? 0.012 : -0.015) *
    effAng *
    4 *
    weightLoad *
    (1 - weightLoad);

  const pyStatureShift = (heightRatio - 1) * 0.032;
  const pyStanceShift = -stanceDeltaCm * 0.001;
  const pyMassCompression = (loadScale - 1) * -0.016 * weightLoad * effAng;

  const rawPy =
    pyTrans +
    (pyApex - pyTrans) * weightLoad +
    surfRhythmY +
    resultantVerticalWave +
    pyStatureShift +
    pyStanceShift +
    pyMassCompression +
    (posi?.pelvisHeightDeltaY ?? 0) * (1 - 0.55 * effIncl * weightLoad) -
    0.012 * posiP * (0.45 + 0.55 * effIncl);
  // Steep Alpine bindings (+45..+54 deg with +6 deg rear lift) have a narrow vertical band
  // where both knees stay athletic (>= 38 deg) and rear ankle stays under 30 deg dorsiflexion.
  const alpinePyTarget =
    0.02 + 0.002 * effIncl + 0.002 * (1 - smoothLoad) * (isCompactTrans ? -1 : 1);
  const minPyFloor = -0.24 - 0.025 * Math.max(highDownDrive, euroDownCross);
  let py = clamp(
    rawPy * (1 - alpineS) + alpinePyTarget * alpineS,
    minPyFloor,
    posiP > 0.05 ? 0.072 : 0.12,
  );

  px = clamp(
    px -
      toeSign *
        dynShort *
        heelBlend *
        (isCompactTrans ? 0.038 * reboundRetractWave : 0.042 * completionPulse),
    -0.25,
    0.25,
  );

  const pedalWave = (Math.sin(twoTheta) * turnSin2) / 0.649519052838329;
  const retractDepthFade = 0.5 * (1 + Math.tanh((py + 0.0685) / 0.018));
  const alpinePedalFade = Math.pow(clamp(1 - 1.15 * posiP, 0, 1), 1.5) * (1 - alpineS);
  const heelPedalTaper = 1 - 0.44 * heelBlend;
  const pedalModeGain = (isCompactTrans ? 1.1 : 0.78) * heelPedalTaper;
  const phiRawDeg =
    travelSign *
    pedalWave *
    (4.08 + 2.58 * shortness) *
    (0.35 + 0.65 * effAng) *
    pedalModeGain *
    retractDepthFade *
    alpinePedalFade *
    clamp(amplitude, 0, 1.25);
  const phiMaxDeg = 5.55;
  const pelvisCoronalDeg = phiMaxDeg * Math.tanh(phiRawDeg / phiMaxDeg);
  const casiForeAftPedalM =
    0.013 *
    travelSign *
    pedalWave *
    (0.35 + 0.65 * effAng) *
    (0.45 + 0.55 * shortness) *
    pedalModeGain *
    retractDepthFade *
    alpinePedalFade;

  // Smooth C-infinity toeside boot-tongue relief proportional to pedalWave^2 (zero derivative corners at apex or transition).
  const pedalSq = pedalWave * pedalWave;
  px = clamp(
    px -
      toeSign *
        (1 - heelBlend) *
        0.02 *
        pedalSq *
        (0.35 + 0.65 * effAng) *
        (isDown ? 1.22 : isMid ? 1.05 : 0.8) *
        retractDepthFade *
        alpinePedalFade,
    -0.25,
    0.25,
  );

  if (isCompactTrans) {
    const rollRad = (clamp(boardRollDeg, -65, 65) * Math.PI) / 180;
    const absSinRoll = Math.abs(Math.sin(rollRad));
    const cuspEps = 0.16;
    const transFade = (1 - smoothLoad) * (1 - smoothLoad) * (1 - smoothLoad);
    const deltaLiftY =
      1.05 *
      halfWidthM *
      (absSinRoll - (Math.hypot(absSinRoll, cuspEps) - cuspEps)) *
      transFade *
      (1 - posiP);
    px = clamp(px - Math.sin(rollRad) * deltaLiftY, -0.25, 0.25);
    py = clamp(py - Math.cos(rollRad) * deltaLiftY, minPyFloor, posiP > 0.05 ? 0.072 : 0.12);
  }

  const compactConeFade = clamp((0.5 - posiP) / 0.12, 0, 1);
  const coneActive = isCompactTrans ? compactConeFade : clamp(shortAng / 0.18, 0, 1);
  if (coneActive > 1e-4) {
    const coneZeroPy = -0.042 + 0.004 * duckOnly + 0.008 * shortDownPunch + 0.135 * posiP;
    const minHeelwardM = (coneZeroPy - py) * 1.15;
    const curHeelwardM = -toeSign * px;
    const smoothMargin = 0.022;
    const diffCone = curHeelwardM - minHeelwardM;
    const liftedHeelwardM =
      curHeelwardM +
      coneActive * (0.5 * (minHeelwardM - curHeelwardM + Math.hypot(diffCone, smoothMargin)));
    px = clamp(-toeSign * liftedHeelwardM, -0.25, 0.25);
  }

  const legL0 = 0.682;
  const maxRadialReach = CASI_BIOMECHANICS_SPEC.maxRadialReachM;
  const curRadial = Math.hypot(px, legL0 + py);
  if (curRadial > maxRadialReach) {
    const k = maxRadialReach / curRadial;
    px *= k;
    py = (legL0 + py) * k - legL0;
  }

  if (!isCompactTrans) {
    const absSinRoll = Math.sin((Math.min(65, absRoll) * Math.PI) / 180);
    const cuspEps = 0.16;
    const transFade = (1 - smoothLoad) * (1 - smoothLoad) * (1 - smoothLoad);
    py -=
      1.25 *
      halfWidthM *
      (absSinRoll - (Math.hypot(absSinRoll, cuspEps) - cuspEps)) *
      transFade *
      (1 - posiP);
  }

  // Neutral pelvis above threshold; engage smooth posterior pelvic tuck in deep retraction
  // so sideways-mounted hip abduction stays well inside Monty's 55 deg socket limit.
  const tuckStartY = CASI_BIOMECHANICS_SPEC.posteriorPelvicTuckThresholdPyM;
  const deepRetractDepth = 0.5 * (tuckStartY - py + Math.hypot(tuckStartY - py, 0.02));
  const euroTuckTerm = 1.18 * euroDownCross * (1 - smoothLoad);
  const dynamicTuckBoost =
    0.5 * (shortDownPunch + euroTuckTerm + Math.hypot(shortDownPunch - euroTuckTerm, 0.08)) - 0.04;
  const rawTuckCeiling = CASI_BIOMECHANICS_SPEC.posteriorPelvicTuckMaxDeg + 11.5 * dynamicTuckBoost;
  const maxTuckCap = CASI_BIOMECHANICS_SPEC.extremeRetractionPelvicTuckMaxDeg;
  const tuckCeilingDeg =
    0.5 * (rawTuckCeiling + maxTuckCap - Math.hypot(rawTuckCeiling - maxTuckCap, 0.6));
  const rawPelvicTuck = Math.max(0, deepRetractDepth * (122 + 62 * dynamicTuckBoost) * (1 - posiP));
  const tuckKnee = tuckCeilingDeg * 0.72;
  const tuckHead = Math.max(1e-4, tuckCeilingDeg - tuckKnee);
  const posteriorPelvicTuckRawDeg =
    rawPelvicTuck <= tuckKnee
      ? rawPelvicTuck
      : tuckKnee + tuckHead * Math.tanh((rawPelvicTuck - tuckKnee) / tuckHead);

  const balancedSpineFoldDeg =
    dynShort *
    heelBlend *
    (isCompactTrans
      ? (1.5 - 0.3 * duckOnly) * reboundRetractWave
      : (1.0 - 0.2 * duckOnly) * completionPulse);
  const flatCenterHingeDeg = 6.2 * duckOnly;
  const tuckEngage = clamp(
    effAng + (1 - effAng) * euroDownCross * Math.pow(1 - smoothLoad, 2),
    0,
    1,
  );
  const crossoverSpineFoldDeg = 7.5 * euroDownCross * Math.pow(1 - smoothLoad, 2) * duckOnly;

  const { trunkZDeg, pelvZDeg, pelvZEdgingDeg, pelvSagittalTuckDeg } =
    solveCasiEdgingTorsoPelvisAngles({
      boardRollDeg,
      stanceSign: toeSign,
      heelBlend,
      smoothLoad,
      shortAng,
      shortGeom: shortness * coneEnvelope,
      effAng,
      tuckEngage,
      posiP,
      balancedSpineFoldDeg,
      crossoverSpineFoldDeg,
      posteriorPelvicTuckRawDeg,
      trunkSideBendExtraDeg: (posi?.trunkSideBendExtraDeg ?? 0) * (1 - 0.12 * shortness),
      flatCenterHingeDeg,
    });

  // Law 5: CASI Fore/Aft Initiation-to-Tail-Rebound Pedalling + Coronal Hip Drop (CASI pp. 59, 148-149).
  const stanceMobilityScale = clamp(1 - stanceDeltaCm * 0.015, 0.75, 1.2);
  const boardSurfScale = Math.pow(boardLengthCm / 155, 0.35);
  const foreSurfShiftM =
    ((cyclicForeAftDeg - foreAftNeutralDeg) / 2.4) * 0.012 * stanceMobilityScale * boardSurfScale +
    casiForeAftPedalM;

  return {
    px,
    py,
    foreSurfShiftM,
    pzCeiling: 0.055 - 0.028 * alpineS,
    trunkZDeg,
    pelvZDeg,
    pelvZEdgingDeg,
    pelvSagittalTuckDeg,
    pelvisCoronalDeg,
    pedalWave,
    completionPulse,
    posteriorPelvicTuckDeg: posteriorPelvicTuckRawDeg * tuckEngage,
  };
}
