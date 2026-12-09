import * as THREE from 'three';
import { searchSensorPelvis } from './sensorPoseSearch.js';
import {
  JOINT_LIMITS,
  limitJointRotation,
  solveAnatomicalLeg,
  constrainElbow,
  solveWristDrivenArm,
} from './riderAnatomy.js';
import { createRiderGarments, RIDER_FIGURES } from './riderGarments.js';
export { RIDER_PALETTE, RIDER_PALETTE_FEMALE, RIDER_FIGURES } from './riderGarments.js';

// Looks only: every live rider (replay and gauge tiles) switches together.
const liveRiders = new Set();
let currentFigure = 'male';
export function setRiderFigure(figure) {
  if (!RIDER_FIGURES.includes(figure)) return currentFigure;
  currentFigure = figure;
  for (const rider of liveRiders) rider.setFigure(figure);
  return currentFigure;
}
export function riderFigure() {
  return currentFigure;
}

// Dimensions follow SetupIllustration's regular/goofy v7 artwork.
// This is an articulated interpretation of one image, not a body scan.
export const RIDER_REST_TORSO_YAW_DEG = 15;
export const RIDER_STANCE_AXIS_LIMITS = Object.freeze({ x: 60, y: 90, z: 60 });
export function normalizeStanceAxes(value = {}) {
  return Object.fromEntries(
    Object.entries(RIDER_STANCE_AXIS_LIMITS).map(([axis, limit]) => [
      axis,
      Number.isFinite(value?.[axis]) ? THREE.MathUtils.clamp(value[axis], -limit, limit) : 0,
    ]),
  );
}
export const RIDER_JOINTS = [
  'Hips',
  'Spine',
  'Chest',
  'Neck',
  'Head',
  'LeftHip',
  'LeftKnee',
  'LeftAnkle',
  'RightHip',
  'RightKnee',
  'RightAnkle',
  'LeftShoulder',
  'LeftElbow',
  'LeftWrist',
  'RightShoulder',
  'RightElbow',
  'RightWrist',
];

export function normalizedOrientation(value) {
  const a = Array.isArray(value) ? value : value?.toArray?.();
  if (!a || a.length !== 4 || !a.every(Number.isFinite)) return null;
  const q = new THREE.Quaternion(...a);
  if (q.lengthSq() < 1e-12) return null;
  return q.normalize();
}

// Both inputs must already be mapped into the same calibrated world frame.
// No axis subtraction, heading snap, decay, or anatomical angle clamp.
export function relativeOrientation(board, torso) {
  const b = normalizedOrientation(board);
  const t = normalizedOrientation(torso);
  return b && t ? b.invert().multiply(t).normalize() : null;
}

export function orientationDegrees(q) {
  const normalized = normalizedOrientation(q);
  if (!normalized) return null;
  const e = new THREE.Euler().setFromQuaternion(normalized, 'YXZ');
  return {
    x: THREE.MathUtils.radToDeg(e.x),
    y: THREE.MathUtils.radToDeg(e.y),
    z: THREE.MathUtils.radToDeg(e.z),
  };
}

