import * as THREE from 'three';
import { riderBalanceSnapshot } from '/viewer/riderBalance.js';
import { stanceTeachingMotion } from '/viewer/stanceTeachingMotion.js';
import { applyTeachingHeadLook } from '/viewer/teachingGaze.js';

export function fitFeedbackBodyToRig(rider, result) {
  const motion = result?.motion,
    cue = motion?.target?.heelUpright;
  const foreAft = motion?.target?.foreAftCom;
  if (
    motion?.target?.positionMeasured === false &&
    foreAft?.source === 'authored-whole-body-com-fore-aft' &&
    rider?.root?.parent
  ) {
    const frame = rider.root.parent,
      pose = motion.pose.clone(),
      model = {
        ...motion.model,
        pelvisOffset: motion.model.pelvisOffset.clone(),
        pelvisQuaternion: motion.model.pelvisQuaternion.clone(),
      };
    const requestedTravel = Math.max(Math.abs(foreAft.offsetM), foreAft.travelM ?? 0);
    const targetOffsetM = foreAft.offsetM * Math.min(1, 0.2 / Math.max(0.2, requestedTravel));
    const t = THREE.MathUtils.clamp((Math.abs(targetOffsetM) - 0.05) / 0.225, 0, 1),
      reach = t * t * (3 - 2 * t),
      sign = Math.sign(targetOffsetM);
    const heelSign = motion.target.stance === 'goofy' ? -1 : 1,
      axis = new THREE.Vector3(1, 0, 0);
    model.pelvisOffset.x = THREE.MathUtils.lerp(model.pelvisOffset.x, heelSign * 0.16, reach);
    model.pelvisOffset.y = THREE.MathUtils.lerp(model.pelvisOffset.y, -0.16, reach);
    const torsoLeanDeg = sign * 8 * reach,
      pelvisLeanDeg = sign * 20 * reach;
    pose.premultiply(
      new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(torsoLeanDeg)),
    );
    model.pelvisQuaternion.premultiply(
      new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(pelvisLeanDeg)),
    );
    const direction = new THREE.Vector3(result.travelDirection.x, 0, result.travelDirection.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -result.headingRad)
      .applyQuaternion(motion.board.clone().invert())
      .transformDirection(frame.matrixWorld);
    let achieved = null,
      bestError = Infinity,
      bestOffset = model.pelvisOffset.clone();
    for (let i = 0; i < 8; i++) {
      rider.setModeledBody(pose, model);
      applyTeachingHeadLook(rider, result, direction);
      const snapshot = riderBalanceSnapshot(rider, frame);
      if (!snapshot) break;
      const ankles = ['LeftAnkle', 'RightAnkle'].map(
        (name) => frame.worldToLocal(rider.bones[name].getWorldPosition(new THREE.Vector3())).z,
      );
      const position = frame.worldToLocal(snapshot.com.clone()).z - (ankles[0] + ankles[1]) / 2,
        error = targetOffsetM - position;
      if (Math.abs(error) < bestError) {
        bestError = Math.abs(error);
        achieved = position;
        bestOffset.copy(model.pelvisOffset);
      }
      if (bestError < 0.0001) break;
      model.pelvisOffset.z = THREE.MathUtils.clamp(
        model.pelvisOffset.z + error / 0.95,
        -0.45,
        0.45,
      );
    }
    model.pelvisOffset.copy(bestOffset);
    rider.setModeledBody(pose, model);
    const residualM = Number.isFinite(achieved) ? Math.abs(foreAft.offsetM - achieved) : Infinity;
    return {
      ...result,
      motion: {
        ...motion,
        pose,
        model,
        target: {
          ...motion.target,
          foreAftCom: {
            ...foreAft,
            achievedM: achieved,
            residualM,
            limited: residualM > 0.002,
            fittedTargetM: targetOffsetM,
            fitResidualM: bestError,
            reachBlend: reach,
            torsoLeanDeg,
            pelvisLeanDeg,
          },
        },
      },
    };
  }
  if (
    motion?.target?.positionMeasured === false &&
    motion.target.downUnweighting?.source === 'authored-steady-com-height-retraction' &&
    rider?.root?.parent
  ) {
    const frame = rider.root.parent,
      reference = stanceTeachingMotion({
        mode: 'ready',
        phase: 0,
        stance: motion.target.downUnweighting.stance,
        intensity: motion.target.downUnweighting.referenceIntensity,
      });
    const localCom = () => {
      const snapshot = riderBalanceSnapshot(rider, frame);
      return snapshot ? frame.worldToLocal(snapshot.com.clone()) : null;
    };
    const hasCustomFeet = Boolean(motion.model?.authoredFootRotationDeltas);
    const refModel = hasCustomFeet
      ? {
          ...reference.model,
          authoredFootOffsets: motion.model.authoredFootOffsets,
          authoredFootRotationDeltas: motion.model.authoredFootRotationDeltas,
          kneePoleYawBySide: motion.model.kneePoleYawBySide,
          pelvisQuaternion: motion.model.pelvisQuaternion.clone(),
          pelvisOffset: new THREE.Vector3(0, 0.03, motion.model.pelvisOffset.z),
        }
      : reference.model;
    rider.setModeledBody(reference.pose, refModel);
    const target = localCom()?.y - (motion.target.downUnweighting.loweringM ?? 0);
    if (!Number.isFinite(target)) return result;
    const model = { ...motion.model, pelvisOffset: motion.model.pelvisOffset.clone() };
    const direction = new THREE.Vector3(result.travelDirection.x, 0, result.travelDirection.z)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), -result.headingRad)
      .applyQuaternion(motion.board.clone().invert())
      .transformDirection(frame.matrixWorld);
    let achieved = null,
      bestError = Infinity,
      bestOffset = model.pelvisOffset.clone();
    const minY = hasCustomFeet ? -0.015 : -0.3;
    const maxY = hasCustomFeet ? 0.072 : 0.25;
    for (let i = 0; i < 8; i++) {
      rider.setModeledBody(motion.pose, model);
      applyTeachingHeadLook(rider, result, direction);
      const com = localCom();
      if (!com) break;
      const height = com.applyQuaternion(motion.board).add(motion.boardPosition).y,
        error = target - height;
      const fit = rider.root.userData.anatomy?.pelvisFit ?? 1;
      const feas = rider.root.userData.legConstraintFeasible !== false;
      if ((!hasCustomFeet || (feas && fit >= 0.95)) && Math.abs(error) < bestError) {
        bestError = Math.abs(error);
        achieved = height;
        bestOffset.copy(model.pelvisOffset);
      }
      if (bestError < 0.0001) break;
      model.pelvisOffset.y = THREE.MathUtils.clamp(model.pelvisOffset.y + error / 0.8, minY, maxY);
    }
    let fitFallback = false;
    if (hasCustomFeet && !Number.isFinite(achieved)) {
      fitFallback = true;
      bestOffset.y = THREE.MathUtils.clamp(0.035, minY, maxY);
    }
    model.pelvisOffset.copy(bestOffset);
    rider.setModeledBody(motion.pose, model);
    return {
      ...result,
      motion: {
        ...motion,
        model,
        target: {
          ...motion.target,
          downUnweighting: {
            ...motion.target.downUnweighting,
            targetHeightM: target,
            achievedHeightM: achieved,
            residualM: bestError,
            limited: bestError > 0.003,
            fitFallback,
          },
          pelvisHeightCm: bestOffset.y * 100,
        },
      },
    };
  }
  if (
    motion?.target?.positionMeasured !== false ||
    cue?.source !== 'authored-body-upright-same-board-edge' ||
    !(cue.amount > 1e-8) ||
    !rider?.setModeledBody
  )
    return result;
  rider.setModeledBody(motion.pose, motion.model);
  const fit = rider.root.userData.anatomy?.pelvisFit;
  if (!Number.isFinite(fit) || fit < 0 || fit > 1) return result;
  if (fit >= 0.99999) return result;
  return {
    ...result,
    motion: {
      ...motion,
      model: {
        ...motion.model,
        pelvisOffset: motion.model.pelvisOffset.clone().multiplyScalar(fit),
      },
      target: {
        ...motion.target,
        feedbackBodyFit: {
          source: 'existing-monty-constraint-solver',
          pelvisFraction: fit,
          adapted: true,
          measured: false,
        },
      },
    },
  };
}
