import {
  renderSeriesBDrillAbstract,
  createSeriesBDrillDecorations,
  fitSeriesBBoardSupport,
} from './seriesBDrillView.js';
import {
  isPocketApp,
  mountPocketApp,
  pocketCameraZoom,
  POCKET_APP_MOVEMENTS,
  pocketAppSettings,
  pocketAppBoardFlex,
} from './pocketApp.js';
import {
  mountBoardFlexControls,
  readBoardFlexControls,
  boardFlexForMotion,
  showBoardFlexReceipt,
} from './teachingBoardFlex.js';
import {
  casiLessons,
  lessonById,
  CASI_COLLECTION_VERSION,
  corridorReferenceById,
  corridorPolicyForLesson,
  clampCorridorWidth,
  POCKET_KNIFE_ID,
  POCKET_MOVEMENTS,
  resolvePocketSettings,
  pocketKnifeLesson,
} from './casiLessons.js';
import {
  casiLessonMotion,
  fitTeachingCorridor,
  pocketKnifeMotion,
  completeTeachingTrack,
  teachingSnowTrackRow,
} from './researchLessonMotion.js';
import { teachingTrackThroughPhase } from './teachingTrackHistory.js';
import { createTraverseScene } from './traverseScene3d.js';
import { ensureTeachingBoardSource } from './teachingBoardSource.js';
import {
  createAbstractTeachingView,
  lessonTeachingSnapshot,
  sampleAbstractPath,
  abstractTeachingKind,
} from './abstractTeachingView.js';
import {
  applyKsmAutoTuneToBoardFlex,
  applyKsmAutoTuneToMotion,
  feedbackDefault,
  pocketFeedbackDefault,
  applyFeedbackControls,
  updateFeedbackNotch,
  mountStudentFeedbackLayout,
} from './feedbackDefaults.js';
import { computePhaseTickMarkers, describeLiveTurnPhase } from './pocketCoachConfig.js';
import {
  computeSlopeSideDurationScale,
  computeSlopeSideRunCycles,
  DEFAULT_SLOPE_SIDE_TURNS,
} from './pocketSlopeSideCam.js';
import { seriesBLessons, seriesBLessonById, SERIES_B_VERSION } from './seriesBLessons.js';
import {
  captureFeedbackAsset,
  applyFeedbackAsset,
  createFeedbackStateClient,
  sameFeedbackSettings,
} from './feedbackState.js';
const $ = (id) => document.getElementById(id);
const catalogueLessonById = (id) => seriesBLessonById(id) ?? lessonById(id);
const abstractView = createAbstractTeachingView($('steering-abstract-view'), {
  renderDrill: renderSeriesBDrillAbstract,
});
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let initialUrl;
try {
  initialUrl = new URL(location.href, 'http://127.0.0.1/');
} catch {
  initialUrl = new URL('http://127.0.0.1/');
}
const pocketAppMode = isPocketApp(initialUrl);
const formatTabStamp = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const tabStamp = initialUrl.searchParams.get('stamp') || formatTabStamp();
let pocketSettings = resolvePocketSettings({
  course: 'l3',
  movement: 'sliding',
  referenceId: 'l3-short',
  locked: !pocketAppMode,
});
let pocketLockPreferred = !pocketAppMode;
let lesson =
  pocketAppMode ||
  initialUrl.searchParams.get('tool') === POCKET_KNIFE_ID ||
  initialUrl.searchParams.get('lesson') === POCKET_KNIFE_ID
    ? pocketKnifeLesson(pocketSettings)
    : (catalogueLessonById(initialUrl.searchParams.get('lesson')) ?? casiLessons[0]);
let phase = 0,
  playing = pocketAppMode || !reduced,
  visible = true,
  scene = null,
  raf = null,
  last = null,
  error = '',
  sceneError = '',
  disposed = false,
  suspended = false;
let boardSource = null;
let staticScenes = null,
  staticFootClose = false,
  staticCameraBeforeClose = null;
function disposeStaticScenes() {
  if (staticScenes) {
    for (const s of Object.values(staticScenes)) s.dispose();
    staticScenes = null;
  }
}
function ensureStaticScenes() {
  if (!staticScenes && scene)
    staticScenes = {
      heel: createTraverseScene($('static-heel-scene')),
      toe: createTraverseScene($('static-toe-scene')),
    };
}

let corridorCache = null,
  completeTrackCache = null;
let abstractPathCache = null;
const currentFeedbackDefault = () =>
  lesson.pocketKnife
    ? pocketFeedbackDefault(pocketSettings)
    : feedbackDefault(lesson.id, lesson.edgeChoices ? $('working-edge').value : undefined);
let pocketSpeedInitialized = false;
function applyFeedbackControlsForCurrentMode({ resetSpeed = false } = {}) {
  const prevSpeed =
    pocketAppMode && pocketSpeedInitialized && !resetSpeed ? Number($('speed').value) : 1;
  applyFeedbackControls(document, currentFeedbackDefault());
  if (pocketAppMode) {
    const nextSpeed = Number.isFinite(prevSpeed) && prevSpeed > 0 ? prevSpeed : 1;
    $('speed').value = String(nextSpeed);
    $('speed-side').value = String(nextSpeed);
    pocketSpeedInitialized = true;
  }
}
mountBoardFlexControls(document);
function applyMemorizedCustomerState() {
  if (lesson.pocketKnife && (pocketAppMode || studentLayout?.isStudentLayout?.())) {
    pocketLockPreferred = false;
    corridorFullRange = true;
    pocketSettings = resolvePocketSettings(
      pocketAppMode
        ? pocketAppSettings({ ...pocketSettings, locked: false })
        : { ...pocketSettings, locked: false },
    );
    lesson = pocketKnifeLesson(pocketSettings);
  }
  applyFeedbackControlsForCurrentMode();
  if (!lesson.pocketKnife && Number.isFinite(lesson.corridorDefaultM)) {
    configureCorridor(currentFeedbackDefault()?.corridorWidthM ?? lesson.corridorDefaultM);
  }
  if (lesson.unweightingChoices) {
    if (lesson.pocketKnife) pocketUnweighting = 'extension';
    else shortUnweighting = 'extension';
  }
  const rec =
    (feedbackStatesReady ? feedbackStates.read(lesson.id) : null) ??
    studentLayout?.getRecordedState?.(lesson.id);
  if (rec && !lesson.studioUrl) {
    if (lesson.unweightingChoices && rec.state?.unweighting) {
      if (lesson.pocketKnife) pocketUnweighting = rec.state.unweighting;
      else shortUnweighting = rec.state.unweighting;
    }
    if (Array.isArray(rec.controls)) {
      for (const ctrl of rec.controls) {
        if (lesson.pocketKnife && ctrl.id === 'pocket-lock') continue;
        if (pocketAppMode && (ctrl.id === 'speed' || ctrl.id === 'speed-side')) continue;
        const el = $(ctrl.id);
        if (!el) continue;
        if (ctrl.type === 'checkbox') el.checked = Boolean(ctrl.checked);
        else if (ctrl.value !== undefined) el.value = String(ctrl.value);
      }
    }
    if (Number.isFinite(lesson.corridorDefaultM)) {
      configureCorridor(Number($('corridor-width').value));
    }
  }
  if (lesson.pocketKnife) {
    refreshPocketControls();
    configureCorridor(pocketSettings.widthM);
  }
  configureMovementAmount();
  corridorCache = completeTrackCache = abstractPathCache = null;
}
const studentLayout = mountStudentFeedbackLayout(document, {
  lessons: [
    ...casiLessons.map((item) => ({ id: item.id, title: item.title, isPocketKnife: false })),
    {
      id: POCKET_KNIFE_ID,
      title: pocketKnifeLesson(pocketSettings).title,
      isPocketKnife: true,
    },
  ],
  onSelectLesson(id) {
    selectLesson(id);
  },
  onRestoreMemorized() {
    applyMemorizedCustomerState();
    draw();
  },
  onToggleKsm() {
    corridorCache = completeTrackCache = abstractPathCache = null;
    draw();
  },
  onToggleLayout(isStudent) {
    if (isStudent) applyMemorizedCustomerState();
    corridorCache = completeTrackCache = abstractPathCache = null;
    draw();
  },
});
const motionBoardFlex = () =>
  $('board-bend') ? readBoardFlexControls(document) : pocketAppBoardFlex(currentFeedbackDefault());
const corridorChoices = new Map();
let corridorFullRange = pocketAppMode,
  corridorZoomRange = null;
let shortUnweighting = lessonById('movement-short-radius').edgeChange ?? 'extension';
let pocketUnweighting = 'extension';
const studio = $('reused-studio');
const feedbackStates = createFeedbackStateClient();
let feedbackStateError = '',
  feedbackStateLesson = '',
  feedbackStatesReady = false,
  feedbackRecordBusy = false,
  loadedFeedbackStudio = null;
const boundFeedbackStudios = new WeakSet();
const feedbackConflicts = new Set();
const feedbackChannel =
  typeof BroadcastChannel === 'function' ? new BroadcastChannel('trackk.feedback-state') : null;
