import * as THREE from 'three';
import { RIDER_REST_TORSO_YAW_DEG } from '/viewer/setupRider.js';
import { traverseTeachingMotion } from './traverseMotion.js';

const bounded = (v, lo, hi, fallback) =>
  THREE.MathUtils.clamp(Number.isFinite(v) ? v : fallback, lo, hi);

// Same-edge garland / Chicken-Out Turns teaching geometry. +X is a fixed
// illustrated fall line. Flatten toward it, then reengage toward the traverse.
// The reference plane is horizontal: slope forces, grip and pressure are not
// solved. Keeping the uphill contact is geometric, not a dynamic riding proof.
export function garlandTeachingMotion(values = {}) {
  const edge = values.edge === 'toe' ? 'toe' : 'heel';
  const stance = values.stance === 'goofy' ? 'goofy' : 'regular';
  const phase = bounded(values.phase, 0, 1, 0),
    intensity = bounded(values.intensity, 0, 1, 1);
  const flexIntensity = bounded(values.flexIntensity, 0, 1, 1);
  const chickenOut = values.chickenOut === true;
  const steeringAmplitudeDeg = bounded(values.steeringAmplitudeDeg, 0, chickenOut ? 70 : 45, 40);
  const edgeAmplitudeDeg = bounded(values.edgeAmplitudeDeg, 0, 40, 20);
  const envelope = Math.sin(Math.PI * phase) ** 2;
  const engagedEdgeDeg = edgeAmplitudeDeg * (1 - 0.7 * envelope * intensity);
  // A small flex rhythm supports the steering lesson without repeating the
  // deep-flex traverse demonstration or the separate toe-angle comparisons.
  const base = traverseTeachingMotion({
    ...values,
    mode: edge,
    stance,
    phase,
    intensity: 0.22 * flexIntensity,
    edgeAmplitudeDeg: engagedEdgeDeg,
  });
  // Low edge amplitudes flatten below the default six-degree peak reference.
  // Retain a small independently authored uphill body inclination there,
  // rather than letting a fixed rest torso/pelvis drift downhill of the board.
  // This policy is geometry only; it is not an inferred pressure/balance fit.
  const lowEdgeFraction = 1 - THREE.MathUtils.clamp(engagedEdgeDeg / 6, 0, 1);
  const uphillSign = Math.sign(base.motion.pivot.x);
  const bodyInclinationDeg = 14 * lowEdgeFraction;
  const uphillPelvisOffsetM = 0.04 * lowEdgeFraction;
  const bodyInclination = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    THREE.MathUtils.degToRad(-uphillSign * bodyInclinationDeg),
  );
  base.motion.pose.premultiply(bodyInclination);
  base.motion.model.pelvisQuaternion.premultiply(bodyInclination);
  base.motion.model.pelvisOffset.x += uphillSign * uphillPelvisOffsetM;
  const travelSign = base.travelDirection.z;
  const tangentPeak = Math.tan(THREE.MathUtils.degToRad(steeringAmplitudeDeg)) * intensity;
  const acrossDistanceM = 8;
  // Integrate a sin² heading tangent so angular velocity also settles to
  // zero at both playback boundaries; the explicit position reset remains.
  let position = {
    x:
      ((acrossDistanceM * tangentPeak) / 2) *
      (phase - Math.sin(2 * Math.PI * phase) / (2 * Math.PI)),
    y: 0,
    z: travelSign * acrossDistanceM * phase,
  };
  const tangentX = tangentPeak * envelope;
  const pathHeading = Math.atan2(tangentX, travelSign);
  let headingRad = pathHeading;
  const baselineHeading = travelSign > 0 ? 0 : Math.PI;
  const steeringRad = headingRad - baselineHeading;
  const torsoYawRad = chickenOut ? 0 : -0.45 * steeringRad;
  const pose = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), torsoYawRad)
    .multiply(base.motion.pose);
  // This pre-linked-turn drill keeps the shoulder and hip lines over the
  // binding stations while the knees steer. Cancel the canonical cosmetic
  // chest opening after the flex target, only in this authored recipe. The
  // separate neck/head solver still turns the gaze along actual travel.
  if (chickenOut)
    pose.multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        THREE.MathUtils.degToRad((stance === 'goofy' ? 1 : -1) * RIDER_REST_TORSO_YAW_DEG),
      ),
    );
  let travelDirection = new THREE.Vector3(tangentX, 0, travelSign).normalize();
  let garlandSlide = null;
  if (chickenOut) {
    // Like the J-turn, rotate about a moving leading-binding reference. Both
    // boots travel with the board; the tail displaces farther across the snow.
    // The signed pulse follows the knee sweep into and out of the fall line.
    const wave = Math.sin(2 * Math.PI * phase),
      pivotM = 0.275;
    const yawRad = travelSign * THREE.MathUtils.degToRad(12) * wave ** 3 * intensity;
    const reference = {
      x: position.x + pivotM * Math.sin(pathHeading),
      z: position.z + pivotM * Math.cos(pathHeading),
    };
    headingRad = pathHeading + yawRad;
    position = {
      x: reference.x - pivotM * Math.sin(headingRad),
      y: 0,
      z: reference.z - pivotM * Math.cos(headingRad),
    };
    const pathRate = (travelSign * tangentPeak * Math.PI * wave) / (1 + tangentX * tangentX);
    const slideRate =
      travelSign *
      THREE.MathUtils.degToRad(12) *
      6 *
      Math.PI *
      wave ** 2 *
      Math.cos(2 * Math.PI * phase) *
      intensity;
    const boardRate = pathRate + slideRate;
    travelDirection = new THREE.Vector3(
      acrossDistanceM * tangentX +
        pivotM * (pathRate * Math.cos(pathHeading) - boardRate * Math.cos(headingRad)),
      0,
      acrossDistanceM * travelSign -
        pivotM * (pathRate * Math.sin(pathHeading) - boardRate * Math.sin(headingRad)),
    ).normalize();
    garlandSlide = {
      source: 'authored-moving-leading-foot-pivot',
      yawDeg: THREE.MathUtils.radToDeg(yawRad),
      pivotM,
      reference,
      slidingStrength: Math.abs(wave) ** 3 * intensity,
    };
  }
  const steeringWave = Math.sin(2 * Math.PI * phase) * intensity;
  // A visible medial/lateral knee sweep follows the steering action: toward
  // the fall line first, then back across. Cubing the wave eases both the
  // neutral crossing and loop joins without moving boots or opening the chest.
  const kneeSweepDeg = 18 * Math.sin(2 * Math.PI * phase) ** 3 * intensity * travelSign;
  const lowerBody = chickenOut
    ? {
        rotation: 'lower-body',
        steeringCycles: values.cycles ?? 3,
        lowerBodySteeringDirectionSign: travelSign * (phase <= 0.5 ? 1 : -1),
        lowerBodySteering: {
          source: 'authored-garland-knee-steering',
          positionMeasured: false,
          jointMotion: 'bounded-medial-lateral-sweep-with-fixed-feet',
          kneeSweepDeg,
          steeringStrength: Math.abs(steeringWave),
          cyclePhase: phase,
        },
      }
    : {};
  if (chickenOut) base.motion.model.kneePoleYawDeg = kneeSweepDeg;
  return {
    ...base,
    position,
    headingRad,
    torsoYawRad,
    travelDirection: { x: travelDirection.x, y: 0, z: travelDirection.z },
    motion: {
      ...base.motion,
      pose,
      source: 'authored-garland-teaching',
      target: {
        ...base.motion.target,
        ...lowerBody,
        ...(chickenOut ? { garlandSlide, slidingTrackHalfLengthM: 0.88 } : {}),
        mode: 'garland',
        intensity,
        flexIntensity,
        steeringAmplitudeDeg,
        lowEdgeBodySupport: {
          source: 'authored-uphill-geometry',
          bodyInclinationDeg,
          uphillPelvisOffsetM,
          forceBalanceValidated: false,
        },
        requestedEdgeAmplitudeDeg: edgeAmplitudeDeg,
        headingDeg: THREE.MathUtils.radToDeg(headingRad),
        torsoYawDeg: THREE.MathUtils.radToDeg(torsoYawRad),
      },
      interpretation:
        'Authored same-edge flatten-and-reengage path with modest flexion. The fixed +X fall-line cue and uphill edge are geometric references; turn forces, pressure and grip are unmodeled.',
    },
    description: `${edge === 'toe' ? 'Toe' : 'Heel'} garland: flatten toward the illustrated fall line, then reengage the same uphill edge toward the traverse.`,
    loopReset: {
      travelRepeats: false,
      resetAtPhaseOne: true,
      acrossSlopeDisplacementM: 8,
      interpretation:
        'The drawn travel path resets at the playback boundary. Edge, body pose and heading join continuously; position does not.',
    },
  };
}

// Repeat steering cycles along one continuous authored path. Only the end of
// the whole sequence resets position; the individual garlands never teleport.
export function garlandSequenceMotion(values = {}) {
  const cycles = Math.round(bounded(values.cycles, 1, 8, 5));
  const phase = bounded(values.phase, 0, 1, 0),
    progress = phase * cycles;
  const cycleIndex = Math.min(cycles - 1, Math.floor(progress));
  const cyclePhase = progress - cycleIndex;
  const result = garlandTeachingMotion({ ...values, phase: cyclePhase });
  const end = garlandTeachingMotion({ ...values, phase: 1 });
  result.position.x += cycleIndex * end.position.x;
  result.position.z += cycleIndex * end.position.z;
  if (result.motion.target.garlandSlide) {
    result.motion.target.garlandSlide.reference.x += cycleIndex * end.position.x;
    result.motion.target.garlandSlide.reference.z += cycleIndex * end.position.z;
  }
  return {
    ...result,
    sequence: { cycles, cycleIndex, cyclePhase, phase },
    loopReset: {
      ...result.loopReset,
      acrossSlopeDisplacementM: 8 * cycles,
      interpretation:
        'Steering cycles join continuously along the path. Only the full sequence resets position.',
    },
  };
}
