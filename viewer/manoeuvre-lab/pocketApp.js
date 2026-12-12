// Presentation and camera input only. The existing lesson controller owns all
// slider values, animation timing, rig, scenery and feedback recipes.
import { mountPocketKsm3Dial } from './feedbackControls.js';
export const isPocketApp = (url) => {
  try {
    if (new URL(url, 'http://127.0.0.1/').searchParams.get('app') === 'pocket') return true;
  } catch {}
  return Boolean(
    globalThis.window?.__FORCE_POCKET_APP__ ||
    globalThis.document?.documentElement?.classList?.contains?.('pocket-app'),
  );
};
export const POCKET_APP_MOVEMENTS = Object.freeze(['sliding', 'carve']);
export const pocketAppSettings = (values) => ({
  ...values,
  movement: POCKET_APP_MOVEMENTS.includes(values.movement) ? values.movement : 'sliding',
});
export const pocketAppBoardFlex = (preset) => ({
  enabled: true,
  bendMm: preset.boardBendMm,
  twistDeg: preset.boardTwistDeg,
  twistLimitDeg: preset.boardTwistLimitDeg ?? 20,
});
// Keep the whole rider visible in a narrow phone pane; the authored zoom
// slider stays unchanged and still magnifies relative to that fitted view.
export const pocketCameraZoom = (zoom, width, height) =>
  width > 0 && height > 0 ? zoom * Math.min(1, width / height / 0.65) : zoom;