export function createSetupRider() {
  const root = new THREE.Group();
  root.name = 'TrackkSetupSnowboarder';
  root.userData = {
    source: 'snowboard-rider-regular-rounded-tail-back5-v7.png',
    reconstruction: 'articulated interpretation',
    unmeasuredJoints: [...RIDER_JOINTS],
  };
  const bones = {};
  const jointMaterial = new THREE.MeshBasicMaterial({
    color: 0x97bad5,
    transparent: true,
    opacity: 0.6,
    depthTest: false,
  });
  const jointMarkers = [];
  let debugJoints = false;
  function joint(name, parent, xyz) {
    const b = new THREE.Bone();
    b.name = name;
    b.position.set(...xyz);
    parent.add(b);
    bones[name] = b;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), jointMaterial);
    dot.renderOrder = 20;
    dot.visible = false;
    b.add(dot);
    jointMarkers.push(dot);
    return b;
  }
  // Centre the boot sole, not the ankle, across the board's width.
  // A flexed athletic bind pose, not a sensor-derived posture. Keep the same
  // leg lengths and binding positions; distribute flexion through both knees
  // and ankles instead of adding an artificial waist bend to the sensor pose.
  const thighY = -Math.sqrt(0.095 ** 2 + 0.36 ** 2 + 0.15 ** 2 - 0.095 ** 2 - 0.2 ** 2);
  const shankY = -Math.sqrt(0.045 ** 2 + 0.365 ** 2 + 0.105 ** 2 - 0.045 ** 2 - 0.155 ** 2);
  const hips = joint('Hips', root, [0, 0.085 + 0.06 - thighY - shankY, -0.125]);
  root.userData.baseStance = 'athletic bind pose; joint positions estimated';
  const spine = joint('Spine', hips, [0, 0.09, 0]);
  const chest = joint('Chest', spine, [0, 0, 0]);
  const neck = joint('Neck', chest, [0, 0.49, 0]);
  const head = joint('Head', neck, [0, 0.11, 0]);
  for (const [side, sign] of [
    ['Left', 1],
    ['Right', -1],
  ]) {
    const hip = joint(`${side}Hip`, hips, [sign * 0.135, -0.06, 0]);
    const kneeOffset = [sign * 0.095, thighY, 0.2];
    const knee = joint(`${side}Knee`, hip, kneeOffset);
    const ankleOffset = [sign * 0.045, shankY, -0.155];
    const ankle = joint(`${side}Ankle`, knee, ankleOffset);
    ankle.rotation.y = sign * 0.18;
    const arm = joint(`${side}Shoulder`, chest, [sign * 0.23, 0.385, 0]);
    // +Z is anterior: rest the arms beside the torso, not reaching forward.
    // Keep a soft elbow bend and the original segment lengths. This is only
    // the modeled zero pose; independent sensor rotations remain unrestricted
    // by any forward/backward placement rule.
    const elbowOffset = new THREE.Vector3(sign * 0.11, -0.24, 0)
      .setLength(Math.hypot(0.075, 0.25, 0.015))
      .toArray();
    const elbow = joint(`${side}Elbow`, arm, elbowOffset);
    const wristOffset = new THREE.Vector3(sign * 0.045, -0.22, 0.08)
      .setLength(Math.hypot(0.018, 0.225, 0.07))
      .toArray();
    joint(`${side}Wrist`, elbow, wristOffset);
  }
  const sensor = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.07, 0.022),
    new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x064454 }),
  );
  sensor.position.set(0, 0.31, 0.151);
  chest.add(sensor);
  const axes = new THREE.AxesHelper(0.38);
  axes.position.copy(sensor.position);
  chest.add(axes);
  // Separate lumbar and thoracic pivots without changing the neutral artwork.
  chest.position.y = 0.15;
  for (const child of chest.children) child.position.y -= 0.15;
  // Garments replace the mannequin geometry, not the skeleton or pose solver.
  root.updateMatrixWorld(true);
  // Both skins bind to the one skeleton; the figure choice only toggles which is drawn.
  const skins = Object.fromEntries(
    RIDER_FIGURES.map((figure) => [figure, createRiderGarments(root, bones, { figure })]),
  );
  const garmentMaterials = RIDER_FIGURES.flatMap((figure) => skins[figure].materials);
  let figure = currentFigure;
  function setFigure(next) {
    if (!skins[next]) return figure;
    figure = next;
    for (const [name, skin] of Object.entries(skins)) skin.mesh.visible = name === figure;
    root.userData.figure = figure;
    return figure;
  }
  setFigure(figure);
  root.userData.appearance = 'original technical outerwear; garment skin v4 (snowboard-street)';
  root.userData.joints = RIDER_JOINTS;
  root.userData.positionMeasured = false;
  const bind = Object.fromEntries(
    Object.entries(bones).map(([name, bone]) => [
      name,
      {
        position: bone.position.clone(),
        quaternion: bone.quaternion.clone(),
      },
    ]),
  );
  const footTargets = Object.fromEntries(
    ['Left', 'Right'].map((side) => [
      side,
      bones[`${side}Ankle`].getWorldPosition(new THREE.Vector3()),
    ]),
  );
  const upperBodyRest = new THREE.Quaternion();
  const leadArmRest = new THREE.Quaternion();
  let currentStance = 'regular';
  let currentLeadingEnd = 'nose';
  let leadSide = 'Left';
  let openStance = false;
  let stanceAxes = normalizeStanceAxes();
  let riderRotation = 0;
  const stanceRest = new THREE.Quaternion();
  const armStanceAxes = { left: normalizeStanceAxes(), right: normalizeStanceAxes() };
  const armStanceRest = { left: new THREE.Quaternion(), right: new THREE.Quaternion() };
  function resetPose() {
    for (const [name, bone] of Object.entries(bones)) {
      bone.position.copy(bind[name].position);
      bone.quaternion.copy(bind[name].quaternion);
    }
  }
  function parentRotation(bone) {
    root.updateMatrixWorld(true);
    return root
      .getWorldQuaternion(new THREE.Quaternion())
      .invert()
      .multiply(bone.parent.getWorldQuaternion(new THREE.Quaternion()));
  }
  function orientInRoot(bone, orientation) {
    bone.quaternion.copy(parentRotation(bone).invert().multiply(orientation));
  }
  function boardToRoot(q) {
    return root.quaternion.clone().invert().multiply(q).multiply(root.quaternion);
  }
  function localPitchFromPose(q) {
    const norm = normalizedOrientation(q);
    if (!norm) return 0;
    const e = new THREE.Euler().setFromQuaternion(norm, 'YXZ');
    return Math.hypot(e.x, e.z);
  }
  function startAnatomy() {
    root.userData.anatomy = {
      version: 1,
      joints: {},
      maxErrorDeg: 0,
      active: false,
      unmeasured: ['head', 'neck', 'hand articulation', 'joint positions'],
      pelvisFit: 1,
    };
    root.userData.requestedTorso = null;
    root.userData.modeledTorso = null;
    root.userData.requestedUpperSegments = {};
    root.userData.modeledUpperSegments = {};
    root.userData.armSources = {};
  }
  function recordConstraint(name, result) {
    root.userData.anatomy.joints[name] = result;
    root.userData.anatomy.maxErrorDeg = Math.max(
      root.userData.anatomy.maxErrorDeg,
      result.errorDeg ?? 0,
    );
    root.userData.anatomy.active = root.userData.anatomy.maxErrorDeg > 3;
  }
  function setUpperPose(local, modeledRest = true) {
    const styled = openStance && modeledRest;
    root.userData.openStanceApplied = styled;
    root.userData.stanceAxes = modeledRest ? { ...stanceAxes } : normalizeStanceAxes();
    root.userData.armStanceAxes = Object.fromEntries(
      ['left', 'right'].map((side) => [
        side,
        modeledRest ? { ...armStanceAxes[side] } : normalizeStanceAxes(),
      ]),
    );
    // Modeled shoulder-girdle elevation, not an inversion of sensor lean.
    // Set from the bind position each frame so seeking/replay never accumulates it.
    for (const side of ['Left', 'Right']) {
      const lift = styled && side === leadSide ? 0.04 : 0;
      bones[`${side}Shoulder`].position.y = bind[`${side}Shoulder`].position.y + lift;
      root.userData[`${side.toLowerCase()}ShoulderRestLiftM`] = lift;
    }
    const requested = local['rider-torso'] ?? hips.quaternion;
    root.userData.requestedTorso = local['rider-torso']?.toArray() ?? null;
    // A modeled shoulder offset, not a sensor correction. Apply the measured
    // root-frame delta to this pose exactly once; keep its original diagnostic.
    const desired = requested.clone();
    if (modeledRest) desired.multiply(stanceRest).multiply(upperBodyRest);
    // This preset adds another 15 degrees toward the nose. It does not change
    // sensor references or add that extra opening to the trailing arm's rest.
    if (styled) desired.multiply(upperBodyRest);
    root.userData.modeledTorso = desired.toArray();
    root.userData.upperBodyRestApplied = modeledRest;
    const trunk = limitJointRotation(
      hips.quaternion.clone().invert().multiply(desired),
      JOINT_LIMITS.trunk,
    );
    // Most axial rotation belongs above the lumbar region. These are two
    // aggregate handles, not individually measured vertebrae.
    spine.rotation.set(
      THREE.MathUtils.degToRad(trunk.angles.x * 0.65),
      THREE.MathUtils.degToRad(trunk.angles.y * 0.2),
      THREE.MathUtils.degToRad(trunk.angles.z * 0.6),
      'YXZ',
    );
    chest.quaternion.copy(spine.quaternion).invert().multiply(trunk.quaternion);
    recordConstraint('trunk', trunk);
    function upperSegmentTarget(role, side) {
      if (!local[role]) return null;
      root.userData.requestedUpperSegments[role] = local[role].toArray();
      const target = local[role].clone();
      if (modeledRest)
        target.multiply(stanceRest).multiply(upperBodyRest).multiply(armStanceRest[side]);
      // A new starting pose, not a frozen limb. Right-multiplying a constant
      // rest frame preserves every temporal sensor rotation before joint limits.
      if (styled && side === leadSide.toLowerCase()) {
        target.multiply(upperBodyRest).multiply(leadArmRest);
      }
      root.userData.modeledUpperSegments[role] = target.toArray();
      return target;
    }
    for (const [side, sign] of [
      ['Left', 1],
      ['Right', -1],
    ]) {
      const prefix = `rider-${side.toLowerCase()}`;
      const arm = bones[`${side}Shoulder`],
        elbow = bones[`${side}Elbow`],
        wrist = bones[`${side}Wrist`];
      // Reference-relative limbs share the torso's modeled rest frame. Adding
      // it only to the torso makes zero watch motion look like elbow rotation.
      const armTarget = upperSegmentTarget(`${prefix}-arm`, side.toLowerCase());
      const forearmTarget = upperSegmentTarget(`${prefix}-wrist`, side.toLowerCase());
      if (styled && side === leadSide && !armTarget && !forearmTarget)
        arm.quaternion.copy(leadArmRest);
      // Base-only preview or missing limb data still shows the selected rest,
      // honestly labeled modeled. Never turn that rest into a sensor sample.
      if (modeledRest && !armTarget && !forearmTarget)
        arm.quaternion.premultiply(armStanceRest[side.toLowerCase()]);
      root.userData.armSources[side] = {
        upperArm: armTarget
          ? `${prefix}-arm`
          : forearmTarget
            ? 'estimated-from-wrist'
            : 'modeled-rest',
        forearm: forearmTarget ? `${prefix}-wrist` : 'modeled-rest',
      };
      if (!armTarget && forearmTarget) {
        const inChest = parentRotation(arm).invert().multiply(forearmTarget);
        const solved = solveWristDrivenArm(
          inChest,
          bind[`${side}Elbow`].position,
          bind[`${side}Wrist`].position,
          sign,
        );
        arm.quaternion.copy(solved.shoulder.quaternion);
        elbow.quaternion.copy(solved.elbow.quaternion);
        root.userData.anatomy.joints[`${side}Shoulder`] = {
          ...solved.shoulder,
          errorDeg: 0,
          modeled: true,
          source: `${prefix}-wrist`,
        };
        recordConstraint(`${side}Elbow`, solved.elbow);
        continue;
      }
      if (armTarget) orientInRoot(arm, armTarget);
      const shoulderPose = limitJointRotation(arm.quaternion, JOINT_LIMITS.shoulder, sign);
      arm.quaternion.copy(shoulderPose.quaternion);
      recordConstraint(`${side}Shoulder`, shoulderPose);
      // A wrist-mounted watch estimates the FOREARM orientation. It must not
      // give the elbow arbitrary ball-joint rotation or pretend to measure a hand.
      // When only an upper-arm pod is present without a wrist pod, keep a natural
      // ~14° forward athletic elbow bend rather than a stiff 0° delta elbow.
      const elbowHingeAxis = bind[`${side}Elbow`].position
        .clone()
        .cross(bind[`${side}Wrist`].position)
        .normalize();
      const athleticElbowDefault =
        armTarget && !forearmTarget && elbowHingeAxis.lengthSq() > 0.5
          ? new THREE.Quaternion().setFromAxisAngle(elbowHingeAxis, THREE.MathUtils.degToRad(14))
          : new THREE.Quaternion();
      const forearm = forearmTarget
        ? parentRotation(elbow).invert().multiply(forearmTarget)
        : athleticElbowDefault;
      const elbowPose = constrainElbow(
        forearm,
        bind[`${side}Elbow`].position,
        bind[`${side}Wrist`].position,
      );
      elbow.quaternion.copy(elbowPose.quaternion);
      recordConstraint(`${side}Elbow`, elbowPose);
      const wristPose = limitJointRotation(wrist.quaternion, JOINT_LIMITS.wrist, sign);
      wrist.quaternion.copy(wristPose.quaternion);
      recordConstraint(`${side}Wrist`, wristPose);
    }
    const headRoles = ['rider-neck', 'rider-head'].filter((role) => local[role]);
    const modeledGaze = modeledRest && headRoles.length === 0;
    const stanceSign = currentStance === 'goofy' ? -1 : 1;
    const travelDirSign = currentLeadingEnd === 'tail' ? -1 : 1;
    const gazeTarget = new THREE.Vector3(0, 0, travelDirSign).applyQuaternion(
      root.quaternion.clone().invert(),
    );
    const qGazeRestRoot = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      stanceSign * travelDirSign * (Math.PI / 2),
    );
    root.userData.headGaze = {
      source: modeledGaze
        ? 'modeled-board-nose'
        : headRoles.length
          ? 'sensor-constrained'
          : 'unmeasured-rest',
      modeled: modeledGaze,
      sensorRoles: headRoles,
      residualDeg: null,
      limited: false,
    };
    if (local['rider-head'] && !local['rider-neck']) {
      const headTargetRoot = modeledRest
        ? local['rider-head'].clone().multiply(qGazeRestRoot)
        : local['rider-head'];
      const neckReq = parentRotation(bones.Neck).invert().multiply(headTargetRoot);
      const neckRes = limitJointRotation(neckReq, JOINT_LIMITS.neck);
      bones.Neck.quaternion.copy(neckRes.quaternion);
      recordConstraint('Neck', neckRes);
      const headReq = parentRotation(bones.Head).invert().multiply(headTargetRoot);
      const headRes = limitJointRotation(headReq, JOINT_LIMITS.head);
      bones.Head.quaternion.copy(headRes.quaternion);
      recordConstraint('Head', headRes);
    } else {
      for (const [name, role, limits] of [
        ['Neck', 'rider-neck', JOINT_LIMITS.neck],
        ['Head', 'rider-head', JOINT_LIMITS.head],
      ]) {
        if (local[role]) {
          const roleTarget = modeledRest
            ? local[role].clone().multiply(qGazeRestRoot)
            : local[role];
          orientInRoot(bones[name], roleTarget);
        } else if (modeledGaze) {
          // Gaze articulates only the neck/head. A shoulder turn can put the
          // nose beyond their reach; keep the joint limits and expose the miss.
          const target = gazeTarget.clone().applyQuaternion(parentRotation(bones[name]).invert());
          // Unreachable rear targets relax toward local forward rather than
          // jumping between yaw limits when atan2 crosses +/-pi. This is a
          // stateless gaze policy, never a correction to a measured orientation.
          bones[name].rotation.set(
            -Math.atan2(target.y, Math.hypot(target.x, target.z)),
            Math.atan2(target.x, Math.max(0.25, target.z)),
            0,
            'YXZ',
          );
        }
        const result = limitJointRotation(bones[name].quaternion, limits);
        bones[name].quaternion.copy(result.quaternion);
        if (modeledGaze) {
          // An unreachable decorative gaze is not a sensor-pose conflict.
          root.userData.anatomy.joints[name] = { ...result, modeled: true };
        } else recordConstraint(name, result);
      }
    }
    if (modeledGaze) {
      const actual = new THREE.Vector3(0, 0, 1).applyQuaternion(
        parentRotation(head).multiply(head.quaternion),
      );
      root.userData.headGaze.residualDeg = THREE.MathUtils.radToDeg(actual.angleTo(gazeTarget));
      root.userData.headGaze.limited = root.userData.headGaze.residualDeg > 1e-6;
    }
  }
  function setFusedPose(
    poses = {},
    {
      pelvisModel = null,
      carryUpperBody = false,
      modeledRest = true,
      sensorSearch = false,
      legSensorSegment = 'shank',
      sensorReference = null,
    } = {},
  ) {
    if (!['shank', 'thigh'].includes(legSensorSegment))
      throw new Error('Unknown leg sensor segment');
    resetPose();
    startAnatomy();
    const local = Object.fromEntries(
      Object.entries(poses)
        .filter(([, q]) => normalizedOrientation(q))
        .map(([role, q]) => [role, boardToRoot(normalizedOrientation(q))]),
    );
    if (sensorReference) {
      for (const [role, q] of Object.entries(local)) {
        const zero = normalizedOrientation(sensorReference.sensorPoses?.[role]);
        const target = normalizedOrientation(sensorReference.segmentRotations?.[role]);
        if (zero && target) q.multiply(zero.invert()).multiply(target).normalize();
      }
      modeledRest = false;
    }
    const turn = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      THREE.MathUtils.degToRad(modeledRest ? riderRotation : 0),
    );
    root.userData.riderRotation = modeledRest ? riderRotation : 0;
    if (modeledRest && riderRotation) {
      // Apply a display yaw to copied targets, before the fixed-foot solve.
      // Sensor data and board orientation remain untouched.
      for (const q of Object.values(local)) q.premultiply(turn);
      if (!local['rider-hip']) local['rider-hip'] = turn.clone();
    }
    if (local['rider-hip']) hips.quaternion.copy(local['rider-hip']);
    if (pelvisModel) hips.quaternion.copy(pelvisModel.quaternion).premultiply(turn);
    // Explicit authored foot offsets are per-call copies. The shared bind
    // targets and sensor/replay calls keep both original binding positions.
    const authoredOffsets = !sensorSearch && modeledRest ? pelvisModel?.authoredFootOffsets : null;
    const feet =
      authoredOffsets && Object.keys(authoredOffsets).length
        ? Object.fromEntries(
            ['Left', 'Right'].map((side) => [
              side,
              footTargets[side].clone().add(authoredOffsets[side] ?? new THREE.Vector3()),
            ]),
          )
        : footTargets;
    const footDeltas = Object.fromEntries(
      ['Left', 'Right'].map((side) => [
        side,
        !sensorSearch && modeledRest
          ? normalizedOrientation(pelvisModel?.authoredFootRotationDeltas?.[side])
          : null,
      ]),
    );
    const footRotations = Object.fromEntries(
      ['Left', 'Right'].map((side) => {
        const delta = footDeltas[side];
        return [
          side,
          delta
            ? delta.clone().multiply(bind[`${side}Ankle`].quaternion)
            : bind[`${side}Ankle`].quaternion,
        ];
      }),
    );
    const baseShanks = Object.fromEntries(
      ['Left', 'Right'].map((side) => {
        const shank = bind[`${side}Ankle`].position.clone().negate();
        if (footDeltas[side]) shank.applyQuaternion(footDeltas[side]);
        return [side, shank];
      }),
    );
    const kneeTargets = {};
    const pelvisCentres = [];
    const radii = [];
    for (const side of ['Left', 'Right']) {
      const measuredChange = local[`rider-${side.toLowerCase()}-knee`];
      if (legSensorSegment === 'thigh') {
        // A thigh-pocket sensor observes the upper leg. The knee target hangs from
        // the estimated hip; the pelvis locus below re-solves that hip position.
        const thigh = bind[`${side}Knee`].position.clone();
        if (measuredChange) thigh.applyQuaternion(measuredChange);
        const hip = bind[`${side}Hip`].position
          .clone()
          .applyQuaternion(hips.quaternion)
          .add(bind.Hips.position);
        kneeTargets[side] = hip.add(thigh);
      } else {
        const shank = baseShanks[side].clone();
        if (measuredChange) shank.applyQuaternion(measuredChange);
        kneeTargets[side] = feet[side].clone().add(shank);
      }
      // Optional authored steering target. The anatomical leg solver still
      // owns the knee hinge, joint limits and fixed boot transform. Never
      // apply this illustrative cue over an independently observed leg.
      const sideKneeYawDeg = Number.isFinite(pelvisModel?.kneePoleYawBySide?.[side])
        ? pelvisModel.kneePoleYawBySide[side]
        : pelvisModel?.kneePoleYawDeg;
      if (
        pelvisModel &&
        !local['rider-left-knee'] &&
        !local['rider-right-knee'] &&
        Number.isFinite(sideKneeYawDeg)
      ) {
        // A larger authored cue is opt-in; the anatomical leg solver below
        // keeps its existing bending-plane, hinge and joint limits.
        const limit = THREE.MathUtils.clamp(
          Number.isFinite(pelvisModel.kneePoleYawLimitDeg) ? pelvisModel.kneePoleYawLimitDeg : 18,
          18,
          36,
        );
        const yaw = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(sideKneeYawDeg, -limit, limit));
        kneeTargets[side]
          .sub(feet[side])
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
          .add(feet[side]);
      }
      pelvisCentres.push(
        kneeTargets[side]
          .clone()
          .sub(bind[`${side}Hip`].position.clone().applyQuaternion(hips.quaternion)),
      );
      radii.push(bind[`${side}Knee`].position.length());
    }
    // Intersection of the two thigh-length spheres determines a pelvis locus.
    // Choose its closest point to the reference pelvis. Missing thigh/pelvis
    // position measurements leave this one degree of freedom modeled.
    const axis = pelvisCentres[1].clone().sub(pelvisCentres[0]);
    const distance = axis.length();
    const feasible =
      distance > 1e-6 && distance < radii[0] + radii[1] && distance > Math.abs(radii[0] - radii[1]);
    if (feasible) {
      axis.normalize();
      const along = (radii[0] ** 2 - radii[1] ** 2 + distance ** 2) / (2 * distance);
      const centre = pelvisCentres[0].clone().addScaledVector(axis, along);
      const pole = bind.Hips.position.clone().sub(centre);
      pole.addScaledVector(axis, -pole.dot(axis));
      if (pole.lengthSq() < 1e-6) pole.set(0, 1, 0).addScaledVector(axis, -axis.y);
      hips.position
        .copy(centre)
        .addScaledVector(pole.normalize(), Math.sqrt(Math.max(0, radii[0] ** 2 - along ** 2)));
    }
    if (pelvisModel) hips.position.copy(bind.Hips.position).add(pelvisModel.offset);
    const kneeFlexAngles = ['rider-left-knee', 'rider-right-knee']
      .map((role) => localPitchFromPose(local[role]))
      .filter((rad) => Math.abs(rad) > 1e-6);
    const kneeFlexRad = kneeFlexAngles.length
      ? kneeFlexAngles.reduce((sum, rad) => sum + Math.abs(rad), 0) / kneeFlexAngles.length
      : 0;
    const lThigh = bind.LeftKnee.position.length();
    const kneeDropY =
      kneeFlexRad > 0 && !pelvisModel
        ? THREE.MathUtils.clamp(
            -lThigh * (Math.sin(kneeFlexRad) * 0.45 + (1 - Math.cos(kneeFlexRad)) * 0.65),
            -0.14,
            0.04,
          )
        : 0;
    if (kneeDropY !== 0) {
      hips.position.y = bind.Hips.position.y + kneeDropY;
      hips.position.z = bind.Hips.position.z + kneeDropY * 0.25;
      if (legSensorSegment === 'thigh') {
        for (const side of ['Left', 'Right']) {
          kneeTargets[side].y += kneeDropY;
          kneeTargets[side].z += kneeDropY * 0.25;
        }
      }
    }
    const desiredPosition = hips.position.clone(),
      desiredRotation = hips.quaternion.clone();
    function candidate(amount) {
      const position = pelvisModel?.holdHeight
        ? desiredPosition.clone()
        : bind.Hips.position.clone().lerp(desiredPosition, amount);
      const rotation = new THREE.Quaternion().slerp(desiredRotation, amount);
      const legs = {};
      for (const [side, sign] of [
        ['Left', 1],
        ['Right', -1],
      ]) {
        legs[side] = solveAnatomicalLeg({
          hip: bind[`${side}Hip`].position.clone().applyQuaternion(rotation).add(position),
          foot: feet[side],
          upper: bind[`${side}Knee`].position,
          lower: bind[`${side}Ankle`].position,
          footRotation: footRotations[side],
          pelvisRotation: rotation,
          desiredKnee: feet[side].clone().add(baseShanks[side]).lerp(kneeTargets[side], amount),
          side: sign,
        });
      }
      return {
        position,
        rotation,
        legs,
        feasible: ['Left', 'Right'].every((side) => legs[side]?.feasible),
      };
    }
    let amount = 1,
      solved = candidate(1);
    root.userData.sensorReconstruction = null;
    if (sensorSearch) {
      const sides = ['Left', 'Right'];
      const bySide = (suffix) =>
        Object.fromEntries(sides.map((side) => [side, bind[`${side}${suffix}`].position]));
      const thighDirections =
        legSensorSegment === 'thigh'
          ? Object.fromEntries(
              sides.map((side) => [
                side,
                bind[`${side}Knee`].position
                  .clone()
                  .applyQuaternion(
                    local[`rider-${side.toLowerCase()}-knee`] ?? new THREE.Quaternion(),
                  ),
              ]),
            )
          : null;
      const referencePosition =
        sensorReference?.pelvisPosition?.length === 3
          ? new THREE.Vector3(...sensorReference.pelvisPosition)
          : bind.Hips.position;
      const referenceHip = normalizedOrientation(sensorReference?.segmentRotations?.['rider-hip']);
      const preferredRotation = referenceHip
        ? desiredRotation.clone().multiply(referenceHip.invert())
        : desiredRotation;
      solved = searchSensorPelvis({
        rotation: desiredRotation,
        reference: referencePosition,
        feet: feet,
        preferredRotation,
        maxPelvisAdjustmentDeg: sensorReference?.maxPelvisAdjustmentDeg ?? 0,
        hipOffsets: bySide('Hip'),
        upper: bySide('Knee'),
        lower: bySide('Ankle'),
        footRotations: Object.fromEntries(
          sides.map((side) => [side, bind[`${side}Ankle`].quaternion]),
        ),
        kneeTargets,
        thighDirections,
      });
      root.userData.sensorReconstruction = {
        available: solved.feasible,
        reason: solved.reason,
        kneeErrorM: solved.kneeErrorM,
        evaluations: solved.evaluations,
        positionMeasured: false,
        unique: false,
        legSensorSegment,
        pelvisAdjustmentDeg: solved.pelvisAdjustmentDeg,
      };
      if (!solved.feasible) return;
      if (thighDirections)
        for (const side of sides)
          kneeTargets[side] = bind[`${side}Hip`].position
            .clone()
            .applyQuaternion(solved.rotation)
            .add(solved.position)
            .add(thighDirections[side]);
    }
    if (!sensorSearch && !solved.feasible) {
      // Deterministic constrained projection, not temporal damping. Find the
      // largest feasible excursion from the reference with exact foot targets.
      let lo = 0,
        hi = 1;
      solved = candidate(0);
      for (let i = 0; i < 14; i++) {
        const mid = (lo + hi) / 2,
          next = candidate(mid);
        if (next.feasible) {
          lo = mid;
          solved = next;
        } else hi = mid;
      }
      amount = lo;
    }
    hips.position.copy(solved.position);
    hips.quaternion.copy(solved.rotation);
    root.userData.legConstraintFeasible = solved.feasible;
    root.userData.anatomy.pelvisFit = amount;
    root.userData.anatomy.positionAdjustmentM = desiredPosition.distanceTo(solved.position);
    recordConstraint('pelvis', {
      errorDeg: THREE.MathUtils.radToDeg(desiredRotation.angleTo(solved.rotation)),
    });
    for (const side of ['Left', 'Right']) {
      const leg = solved.legs[side];
      if (!leg) continue;
      orientInRoot(bones[`${side}Hip`], leg.hipRotation);
      bones[`${side}Knee`].quaternion.copy(leg.kneeRotation);
      bones[`${side}Ankle`].quaternion.copy(leg.ankleRotation);
      const hipPosition = bind[`${side}Hip`].position
        .clone()
        .applyQuaternion(solved.rotation)
        .add(solved.position);
      const thighMeasured = legSensorSegment === 'thigh';
      const actualShank = thighMeasured
        ? leg.knee.clone().sub(hipPosition)
        : feet[side].clone().sub(leg.knee);
      const requestedShank = thighMeasured
        ? kneeTargets[side].clone().sub(hipPosition)
        : feet[side].clone().sub(kneeTargets[side]);
      recordConstraint(`${side}Knee`, {
        flexion: leg.flexion,
        planeYaw: leg.planeYawDeg,
        errorDeg: THREE.MathUtils.radToDeg(actualShank.angleTo(requestedShank)),
      });
      recordConstraint(`${side}Hip`, { ...leg.hipAngles });
      recordConstraint(`${side}Ankle`, { ...leg.ankleAngles });
    }
    setUpperPose(local, modeledRest);
    if (sensorReference?.shoulderPositions)
      for (const side of ['Left', 'Right']) {
        const position = sensorReference.shoulderPositions[side];
        if (position?.length === 3 && position.every(Number.isFinite))
          bones[`${side}Shoulder`].position.fromArray(position);
      }
    if (sensorSearch && root.userData.sensorReconstruction) {
      root.userData.sensorReconstruction.maxConstraintAdjustmentDeg =
        root.userData.anatomy.maxErrorDeg;
      root.userData.sensorReconstruction.reason += `; largest joint adjustment ${root.userData.anatomy.maxErrorDeg.toFixed(1)}°`;
    }
    if (carryUpperBody) {
      // In the two-sensor illustration, these segments have no independent
      // inputs. Preserve their chest-relative bind angles exactly.
      for (const name of [
        'LeftShoulder',
        'LeftElbow',
        'LeftWrist',
        'RightShoulder',
        'RightElbow',
        'RightWrist',
        'Neck',
        'Head',
      ]) {
        bones[name].quaternion.copy(bind[name].quaternion);
      }
      // Retain user-selected arm rest offsets in the sparse pose as well.
      // They are chest-relative constants, never inferred independent motion.
      if (modeledRest) {
        for (const side of ['Left', 'Right'])
          bones[`${side}Shoulder`].quaternion.multiply(armStanceRest[side.toLowerCase()]);
        if (openStance) bones[`${leadSide}Shoulder`].quaternion.multiply(leadArmRest);
      }
      root.userData.headGaze = {
        source: 'modeled-chest-follow',
        modeled: true,
        sensorRoles: [],
        residualDeg: null,
        limited: false,
      };
      for (const side of ['Left', 'Right'])
        root.userData.armSources[side] = {
          upperArm: 'carried-by-chest',
          forearm: 'carried-by-chest',
        };
    }
    for (const mat of garmentMaterials) {
      mat.transparent = !local['rider-torso'];
      mat.opacity = local['rider-torso'] ? 1 : 0.48;
    }
    axes.visible = debugJoints && !!local['rider-torso'];
    sensor.visible = axes.visible;
    root.userData.fusedRoles = Object.keys(local);
    root.userData.torsoAvailable = !!local['rider-torso'];
  }
  // Direct reference-relative rotations. Bone lengths and the base root position
  // remain modeled; no fixed-foot solve or anatomical projection runs afterward.
  function setSensorRotations(
    poses = {},
    { fixedFeet = false, rightElbow = null, inferMissing = false } = {},
  ) {
    setRelative(new THREE.Quaternion());
    const mapping = [
      ['rider-hip', 'Hips'],
      ['rider-torso', 'Chest'],
      ['rider-left-arm', 'LeftShoulder'],
      ['rider-left-wrist', 'LeftElbow'],
      ['rider-right-arm', 'RightShoulder'],
      ['rider-right-wrist', 'RightElbow'],
      ['rider-left-knee', 'LeftHip'],
      ['rider-right-knee', 'RightHip'],
      ['rider-neck', 'Neck'],
      ['rider-head', 'Head'],
    ];
    const targets = mapping.flatMap(([role, name]) => {
      const q = normalizedOrientation(poses[role]);
      if (!q) return [];
      const base = parentRotation(bones[name]).multiply(bones[name].quaternion);
      return [{ role, name, target: boardToRoot(q).multiply(base) }];
    });
    const chest = normalizedOrientation(poses['rider-torso']);
    // Display-only prior: share chest motion with an unmeasured pelvis. Never
    // add this target to sensor poses or use it as gauge/coaching evidence.
    const inferHip =
      inferMissing && fixedFeet && chest && !normalizedOrientation(poses['rider-hip']);
    const pelvisModel = inferHip
      ? {
          quaternion: new THREE.Quaternion().slerp(boardToRoot(chest), 0.35),
          offset: new THREE.Vector3(),
        }
      : null;
    if (fixedFeet) setFusedPose(poses, { legSensorSegment: 'thigh', pelvisModel });
    else startAnatomy();
    const driven = fixedFeet
      ? targets.filter((t) => !['Hips', 'LeftHip', 'RightHip'].includes(t.name))
      : targets;
    if (!fixedFeet) {
      for (const { name, target } of driven) orientInRoot(bones[name], target);
    }
    const inferred = [];
    if (inferMissing && chest) {
      if (inferHip) inferred.push('hip');
      for (const side of ['Left', 'Right']) {
        const prefix = `rider-${side.toLowerCase()}`;
        if (fixedFeet && !normalizedOrientation(poses[`${prefix}-knee`]))
          inferred.push(`${side.toLowerCase()} knee`);
        if (
          !normalizedOrientation(poses[`${prefix}-arm`]) &&
          !normalizedOrientation(poses[`${prefix}-wrist`])
        ) {
          if (!fixedFeet) {
            for (const joint of ['Shoulder', 'Elbow', 'Wrist'])
              bones[`${side}${joint}`].quaternion.copy(bind[`${side}${joint}`].quaternion);
            bones[`${side}Shoulder`].quaternion.multiply(armStanceRest[side.toLowerCase()]);
            if (openStance && side === leadSide)
              bones[`${side}Shoulder`].quaternion.multiply(leadArmRest);
          }
          inferred.push(`${side.toLowerCase()} arm`);
        }
      }
      if (
        !normalizedOrientation(poses['rider-head']) &&
        !normalizedOrientation(poses['rider-neck'])
      ) {
        if (!fixedFeet) {
          for (const joint of ['Neck', 'Head'])
            bones[joint].quaternion.copy(bind[joint].quaternion);
        }
        inferred.push('head');
      }
    }
    root.userData.missingSensorEstimate = {
      segments: inferred,
      positionMeasured: false,
      source: chest ? 'chest-follow + fixed-foot model' : 'neutral fallback; chest unavailable',
    };
    root.userData.videoRightElbow = null;
    const forearm = targets.find((t) => t.role === 'rider-right-wrist');
    if (forearm && !poses['rider-right-arm'] && Number.isFinite(rightElbow?.flexion)) {
      const upper = bind.RightElbow.position,
        lower = bind.RightWrist.position;
      const hinge = upper.clone().cross(lower).normalize();
      const bend = new THREE.Quaternion().setFromAxisAngle(
        hinge,
        THREE.MathUtils.degToRad(rightElbow.flexion) - upper.angleTo(lower),
      );
      // Visual bend resolves one wrist-only ambiguity; shoulder position/depth
      // remain modeled. Exact sensor forearm orientation is preserved.
      orientInRoot(bones.RightShoulder, forearm.target.clone().multiply(bend.clone().invert()));
      bones.RightElbow.quaternion.copy(bend);
      root.userData.videoRightElbow = {
        ...rightElbow,
        source: 'video-projected-bend + sensor-forearm',
      };
    }
    root.userData.fusedRoles = targets.map((t) => t.role);
    if (!fixedFeet) root.userData.legConstraintFeasible = null;
    root.userData.rotationResidualDeg = Math.max(
      0,
      ...driven.map(({ name, target }) =>
        THREE.MathUtils.radToDeg(
          parentRotation(bones[name]).multiply(bones[name].quaternion).angleTo(target),
        ),
      ),
    );
    root.userData.torsoAvailable = !!poses['rider-torso'];
    for (const mat of garmentMaterials) {
      mat.transparent = !poses['rider-torso'];
      mat.opacity = poses['rider-torso'] ? 1 : 0.48;
    }
  }
  function setModeledBody(
    q,
    {
      verticalCue = 0,
      pelvisOffset = null,
      pelvisQuaternion = null,
      modeledRest = true,
      holdPelvisHeight = false,
      kneePoleYawDeg = null,
      kneePoleYawBySide = null,
      kneePoleYawLimitDeg = null,
      authoredFootOffsets = null,
      authoredFootRotationDeltas = null,
    } = {},
  ) {
    const relative = normalizedOrientation(q);
    if (!relative) {
      setRelative(null);
      root.userData.modeledBody = { available: false, positionMeasured: false };
      return;
    }
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(relative);
    const cue = Number.isFinite(verticalCue) ? THREE.MathUtils.clamp(verticalCue, -1, 1) : 0;
    // Illustration policy, not inverse biomechanical measurement: distribute
    // chest lean/rotation through the pelvis, then solve both fixed-foot legs.
    // Acceleration drives a bounded extension/compression CUE, not displacement.
    const offset = new THREE.Vector3(
      up.x * 0.3,
      cue * (cue > 0 ? 0.06 : 0.14) - (1 - up.y) * 0.11,
      up.z * 0.3,
    ).applyQuaternion(root.quaternion.clone().invert());
    // Sit the modeled pelvis back while compressing so the ankle is not the
    // only joint asked to absorb the lower stance. The chest target stays intact.
    offset.z -= Math.max(0, -cue) * 0.1;
    // Teaching examples can vary the pelvis independently of the chest. These
    // targets are explicit model inputs, never reconstructed sensor positions.
    if (pelvisOffset?.toArray().every(Number.isFinite))
      offset.copy(pelvisOffset).applyQuaternion(root.quaternion.clone().invert());
    const pelvis = normalizedOrientation(pelvisQuaternion)
      ? boardToRoot(normalizedOrientation(pelvisQuaternion))
      : new THREE.Quaternion().slerp(boardToRoot(relative), 0.35);
    const footOffsets = Object.fromEntries(
      ['Left', 'Right']
        .filter(
          (side) =>
            Array.isArray(authoredFootOffsets?.[side]) &&
            authoredFootOffsets[side].length === 3 &&
            authoredFootOffsets[side].every(Number.isFinite),
        )
        .map((side) => [
          side,
          new THREE.Vector3(...authoredFootOffsets[side]).applyQuaternion(
            root.quaternion.clone().invert(),
          ),
        ]),
    );
    const footRotationDeltas = Object.fromEntries(
      ['Left', 'Right'].flatMap((side) => {
        const delta = normalizedOrientation(authoredFootRotationDeltas?.[side]);
        return delta ? [[side, boardToRoot(delta)]] : [];
      }),
    );
    setFusedPose(
      { 'rider-torso': relative },
      {
        pelvisModel: {
          offset,
          quaternion: pelvis,
          holdHeight: holdPelvisHeight,
          kneePoleYawDeg,
          kneePoleYawBySide,
          kneePoleYawLimitDeg,
          authoredFootOffsets: footOffsets,
          authoredFootRotationDeltas: footRotationDeltas,
        },
        carryUpperBody: true,
        modeledRest,
      },
    );
    root.userData.modeledBody = {
      available: true,
      positionMeasured: false,
      source: pelvisOffset ? 'independent-pelvis-illustration' : 'chest-board-illustration',
      verticalCue: cue,
      requestedPelvisOffset: offset.toArray(),
      fittedPelvisFraction: root.userData.anatomy.pelvisFit,
      inferredJoints: ['hips', 'knees', 'ankles', 'spine', 'neck', 'head'],
      arms: 'carried-by-chest',
    };
  }
  function updateStanceAndLeadingEnd(stance = currentStance, leadingEnd = currentLeadingEnd) {
    currentStance = stance === 'goofy' ? 'goofy' : 'regular';
    currentLeadingEnd = leadingEnd === 'tail' ? 'tail' : 'nose';
    const travelDirSign = currentLeadingEnd === 'tail' ? -1 : 1;
    leadSide = (currentStance === 'goofy') !== (currentLeadingEnd === 'tail') ? 'Right' : 'Left';
    root.userData.stance = currentStance;
    root.userData.leadSide = leadSide.toLowerCase();
    root.userData.leadingEnd = currentLeadingEnd;
    const leadSign = leadSide === 'Left' ? 1 : -1;
    leadArmRest.setFromEuler(
      new THREE.Euler(
        0,
        THREE.MathUtils.degToRad(leadSign * 10),
        THREE.MathUtils.degToRad(leadSign * 15),
        'YXZ',
      ),
    );
    root.rotation.y = currentStance === 'goofy' ? Math.PI / 2 : -Math.PI / 2;
    // Open the chest towards the active leading tip (+Z nose in normal, -Z tail in switch)
    // from the sideways stance while keeping the boots strapped in their physical bindings.
    const yaw = (currentStance === 'goofy' ? -1 : 1) * travelDirSign * RIDER_REST_TORSO_YAW_DEG;
    upperBodyRest.setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(yaw));
    root.userData.upperBodyRestYawDeg = yaw;
    // Both triads use the neutral board basis, independent of rider stance.
    axes.rotation.y = -root.rotation.y;
  }
  function setStance(stance, leadingEnd = currentLeadingEnd) {
    updateStanceAndLeadingEnd(stance, leadingEnd);
  }
  function setLeadingEnd(leadingEnd) {
    const next = leadingEnd === 'tail' ? 'tail' : 'nose';
    if (next === currentLeadingEnd) return;
    updateStanceAndLeadingEnd(currentStance, next);
  }
  function standOnDeck(deckHeight) {
    // Lowest sole vertex in the neutral rig is at y = 0.016 m.
    // A small binding pad separates the boot from the deck, not the ground.
    root.position.y = deckHeight + 0.006 - 0.016;
  }
  function setRelative(q, { modeledRest = true } = {}) {
    if (modeledRest && riderRotation && normalizedOrientation(q)) {
      setFusedPose({ 'rider-torso': q });
      return;
    }
    resetPose();
    startAnatomy();
    root.userData.fusedRoles = [];
    root.userData.legConstraintFeasible = null;
    const relative = normalizedOrientation(q);
    setUpperPose(relative ? { 'rider-torso': boardToRoot(relative) } : {}, modeledRest);
    // Unavailable motion is visibly neutral and translucent, never fake tracking.
    for (const mat of garmentMaterials) {
      mat.transparent = !relative;
      mat.opacity = relative ? 1 : 0.48;
    }
    axes.visible = debugJoints && !!relative;
    sensor.visible = axes.visible;
    root.userData.torsoAvailable = !!relative;
  }
  setStance('regular');
  startAnatomy();
  setUpperPose({});
  axes.visible = false;
  sensor.visible = false;
  function updateFromSensors({
    boardQuaternion,
    torsoQuaternion,
    boardTMs,
    torsoTMs,
    nowMs,
    calibrated,
  } = {}) {
    const fresh =
      [boardTMs, torsoTMs, nowMs].every(Number.isFinite) &&
      Math.abs(boardTMs - torsoTMs) <= 50 &&
      nowMs >= Math.max(boardTMs, torsoTMs) &&
      nowMs - Math.min(boardTMs, torsoTMs) <= 200;
    const relative =
      fresh && calibrated === true ? relativeOrientation(boardQuaternion, torsoQuaternion) : null;
    // Absolute anatomical calibration already supplies the neutral orientation.
    setRelative(relative, { modeledRest: false });
    return { valid: !!relative, relativeQuaternion: relative, positionMeasured: false };
  }
  // Visible honesty: only a fused sensor pose renders solid. Every other body
  // is a model and reads as one (wireframe, translucent), whatever opacity the
  // pose functions above chose. Call after the pose for the frame is set.
  function setEvidencePresentation({
    tier = 'unavailable',
    solid = tier === 'measured',
    applyMaterials = true,
  } = {}) {
    root.userData.bodyEvidence = tier;
    if (!applyMaterials) {
      for (const mat of garmentMaterials) mat.wireframe = false;
      return;
    }
    for (const mat of garmentMaterials) {
      mat.wireframe = !solid;
      if (!solid) {
        mat.transparent = true;
        mat.opacity = Math.min(mat.opacity, 0.35);
      }
    }
  }
  const rider = {
    root,
    bones,
    axes,
    get bodyMesh() {
      return skins[figure].mesh;
    },
    setFigure,
    get figure() {
      return figure;
    },
    setStance,
    setRelative,
    setFusedPose,
    setSensorRotations,
    setModeledBody,
    standOnDeck,
    updateFromSensors,
    setEvidencePresentation,
    applyHipShift(value = 0, { fixedFeet = true } = {}) {
      const requestedCm = Number.isFinite(value) ? THREE.MathUtils.clamp(value, -15, 15) : 0;
      const result = {
        requestedCm,
        appliedCm: 0,
        limited: false,
        anatomicalLimit: false,
        positionMeasured: false,
      };
      root.userData.hipShift = result;
      root.userData.bootBinding = null;
      if (!fixedFeet && !requestedCm) return result;
      root.updateWorldMatrix(true, true);
      const worldRotation = root.getWorldQuaternion(new THREE.Quaternion());
      const parentRotation =
        root.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion();
      // Board +Z is nose; project onto the world-horizontal plane, not the tilted deck.
      const direction = new THREE.Vector3(0, 0, 1).applyQuaternion(parentRotation);
      direction.y = 0;
      // A vertical board has no horizontal nose direction; still attach the boots.
      if (direction.lengthSq() < 1e-8) {
        direction.set(0, 0, 0);
        result.limited = !!requestedCm;
      }
      const delta = direction
        .normalize()
        .multiplyScalar(requestedCm / 100)
        .applyQuaternion(worldRotation.clone().invert());
      const origin = hips.position.clone(),
        rotation = hips.quaternion.clone();
      const inRoot = (bone) => root.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
      const feet = {},
        knees = {},
        footRotations = {};
      for (const side of ['Left', 'Right']) {
        feet[side] = fixedFeet ? footTargets[side] : inRoot(bones[`${side}Ankle`]);
        knees[side] = inRoot(bones[`${side}Knee`]);
        footRotations[side] = fixedFeet
          ? bind[`${side}Ankle`].quaternion
          : worldRotation
              .clone()
              .invert()
              .multiply(bones[`${side}Ankle`].getWorldQuaternion(new THREE.Quaternion()));
      }
      const candidate = (fraction, pelvisFraction = 1) => {
        const position = bind.Hips.position
          .clone()
          .lerp(origin, pelvisFraction)
          .addScaledVector(delta, fraction);
        const pelvisRotation = bind.Hips.quaternion.clone().slerp(rotation, pelvisFraction),
          legs = {};
        for (const [side, sign] of [
          ['Left', 1],
          ['Right', -1],
        ]) {
          legs[side] = solveAnatomicalLeg({
            hip: bind[`${side}Hip`].position.clone().applyQuaternion(pelvisRotation).add(position),
            foot: feet[side],
            upper: bind[`${side}Knee`].position,
            lower: bind[`${side}Ankle`].position,
            footRotation: footRotations[side],
            pelvisRotation,
            desiredKnee: knees[side],
            side: sign,
          });
        }
        // Manual position editing keeps lengths and knee reach hard-bounded.
        // A soft anatomical prior must not silently erase the requested shift.
        return {
          position,
          pelvisRotation,
          legs,
          feasible: ['Left', 'Right'].every((side) => !!legs[side]),
        };
      };
      let fraction = 1,
        solved = candidate(1);
      if (!solved.feasible) {
        let lo = 0,
          hi = 1;
        solved = candidate(0);
        if (solved.feasible) {
          for (let n = 0; n < 16; n++) {
            const mid = (lo + hi) / 2,
              next = candidate(mid);
            if (next.feasible) {
              lo = mid;
              solved = next;
            } else hi = mid;
          }
          fraction = lo;
        } else if (fixedFeet) {
          // Manual pelvis/joint rotations can invalidate the pre-edit foot solve.
          // Relax the pelvis toward the reachable bind pose, never detach a boot.
          solved = candidate(0, 0);
          for (let n = 0; n < 16; n++) {
            const mid = (lo + hi) / 2,
              next = candidate(0, mid);
            if (next.feasible) {
              lo = mid;
              solved = next;
            } else hi = mid;
          }
          fraction = 0;
          result.limited = true;
        } else {
          result.limited = true;
          return result;
        }
      }
      hips.position.copy(solved.position);
      hips.quaternion.copy(solved.pelvisRotation);
      for (const side of ['Left', 'Right']) {
        const leg = solved.legs[side];
        orientInRoot(bones[`${side}Hip`], leg.hipRotation);
        bones[`${side}Knee`].quaternion.copy(leg.kneeRotation);
        bones[`${side}Ankle`].quaternion.copy(leg.ankleRotation);
      }
      result.appliedCm = delta.lengthSq() ? requestedCm * fraction : 0;
      result.limited ||= fraction < 0.9999;
      result.anatomicalLimit = ['Left', 'Right'].some((side) => !solved.legs[side].feasible);
      root.updateWorldMatrix(true, true);
      root.userData.bootBinding = {
        locked: fixedFeet,
        positionMeasured: false,
        maxPositionErrorM: Math.max(
          ...['Left', 'Right'].map((side) =>
            inRoot(bones[`${side}Ankle`]).distanceTo(footTargets[side]),
          ),
        ),
        maxRotationErrorDeg: Math.max(
          ...['Left', 'Right'].map((side) =>
            THREE.MathUtils.radToDeg(
              worldRotation
                .clone()
                .invert()
                .multiply(bones[`${side}Ankle`].getWorldQuaternion(new THREE.Quaternion()))
                .angleTo(bind[`${side}Ankle`].quaternion),
            ),
          ),
        ),
      };
      return result;
    },
    applyJointStance(value = {}) {
      // Apply after rebuilding the sensor pose, never feed corrections into sensors.
      const applied = {};
      for (const joint of RIDER_JOINTS) {
        const axes = normalizeStanceAxes(value?.[joint]);
        if (!Object.values(axes).some(Boolean)) continue;
        bones[joint].quaternion.multiply(
          new THREE.Quaternion().setFromEuler(
            new THREE.Euler(
              ...['x', 'y', 'z'].map((axis) => THREE.MathUtils.degToRad(axes[axis])),
              'YXZ',
            ),
          ),
        );
        applied[joint] = axes;
      }
      root.userData.jointStanceAxes = applied;
    },
    applyHeadStance(value = {}) {
      const axes = normalizeStanceAxes(value);
      head.quaternion.multiply(
        new THREE.Quaternion().setFromEuler(
          new THREE.Euler(
            THREE.MathUtils.degToRad(axes.x),
            THREE.MathUtils.degToRad(axes.y),
            THREE.MathUtils.degToRad(axes.z),
            'YXZ',
          ),
        ),
      );
      root.userData.headStanceAxes = axes;
    },
    setRiderRotation(value) {
      riderRotation = Number.isFinite(value) ? THREE.MathUtils.clamp(value, -90, 90) : 0;
    },
    setLeadingEnd,
    setOpenStance(value) {
      openStance = value === true;
    },
    setStanceAxes(value) {
      stanceAxes = normalizeStanceAxes(value);
      stanceRest.setFromEuler(
        new THREE.Euler(
          ...['x', 'y', 'z'].map((axis) => THREE.MathUtils.degToRad(stanceAxes[axis])),
          'YXZ',
        ),
      );
    },
    setArmStanceAxes(value = {}) {
      for (const side of ['left', 'right']) {
        armStanceAxes[side] = normalizeStanceAxes(value?.[side]);
        armStanceRest[side].setFromEuler(
          new THREE.Euler(
            ...['x', 'y', 'z'].map((axis) => THREE.MathUtils.degToRad(armStanceAxes[side][axis])),
            'YXZ',
          ),
        );
      }
    },
    showJoints(value) {
      debugJoints = !!value;
      jointMarkers.forEach((marker) => {
        marker.visible = debugJoints;
      });
      axes.visible = debugJoints && root.userData.torsoAvailable;
      sensor.visible = axes.visible;
    },
  };
  liveRiders.add(rider);
  return rider;
}
