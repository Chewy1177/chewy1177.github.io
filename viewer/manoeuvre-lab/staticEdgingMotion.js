import * as THREE from 'three';

const Z = new THREE.Vector3(0, 0, 1),
  rad = THREE.MathUtils.degToRad;
const bounded = (n, a, b, d) => THREE.MathUtils.clamp(Number.isFinite(n) ? n : d, a, b);
const smooth = (t) => t * t * (3 - 2 * t);
const rotation = (angle) => new THREE.Quaternion().setFromAxisAngle(Z, rad(angle));
const pulse = (t) => Math.sin(Math.PI * t) ** 2;

// Supported hip paths, checked against Monty's existing joint envelopes.
// Coordinates are offsets from the stepped-out ready stance, not force data.
function angulationOffset(edge, angle, supported = false) {
  const points = supported
    ? edge === 'heel'
      ? [
          [0, 0],
          [0, -0.005],
          [0, -0.015],
          [0.12, -0.035],
          [0.26, -0.105],
        ]
      : [
          [0, 0],
          [-0.08, 0.02],
          [-0.12, 0.03],
          [-0.14, 0.04],
          [-0.16, 0.04],
        ]
    : edge === 'heel'
      ? [
          [0, 0],
          [0.02, -0.01],
          [0.08, -0.03],
          [0.16, -0.045],
          [0.28, -0.13],
        ]
      : [
          [0, 0],
          [-0.055, -0.005],
          [-0.08, -0.015],
          [-0.1, -0.012],
          [-0.12, -0.025],
        ];
  const i = Math.min(3, Math.floor(angle / 10)),
    t = Math.min(1, (angle - i * 10) / 10);
  return new THREE.Vector3(
    THREE.MathUtils.lerp(points[i][0], points[i + 1][0], t),
    THREE.MathUtils.lerp(points[i][1], points[i + 1][1], t),
    0,
  );
}

// Capture the displayed rig's actual feet and sole geometry once, at neutral.
// Positions and orientations are authored supports, never sensor calibration.
export function readStaticEdgingReference(rider, frame) {
  frame.updateWorldMatrix(true, true);
  frame.updateMatrixWorld(true);
  rider.bodyMesh.skeleton.update();
  const feet = Object.fromEntries(
    ['Left', 'Right'].map((side) => [
      side,
      frame
        .worldToLocal(rider.bones[side + 'Ankle'].getWorldPosition(new THREE.Vector3()))
        .toArray(),
    ]),
  );
  const skin = rider.bodyMesh,
    partIndex = skin.userData.parts.indexOf('Right boot sole');
  if (partIndex < 0) throw new Error('Monty free-foot sole geometry is unavailable');
  const { range, index } = skin.userData.partGeometry(partIndex),
    bounds = new THREE.Box3(),
    p = new THREE.Vector3();
  for (let k = range.start; k < range.start + range.count; k++) {
    skin.getVertexPosition(index[k], p).applyMatrix4(skin.matrixWorld);
    bounds.expandByPoint(frame.worldToLocal(p));
  }
  const q = frame
    .getWorldQuaternion(new THREE.Quaternion())
    .invert()
    .multiply(rider.bones.RightAnkle.getWorldQuaternion(new THREE.Quaternion()));
  return {
    feet,
    pelvis: frame.worldToLocal(rider.bones.Hips.getWorldPosition(new THREE.Vector3())).toArray(),
    freeRotationSnow: q.toArray(),
    soleMinY: bounds.min.y,
    soleCentreX: (bounds.min.x + bounds.max.x) / 2,
    soleHalfWidthM: (bounds.max.x - bounds.min.x) / 2,
  };
}