export function mountPocketApp({ document: doc, window: win, onLayout = () => {} }) {
  const drawer = doc.querySelector('aside'),
    scene = doc.getElementById('scene');
  const toggle = doc.getElementById('toggle-controls'),
    footer = doc.getElementById('animation-footer');
  const stage = doc.querySelector('.stage');
  const flex = doc.getElementById('board-flex-controls');
  if (flex) {
    flex.hidden = true;
    for (const input of flex.querySelectorAll('input')) input.disabled = true;
  }
  const listeners = [],
    pointers = new Map();
  let open = false,
    tap = null,
    lastTap = null;
  const listen = (target, type, handler, options) => {
    target.addEventListener(type, handler, options);
    listeners.push(() => target.removeEventListener(type, handler, options));
  };
  const element = (tag, className, text) => {
    const e = doc.createElement(tag);
    e.className = className;
    if (text) e.textContent = text;
    return e;
  };
  const dock = element('div', 'pocket-dock');
  // Upgrade 2: One-Tap On-Stage Floating Quick Pill (Play/Pause · View Toggle · Speed · Basic Reset)
  const quickPill = element('div', 'pk-stage-quick-pill');
  quickPill.id = 'pk-stage-quick-pill';
  quickPill.setAttribute('role', 'group');
  quickPill.setAttribute('aria-label', 'Quick playback and camera controls');

  const quickPlayBtn = element('button', 'pk-qp-btn pk-qp-play', '⏸');
  quickPlayBtn.id = 'pk-quick-play';
  quickPlayBtn.type = 'button';
  quickPlayBtn.setAttribute('aria-label', 'Play or pause animation');
  quickPlayBtn.setAttribute('aria-pressed', 'true');

  const quickViewBtn = element('button', 'pk-qp-btn pk-qp-view', 'Basic · Front 45°');
  quickViewBtn.id = 'pk-quick-view';
  quickViewBtn.type = 'button';
  quickViewBtn.setAttribute(
    'aria-label',
    'Cycle camera between Front 45 degrees, Tail Low, and Slope Side',
  );

  const quickSpeedBtn = element('button', 'pk-qp-btn pk-qp-speed', '1.0×');
  quickSpeedBtn.id = 'pk-quick-speed';
  quickSpeedBtn.type = 'button';
  quickSpeedBtn.setAttribute(
    'aria-label',
    'Cycle playback speed between 50%, 75%, 100%, 125%, and 150%',
  );

  const quickBasicBtn = element('button', 'pk-qp-btn pk-qp-reset', '↺');
  quickBasicBtn.id = 'pk-quick-basic';
  quickBasicBtn.type = 'button';
  quickBasicBtn.setAttribute('aria-label', 'Reset to Basic Turns');
  quickBasicBtn.title = 'Reset to Basic Turns';

  quickPill.append(quickPlayBtn, quickViewBtn, quickSpeedBtn, quickBasicBtn);
  dock.append(quickPill);

  // Upgrade 4: Live Stage-Edge Phase Scrubber with dynamic Heel Apex / Edge Change / Toe Apex ticks
  const stageScrubber = element('div', 'pk-stage-scrubber');
  stageScrubber.id = 'pk-stage-scrubber';
  stageScrubber.setAttribute('role', 'region');
  stageScrubber.setAttribute('aria-label', 'Live turn phase scrubber');
  const scrubHead = element('div', 'pk-stage-scrub-head');
  const scrubBadge = element('span', 'pk-stage-phase-badge', 'Edge Change · 0°');
  scrubBadge.id = 'pk-stage-phase-badge';
  scrubBadge.dataset.phaseKind = 'edge-change';
  const scrubNudgeWrap = element('div', 'pk-stage-scrub-nudge');
  const scrubPrevBtn = element('button', 'pk-scrub-step-btn', '−');
  scrubPrevBtn.id = 'pk-scrub-prev';
  scrubPrevBtn.type = 'button';
  scrubPrevBtn.setAttribute('aria-label', 'Step back 1 percent in turn');
  const scrubTime = element('span', 'pk-stage-time', '0:00');
  scrubTime.id = 'pk-stage-time';
  const scrubNextBtn = element('button', 'pk-scrub-step-btn', '+');
  scrubNextBtn.id = 'pk-scrub-next';
  scrubNextBtn.type = 'button';
  scrubNextBtn.setAttribute('aria-label', 'Step forward 1 percent in turn');
  scrubNudgeWrap.append(scrubPrevBtn, scrubTime, scrubNextBtn);
  scrubHead.append(scrubBadge, scrubNudgeWrap);

  const scrubTrackWrap = element('div', 'pk-stage-scrub-track');
  const scrubTicks = element('div', 'pk-stage-phase-ticks');
  scrubTicks.id = 'pk-stage-phase-ticks';
  scrubTicks.setAttribute('aria-hidden', 'true');
  const stagePhaseInput = element('input', 'pk-stage-phase-input');
  stagePhaseInput.id = 'pk-stage-phase';
  stagePhaseInput.type = 'range';
  stagePhaseInput.min = '0';
  stagePhaseInput.max = '1000';
  stagePhaseInput.step = '1';
  stagePhaseInput.value = '0';
  stagePhaseInput.setAttribute('aria-label', 'Scrub through Heel Apex, Edge Change, and Toe Apex');
  scrubTrackWrap.append(scrubTicks, stagePhaseInput);
  stageScrubber.append(scrubHead, scrubTrackWrap);

  let isStageScrubbing = false;
  let lastStageTicksKey = '';
  const commitStageScrub = (rawVal) => {
    const clamped = Math.max(0, Math.min(1000, Math.round(Number(rawVal) || 0)));
    stagePhaseInput.value = String(clamped);
    const origScrub = doc.getElementById('scrub');
    if (origScrub) {
      origScrub.value = String(clamped);
      origScrub.dispatchEvent(new win.Event('input', { bubbles: true }));
    }
  };
  listen(stagePhaseInput, 'pointerdown', () => {
    isStageScrubbing = true;
  });
  listen(stagePhaseInput, 'mousedown', () => {
    isStageScrubbing = true;
  });
  listen(
    stagePhaseInput,
    'touchstart',
    () => {
      isStageScrubbing = true;
    },
    { passive: true },
  );
  for (const endEv of ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'change']) {
    listen(stagePhaseInput, endEv, () => {
      isStageScrubbing = false;
    });
  }
  listen(stagePhaseInput, 'input', () => commitStageScrub(stagePhaseInput.value));
  scrubPrevBtn.onclick = () => commitStageScrub((Number(stagePhaseInput.value) - 10 + 1000) % 1000);
  scrubNextBtn.onclick = () => commitStageScrub((Number(stagePhaseInput.value) + 10) % 1000);

  stageScrubber._syncPhase = ({
    phase = 0,
    durationSec = 20,
    phaseInfo,
    ticks = [],
    ticksKey = '',
  } = {}) => {
    if (!isStageScrubbing) {
      stagePhaseInput.value = String(Math.max(0, Math.min(1000, Math.round(phase * 1000))));
    }
    const sec = Math.floor(Math.max(0, phase) * Math.max(1, durationSec));
    scrubTime.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    if (phaseInfo) {
      scrubBadge.textContent = `${phaseInfo.label} · ${phaseInfo.degText}`;
      scrubBadge.dataset.phaseKind = phaseInfo.kind;
    }
    if (ticksKey && ticksKey !== lastStageTicksKey) {
      lastStageTicksKey = ticksKey;
      scrubTicks.replaceChildren();
      for (const tick of ticks) {
        const mark = element('span', `pk-phase-tick pk-tick-${tick.kind}`);
        mark.style.left = `${(Math.max(0, Math.min(1, tick.phase)) * 100).toFixed(2)}%`;
        mark.title = tick.label;
        const lbl = element('em', 'pk-phase-tick-lbl', tick.shortLabel);
        mark.append(lbl);
        scrubTicks.append(mark);
      }
    }
  };

  const heading = element('div', 'pocket-drawer-heading');
  const title = element('span', 'pocket-drawer-title', 'Pocket Knife');
  title.id = 'pocket-drawer-title';
  const backdrop = element('button', 'pocket-backdrop');
  backdrop.type = 'button';
  backdrop.tabIndex = -1;
  backdrop.setAttribute('aria-label', 'Hide controls');
  backdrop.hidden = true;
  const hint = element('p', 'pocket-gesture-hint', 'Drag to orbit · pinch · 2× tap reset');

  // V6.9 Upper-Left Mini-Dashboard HUD (rider-selectable turn settings only)
  const stageHud = element('section', 'pk-stage-hud');
  stageHud.id = 'pk-stage-hud';
  stageHud.setAttribute('aria-label', 'Active turn settings');
  const hudHead = element('div', 'pk-hud-head');
  const hudLevel = element('span', 'pk-hud-level', 'Custom');
  hudLevel.id = 'pk-hud-level';
  const hudTurn = element('span', 'pk-hud-turn', 'Regular');
  hudTurn.id = 'pk-hud-turn';
  hudHead.append(hudLevel, hudTurn);

  const hudGrid = element('div', 'pk-hud-grid');
  const makeHudRow = (labelText, valueId, initialValue) => {
    const row = element('div', 'pk-hud-row');
    const lbl = element('span', 'pk-hud-label', labelText);
    const val = element('span', 'pk-hud-value', initialValue);
    val.id = valueId;
    row.append(lbl, val);
    return { row, val };
  };
  const hudSizeRow = makeHudRow('Turn Size', 'pk-hud-size', '3.5 m');
  const hudStyleRow = makeHudRow('Turn Style', 'pk-hud-style', 'Sliding · 0%');
  const hudAngRow = makeHudRow('Ang · Incl', 'pk-hud-ang', 'Balanced · 50%');
  hudGrid.append(hudSizeRow.row, hudStyleRow.row, hudAngRow.row);

  const hudJoints = element('div', 'pk-hud-joints');
  hudJoints.id = 'pk-hud-joints';
  hudJoints.innerHTML =
    '<span class="pk-hud-joints-lbl">Joints</span>' +
    '<span class="pk-hud-dot-item"><i class="pk-hud-dot pk-hud-dot-still"></i>Still</span>' +
    '<span class="pk-hud-dot-item"><i class="pk-hud-dot pk-hud-dot-active"></i>Turning</span>';
  stageHud.append(hudHead, hudGrid, hudJoints);

  // V6.9 Standard Trackk KSM Sim Broadcast Watermark (visual twin of KSM VISION)
  const watermark = element('div', 'pk-ksm-watermark');
  watermark.id = 'pk-ksm-watermark';
  watermark.setAttribute('aria-label', 'Trackk KSM Sim');
  watermark.innerHTML =
    '<span class="pk-wm-badge" aria-hidden="true">kk</span>' +
    '<span class="pk-wm-word">trackk</span>' +
    '<span class="pk-wm-dot" aria-hidden="true">·</span>' +
    '<span class="pk-wm-tag">KSM SIM</span>';
  const splash = element('div', 'pocket-splash');
  splash.id = 'pocket-splash';
  splash.setAttribute('role', 'status');
  splash.setAttribute('aria-label', 'Trackk Pocket Knife');
  splash.innerHTML =
    '<div class="pocket-splash-card">' +
    '<svg class="pocket-splash-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3245.0574661404426 850.0" aria-hidden="true"><g transform="translate(-43.27375590140929,780.0)"><path d="M327.29954750663984 8.0Q237.2995475066398 8.0 188.47579186338032 -14.0Q139.6520362201208 -36.0 126.49242086529193 -87.0Q113.33280551046306 -138.0 131.825226375755 -225.0L173.2737559014093 -420.0H93.27375590140929L121.33122204185221 -552.0H202.33122204185221L232.9393669223354 -696.0H400.9393669223354L370.33122204185224 -552.0H521.3312220418522L493.2737559014093 -420.0H341.2737559014093L298.7624435674049 -220.0Q290.897850785614 -183.0 306.2529978330486 -163.5Q321.60814488048317 -144.0 358.60814488048317 -144.0H434.60814488048317L402.29954750663984 8.0Z" fill="#ffffff"/><path d="M454.0 0.0 571.3312220418522 -552.0H715.3312220418522L673.882692516198 -357.0Q699.7374436964798 -441.0 750.002941464991 -494.0Q812.0316745352125 -560.0 903.0316745352123 -560.0H925.0316745352123L891.8728509146889 -404.0H849.8728509146889Q788.8728509146889 -404.0 748.3584843795782 -371.0Q707.8441178444675 -338.0 694.6656110209261 -276.0L636.0 0.0Z" fill="#ffffff"/><path d="M1164.0 0.0 1185.8933258520124 -103.0Q1175.854751180282 -84.0 1163.4538461935615 -68.0Q1131.9515837267606 -28.0 1087.9878959316902 -7.0Q1044.0242081366196 14.0 986.0242081366196 14.0Q928.0242081366197 14.0 887.4878959316902 -7.0Q846.9515837267606 -28.0 829.8475679127265 -67.5Q812.7435520986924 -107.0 824.4341629905435 -162.0Q837.6126698140849 -224.0 878.7960974383808 -262.5Q919.9795250626767 -301.0 981.8055431727371 -319.0Q1043.6315612827975 -337.0 1118.6315612827975 -337.0H1205.6315612827975Q1213.2835975029184 -373.0 1200.3221721746486 -392.0Q1186.148190284709 -410.0 1146.148190284709 -410.0Q1127.148190284709 -410.0 1089.935633723039 -409.0Q1052.723077161369 -408.0 1011.297964038029 -406.0Q969.8728509146889 -404.0 935.4477377913489 -402.0L967.7563351651922 -554.0Q992.1814482885322 -556.0 1025.6065614118725 -558.0Q1059.0316745352125 -560.0 1094.7442310968825 -561.0Q1130.4567876585525 -562.0 1160.4567876585525 -562.0Q1245.4567876585525 -562.0 1299.6428736168018 -537.0Q1353.8289595750514 -512.0 1374.7011314915503 -462.0Q1395.573303408049 -412.0 1379.2064481594575 -335.0L1308.0 0.0ZM1185.6512444858154 -243.0H1098.6512444858154Q1061.6512444858154 -243.0 1037.71894809492 -224.5Q1013.7866517040245 -206.0 1007.1973982922539 -175.0Q1000.8207014421532 -145.0 1016.8884050512578 -126.5Q1032.9561086603624 -108.0 1069.9561086603624 -108.0Q1093.9561086603624 -108.0 1114.2628394345575 -116.5Q1134.5695702087528 -125.0 1151.0332580038232 -146.0Q1167.4969457988936 -167.0 1177.3615385806845 -204.0Z" fill="#ffffff"/><path d="M1629.7488687665996 20.0Q1557.7488687665996 20.0 1509.743947965845 -3.5Q1461.7390271650906 -27.0 1434.7412896318915 -67.0Q1407.7435520986924 -107.0 1401.0839367438634 -158.0Q1394.4243213890345 -209.0 1406.1149322808858 -264.0L1410.3660635142862 -284.0Q1422.6943440911475 -342.0 1452.2472852979886 -394.0Q1481.8002265048299 -446.0 1526.3024889716307 -486.0Q1570.8047514384316 -526.0 1628.6935523568422 -549.0Q1686.5823532752527 -572.0 1755.5823532752527 -572.0Q1831.5823532752527 -572.0 1883.205656425152 -542.0Q1934.8289595750514 -512.0 1958.1697400873752 -459.5Q1981.510520599699 -407.0 1971.0566744061375 -339.0H1793.0566744061375Q1797.0710409412482 -372.0 1780.4598418596588 -395.0Q1763.8486427780692 -418.0 1722.8486427780692 -418.0Q1687.8486427780692 -418.0 1661.522624668009 -400.0Q1635.1966065579486 -382.0 1617.3947965845077 -350.0Q1599.592986611067 -318.0 1590.240497897586 -274.0Q1581.5256788691152 -233.0 1584.2238688956745 -201.0Q1586.9220589222336 -169.0 1605.7023190930083 -151.5Q1624.482579263783 -134.0 1662.482579263783 -134.0Q1690.482579263783 -134.0 1711.6081448804832 -144.0Q1732.7337104971834 -154.0 1747.6660068880788 -172.5Q1762.5983032789743 -191.0 1770.9122173207247 -216.0H1948.9122173207247Q1930.0332580038232 -146.0 1883.267760235312 -93.0Q1836.5022624668009 -40.0 1771.1255656167002 -10.0Q1705.7488687665996 20.0 1629.7488687665996 20.0Z" fill="#ffffff"/><path d="M2339.0 0.0 2230.8395929108656 -258.0H2183.8395929108656L2129.0 0.0H1947.0L2102.1662900191163 -730.0H2284.1662900191163L2191.7041856926567 -295.0L2435.331222041852 -552.0H2625.331222041852L2401.167873487727 -316.0L2542.0 0.0Z" fill="#9bcc15"/><path d="M2952.0 0.0 2843.8395929108656 -258.0H2796.8395929108656L2742.0 0.0H2560.0L2715.1662900191163 -730.0H2897.1662900191163L2804.7041856926567 -295.0L3048.331222041852 -552.0H3238.331222041852L3014.167873487727 -316.0L3155.0 0.0Z" fill="#9bcc15"/></g></svg>' +
    '<span class="pocket-splash-sub">POCKET KNIFE</span>' +
    '</div>';
  const setTimer = win?.setTimeout ? win.setTimeout.bind(win) : setTimeout;
  const clearTimer = win?.clearTimeout ? win.clearTimeout.bind(win) : clearTimeout;
  const splashFadeTimer = setTimer(() => {
    splash.classList.add('pocket-splash-out');
  }, 1000);
  const splashHideTimer = setTimer(() => {
    splash.hidden = true;
  }, 1350);
  splashFadeTimer?.unref?.();
  splashHideTimer?.unref?.();
  doc.getElementById('animation-main').append(backdrop);
  stage?.append(stageHud, watermark, stageScrubber);
  doc.body.append(dock, hint, splash);
  heading.append(title);
  drawer.prepend(heading);
  heading.after(footer);
  // Pocket Knife always starts at 1.0x (100%) instead of the legacy 0.5x authoring slow-mo default.
  const initSpeedEl = doc.getElementById('speed');
  if (initSpeedEl && Number(initSpeedEl.value) === 0.5) {
    initSpeedEl.value = '1';
    const initSpeedSide = doc.getElementById('speed-side');
    if (initSpeedSide) initSpeedSide.value = '1';
  }
  const pk3Dial = mountPocketKsm3Dial(doc, { window: win, onSync: onLayout });
  const syncStageHud = () => {
    const hud = pk3Dial?.getHudState?.();
    if (!hud) return;
    hudLevel.textContent = hud.levelBadge;
    hudTurn.textContent = hud.turnLabel;
    hudSizeRow.val.textContent = hud.sizeText;
    hudStyleRow.val.textContent = hud.styleText;
    hudAngRow.val.textContent = hud.angText;
    hudJoints.hidden = !hud.jointsOn;
  };
  stageHud._syncStageHud = syncStageHud;
  const syncQuickPill = () => {
    const state = pk3Dial?.getQuickPillState?.();
    if (!state) return;
    quickPlayBtn.textContent = state.isPlaying ? '⏸' : '▶';
    quickPlayBtn.setAttribute('aria-pressed', String(state.isPlaying));
    quickViewBtn.textContent = `${state.modeLabel} · ${state.viewLabel}`;
    quickViewBtn.setAttribute(
      'aria-pressed',
      String(Boolean(state.isTailLow || state.isSlopeSide)),
    );
    quickSpeedBtn.textContent = state.speedLabel;
    syncStageHud();
  };
  quickPill._syncQuickPill = syncQuickPill;
  const jointsCheckbox = doc.getElementById('joints');
  if (jointsCheckbox) listen(jointsCheckbox, 'change', syncStageHud);
  quickPlayBtn.onclick = () => {
    doc.getElementById('play')?.click?.();
    pk3Dial?.sync?.();
    syncQuickPill();
  };
  quickViewBtn.onclick = () => {
    pk3Dial?.toggleCameraQuick?.();
    syncQuickPill();
  };
  quickSpeedBtn.onclick = () => {
    pk3Dial?.cycleSpeed?.();
    syncQuickPill();
  };
  quickBasicBtn.onclick = () => {
    pk3Dial?.resetBasicTurns?.();
    syncQuickPill();
  };
  if (pk3Dial?.root) {
    pk3Dial.root.hidden = false;
    footer.after(pk3Dial.root);
    pk3Dial.unlockAndFullScale();
    pk3Dial.sync();
  }
  syncQuickPill();
  drawer.id = 'pocket-drawer';
  drawer.setAttribute('role', 'dialog');
  drawer.setAttribute('aria-labelledby', title.id);
  toggle.setAttribute('aria-controls', drawer.id);
  toggle.type = 'button';
  doc.documentElement.classList.add('pocket-app');
  const cameraIds = ['zoom', 'elevation', 'azimuth'];
  const camera = Object.fromEntries(cameraIds.map((id) => [id, doc.getElementById(id)]));
  for (const id of cameraIds) {
    if (camera[id]) camera[id].step = 'any';
  }
  const home = Object.fromEntries(cameraIds.map((id) => [id, Number(camera[id].value)]));
  const live = { ...home };
  let internalWrite = false,
    pinch = null,
    touchPinch = null,
    gestureStartZoom = null;
  for (const id of cameraIds) {
    listen(camera[id], 'input', () => {
      if (!internalWrite) live[id] = Number(camera[id].value);
    });
    listen(camera[id], 'change', () => {
      if (!internalWrite) live[id] = Number(camera[id].value);
    });
  }
  function value(id, next) {
    const input = camera[id];
    if (!Number.isFinite(next)) return;
    const clamped = Math.min(Number(input.max), Math.max(Number(input.min), next));
    live[id] = clamped;
    internalWrite = true;
    try {
      input.value = String(clamped);
      input.dispatchEvent(new win.Event('input', { bubbles: true }));
    } finally {
      internalWrite = false;
    }
  }
  function reset() {
    if (
      doc.body?.dataset?.pocketCameraView === 'tail-low' ||
      doc.body?.dataset?.pocketCameraView === 'slope-side'
    ) {
      doc.body.dataset.pocketCameraView = 'orbit';
      doc.getElementById('pocket-ksm-3dial')?._pkController?.sync?.();
      quickPill._syncQuickPill?.();
    }
    for (const id of cameraIds) value(id, home[id]);
  }
  function clearPointers() {
    for (const id of pointers.keys())
      if (scene.hasPointerCapture?.(id)) scene.releasePointerCapture(id);
    pointers.clear();
    pinch = null;
    touchPinch = null;
    gestureStartZoom = null;
    tap = null;
    lastTap = null;
  }
  function setOpen(next, { focus = true } = {}) {
    clearPointers();
    open = next;
    drawer.hidden = !open;
    drawer.inert = !open;
    backdrop.hidden = !open;
    stage.inert = open;
    doc.documentElement.classList.toggle('pocket-drawer-open', open);
    toggle.textContent = open ? '← Back to Rider' : 'Controls';
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      heading.append(toggle);
      drawer.setAttribute('aria-modal', 'true');
    } else {
      dock.append(toggle);
      drawer.removeAttribute('aria-modal');
    }
    if (focus) toggle.focus({ preventScroll: true });
    onLayout();
  }
  toggle.onclick = () => setOpen(!open);
  listen(backdrop, 'click', () => setOpen(false));
  listen(doc, 'keydown', (event) => {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key !== 'Tab') return;
    const simplified =
      doc.documentElement.classList.contains('pocket-ksm-simplified') ||
      doc.body?.classList?.contains('pocket-ksm-simplified');
    const hasLayout = (drawer.getBoundingClientRect?.()?.width ?? 0) > 0;
    const controls = [...drawer.querySelectorAll('button,input,select,summary,a[href]')].filter(
      (e) => {
        const closed = e.closest('details:not([open])');
        if (
          e.disabled ||
          e.type === 'hidden' ||
          e.closest('[hidden]') ||
          (closed && e !== closed.querySelector('summary'))
        ) {
          return false;
        }
        if (simplified && !e.closest('.pocket-drawer-heading, #pocket-ksm-3dial')) {
          return false;
        }
        if (hasLayout) {
          if ((e.getClientRects?.()?.length ?? 0) === 0) return false;
          if (win.getComputedStyle?.(e)?.visibility === 'hidden') return false;
        }
        return true;
      },
    );
    const first = controls[0],
      last = controls.at(-1);
    const active = doc.activeElement;
    if (event.shiftKey && (active === first || !controls.includes(active))) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && (active === last || !controls.includes(active))) {
      event.preventDefault();
      first?.focus();
    }
  });
  const distance = (points) => Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  listen(scene, 'pointerdown', (event) => {
    if (open || (event.pointerType === 'mouse' && event.button !== 0) || event.button > 0) return;
    if (event.pointerType === 'mouse') pointers.clear();
    if (pointers.size >= 2) return;
    live.zoom = Number(camera.zoom.value);
    live.elevation = Number(camera.elevation.value);
    live.azimuth = Number(camera.azimuth.value);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      scene.setPointerCapture?.(event.pointerId);
    } catch {}
    tap = pointers.size === 1 ? { x: event.clientX, y: event.clientY, time: Date.now() } : null;
    if (pointers.size === 2) {
      const span = distance([...pointers.values()]);
      pinch = span > 4 ? { span, zoom: live.zoom } : null;
      lastTap = null;
      tap = null;
    }
  });
  listen(scene, 'pointermove', (event) => {
    if (open || !pointers.has(event.pointerId)) return;
    const old = pointers.get(event.pointerId),
      before = [...pointers.values()];
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (tap && Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8) tap = null;
    if (pointers.size === 2) {
      const curSpan = distance([...pointers.values()]);
      if (pinch && pinch.span > 4) {
        value('zoom', (pinch.zoom * curSpan) / pinch.span);
      } else {
        const span = distance(before);
        if (span > 4) value('zoom', (live.zoom * curSpan) / span);
        if (curSpan > 4) pinch = { span: curSpan, zoom: live.zoom };
      }
    } else if (!tap) {
      const curSpecialCam = doc.body?.dataset?.pocketCameraView;
      if (curSpecialCam === 'tail-low' || curSpecialCam === 'slope-side') {
        // Seed orbit angles + FOV-matched zoom from the live Tail Low / Slope Side pose once past tap threshold (>8 px).
        const seedAz = Number(scene?.dataset?.tailCamOrbitAz);
        const seedEl = Number(scene?.dataset?.tailCamOrbitEl);
        const seedZoom = Number(scene?.dataset?.tailCamOrbitZoom);
        if (Number.isFinite(seedAz)) live.azimuth = seedAz;
        if (Number.isFinite(seedEl)) live.elevation = seedEl;
        if (Number.isFinite(seedZoom)) {
          const aspectScale =
            scene.clientWidth > 0 && scene.clientHeight > 0
              ? Math.min(1, scene.clientWidth / scene.clientHeight / 0.65)
              : 1;
          value('zoom', seedZoom / Math.max(0.25, aspectScale));
        }
        doc.body.dataset.pocketCameraView = 'orbit';
        doc.getElementById('pocket-ksm-3dial')?._pkController?.sync?.();
        quickPill._syncQuickPill?.();
      }
      const az = live.azimuth + (event.clientX - old.x) * 0.35;
      value('azimuth', ((((az + 180) % 360) + 360) % 360) - 180);
      value('elevation', live.elevation + (event.clientY - old.y) * 0.25);
    }
    event.preventDefault();
  });
  function end(event) {
    if (!pointers.has(event.pointerId)) return;
    if (event.type === 'pointerup' && tap && Date.now() - tap.time < 300) {
      if (
        lastTap &&
        Date.now() - lastTap.time < 350 &&
        Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 30
      ) {
        reset();
        lastTap = null;
      } else lastTap = { ...tap, time: Date.now() };
    } else lastTap = null;
    pointers.delete(event.pointerId);
    pinch = null;
    tap = null;
    try {
      if (scene.hasPointerCapture?.(event.pointerId)) scene.releasePointerCapture(event.pointerId);
    } catch {}
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(scene, type, end);
  listen(
    scene,
    'touchstart',
    (event) => {
      if (open || event.touches?.length !== 2) return;
      const [t0, t1] = event.touches;
      const span = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      live.zoom = Number(camera.zoom.value);
      touchPinch = span > 4 ? { span, zoom: live.zoom } : null;
    },
    { passive: true },
  );
  listen(
    scene,
    'touchmove',
    (event) => {
      if (open || event.touches?.length !== 2 || pointers.size >= 2) return;
      const [t0, t1] = event.touches;
      const curSpan = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY);
      if (touchPinch && touchPinch.span > 4) {
        event.preventDefault();
        value('zoom', (touchPinch.zoom * curSpan) / touchPinch.span);
      } else if (curSpan > 4) {
        live.zoom = Number(camera.zoom.value);
        touchPinch = { span: curSpan, zoom: live.zoom };
      }
    },
    { passive: false },
  );
  listen(
    scene,
    'touchend',
    () => {
      touchPinch = null;
    },
    { passive: true },
  );
  listen(
    scene,
    'gesturestart',
    (event) => {
      if (open) return;
      event.preventDefault();
      live.zoom = Number(camera.zoom.value);
      gestureStartZoom = live.zoom;
    },
    { passive: false },
  );
  listen(
    scene,
    'gesturechange',
    (event) => {
      if (open || pointers.size >= 2 || touchPinch) return;
      event.preventDefault();
      if (Number.isFinite(event.scale) && event.scale > 0 && Number.isFinite(gestureStartZoom)) {
        value('zoom', gestureStartZoom * event.scale);
      }
    },
    { passive: false },
  );
  listen(
    scene,
    'gestureend',
    () => {
      gestureStartZoom = null;
    },
    { passive: true },
  );
  listen(scene, 'dblclick', (event) => {
    if (!open) {
      event.preventDefault();
      reset();
    }
  });
  listen(
    scene,
    'wheel',
    (event) => {
      if (!open) {
        event.preventDefault();
        const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
        const gain = event.ctrlKey ? 0.012 : 0.002;
        value('zoom', live.zoom * Math.exp(-delta * gain));
      }
    },
    { passive: false },
  );
  listen(win, 'blur', clearPointers);
  listen(win, 'pagehide', clearPointers);
  setOpen(false, { focus: false });
  return {
    dispose() {
      clearTimer(splashFadeTimer);
      clearTimer(splashHideTimer);
      splash.remove?.();
      stageHud.remove?.();
      watermark.remove?.();
      stageScrubber.remove?.();
      dock.remove?.();
      hint.remove?.();
      backdrop.remove?.();
      clearPointers();
      listeners.forEach((remove) => remove());
    },
    setOpen,
  };
}
