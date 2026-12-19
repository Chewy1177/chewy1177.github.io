import { viewerFetch as fetch, viewerUrl } from './viewerRuntime.js';

// Canonical modeled rest shared by feedback scenes, replay and local storage.
// Geometry is authored; these offsets do not calibrate or measure a rider.
export const RIDER_NEUTRAL_ARM_SPREAD_DEG = 15;
export function defaultRiderPosture() {
  const zero = () => ({ x: 0, y: 0, z: 0 });
  return {
    version: 2,
    axes: zero(),
    natural: false,
    arms: {
      left: { ...zero(), z: RIDER_NEUTRAL_ARM_SPREAD_DEG },
      right: { ...zero(), z: -RIDER_NEUTRAL_ARM_SPREAD_DEG },
    },
  };
}

export function validStanceDefault(value) {
  if (
    value?.hipShiftCm !== undefined &&
    (!Number.isFinite(value.hipShiftCm) || Math.abs(value.hipShiftCm) > 15)
  )
    return false;
  const axes = (a) =>
    ['x', 'y', 'z'].every(
      (k) => Number.isFinite(a?.[k]) && Math.abs(a[k]) <= (k === 'y' ? 90 : 60),
    );
  const rotation = value?.riderRotation;
  const joints = value?.joints;
  const names = [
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
  if (
    joints !== undefined &&
    (!joints ||
      Array.isArray(joints) ||
      typeof joints !== 'object' ||
      !Object.entries(joints).every(([name, a]) => names.includes(name) && axes(a)))
  )
    return false;
  return (
    (value?.head === undefined || axes(value.head)) &&
    (rotation === undefined || (Number.isFinite(rotation) && Math.abs(rotation) <= 90)) &&
    value &&
    [1, 2].includes(value.version) &&
    typeof value.natural === 'boolean' &&
    axes(value.axes) &&
    (value.version === 1 || ['left', 'right'].every((side) => axes(value.arms?.[side])))
  );
}
export function createStancePersistence(request = fetch) {
  const url = (c) =>
    '/api/rider-stance?' + new URLSearchParams({ id: c.sessionId, run: c.runId, stance: c.stance });
  async function send(c, options) {
    const response = await request(url(c), options);
    if (!response.ok) throw new Error('Default pose storage unavailable');
    return (await response.json()).value;
  }
  return {
    load: (c) => send(c),
    save: (c, value) =>
      send(c, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value }),
      }),
    async saveShared(c, value) {
      if (globalThis.document?.documentElement?.dataset.demoOwner !== 'true')
        throw new Error('Owner access required');
      // One narrowly scoped local-owner endpoint. The server independently checks
      // loopback, Host, Origin and payload; public demo mutation stays disabled.
      const response = await globalThis.fetch(
        viewerUrl(
          '/api/shared-stance?' +
            new URLSearchParams({ id: c.sessionId, run: c.runId, stance: c.stance }),
        ),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value }),
        },
      );
      if (!response.ok) throw new Error('Shared posture save failed');
      const saved = await response.json(),
        readback = await send(c);
      if (
        JSON.stringify(saved.value) !== JSON.stringify(value) ||
        JSON.stringify(readback) !== JSON.stringify(value)
      )
        throw new Error('Shared posture readback failed');
      return saved.value;
    },
  };
}

// A saved default is evidence of the user's previous stance choice. Do not
// silently switch an unconfirmed recording to Regular merely to form a key.
export async function resolveDefaultStance(
  context,
  recordedStance,
  request = fetch,
  storage = localStorage,
) {
  if (['regular', 'goofy'].includes(recordedStance)) return recordedStance;
  try {
    const response = await request(
      '/api/rider-stance?' +
        new URLSearchParams({ id: context.sessionId, run: context.runId, stance: 'auto' }),
    );
    if (response.ok) {
      const saved = await response.json();
      if (validStanceDefault(saved.value) && ['regular', 'goofy'].includes(saved.stance))
        return saved.stance;
    }
  } catch {
    /* retain compatible browser defaults when server storage is unavailable */
  }
  try {
    const matches = ['regular', 'goofy'].filter((stance) =>
      validStanceDefault(
        JSON.parse(
          storage.getItem(
            'trackk.rider-stance.v1:' + JSON.stringify([context.sessionId, context.runId, stance]),
          ) ?? 'null',
        ),
      ),
    );
    if (matches.length === 1) return matches[0];
  } catch {
    /* invalid browser data cannot confirm a stance */
  }
  return null;
}