// Same clock and edge-angle curve for the two static teaching comparisons.
// A free sole remains in snow coordinates while the board rocks underneath.
export function staticEdgingMotion(values = {}) {
  const phase = bounded(values.phase, 0, 1, 0),
    edge = values.edge === 'toe' ? 'toe' : 'heel',
    edgeSign = edge === 'heel' ? 1 : -1;
  const amount = bounded(values.amplitude, 0, 2, 1),
    edgePeak = bounded(values.edgeAmplitudeDeg, 0, 20, 20) * amount;
  const halfWidth = bounded(values.halfWidthM, 0.08, 0.25, 0.145),
    distance = bounded(values.freeFootDistanceM, 0.04, 0.12, 0.12);
  let stage = 'Ready · free foot between bindings',
    away = 0,
    lift = 0,
    inclination = 0,
    angulation = 0,
    ankleRoll = 0;
  if (phase >= 0.04 && phase < 0.1) {
    stage = 'Step off · inclination';
    const t = (phase - 0.04) / 0.06;
    away = smooth(t);
    lift = 0.08 * pulse(t);
  } else if (phase >= 0.1 && phase < 0.16) {
    stage = 'Upright · roll the ankle';
    away = 1;
    ankleRoll = pulse((phase - 0.1) / 0.06);
  } else if (phase >= 0.16 && phase < 0.26) {
    stage = 'Pure inclination · hold the ready shape';
    away = 1;
    inclination = smooth((phase - 0.16) / 0.1);
  } else if (phase >= 0.26 && phase < 0.34) {
    stage = 'Inclined · roll the ankle';
    away = 1;
    inclination = 1;
    ankleRoll = pulse((phase - 0.26) / 0.08);
  } else if (phase >= 0.34 && phase < 0.42) {
    stage = 'Pure inclination · return upright';
    away = 1;
    inclination = 1 - smooth((phase - 0.34) / 0.08);
  } else if (phase >= 0.42 && phase < 0.48) {
    stage = 'Step onto the board';
    const t = (phase - 0.42) / 0.06;
    away = 1 - smooth(t);
    lift = 0.08 * pulse(t);
  } else if (phase >= 0.5 && phase < 0.56) {
    stage = 'Step off · angulation';
    const t = (phase - 0.5) / 0.06;
    away = smooth(t);
    lift = 0.08 * pulse(t);
  } else if (phase >= 0.56 && phase < 0.68) {
    stage = 'Angulation · flex ankle, knee and hip';
    away = 1;
    angulation = smooth((phase - 0.56) / 0.12);
  } else if (phase >= 0.68 && phase < 0.82) {
    stage = 'Angulated · roll the ankle · keep the body low';
    away = 1;
    angulation = 1;
    ankleRoll = -pulse((phase - 0.68) / 0.14);
  } else if (phase >= 0.82 && phase < 0.94) {
    stage = 'Angulation · return smoothly';
    away = 1;
    angulation = 1 - smooth((phase - 0.82) / 0.12);
  } else if (phase >= 0.94 && phase < 1) {
    stage = 'Step onto the board';
    const t = (phase - 0.94) / 0.06;
    away = 1 - smooth(t);
    lift = 0.08 * pulse(t);
  }
  const inclinedRoll = -edgeSign * edgePeak * 0.575 * inclination,
    ankleRollDeg = -edgeSign * edgePeak * 0.2 * ankleRoll;
  const angulatedRoll = -edgeSign * edgePeak * angulation;
  const boardRoll = inclinedRoll + ankleRollDeg + angulatedRoll,
    counterRoll = inclinedRoll - boardRoll;
  const board = rotation(boardRoll),
    pivot = new THREE.Vector3(edgeSign * halfWidth, 0, 0);
  const boardPosition = pivot.clone().sub(pivot.clone().applyQuaternion(board));
  const motion = {
    pose: rotation(4 + counterRoll),
    board,
    boardPosition,
    pivot,
    slope: new THREE.Quaternion(),
    model: {
      pelvisOffset: new THREE.Vector3(0, -0.08, 0),
      pelvisQuaternion: new THREE.Quaternion(),
      modeledRest: true,
      verticalCue: 0,
    },
    target: {
      family: 'static-edging',
      stage,
      phase,
      intensity: amount,
      edge,
      stance: 'regular',
      boardRollDeg: boardRoll,
      positionMeasured: false,
      pressureMeasured: false,
      dynamicEquilibriumValidated: false,
      oneFootRear: { strappedSide: 'Left', freeSide: 'Right' },
      stationary: true,
    },
  };
  const result = {
    motion,
    position: { x: 0, y: 0, z: 0 },
    headingRad: 0,
    travelDirection: { x: 0, y: 0, z: 0 },
    downhillDirection: { x: 1, y: 0, z: 0 },
    activeEdge: edge,
    flexPhase: Math.abs(boardRoll) / Math.max(1, edgePeak),
    staticEdging: {
      stage,
      away,
      inclination,
      angulation,
      ankleRollDeg,
      inclinationDeg: inclinedRoll,
      freeFootLiftM: lift,
      edge,
      measured: false,
    },
    description: `${stage} · ${edge === 'heel' ? 'Heel' : 'Toe'} edge. Left foot strapped; free foot ${lift > 1e-6 ? 'stepping' : away === 1 ? 'planted on snow' : 'between the bindings'}.`,
    loopReset: {
      resetAtPhaseOne: false,
      poseJoinsAtBoundary: true,
      travelRepeats: true,
      interpretation:
        'Stationary authored one-foot exercise; no travel reset or contact-force simulation.',
    },
  };
  const ref = values.reference;
  if (ref?.feet?.Right) {
    const restRight = new THREE.Vector3(...ref.feet.Right),
      restLeft = new THREE.Vector3(...ref.feet.Left);
    // The free boot starts between the bindings and steps straight across the
    // board, toward the heel or toe side. Its unused rear binding never moves.
    const betweenZ = (restLeft.z + restRight.z) / 2,
      snowCentre = edgeSign * (halfWidth + ref.soleHalfWidthM + 0.035 + distance);
    const soleCentre = THREE.MathUtils.lerp(ref.soleCentreX, snowCentre, away),
      soleY = ref.soleMinY * (1 - away) + lift;
    const ankleSnow = new THREE.Vector3(
      soleCentre + restRight.x - ref.soleCentreX,
      restRight.y - ref.soleMinY + soleY,
      betweenZ,
    );
    const local = ankleSnow.clone().sub(boardPosition).applyQuaternion(board.clone().invert());
    motion.model.authoredFootOffsets = { Right: local.clone().sub(restRight).toArray() };
    motion.model.authoredFootRotationDeltas = { Right: board.clone().invert().toArray() };
    const snowAnkleX = snowCentre + restRight.x - ref.soleCentreX;
    const readyOnBoard = new THREE.Vector3(
      ref.pelvis[0],
      ref.pelvis[1] - 0.02,
      (restLeft.z + betweenZ) / 2,
    );
    const readyOnSnow = new THREE.Vector3(
      (restLeft.x + snowAnkleX) / 2 + (edge === 'toe' ? 0.04 : 0.05),
      ref.pelvis[1] + (edge === 'toe' ? 0.01 : -0.005),
      readyOnBoard.z,
    );
    const ready = readyOnBoard.lerp(readyOnSnow, away);
    ready.y += (edge === 'heel' ? 1.1 : 0.3) * lift;
    // Inclination carries the ready shape with the board leg. During an ankle
    // roll the torso stays put while the board tips underneath the strapped boot.
    const inclinedBoard = rotation(inclinedRoll),
      inclinedPosition = pivot.clone().sub(pivot.clone().applyQuaternion(inclinedBoard));
    const pelvisSnow = ready.clone().applyQuaternion(inclinedBoard).add(inclinedPosition);
    // At full angulation, briefly release and re-tip the ankle underneath the
    // same low body shape. The saved edge peak remains the upper limit.
    if (angulation > 0) pelvisSnow.copy(ready).add(angulationOffset(edge, Math.abs(angulatedRoll)));
    if (edge === 'toe')
      motion.model.pelvisQuaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), rad(-20 * away));
    motion.model.pelvisQuaternion.premultiply(rotation(counterRoll));
    if (angulation > 0) {
      const supported = ready.clone().add(angulationOffset(edge, Math.abs(angulatedRoll), true));
      result.staticEdging.supportedBody = {
        pelvisOffset: supported
          .sub(boardPosition)
          .applyQuaternion(board.clone().invert())
          .sub(new THREE.Vector3(...ref.pelvis))
          .toArray(),
        pelvisQuaternion: motion.model.pelvisQuaternion.toArray(),
      };
      if (edge === 'toe')
        motion.model.pelvisQuaternion.multiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(1, 0, 0),
            rad(5 * angulation * smooth(bounded((Math.abs(angulatedRoll) - 20) / 20, 0, 1, 0))),
          ),
        );
    }
    motion.model.pelvisOffset.copy(
      pelvisSnow
        .sub(boardPosition)
        .applyQuaternion(board.clone().invert())
        .sub(new THREE.Vector3(...ref.pelvis)),
    );
    result.staticEdging.freeAnkleSnow = ankleSnow.toArray();
    result.staticEdging.freeSoleSnowY = soleY;
    result.staticEdging.freeSoleSnowX = soleCentre;
    result.staticEdging.freeFootContact =
      lift > 1e-6 || (away > 0 && away < 1) ? 'stepping' : away === 1 ? 'snow' : 'board';
  }
  return result;
}

