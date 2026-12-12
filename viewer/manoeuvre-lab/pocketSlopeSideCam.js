// Stationary slope-side coach observer pan camera for Trackk KSM Simulator V8.3.
// Plants the observer on the piste margin watching a 10, 20, or 30-turn run from
// uphill approach through close pass-by to downhill ride-away, then snaps cleanly
// back uphill on loop wrap so there is never a 180-degree whip-pan.

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export const SLOPE_SIDE_TURN_COUNTS = Object.freeze([10, 20, 30]);
export const DEFAULT_SLOPE_SIDE_TURNS = 20;

export const SLOPE_SIDE_SPEC = Object.freeze({
  mode: 'slope-side',
  name: 'Slope Side (Coach Pan)',
  eyeHeightM: 1.68,
  riderTargetHeightM: 0.88,
  observerRunFraction: 0.48,
  minEdgeBufferX: 4,
  baseSideMarginM: 2.8,
  corridorMarginFactor: 0.22,
  minSideMarginM: 2.4,
  maxSideMarginM: 7.5,
  minZoom: 0.65,
  maxZoom: 1.8,
  tauPanSec: 0.11,
  tauTiltSec: 0.13,
  closeFovDeg: 44,
  farFovDeg: 24,
  minFovDeg: 18,
  maxFovDeg: 58,
  closeDistM: 9,
  farDistM: 75,
  wrapPhaseDrop: 0.15,
  jumpPhaseDelta: 0.18,
  maxWallDtSnapMs: 500,
  baseOrbitFovDeg: 37,
  baseOrbitDistM: 4.1,
  minOrbitZoom: 0.3,
  maxOrbitZoom: 2.6,
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));

const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

