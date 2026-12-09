// Authored planar teaching geometry. No recordings, estimator, grading or force model.
export const swivelModes = {
  carve: {
    title: 'Carve · follow the arc',
    amplitude: 0,
    pivot: 0,
    cue: 'The board follows the direction of the drawn path. This is an idealized carving illustration, not a snow-contact simulation.',
  },
  centre: {
    title: 'Centre swivel',
    amplitude: 0.42,
    pivot: 0,
    cue: 'The board turns around its moving centre reference. Both feet move to opposite sides of the body path.',
  },
  front: {
    title: 'Front-foot-biased swivel',
    amplitude: 0.42,
    pivot: 17,
    cue: 'The moving swivel reference shifts toward the front binding. The front foot still moves; the back foot describes a wider sweep.',
  },
  sweep: {
    title: 'Tail sweep · windshield wiper',
    amplitude: 0.9,
    pivot: 23,
    cue: 'A deliberately larger tail sweep makes the contrast visible. This motion alone does not determine a rider’s skill level.',
  },
};
export function swivelPose(time, mode = 'centre', upper = 'follow', options = {}) {
  const settings = swivelModes[mode] || swivelModes.centre;
  const width = Number.isFinite(options.pathHalfWidth) ? options.pathHalfWidth : 55;
  const travel = Number.isFinite(options.travelPerSecond) ? options.travelPerSecond : 45;
  const amount = Number.isFinite(options.amount) ? Math.max(0, Math.min(2, options.amount)) : 1;
  const phase = (time * Math.PI) / 4;
  const bodyReference = { x: 210 + width * Math.sin(phase), y: travel * time };
  const pathHeading = Math.atan2(((width * Math.PI) / 4) * Math.cos(phase), travel);
  const relativeYaw = settings.amplitude * amount * Math.sin(phase * 2);
  const heading = pathHeading + relativeYaw;
  const unit = (a) => ({ x: Math.sin(a), y: Math.cos(a) });
  const u = unit(heading),
    base = unit(pathHeading);
  const reference = {
    x: bodyReference.x + base.x * settings.pivot,
    y: bodyReference.y + base.y * settings.pivot,
  };
  const boardCenter = {
    x: reference.x - u.x * settings.pivot,
    y: reference.y - u.y * settings.pivot,
  };
  const point = (distance) => ({
    x: boardCenter.x + u.x * distance,
    y: boardCenter.y + u.y * distance,
  });
  return {
    bodyReference,
    boardCenter,
    reference,
    front: point(23),
    back: point(-23),
    nose: point(58),
    tail: point(-58),
    heading,
    pathHeading,
    relativeYaw,
    armPulse: upper === 'counter' && settings.amplitude > 0 ? Math.cos(phase * 2) ** 2 : 0,
    shoulderHeading:
      pathHeading + relativeYaw * (upper === 'counter' ? -0.45 : upper === 'follow' ? 1 : 0),
  };
}
