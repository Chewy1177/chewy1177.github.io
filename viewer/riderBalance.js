import * as THREE from 'three';

export const BALANCE_COLORS = {
  shoulders: '#67e8f9',
  waist: '#ffbd7a',
  board: '#e7eff8',
  level: '#91a3ba',
  com: '#ffe66d',
};
// Deliberately generic illustration weights, not a fitted anthropometric model.
// Segment midpoints approximate mass centres; equipment mass is excluded.
export const ILLUSTRATIVE_MASS = {
  trunk: 0.43,
  head: 0.07,
  upperArm: 0.03,
  forearm: 0.02,
  hand: 0.01,
  thigh: 0.14,
  shank: 0.035,
  foot: 0.015,
};
export const COM_MODEL = Object.freeze({
  id: 'generic-segment-midpoints-v1',
  system: 'rider-only',
  massModel: 'generic-illustrative-fractions',
  segmentCentres: 'midpoints-with-head-hand-foot-offsets',
  equipmentIncluded: false,
  subjectFitted: false,
  sensorValidated: false,
});
const finite = (p) => p?.isVector3 === true && [p.x, p.y, p.z].every(Number.isFinite);
const midpoint = (a, b) => a.clone().lerp(b, 0.5);

export function segmentCentreOfMass(segments) {
  if (
    !Array.isArray(segments) ||
    !segments.length ||
    segments.some((s) => !s || !finite(s.centre) || !Number.isFinite(s.mass) || s.mass <= 0)
  )
    return null;
  const total = segments.reduce((sum, s) => sum + s.mass, 0);
  if (!Number.isFinite(total) || total <= 0) return null;
  return segments.reduce(
    (sum, s) => sum.addScaledVector(s.centre, s.mass / total),
    new THREE.Vector3(),
  );
}

// Gravity projection, not board-normal projection or centre of pressure.
export function projectComToBoard(com, boardFrame, deckY = 0.03) {
  if (!finite(com)) return null;
  const normal = new THREE.Vector3(0, 1, 0).transformDirection(boardFrame.matrixWorld);
  const origin = boardFrame.localToWorld(new THREE.Vector3(0, deckY, 0));
  const gravity = new THREE.Vector3(0, -1, 0),
    denominator = normal.dot(gravity);
  if (Math.abs(denominator) < 0.15) return null;
  const distance = normal.dot(origin.clone().sub(com)) / denominator;
  if (distance < 0) return null;
  const world = com.clone().addScaledVector(gravity, distance);
  return { world, board: boardFrame.worldToLocal(world.clone()), positionMeasured: false };
}