async function refreshRecordedSource() {
  if (feedbackRecordBusy || !feedbackStatesReady) return;
  const id = lesson.id,
    previous = feedbackStatesReady ? feedbackStates.read(id) : null;
  try {
    await feedbackStates.load();
    feedbackStatesReady = true;
    const saved = feedbackStates.read(id);
    if (
      id === lesson.id &&
      saved &&
      (saved.revision !== previous?.revision || saved.recordedAt !== previous?.recordedAt)
    ) {
      let matches = false;
      try {
        matches = sameFeedbackSettings(saved, feedbackDraft());
      } catch {}
      if (!matches) feedbackConflicts.add(id);
    }
  } catch (e) {
    feedbackStateError = e.message;
    feedbackStatesReady = false;
  }
  refreshFeedbackState();
}
if (feedbackChannel) feedbackChannel.onmessage = refreshRecordedSource;
function feedbackSurface() {
  if (!lesson.studioUrl) return { doc: document, renderer: 'catalogue' };
  const doc = studio.contentDocument;
  const expected = new URL('./' + lesson.studioUrl, location.href);
  expected.searchParams.set('feedbackDefault', '1');
  if (
    !doc ||
    doc !== loadedFeedbackStudio ||
    doc.readyState !== 'complete' ||
    doc.URL !== expected.href ||
    !doc.getElementById('speed')
  )
    throw new Error('Wait for the animation to finish loading.');
  return { doc, renderer: lesson.studioUrl.split('.')[0] };
}
function feedbackDraft() {
  const surface = feedbackSurface(),
    state = {};
  if (!lesson.studioUrl) {
    if (lesson.unweightingChoices)
      state.unweighting = lesson.pocketKnife ? pocketUnweighting : shortUnweighting;
    if (lesson.family === 'static-edging') state.staticFootClose = staticFootClose;
    if (lesson.pocketKnife)
      state.pocketSettings = Object.fromEntries(
        [
          'course',
          'movement',
          'referenceId',
          'locked',
          'widthM',
          'carvingPercent',
          'swivelPercent',
          'upper',
        ].map((key) => [key, pocketSettings[key]]),
      );
  }
  return captureFeedbackAsset(surface.doc, {
    lessonId: lesson.id,
    title: lesson.title,
    renderer: surface.renderer,
    collectionVersion: lesson.series === 'B' ? SERIES_B_VERSION : CASI_COLLECTION_VERSION,
    state,
  });
}
function refreshFeedbackState() {
  if (feedbackStateLesson !== lesson.id) {
    feedbackStateError = '';
    feedbackStateLesson = lesson.id;
  }
  const button = $('feedback-record-button'),
    restore = $('feedback-restore-button'),
    status = $('feedback-state-readout');
  try {
    if (!feedbackStatesReady)
      throw new Error('Recorded feedback is unavailable. Reload the player to retry.');
    const saved = feedbackStates.read(lesson.id),
      surface = feedbackSurface();
    if (!saved) feedbackConflicts.delete(lesson.id);
    if (lesson.pending || (!lesson.studioUrl && error))
      throw new Error(error || 'This animation is not ready to record.');
    let matches = false;
    try {
      matches = !!saved && sameFeedbackSettings(saved, feedbackDraft());
    } catch {
      /* A zero-speed draft can still restore its recorded loop. */
    }
    button.textContent = feedbackRecordBusy ? 'Recording…' : 'Record feedback state';
    button.disabled = feedbackRecordBusy || matches || feedbackConflicts.has(lesson.id);
    restore.disabled = feedbackRecordBusy;
    restore.textContent = saved ? 'Restore recorded' : 'Reset to start';
    status.textContent =
      feedbackStateError ||
      (feedbackRecordBusy
        ? 'Saving to source…'
        : matches
          ? `Recorded v${saved.revision} · saved in source`
          : feedbackConflicts.has(lesson.id)
            ? `New recorded v${saved?.revision} · restore before recording`
            : saved
              ? `Draft differs · recorded v${saved.revision} kept`
              : 'Not recorded for feedback');
    status.title = saved
      ? `Recorded ${saved.recordedAt}. Saved in ui/feedbackStates.json; include that file in your commit.`
      : 'Tune the animation, then record the state you want to use for feedback.';
    document.body.dataset.feedbackState = feedbackRecordBusy
      ? 'saving'
      : matches
        ? 'recorded'
        : saved
          ? 'edited'
          : 'unrecorded';
    surface.doc.body.dataset.recordedFeedbackAmount =
      saved?.controls.find((control) => control.id === 'amount')?.value ?? '';
    if (lesson.studioUrl && !boundFeedbackStudios.has(surface.doc)) {
      boundFeedbackStudios.add(surface.doc);
      for (const event of ['input', 'change', 'click'])
        surface.doc.addEventListener(event, () => {
          feedbackStateError = '';
          refreshFeedbackState();
        });
    }
  } catch (e) {
    button.disabled = restore.disabled = true;
    status.textContent = feedbackStateError || e.message;
    document.body.dataset.feedbackState = 'unavailable';
  }
}
function restoreRecordedFeedback() {
  const asset = feedbackStates.read(lesson.id);
  if (!asset) {
    resetStartingFeedback();
    return;
  }
  feedbackStateError = '';
  if (!lesson.studioUrl) {
    if (lesson.pocketKnife && asset.state.pocketSettings) updatePocket(asset.state.pocketSettings);
    if (lesson.unweightingChoices && asset.state.unweighting) {
      if (lesson.pocketKnife) pocketUnweighting = asset.state.unweighting;
      else shortUnweighting = asset.state.unweighting;
      configureMovementAmount();
    }
    if (lesson.family === 'static-edging') {
      staticCameraBeforeClose =
        asset.state.staticFootClose && !staticFootClose
          ? Object.fromEntries(['zoom', 'elevation', 'azimuth'].map((id) => [id, $(id).value]))
          : staticCameraBeforeClose;
      staticFootClose = asset.state.staticFootClose === true;
      if (!staticFootClose) staticCameraBeforeClose = null;
      $('static-foot-close').setAttribute('aria-pressed', String(staticFootClose));
    }
  }
  const surface = feedbackSurface();
  applyFeedbackAsset(surface.doc, asset);
  feedbackConflicts.delete(lesson.id);
  if (lesson.studioUrl) {
    surface.doc.getElementById('restart').click();
    const play = surface.doc.getElementById('play');
    if ((play.getAttribute('aria-pressed') === 'true') !== !reduced) play.click();
  } else {
    if (Number.isFinite(lesson.corridorDefaultM))
      configureCorridor(Number($('corridor-width').value));
    try {
      const url = new URL(location.href, 'http://127.0.0.1/');
      if (lesson.edgeChoices) url.searchParams.set('edge', $('working-edge').value);
      history.replaceState(null, '', url);
    } catch {}
    corridorCache = completeTrackCache = abstractPathCache = null;
    phase = 0;
    playing = pocketAppMode || !reduced;
    start();
  }
  refreshFeedbackState();
}
// Display order is independent of historical movement numbers and width policies.
const entries = [pocketKnifeLesson(pocketSettings), ...casiLessons, ...seriesBLessons],
  count = entries.length;
const entryIndex = (id) => entries.findIndex((row) => row.id === id);
const entryNumber = (id) =>
  entries[entryIndex(id)]?.catalogueLabel ?? String(entryIndex(id) + 1).padStart(2, '0');