// Adapt only this authored posture to the existing fixed-foot constraint solve.
// Feet, board, snow anchors and the caller's input remain unchanged.
export function fitStaticEdgingBody(rider, result) {
  if (!result?.staticEdging) return result;
  rider.setModeledBody(result.motion.pose, result.motion.model);
  const supported = result.staticEdging.supportedBody;
  if (
    supported &&
    (!rider.root.userData.legConstraintFeasible || rider.root.userData.anatomy?.pelvisFit < 0.99999)
  ) {
    // Approach the fuller crouch from a checked supported pose. Scaling the
    // whole offset toward the rig origin can lose the planted-foot support.
    const source = result.motion.model,
      base = new THREE.Vector3(...supported.pelvisOffset),
      q = new THREE.Quaternion(...supported.pelvisQuaternion);
    const model = { ...source, pelvisOffset: base.clone(), pelvisQuaternion: q.clone() };
    rider.setModeledBody(result.motion.pose, model);
    if (
      rider.root.userData.legConstraintFeasible &&
      rider.root.userData.anatomy?.pelvisFit >= 0.99999
    ) {
      let low = 0,
        high = 1;
      for (let i = 0; i < 14; i++) {
        const t = (low + high) / 2;
        model.pelvisOffset.copy(base).lerp(source.pelvisOffset, t);
        model.pelvisQuaternion.copy(q).slerp(source.pelvisQuaternion, t);
        rider.setModeledBody(result.motion.pose, model);
        if (
          rider.root.userData.legConstraintFeasible &&
          rider.root.userData.anatomy?.pelvisFit >= 0.99999
        )
          low = t;
        else high = t;
      }
      model.pelvisOffset.copy(base).lerp(source.pelvisOffset, low);
      model.pelvisQuaternion.copy(q).slerp(source.pelvisQuaternion, low);
      rider.setModeledBody(result.motion.pose, model);
      return {
        ...result,
        motion: { ...result.motion, model },
        staticEdging: { ...result.staticEdging, bodyFitFraction: low },
      };
    }
    rider.setModeledBody(result.motion.pose, result.motion.model);
  }
  const fit = rider.root.userData.anatomy?.pelvisFit;
  if (!Number.isFinite(fit) || fit >= 0.99999 || fit <= 0) return result;
  const model = {
    ...result.motion.model,
    pelvisOffset: result.motion.model.pelvisOffset.clone().multiplyScalar(fit),
    pelvisQuaternion: new THREE.Quaternion().slerp(result.motion.model.pelvisQuaternion, fit),
  };
  return {
    ...result,
    motion: { ...result.motion, model },
    staticEdging: { ...result.staticEdging, bodyFitFraction: fit },
  };
}