export function riderBalanceSnapshot(
  rider,
  boardFrame,
  { available = true, groundQuaternion = new THREE.Quaternion() } = {},
) {
  if (!available) return null;
  boardFrame.updateMatrixWorld(true);
  const local = (name, xyz = [0, 0, 0]) =>
    rider.bones[name]?.localToWorld(new THREE.Vector3(...xyz));
  const names = [
    'Hips',
    'Head',
    ...['Left', 'Right'].flatMap((s) =>
      ['Shoulder', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Ankle'].map((n) => s + n),
    ),
  ];
  const points = Object.fromEntries(names.map((n) => [n, local(n)]));
  if (Object.values(points).some((p) => !finite(p))) return null;
  const shoulderCentre = midpoint(points.LeftShoulder, points.RightShoulder);
  const segments = [
    { mass: ILLUSTRATIVE_MASS.trunk, centre: midpoint(points.Hips, shoulderCentre) },
    { mass: ILLUSTRATIVE_MASS.head, centre: local('Head', [0, 0.075, 0]) },
  ];
  for (const side of ['Left', 'Right']) {
    for (const [kind, start, end] of [
      ['upperArm', 'Shoulder', 'Elbow'],
      ['forearm', 'Elbow', 'Wrist'],
      ['thigh', 'Hip', 'Knee'],
      ['shank', 'Knee', 'Ankle'],
    ])
      segments.push({
        mass: ILLUSTRATIVE_MASS[kind],
        centre: midpoint(points[side + start], points[side + end]),
      });
    segments.push(
      { mass: ILLUSTRATIVE_MASS.hand, centre: local(side + 'Wrist', [0, -0.05, 0]) },
      { mass: ILLUSTRATIVE_MASS.foot, centre: local(side + 'Ankle', [0, -0.035, 0.04]) },
    );
  }
  const com = segmentCentreOfMass(segments);
  if (!com) return null;
  const line = (centre, direction, length) => {
    const half = direction
      .clone()
      .normalize()
      .multiplyScalar(length / 2);
    return [centre.clone().sub(half), centre.clone().add(half)];
  };
  const shoulders = line(
    shoulderCentre,
    points.LeftShoulder.clone().sub(points.RightShoulder),
    0.7,
  );
  const waist = line(points.Hips, points.LeftHip.clone().sub(points.RightHip), 0.58);
  const board = [-0.88, 0.88].map((z) => boardFrame.localToWorld(new THREE.Vector3(0, 0.03, z)));
  const level = [-0.92, 0.92].map((z) =>
    new THREE.Vector3(0, 0, z)
      .applyQuaternion(groundQuaternion)
      .add(new THREE.Vector3(0, -0.17, 0)),
  );
  const projection = projectComToBoard(com, boardFrame);
  return {
    shoulders,
    waist,
    board,
    level,
    com,
    projection,
    segments,
    positionMeasured: false,
    source: 'generic-segment-model',
    model: COM_MODEL,
    groundMeasured: false,
  };
}

export function drawRiderBalance(
  ctx,
  frame,
  camera,
  width,
  height,
  { guides = false, com = true, showLabels = true } = {},
) {
  if (!frame) return;
  const scale = height / 205;
  const project = (point) => {
    const p = point.clone().project(camera);
    return { x: ((p.x + 1) * width) / 2, y: ((1 - p.y) * height) / 2 };
  };
  const stroke = (points, color, dashed = false, weight = 2.3) => {
    const p = points.map(project);
    if (p.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y))) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = weight * scale;
    ctx.setLineDash(dashed ? [4 * scale, 4 * scale] : []);
    ctx.beginPath();
    p.forEach((v, i) => (i ? ctx.lineTo(v.x, v.y) : ctx.moveTo(v.x, v.y)));
    ctx.stroke();
  };
  const label = (text, point, color, offset = 0) => {
    const p = project(point);
    ctx.font = `600 ${10 * scale}px system-ui`;
    const x = THREE.MathUtils.clamp(
      p.x + offset,
      3 * scale,
      Math.max(3 * scale, width - ctx.measureText(text).width - 3 * scale),
    );
    const y = THREE.MathUtils.clamp(p.y - 6 * scale, 12 * scale, height - 4 * scale);
    ctx.setLineDash([]);
    ctx.lineWidth = 3 * scale;
    ctx.strokeStyle = '#19263a';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };
  const dot = (point, radius, filled) => {
    const p = project(point);
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius * scale, 0, Math.PI * 2);
    ctx.fillStyle = filled ? BALANCE_COLORS.com : '#19263a';
    ctx.fill();
    ctx.strokeStyle = filled ? '#19263a' : BALANCE_COLORS.com;
    ctx.lineWidth = 1.8 * scale;
    ctx.stroke();
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  if (guides) {
    stroke(frame.level, BALANCE_COLORS.level, true, 1.6);
    stroke(frame.board, BALANCE_COLORS.board, false, 1.8);
    stroke(frame.shoulders, BALANCE_COLORS.shoulders);
    stroke(frame.waist, BALANCE_COLORS.waist);
    if (showLabels) {
      label('Tail', frame.board[0], BALANCE_COLORS.board);
      label('Nose', frame.board[1], BALANCE_COLORS.board);
    }
  }
  if (com) {
    if (frame.projection) {
      stroke([frame.com, frame.projection.world], BALANCE_COLORS.com, true, 1.5);
      const centre = midpoint(...frame.board);
      stroke([centre, frame.projection.world], BALANCE_COLORS.com, false, 3.5);
      dot(frame.projection.world, 3.7, false);
    }
    dot(frame.com, 5, true);
    if (showLabels) {
      label('Model COM', frame.com, BALANCE_COLORS.com, 7 * scale);
    }
  }
  ctx.restore();
}
