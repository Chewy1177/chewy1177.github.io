// Abstract companions for authored lessons. The caller owns playback and
// supplies the same result/pose used by Monty; this renderer has no motion clock.
import { whippedSin, buildAttenuatedStream } from './feedbackControls.js';
const finite = (values) => values.every(Number.isFinite);
const point = (p) => p && finite([p.x, p.y]);
const relative = (p, reference) => ({ x: p.x - reference.x, y: p.y - reference.y });
const deg = (radians) => (radians * 180) / Math.PI;

// Read the solved bones already displayed by Monty. This adds no rider model
// or solve and never changes a bone, posture, recording or sensor default.
export function achievedAbstractGeometry(rider, assembly, headingRad = 0) {
  if (!rider?.bones?.Hips || !assembly || !Number.isFinite(headingRad)) return null;
  const names = [
    'Hips',
    'Chest',
    'LeftAnkle',
    'RightAnkle',
    'LeftKnee',
    'RightKnee',
    'LeftHip',
    'RightHip',
    'LeftShoulder',
    'RightShoulder',
  ];
  const origin = assembly.getWorldPosition(rider.bones.Hips.position.clone());
  const ground = (p) => {
    const x = p.x - origin.x,
      z = p.z - origin.z;
    return {
      x: x * Math.cos(headingRad) - z * Math.sin(headingRad),
      y: p.y,
      z: x * Math.sin(headingRad) + z * Math.cos(headingRad),
    };
  };
  const local = {},
    flat = {};
  for (const name of names) {
    const bone = rider.bones[name];
    if (!bone) return null;
    const p = bone.getWorldPosition(bone.position.clone());
    local[name] = assembly.worldToLocal(p.clone()).toArray();
    flat[name] = ground(p);
  }
  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
  const ankles = mid(flat.LeftAnkle, flat.RightAnkle),
    hips = flat.Hips,
    chest = flat.Chest;
  const axis = (a, b) => deg(Math.atan2(a.x - b.x, a.z - b.z));
  const localAxis = (a, b) => deg(Math.atan2(a[0] - b[0], a[2] - b[2]));
  return {
    source: 'achieved-monty-bones',
    measured: false,
    local,
    flat,
    legsLeanDeg: deg(Math.atan2(hips.x - ankles.x, hips.y - ankles.y)),
    trunkLeanDeg: deg(Math.atan2(chest.x - hips.x, chest.y - hips.y)),
    shoulderGroundYawDeg: axis(flat.LeftShoulder, flat.RightShoulder) + deg(headingRad),
    hipGroundYawDeg: axis(flat.LeftHip, flat.RightHip) + deg(headingRad),
    shoulderBoardYawDeg: localAxis(local.LeftShoulder, local.RightShoulder),
    hipBoardYawDeg: localAxis(local.LeftHip, local.RightHip),
    foreAftM: local.Hips[2] - (local.LeftAnkle[2] + local.RightAnkle[2]) / 2,
    hipHeightM: hips.y,
  };
}

export function sampleAbstractPath(at, count = 192) {
  const rows = [];
  for (let i = 0; i <= count; i++) {
    const r = at(i / count);
    if (!point(r?.position) || !Number.isFinite(r.position.z)) return null;
    rows.push({
      phase: i / count,
      x: r.position.x,
      z: r.position.z,
      ...(r.trackEnvelope ? { left: r.trackEnvelope[0], right: r.trackEnvelope[1] } : {}),
      ...(r.powerPendulum ? { comparisonX: r.powerPendulum.comparisonPosition.x } : {}),
      ...(r.hopTraverse
        ? {
            airborne: r.hopTraverse.airborne,
            liftM: r.hopTraverse.liftM,
            impulse: r.hopTraverse.impulse,
          }
        : {}),
      ...(r.drill ? { airborne: r.drill.airborne, contact: r.drill.contact } : {}),
    });
  }
  return rows;
}

