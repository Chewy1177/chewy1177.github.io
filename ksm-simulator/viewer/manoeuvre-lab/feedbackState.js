// Portable authored playback settings. Recording writes source; publishing is separate.
// The static import also puts the JSON in the ordinary asset/import closure.
import bundledFeedbackStates from './feedbackStates.json' with { type: 'json' };
export const FEEDBACK_STATE_SCHEMA = 'TrackkFeedbackStateV1';
export const FEEDBACK_CATALOGUE_SCHEMA = 'TrackkFeedbackStatesV1';
const controls = new Set([
  'mode',
  'render-view',
  'upper',
  'working-edge',
  'toe-preview',
  'toe-open',
  'toe-chest-lean',
  'amount',
  'amplitude',
  'edge',
  'body-open',
  'counter-twist',
  'counter-timing',
  'drill-variant',
  'static-foot-distance',
  'fore-aft-com',
  'knee-range',
  'dolphin-height',
  'dolphin-load',
  'dolphin-knee-delay',
  'zoom',
  'elevation',
  'azimuth',
  'speed',
  'corridor-width',
  'show-corridor',
  'joints',
  'movement-guides',
  'trails',
  'board-flex-enabled',
  'board-bend',
  'board-twist',
]);
const clone = (value) => JSON.parse(JSON.stringify(value));
const validId = (id) => typeof id === 'string' && /^[a-z][a-z0-9-]{0,99}$/.test(id);
function exposed(element) {
  if (['working-edge', 'mode'].includes(element.id)) return true;
  for (let p = element; p; p = p.parentNode) if (p.hidden) return false;
  return true;
}
export function checkFeedbackAsset(asset) {
  if (
    asset?.schema !== FEEDBACK_STATE_SCHEMA ||
    !validId(asset.lessonId) ||
    !['catalogue', 'traverse', 'stance', 'swivel'].includes(asset.renderer) ||
    typeof asset.title !== 'string' ||
    asset.title.length > 200 ||
    !Array.isArray(asset.controls) ||
    !asset.controls.length ||
    typeof asset.collectionVersion !== 'string' ||
    asset.collectionVersion.length > 100 ||
    asset.qualification !== 'authored-feedback-settings' ||
    Object.keys(asset).some(
      (key) =>
        ![
          'schema',
          'lessonId',
          'title',
          'renderer',
          'collectionVersion',
          'qualification',
          'controls',
          'state',
          'recordedAt',
          'revision',
        ].includes(key),
    ) ||
    JSON.stringify(asset).length > 32000
  )
    throw new Error('Unsupported feedback recipe.');
  const seen = new Set();
  for (const item of asset.controls) {
    if (
      !controls.has(item.id) ||
      seen.has(item.id) ||
      Object.keys(item).some((key) => !['id', 'type', 'value'].includes(key)) ||
      !['range', 'number', 'select', 'checkbox'].includes(item.type)
    )
      throw new Error('Unsupported or repeated feedback control.');
    seen.add(item.id);
    if (
      item.type === 'checkbox'
        ? typeof item.value !== 'boolean'
        : typeof item.value !== 'string' ||
          item.value.length > 100 ||
          (item.type !== 'select' && (!item.value.trim() || !Number.isFinite(Number(item.value))))
    )
      throw new Error(`Invalid feedback value: ${item.id}.`);
  }
  if (!asset.controls.some((item) => item.id === 'speed' && Number(item.value) > 0))
    throw new Error('Choose a playback speed above zero before recording feedback.');
  const state = asset.state;
  if (
    !state ||
    typeof state !== 'object' ||
    Array.isArray(state) ||
    Object.keys(state).some(
      (key) => !['unweighting', 'staticFootClose', 'pocketSettings'].includes(key),
    )
  )
    throw new Error('Unsupported feedback state.');
  if (
    state.unweighting !== undefined &&
    !['extension', 'retraction', 'mid-weighting'].includes(state.unweighting)
  )
    throw new Error('Unsupported edge-change coordination.');
  if (state.staticFootClose !== undefined && typeof state.staticFootClose !== 'boolean')
    throw new Error('Invalid foot close-up setting.');
  if (state.pocketSettings) {
    const p = state.pocketSettings;
    if (
      typeof p !== 'object' ||
      Array.isArray(p) ||
      Object.keys(p).some(
        (key) =>
          ![
            'course',
            'movement',
            'referenceId',
            'locked',
            'widthM',
            'carvingPercent',
            'swivelPercent',
            'upper',
          ].includes(key),
      ) ||
      !['l1', 'l2', 'l3', 'l4', 'carving'].includes(p.course) ||
      ![
        'sliding',
        'carve',
        'blend',
        'switch',
        'centre',
        'front',
        'sweep',
        'lower-body',
        'coupled',
        'counter-rotation',
        'fore-aft',
        'inclination',
        'angulation',
      ].includes(p.movement) ||
      typeof p.referenceId !== 'string' ||
      !validId(p.referenceId) ||
      typeof p.locked !== 'boolean' ||
      !['follow', 'quiet', 'counter'].includes(p.upper) ||
      [
        ['widthM', 2, 18],
        ['carvingPercent', 0, 100],
        ['swivelPercent', 0, 200],
      ].some(([key, min, max]) => !Number.isFinite(p[key]) || p[key] < min || p[key] > max)
    )
      throw new Error('Unsupported Pocket Knife settings.');
  }
  return asset;
}

