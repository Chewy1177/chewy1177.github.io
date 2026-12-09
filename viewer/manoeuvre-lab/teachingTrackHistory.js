// Render-only authored track history. Never reads or changes recordings.
export function teachingTrackThroughPhase(rows, current) {
  return [...rows.filter((row) => row.phase < current.phase), current];
}

export function createTeachingTrackHistory({ maxSamples = 2048, minDistanceM = 0.025 } = {}) {
  let samples = [],
    notches = [],
    furthestPhase = -1,
    mode = null;
  const limit = Math.max(4, Math.floor(Number.isFinite(maxSamples) ? maxSamples : 2048));
  const spacing = Math.max(0, Number.isFinite(minDistanceM) ? minDistanceM : 0.025);
  const point = (value) => ({ x: value.x, y: value.y, z: value.z });
  return {
    get samples() {
      return samples;
    },
    get notches() {
      return notches;
    },
    add({
      phase,
      mode: nextMode,
      centre,
      left,
      right,
      activeEdge = null,
      boardRollDeg = 0,
      cutWeight = 0,
      engagedNose = null,
      engagedTail = null,
      notches: candidates = [],
      currentPassOnly = false,
    }) {
      if (
        ![phase, ...[centre, left, right].flatMap((p) => [p?.x, p?.y, p?.z])].every(Number.isFinite)
      )
        return false;
      const reset = nextMode !== mode || (currentPassOnly && phase < furthestPhase - 1e-9);
      if (reset) {
        samples = [];
        notches = [];
        furthestPhase = -1;
      }
      mode = nextMode;
      let notchChanged = false;
      for (const notch of candidates) {
        if (
          !Number.isFinite(notch.phase) ||
          notch.phase > phase ||
          notches.some((n) => n.id === notch.id)
        )
          continue;
        if (
          ![notch.centre, notch.left, notch.right].every((p) =>
            [p?.x, p?.y, p?.z].every(Number.isFinite),
          )
        )
          continue;
        notches.push({
          ...notch,
          centre: point(notch.centre),
          left: point(notch.left),
          right: point(notch.right),
        });
        notchChanged = true;
      }
      // Most lessons retain earlier passes. Sideslip opts into fresh snow on
      // rewind/replay so its previous scrape and stop notches cannot lie ahead.
      if (phase <= furthestPhase) return notchChanged;
      furthestPhase = phase;
      const last = samples.at(-1)?.centre;
      if (last && Math.hypot(centre.x - last.x, centre.y - last.y, centre.z - last.z) <= spacing)
        return reset || notchChanged;
      const item = { centre: point(centre), left: point(left), right: point(right) };
      Object.defineProperty(item, '_trackMeta', {
        value: {
          activeEdge,
          boardRollDeg,
          cutWeight,
          engagedNose: engagedNose ? point(engagedNose) : null,
          engagedTail: engagedTail ? point(engagedTail) : null,
        },
        enumerable: false,
      });
      samples.push(item);
      // Thin the display samples together, retaining the beginning and end
      // rather than erasing where the rider came from. Bounded for phones.
      if (samples.length > limit)
        samples = samples.filter((_, i) => i % 2 === 0 || i === samples.length - 1);
      return true;
    },
  };
}
