import * as THREE from 'three';

const taper = (value) => {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const plain = (p) => ({ x: p.x, y: 0.009, z: p.z });
const up = new THREE.Vector3(0, 1, 0);

// Render geometry only. The supplied footprint remains the corridor witness;
// a narrow authored edge cut must never redefine a course's metre width.
export function snowTrackRow(result, halfWidthM, footprint) {
  const target = result.motion.target,
    yaw = new THREE.Quaternion().setFromAxisAngle(up, result.headingRad);
  const project = (x, z = 0) =>
    new THREE.Vector3(x, 0, z)
      .applyQuaternion(result.motion.board)
      .add(result.motion.boardPosition)
      .applyQuaternion(yaw)
      .add(new THREE.Vector3(result.position.x, result.position.y, result.position.z));
  const activePivotSign =
    Math.abs(result.motion.pivot?.x ?? 0) > 1e-4
      ? Math.sign(result.motion.pivot.x)
      : target.boardRollDeg < -0.5
        ? -1
        : target.boardRollDeg > 0.5
          ? 1
          : 0;
  const engagedNose = plain(project(activePivotSign * halfWidthM, 0.59));
  const engagedTail = plain(project(activePivotSign * halfWidthM, -0.59));
  const row = {
    phase: target.phase,
    centre: { ...result.position, y: 0.009 },
    left: footprint[0],
    right: footprint[1],
    engagedNose,
    engagedTail,
    semantic: target.slidingTrackHalfLengthM ? 'sliding-board-footprint' : 'mid-board-footprint',
    cutWeight: 0,
    measured: false,
    notches: [],
    activeEdge:
      result.activeEdge ??
      (target.boardRollDeg < -0.5
        ? 'heel'
        : target.boardRollDeg > 0.5
          ? 'toe'
          : (target.edge ?? 'flat')),
    boardRollDeg: target.boardRollDeg ?? 0,
    slipYawDeg: target.boardPathYawDifferenceDeg ?? 0,
  };
  if (result.drill) {
    row.airborne = result.drill.airborne === true;
    row.liftM = result.drill.liftM ?? 0;
  }
  if (result.drill?.code === 'B32') row.currentPassOnly = true;
  const stops =
    target.family === 'sideslip' ? (target.sideslipStops ?? []) : (result.drill?.stopLines ?? []);
  row.notches = stops.map((stop) => {
    const axis = new THREE.Vector3(Math.sin(stop.headingRad), 0, Math.cos(stop.headingRad));
    const c = new THREE.Vector3(stop.centre.x, 0, stop.centre.z);
    return {
      id: stop.id ?? `sideslip-stop-${stop.phase}`,
      phase: stop.phase,
      centre: plain(c),
      left: plain(c.clone().addScaledVector(axis, -0.88)),
      right: plain(c.clone().addScaledVector(axis, 0.88)),
      depthM: 0.012,
      widthM: 0.07,
      source: 'authored-visual-snow-furrow',
      measured: false,
    };
  });
  if (target.family === 'sideslip') {
    const centre = project(0),
      normal = new THREE.Vector3(0, 0, 1),
      offsets = [];
    for (const x of [-halfWidthM, halfWidthM])
      for (const z of [-0.88, 0.88]) offsets.push(project(x, z).sub(centre).dot(normal));
    row.centre = plain(centre);
    row.left = plain(centre.clone().addScaledVector(normal, Math.min(...offsets)));
    row.right = plain(centre.clone().addScaledVector(normal, Math.max(...offsets)));
    row.semantic = 'sideways-board-scrape';
    return row;
  }
  const carveMix = THREE.MathUtils.clamp(1 - (target.slidingAmount ?? 1), 0, 1);
  if (!['carve', 'blend'].includes(target.turnStyle) && carveMix <= 0) return row;
  const peakRoll = Math.max(
    Math.abs(target.edgeAmplitudeDeg ?? 0),
    Math.abs(target.boardRollDeg ?? 0),
    4,
  );
  const engagement = THREE.MathUtils.clamp(Math.abs(target.boardRollDeg ?? 0) / peakRoll, 0, 1);
  const alignment = 1 - taper(Math.abs(target.boardPathYawDifferenceDeg ?? 0) / 4);
  // Width follows the authored sideways steering, including the brief aligned
  // flat transfer. Dropping the edge alone must not inflate a full-width patch.
  const weight = target.turnStyle === 'carve' ? 1 : carveMix > 0 ? carveMix : alignment;
  const baseCentre = new THREE.Vector3(result.position.x, result.position.y, result.position.z);
  const centre = baseCentre.lerp(
    project(Math.sign(result.motion.pivot.x) * halfWidthM),
    engagement,
  );
  // Ease the edge projection through the board centre only near flat base.
  // A hard +/-halfWidth switch would teleport the thin line at edge changes.
  const travel = result.travelDirection,
    speed = Math.hypot(travel?.x ?? 0, travel?.z ?? 0);
  const normal =
    speed > 1e-8
      ? new THREE.Vector3(travel.z / speed, 0, -travel.x / speed)
      : new THREE.Vector3(Math.cos(result.headingRad), 0, -Math.sin(result.headingRad));
  const scrapeCentre = new THREE.Vector3(
    (footprint[0].x + footprint[1].x) / 2,
    0,
    (footprint[0].z + footprint[1].z) / 2,
  );
  const ribbonCentre = scrapeCentre.lerp(centre, weight);
  const scrapeHalf =
    Math.hypot(footprint[1].x - footprint[0].x, footprint[1].z - footprint[0].z) / 2;
  const width = THREE.MathUtils.lerp(scrapeHalf, 0.01, weight);
  // One coherent cross-section avoids skewed strips or an outer grey bulge
  // as the edge-cut blends into the broader authored sliding footprint.
  row.left = plain(ribbonCentre.clone().addScaledVector(normal, -width));
  row.right = plain(ribbonCentre.clone().addScaledVector(normal, width));
  row.centre = { x: (row.left.x + row.right.x) / 2, y: 0.009, z: (row.left.z + row.right.z) / 2 };
  row.cutWeight = weight;
  row.semantic = target.turnStyle === 'carve' ? 'engaged-edge-cut' : 'blended-scrape-to-edge-cut';
  return row;
}

// A shallow V with raised light rims and a darker bed. This owned overlay is
// authored illustration; it does not deform recorded terrain or solve snow.
export function stopFurrowStrip(notch) {
  const a = new THREE.Vector3(notch.left.x, 0, notch.left.z),
    b = new THREE.Vector3(notch.right.x, 0, notch.right.z);
  const across = b.clone().sub(a).normalize(),
    forward = new THREE.Vector3(across.z, 0, -across.x);
  const sections = [
    [-notch.widthM / 2, 0.009, 0.76],
    [0, 0.009 - notch.depthM, 0.4],
    [notch.widthM / 2, 0.009, 0.84],
  ];
  const positions = [],
    colors = [];
  const at = (end, section) => {
    const p = end.clone().addScaledVector(forward, section[0]);
    p.y = section[1];
    return p;
  };
  for (let i = 0; i < 2; i++)
    for (const [end, index] of [
      [a, i],
      [b, i],
      [a, i + 1],
      [b, i],
      [b, i + 1],
      [a, i + 1],
    ]) {
      positions.push(...at(end, sections[index]).toArray());
      const c = sections[index][2];
      colors.push(c * 0.91, c * 0.97, c);
    }
  return { positions, colors, source: 'authored-visual-snow-furrow', measured: false };
}