for (const movement of POCKET_MOVEMENTS.filter(
  (row) => !pocketAppMode || POCKET_APP_MOVEMENTS.includes(row.id),
)) {
  const option = document.createElement('option');
  option.value = movement.id;
  option.textContent = movement.title;
  $('pocket-movement').append(option);
}
function corridorAllowedRange() {
  return lesson.pocketKnife
    ? pocketSettings.locked
      ? pocketSettings.referenceRange
      : [2, 18]
    : corridorPolicyForLesson(lesson).range;
}
function configureCorridor(requestedWidth) {
  const pocket = lesson.pocketKnife === true;
  const policy = pocket
    ? { range: [2, 18], references: pocketSettings.references }
    : corridorPolicyForLesson(lesson);
  if (!policy) return;
  const oldReference = $('corridor-reference').value;
  $('corridor-reference').replaceChildren();
  for (const reference of policy.references) {
    const option = document.createElement('option');
    option.value = reference.id;
    option.textContent = `${reference.label} · ${reference.minM === reference.maxM ? reference.minM : reference.minM + '–' + reference.maxM} m`;
    $('corridor-reference').append(option);
  }
  if (!policy.references.length) {
    const option = document.createElement('option');
    option.value = 'custom';
    option.textContent = 'Custom · no published course width';
    $('corridor-reference').append(option);
  }
  const wanted = pocket
    ? pocketSettings.referenceId
    : (corridorChoices.get(lesson.id)?.referenceId ?? oldReference ?? lesson.corridorReferenceId);
  $('corridor-reference').value = policy.references.some((row) => row.id === wanted)
    ? wanted
    : lesson.corridorReferenceId;
  if (!$('corridor-reference').value) $('corridor-reference').selectedIndex = 0;
  const allowedRange = corridorAllowedRange();
  const width = clampCorridorWidth(
    pocket ? pocketSettings.widthM : (requestedWidth ?? Number($('corridor-width').value)),
    allowedRange,
  );
  let sliderRange = allowedRange;
  if (pocket && !pocketSettings.locked && !corridorFullRange) {
    // Keep the current window while dragging, including its endpoints.
    if (!corridorZoomRange || width < corridorZoomRange[0] || width > corridorZoomRange[1])
      corridorZoomRange = width <= 5 ? [2, 5] : width <= 10 ? [5, 10] : [10, 18];
    sliderRange = corridorZoomRange;
  }
  const fixed = allowedRange[0] === allowedRange[1];
  $('corridor-width').min = sliderRange[0];
  $('corridor-width').max = sliderRange[1];
  $('corridor-width').value = width;
  $('corridor-width').disabled = fixed;
  $('corridor-width').setAttribute('aria-valuemin', sliderRange[0]);
  $('corridor-width').setAttribute('aria-valuemax', sliderRange[1]);
  $('corridor-exact').min = allowedRange[0];
  $('corridor-exact').max = allowedRange[1];
  $('corridor-exact').disabled = fixed;
  $('corridor-scale-toggle').hidden = !pocket || pocketSettings.locked;
  $('corridor-scale-toggle').textContent = corridorFullRange ? 'Fine scale' : 'Full range';
  $('corridor-scale-toggle').setAttribute('aria-pressed', String(corridorFullRange));
  $('corridor-scale-readout').textContent =
    `${fixed ? 'Fixed width' : pocket && pocketSettings.locked ? 'Course scale' : pocket && !corridorFullRange ? 'Fine scale' : 'Slider scale'} · ${sliderRange[0] === sliderRange[1] ? sliderRange[0] : sliderRange.join('–')} m`;
  $('corridor-notches').replaceChildren();
  $('corridor-notch-labels').replaceChildren();
  const notches = [...new Set(policy.references.flatMap((row) => [row.minM, row.maxM]))]
    .filter((value) => value >= policy.range[0] && value <= policy.range[1])
    .sort((a, b) => a - b);
  const visibleNotches = [...new Set([...notches, ...sliderRange])]
    .filter((value) => value >= sliderRange[0] && value <= sliderRange[1])
    .sort((a, b) => a - b);
  for (const metres of visibleNotches) {
    const option = document.createElement('option');
    option.value = metres;
    option.label = `${metres} m`;
    $('corridor-notches').append(option);
    const label = document.createElement('span');
    label.textContent = metres;
    label.dataset.metres = metres;
    const fraction = fixed ? 0.5 : (metres - sliderRange[0]) / (sliderRange[1] - sliderRange[0]);
    label.style.left = `calc(8px + (100% - 16px) * ${fraction})`;
    $('corridor-notch-labels').append(label);
  }
  // Preserve focused buttons during range drags and exact-width edits.
  const presetKey = notches.join(',');
  if ($('corridor-presets').dataset.key !== presetKey) {
    $('corridor-presets').replaceChildren();
    $('corridor-presets').dataset.key = presetKey;
    for (const metres of notches) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${metres} m`;
      button.dataset.metres = metres;
      button.setAttribute('aria-label', `Set corridor to ${metres} metres`);
      button.onclick = () => {
        setCorridorWidth(metres);
        if (!reduced)
          $('corridor-width-value').animate(
            [{ background: '#d4bfec' }, { background: 'transparent' }],
            { duration: 450 },
          );
      };
      $('corridor-presets').append(button);
    }
  }
  for (const button of $('corridor-presets').children)
    button.disabled =
      Number(button.dataset.metres) < allowedRange[0] ||
      Number(button.dataset.metres) > allowedRange[1] ||
      fixed;
}
function refreshPocketControls() {
  $('pocket-course').value = pocketSettings.course;
  $('pocket-movement').value = pocketSettings.movement;
  $('pocket-lock').checked = pocketSettings.locked;
  $('pocket-lock').disabled = !pocketSettings.reference;
  $('pocket-lock-readout').textContent = !pocketSettings.reference
    ? 'Custom movement: no published CASI corridor range for this combination.'
    : pocketSettings.locked
      ? 'Course width and selected sliding/carving recipe locked. Uncheck to experiment; the reference stays highlighted.'
      : 'Unlocked experiment. The highlighted band remains the course width reference.';
  $('pocket-mix-control').hidden = lesson.pocketSwivel || lesson.pocketIsolated;
  $('pocket-mix').value = pocketSettings.carvingPercent;
  $('pocket-mix').disabled = pocketSettings.locked;
  $('pocket-mix-value').textContent =
    pocketSettings.carvingPercent === 0
      ? 'Sliding'
      : pocketSettings.carvingPercent === 100
        ? 'Carving'
        : `${pocketSettings.carvingPercent}% carving`;
  $('pocket-swivel-controls').hidden = !lesson.pocketSwivel;
  $('pocket-swivel').value = pocketSettings.swivelPercent;
  $('pocket-swivel-value').textContent = pocketSettings.swivelPercent + '%';
  $('pocket-upper').value = pocketSettings.upper;
  $('working-edge-control').hidden = !lesson.pocketIsolated;
  $('counter-timing-controls').hidden = lesson.variant !== 'counter-rotation';
  $('corridor-controls').hidden = !Number.isFinite(lesson.corridorDefaultM);
  $('amount-control').hidden = $('edge-control').hidden = lesson.pocketSwivel;
  $('short-unweighting-controls').hidden = lesson.unweightingChoices !== true;
}
function configureMovementAmount() {
  const down =
    lesson.unweightingChoices &&
    (lesson.pocketKnife ? pocketUnweighting : shortUnweighting) === 'retraction';
  const max = down
    ? 300
    : pocketAppMode && lesson.pocketKnife
      ? 220
      : (lesson.maxAmountPercent ?? 140);
  $('amount').max = max;
  $('amount').value = Math.min(Number($('amount').value), max);
}
function updatePocket(patch) {
  if (typeof patch.locked === 'boolean') pocketLockPreferred = patch.locked;
  const candidate = { ...pocketSettings, ...patch, locked: pocketLockPreferred };
  pocketSettings = resolvePocketSettings(pocketAppMode ? pocketAppSettings(candidate) : candidate);
  const previousOpening = lesson.upperBodyOpenDeg;
  lesson = pocketKnifeLesson(pocketSettings);
  corridorCache = null;
  error = sceneError;
  configureMovementAmount();
  $('upper-body-controls').hidden = !Number.isFinite(lesson.upperBodyOpenDeg);
  if (previousOpening !== lesson.upperBodyOpenDeg)
    $('body-open').value = lesson.upperBodyOpenDeg ?? 15;
  $('body-open').disabled = false;
  refreshPocketControls();
  configureCorridor();
  draw();
}
for (const row of entries) {
  if (row.id === seriesBLessons[0]?.id) {
    const heading = document.createElement('h2');
    heading.textContent = 'Series B · tactics & drills';
    $('list-rows').append(heading);
  }
  const option = document.createElement('option');
  option.value = row.id;
  option.textContent = `${entryNumber(row.id)} · ${row.title}${row.pocketKnife ? ' · General tool' : ''}`;
  $('lesson').append(option);
  const button = document.createElement('button');
  button.textContent = option.textContent;
  const note = document.createElement('small');
  note.textContent = `${row.pocketKnife ? 'General authoring tool · ' : ''}${row.reuseStatus} · ${row.buildStatus} · Guide pp. ${row.sources.map((s) => s.pdfPage).join(', ')}. ${row.objective}`;
  button.append(note);
  button.onclick = () => {
    selectLesson(row.id);
    showList(false);
  };
  $('list-rows').append(button);
}
$('show-list').textContent = `${casiLessons.length} movements + B-set`;
function notifyStudio() {
  if (studio.getAttribute('src'))
    studio.contentWindow?.postMessage(
      {
        type: 'teaching-visibility',
        visible: !!lesson.studioUrl && visible && !document.hidden && $('lesson-list').hidden,
      },
      location.origin,
    );
}
function selectLesson(id, startingEdge) {
  notifyStudioHidden();
  lesson = id === POCKET_KNIFE_ID ? pocketKnifeLesson(pocketSettings) : catalogueLessonById(id);
  phase = 0;
  last = null;
  error = sceneError;
  document.body.classList.toggle('pocket-tool', lesson.pocketKnife === true);
  const staticEdging = lesson.family === 'static-edging';
  document.body.classList.toggle('static-edging', staticEdging);
  document.body.classList.toggle('fore-aft-riding', lesson.variant === 'fore-aft-blocks');
  $('fore-aft-controls').hidden = lesson.variant !== 'fore-aft-blocks';
  $('knee-range-controls').hidden = lesson.seriesBDrill !== 'B08';
  $('dolphin-controls').hidden = lesson.seriesBDrill !== 'B38';
  $('drill-variant-control').hidden = !lesson.drillOptions?.length;
  $('drill-variant').replaceChildren();
  for (const choice of lesson.drillOptions ?? []) {
    const option = document.createElement('option');
    option.value = choice.value;
    option.textContent = choice.label;
    $('drill-variant').append(option);
  }
  $('drill-variant').value = lesson.defaultDrillVariant ?? lesson.drillOptions?.[0]?.value ?? '';
  $('static-edging-pair').hidden = !staticEdging;
  $('scene').hidden = staticEdging;
  $('static-edging-controls').hidden = !staticEdging;
  staticFootClose = false;
  staticCameraBeforeClose = null;
  $('static-foot-close').setAttribute('aria-pressed', 'false');
  // Reuse the paired rigs on re-entry; dispose them once at pagehide.
  $('edge').max = lesson.maxEdgeAmplitudeDeg ?? 40;
  $('pocket-controls').hidden = !lesson.pocketKnife;
  if (lesson.pocketKnife) {
    $('pocket-controls').after($('corridor-controls'));
    document.querySelector('aside').scrollTop = 0;
  } else $('amount-control').before($('corridor-controls'));
  $('open-pocket').textContent = lesson.pocketKnife ? 'Feedback cards' : 'Pocket Knife';
  $('lesson').value = lesson.id;
  $('edge').value = lesson.edgeAmplitudeDeg;
  const edgeChoices = lesson.seriesBDrill === 'B32' ? ['heel', 'toe', 'both'] : ['heel', 'toe'];
  $('working-edge').value =
    lesson.edgeChoices && edgeChoices.includes(startingEdge) ? startingEdge : lesson.edge;
  $('amount').max = lesson.maxAmountPercent ?? 140;
  $('amount').value = lesson.defaultAmountPercent ?? 100;
  $('amount-control').firstChild.textContent = staticEdging
    ? 'Rocking amount '
    : lesson.variant === 'fore-aft-blocks'
      ? 'Movement amount '
      : lesson.series === 'B' &&
          (!lesson.seriesBDrill || ['B08', 'B09', 'B10'].includes(lesson.seriesBDrill))
        ? 'Steering amount '
        : 'Movement amount ';
  applyFeedbackControlsForCurrentMode();
  abstractPathCache = null;
  configureMovementAmount();
  corridorCache = null;
  $('corridor-controls').hidden = !Number.isFinite(lesson.corridorDefaultM);
  if (!Number.isFinite(lesson.corridorDefaultM)) {
    for (const key of [
      'corridorRequestedM',
      'corridorWidthM',
      'corridorReference',
      'corridorSource',
      'corridorMeasured',
      'corridorBounds',
      'corridorBoundarySource',
    ])
      delete $('scene').dataset[key];
    $('scene').dataset.corridorVisible = 'false';
  }
  if (Number.isFinite(lesson.corridorDefaultM)) {
    const choice = corridorChoices.get(lesson.id);
    $('corridor-reference').value = choice?.referenceId ?? lesson.corridorReferenceId;
    configureCorridor(choice?.widthM ?? lesson.corridorDefaultM);
  }
  // Linked paths choose their contact edge from curvature, not this selector.
  if (!lesson.edgeChoices && !lesson.pocketKnife) $('working-edge').value = lesson.edge;
  $('working-edge-control').hidden =
    !!lesson.seriesBDrill ||
    lesson.edgeChoices === true ||
    lesson.fixedWorkingEdge === true ||
    lesson.variant === 'moustache' ||
    ['linked', 'carve', 'dynamic', 'counter', 'glide'].includes(lesson.family);
  $('lesson-edge-switch').hidden = lesson.edgeChoices !== true;
  $('lesson-edge-label').textContent =
    lesson.seriesBDrill === 'B32'
      ? 'Stop sides'
      : lesson.variant === 'moustache'
        ? 'Starting edge'
        : 'Working edge';
  $('lesson-edge-both').hidden = lesson.seriesBDrill !== 'B32';
  $('working-edge-both').hidden = lesson.seriesBDrill !== 'B32';
  $('counter-timing-controls').hidden = lesson.variant !== 'counter-rotation';
  $('short-unweighting-controls').hidden = lesson.unweightingChoices !== true;
  $('upper-body-controls').hidden =
    !Number.isFinite(lesson.upperBodyOpenDeg) && lesson.variant !== 'open-completion';
  $('body-open').value = lesson.upperBodyOpenDeg ?? 15;
  $('body-open').disabled = lesson.upperBodyOpenLocked === true;
  $('body-open-help').textContent = lesson.upperBodyOpenLocked
    ? `Approved opening: ${lesson.upperBodyOpenDeg}°. Hips follow a little; trunk and shoulders open more. Monty keeps his joint limits.`
    : 'Open towards the board nose: hips follow a little; trunk and shoulders open more. This changes the body pose independently of turn shape. Monty keeps his joint limits.';
  $('unweight-comparison').hidden = ![
    'up-unweighting',
    'down-unweighting',
    'mid-weighting',
  ].includes(lesson.variant);
  if (lesson.pocketKnife) refreshPocketControls();
  $('amount-control').hidden = $('edge-control').hidden = lesson.pocketSwivel === true;
  if (studentLayout?.isStudentLayout?.()) {
    applyMemorizedCustomerState();
  }
  try {
    const url = new URL(location.href, 'http://127.0.0.1/');
    url.searchParams.set('lesson', lesson.id);
    if (lesson.pocketKnife) url.searchParams.set('tool', POCKET_KNIFE_ID);
    else url.searchParams.delete('tool');
    if (lesson.edgeChoices) url.searchParams.set('edge', $('working-edge').value);
    else url.searchParams.delete('edge');
    history.replaceState(null, '', url);
  } catch {}
  const reused = !!lesson.studioUrl;
  document.body.classList.toggle('reused', reused);
  studio.hidden = !reused;
  document.body.classList.toggle('pending', !!lesson.pending);
  for (const id of ['play', 'restart', 'scrub']) $(id).disabled = !!lesson.pending;
  if (reused) {
    const src =
      './' + lesson.studioUrl + (lesson.studioUrl.includes('?') ? '&' : '?') + 'feedbackDefault=1';
    if (studio.getAttribute('src') !== src) {
      loadedFeedbackStudio = null;
      studio.src = src;
    }
  }
  notifyStudio();
  start();
}
function notifyStudioHidden() {
  if (studio.getAttribute('src'))
    studio.contentWindow?.postMessage(
      { type: 'teaching-visibility', visible: false },
      location.origin,
    );
}
function showList(show) {
  $('lesson-list').hidden = !show;
  $('show-list').setAttribute('aria-expanded', String(show));
  notifyStudio();
  start();
}
function resolveActiveRunTiming() {
  const midRunSwitchTurns = Math.max(
    0,
    Math.min(8, Math.round(Number(document.body?.dataset?.pocketMidRunSwitchTurns) || 0)),
  );
  const isSlopeSideRun =
    Boolean(lesson.pocketKnife) &&
    document.body?.dataset?.pocketCameraView === 'slope-side' &&
    midRunSwitchTurns === 0;
  const baseCycles = Number.isFinite(lesson.cycles) && lesson.cycles > 0 ? lesson.cycles : 4;
  const baseDurationSec =
    Number.isFinite(lesson.durationSec) && lesson.durationSec > 0 ? lesson.durationSec : 20;
  if (!isSlopeSideRun) {
    return {
      midRunSwitchTurns,
      isSlopeSideRun: false,
      slopeTurns: null,
      baseCycles,
      activeCycles: midRunSwitchTurns > 0 ? midRunSwitchTurns : baseCycles,
      loopDurationSec: baseDurationSec,
    };
  }
  const rawTurns = Number(document.body?.dataset?.pocketSlopeTurns);
  const slopeTurns =
    Number.isFinite(rawTurns) && rawTurns >= 2 ? rawTurns : DEFAULT_SLOPE_SIDE_TURNS;
  const activeCycles = computeSlopeSideRunCycles(slopeTurns);
  const durationScale = computeSlopeSideDurationScale({ activeCycles, baseCycles });
  return {
    midRunSwitchTurns,
    isSlopeSideRun: true,
    slopeTurns,
    baseCycles,
    activeCycles,
    loopDurationSec: baseDurationSec * durationScale,
  };
}
function draw() {
  if (disposed || suspended) return;
  const showAbstract = !lesson.studioUrl && !lesson.pending;
  $('teaching-pair').classList.toggle('has-abstract-view', showAbstract);
  if (!showAbstract) abstractView.update(null);
  const portTag = location.port || (location.protocol === 'https:' ? 'HTTPS' : '5180');
  const eyebrow = document.querySelector('header .eyebrow');
  if (eyebrow)
    eyebrow.textContent = `${portTag} · MANOEUVRE LAB · FEEDBACK ANIMATIONS · ${tabStamp}`;
  $('title').textContent = `${lesson.title} · ${tabStamp}`;
  document.title = pocketAppMode
    ? `${portTag} · KSM Simulator · ${tabStamp}`
    : lesson.pocketKnife
      ? `${portTag} · Pocket Knife · ${tabStamp}`
      : `${portTag} · ${lesson.catalogueLabel ? lesson.catalogueLabel + ' ' : ''}${lesson.title} · ${tabStamp}`;
  $('course').textContent = lesson.pocketKnife
    ? `${entryNumber(lesson.id)} / ${count} · General tool · ${pocketSettings.course === 'carving' ? 'Carving Instructor' : 'Level ' + pocketSettings.course.slice(1)} · ${POCKET_MOVEMENTS.find((row) => row.id === pocketSettings.movement).title} · ${pocketSettings.locked ? 'course width locked' : 'custom controls'}`
    : lesson.series === 'B'
      ? `${lesson.catalogueLabel} · Series B · ${lesson.buildStatus}`
      : `${entryNumber(lesson.id)} / ${count} · Movement example · ${lesson.reuseStatus} · ${lesson.buildStatus}`;
  $('cue').textContent = lesson.cue;
  $('sources').textContent =
    `CASI Reference Guide, copyright 2021 · PDF / printed pp. ${lesson.sources.map((s) => s.pdfPage).join(', ')}. ${lesson.limit}`;
  if (lesson.studioUrl) {
    refreshFeedbackState();
    return;
  }
  if (lesson.pending) {
    $('scene-status').textContent =
      'Terrain absorption is pending a visible supporting profile and contact geometry. Mogul combinations are for a later phase.';
    $('phase-description').textContent = lesson.distinctiveMovement;
    return;
  }
  const pocketStance = document.body?.dataset?.pocketStance === 'goofy' ? 'goofy' : 'regular';
  const pocketXrayMode = ['solid', 'xray', 'wireframe'].includes(
    document.body?.dataset?.pocketXrayMode,
  )
    ? document.body.dataset.pocketXrayMode
    : 'solid';
  const opts = {
    ...lesson,
    phase,
    stance: pocketStance,
    edge: lesson.fixedWorkingEdge === true ? lesson.edge : $('working-edge').value,
    amplitude: Number($('amount').value) / 100,
    edgeAmplitudeDeg: Number($('edge').value),
    upperBodyOpenDeg:
      Number.isFinite(lesson.upperBodyOpenDeg) || lesson.variant === 'open-completion'
        ? lesson.upperBodyOpenLocked
          ? lesson.upperBodyOpenDeg
          : Number($('body-open').value)
        : lesson.pocketKnife
          ? Number($('body-open').value)
          : undefined,
    counterTimingPercent: Number($('counter-timing').value),
    counterTwistDeg: Number($('counter-twist').value),
    halfWidthM: scene?.boardHalfWidthM ?? 0.145,
    heelUpright: currentFeedbackDefault()?.heelUpright ?? 0,
    shortToeFlex: currentFeedbackDefault()?.shortToeFlex === true,
    neutralPelvis: scene?.neutralPelvis,
  };
  if (lesson.variant === 'fore-aft-blocks')
    opts.foreAftComTravelM = Number($('fore-aft-com').value) / 100;
  if (lesson.seriesBDrill === 'B08') opts.kneeRangePercent = Number($('knee-range').value);
  if (lesson.seriesBDrill === 'B50') {
    opts.boardTwistInputDeg = motionBoardFlex().twistDeg;
    opts.boardFlexEnabled = motionBoardFlex().enabled;
  }
  if (lesson.seriesBDrill === 'B38')
    Object.assign(opts, {
      dolphinHeightCm: Number($('dolphin-height').value),
      dolphinLoadPercent: Number($('dolphin-load').value),
      dolphinKneeDelayPercent: Number($('dolphin-knee-delay').value),
    });
  if (lesson.seriesBDrill) opts.deckY = scene?.boardDeckY ?? 0.025;
  if (lesson.seriesBDrill)
    opts.drillVariant = $('drill-variant').value || lesson.defaultDrillVariant;
  if (lesson.unweightingChoices === true)
    opts.edgeChange = lesson.pocketKnife ? pocketUnweighting : shortUnweighting;
  if (lesson.pocketKnife)
    Object.assign(opts, {
      carvingPercent: pocketSettings.carvingPercent,
      swivelPercent: pocketSettings.swivelPercent,
      swivelUpper: pocketSettings.upper,
    });
  const ksmOn = studentLayout?.isKsmAutoTune?.() === true;
  const riderHeightCm = Number(document.getElementById('pk-rider-height')?.value) || 178;
  const riderWeightKg = Number(document.getElementById('pk-rider-weight')?.value) || 76;
  const stanceWidthCm =
    Number(document.getElementById('pk-rider-stance')?.value) || Math.round(riderHeightCm * 0.305);
  const boardLengthCm =
    Number(document.body?.dataset?.boardLengthCm) ||
    Number(document.getElementById('pk-rider-board-length')?.value) ||
    Math.round(155 + (riderHeightCm - 178) * 0.42 + (riderWeightKg - 76) * 0.18);
  const inclinationEl = document.getElementById('pk-rider-inclination');
  const inclinationRaw = inclinationEl?.value;
  const inclinationPercent =
    inclinationEl != null
      ? inclinationRaw != null && inclinationRaw !== '' && Number.isFinite(Number(inclinationRaw))
        ? Number(inclinationRaw)
        : 50
      : 0;
  const frontBindingEl = document.getElementById('pk-binding-front');
  const rearBindingEl = document.getElementById('pk-binding-rear');
  const rawFrontBinding =
    frontBindingEl != null && Number.isFinite(Number(frontBindingEl.value))
      ? Number(frontBindingEl.value)
      : 15;
  const rawRearBinding =
    rearBindingEl != null && Number.isFinite(Number(rearBindingEl.value))
      ? Number(rearBindingEl.value)
      : -15;
  // Keep default Duck (+15/-15) on the approved legacy bind pose unless the rider
  // selects non-default angles (Freeride / Posi / SBX / Alpine or custom sliders).
  const hasCustomBindings = rawFrontBinding !== 15 || rawRearBinding !== -15;
  const frontBindingDeg = hasCustomBindings ? rawFrontBinding : undefined;
  const rearBindingDeg = hasCustomBindings ? rawRearBinding : undefined;
  opts.ksmAutoTune = ksmOn;
  opts.riderHeightCm = riderHeightCm;
  opts.riderWeightKg = riderWeightKg;
  opts.stanceWidthCm = stanceWidthCm;
  opts.boardLengthCm = boardLengthCm;
  opts.inclinationPercent = inclinationPercent;
  const runTiming = resolveActiveRunTiming();
  if (lesson.pocketKnife && runTiming.midRunSwitchTurns > 0) {
    opts.midRunSwitchTurns = runTiming.midRunSwitchTurns;
    opts.cycles = runTiming.midRunSwitchTurns;
  } else if (runTiming.isSlopeSideRun) {
    opts.allowExtendedRunCycles = true;
    opts.cycles = runTiming.activeCycles;
  }
  const rawFrontPivot = Number(document.body?.dataset?.pocketFrontFootPivot);
  const frontFootPivot =
    Number.isFinite(rawFrontPivot) && rawFrontPivot > 0 ? Math.min(0.5, rawFrontPivot) : 0;
  const rawArmSwing = document.body?.dataset?.pocketArmSwing;
  const armSwingPercent =
    rawArmSwing != null && rawArmSwing !== '' && Number.isFinite(Number(rawArmSwing))
      ? Math.max(0, Math.min(150, Number(rawArmSwing)))
      : 100;
  if (lesson.pocketKnife) {
    opts.frontFootPivot = frontFootPivot;
    opts.pocketOpenPosture = true;
  }
  if (hasCustomBindings) {
    opts.frontBindingDeg = frontBindingDeg;
    opts.rearBindingDeg = rearBindingDeg;
  }
  const motionAt = (values) => {
    const rawIncl = values.inclinationPercent;
    const inclPct =
      rawIncl != null && rawIncl !== '' && Number.isFinite(Number(rawIncl)) ? Number(rawIncl) : 0;
    const inclRatio = Math.max(0, Math.min(1, inclPct / 100));
    const motionValues =
      inclRatio > 0
        ? { ...values, heelUpright: (Number(values.heelUpright) || 0) * (1 - inclRatio) }
        : values;
    const raw = lesson.pocketKnife
      ? pocketKnifeMotion(motionValues)
      : casiLessonMotion(motionValues);
    return values.ksmAutoTune ? applyKsmAutoTuneToMotion(raw, values, lesson) : raw;
  };
  let result = null,
    receipt = null,
    staticPanels = null;
  try {
    if (lesson.family === 'static-edging') {
      ensureStaticScenes();
      if (staticScenes) {
        staticPanels = ['heel', 'toe'].map((edge) => {
          const s = staticScenes[edge],
            rawMotion = casiLessonMotion({
              ...opts,
              edge,
              reference: s.staticFootReference,
              freeFootDistanceM: Number($('static-foot-distance').value),
            }),
            motion = s.fitFeedbackBody(
              ksmOn ? applyKsmAutoTuneToMotion(rawMotion, { ...opts, edge }, lesson) : rawMotion,
            );
          const receipt = s.update(motion, {
            mode: lesson.id + ':' + edge,
            edge,
            phase,
            stance: 'regular',
            teachingSlopeDeg: 0,
            zoom: Number($('zoom').value),
            elevation: Number($('elevation').value),
            azimuth: Number($('azimuth').value),
            cameraFocusY: staticFootClose ? 0.22 : 0.83,
            joints: $('joints').checked,
            guides: $('movement-guides').checked,
            teachingLabels: false,
            boardFlex: applyKsmAutoTuneToBoardFlex(
              boardFlexForMotion(motion, motionBoardFlex(), {
                phase,
                edgeAmplitudeDeg: Number($('edge').value),
              }),
              { ksmAutoTune: ksmOn, riderHeightCm, riderWeightKg, stanceWidthCm, boardLengthCm },
            ),
          });
          return { edge, result: motion, receipt, halfWidthM: s.boardHalfWidthM };
        });
        result = staticPanels[0].result;
        receipt = staticPanels[0].receipt;
      }
      $('static-foot-distance-value').textContent =
        Math.round(Number($('static-foot-distance').value) * 100) + ' cm';
      $('static-foot-close').setAttribute('aria-pressed', String(staticFootClose));
      completeTrackCache = null;
    } else {
      if (Number.isFinite(lesson.corridorDefaultM)) {
        opts.corridorWidthM = Number($('corridor-width').value);
        const key = JSON.stringify({ ...opts, phase: 0 });
        if (corridorCache?.key !== key)
          corridorCache = {
            key,
            ...fitTeachingCorridor(
              (phase, pathWidthM) => motionAt({ ...opts, phase, pathWidthM }),
              opts.corridorWidthM,
              opts.halfWidthM,
            ),
          };
        opts.pathWidthM = corridorCache.halfPathWidthM;
      }
      result = motionAt(opts);
      if (scene) result = scene.fitFeedbackBody(result);
      if (
        (lesson.pocketKnife && !lesson.pocketIsolated) ||
        lesson.series === 'B' ||
        ['movement-short-radius', 'movement-medium-radius', 'movement-large-radius'].includes(
          lesson.id,
        )
      ) {
        const key = JSON.stringify({ ...opts, phase: 0 });
        if (completeTrackCache?.key !== key) {
          const baseTrackSamples = lesson.trackAsCreated ? 1536 : 768;
          const trackSamples =
            runTiming.activeCycles > 4
              ? Math.max(baseTrackSamples, Math.max(240, runTiming.activeCycles * 72))
              : baseTrackSamples;
          completeTrackCache = {
            key,
            rows: completeTeachingTrack(
              (p) => motionAt({ ...opts, phase: p }),
              opts.halfWidthM,
              trackSamples,
              {
                visualTrack: true,
                leadInOut:
                  lesson.series === 'B' &&
                  lesson.variant !== 'power-pendulum' &&
                  (lesson.cycles ?? 1) > 1
                    ? 0.5
                    : 0,
              },
            ),
          };
        }
      } else completeTrackCache = null;
      let visibleTrack = completeTrackCache;
      if (lesson.trackAsCreated && completeTrackCache) {
        const current = { ...teachingSnowTrackRow(result, opts.halfWidthM), phase };
        visibleTrack = {
          key: completeTrackCache.key + ':created:' + phase,
          baseKey: completeTrackCache.key,
          fullRows: completeTrackCache.rows,
          playheadPhase: phase,
          rows: teachingTrackThroughPhase(completeTrackCache.rows, current),
          coverage: 'created-to-playhead',
        };
      }
      if (scene)
        receipt = scene.update(result, {
          mode: lesson.id,
          trackKey:
            corridorCache?.key ??
            completeTrackCache?.key ??
            JSON.stringify({
              id: lesson.id,
              edge: opts.edge,
              edgeAmplitudeDeg: opts.edgeAmplitudeDeg,
              amplitude: opts.amplitude,
              ksmAutoTune: ksmOn,
              riderHeightCm,
              riderWeightKg,
              stanceWidthCm,
              boardLengthCm,
              inclinationPercent,
              frontBindingDeg,
              rearBindingDeg,
            }),
          teachingLabels: !showAbstract,
          teachingSlopeDeg: lesson.teachingSlopeDeg ?? 0,
          boardFlex: applyKsmAutoTuneToBoardFlex(
            boardFlexForMotion(result, motionBoardFlex(), {
              phase,
              edgeAmplitudeDeg: Number($('edge').value),
            }),
            { ksmAutoTune: ksmOn, riderHeightCm, riderWeightKg, stanceWidthCm, boardLengthCm },
          ),
          corridor:
            $('show-corridor').checked && Number.isFinite(lesson.corridorDefaultM)
              ? corridorCache
              : null,
          bindingTrails: lesson.pocketSwivel === true,
          completeTrack: visibleTrack,
          completeTrackVisible: !!visibleTrack,
          edge: result.activeEdge ?? result.motion.target.edge,
          phase,
          stance: pocketStance,
          xrayMode: pocketXrayMode,
          boardLengthCm,
          corridorWidthM: opts.corridorWidthM,
          armSwingPercent,
          pocketV63Overlay: Boolean(lesson.pocketKnife || pocketAppMode),
          pocketV63Layers: {
            scrapeBerm: document.body?.dataset?.pocketOverlayTracks !== 'off',
            resultant3d: document.body?.dataset?.pocketOverlayForce !== 'off',
            slipFork: document.body?.dataset?.pocketOverlayForce !== 'off',
            comZTube: document.body?.dataset?.pocketOverlayCom !== 'off',
            corduroy: true,
            suppressLegacyWhenOff: true,
          },
          cameraView: document.body?.dataset?.pocketCameraView || 'orbit',
          loopDurationSec: runTiming.loopDurationSec,
          zoom: pocketAppMode
            ? pocketCameraZoom(
                Number($('zoom').value),
                $('scene').clientWidth,
                $('scene').clientHeight,
              )
            : Number($('zoom').value),
          elevation: Number($('elevation').value),
          azimuth: Number($('azimuth').value),
          joints: $('joints').checked,
          guides: $('movement-guides').checked,
        });
    }
  } catch (e) {
    error = e.message;
    playing = false;
  }
  if (receipt?.fittedResult) result = receipt.fittedResult;
  if (showAbstract) {
    if (
      result &&
      [
        'path',
        'garland',
        'j-turn',
        'moustache',
        'power-pendulum',
        'hop-traverse',
        'series-b-drill',
      ].includes(abstractTeachingKind(lesson))
    ) {
      const key = JSON.stringify({ ...opts, phase: 0 });
      if (abstractPathCache?.key !== key)
        abstractPathCache = {
          key,
          rows: sampleAbstractPath((p) => motionAt({ ...opts, phase: p })),
        };
    }
    abstractView.update(
      staticPanels
        ? {
            kind: 'static-edging',
            lessonId: lesson.id,
            title: lesson.title,
            phase,
            source: 'authored-board-and-achieved-monty-feet',
            measured: false,
            stage: result.staticEdging.stage,
            panels: staticPanels.map((p) => ({
              edge: p.edge,
              rollDeg: p.result.motion.target.boardRollDeg,
              boardPosition: p.result.motion.boardPosition.toArray(),
              halfWidthM: p.halfWidthM,
              freeFootLiftM: p.result.staticEdging.freeFootLiftM,
              freeFootX: p.result.staticEdging.freeSoleSnowX,
              freeFootY: p.result.staticEdging.freeSoleSnowY,
              freeFootContact: p.result.staticEdging.freeFootContact,
              geometry: p.receipt.abstractGeometry,
            })),
          }
        : lessonTeachingSnapshot(lesson, result, receipt, abstractPathCache?.rows ?? []),
    );
  }
  const guideText =
    lesson.seriesBDrill === 'B50'
      ? ' · Teal/amber arcs: front/rear ankle roll · small orange arrows: knee steering'
      : result?.motion.target.rotation === 'lower-body'
        ? ' · Orange arrows: knee steering'
        : ['coupled', 'counter'].includes(result?.motion.target.rotation)
          ? ' · Purple/teal arrows: shoulders/hips'
          : Number.isFinite(result?.motion.target.foreAftPelvisOffsetM)
            ? ' · Yellow arrows: nose/tail direction'
            : ['inclination', 'angulation'].includes(result?.motion.target.family)
              ? ' · Orange/purple lines: legs/trunk'
              : '';
  $('movement-legend').textContent =
    lesson.family === 'static-edging'
      ? 'Heel + toe · ankle rolls: upright → inclined → fully angulated'
      : 'Gold: model COM · purple: pelvis · blue: track · teal/amber: board edges · red: downhill · purple arrow: travel · dotted lines: corridor' +
        ($('movement-guides').checked ? guideText : '');
  $('amount-value').textContent = $('amount').value + '%';
  $('edge-value').textContent = $('edge').value + '°';
  const speedText =
    Number($('speed').value) === 0
      ? '0× · Hold'
      : Number($('speed').value).toFixed(2).replace(/0$/, '') + '×';
  $('speed-side').value = $('speed').value;
  $('speed-value').textContent = $('speed-side-value').textContent = speedText;
  $('scrub').value = String(Math.round(phase * 1000));
  const seconds = Math.floor(phase * runTiming.loopDurationSec);
  $('time').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  $('play').textContent = playing ? 'Pause' : 'Play';
  $('play').setAttribute('aria-pressed', String(playing));
  $('scene').dataset.lesson = lesson.id;
  $('scene').dataset.collectionVersion =
    lesson.series === 'B' ? SERIES_B_VERSION : CASI_COLLECTION_VERSION;
  $('scene').dataset.error = error;
  $('scene').dataset.feedbackBodyFit = JSON.stringify(
    result?.motion.target.feedbackBodyFit ?? null,
  );
  for (const [key, value] of Object.entries({
    pocketCourse: pocketSettings.course,
    pocketMovement: pocketSettings.movement,
    pocketSourceLesson: lesson.pocketSourceLessonId ?? '',
    pocketLocked: pocketSettings.locked,
    pocketCarvingPercent: pocketSettings.carvingPercent,
    pocketSwivelPercent: pocketSettings.swivelPercent,
    swivelYawDeg: result?.motion.target.swivelYawDeg ?? '',
  })) {
    if (lesson.pocketKnife) $('scene').dataset[key] = String(value);
    else delete $('scene').dataset[key];
  }
  $('scene').dataset.turnPacing = result?.motion.target.turnPacing ?? 'lesson-specific';
  $('scene').dataset.pathPhase = String(result?.motion.target.pathPhase ?? phase);
  $('scene').dataset.closedTurnSection = result?.motion.target.closedTurnSection ?? '';
  if (Number.isFinite(lesson.corridorDefaultM) && corridorCache) {
    const reference = corridorReferenceById($('corridor-reference').value);
    const requestedM = Number($('corridor-width').value);
    $('corridor-width-value').textContent = `${requestedM.toFixed(1)} m`;
    $('corridor-width').setAttribute('aria-valuetext', `${requestedM.toFixed(1)} metres`);
    if (document.activeElement !== $('corridor-exact'))
      $('corridor-exact').value = requestedM.toFixed(1);
    const allowedRange = corridorAllowedRange();
    $('corridor-less').disabled = requestedM <= allowedRange[0];
    $('corridor-more').disabled = requestedM >= allowedRange[1];
    for (const button of $('corridor-presets').children)
      button.setAttribute(
        'aria-pressed',
        String(Math.abs(Number(button.dataset.metres) - requestedM) < 0.01),
      );
    const within = reference && requestedM >= reference.minM && requestedM <= reference.maxM;
    $('corridor-reference-readout').textContent = reference
      ? `${reference.label}: ${reference.minM === reference.maxM ? reference.minM : reference.minM + '–' + reference.maxM} m${within ? '' : ' · outside reference'}. Shown: ${corridorCache.widthM.toFixed(2)} m.`
      : `Custom path · no published CASI width for this combination. Shown: ${corridorCache.widthM.toFixed(2)} m.`;
    for (const label of $('corridor-notch-labels').children)
      label.dataset.active = String(
        !!reference && [reference.minM, reference.maxM].includes(Number(label.dataset.metres)),
      );
    const min = Number($('corridor-width').min),
      span = Number($('corridor-width').max) - min;
    const bandStart = reference ? Math.max(min, reference.minM) : 0,
      bandEnd = reference ? Math.min(min + span, reference.maxM) : 0;
    $('corridor-band').hidden = !reference || bandEnd < bandStart;
    if (reference) {
      $('corridor-band').style.left =
        `calc(8px + (100% - 16px) * ${span ? (bandStart - min) / span : 0})`;
      $('corridor-band').style.width =
        `calc((100% - 16px) * ${span ? (bandEnd - bandStart) / span : 1})`;
    }
    $('corridor-source').hidden = !reference;
    if (reference) {
      $('corridor-source').href = `${reference.url}#page=${reference.pdfPage}`;
      $('corridor-source').textContent = `Course table · page ${reference.pdfPage}`;
    }
    $('scene').dataset.corridorRequestedM = String(requestedM);
    $('scene').dataset.corridorWidthM = String(corridorCache.widthM);
    $('scene').dataset.corridorReference = reference?.id ?? 'custom';
    $('scene').dataset.corridorSource = corridorCache.source;
    $('scene').dataset.corridorMeasured = 'false';
  } else {
    for (const key of [
      'corridorRequestedM',
      'corridorWidthM',
      'corridorReference',
      'corridorSource',
      'corridorMeasured',
    ])
      delete $('scene').dataset[key];
  }
  if (lesson.unweightingChoices === true) {
    const cues = {
      extension: 'Up-unweighting: extend through edge change, then flex into the turn.',
      retraction: 'Down-unweighting: retract through edge change, then extend into the turn.',
      'mid-weighting':
        'Mid-unweighting · combined: carry the body up and over while retracting the legs through edge change.',
    };
    const unweighting = lesson.pocketKnife ? pocketUnweighting : shortUnweighting;
    $('short-unweighting-cue').textContent = cues[unweighting];
    for (const button of document.querySelectorAll('[data-short-unweight]'))
      button.setAttribute('aria-pressed', String(button.dataset.shortUnweight === unweighting));
    $('scene').dataset.shortUnweighting = result?.motion.target.edgeChange ?? unweighting;
    $('scene').dataset.unweightingMovementAmount = String(
      result?.motion.target.unweightingMovementAmount ?? '',
    );
  } else {
    delete $('scene').dataset.shortUnweighting;
    delete $('scene').dataset.unweightingMovementAmount;
  }
  if (Number.isFinite(result?.motion.target.upperBodyOpenDeg)) {
    const opening = result.motion.target.upperBodyOpenDeg,
      facing = receipt?.facing?.chestForwardBoard;
    const achieved = facing ? (Math.atan2(facing[2], Math.abs(facing[0])) * 180) / Math.PI : null;
    $('body-open-value').textContent =
      `${opening}° ${lesson.upperBodyOpenLocked ? 'fixed' : 'requested'}`;
    $('body-open-readout').textContent =
      `Hips: ${Math.abs(result.motion.target.pelvisYawDeg).toFixed(1)}° requested. Solved chest opening towards the nose: ${Number.isFinite(achieved) ? achieved.toFixed(1) + '°' : 'loading'}.`;
    if (receipt?.shoulderLevel)
      $('body-open-readout').textContent +=
        ` Shoulders to snow: ${Math.abs(receipt.shoulderLevel.angleDeg).toFixed(1)}°${Math.abs(receipt.shoulderLevel.angleDeg) > 1 ? ' · joint limit reached' : ''}.`;
    $('scene').dataset.upperBodyOpenDeg = String(opening);
    $('scene').dataset.requestedPelvisYawDeg = String(result.motion.target.pelvisYawDeg);
    $('scene').dataset.solvedChestOpeningDeg = Number.isFinite(achieved) ? String(achieved) : '';
  } else {
    delete $('scene').dataset.upperBodyOpenDeg;
    delete $('scene').dataset.requestedPelvisYawDeg;
    delete $('scene').dataset.solvedChestOpeningDeg;
  }
  const automaticEdges = ['linked', 'carve', 'dynamic', 'counter'].includes(lesson.family);
  const flat = Math.abs(result?.motion.target.boardRollDeg ?? 0) < 0.1;
  $('working-edge-help').hidden = !!lesson.seriesBDrill && !lesson.edgeChoices;
  $('working-edge-help').textContent =
    lesson.seriesBDrill === 'B32'
      ? opts.edge === 'both'
        ? 'Heel and toe stops alternate. Look downhill on heel; uphill on toe.'
        : `${opts.edge === 'toe' ? 'Toe' : 'Heel'} stops only. Three ${opts.edge === 'toe' ? 'downhill' : 'uphill'} hops after each stop.`
      : lesson.seriesBDrill
        ? `${opts.edge === 'toe' ? 'Toe' : 'Heel'} edge selected. Use the Heel / Toe switch above to compare sides.`
        : lesson.family === 'static-edging'
          ? 'Heel and toe views play together. Left foot strapped; free right foot steps between board and snow.'
          : automaticEdges
            ? `Heel and toe alternate automatically. ${flat ? 'Now: flat edge change.' : `Current arc: ${result?.activeEdge === 'toe' ? 'toe' : 'heel'}.`}`
            : lesson.variant === 'moustache'
              ? `Heel and toe alternate automatically. Stop uphill, flatten while paused, then slide straight downhill before engaging the new edge. Now: ${flat ? 'flat base' : `${result?.activeEdge} edge`}.`
              : lesson.family === 'j-turn'
                ? `Flat-base entry in the fall line, then ${opts.edge === 'toe' ? 'toe' : 'heel'} edge uphill to a stop. Choose the other J-Turns card for the opposite edge.`
                : lesson.variant === 'power-pendulum'
                  ? `${opts.edge === 'toe' ? 'Toe' : 'Heel'} edge throughout. Use the Heel / Toe switch above to compare sides.`
                  : lesson.variant === 'hop-traverse'
                    ? `${opts.edge === 'toe' ? 'Toe' : 'Heel'} edge held uphill through all four two-foot hops. Use the Heel / Toe switch above to compare sides.`
                    : lesson.oneFootRear
                      ? 'Regular stance · left foot strapped in · free right boot braced beside the rear binding. Heel edge throughout.'
                      : lesson.fixedWorkingEdge
                        ? `${opts.edge === 'toe' ? 'Toe' : 'Heel'} edge throughout. Choose the other Garlands card to inspect the opposite edge.`
                        : lesson.pocketSwivel
                          ? 'Flat-base swivel: compare the board and both binding traces.'
                          : lesson.family === 'glide'
                            ? 'Flat base: this lesson has no working edge.'
                            : `Selected ${opts.edge} edge. This chooses the edge used in this demonstration.`;
  if (lesson.variant === 'counter-rotation' && result) {
    const timing = result.motion.target.counterTimingPercent;
    $('counter-timing-value').textContent =
      timing === 0 ? 'Mid-turn' : `${Math.abs(timing)}% ${timing < 0 ? 'earlier' : 'later'}`;
    $('counter-twist-value').textContent =
      `±${result.motion.target.counterTwistDeg.toFixed(0)}° requested`;
    const turnPercent = Math.round(result.sequence.turnPhase * 100);
    $('counter-track-position').textContent =
      `Board: ${result.activeEdge === 'toe' ? 'toe' : 'heel'} arc · ${turnPercent}% through the turn · quarter ${Math.min(4, Math.floor(result.sequence.turnPhase * 4) + 1)}.`;
    const twist = receipt?.joints?.trunk?.angles?.y;
    $('counter-twist-readout').textContent =
      `Requested cue now: ${result.motion.target.torsoYawDeg.toFixed(1)}°. Solved trunk axial rotation: ${Number.isFinite(twist) ? twist.toFixed(1) + '°' : 'unavailable'}.${receipt?.joints?.trunk?.errorDeg > 1 ? ' Joint limit reached; achieved pose shown.' : ''}`;
    $('scene').dataset.counterTimingPercent = String(timing);
    $('scene').dataset.counterCuePhase = String(result.motion.target.counterCuePhase);
    $('scene').dataset.authoredTorsoYawDeg = String(result.motion.target.torsoYawDeg);
    $('scene').dataset.counterTwistDeg = String(result.motion.target.counterTwistDeg);
    $('scene').dataset.counterPhase = result.motion.target.counterPhase;
    $('scene').dataset.counterCue = result.motion.target.counterCue;
  } else {
    delete $('scene').dataset.counterTimingPercent;
    delete $('scene').dataset.counterCuePhase;
    delete $('scene').dataset.authoredTorsoYawDeg;
    delete $('scene').dataset.counterTwistDeg;
    delete $('scene').dataset.counterPhase;
    delete $('scene').dataset.counterCue;
  }
  $('phase-description').textContent = result?.description || lesson.distinctiveMovement;
  if (lesson.family === 'garland' && result) {
    const cycle = result.sequence.cyclePhase;
    const stage =
      cycle < 0.08 || cycle > 0.92
        ? 'Traverse'
        : cycle <= 0.5
          ? 'Release & steer towards the fall line'
          : 'Re-engage & steer back across the hill';
    $('phase-description').textContent =
      `Garland ${result.sequence.cycleIndex + 1} of ${result.sequence.cycles} · ${stage} · ${opts.edge} edge throughout.`;
  } else if (lesson.family === 'j-turn' && !lesson.seriesBDrill && result) {
    const stage =
      phase <= 0.22
        ? 'Straight glide on flat base'
        : phase < 0.85
          ? `Engage ${opts.edge} edge & steer across hill`
          : `Decelerate & stop across the slope on ${opts.edge} edge`;
    $('phase-description').textContent =
      `J-turn · ${stage} · ${Math.abs(result.motion.target.boardRollDeg).toFixed(1)}° edge.`;
  } else if (lesson.variant === 'power-pendulum' && result) {
    $('phase-description').textContent = result.description;
  } else if (lesson.variant === 'hop-traverse' && result) {
    $('phase-description').textContent = result.description;
  } else if (lesson.variant === 'moustache' && result) {
    const stage = result.motion.target.moustacheStage;
    $('phase-description').textContent =
      `Moustache ${result.sequence.cycleIndex + 1} of ${result.sequence.cycles} · ${stage} · ${Math.abs(result.motion.target.boardRollDeg).toFixed(1)}° edge.`;
  }
  $('model-limit').textContent = receipt?.limited
    ? 'Monty reached a joint or pose constraint; the achieved pose is shown.'
    : `Monty’s existing rig constrains the requested pose. ${lesson.detectorStatus}`;
  if (receipt?.gaze?.limited)
    $('model-limit').textContent +=
      ` Travel-facing gaze is constrained; remaining direction difference ${receipt.gaze.residualDeg.toFixed(1)}°.`;
  const jointResidual = Math.max(
    0,
    ...Object.values(receipt?.joints ?? {}).map((value) =>
      Number.isFinite(value?.errorDeg) ? value.errorDeg : 0,
    ),
  );
  if (jointResidual > 1)
    $('model-limit').textContent +=
      ` Requested joint directions are constrained (largest remaining difference ${jointResidual.toFixed(1)}°); readouts describe the achieved pose.`;
  if (result?.motion.target.feedbackBodyFit?.adapted)
    $('model-limit').textContent +=
      ' This authored feedback body cue uses a pelvis target fitted to Monty’s existing rig.';
  const joint = (name, value) =>
    Number.isFinite(receipt?.joints?.[name]?.[value])
      ? receipt.joints[name][value].toFixed(1) + '°'
      : 'unavailable';
  $('joint-readout').textContent =
    `Solved model, left side: ankle dorsiflexion ${joint('LeftAnkle', 'dorsiflexion')}; knee flexion ${joint('LeftKnee', 'flexion')}; hip flexion ${joint('LeftHip', 'flexion')}. These are model joint rotations, not femur-to-trunk included angles or percent of anatomical range.`;
  const foreAft = result?.foreAftRiding;
  if (lesson.seriesBDrill === 'B08')
    $('knee-range-value').textContent = $('knee-range').value + '%';
  if (lesson.seriesBDrill === 'B38') {
    $('dolphin-height-value').textContent = $('dolphin-height').value + ' cm';
    $('dolphin-load-value').textContent = $('dolphin-load').value + '%';
    $('dolphin-knee-delay-value').textContent = $('dolphin-knee-delay').value + '%';
  }
  if (foreAft) {
    $('fore-aft-com-value').textContent = Number($('fore-aft-com').value).toFixed(1) + ' cm';
    const position = receipt?.comForeAftM;
    $('fore-aft-com-readout').textContent = Number.isFinite(position)
      ? `Now: ${Math.abs(position) < 0.001 ? 'centered' : (Math.abs(position) * 100).toFixed(1) + ' cm toward ' + (position > 0 ? 'nose' : 'tail')}${result.motion.target.foreAftCom?.limited ? ' · requested ' + (Math.abs(result.motion.target.foreAftCom.offsetM) * 100).toFixed(1) + ' cm · joint limit' : ''}.`
      : 'Whole-body COM is loading…';
  }
  $('scene-status').textContent = error
    ? `Animation unavailable: ${error}`
    : !scene
      ? 'Loading existing Monty and red Trackk board…'
      : foreAft
        ? `${foreAft.label} · turn ${foreAft.turnInBlock}/${foreAft.turnsPerBlock} · ${foreAft.turnNumber}/${foreAft.totalTurns} overall${receipt?.limited ? ' · model limit' : ''}`
        : receipt?.limited
          ? 'Model limit · achieved constrained pose shown'
          : `Draft authored motion${lesson.teachingSlopeDeg ? ` · ${lesson.teachingSlopeDeg}° teaching slope` : ''} · not measured riding, snow forces or pressure`;
  if (pocketAppMode) $('scene-status').hidden = !!scene && !error;
  showBoardFlexReceipt(document, receipt?.boardFlex);
  for (const button of document.querySelectorAll('[data-lesson-edge]'))
    button.setAttribute(
      'aria-pressed',
      String(button.dataset.lessonEdge === $('working-edge').value),
    );
  $('scene').dataset.ksmAutoTune = ksmOn ? 'on' : 'off';
  $('scene').dataset.ksmSummary = JSON.stringify(result?.motion?.target?.ksmSummary ?? null);
  const stageScrubberEl = $('pk-stage-scrubber');
  if (stageScrubberEl?._syncPhase) {
    const tickBaseKey =
      completeTrackCache?.key ??
      `${lesson.id}|${opts.edge}|${opts.edgeAmplitudeDeg}|${opts.amplitude}|${opts.corridorWidthM ?? ''}|${opts.drillVariant ?? ''}`;
    const ticksKey = `${lesson.id}|${pocketStance}|${tickBaseKey}|${completeTrackCache?.rows?.length ?? 0}`;
    let ticks;
    if (stageScrubberEl._lastComputedKey === ticksKey) {
      ticks = stageScrubberEl._lastComputedTicks;
    } else {
      let tickRows = completeTrackCache?.rows ?? [];
      ticks = computePhaseTickMarkers(tickRows, { stance: pocketStance });
      if (ticks.length === 0 && lesson.family !== 'static-edging') {
        const sampled = [];
        for (let i = 0; i <= 120; i++) {
          const p = i / 120;
          const m = motionAt({ ...opts, phase: p });
          sampled.push({
            phase: p,
            boardRollDeg: m?.motion?.target?.boardRollDeg ?? 0,
            activeEdge: m?.activeEdge ?? m?.motion?.target?.edge ?? 'flat',
            airborne: Boolean(m?.hopTraverse?.airborne || m?.drill?.airborne),
          });
        }
        ticks = computePhaseTickMarkers(sampled, { stance: pocketStance });
      }
      stageScrubberEl._lastComputedKey = ticksKey;
      stageScrubberEl._lastComputedTicks = ticks;
    }
    stageScrubberEl._syncPhase({
      phase,
      durationSec: runTiming.loopDurationSec,
      phaseInfo: describeLiveTurnPhase({
        boardRollDeg: result?.motion?.target?.boardRollDeg ?? 0,
        activeEdge: result?.activeEdge ?? result?.motion?.target?.edge ?? 'flat',
        edgeAmplitudeDeg: opts.edgeAmplitudeDeg ?? lesson.edgeAmplitudeDeg ?? 20,
        airborne: Boolean(result?.hopTraverse?.airborne || result?.drill?.airborne),
      }),
      ticks,
      ticksKey,
    });
  }
  updateFeedbackNotch(document, currentFeedbackDefault());
  studentLayout.sync(lesson, result);
  refreshFeedbackState();
}
function frame(now) {
  raf = null;
  if (
    disposed ||
    suspended ||
    !playing ||
    Number($('speed').value) === 0 ||
    !visible ||
    document.hidden ||
    !$('lesson-list').hidden ||
    lesson.studioUrl ||
    lesson.pending ||
    $('scene')?.dataset?.webglContextState === 'lost'
  ) {
    last = null;
    if (document.body?.dataset) document.body.dataset.rafActive = 'false';
    return;
  }
  if (last !== null) {
    const { loopDurationSec } = resolveActiveRunTiming();
    phase =
      (phase + (Math.min(0.06, (now - last) / 1000) * Number($('speed').value)) / loopDurationSec) %
      1;
  }
  last = now;
  draw();
  raf = requestAnimationFrame(frame);
  if (document.body?.dataset) document.body.dataset.rafActive = String(raf !== null);
}
function start() {
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
  last = null;
  draw();
  if (
    !disposed &&
    !suspended &&
    playing &&
    Number($('speed').value) > 0 &&
    visible &&
    !document.hidden &&
    $('lesson-list').hidden &&
    !lesson.studioUrl &&
    !lesson.pending &&
    $('scene')?.dataset?.webglContextState !== 'lost'
  )
    raf = requestAnimationFrame(frame);
  if (document.body?.dataset) document.body.dataset.rafActive = String(raf !== null);
}
for (const id of ['board-bend', 'board-twist', 'board-flex-enabled']) $(id).oninput = draw;
$('play').onclick = () => {
  playing = !playing;
  start();
};
$('restart').onclick = () => {
  phase = 0;
  start();
};
$('scrub').oninput = () => {
  phase = Number($('scrub').value) / 1000;
  playing = false;
  start();
};
$('lesson').onchange = () => selectLesson($('lesson').value);
$('feedback-record-button').onclick = async () => {
  if (feedbackRecordBusy || feedbackConflicts.has(lesson.id)) return;
  const id = lesson.id;
  try {
    feedbackStateError = '';
    const draft = feedbackDraft();
    feedbackRecordBusy = true;
    refreshFeedbackState();
    await feedbackStates.record(draft);
    feedbackChannel?.postMessage({ lessonId: id });
  } catch (e) {
    if (e.status === 409) feedbackConflicts.add(id);
    if (lesson.id === id) feedbackStateError = `Could not record: ${e.message}`;
  } finally {
    feedbackRecordBusy = false;
    refreshFeedbackState();
  }
};
$('feedback-restore-button').onclick = () => {
  try {
    restoreRecordedFeedback();
  } catch (e) {
    feedbackStateError = `Could not restore: ${e.message}`;
    refreshFeedbackState();
  }
};
for (const button of document.querySelectorAll('[data-lesson-edge]'))
  button.onclick = () => {
    $('working-edge').value = button.dataset.lessonEdge;
    corridorCache = completeTrackCache = abstractPathCache = null;
    try {
      const url = new URL(location.href, 'http://127.0.0.1/');
      url.searchParams.set('edge', button.dataset.lessonEdge);
      history.replaceState(null, '', url);
    } catch {}
    draw();
  };