export function abstractTeachingKind(lesson) {
  const id = lesson.pocketSourceLessonId ?? lesson.id;
  if (lesson.seriesBDrill) return 'series-b-drill';
  return lesson.family === 'static-edging'
    ? 'static-edging'
    : lesson.variant === 'hop-traverse'
      ? 'hop-traverse'
      : lesson.variant === 'power-pendulum'
        ? 'power-pendulum'
        : lesson.family === 'garland'
          ? 'garland'
          : lesson.family === 'j-turn'
            ? 'j-turn'
            : lesson.variant === 'moustache'
              ? 'moustache'
              : id === 'movement-lower-body-steering'
                ? 'steering'
                : ['movement-coupled-body-rotation', 'movement-counter-rotation'].includes(id)
                  ? 'rotation'
                  : ['movement-inclination', 'movement-angulation'].includes(id)
                    ? 'tilt'
                    : id === 'movement-fore-aft-body-movement' ||
                        lesson.variant === 'fore-aft-blocks'
                      ? 'fore-aft'
                      : [
                            'movement-extension-transition',
                            'movement-retraction-transition',
                            'movement-mid-weighting',
                          ].includes(id)
                        ? 'transfer'
                        : id === 'movement-open'
                          ? 'opening'
                          : 'path';
}
export function lessonTeachingSnapshot(lesson, result, receipt = null, fullPath = []) {
  const target = result?.motion?.target;
  if (!target || !finite([target.phase, result.headingRad, target.boardRollDeg])) return null;
  if (target.lowerBodySteering && lesson.series !== 'B' && lesson.family !== 'garland')
    return { ...lowerBodySteeringSnapshot(result), lessonId: lesson.id };
  const id = lesson.pocketSourceLessonId ?? lesson.id,
    geometry = receipt?.abstractGeometry,
    kind = abstractTeachingKind(lesson);
  const tacticKinds = ['garland', 'j-turn', 'moustache', 'power-pendulum', 'hop-traverse'];
  const common = {
    kind,
    lessonId: lesson.id,
    title: lesson.title,
    phase: target.phase,
    source: 'authored-path-and-achieved-monty-bones',
    measured: false,
    edge: result.activeEdge ?? target.edge,
    rollDeg: target.boardRollDeg,
    headingRad: result.headingRad,
    geometry,
    comHeightM: receipt?.comSnowHeight ?? receipt?.com?.[1] ?? null,
    comForeAftM: receipt?.comForeAftM ?? null,
    steadyComHeightM: target.downUnweighting?.targetHeightM ?? null,
    limited: receipt?.limited === true,
    ksmAutoTune: target.ksmAutoTune === true,
    ksmSummary: target.ksmSummary ?? null,
    leftFlex: receipt?.joints
      ? ['LeftAnkle', 'LeftKnee', 'LeftHip'].map(
          (name, i) => receipt.joints[name]?.[i === 0 ? 'dorsiflexion' : 'flexion'] ?? null,
        )
      : null,
  };
  if (kind === 'series-b-drill')
    return {
      ...common,
      drill: result.drill,
      steering: target.lowerBodySteering,
      path: fullPath,
      position: result.position,
      travel: result.travelDirection,
      description: result.description,
    };
  if (!['path', ...tacticKinds].includes(kind) && !geometry)
    return { ...common, kind: 'unavailable' };
  if (kind === 'path' || tacticKinds.includes(kind)) {
    if (!point(result.position) || !Number.isFinite(result.position.z) || !fullPath.length)
      return { ...common, kind: 'unavailable' };
    const radiusView = [
      'movement-short-radius',
      'movement-medium-radius',
      'movement-large-radius',
    ].includes(id);
    const turns = 2 * (result.sequence?.cycles ?? lesson.cycles ?? 4),
      index = Math.min(turns - 1, Math.floor(target.phase * turns));
    const pathRows = radiusView
      ? fullPath.filter(
          (p) => p.phase >= index / turns - 1e-8 && p.phase <= (index + 1) / turns + 1e-8,
        )
      : fullPath;
    const pathSnapshot = {
      ...common,
      path: pathRows,
      position: { ...result.position },
      travel: { ...result.travelDirection },
      radiusView,
    };
    if (tacticKinds.includes(kind)) {
      const { cyclePhase, cycleIndex, cycles } = result.sequence;
      const boardPlanAxis = { x: -Math.cos(result.headingRad), y: Math.sin(result.headingRad) };
      const travelLength = Math.hypot(result.travelDirection.x, result.travelDirection.z);
      const travelEndSign =
        Number.isFinite(travelLength) && travelLength > 1e-8
          ? boardPlanAxis.x * -result.travelDirection.z +
              boardPlanAxis.y * result.travelDirection.x >=
            0
            ? 1
            : -1
          : null;
      const stage =
        kind === 'hop-traverse'
          ? result.hopTraverse.stage
          : kind === 'power-pendulum'
            ? result.powerPendulum.stage
            : kind === 'garland'
              ? cyclePhase < 0.08 || cyclePhase > 0.92
                ? 'Traverse'
                : cyclePhase <= 0.5
                  ? 'Release & steer towards the fall line'
                  : 'Re-engage & steer back across the hill'
              : kind === 'j-turn'
                ? cyclePhase <= 0.22
                  ? 'Straight glide on flat base'
                  : cyclePhase < 0.85
                    ? 'Engage uphill edge & steer across hill'
                    : 'Decelerate & stop across the slope'
                : result.motion.target.moustacheStage;
      return {
        ...pathSnapshot,
        ...(kind === 'power-pendulum'
          ? { comparisonPath: fullPath.map((p) => ({ ...p, x: p.comparisonX })) }
          : {}),
        ...(kind === 'hop-traverse' ? { hopTraverse: result.hopTraverse } : {}),
        cyclePhase,
        cycleIndex,
        cycles,
        boardPlanAxis,
        travelEndSign,
        uphillEdgeSide: Math.sign(result.motion.pivot.x),
        fallLineAngleDeg: deg(Math.acos(Math.max(-1, Math.min(1, result.travelDirection.x)))),
        stage,
      };
    }
    return pathSnapshot;
  }
  return result.foreAftRiding ? { ...common, foreAftRiding: { ...result.foreAftRiding } } : common;
}

export function lowerBodySteeringSnapshot(result) {
  const target = result?.motion?.target,
    cue = target?.lowerBodySteering;
  if (
    !cue ||
    !finite([target.phase, result.headingRad, cue.ankleCueDeg, cue.kneeCueDeg, cue.hipCueDeg])
  )
    return null;
  return {
    kind: 'steering',
    phase: target.phase,
    source: cue.source,
    cues: [cue.ankleCueDeg, cue.kneeCueDeg, cue.hipCueDeg, deg(result.headingRad - Math.PI / 2)],
    measured: false,
  };
}

export function pivotTeachingSnapshot(pose, time, mode, trail = [], worldPath = []) {
  if (
    !['centre', 'front'].includes(mode) ||
    !Number.isFinite(time) ||
    !['reference', 'boardCenter', 'nose', 'tail', 'front', 'back'].every((key) =>
      point(pose?.[key]),
    )
  )
    return null;
  const local = Object.fromEntries(
    ['boardCenter', 'nose', 'tail', 'front', 'back'].map((key) => [
      key,
      relative(pose[key], pose.reference),
    ]),
  );
  const validTrail = trail.filter((p) => point(p?.reference) && point(p.front) && point(p.back));
  return {
    kind: 'pivot',
    mode,
    time,
    source: 'authored-swivelPose-moving-reference',
    measured: false,
    reference: { ...pose.reference },
    local,
    frontTrail: validTrail.map((p) => relative(p.front, p.reference)),
    backTrail: validTrail.map((p) => relative(p.back, p.reference)),
    worldPath: worldPath.filter(point).map((p) => ({ x: p.x, y: p.y })),
  };
}