const wrapAnglePi = (rad) => {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

const toVector3 = (THREE, value, fallback = [0, 0, 0]) =>
  new THREE.Vector3(
    Number.isFinite(value?.x) ? value.x : fallback[0],
    Number.isFinite(value?.y) ? value.y : fallback[1],
    Number.isFinite(value?.z) ? value.z : fallback[2],
  );

/**
 * Convert a turn count (10, 20, 30) into full S-turn cycles (5, 10, 15).
 */
export function computeSlopeSideRunCycles(turns = DEFAULT_SLOPE_SIDE_TURNS) {
  const parsed = Number(turns);
  const safeTurns = Number.isFinite(parsed) && parsed >= 2 ? parsed : DEFAULT_SLOPE_SIDE_TURNS;
  return Math.max(1, safeTurns / 2);
}

/**
 * Scale loop duration proportionally to active cycle count so seconds-per-turn
 * cadence stays identical across 6, 10, 20, and 30-turn runs.
 */
export function computeSlopeSideDurationScale({ activeCycles, baseCycles = 3 } = {}) {
  const safeBase = Math.max(1, Number.isFinite(baseCycles) ? baseCycles : 3);
  const safeActive = Number.isFinite(activeCycles) && activeCycles > 0 ? activeCycles : safeBase;
  return safeActive / safeBase;
}

/**
 * Compute the fixed piste-margin standing spot for the slope-side coach observer
 * in snow-plane coordinates (downhill along +X, lateral turns across Z).
 */
export function computeSlopeSideObserverStation({
  runLengthM,
  corridorMinZ,
  corridorMaxZ,
  corridorWidthM,
  zoom = 1,
  sideSign = 1,
} = {}) {
  const safeRunLengthM = Number.isFinite(runLengthM) && runLengthM > 0 ? runLengthM : 40;
  const xMargin = Math.min(SLOPE_SIDE_SPEC.minEdgeBufferX, safeRunLengthM * 0.45);
  const observerX = clamp(
    SLOPE_SIDE_SPEC.observerRunFraction * safeRunLengthM,
    xMargin,
    Math.max(xMargin, safeRunLengthM - xMargin),
  );

  const hasBounds = Number.isFinite(corridorMinZ) && Number.isFinite(corridorMaxZ);
  const derivedWidth = hasBounds ? Math.abs(corridorMaxZ - corridorMinZ) : NaN;
  const safeCorridorWidthM =
    Number.isFinite(corridorWidthM) && corridorWidthM > 0
      ? corridorWidthM
      : Number.isFinite(derivedWidth) && derivedWidth > 0
        ? derivedWidth
        : 6.5;
  const minZ = hasBounds ? Math.min(corridorMinZ, corridorMaxZ) : -safeCorridorWidthM * 0.5;
  const maxZ = hasBounds ? Math.max(corridorMinZ, corridorMaxZ) : safeCorridorWidthM * 0.5;

  const safeZoom = clamp(zoom || 1, SLOPE_SIDE_SPEC.minZoom, SLOPE_SIDE_SPEC.maxZoom);
  const marginM = clamp(
    (SLOPE_SIDE_SPEC.baseSideMarginM + SLOPE_SIDE_SPEC.corridorMarginFactor * safeCorridorWidthM) /
      safeZoom,
    SLOPE_SIDE_SPEC.minSideMarginM,
    SLOPE_SIDE_SPEC.maxSideMarginM,
  );

  const safeSideSign = Number.isFinite(sideSign) && sideSign < 0 ? -1 : 1;
  const observerZ = safeSideSign >= 0 ? maxZ + marginM : minZ - marginM;

  return {
    observerX,
    observerZ,
    marginM,
    sideSign: safeSideSign,
    eyeHeightM: SLOPE_SIDE_SPEC.eyeHeightM,
    corridorMinZ: minZ,
    corridorMaxZ: maxZ,
    corridorWidthM: safeCorridorWidthM,
    runLengthM: safeRunLengthM,
  };
}

function computeTargetFovDeg(distanceM, zoom, aspect) {
  const distT = smoothstep(SLOPE_SIDE_SPEC.closeDistM, SLOPE_SIDE_SPEC.farDistM, distanceM);
  const baseFov =
    SLOPE_SIDE_SPEC.closeFovDeg + (SLOPE_SIDE_SPEC.farFovDeg - SLOPE_SIDE_SPEC.closeFovDeg) * distT;
  const safeZoom = clamp(zoom || 1, SLOPE_SIDE_SPEC.minZoom, SLOPE_SIDE_SPEC.maxZoom);
  const zoomScale = Math.pow(1 / safeZoom, 0.35);
  const safeAspect = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 1.5;
  // Widen vertical FOV slightly on narrow portrait screens so close pass-by keeps the full board in frame.
  const portraitScale = safeAspect < 0.9 ? clamp(1 + (0.9 - safeAspect) * 0.32, 1.0, 1.18) : 1.0;
  return clamp(
    baseFov * zoomScale * portraitScale,
    SLOPE_SIDE_SPEC.minFovDeg,
    SLOPE_SIDE_SPEC.maxFovDeg,
  );
}

/**
 * Create a stateful slope-side coach observer pan camera controller.
 */
export function createSlopeSideCameraController(THREE) {
  let initialized = false;
  let smoothedPanRad = 0;
  let smoothedTiltRad = 0;
  let smoothedFov = SLOPE_SIDE_SPEC.closeFovDeg;
  let lastTimeMs = 0;
  let lastPhase = -1;
  let lastRunKey = null;
  let lastSideSign = 1;

  return {
    reset() {
      initialized = false;
      smoothedPanRad = 0;
      smoothedTiltRad = 0;
      smoothedFov = SLOPE_SIDE_SPEC.closeFovDeg;
      lastTimeMs = 0;
      lastPhase = -1;
      lastRunKey = null;
      lastSideSign = 1;
    },

    apply({
      camera,
      support,
      worldPosition,
      riderPosition = null,
      runLengthM = 40,
      corridorMinZ,
      corridorMaxZ,
      corridorWidthM = 6.5,
      zoom = 1,
      sideSign = 1,
      phase = 0,
      aspect = 1.5,
      runKey = '',
      durationSec,
      nowMs,
      dtSec,
    }) {
      const station = computeSlopeSideObserverStation({
        runLengthM,
        corridorMinZ,
        corridorMaxZ,
        corridorWidthM,
        zoom,
        sideSign,
      });

      const currentTimeMs = Number.isFinite(nowMs)
        ? nowMs
        : typeof performance !== 'undefined'
          ? performance.now()
          : Date.now();
      const rawWallDtSec = Number.isFinite(dtSec)
        ? dtSec
        : initialized
          ? (currentTimeMs - lastTimeMs) / 1000
          : 0.016;
      const dPhase = initialized ? Math.abs(phase - lastPhase) : 0;
      const runKeyChanged = initialized && runKey !== lastRunKey;
      const sideChanged = initialized && station.sideSign !== lastSideSign;
      const snapped =
        !initialized ||
        runKeyChanged ||
        sideChanged ||
        phase < lastPhase - SLOPE_SIDE_SPEC.wrapPhaseDrop ||
        dPhase > SLOPE_SIDE_SPEC.jumpPhaseDelta ||
        rawWallDtSec > SLOPE_SIDE_SPEC.maxWallDtSnapMs / 1000;

      const clampedWallDt = clamp(rawWallDtSec, 0.004, 0.08);
      const effectiveDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 16;
      const dt = Number.isFinite(dtSec)
        ? clamp(dtSec, 0.001, 0.25)
        : Math.max(clampedWallDt, Math.min(0.25, dPhase * effectiveDuration));

      lastTimeMs = currentTimeMs;
      lastPhase = phase;
      lastRunKey = runKey;
      lastSideSign = station.sideSign;

      const supportNormal = toVector3(THREE, support?.normal, [0, 1, 0]).normalize();
      const bootsWorld = support
        .point({ x: station.observerX, y: 0, z: station.observerZ })
        .clone();
      const eyeWorld = bootsWorld
        .clone()
        .addScaledVector(supportNormal, SLOPE_SIDE_SPEC.eyeHeightM);

      const riderBaseWorld = toVector3(THREE, worldPosition);
      const riderTargetWorld = riderBaseWorld
        .clone()
        .addScaledVector(supportNormal, SLOPE_SIDE_SPEC.riderTargetHeightM);

      const toRider = riderTargetWorld.clone().sub(eyeWorld);
      const dist3D = Math.max(0.25, toRider.length());
      const horizDist = Math.max(1e-4, Math.hypot(toRider.x, toRider.z));

      // Coach-relative pan angle: 0 deg faces straight across the corridor, negative looks uphill,
      // positive looks downhill. Using inwardZ avoids any +-180 deg branch cut at pass-by.
      const inwardZ = toRider.z * -station.sideSign;
      const targetPanRad = Math.atan2(toRider.x, inwardZ);
      const targetTiltRad = clamp(Math.atan2(toRider.y, horizDist), -82 * DEG2RAD, 82 * DEG2RAD);
      const targetFov = computeTargetFovDeg(dist3D, zoom, aspect);

      if (snapped) {
        smoothedPanRad = targetPanRad;
        smoothedTiltRad = targetTiltRad;
        smoothedFov = targetFov;
        initialized = true;
      } else {
        const aPan = 1 - Math.exp(-dt / SLOPE_SIDE_SPEC.tauPanSec);
        const aTilt = 1 - Math.exp(-dt / SLOPE_SIDE_SPEC.tauTiltSec);
        smoothedPanRad = wrapAnglePi(
          smoothedPanRad + wrapAnglePi(targetPanRad - smoothedPanRad) * aPan,
        );
        smoothedTiltRad += (targetTiltRad - smoothedTiltRad) * aTilt;
        smoothedFov += (targetFov - smoothedFov) * aTilt;
      }

      const cosEl = Math.cos(smoothedTiltRad);
      const gazeDir = new THREE.Vector3(
        Math.sin(smoothedPanRad) * cosEl,
        Math.sin(smoothedTiltRad),
        -station.sideSign * Math.cos(smoothedPanRad) * cosEl,
      ).normalize();

      const safeAspect = Number.isFinite(aspect) && aspect > 0.2 ? aspect : 1.5;
      camera.fov = smoothedFov;
      camera.aspect = safeAspect;
      const minFar = Math.max(200, station.runLengthM * 2.2 + 120);
      if (!Number.isFinite(camera.far) || camera.far < minFar) {
        camera.far = minFar;
      }
      camera.position.copy(eyeWorld);
      camera.up.set(0, 1, 0);
      camera.lookAt(eyeWorld.clone().addScaledVector(gazeDir, Math.max(1, dist3D)));
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);

      // Classify run stage along the snow fall line relative to the stationary observer.
      let alongRunDeltaM;
      if (Number.isFinite(riderPosition?.x)) {
        alongRunDeltaM = riderPosition.x - station.observerX;
      } else {
        const downhillDir = support?.downhill
          ? toVector3(THREE, support.downhill, [1, 0, 0]).normalize()
          : new THREE.Vector3(1, 0, 0)
              .applyQuaternion(support?.rotation ?? new THREE.Quaternion())
              .normalize();
        alongRunDeltaM = riderBaseWorld.clone().sub(bootsWorld).dot(downhillDir);
      }
      const passByHalfM = Math.min(
        Math.max(3.5, station.marginM * 1.15),
        Math.max(1.5, station.runLengthM * 0.14),
      );
      const stagePhase =
        alongRunDeltaM < -passByHalfM
          ? 'uphill'
          : alongRunDeltaM > passByHalfM
            ? 'downhill'
            : 'pass-by';

      // Equivalent Orbit camera parameters relative to Monty's target for zero-snap drag handoff.
      const relCam = eyeWorld.clone().sub(riderTargetWorld);
      const relDist3D = Math.max(0.4, relCam.length());
      const relHorizDist = Math.hypot(relCam.x, relCam.z) || 1;
      const orbitAzDeg = Number((Math.atan2(relCam.x, relCam.z) * RAD2DEG).toFixed(1));
      const orbitElDeg = Number(
        clamp(Math.atan2(relCam.y, relHorizDist) * RAD2DEG, 0, 88).toFixed(1),
      );
      const fovRatio =
        Math.tan(smoothedFov * 0.5 * DEG2RAD) /
        Math.tan(SLOPE_SIDE_SPEC.baseOrbitFovDeg * 0.5 * DEG2RAD);
      const orbitZoom = Number(
        clamp(
          SLOPE_SIDE_SPEC.baseOrbitDistM / (relDist3D * fovRatio),
          SLOPE_SIDE_SPEC.minOrbitZoom,
          SLOPE_SIDE_SPEC.maxOrbitZoom,
        ).toFixed(3),
      );

      return {
        mode: SLOPE_SIDE_SPEC.mode,
        name: SLOPE_SIDE_SPEC.name,
        observerX: station.observerX,
        observerZ: station.observerZ,
        observerWorld: [eyeWorld.x + 0, eyeWorld.y + 0, eyeWorld.z + 0],
        distanceToRiderM: Number(dist3D.toFixed(2)),
        panAzDeg: Number((smoothedPanRad * RAD2DEG).toFixed(1)),
        tiltElDeg: Number((smoothedTiltRad * RAD2DEG).toFixed(1)),
        fov: Number(smoothedFov.toFixed(1)),
        stagePhase,
        orbitAzDeg,
        orbitElDeg,
        orbitZoom,
        sideSign: station.sideSign,
        snapped,
      };
    },
  };
}