function resetStartingFeedback() {
  if (lesson.studioUrl) {
    studio.contentWindow?.postMessage(
      { type: 'teaching-feedback-default', lessonId: lesson.id },
      location.origin,
    );
    return;
  }
  if (lesson.pocketKnife) updatePocket(currentFeedbackDefault().pocketSettings);
  applyFeedbackControlsForCurrentMode({ resetSpeed: true });
  staticFootClose = false;
  staticCameraBeforeClose = null;
  $('static-foot-close').setAttribute('aria-pressed', 'false');
  if (!lesson.pocketKnife && Number.isFinite(lesson.corridorDefaultM))
    configureCorridor(currentFeedbackDefault()?.corridorWidthM ?? lesson.corridorDefaultM);
  if (lesson.unweightingChoices) {
    if (lesson.pocketKnife) pocketUnweighting = 'extension';
    else shortUnweighting = 'extension';
  }
  configureMovementAmount();
  phase = 0;
  playing = !reduced;
  start();
}
$('previous').onclick = () => selectLesson(entries[(entryIndex(lesson.id) - 1 + count) % count].id);
$('next').onclick = () => selectLesson(entries[(entryIndex(lesson.id) + 1) % count].id);
$('open-pocket').onclick = () =>
  selectLesson(lesson.pocketKnife ? 'movement-short-radius' : POCKET_KNIFE_ID);