// Only playback controls enter the asset. The playhead, recorded rider data,
// unrelated fields and the development UI's visibility are not part of it.
export function captureFeedbackAsset(doc, context) {
  const values = [];
  for (const id of controls) {
    const e = doc.getElementById(id);
    if (!e || !exposed(e)) continue;
    const type = e.tagName === 'SELECT' ? 'select' : e.type;
    if (
      !['range', 'number', 'select', 'checkbox'].includes(type) ||
      (type === 'select' && !e.value)
    )
      continue;
    values.push({ id, type, value: type === 'checkbox' ? e.checked : String(e.value) });
  }
  return checkFeedbackAsset({
    schema: FEEDBACK_STATE_SCHEMA,
    lessonId: context.lessonId,
    title: context.title,
    renderer: context.renderer,
    collectionVersion: context.collectionVersion,
    qualification: 'authored-feedback-settings',
    controls: values,
    state: clone(context.state ?? {}),
  });
}

export function sameFeedbackSettings(a, b) {
  const ordered = (value) =>
    Array.isArray(value)
      ? value.map(ordered)
      : value && typeof value === 'object'
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, ordered(value[key])]),
          )
        : value;
  const settings = (asset) =>
    ordered([
      asset.lessonId,
      asset.renderer,
      [...asset.controls].sort((x, y) => x.id.localeCompare(y.id)),
      asset.state,
    ]);
  return !!a && !!b && JSON.stringify(settings(a)) === JSON.stringify(settings(b));
}

export function applyFeedbackAsset(doc, asset) {
  checkFeedbackAsset(asset);
  // Preflight everything before the first control event can redraw Monty.
  const changes = asset.controls.map((item) => {
    const e = doc.getElementById(item.id);
    if (!e || (e.tagName === 'SELECT' ? 'select' : e.type) !== item.type)
      throw new Error(`This player does not support ${item.id}.`);
    if (item.type === 'select' && ![...e.options].some((o) => o.value === item.value))
      throw new Error(`Unsupported choice: ${item.id}.`);
    if (
      ['range', 'number'].includes(item.type) &&
      ((e.min !== '' && Number(item.value) < Number(e.min)) ||
        (e.max !== '' && Number(item.value) > Number(e.max)))
    )
      throw new Error(`Out-of-range feedback setting: ${item.id}.`);
    return { e, ...item };
  });
  for (const { e, type, value } of changes) {
    if (type === 'checkbox') e.checked = value;
    else e.value = value;
    // Use the existing controller's handlers, including mirrored speed fields
    // and width/drill side effects; don't build another animation engine.
    const event = typeof e.oninput === 'function' ? 'input' : 'change';
    e.dispatchEvent(new doc.defaultView.Event(event, { bubbles: true }));
  }
  return changes.length;
}

export function checkFeedbackCatalogue(value) {
  if (
    value?.schema !== FEEDBACK_CATALOGUE_SCHEMA ||
    Object.keys(value).some((key) => !['schema', 'records'].includes(key)) ||
    !value.records ||
    typeof value.records !== 'object' ||
    Array.isArray(value.records) ||
    Object.keys(value.records).length > 100 ||
    JSON.stringify(value, null, 2).length > 480000
  )
    throw new Error('Unsupported recorded feedback file.');
  for (const [id, asset] of Object.entries(value.records)) {
    checkFeedbackAsset(asset);
    if (
      id !== asset.lessonId ||
      !Number.isSafeInteger(asset.revision) ||
      asset.revision < 1 ||
      typeof asset.recordedAt !== 'string' ||
      Number.isNaN(Date.parse(asset.recordedAt))
    )
      throw new Error('Invalid recorded animation id or revision.');
  }
  return value;
}

// Public/static consumers take only an explicitly recorded state, never a live draft.
export function recordedFeedbackAsset(id) {
  if (!validId(id)) throw new Error('Invalid animation id.');
  return clone(checkFeedbackCatalogue(bundledFeedbackStates).records[id] ?? null);
}

// Read-only consumers load the same source JSON without the authoring server.
// Browser storage is deliberately absent: there is one recorded source of truth.
export function createFeedbackStateClient(request = fetch) {
  let catalogue = null,
    loadTicket = 0,
    recordGeneration = 0;
  const read = (id) => {
    if (!catalogue) throw new Error('Recorded feedback has not loaded.');
    return clone(catalogue.records[id] ?? null);
  };
  return {
    read,
    async load() {
      const ticket = ++loadTicket,
        generation = recordGeneration;
      let targetUrl = './feedbackStates.json';
      try {
        targetUrl = new URL('./feedbackStates.json', import.meta.url);
      } catch {}
      const response = await request(targetUrl, {
        cache: 'no-store',
      });
      if (!response.ok)
        throw new Error('Could not read feedbackStates.json. Reload the player to retry.');
      const next = clone(checkFeedbackCatalogue(await response.json()));
      if (ticket === loadTicket && generation === recordGeneration) catalogue = next;
      return clone(catalogue);
    },
    async record(draft) {
      checkFeedbackAsset(draft);
      const previous = read(draft.lessonId);
      const response = await request('/api/lab-cloud/feedback-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          asset: draft,
          expectedRevision: previous?.revision ?? 0,
          expectedRecordedAt: previous?.recordedAt ?? null,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) await this.load();
        throw Object.assign(new Error(result.error || 'The source file could not be saved.'), {
          status: response.status,
        });
      }
      const asset = checkFeedbackCatalogue({
        schema: FEEDBACK_CATALOGUE_SCHEMA,
        records: { [draft.lessonId]: result.asset },
      }).records[draft.lessonId];
      if (!sameFeedbackSettings(asset, draft))
        throw new Error('The saved feedback did not match the requested settings.');
      recordGeneration++;
      catalogue.records[draft.lessonId] = clone(asset);
      return clone(asset);
    },
  };
}
