import * as THREE from 'three';
import { RIDER_REST_TORSO_YAW_DEG } from '/viewer/setupRider.js';
import { traverseTeachingMotion } from './traverseMotion.js';

const rad = THREE.MathUtils.degToRad,
  UP = new THREE.Vector3(0, 1, 0);
// Coordinates are in the existing snow-support frame (+X downhill). The
// sideslip, arcing travel and slowing are authored, not a snow-force solver.
export function powerPendulumMotion(values = {}) {
  const phase = THREE.MathUtils.clamp(Number.isFinite(values.phase) ? values.phase : 0, 0, 1);
  const amount = THREE.MathUtils.clamp(
    Number.isFinite(values.amplitude) ? values.amplitude : 1,
    0,
    1,
  );
  const cycles = Math.round(
    THREE.MathUtils.clamp(Number.isFinite(values.cycles) ? values.cycles : 4, 2, 8),
  );
  const edge = values.edge === 'toe' ? 'toe' : 'heel',
    stance = values.stance === 'goofy' ? 'goofy' : 'regular';
  const slipEnd = 0.08,
    progress = Math.max(0, (phase - slipEnd) / (1 - slipEnd)) * cycles;
  const cycleIndex = Math.min(cycles - 1, Math.floor(progress)),
    u = progress - cycleIndex;
  const leadingEndSign = cycleIndex % 2 === 0 ? 1 : -1;
  const wave = Math.sin(2 * Math.PI * u),
    envelope = Math.sin(Math.PI * u) ** 2;
  const edgePeak = THREE.MathUtils.clamp(
    Number.isFinite(values.edgeAmplitudeDeg) ? values.edgeAmplitudeDeg : 20,
    0,
    40,
  );
  const edgeDeg = edgePeak * (1 - 0.65 * Math.max(0, wave) ** 2 * amount);
  const result = traverseTeachingMotion({
    ...values,
    mode: edge,
    stance,
    phase: 0.5,
    intensity: (0.12 + 0.22 * envelope) * amount,
    edgeAmplitudeDeg: edgeDeg,
  });
  const baseSign = result.travelDirection.z,
    baseHeading = result.headingRad;
  const s = (1 - Math.cos(Math.PI * u)) / 2,
    ds = (Math.PI / 2) * Math.sin(Math.PI * u);
  const drop = 0.6,
    depth = 3 * amount,
    width = 6;
  const arc = Math.PI * s,
    across = (1 - Math.cos(arc)) / 2;
  // A semicircular U in the snow frame. Its entry tangent points downhill;
  // its finish points straight uphill, with zero speed before reversal.
  const dxDs = ((drop * Math.PI) / 2) * Math.sin(arc) + depth * Math.PI * Math.cos(arc);
  const dzDs = ((baseSign * leadingEndSign * width * Math.PI) / 2) * Math.sin(arc);
  const startZ = cycleIndex % 2 === 0 ? -width / 2 : width / 2;
  const z = baseSign * (startZ + leadingEndSign * width * across);
  let x = 1 + drop * (cycleIndex + across) + depth * Math.sin(arc);
  let dx = dxDs * ds,
    dz = dzDs * ds;
  if (phase < slipEnd) {
    const t = phase / slipEnd;
    x = t * t * (3 - 2 * t);
    dx = 6 * t * (1 - t);
    dz = 0;
  }
  const speed = Math.hypot(dx, dz);
  const entry = phase / slipEnd,
    entryEase = entry * entry * (3 - 2 * entry);
  const yaw =
    phase < slipEnd
      ? ((baseSign * Math.PI) / 2) * entryEase * amount
      : baseSign * leadingEndSign * Math.atan2(dxDs, Math.abs(dzDs)) * amount;
  result.headingRad = baseHeading + yaw;
  result.position = { x, y: 0, z };
  result.travelDirection =
    speed > 1e-8 ? { x: dx / speed, y: 0, z: dz / speed } : { x: 0, y: 0, z: 0 };
  // Look along the leading end, then turn through the rider's front toward
  // the next end before reversing. Sideslip travel itself is across the gaze.
  const lookTurn = THREE.MathUtils.clamp((u - 0.8) / 0.2, 0, 1);
  const lookProgress = lookTurn * lookTurn * (3 - 2 * lookTurn);
  const lookAngle = ((leadingEndSign * Math.PI) / 2) * (1 - 2 * lookProgress);
  result.lookDirection = new THREE.Vector3(
    (stance === 'goofy' ? 1 : -1) * Math.cos(lookAngle),
    0,
    Math.sin(lookAngle),
  ).applyAxisAngle(UP, result.headingRad);
  // Keep the accepted body/head coordination clock while the board now
  // follows the deeper track all the way to the uphill fall-line finish.
  const coordinationYaw = phase < slipEnd ? 0 : baseSign * leadingEndSign * rad(32) * wave * amount;
  const coreYaw = 0.22 * coordinationYaw,
    kneeSweepDeg = THREE.MathUtils.radToDeg(coordinationYaw) * 0.3;
  result.motion.pose.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, coreYaw));
  result.motion.pose.multiply(
    new THREE.Quaternion().setFromAxisAngle(
      UP,
      rad((stance === 'goofy' ? 1 : -1) * RIDER_REST_TORSO_YAW_DEG),
    ),
  );
  result.motion.model.pelvisQuaternion.premultiply(
    new THREE.Quaternion().setFromAxisAngle(UP, coreYaw * 0.6),
  );
  result.motion.model.pelvisOffset.z +=
    phase < slipEnd ? 0 : 0.04 * leadingEndSign * envelope * amount;
  result.motion.model.kneePoleYawDeg = kneeSweepDeg;
  const stage =
    phase < slipEnd
      ? 'Sideslip to begin'
      : u < 0.08 || u > 0.92
        ? 'Slow & reverse'
        : u < 0.5
          ? 'Guide leading end downhill'
          : 'Steer uphill to slow';
  result.sequence = { cycles, cycleIndex, cyclePhase: u, phase };
  result.powerPendulum = {
    stage,
    leadingEndSign,
    comparisonPosition: { x: phase < slipEnd ? x : 1 + drop * (cycleIndex + across), y: 0, z },
  };
  result.motion.target = {
    ...result.motion.target,
    rotation: 'lower-body',
    requestedEdgeAmplitudeDeg: edgePeak,
    leadingEndSign,
    coreYawDeg: THREE.MathUtils.radToDeg(coreYaw),
    powerPendulumStage: stage,
    // Direction names the leading-tip cue, not the return half of the knee pulse.
    // It changes only when a completed uphill U reverses nose/tail leadership.
    lowerBodySteeringDirectionSign: leadingEndSign,
    lowerBodySteering: {
      source: 'authored-power-pendulum-core-knee-steering',
      positionMeasured: false,
      ankleCueDeg: 3 * wave * amount,
      kneeCueDeg: kneeSweepDeg,
      hipCueDeg: THREE.MathUtils.radToDeg(coreYaw),
      kneeSweepDeg,
      steeringStrength: Math.abs(wave) * amount,
      cyclePhase: u,
    },
  };
  result.description = `Back-and-forth ${Math.floor(cycleIndex / 2) + 1} of ${Math.ceil(cycles / 2)} · pass ${cycleIndex + 1} of ${cycles} · ${stage} · ${edge} edge throughout.`;
  return result;
}