$('pocket-course').onchange = () =>
  updatePocket({ course: $('pocket-course').value, referenceId: undefined, widthM: undefined });
$('pocket-movement').onchange = () =>
  updatePocket({
    movement: $('pocket-movement').value,
    referenceId: undefined,
    widthM: undefined,
    carvingPercent: undefined,
  });
$('pocket-lock').onchange = () => updatePocket({ locked: $('pocket-lock').checked });
$('pocket-mix').oninput = () => updatePocket({ carvingPercent: Number($('pocket-mix').value) });
$('pocket-swivel').oninput = () =>
  updatePocket({ swivelPercent: Number($('pocket-swivel').value) });
$('pocket-upper').onchange = () => updatePocket({ upper: $('pocket-upper').value });
$('show-list').onclick = () => showList(true);
$('close-list').onclick = () => showList(false);
for (const button of document.querySelectorAll('[data-unweight]'))
  button.onclick = () => {
    const samePhase = phase;
    selectLesson(button.dataset.unweight);
    phase = samePhase;
    start();
  };
for (const button of document.querySelectorAll('[data-short-unweight]'))
  button.onclick = () => {
    if (lesson.pocketKnife) pocketUnweighting = button.dataset.shortUnweight;
    else shortUnweighting = button.dataset.shortUnweight;
    configureMovementAmount();
    draw();
  };