export function createAbstractTeachingView(host, extensions = {}) {
  const doc = host.ownerDocument,
    ns = 'http://www.w3.org/2000/svg';
  host.classList.add('abstract-teaching-view');
  host.hidden = true;
  const heading = doc.createElement('h2'),
    svg = doc.createElementNS(ns, 'svg'),
    caption = doc.createElement('p');
  svg.setAttribute('role', 'img');
  caption.className = 'abstract-caption';
  host.append(heading, svg, caption);
  let snapshot = null,
    disposed = false;
  function el(tag, attrs = {}, text) {
    const e = doc.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs)) e.setAttribute(name, String(value));
    if (text !== undefined) e.textContent = text;
    svg.append(e);
    return e;
  }
  const line = (a, b, cls = 'abstract-guide', width = 2) =>
    el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: cls, 'stroke-width': width });
  const dot = (p, r, cls) => el('circle', { cx: p.x, cy: p.y, r, class: cls });
  const label = (x, y, text, anchor = 'start') => el('text', { x, y, 'text-anchor': anchor }, text);
  const path = (points, map, cls) =>
    el('path', {
      d: points
        .map((p, i) => {
          const q = map(p);
          return (i ? 'L' : 'M') + q.x.toFixed(2) + ',' + q.y.toFixed(2);
        })
        .join(' '),
      class: cls,
    });
  function render() {
    if (disposed || !snapshot) return;
    const w = Math.max(220, svg.getBoundingClientRect().width || host.clientWidth - 24);
    const isTactic = ['garland', 'j-turn', 'moustache', 'power-pendulum', 'hop-traverse'].includes(
      snapshot.kind,
    );
    svg.setAttribute(
      'viewBox',
      `0 0 ${w} ${snapshot.kind === 'static-edging' ? 340 : isTactic ? 316 : 280}`,
    );
    svg.replaceChildren();
    if (!isTactic)
      for (const key of [
        'cyclePhase',
        'cycleIndex',
        'workingEdge',
        'rollDeg',
        'fallLineAngleDeg',
        'boardDirectionRad',
        'boardDirectionQuantity',
        'travelEndSign',
      ])
        delete host.dataset[key];
    delete host.dataset.pathScale;
    if (snapshot.lessonId) host.dataset.lesson = snapshot.lessonId;
    else delete host.dataset.lesson;
    if (snapshot.kind !== 'series-b-drill')
      for (const key of ['drillCode', 'drillStage', 'drillContact']) delete host.dataset[key];
    const title =
      snapshot.kind === 'steering'
        ? 'Steering timing'
        : snapshot.kind === 'pivot'
          ? snapshot.mode === 'centre'
            ? 'Centre pivot'
            : 'Front-biased pivot'
          : snapshot.title;
    heading.textContent = title;
    svg.setAttribute(
      'aria-label',
      title + ' — authored teaching geometry, synchronized with Monty',
    );
    el('title', {}, title);
    if (snapshot.kind === 'series-b-drill') {
      caption.textContent =
        extensions.renderDrill?.(snapshot, { w, el, line, dot, label, path }) ??
        'Authored research drill';
      host.dataset.drillCode = snapshot.drill.code;
      host.dataset.drillStage = snapshot.drill.stage;
      host.dataset.drillContact = snapshot.drill.contact;
    } else if (snapshot.kind === 'static-edging') {
      snapshot.panels.forEach((panel, i) => {
        const base = 145 + i * 160,
          cx = w * 0.4,
          scale = 110,
          a = (panel.rollDeg * Math.PI) / 180;
        const map = (p) => ({ x: cx + p.x * scale, y: base - p.y * scale });
        const boardPoint = (x) =>
          map({
            x: x * Math.cos(a) + panel.boardPosition[0],
            y: x * Math.sin(a) + panel.boardPosition[1],
          });
        line({ x: 12, y: base }, { x: w - 12, y: base }, 'abstract-guide', 2);
        line(boardPoint(-panel.halfWidthM), boardPoint(panel.halfWidthM), 'abstract-primary', 5);
        dot(
          boardPoint(panel.edge === 'heel' ? panel.halfWidthM : -panel.halfWidthM),
          4,
          'abstract-front-dot',
        );
        const foot = map({ x: panel.freeFootX, y: panel.freeFootY });
        line({ x: foot.x - 11, y: foot.y }, { x: foot.x + 11, y: foot.y }, 'abstract-secondary', 5);
        if (panel.geometry?.flat) {
          const g = panel.geometry.flat,
            hip = map(g.Hips);
          for (const [side, cls] of [
            ['Left', 'abstract-primary'],
            ['Right', 'abstract-secondary'],
          ]) {
            const knee = map(g[side + 'Knee']);
            line(map(g[side + 'Hip']), knee, cls, 2);
            line(knee, map(g[side + 'Ankle']), cls, 2);
            dot(knee, 3, cls + '-dot');
          }
          line(hip, map(g.Chest), 'abstract-reference', 3);
          dot(hip, 4, 'abstract-back-dot');
        }
        label(12, 18 + i * 160, panel.edge === 'heel' ? 'HEEL EDGE' : 'TOE EDGE');
        label(w - 12, 18 + i * 160, Math.abs(panel.rollDeg).toFixed(0) + '°', 'end');
        label(
          w - 12,
          base - 12,
          panel.freeFootContact === 'stepping'
            ? 'Step'
            : panel.freeFootContact === 'board'
              ? 'On board'
              : 'Snow foot',
          'end',
        );
      });
      caption.textContent =
        snapshot.stage +
        ' · Blue: board / strapped foot. Orange: free foot. Both views use the same clock and edge setting.';
    } else if (snapshot.kind === 'steering') {
      const names = ['Ankle cue', 'Knee cue', 'Hip cue', 'Board / fall line'],
        cx = w * 0.66;
      snapshot.cues.forEach((angle, i) => {
        const y = 40 + i * 59,
          length = i === 3 ? 64 : Math.min(116, w * 0.36),
          a = (angle * Math.PI) / 180;
        label(0, y + 4, names[i]);
        label(w, y + 4, angle.toFixed(1) + '°', 'end');
        line({ x: cx - length / 2, y }, { x: cx + length / 2, y });
        const start = { x: cx - (Math.cos(a) * length) / 2, y: y + (Math.sin(a) * length) / 2 };
        const end = { x: cx + (Math.cos(a) * length) / 2, y: y - (Math.sin(a) * length) / 2 };
        line(start, end, i === 3 ? 'abstract-secondary' : 'abstract-primary', 3);
        dot(end, 3, i === 3 ? 'abstract-secondary-dot' : 'abstract-primary-dot');
      });
      label(w / 2, 277, 'Line angle shows direction', 'middle');
      caption.textContent =
        'Authored local cues; board heading is relative to the fall line. These are timing cues, not measured joint angles.';
      host.dataset.phase = String(snapshot.phase);
      host.dataset.cues = JSON.stringify(snapshot.cues);
      delete host.dataset.time;
      delete host.dataset.mode;
      delete host.dataset.reference;
    } else if (snapshot.kind === 'pivot') {
      const { local } = snapshot,
        cx = w * 0.65,
        cy = 150;
      const radius = Math.max(
        ...[local.nose, local.tail, ...snapshot.frontTrail, ...snapshot.backTrail].map((p) =>
          Math.hypot(p.x, p.y),
        ),
        1,
      );
      const scale = Math.min(80, w * 0.27) / radius;
      const map = (p) => ({ x: cx + p.x * scale, y: cy + p.y * scale });
      path(snapshot.frontTrail, map, 'abstract-front-trail');
      path(snapshot.backTrail, map, 'abstract-back-trail');
      line(map(local.tail), map(local.nose), 'abstract-primary', 10);
      dot(map(local.nose), 3, 'abstract-primary-dot');
      dot(map(local.front), 5, 'abstract-front-dot');
      const rear = map(local.back);
      el('rect', { x: rear.x - 4, y: rear.y - 4, width: 8, height: 8, class: 'abstract-back-dot' });
      dot({ x: cx, y: cy }, 6, 'abstract-reference');
      const ps = snapshot.worldPath.length ? snapshot.worldPath : [snapshot.reference];
      const minX = Math.min(...ps.map((p) => p.x)),
        maxX = Math.max(...ps.map((p) => p.x));
      const minY = Math.min(...ps.map((p) => p.y)),
        maxY = Math.max(...ps.map((p) => p.y));
      const ws = Math.min(50 / Math.max(1, maxX - minX), 170 / Math.max(1, maxY - minY));
      const world = (p) => ({
        x: 28 + (p.x - (minX + maxX) / 2) * ws,
        y: 150 + (p.y - (minY + maxY) / 2) * ws,
      });
      path(ps, world, 'abstract-world-path');
      dot(world(snapshot.reference), 4, 'abstract-reference-dot');
      label(0, 16, '● front binding');
      label(w, 16, '■ rear binding', 'end');
      label(0, 43, 'World path');
      label(cx, 43, 'Moving frame', 'middle');
      label(w / 2, 266, '○ travelling pivot reference', 'middle');
      caption.textContent =
        snapshot.mode === 'centre'
          ? 'Both bindings sweep around a reference that travels with the board. Authored geometry, not measured riding.'
          : 'The front binding still moves; the rear sweeps farther. The pivot reference travels — it is not pinned to the snow.';
      host.dataset.time = String(snapshot.time);
      host.dataset.mode = snapshot.mode;
      host.dataset.reference = JSON.stringify(snapshot.reference);
      delete host.dataset.phase;
      delete host.dataset.cues;
    } else {
      delete host.dataset.time;
      delete host.dataset.mode;
      delete host.dataset.reference;
      delete host.dataset.cues;
      host.dataset.phase = String(snapshot.phase);
      host.dataset.lesson = snapshot.lessonId;
      const axis = (cx, cy, length, angle, cls = 'abstract-primary') => {
        const a = (angle * Math.PI) / 180;
        line(
          { x: cx - (Math.cos(a) * length) / 2, y: cy + (Math.sin(a) * length) / 2 },
          { x: cx + (Math.cos(a) * length) / 2, y: cy - (Math.sin(a) * length) / 2 },
          cls,
          3,
        );
      };
      const g = snapshot.geometry;
      if (isTactic) {
        const ps = snapshot.path;
        const minX = Math.min(...ps.map((p) => p.x)),
          maxX = Math.max(...ps.map((p) => p.x)),
          minZ = Math.min(...ps.map((p) => p.z)),
          maxZ = Math.max(...ps.map((p) => p.z));
        const scale = Math.min(
          (w - 54) / Math.max(0.5, maxZ - minZ),
          115 / Math.max(0.5, maxX - minX),
        );
        const map = (p) => ({
          x: w / 2 - (p.z - (minZ + maxZ) / 2) * scale,
          y: 91 + (p.x - (minX + maxX) / 2) * scale,
        });
        if (snapshot.kind === 'power-pendulum')
          path(snapshot.comparisonPath, map, 'abstract-pendulum-baseline');
        if (['garland', 'j-turn'].includes(snapshot.kind) && ps.every((p) => p.left && p.right)) {
          const outline = [...ps.map((p) => p.left), ...ps.map((p) => p.right).reverse()].map(map);
          el('path', {
            d: outline.map((p, i) => `${i ? 'L' : 'M'}${p.x},${p.y}`).join(' ') + ' Z',
            fill: '#e46e24',
            opacity: 0.24,
            [snapshot.kind === 'j-turn' ? 'data-j-turn-slip-track' : 'data-garland-slip-track']:
              'true',
          });
        }
        path(ps, map, 'abstract-world-path');
        if (snapshot.kind === 'hop-traverse') {
          let seg = [];
          for (const row of ps.filter((p) => p.phase <= snapshot.phase)) {
            if (row.airborne) {
              if (seg.length > 1) path(seg, map, 'abstract-front-trail');
              seg = [];
            } else seg.push(row);
          }
          if (seg.length > 1) path(seg, map, 'abstract-front-trail');
          for (let k = 0; k < snapshot.cycles; k++) {
            const hopMid =
              ps[
                Math.min(
                  ps.length - 1,
                  Math.round(((k + 0.46) / snapshot.cycles) * (ps.length - 1)),
                )
              ];
            if (hopMid) dot(map(hopMid), 3, 'abstract-reference-dot');
          }
        } else {
          path(
            ps.filter((p) => p.phase <= snapshot.phase),
            map,
            'abstract-front-trail',
          );
        }
        if (snapshot.kind === 'j-turn' && ps.length > 1) {
          dot(map(ps[0]), 3, 'abstract-reference-dot');
          dot(map(ps[ps.length - 1]), 3, 'abstract-back-dot');
        }
        if (snapshot.kind === 'moustache' && ps.length > 2) {
          const n = snapshot.cycles ?? 1;
          for (let i = 0; i < n; i++) {
            const idx = Math.min(ps.length - 1, Math.round(((i + 0.5) / n) * (ps.length - 1)));
            dot(map(ps[idx]), 3, 'abstract-reference-dot');
          }
        }
        const pGround = map(snapshot.position);
        const topLiftPx = snapshot.kind === 'hop-traverse' ? snapshot.hopTraverse.liftM * 115 : 0;
        const p = { x: pGround.x, y: pGround.y - topLiftPx },
          a = snapshot.headingRad,
          d = snapshot.boardPlanAxis;
        if (topLiftPx > 1) {
          line(
            { x: pGround.x - d.x * 9, y: pGround.y },
            { x: pGround.x + d.x * 9, y: pGround.y },
            'abstract-guide',
            2,
          );
          line(pGround, p, 'abstract-secondary', 2);
        }
        line(
          { x: p.x - d.x * 11, y: p.y - d.y * 11 },
          { x: p.x + d.x * 11, y: p.y + d.y * 11 },
          'abstract-primary',
          6,
        ).setAttribute('data-garland-board', 'path');
        dot({ x: p.x + d.x * 11, y: p.y + d.y * 11 }, 2, 'abstract-primary-dot');
        if (snapshot.uphillEdgeSide && !snapshot.hopTraverse?.airborne) {
          const edgeOffset = {
            x: 4 * snapshot.uphillEdgeSide * Math.sin(a),
            y: 4 * snapshot.uphillEdgeSide * Math.cos(a),
          };
          line(
            { x: p.x + edgeOffset.x - d.x * 10, y: p.y + edgeOffset.y - d.y * 10 },
            { x: p.x + edgeOffset.x + d.x * 10, y: p.y + edgeOffset.y + d.y * 10 },
            'abstract-front-trail',
            3,
          );
        }
        const v = snapshot.travel,
          len = Math.hypot(v.x, v.z);
        if (len > 1e-8) {
          const end = { x: pGround.x - (v.z / len) * 23, y: pGround.y + (v.x / len) * 23 };
          line(pGround, end, 'abstract-secondary', 2);
          dot(end, 3, 'abstract-secondary-dot');
        }
        const topLabel =
          snapshot.kind === 'hop-traverse'
            ? `Hop ${snapshot.cycleIndex + 1} of ${snapshot.cycles} · ${snapshot.hopTraverse.airborne ? 'IN THE AIR' : 'ON SNOW'}`
            : snapshot.kind === 'power-pendulum'
              ? `Back-and-forth ${Math.floor(snapshot.cycleIndex / 2) + 1}/${Math.ceil(snapshot.cycles / 2)}`
              : snapshot.kind === 'garland'
                ? `Garland ${snapshot.cycleIndex + 1} of ${snapshot.cycles}`
                : snapshot.kind === 'j-turn'
                  ? 'J-turn · fall line to stop'
                  : `Moustache ${snapshot.cycleIndex + 1} of ${snapshot.cycles}`;
        label(0, 15, topLabel);
        label(w, 15, 'Downhill ↓', 'end');
        const stageText =
          snapshot.kind === 'garland'
            ? snapshot.cyclePhase < 0.08 || snapshot.cyclePhase > 0.92
              ? 'Traverse'
              : snapshot.cyclePhase <= 0.5
                ? 'Release → towards fall line'
                : 'Re-engage → across hill'
            : snapshot.stage;
        label(w / 2, 176, stageText, 'middle');
        label(
          w / 2,
          195,
          snapshot.kind === 'hop-traverse'
            ? `Both feet ${snapshot.hopTraverse.airborne ? 'airborne (' + snapshot.hopTraverse.clearanceInches + ' in clear)' : 'on flat snow track'} · ${Math.abs(snapshot.rollDeg).toFixed(1)}° ${snapshot.edge} edge`
            : snapshot.kind === 'garland'
              ? `${Math.round(snapshot.fallLineAngleDeg)}° from the fall line`
              : `${snapshot.travelEndSign === null ? 'Stopped' : Math.round(snapshot.fallLineAngleDeg) + '° from fall line'} · ${Math.abs(snapshot.rollDeg).toFixed(1)}° ${snapshot.edge === 'flat' ? 'flat base' : snapshot.edge + ' edge'}`,
          'middle',
        );
        // Plan/elevation view: show flat snow line and board popping clearly into the air above it.
        const cx = w / 2,
          cy = 262,
          halfLength = 22;
        const liftPx =
          snapshot.kind === 'hop-traverse' ? Math.min(36, snapshot.hopTraverse.liftM * 125) : 0;
        if (snapshot.kind === 'hop-traverse') {
          line({ x: cx - 48, y: cy + 6 }, { x: cx + 48, y: cy + 6 }, 'abstract-guide', 2);
          if (liftPx > 1)
            line({ x: cx, y: cy + 5 }, { x: cx, y: cy - liftPx + 3 }, 'abstract-secondary', 2.5);
        }
        line(
          { x: cx - d.x * halfLength, y: cy - liftPx - d.y * halfLength },
          { x: cx + d.x * halfLength, y: cy - liftPx + d.y * halfLength },
          'abstract-primary',
          5,
        ).setAttribute('data-garland-board', 'direction');
        if (snapshot.kind === 'hop-traverse') {
          dot({ x: cx - d.x * 11, y: cy - liftPx - d.y * 11 }, 3.5, 'abstract-front-dot');
          dot({ x: cx + d.x * 11, y: cy - liftPx + d.y * 11 }, 3.5, 'abstract-front-dot');
        }
        if (snapshot.travelEndSign !== null) {
          const sign = snapshot.travelEndSign,
            tip = { x: cx + d.x * sign * halfLength, y: cy - liftPx + d.y * sign * halfLength };
          const back = { x: tip.x - d.x * sign * 7, y: tip.y - d.y * sign * 7 };
          line(
            { x: back.x - d.y * 4, y: back.y + d.x * 4 },
            tip,
            'abstract-primary',
            2.5,
          ).setAttribute('data-garland-arrow', 'left');
          line(
            { x: back.x + d.y * 4, y: back.y - d.x * 4 },
            tip,
            'abstract-primary',
            2.5,
          ).setAttribute('data-garland-arrow', 'right');
        }
        label(
          w / 2,
          218,
          snapshot.edge === 'flat'
            ? 'Flat base'
            : `${snapshot.edge === 'toe' ? 'Toe' : 'Heel'} edge ${Math.abs(d.x) < 0.02 ? 'held' : 'uphill'}${snapshot.kind === 'hop-traverse' && snapshot.hopTraverse.airborne ? ' · 2-foot air' : ''}`,
          'middle',
        );
        line({ x: cx, y: 279 }, { x: cx, y: 291 }, 'abstract-secondary', 2);
        line({ x: cx - 4, y: 285 }, { x: cx, y: 291 }, 'abstract-secondary', 2);
        line({ x: cx + 4, y: 285 }, { x: cx, y: 291 }, 'abstract-secondary', 2);
        label(cx, 310, 'Fall line', 'middle');
        host.dataset.boardDirectionRad = String(snapshot.headingRad);
        host.dataset.boardDirectionQuantity = 'plan-view-heading-not-edge-angle';
        host.dataset.travelEndSign =
          snapshot.travelEndSign === null ? '' : String(snapshot.travelEndSign);
        caption.textContent =
          snapshot.kind === 'hop-traverse'
            ? 'Flat snow track with 4 clean air gaps: preload crouch, two-foot upward impulse into the air, and simultaneous landing on the uphill edge.'
            : snapshot.kind === 'power-pendulum'
              ? 'Faint dashed: basic pendulum. Blue: board. Orange: travel. Same edge throughout.'
              : snapshot.kind === 'garland'
                ? 'Same edge throughout. No edge change.'
                : snapshot.kind === 'j-turn'
                  ? 'Flat-base entry in the fall line, then progressive uphill edge and steering to a stop.'
                  : 'Turn uphill → pause → flat-base downhill release → new edge and next arc.';
        host.dataset.cyclePhase = String(snapshot.cyclePhase);
        host.dataset.cycleIndex = String(snapshot.cycleIndex);
        host.dataset.workingEdge = snapshot.edge;
        host.dataset.rollDeg = String(snapshot.rollDeg);
        host.dataset.fallLineAngleDeg = String(snapshot.fallLineAngleDeg);
      } else if (snapshot.kind === 'path') {
        const ps = snapshot.path,
          minX = Math.min(...ps.map((p) => p.x)),
          maxX = Math.max(...ps.map((p) => p.x)),
          minZ = Math.min(...ps.map((p) => p.z)),
          maxZ = Math.max(...ps.map((p) => p.z));
        const scale = snapshot.radiusView
          ? Math.min((w - 40) / 25, 180 / 25)
          : Math.min((w - 64) / Math.max(0.5, maxZ - minZ), 165 / Math.max(0.5, maxX - minX));
        const map = (p) => ({
          x: w / 2 - (p.z - (minZ + maxZ) / 2) * scale,
          y: 132 + (p.x - (minX + maxX) / 2) * scale,
        });
        path(ps, map, 'abstract-world-path');
        const p = map(snapshot.position),
          a = snapshot.headingRad;
        line(
          { x: p.x + Math.cos(a) * 8, y: p.y - Math.sin(a) * 8 },
          { x: p.x - Math.cos(a) * 8, y: p.y + Math.sin(a) * 8 },
          'abstract-primary',
          5,
        );
        dot({ x: p.x - Math.cos(a) * 8, y: p.y + Math.sin(a) * 8 }, 2, 'abstract-front-dot');
        const v = snapshot.travel,
          len = Math.hypot(v.x ?? 0, v.z ?? 0);
        if (len > 1e-8) {
          const end = { x: p.x - (v.z / len) * 20, y: p.y + (v.x / len) * 20 };
          line(p, end, 'abstract-secondary', 2);
          dot(end, 3, 'abstract-secondary-dot');
        }
        label(0, 15, snapshot.radiusView ? 'Current arc · shared scale' : 'Full authored path');
        label(w, 15, 'Downhill ↓', 'end');
        if (snapshot.radiusView) {
          line({ x: 15, y: 231 }, { x: 15 + 5 * scale, y: 231 });
          label(15, 248, '5 m guide');
          host.dataset.pathScale = 'shared-25m-window';
        } else {
          label(0, 247, 'Blue: board · orange: travel');
          delete host.dataset.pathScale;
        }
        label(
          w,
          270,
          `${snapshot.edge ?? 'flat'} · ${Math.abs(snapshot.rollDeg).toFixed(1)}° edge`,
          'end',
        );
        caption.textContent = snapshot.radiusView
          ? 'Short, medium and long arcs use the same drawing scale. The path and edge setting are authored; corridor width is separate from turn radius.'
          : 'Board direction and travel come from this animation. Edge roll is drawn geometry; grip, friction and snow forces are not solved.';
      } else if (snapshot.kind === 'rotation' || snapshot.kind === 'opening') {
        const angles =
          snapshot.kind === 'opening'
            ? [0, g.shoulderBoardYawDeg, g.hipBoardYawDeg]
            : [deg(snapshot.headingRad), g.shoulderGroundYawDeg, g.hipGroundYawDeg];
        ['Board axis', 'Shoulder axis', 'Hip axis'].forEach((name, i) => {
          const y = 67 + i * 72;
          label(0, y - 22, name);
          axis(w * 0.57, y, Math.min(116, w * 0.45), angles[i]);
          label(w, y - 22, angles[i].toFixed(1) + '°', 'end');
        });
        caption.textContent =
          snapshot.kind === 'opening'
            ? 'Achieved shoulder and hip axes relative to the board. They describe Monty’s solved pose, not requested opening or measured rider angles.'
            : 'Achieved board, shoulder and hip directions against the same ground reference. Counter-rotation can be constrained by Monty’s joints; the displayed axes show the result.';
      } else if (snapshot.kind === 'tilt') {
        const cx = w / 2,
          cy = 227,
          angles = [-snapshot.rollDeg, g.legsLeanDeg, g.trunkLeanDeg];
        line({ x: 20, y: cy + 14 }, { x: w - 20, y: cy + 14 });
        ['Board normal', 'Leg axis', 'Trunk axis'].forEach((name, i) => {
          label(0, 20 + i * 24, name);
          label(w, 20 + i * 24, angles[i].toFixed(1) + '°', 'end');
          const a = (angles[i] * Math.PI) / 180;
          line(
            { x: cx, y: cy },
            { x: cx + Math.sin(a) * (130 + i * 15), y: cy - Math.cos(a) * (130 + i * 15) },
            ['abstract-primary', 'abstract-front-trail', 'abstract-secondary'][i],
            3,
          );
        });
        caption.textContent =
          'Leg and trunk lines use the achieved bones projected across the board. Compare their directions with the board normal; these are axes, not a body outline or balance score.';
      } else if (snapshot.kind === 'fore-aft') {
        const sequence = snapshot.foreAftRiding;
        if (sequence) {
          ['Centered', 'Forward', 'Aft'].forEach((name, i) => {
            const node = label(
              i === 0 ? 0 : i === 1 ? w / 2 : w,
              25,
              name,
              i === 0 ? 'start' : i === 1 ? 'middle' : 'end',
            );
            if (name.toLowerCase() === sequence.mode) node.classList.add('abstract-phase-active');
          });
          label(
            w / 2,
            63,
            `${sequence.label} · turn ${sequence.turnInBlock} of ${sequence.turnsPerBlock}`,
            'middle',
          );
          label(w / 2, 245, `${sequence.turnNumber} / ${sequence.totalTurns} turns`, 'middle');
        }
        const front = g.local.LeftAnkle[2],
          back = g.local.RightAnkle[2],
          centre = (front + back) / 2,
          span = Math.max(0.5, Math.abs(front - back) + 0.22),
          scale = (w - 40) / span,
          map = (z) => w / 2 + (z - centre) * scale;
        line({ x: 20, y: 140 }, { x: w - 20, y: 140 }, 'abstract-primary', 8);
        for (const z of [front, back]) line({ x: map(z), y: 128 }, { x: map(z), y: 152 });
        if (sequence) {
          const mid = line({ x: w / 2, y: 116 }, { x: w / 2, y: 165 }, 'abstract-guide', 1);
          mid.setAttribute('stroke-dasharray', '3 3');
        }
        label(20, 105, 'Tail');
        label(w - 20, 105, 'Nose', 'end');
        if (sequence && Number.isFinite(snapshot.comForeAftM)) {
          dot(
            { x: w / 2 + snapshot.comForeAftM * scale, y: 140 },
            7,
            'abstract-com-dot',
          ).setAttribute('fill', '#d5a514');
          dot({ x: w / 2 + g.foreAftM * scale, y: 164 }, 4, 'abstract-hip-dot').setAttribute(
            'fill',
            '#9b4a76',
          );
          label(w / 2, 195, (snapshot.comForeAftM * 100).toFixed(1) + ' cm model COM', 'middle');
          caption.textContent = `${sequence.transitioningTo ? 'Ease into' : 'Hold'} ${sequence.label.toLowerCase()} through the turns. Gold: whole-body COM. Purple: hips. Both use Monty’s achieved pose with fixed bindings. The generic mass model illustrates position, not pressure.`;
        } else {
          dot({ x: w / 2 + g.foreAftM * scale, y: 140 }, 7, 'abstract-secondary-dot');
          label(w / 2, 200, (g.foreAftM * 100).toFixed(1) + ' cm pelvis shift', 'middle');
          caption.textContent =
            'Achieved pelvis position along the binding frame. Both bindings stay fixed; the dot is position, not a heel/toe or front/back pressure split.';
        }
      } else if (snapshot.kind === 'transfer') {
        const y = (h) => 243 - h * 140;
        line({ x: 38, y: 47 }, { x: 38, y: 243 });
        for (const h of [0, 0.5, 1]) {
          line({ x: 32, y: y(h) }, { x: 44, y: y(h) });
          label(27, y(h) + 4, h.toFixed(1) + ' m', 'end');
        }
        if (Number.isFinite(snapshot.steadyComHeightM)) {
          const guide = line(
            { x: 53, y: y(snapshot.steadyComHeightM) },
            { x: w - 12, y: y(snapshot.steadyComHeightM) },
            'abstract-guide',
            1,
          );
          guide.setAttribute('stroke-dasharray', '4 4');
          label(53, 65, 'Steady COM height');
        }
        if (Number.isFinite(snapshot.comHeightM)) {
          dot({ x: 90, y: y(snapshot.comHeightM) }, 7, 'abstract-secondary-dot');
          label(90, y(snapshot.comHeightM) - 12, 'Model COM', 'middle');
        }
        dot({ x: w - 42, y: y(g.hipHeightM) }, 5, 'abstract-front-dot');
        label(w - 42, y(g.hipHeightM) + 20, 'Hip marker', 'middle');
        label(
          w / 2,
          271,
          `${Math.abs(snapshot.rollDeg).toFixed(1)}° edge · ${Math.round(snapshot.phase * 100)}% loop`,
          'middle',
        );
        caption.textContent = Number.isFinite(snapshot.steadyComHeightM)
          ? 'Keep model COM level while the legs retract underneath, then lengthen out into the arc. The hip marker can move; it is separate from whole-body COM.'
          : 'Heights come from Monty’s achieved model COM and hip position above the flat teaching plane. Leg retraction and COM motion are separate; neither establishes pressure or unweighting force.';
      } else
        caption.textContent =
          'Monty’s achieved geometry is still loading or unavailable. No substitute movement is drawn.';
      if (snapshot.limited) caption.textContent += ' Model constraint reached.';
    }
    host.dataset.kind = snapshot.kind;
    host.dataset.source = snapshot.source;
    host.dataset.measured = 'false';
    host.dataset.wiggleRejigged = 'true';
    const isCompactStrip = Boolean(
      doc.body?.classList?.contains?.('student-layout') ||
        (host.clientHeight > 0 && host.clientHeight <= 120) ||
        (doc.defaultView?.innerWidth > 0 && doc.defaultView.innerWidth <= 600),
    );
    host.dataset.compactStrip = String(isCompactStrip);
    if (isCompactStrip) {
      const stripW = Math.max(260, w);
      svg.setAttribute('viewBox', `0 0 ${stripW} 66`);
      svg.replaceChildren();
      el('title', {}, `${title} — compact HUD strip`);
      const pNow = Number.isFinite(snapshot.phase)
        ? snapshot.phase
        : Number.isFinite(snapshot.time)
          ? snapshot.time % 1
          : 0;
      const rollDeg = Number.isFinite(snapshot.rollDeg)
        ? snapshot.rollDeg
        : Number.isFinite(snapshot.panels?.[0]?.rollDeg)
          ? snapshot.panels[0].rollDeg
          : 18 * whippedSin(pNow, 1.08);
      const edgeName =
        snapshot.edge ||
        (Math.abs(rollDeg) < 1 ? 'flat' : rollDeg >= 0 ? 'heel' : 'toe');

      // Panel dividers
      const xDiv1 = Math.round(stripW * 0.45);
      const xDiv2 = Math.round(stripW * 0.75);
      line({ x: xDiv1, y: 6 }, { x: xDiv1, y: 60 }, 'abstract-guide', 1);
      line({ x: xDiv2, y: 6 }, { x: xDiv2, y: 60 }, 'abstract-guide', 1);

      // 1. Sub-panel 1: Mini S-Turn Wiggle Track (Rejigged C2 soft-knee carve curve)
      const x0 = 10,
        x1 = xDiv1 - 10,
        yMid = 37,
        ampY = 17;
      label(
        8,
        12,
        snapshot.ksmAutoTune ? '⚡ KSM S-TURN WIGGLE' : 'S-TURN CARVE WIGGLE',
        'start',
      );
      const guideLine = line({ x: x0, y: yMid }, { x: x1, y: yMid }, 'abstract-guide', 1);
      guideLine.setAttribute('stroke-dasharray', '3 3');

      const sampleCount = 48;
      const carvePts = [];
      for (let i = 0; i <= sampleCount; i++) {
        const u = i / sampleCount;
        // Rejigged wiggle math: C2 whippedSin + buildAttenuatedStream soft-knee tanh + |edge|<8° inflection
        const rawWave = whippedSin(u * Math.PI * 2, 1.08);
        const dampedWave =
          buildAttenuatedStream(rawWave * 22, { ceiling: 22, knee: 0.78 }) / 22;
        const lowGBlend = Math.tanh(dampedWave * 1.45) / Math.tanh(1.45);
        carvePts.push({
          u,
          x: x0 + u * (x1 - x0),
          y: yMid - lowGBlend * ampY,
        });
      }
      path(carvePts, (pt) => pt, 'abstract-world-path');
      const activePts = carvePts.filter((pt) => pt.u <= Math.max(0.02, pNow));
      if (activePts.length >= 2) {
        path(activePts, (pt) => pt, 'abstract-front-trail');
      }
      const curIdx = Math.min(
        carvePts.length - 1,
        Math.max(0, Math.round(pNow * sampleCount)),
      );
      const curPt = carvePts[curIdx];
      const nextPt = carvePts[Math.min(carvePts.length - 1, curIdx + 1)];
      const prevPt = carvePts[Math.max(0, curIdx - 1)];
      const tangentAngle = Math.atan2(nextPt.y - prevPt.y, nextPt.x - prevPt.x);
      const bLen = 8;
      const bLine = line(
        {
          x: curPt.x - Math.cos(tangentAngle) * bLen,
          y: curPt.y - Math.sin(tangentAngle) * bLen,
        },
        {
          x: curPt.x + Math.cos(tangentAngle) * bLen,
          y: curPt.y + Math.sin(tangentAngle) * bLen,
        },
        'abstract-primary',
        3.5,
      );
      bLine.setAttribute('data-garland-board', 'direction');
      dot(
        {
          x: curPt.x + Math.cos(tangentAngle) * bLen,
          y: curPt.y + Math.sin(tangentAngle) * bLen,
        },
        2.5,
        'abstract-front-dot',
      );
      label(x1, 61, Math.abs(rollDeg) < 8 ? '|Edge|<8° Smooth' : 'Carve Lock', 'end');

      // 2. Sub-panel 2: Mini Board Edge / Twist Bar
      const xEdgeMid = xDiv1 + Math.round((xDiv2 - xDiv1) * 0.34);
      const yEdgeMid = 40;
      label(xDiv1 + 8, 12, 'EDGE · TWIST', 'start');
      line(
        { x: xEdgeMid - 18, y: yEdgeMid + 10 },
        { x: xEdgeMid + 18, y: yEdgeMid + 10 },
        'abstract-guide',
        1.5,
      );
      const clampedRollRad =
        (Math.max(-38, Math.min(38, rollDeg)) * Math.PI) / 180;
      const halfBoard = 14;
      line(
        {
          x: xEdgeMid - Math.cos(clampedRollRad) * halfBoard,
          y: yEdgeMid - Math.sin(clampedRollRad) * halfBoard,
        },
        {
          x: xEdgeMid + Math.cos(clampedRollRad) * halfBoard,
          y: yEdgeMid + Math.sin(clampedRollRad) * halfBoard,
        },
        'abstract-primary',
        4,
      );
      dot(
        {
          x:
            xEdgeMid +
            (rollDeg >= 0 ? 1 : -1) * Math.cos(clampedRollRad) * halfBoard,
          y:
            yEdgeMid +
            (rollDeg >= 0 ? 1 : -1) * Math.sin(clampedRollRad) * halfBoard,
        },
        3,
        edgeName === 'toe' ? 'abstract-secondary-dot' : 'abstract-front-dot',
      );
      // Mini attenuated Twist & Side Lean bars
      const xBar0 = xDiv1 + Math.round((xDiv2 - xDiv1) * 0.62);
      const barMaxW = Math.max(18, xDiv2 - xBar0 - 8);
      const twistVal = Math.abs(
        buildAttenuatedStream(rollDeg * 0.48, 'flex', 20, 0.78),
      );
      const sideVal = Math.abs(
        buildAttenuatedStream(rollDeg * 0.33, 'posture', 18, 0.75),
      );
      line(
        { x: xBar0, y: 29 },
        { x: xBar0 + barMaxW, y: 29 },
        'abstract-guide',
        3,
      );
      line(
        { x: xBar0, y: 29 },
        {
          x: xBar0 + Math.min(1, twistVal / 20) * barMaxW,
          y: 29,
        },
        'abstract-primary',
        3,
      );
      line(
        { x: xBar0, y: 41 },
        { x: xBar0 + barMaxW, y: 41 },
        'abstract-guide',
        3,
      );
      line(
        { x: xBar0, y: 41 },
        {
          x: xBar0 + Math.min(1, sideVal / 18) * barMaxW,
          y: 41,
        },
        'abstract-secondary',
        3,
      );
      label(
        xDiv2 - 6,
        61,
        `${edgeName.toUpperCase()} ${Math.abs(rollDeg).toFixed(0)}°`,
        'end',
      );

      // 3. Sub-panel 3: Mini Phase Clock
      const cxClock = xDiv2 + Math.round((stripW - xDiv2) * 0.36);
      const cyClock = 38;
      const rClock = 14;
      label(xDiv2 + 8, 12, 'PHASE', 'start');
      el('circle', {
        cx: cxClock,
        cy: cyClock,
        r: rClock,
        class: 'abstract-guide',
        fill: 'none',
        'stroke-width': 1.5,
      });
      const clockAng = pNow * Math.PI * 2 - Math.PI / 2;
      const handTip = {
        x: cxClock + Math.cos(clockAng) * (rClock - 2),
        y: cyClock + Math.sin(clockAng) * (rClock - 2),
      };
      line({ x: cxClock, y: cyClock }, handTip, 'abstract-primary', 2.5);
      dot(handTip, 2.5, 'abstract-front-dot');
      label(stripW - 6, 36, `${Math.round(pNow * 100)}%`, 'end');
      label(stripW - 6, 54, snapshot.ksmAutoTune ? '⚡KSM' : '📌MEM', 'end');
    }
  }
  function paint() {
    try {
      render();
      delete host.dataset.error;
    } catch (error) {
      svg.replaceChildren();
      caption.textContent = 'This abstract view is unavailable.';
      host.dataset.error = error.message;
    }
  }
  const observer = new ResizeObserver(paint);
  observer.observe(host);
  return {
    update(next) {
      if (!snapshot && !next) return;
      snapshot = next;
      host.hidden = !next;
      if (next) paint();
      else {
        svg.replaceChildren();
        for (const key of [
          'kind',
          'phase',
          'time',
          'mode',
          'cues',
          'reference',
          'source',
          'measured',
          'error',
          'lesson',
          'pathScale',
          'cyclePhase',
          'cycleIndex',
          'workingEdge',
          'rollDeg',
          'fallLineAngleDeg',
          'boardDirectionRad',
          'boardDirectionQuantity',
          'travelEndSign',
        ])
          delete host.dataset[key];
      }
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      snapshot = null;
    },
  };
}
