const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : 0));

export const CASI_BIOMECHANICS_SPEC = Object.freeze({
  schema: 'TrackkCasiBiomechanicsV1',
  sources: Object.freeze([
    'CASI Reference Guide Ch.4 Skills Concept pp. 43-59',
    'CASI Reference Guide App.3 Physics & Biomechanics pp. 143-150',
    'CASI Reference Guide App.4 Basic Anatomy & Movements pp. 154-158',
  ]),
  bootTongueDorsiflexionMaxDeg: 30,
  posteriorPelvicTuckThresholdPyM: -0.105,
  posteriorPelvicTuckMaxDeg: 18,
});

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
  const insideSign = insideRoll >= 0 ? 1 : -1;

  const rawHeelT = clamp((-toeSign * insideRoll) / 3.5, -1, 1) * 0.5 + 0.5;
  const heelBlend = rawHeelT * rawHeelT * (3 - 2 * rawHeelT);

  const absLoad = clamp(absRoll / Math.max(8, refAmpDeg), 0, 1);
  const smoothLoad = absLoad * absLoad * (3 - 2 * absLoad);

  const posiP = posi?.posiFactor ?? 0;
  const coneEnvelope = clamp(1 - 1.35 * posiP, 0, 1);

  const shortness = clamp((6.0 - corridorM) / 3.5, 0, 1);
  const shortAng = shortness * effAng * coneEnvelope;
  const dynShort = Math.pow(shortness, 1.3) * effAng * coneEnvelope;
  const ampGain = clamp(amplitude, 0.6, 2.0);
  const retractionDrive = clamp(0.85 + 0.28 * (ampGain - 1), 0.75, 1.22);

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

  // Law 2: CASI Unweighting & Pressure Modalities (CASI pp. 51-54, 148, 187).
  const weightLoad = isDown
    ? 1 - (1 - smoothLoad) * (1 - smoothLoad)
    : isMid
      ? smoothLoad * smoothLoad
      : smoothLoad;

  const pxTrans =
    toeSign *
    (isDown
      ? (-0.072 + 0.05 * effIncl - 0.03 * dynShort) * (1 - 0.55 * posiP)
      : isMid
        ? (-0.036 + 0.032 * effIncl - 0.02 * dynShort) * (1 - 0.65 * posiP)
        : 0.085);

  const pyTrans = isDown
    ? (-0.09 * retractionDrive +
        0.058 * effIncl -
        0.052 * shortAng -
        0.034 * dynShort * retractionDrive) *
        (1 - 0.88 * posiP) +
      0.03 * posiP
    : isMid
      ? (-0.062 + 0.05 * effIncl - 0.028 * shortAng - 0.03 * dynShort) * (1 - 0.8 * posiP) +
        0.028 * posiP
      : 0.062 + 0.006 * effIncl + 0.02 * shortAng;

  // Law 3: CASI Edging Decomposition, Inclination plus Angulation (CASI pp. 49-50, 148).
  const pxInclToe =
    (isCompactTrans ? 0.068 * (1 - 0.85 * posiP) : 0.175 * (1 - 0.48 * posiP)) +
    0.0018 * absRoll * (isCompactTrans ? 0.3 * (1 - 0.5 * posiP) : 1);
  const pxInclApex =
    insideSign * (pxInclToe * (1 - heelBlend) + (0.015 + 0.0018 * absRoll) * heelBlend);
  const pyInclApex = isDown
    ? 0.042 * (1 - heelBlend) + 0.05 * heelBlend
    : isMid
      ? 0.044 * (1 - heelBlend) + 0.052 * heelBlend
      : 0.05 * (1 - heelBlend) + 0.068 * heelBlend;

  const extraInclDeg =
    ((10.5 + 0.22 * absRoll) * (1 - heelBlend) + (7.0 + 0.18 * absRoll) * heelBlend) * smoothLoad;
  const trunkZ_Incl = -insideSign * extraInclDeg;
  const pelvZ_Incl =
    -insideSign * (extraInclDeg * 0.7 * (1 - (isCompactTrans ? 0.6 : 0.35) * posiP));

  const pyShortArcDrop = (isMid ? -0.014 : isDown ? -0.024 : -0.08) * shortAng;
  const shortHeelwardConeX = -toeSign * (0.088 * (1 - heelBlend) + 0.058 * heelBlend) * shortAng;

  const pxAngApex =
    insideSign *
      ((isCompactTrans ? 0.014 * (1 - 0.6 * posiP) : 0.014) * (1 - heelBlend) +
        ((isCompactTrans ? 0.042 * (1 - 0.4 * posiP) : 0.045 * (1 - 0.35 * posiP)) +
          0.0015 * absRoll) *
          heelBlend) +
    shortHeelwardConeX;

  const pyAngApex =
    (isDown
      ? (-0.02 * (1 - heelBlend) - 0.036 * heelBlend) * (1 - 0.65 * posiP)
      : isMid
        ? (-0.012 * (1 - heelBlend) - 0.028 * heelBlend) * (1 - 0.65 * posiP)
        : (-0.032 * (1 - heelBlend) - 0.056 * heelBlend) * (1 - 0.65 * posiP)) + pyShortArcDrop;

  // Law 4: CASI App. 4 Coupled Squat, Wall-Sit vs Sprinter & Posterior Pelvic Tilt (pp. 154-158).
  const toeBlendArch = 4 * effIncl * effAng * (1 - heelBlend);
  const pxApex = pxAngApex * effAng + pxInclApex * effIncl - insideSign * 0.032 * toeBlendArch;
  const pyApex = pyAngApex * effAng + pyInclApex * effIncl;

  const heightRatio = riderHeightCm / 178;
  const lateralHeightScale = clamp(Math.pow(178 / riderHeightCm, 0.3), 0.88, 1.12);
  const pxBase =
    pxTrans * (1 - 0.45 * posiP) + (pxApex - pxTrans * (1 - 0.45 * posiP)) * weightLoad;
  let px = clamp(
    pxTrans * (1 - 0.45 * posiP) +
      (pxBase - pxTrans * (1 - 0.45 * posiP)) * lateralHeightScale +
      (posi?.pelvisLateralShiftBoardX ?? 0),
    -0.25,
    0.25,
  );

  const resultantVerticalWave =
    dynShort > 1e-4
      ? isCompactTrans
        ? dynShort *
          (0.028 * initiationOpen -
            (0.026 + 0.036 * heelBlend) * retractionDrive * reboundRetractWave)
        : dynShort *
          (0.026 * (0.35 + 0.65 * heelBlend) * initiationOpen -
            (0.014 + 0.058 * heelBlend) * completionPulse)
      : 0;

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

  let py = clamp(
    pyTrans +
      (pyApex - pyTrans) * weightLoad +
      surfRhythmY +
      resultantVerticalWave +
      pyStatureShift +
      pyStanceShift +
      pyMassCompression +
      (posi?.pelvisHeightDeltaY ?? 0) * (1 - 0.55 * effIncl * weightLoad),
    -0.24,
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

  const compactConeFade = clamp((0.5 - posiP) / 0.12, 0, 1);
  const coneActive = isCompactTrans ? compactConeFade : clamp(shortAng / 0.18, 0, 1);
  if (coneActive > 1e-4) {
    const coneZeroPy = -0.042 + 0.135 * posiP;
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
  const maxRadialReach = isCompactTrans ? 0.728 : 0.752;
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
  const posteriorPelvicTuckRawDeg = clamp(
    deepRetractDepth * 150 * (1 - posiP),
    0,
    CASI_BIOMECHANICS_SPEC.posteriorPelvicTuckMaxDeg,
  );

  const balancedSpineFoldDeg =
    dynShort *
    (heelBlend *
      (isCompactTrans
        ? 13.0 * reboundRetractWave + 8.5 * (1 - weightLoad) * spinGate * retractionDrive
        : 16.0 * completionPulse) +
      (1 - heelBlend) *
        (isCompactTrans ? 5.0 * reboundRetractWave + 3.5 * (1 - weightLoad) * spinGate : 0));

  const trunkZ_Ang =
    (-insideSign * (11.5 + 0.12 * absRoll + 15.0 * shortAng) * (1 - heelBlend) +
      insideSign * (10.0 + 0.42 * absRoll + 12.0 * shortAng) * heelBlend) *
      smoothLoad -
    toeSign * balancedSpineFoldDeg;

  const pelvZ_Ang =
    (insideSign * ((16.0 + 5.0 * shortAng) * (1 - 0.45 * posiP)) * (1 - heelBlend) +
      insideSign * (4.0 + 4.0 * shortAng) * heelBlend) *
      smoothLoad +
    toeSign * posteriorPelvicTuckRawDeg;

  // Law 5: CASI Fore/Aft Initiation-to-Tail-Rebound Pedalling (CASI pp. 59, 148-149).
  const stanceMobilityScale = clamp(1 - stanceDeltaCm * 0.015, 0.75, 1.2);
  const boardSurfScale = Math.pow(boardLengthCm / 155, 0.35);
  const casiForeAftPedalM =
    0.01 *
    travelSign *
    Math.sin(twoTheta) *
    turnSin2 *
    effAng *
    (0.4 + 0.6 * shortness) *
    (1 - 0.5 * posiP);
  const foreSurfShiftM =
    ((cyclicForeAftDeg - foreAftNeutralDeg) / 2.4) * 0.012 * stanceMobilityScale * boardSurfScale +
    casiForeAftPedalM;

  return {
    px,
    py,
    foreSurfShiftM,
    pzCeiling: 0.055 + 0.045 * posiP,
    trunkZDeg: trunkZ_Ang * effAng + trunkZ_Incl * effIncl + (posi?.trunkSideBendExtraDeg ?? 0),
    pelvZDeg: pelvZ_Ang * effAng + pelvZ_Incl * effIncl,
    posteriorPelvicTuckDeg: posteriorPelvicTuckRawDeg * effAng,
  };
}