$('toggle-controls').onclick = () => {
  const open = document.body.classList.toggle('controls-open');
  $('toggle-controls').setAttribute('aria-expanded', String(open));
};
for (const id of [
  'zoom',
  'elevation',
  'azimuth',
  'amount',
  'edge',
  'body-open',
  'working-edge',
  'counter-timing',
  'counter-twist',
  'static-foot-distance',
  'fore-aft-com',
  'knee-range',
  'dolphin-height',
  'dolphin-load',
  'dolphin-knee-delay',
])
  $(id).oninput = draw;
$('speed').oninput = start;
$('speed-side').oninput = () => {
  $('speed').value = $('speed-side').value;
  start();
};
function setCorridorWidth(value) {
  const range = corridorAllowedRange();
  const width = clampCorridorWidth(Math.round(value * 10) / 10, range);
  if (lesson.pocketKnife) {
    updatePocket({ widthM: width });
    return;
  }
  corridorChoices.set(lesson.id, { widthM: width, referenceId: $('corridor-reference').value });
  configureCorridor(width);
  draw();
}
$('corridor-width').oninput = () => setCorridorWidth(Number($('corridor-width').value));
$('corridor-less').onclick = () => setCorridorWidth(Number($('corridor-width').value) - 0.1);
$('corridor-more').onclick = () => setCorridorWidth(Number($('corridor-width').value) + 0.1);
function commitExactCorridor() {
  if ($('corridor-exact').value !== '' && Number.isFinite($('corridor-exact').valueAsNumber))
    setCorridorWidth($('corridor-exact').valueAsNumber);
  $('corridor-exact').value = Number($('corridor-width').value).toFixed(1);
}
$('corridor-exact').oninput = () => {
  if ($('corridor-exact').value !== '' && Number.isFinite($('corridor-exact').valueAsNumber))
    setCorridorWidth($('corridor-exact').valueAsNumber);
};
$('corridor-exact').onchange = commitExactCorridor;
$('corridor-exact').onblur = commitExactCorridor;
$('corridor-exact').onkeydown = (event) => {
  if (event.key === 'Enter') {
    commitExactCorridor();
    event.preventDefault();
  }
};
$('corridor-scale-toggle').onclick = () => {
  corridorFullRange = !corridorFullRange;
  configureCorridor();
  draw();
};
$('corridor-reference').onchange = () => {
  if (lesson.pocketKnife) {
    updatePocket({ referenceId: $('corridor-reference').value, widthM: undefined });
    return;
  }
  const reference = corridorReferenceById($('corridor-reference').value);
  if (reference) setCorridorWidth((reference.minM + reference.maxM) / 2);
};
$('show-corridor').onchange = draw;
$('drill-variant').onchange = () => {
  completeTrackCache = abstractPathCache = null;
  draw();
};
$('movement-guides').onchange = () => draw();
$('joints').onchange = draw;
for (const button of document.querySelectorAll('[data-view]'))
  button.onclick = () => {
    staticFootClose = false;
    staticCameraBeforeClose = null;
    $('static-foot-close').setAttribute('aria-pressed', 'false');
    const mode = button.dataset.view;
    $('elevation').value = mode === 'side' ? 5 : mode === 'overhead' ? 90 : 35;
    $('azimuth').value = mode === 'side' ? 90 : mode === 'overhead' ? 0 : -55;
    draw();
  };
$('static-foot-close').onclick = () => {
  staticFootClose = !staticFootClose;
  if (staticFootClose) {
    staticCameraBeforeClose = Object.fromEntries(
      ['zoom', 'elevation', 'azimuth'].map((id) => [id, $(id).value]),
    );
    $('zoom').value = 1.35;
    $('elevation').value = 25;
    $('azimuth').value = 0;
  } else if (staticCameraBeforeClose) {
    for (const [id, value] of Object.entries(staticCameraBeforeClose)) $(id).value = value;
    staticCameraBeforeClose = null;
  }
  draw();
};
studio.addEventListener('load', () => {
  loadedFeedbackStudio = studio.contentDocument;
  notifyStudio();
  refreshFeedbackState();
});
window.addEventListener('message', (event) => {
  if (
    event.source === parent &&
    event.origin === location.origin &&
    event.data?.type === 'teaching-visibility'
  ) {
    visible = event.data.visible;
    notifyStudio();
    start();
  }
});
document.addEventListener('visibilitychange', () => {
  notifyStudio();
  start();
  if (!document.hidden) void refreshRecordedSource();
});
window.addEventListener('focus', refreshRecordedSource);
window.addEventListener('trackk-webgl-context', (event) => {
  if (event.detail?.state === 'lost') {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
    last = null;
    if (document.body?.dataset) document.body.dataset.rafActive = 'false';
  } else if (event.detail?.state === 'restored') {
    start();
  }
});
window.addEventListener('pagehide', (event) => {
  notifyStudioHidden();
  if (raf !== null) cancelAnimationFrame(raf);
  raf = null;
  last = null;
  if (event.persisted) {
    suspended = true;
    return;
  }
  disposed = true;
  feedbackChannel?.close();
  scene?.dispose();
  scene = null;
  disposeStaticScenes();
  boardSource?.dispose();
  abstractView.dispose();
});
window.addEventListener('pageshow', (event) => {
  if (event.persisted) {
    suspended = false;
    notifyStudio();
    start();
  }
});
try {
  await feedbackStates.load();
  feedbackStatesReady = true;
} catch (e) {
  feedbackStateError = e.message;
}
try {
  boardSource = await ensureTeachingBoardSource();
  if (disposed) boardSource.dispose();
  else
    scene = createTraverseScene($('scene'), {
      createDetails: createSeriesBDrillDecorations,
      fitBoardSupport: fitSeriesBBoardSupport,
    });
} catch (e) {
  sceneError = error = e.message;
  playing = false;
}
try {
  selectLesson(lesson.id, initialUrl.searchParams.get('edge'));
} catch (e) {
  error = e?.message || String(e);
  start();
}

if (pocketAppMode) {
  const pocketApp = mountPocketApp({ document, window, onLayout: draw });
  document.getElementById('pocket-ksm-3dial')?._pkController?.setOnSelectLesson?.((id) => {
    selectLesson(id);
  });
  draw();
  const initPortTag = location.port || (location.protocol === 'https:' ? 'HTTPS' : '5180');
  document.title = `${initPortTag} · KSM Simulator · ${tabStamp}`;
  window.addEventListener('pagehide', (event) => {
    if (!event.persisted) pocketApp.dispose();
  });
  void import('./pocketInstall.js').then((module) => module.registerPocketPwa()).catch(() => {});
}
