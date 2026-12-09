// authored teaching drafts awaiting instructor review.
import {
  slapBaseEdgeRatio,
  dolphinTurnEnvelope,
  pedallingFootInputs,
} from './seriesBNextMotion.js';
// Scene and SVG presentation for the next teaching drafts. All timing comes
// from the caller's lesson result; these helpers have no animation clock.
export function renderSeriesBDrillAbstract(s, { w, el, line, dot, label, path }) {
  const d = s.drill,
    cx = w / 2,
    phase = s.phase,
    stage = String(d.stage ?? '').replace(/-/g, ' ');
  const wrap = (text, y) => {
    const words = String(text).split(/\s+/);
    let row = '',
      n = 0;
    for (const word of words) {
      if ((row + ' ' + word).length > Math.floor(w / 7) && row) {
        label(cx, y + n * 18, row, 'middle');
        row = '';
        n++;
      }
      row += (row ? ' ' : '') + word;
    }
    if (row) label(cx, y + n * 18, row, 'middle');
  };
  wrap(stage, 23);
  const air = d.airborne === true,
    contact = d.contact ?? (air ? 'air' : 'snow');
  const board = (x, y, angle, length = 118) => {
    const a = { x: x - (Math.sin(angle) * length) / 2, y: y + (Math.cos(angle) * length) / 2 },
      b = { x: x + (Math.sin(angle) * length) / 2, y: y - (Math.cos(angle) * length) / 2 };
    line(a, b, 'abstract-primary', 7);
    dot(b, 4, 'abstract-front-dot');
    return { a, b };
  };
  if (['steering', 'disks', 'headlights'].includes(d.visual)) {
    const yaw = ((s.geometry?.hipBoardYawDeg ?? 0) * Math.PI) / 180;
    board(cx, 142, Math.PI / 2, Math.min(180, w - 35));
    const steeringDeg = d.boardOffAnalogy
      ? d.footYawDeg
      : (s.steering?.kneeSweepDeg ?? s.steering?.kneeCueDeg ?? d.kneeSweepDeg ?? 0);
    const range = d.code === 'B08' ? 2 : 1,
      n = Math.max(-range, Math.min(range, steeringDeg / (d.boardOffAnalogy ? 8 : 18)));
    for (const x of [cx - 45, cx + 45]) {
      el('circle', { cx: x, cy: 142, r: 23, class: 'abstract-guide', fill: 'none' });
      const a = -Math.PI / 2 + n * 0.45;
      const points = Array.from({ length: 18 }, (_, j) => ({
        x: x + 24 * Math.cos(a + j * 0.055),
        y: 142 + 24 * Math.sin(a + j * 0.055),
      }));
      path(points, (p) => p, 'abstract-secondary');
      dot(points.at(-1), 4, 'abstract-secondary-dot');
      if (d.visual === 'headlights')
        el('path', {
          d: `M${x},142 L${x - 17 + n * 16},84 L${x + 17 + n * 16},84 Z`,
          class: 'abstract-primary',
          style: 'fill:var(--abstract-line);fill-opacity:.18',
        });
    }
    line(
      { x: cx - 48, y: 207 },
      { x: cx + 48, y: 207 - Math.sin(yaw) * 35 },
      'abstract-reference',
      3,
    );
    label(
      cx,
      d.code === 'B08' ? 223 : 238,
      d.visual === 'disks'
        ? d.boardOffAnalogy
          ? 'Foot intent · board off'
          : 'Foot intent · fixed bindings'
        : 'Knees lead · upper body quiet',
      'middle',
    );
    if (d.code === 'B08') {
      const a = (s.rollDeg * Math.PI) / 180,
        half = 40,
        y = 258 - half * Math.abs(Math.sin(a));
      line({ x: cx - 65, y: 262 }, { x: cx + 65, y: 262 }, 'abstract-guide', 2);
      line(
        { x: cx - half * Math.cos(a), y: y + half * Math.sin(a) },
        { x: cx + half * Math.cos(a), y: y - half * Math.sin(a) },
        'abstract-primary',
        5,
      );
      label(
        cx,
        278,
        d.raisedEdge
          ? `${d.raisedEdge === 'toe' ? 'Toe' : 'Heel'} edge up · ${Math.abs(s.rollDeg).toFixed(0)}°`
          : 'Flat base',
        'middle',
      );
    }
  } else if (d.visual === 'shoulders') {
    const g = s.geometry?.flat,
      a = g?.LeftShoulder,
      b = g?.RightShoulder;
    const tilt = a && b ? Math.atan2(a.y - b.y, Math.hypot(a.x - b.x, a.z - b.z)) : 0;
    line({ x: 20, y: 225 }, { x: w - 20, y: 225 }, 'abstract-guide', 2);
    const edge = (s.rollDeg * Math.PI) / 180;
    line(
      { x: cx - 60 * Math.cos(edge), y: 219 + 60 * Math.sin(edge) },
      { x: cx + 60 * Math.cos(edge), y: 219 - 60 * Math.sin(edge) },
      'abstract-primary',
      6,
    );
    const left = { x: cx - 65, y: 105 + 65 * Math.sin(tilt) },
      right = { x: cx + 65, y: 105 - 65 * Math.sin(tilt) };
    line(left, right, 'abstract-reference', 4);
    for (const p of [left, right]) {
      el('rect', {
        x: p.x - 8,
        y: p.y - 21,
        width: 16,
        height: 20,
        rx: 3,
        class: 'abstract-secondary',
        'fill-opacity': '.15',
      });
      line({ x: p.x - 6, y: p.y - 11 }, { x: p.x + 6, y: p.y - 11 }, 'abstract-primary', 2);
    }
    label(cx, 155, 'Shoulder platform ' + ((tilt * 180) / Math.PI).toFixed(1) + '°', 'middle');
    label(cx, 253, 'Board edge ' + Math.abs(s.rollDeg).toFixed(0) + '°', 'middle');
  } else if (['pop', 'stop-hops', 'x-turns'].includes(d.visual)) {
    const y = 202 - Math.min(0.6, Math.max(0, d.liftM ?? 0)) * 150;
    line({ x: 15, y: 217 }, { x: w - 15, y: 217 }, 'abstract-guide', 2);
    const pitch = ((d.pitchDeg ?? d.boardPitchDeg ?? 0) * Math.PI) / 180;
    const ends = board(
      cx,
      y,
      Math.PI / 2 + (d.visual === 'x-turns' ? s.headingRad : pitch),
      Math.min(145, w - 40),
    );
    if (contact === 'nose') dot(ends.b, 6, 'abstract-secondary-dot');
    if (contact === 'tail') dot(ends.a, 6, 'abstract-secondary-dot');
    label(
      cx,
      244,
      contact === 'air'
        ? 'AIR · no snow trace'
        : contact === 'snow'
          ? 'SNOW · both ends'
          : contact.toUpperCase() + ' contact',
      'middle',
    );
    if (d.visual === 'stop-hops')
      for (let i = 0; i < 3; i++)
        dot(
          { x: cx + (i - 1) * 35, y: 75 },
          7,
          i < (d.hopIndex ?? 0) ? 'abstract-primary-dot' : 'abstract-secondary-dot',
        );
    if (d.visual === 'x-turns') {
      line({ x: cx - 32, y: 73 }, { x: cx + 32, y: 113 }, 'abstract-reference', 3);
      line({ x: cx - 32, y: 113 }, { x: cx + 32, y: 73 }, 'abstract-reference', 3);
    }
    if (d.visual === 'pop')
      label(cx, 85, String(d.popEnd ?? 'nose / tail').replace(/-/g, ' '), 'middle');
  } else if (d.visual === 'terrain' && d.terrainProfile?.length) {
    const rows = d.terrainProfile,
      axis = Math.abs(rows.at(-1).z - rows[0].z) > Math.abs(rows.at(-1).x - rows[0].x) ? 'z' : 'x';
    const lo = Math.min(...rows.map((p) => p[axis])),
      hi = Math.max(...rows.map((p) => p[axis])),
      scale = (w - 30) / Math.max(1, hi - lo);
    const map = (p) => ({ x: 15 + (p[axis] - lo) * scale, y: 211 - p.y * 160 });
    path(rows, map, 'abstract-reference');
    const pitch = ((d.boardPitchDeg ?? 0) * Math.PI) / 180,
      centerHeight = d.boardCenterHeightM ?? s.position.y;
    const end = (sign) =>
      map({
        ...s.position,
        [axis]: s.position[axis] + sign * 0.775 * Math.cos(pitch),
        y: centerHeight - sign * 0.775 * Math.sin(pitch),
      });
    line(end(-1), end(1), 'abstract-primary', 5);
    const g = s.geometry?.flat,
      bodyPoint = (name) => {
        const p = g[name];
        return map({ ...s.position, [axis]: s.position[axis] + p.z, y: p.y });
      };
    if (g?.Hips) {
      const hip = bodyPoint('Hips');
      dot(hip, 5, 'abstract-back-dot');
      line(hip, bodyPoint('Chest'), 'abstract-reference', 4);
      for (const side of ['Left', 'Right'])
        if (g[side + 'Knee']) {
          line(hip, bodyPoint(side + 'Knee'), 'abstract-secondary', 3);
          line(bodyPoint(side + 'Knee'), bodyPoint(side + 'Ankle'), 'abstract-secondary', 3);
        }
    }
    label(
      cx,
      252,
      d.absorption === 'passive' ? 'Passive absorption' : 'Active leg absorption',
      'middle',
    );
  } else if (d.visual === 'clock') {
    const cy = 139,
      r = 58,
      direction = d.clockHour === 10 ? -1 : 1;
    const early = d.engagementMarkerPhase,
      fall = d.fallLinePhase;
    // One side of the clock is one turn. These lesson landmarks describe
    // progress through the turn, rather than a second board-heading clock.
    const clockPoint = (u, radius = r) => {
      const sweep =
        u <= early
          ? ((u / early) * Math.PI) / 3
          : u <= fall
            ? Math.PI / 3 + (((u - early) / (fall - early)) * Math.PI) / 6
            : Math.PI / 2 + (((u - fall) / (1 - fall)) * Math.PI) / 2;
      const a = -Math.PI / 2 + direction * sweep;
      return { x: cx + radius * Math.cos(a), y: cy + radius * Math.sin(a) };
    };
    const sector = Array.from({ length: 33 }, (_, i) =>
      clockPoint(early + ((fall - early) * i) / 32),
    );
    el('path', {
      d: `M${cx},${cy} ` + sector.map((p) => `L${p.x},${p.y}`).join(' ') + ' Z',
      class: 'abstract-primary',
      'data-clock-part': 'early-edge-sector',
      style: 'fill:var(--abstract-line);fill-opacity:.14;stroke:none',
    });
    el('circle', {
      cx,
      cy,
      r,
      class: 'abstract-reference',
      fill: 'none',
      'stroke-dasharray': '3 6',
    });
    for (const [i, t] of ['12', '3', '6', '9'].entries()) {
      const a = (i * Math.PI) / 2 - Math.PI / 2;
      label(cx + 77 * Math.cos(a), cy + 5 + 77 * Math.sin(a), t, 'middle');
    }
    const on = clockPoint(early);
    el('circle', {
      cx: on.x,
      cy: on.y,
      r: 6,
      class: 'abstract-primary-dot',
      'data-clock-part': 'edge-marker',
    });
    const hand = clockPoint(d.clockPhase, r - 8);
    el('line', {
      x1: cx,
      y1: cy,
      x2: hand.x,
      y2: hand.y,
      class: 'abstract-secondary',
      'stroke-width': 4,
      'data-clock-part': 'phase-hand',
    });
    dot(hand, 4, 'abstract-secondary-dot');
    label(cx, 242, 'Edge on · ' + d.clockHour + ' o’clock', 'middle');
    label(cx, 264, 'Fall line · ' + (direction < 0 ? 9 : 3) + ' o’clock', 'middle');
    label(
      cx,
      cy + 5,
      d.edgeEstablished ? 'Edge set' : d.clockPhase < early ? 'Establish edge' : 'Release edge',
      'middle',
    );
  } else if (d.visual === 'pump-turns') {
    const u = d.turnPhase ?? phase,
      pump = d.pumpMode !== 'restrained',
      bend = d.bendEnvelope ?? 0;
    const arcPts = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      return { x: 24 + (w - 48) * t, y: 92 - 26 * Math.sin(Math.PI * t) };
    });
    path(arcPts, (p) => p, 'abstract-reference');
    const curArc = { x: 24 + (w - 48) * u, y: 92 - 26 * Math.sin(Math.PI * u) };
    dot(curArc, 4.5, 'abstract-primary-dot');
    label(cx, 114, 'Turn arc · phase ' + (u * 100).toFixed(0) + '%', 'middle');
    const wavePts = Array.from({ length: 49 }, (_, i) => {
      const t = i / 48,
        e = Math.sin(Math.PI * Math.min(1, t / 0.38)) ** 2,
        dr = Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.32) / 0.5))) ** 2;
      const fl = pump ? 0.54 + 0.12 * e - 0.42 * dr : 0.32 + 0.06 * e - 0.1 * dr;
      return { x: 24 + (w - 48) * t, y: 138 + fl * 52 };
    });
    path(wavePts, (p) => p, 'abstract-secondary');
    const curWave = wavePts[Math.min(48, Math.round(u * 48))];
    dot(curWave, 4.5, 'abstract-secondary-dot');
    label(
      cx,
      194,
      pump ? 'Active vertical pump (COM / hips)' : 'Restrained vertical baseline',
      'middle',
    );
    line({ x: cx - 68, y: 236 }, { x: cx + 68, y: 236 }, 'abstract-guide', 2);
    const bendPts = Array.from({ length: 33 }, (_, i) => {
      const t = i / 32,
        s = 2 * t - 1;
      return { x: cx + s * 64, y: 236 - 18 * bend * (1 - s * s) };
    });
    path(bendPts, (p) => p, 'abstract-primary');
    dot(bendPts[0], 3.5, 'abstract-secondary-dot');
    dot(bendPts.at(-1), 3.5, 'abstract-front-dot');
    label(cx, 262, `Board bend silhouette · ${Math.round(bend * 100)}%`, 'middle');
  } else if (d.visual === 'eps-phases') {
    const labels = d.epsLabels ?? ['1 NEUTRAL', '2 EDGE', '3 PRESSURE', '4 STEER'],
      active = d.epsPhase ?? 1,
      bend = d.bendEnvelope ?? 0;
    const tileW = (w - 38) / 2,
      tileH = 26;
    labels.forEach((text, i) => {
      const col = i % 2,
        row = Math.floor(i / 2),
        x = 15 + col * (tileW + 8),
        y = 50 + row * (tileH + 7),
        on = i + 1 === active;
      el('rect', {
        x,
        y,
        width: tileW,
        height: tileH,
        rx: 5,
        class: on ? 'abstract-primary' : 'abstract-guide',
        'data-eps-phase': i + 1,
        'data-eps-active': on,
        style: `fill:var(--abstract-line);fill-opacity:${on ? 0.24 : 0.05}`,
      });
      label(x + tileW / 2, y + 17, text, 'middle');
    });
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position],
      loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 48) / Math.max(0.8, hiZ - loZ), 68 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scale, y: 122 + (p.x - loX) * scale });
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
    }
    const cur = map(s.position);
    board(cur.x, cur.y, Math.PI / 2 + s.headingRad, 20);
    dot(cur, 3.5, 'abstract-secondary-dot');
    const roll = (s.rollDeg * Math.PI) / 180;
    line({ x: cx - 58, y: 228 }, { x: cx - 12, y: 228 }, 'abstract-guide', 2);
    line(
      { x: cx - 35 - 20 * Math.cos(roll), y: 224 + 20 * Math.sin(roll) },
      { x: cx - 35 + 20 * Math.cos(roll), y: 224 - 20 * Math.sin(roll) },
      'abstract-primary',
      4,
    );
    const bendPts = Array.from({ length: 21 }, (_, i) => {
      const s = i / 10 - 1;
      return { x: cx + 35 + s * 22, y: 228 - 14 * bend * (1 - s * s) };
    });
    path(bendPts, (p) => p, 'abstract-secondary');
    label(
      cx,
      258,
      `Edge ${Math.abs(s.rollDeg).toFixed(0)}° · Bend ${Math.round(bend * 100)}%`,
      'middle',
    );
  } else if (d.visual === 'bump-lines' && d.topsLine?.length && d.troughsLine?.length) {
    const map = (p) => ({ x: cx + p.z * ((w - 48) / 2.4), y: 56 + (p.x / 18) * 164 });
    for (const crestX of [1.5, 4.5, 7.5, 10.5, 13.5, 16.5]) {
      const y = map({ x: crestX, z: 0 }).y;
      line({ x: 22, y }, { x: w - 22, y }, 'abstract-guide', 2);
    }
    const topsActive = d.lineChoice !== 'troughs';
    path(d.topsLine, map, topsActive ? 'abstract-primary' : 'abstract-reference');
    path(d.troughsLine, map, topsActive ? 'abstract-reference' : 'abstract-primary');
    for (const tp of d.turnPoints ?? []) dot(map(tp), 3.5, 'abstract-secondary-dot');
    const cur = map(s.position);
    board(cur.x, cur.y, Math.PI / 2 + s.headingRad, 22);
    dot(cur, 4, 'abstract-front-dot');
    label(
      cx,
      242,
      topsActive ? 'Selected: Turn on bump tops' : 'Selected: Turn in troughs',
      'middle',
    );
    label(cx, 262, 'Both candidate lines & crest contours shown', 'middle');
  } else if (d.visual === 'top-gun') {
    const rows = d.leaderTrace?.length ? d.leaderTrace : (s.path ?? []),
      coords = rows.length ? rows : [s.position];
    const loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 40) / Math.max(0.8, hiZ - loZ), 155 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scale, y: 68 + (p.x - loX) * scale });
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => (p.phase ?? 0) <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
    }
    const riderPt = map(s.position),
      leadPt = map(d.leaderPosition ?? s.position);
    line(riderPt, leadPt, 'abstract-reference', 2);
    board(leadPt.x, leadPt.y, Math.PI / 2 + (d.leaderHeadingRad ?? s.headingRad), 22);
    dot(leadPt, 5, 'abstract-primary-dot');
    board(riderPt.x, riderPt.y, Math.PI / 2 + s.headingRad, 24);
    dot(riderPt, 4, 'abstract-secondary-dot');
    label(
      cx,
      244,
      `${d.swappedLead ? 'Swapped lead' : 'Following leader'} · gap ${(d.gapM ?? 2.1).toFixed(1)} m`,
      'middle',
    );
    label(
      cx,
      264,
      `${d.rhythm ?? 'Linked rhythm'} · offset ${Math.round((d.timingOffsetPhase ?? 0.09) * 100)}%`,
      'middle',
    );
  } else if (d.visual === 'gates-count') {
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position],
      loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 40) / Math.max(0.8, hiZ - loZ), 140 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scale, y: 64 + (p.x - loX) * scale });
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
    }
    for (const g of d.gates ?? []) {
      const gp = map(g);
      el('polygon', {
        points: `${gp.x},${gp.y - 7} ${gp.x - 6},${gp.y + 5} ${gp.x + 6},${gp.y + 5}`,
        class: g.passed ? 'abstract-primary' : 'abstract-reference',
        'data-gate-index': g.index,
      });
    }
    const p = map(s.position);
    board(p.x, p.y, Math.PI / 2 + s.headingRad, 24);
    dot(p, 4, 'abstract-secondary-dot');
    const beat = d.beatCount ?? 1;
    for (let i = 1; i <= 4; i++) {
      const bx = cx + (i - 2.5) * 34,
        by = 226;
      dot(
        { x: bx, y: by },
        i === beat ? 7 : 5,
        i <= beat ? 'abstract-primary-dot' : 'abstract-secondary-dot',
      );
      label(bx, by + 18, String(i), 'middle');
    }
    label(cx, 266, `Turn ${d.turnNumber ?? 1} of ${d.totalTurns ?? 4} · beat ${beat}`, 'middle');
  } else if (d.visual === 'cowboy-knees') {
    const narrow = d.stanceMode === 'narrow',
      footHalf = 44,
      kneeHalf = narrow ? 20 : 50;
    const rangePx = narrow ? 28 : 68,
      wave = d.flexionWave ?? 0,
      hipY = 92 + wave * rangePx,
      kneeY = 148 + wave * (rangePx * 0.45),
      footY = 206;
    line({ x: cx - 72, y: footY }, { x: cx + 72, y: footY }, 'abstract-primary', 6);
    for (const sign of [-1, 1]) {
      const fx = cx + sign * footHalf,
        kx = cx + sign * kneeHalf,
        hx = cx + sign * 22;
      dot({ x: fx, y: footY }, 5, 'abstract-front-dot');
      line({ x: fx, y: footY }, { x: kx, y: kneeY }, 'abstract-secondary', 4);
      line({ x: kx, y: kneeY }, { x: hx, y: hipY }, 'abstract-secondary', 4);
      dot({ x: kx, y: kneeY }, 5, 'abstract-primary-dot');
    }
    line({ x: cx - 22, y: hipY }, { x: cx + 22, y: hipY }, 'abstract-reference', 4);
    const by = kneeY - 16;
    line({ x: cx - kneeHalf, y: by }, { x: cx + kneeHalf, y: by }, 'abstract-reference', 2);
    line({ x: cx - kneeHalf, y: by - 5 }, { x: cx - kneeHalf, y: by + 5 }, 'abstract-reference', 2);
    line({ x: cx + kneeHalf, y: by - 5 }, { x: cx + kneeHalf, y: by + 5 }, 'abstract-reference', 2);
    const barX = w - 26,
      topY = 92,
      botY = 92 + rangePx;
    line({ x: barX, y: 92 }, { x: barX, y: 160 }, 'abstract-guide', 3);
    line({ x: barX, y: topY }, { x: barX, y: botY }, 'abstract-primary', 5);
    dot({ x: barX, y: hipY }, 5, 'abstract-secondary-dot');
    label(
      cx,
      238,
      narrow ? 'Narrow knees · pinched range' : 'Cowboy knees · room to move',
      'middle',
    );
    label(
      cx,
      260,
      `Knee space ${Math.round((d.kneeSpaceM ?? 0.36) * 100)} cm · vertical range ${Math.round((d.verticalRangeNorm ?? 0.9) * 100)}%`,
      'middle',
    );
  } else if (d.visual === 'pour-boots') {
    const u = d.turnPhase ?? (phase * 6) % 1,
      pourPhase = d.pourPhase ?? (u < 0.32 ? 'start' : u < 0.72 ? 'hold' : 'release');
    const x0 = 22,
      x1 = w - 22,
      span = x1 - x0,
      yMid = 128,
      amp = 38 * (s.rollDeg >= 0 ? -1 : 1);
    line({ x: x0, y: yMid }, { x: x1, y: yMid }, 'abstract-guide', 2);
    const env = (t) =>
      t < 0.32
        ? (t * t * (3 - (2 * t) / 0.32)) / (0.32 * 0.32)
        : t < 0.72
          ? 1
          : 1 - ((t - 0.72) / 0.28) ** 2 * (3 - (2 * (t - 0.72)) / 0.28);
    const curve = Array.from({ length: 49 }, (_, i) => {
      const t = i / 48;
      return { x: x0 + t * span, y: yMid + amp * env(t) };
    });
    path(curve, (p) => p, 'abstract-primary');
    for (const [t, tag] of [
      [0.16, 'START'],
      [0.52, 'HOLD'],
      [0.86, 'RELEASE'],
    ]) {
      const mx = x0 + t * span;
      line({ x: mx, y: yMid - 44 }, { x: mx, y: yMid + 44 }, 'abstract-reference', 1);
      label(mx, 74, tag, 'middle');
    }
    const cur = { x: x0 + u * span, y: yMid + amp * env(u) };
    dot(cur, 5, 'abstract-primary-dot');
    const tilt = ((s.rollDeg ?? 0) * Math.PI) / 180,
      bx = cx,
      by = 214;
    line({ x: bx - 52, y: 226 }, { x: bx + 52, y: 226 }, 'abstract-guide', 2);
    line(
      { x: bx - 36 * Math.cos(tilt), y: by + 36 * Math.sin(tilt) },
      { x: bx + 36 * Math.cos(tilt), y: by - 36 * Math.sin(tilt) },
      'abstract-secondary',
      5,
    );
    const dropX = bx + (tilt >= 0 ? 28 : -28),
      dropY = by + 12 * Math.abs(Math.sin(tilt));
    dot({ x: dropX, y: dropY }, 4, 'abstract-secondary-dot');
    label(
      cx,
      248,
      `${pourPhase.toUpperCase()} · ${(d.workingEdge ?? s.activeEdge ?? 'edge').toUpperCase()} ${Math.abs(s.rollDeg ?? 0).toFixed(0)}°`,
      'middle',
    );
  } else if (d.visual === 'sidecut') {
    const y0 = 66,
      y1 = 216,
      spanY = y1 - y0;
    const shallow = Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      return { x: cx + Math.sin(6 * Math.PI * t) * 10, y: y0 + t * spanY };
    });
    const carved = Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      return { x: cx + Math.sin(6 * Math.PI * t) * 44, y: y0 + t * spanY };
    });
    path(shallow, (p) => p, 'abstract-guide');
    path(carved, (p) => p, 'abstract-reference');
    const played = carved.filter((_, i) => i / 64 <= phase);
    if (played.length > 1) path(played, (p) => p, 'abstract-primary');
    const cur = { x: cx + Math.sin(6 * Math.PI * phase) * 44, y: y0 + phase * spanY };
    board(cur.x, cur.y, Math.PI / 2 + s.headingRad, 24);
    dot(cur, 4, 'abstract-primary-dot');
    label(
      cx,
      242,
      `Held edge ${(d.heldEdgeDeg ?? Math.abs(s.rollDeg ?? 0)).toFixed(0)}° · round sidecut arc`,
      'middle',
    );
    label(cx, 262, 'Centre guide: shallow B15 Rail-to-Rail trace', 'middle');
  } else if (d.visual === 'carved-traverse') {
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position];
    const loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 48) / Math.max(0.8, hiZ - loZ), 140 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: 24 + (p.z - loZ) * scale, y: 76 + (p.x - loX) * scale });
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
    }
    const start = map(coords[0]);
    line(start, { x: start.x + 42, y: start.y }, 'abstract-reference', 2);
    const entryRad = ((d.entryAngleDeg ?? 14) * Math.PI) / 180;
    const arcPts = Array.from({ length: 17 }, (_, i) => {
      const a = (entryRad * i) / 16;
      return { x: start.x + 32 * Math.cos(a), y: start.y + 32 * Math.sin(a) };
    });
    path(arcPts, (p) => p, 'abstract-secondary');
    const cur = map(s.position),
      ends = board(cur.x, cur.y, Math.PI / 2 + s.headingRad, 32);
    dot(ends.b, 5, 'abstract-primary-dot');
    label(
      cx,
      240,
      `${d.entryVariant === 'steeper' ? 'Steeper downhill' : 'Across-hill'} entry (${(d.entryAngleDeg ?? 14).toFixed(0)}°) · ${(d.workingEdge ?? s.activeEdge ?? 'heel').toUpperCase()} edge`,
      'middle',
    );
    label(cx, 260, `Pencil track · ${Math.abs(s.rollDeg ?? 0).toFixed(0)}° held edge`, 'middle');
  } else if (d.visual === 'fall-line-stops') {
    const cycle = d.cycleIndex ?? Math.min(1, Math.floor(phase * 2));
    const rows = (s.path ?? []).filter(
      (p) => p.phase >= cycle / 2 - 1e-8 && p.phase <= (cycle + 1) / 2 + 1e-8,
    );
    const landings = d.hopLandings ?? [],
      stop = d.stopPoint ?? s.position;
    const coords = [...rows, stop, ...landings, s.position];
    const loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x));
    const scale = 108 / Math.max(0.8, hiX - loX),
      map = (p) => ({ x: cx + (p.z - stop.z) * scale, y: 64 + (p.x - loX) * scale });
    if (rows.length > 1) path(rows, map, 'abstract-guide');
    let segment = [];
    for (const row of rows) {
      if (row.phase > phase || row.airborne) {
        if (segment.length > 1) path(segment, map, 'abstract-primary');
        segment = [];
      } else segment.push(row);
    }
    if (segment.length > 1) path(segment, map, 'abstract-primary');
    const stopped = map(stop);
    el('circle', { cx: stopped.x, cy: stopped.y, r: 7, class: 'abstract-reference', fill: 'none' });
    for (const [i, p] of landings.entries()) {
      const point = map(p),
        done = i < (d.completedHops ?? 0);
      el('circle', {
        cx: point.x,
        cy: point.y,
        r: 4,
        class: done ? 'abstract-primary-dot' : 'abstract-reference',
        fill: done ? 'var(--abstract-line)' : 'none',
        'data-hop-landing': String(i + 1),
        'data-completed': String(done),
      });
      label(point.x + 17, point.y + 4, String(i + 1), 'start');
    }
    const here = map(s.position);
    // This is a plan view: vertical clearance must not shift the board uphill.
    if (air)
      el('circle', {
        cx: here.x,
        cy: here.y,
        r: 8,
        class: 'abstract-secondary',
        fill: 'none',
        'stroke-dasharray': '2 3',
      });
    board(here.x, here.y, Math.PI / 2 + s.headingRad, 28);
    dot(here, 4, d.stopped ? 'abstract-primary-dot' : 'abstract-secondary-dot');
    const direction = d.hopDirection === 'uphill' ? -1 : 1,
      ax = w - 28,
      ay = 110,
      tipY = ay + direction * 22;
    line({ x: ax, y: ay - direction * 22 }, { x: ax, y: tipY }, 'abstract-secondary', 3);
    for (const side of [-1, 1])
      line(
        { x: ax, y: tipY },
        { x: ax + side * 5, y: tipY - direction * 8 },
        'abstract-secondary',
        3,
      );
    label(ax, 153, d.hopDirection === 'uphill' ? 'UPHILL' : 'DOWNHILL', 'end');
    const barL = 26,
      barW = w - 52,
      cyPhase = d.cyclePhase ?? (phase * 2) % 1;
    line({ x: barL, y: 214 }, { x: w - 26, y: 214 }, 'abstract-guide', 3);
    const stopX = barL + barW * (d.stopPhase ?? 0.32),
      holdX = barL + barW * (d.holdEndPhase ?? 0.42);
    el('rect', {
      x: stopX,
      y: 208,
      width: holdX - stopX,
      height: 12,
      rx: 3,
      class: 'abstract-secondary',
      style: 'fill:var(--abstract-line);fill-opacity:.18;stroke:none',
    });
    line(
      { x: holdX, y: 214 },
      { x: barL + barW * (d.hopEndPhase ?? 0.93), y: 214 },
      'abstract-secondary',
      4,
    );
    dot({ x: barL + barW * cyPhase, y: 214 }, 4, 'abstract-front-dot');
    label(
      cx,
      238,
      d.stopped
        ? 'Deep squat · hold 1 second'
        : d.hopIndex
          ? `Hop ${d.hopIndex} / 3 · ${air ? 'airborne' : 'flex & extend'}`
          : (d.completedHops ?? 0) === 3
            ? 'Three hops complete · release flat'
            : 'Flat glide → centre pivot → stop',
      'middle',
    );
    label(
      cx,
      258,
      `${(d.workingEdge ?? 'heel').toUpperCase()} edge · three ${d.hopDirection ?? 'uphill'} hops`,
      'middle',
    );
  } else if (d.visual === 'speed-check') {
    const cy = 136,
      len = 64,
      side = d.signedYawExcursionDeg
        ? Math.sign(d.signedYawExcursionDeg)
        : (d.workingEdge ?? s.activeEdge) === 'toe'
          ? 1
          : -1;
    const excRad = ((d.signedYawExcursionDeg ?? side * (d.yawExcursionDeg ?? 35)) * Math.PI) / 180;
    line({ x: cx, y: 58 }, { x: cx, y: 212 }, 'abstract-guide', 2);
    const wedgePts = Array.from({ length: 21 }, (_, i) => {
      const a = Math.PI / 2 - excRad * (i / 20);
      return { x: cx + len * Math.cos(a), y: cy + len * Math.sin(a) };
    });
    el('path', {
      d: `M${cx},${cy} ` + wedgePts.map((p) => `L${p.x},${p.y}`).join(' ') + ' Z',
      class: 'abstract-primary',
      'data-speed-check-part': 'excursion-wedge',
      style: 'fill:var(--abstract-line);fill-opacity:.16;stroke:none',
    });
    path(wedgePts, (p) => p, 'abstract-secondary');
    const bAngle = Math.PI + excRad;
    const ends = board(cx, cy, bAngle, 88);
    const edgeOffset = side * 6;
    line(
      { x: ends.a.x + edgeOffset, y: ends.a.y },
      { x: ends.b.x + edgeOffset, y: ends.b.y },
      'abstract-primary',
      3,
    );
    if (d.drillMode !== 'stop') {
      const retStart = wedgePts.at(-1),
        retEnd = { x: cx, y: cy + len + 10 };
      path(
        [
          retStart,
          { x: (retStart.x + retEnd.x) / 2 + side * 10, y: (retStart.y + retEnd.y) / 2 },
          retEnd,
        ],
        (p) => p,
        'abstract-reference',
      );
      line(
        { x: retEnd.x - 5, y: retEnd.y - 7 },
        { x: retEnd.x, y: retEnd.y },
        'abstract-reference',
        3,
      );
      line(
        { x: retEnd.x + 5, y: retEnd.y - 7 },
        { x: retEnd.x, y: retEnd.y },
        'abstract-reference',
        3,
      );
    } else {
      dot(wedgePts.at(-1), 5, 'abstract-primary-dot');
    }
    label(
      cx,
      236,
      `${(d.workingEdge ?? s.activeEdge ?? 'heel').toUpperCase()} edge check · ${Math.abs(d.yawExcursionDeg ?? 0).toFixed(0)}° excursion`,
      'middle',
    );
    label(
      cx,
      256,
      d.drillMode === 'stop'
        ? 'Full stop comparison · holds across fall line'
        : 'Brief check & return to fall-line travel',
      'middle',
    );
  } else if (d.visual === 'spray-trees') {
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position];
    const loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 68) / Math.max(0.8, hiZ - loZ), 156 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scale, y: 62 + (p.x - loX) * scale });
    for (const ty of [78, 118, 158, 198]) {
      el('circle', { cx: 18, cy: ty, r: 6, class: 'abstract-guide', fill: 'none' });
      el('circle', { cx: w - 18, cy: ty, r: 6, class: 'abstract-guide', fill: 'none' });
    }
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
      for (let t = 0; t < 6; t++) {
        const targetPhase = (t + 0.7) / 6;
        const sample = rows.find((r) => r.phase >= targetPhase);
        if (!sample) continue;
        const origin = map(sample),
          outSign = t % 2 === 0 ? 1 : -1;
        const activeTurn = d.turnIndex === t && (d.sprayStrength ?? 0) > 0.08;
        const fanLen = activeTurn ? 18 + 16 * (d.sprayStrength ?? 0) : 14;
        for (const spread of [-0.32, 0, 0.32]) {
          const tip = {
            x: origin.x + outSign * fanLen * Math.cos(spread),
            y: origin.y + fanLen * Math.sin(spread) + 4,
          };
          line(
            origin,
            tip,
            activeTurn ? 'abstract-primary' : 'abstract-secondary',
            activeTurn ? 2.5 : 1.5,
          );
          if (spread === 0)
            dot(
              tip,
              activeTurn ? 3.5 : 2.5,
              activeTurn ? 'abstract-primary-dot' : 'abstract-secondary-dot',
            );
        }
      }
    }
    const here = map(s.position);
    board(here.x, here.y, Math.PI / 2 + s.headingRad, 24);
    dot(here, 4, 'abstract-front-dot');
    label(
      cx,
      240,
      `Outward spray → ${(d.spraySide ?? 'side').toUpperCase()} trees · ${Math.round((d.sprayStrength ?? 0) * 100)}%`,
      'middle',
    );
    label(
      cx,
      260,
      `${(d.workingEdge ?? s.activeEdge ?? 'heel').toUpperCase()} edge build through turn completion`,
      'middle',
    );
  } else if (d.visual === 'sponsor-turns') {
    const turnPhase = d.earlyEdgePhase ?? phase,
      side = d.activeTarget?.side ?? (s.rollDeg <= 0 ? 1 : -1);
    const rollRad = (Math.abs(s.rollDeg) * Math.PI) / 180,
      sign = side >= 0 ? 1 : -1;
    const bx = cx - sign * 16,
      by = 148,
      half = 44;
    line({ x: 24, y: 172 }, { x: w - 24, y: 172 }, 'abstract-guide', 2);
    const panelX = sign > 0 ? w - 34 : 34,
      panelY = 118;
    el('rect', {
      x: panelX - 10,
      y: panelY - 26,
      width: 20,
      height: 52,
      rx: 3,
      class: d.showingBase ? 'abstract-primary' : 'abstract-reference',
      style: `fill:var(--abstract-line);fill-opacity:${d.showingBase ? 0.22 : 0.08}`,
    });
    label(panelX, panelY - 32, 'PANEL', 'middle');
    const dx = Math.cos(rollRad) * half,
      dy = Math.sin(rollRad) * half;
    const p1 = { x: bx - dx, y: by + dy },
      p2 = { x: bx + dx, y: by - dy };
    line(p1, p2, 'abstract-primary', 6);
    dot(sign > 0 ? p1 : p2, 5, 'abstract-primary-dot');
    const normLen = 38 + 18 * Math.sin(rollRad);
    const nx = bx + sign * Math.sin(rollRad) * normLen,
      ny = by + Math.cos(rollRad) * normLen * 0.35 - Math.sin(rollRad) * 28;
    line(
      { x: bx, y: by },
      { x: nx, y: ny },
      d.showingBase ? 'abstract-primary' : 'abstract-secondary',
      3,
    );
    dot({ x: nx, y: ny }, 4, d.showingBase ? 'abstract-primary-dot' : 'abstract-secondary-dot');
    const barL = 32,
      barR = w - 32,
      barW = barR - barL,
      barY = 214;
    line({ x: barL, y: barY }, { x: barR, y: barY }, 'abstract-guide', 3);
    el('rect', {
      x: barL + 0.1 * barW,
      y: barY - 5,
      width: 0.42 * barW,
      height: 10,
      rx: 2,
      class: 'abstract-primary',
      style: 'fill:var(--abstract-line);fill-opacity:.2',
    });
    line(
      { x: barL + 0.5 * barW, y: barY - 8 },
      { x: barL + 0.5 * barW, y: barY + 8 },
      'abstract-reference',
      2,
    );
    dot({ x: barL + turnPhase * barW, y: barY }, 5, 'abstract-secondary-dot');
    label(
      cx,
      238,
      `Base tilt ${Math.abs(s.rollDeg).toFixed(0)}° · ${d.showingBase ? 'Base shown to panel' : 'Transition / hold'}`,
      'middle',
    );
    label(cx, 258, 'Early edge zone (10–52%) before fall line', 'middle');
  } else if (d.visual === 'inverse-traverse') {
    const u = d.transitionPhase ?? phase,
      state = d.activeEdgeState ?? 'uphill';
    line({ x: 28, y: 68 }, { x: 28, y: 158 }, 'abstract-reference', 3);
    dot({ x: 28, y: 158 }, 5, 'abstract-secondary-dot');
    label(52, 78, 'DOWNHILL', 'start');
    const pts = Array.from({ length: 36 }, (_, i) => {
      const t = i / 35,
        arc = Math.max(0, (t - 0.6) / 0.4);
      return { x: 52 + t * (w - 84), y: 88 + 14 * t + 58 * arc * arc };
    });
    path(pts, (p) => p, 'abstract-guide');
    const played = pts.filter((_, i) => i / 35 <= u);
    if (played.length > 1) path(played, (p) => p, 'abstract-primary');
    const cur = pts[Math.min(pts.length - 1, Math.floor(u * 35))];
    board(cur.x, cur.y, Math.PI / 2 + 0.18 + 0.65 * Math.max(0, (u - 0.6) / 0.4) ** 2, 26);
    dot(cur, 4, 'abstract-primary-dot');
    const gy = 206,
      gL = 28,
      gR = w - 28,
      gW = gR - gL,
      f0 = gL + 0.52 * gW,
      f1 = gL + 0.68 * gW;
    line({ x: gL, y: gy }, { x: f0, y: gy }, 'abstract-reference', 5);
    line({ x: f0, y: gy }, { x: f1, y: gy }, 'abstract-guide', 5);
    line({ x: f1, y: gy }, { x: gR, y: gy }, 'abstract-primary', 5);
    dot({ x: gL + u * gW, y: gy }, 6, 'abstract-secondary-dot');
    label(gL + 0.26 * gW, gy - 11, `Uphill (${d.uphillEdge ?? 'heel'})`, 'middle');
    label((f0 + f1) / 2, gy + 19, 'Flat', 'middle');
    label(f1 + 0.16 * gW, gy - 11, `Downhill (${d.downhillEdge ?? 'toe'})`, 'middle');
    label(
      cx,
      254,
      state === 'uphill'
        ? 'Hold uphill edge across slope'
        : state === 'flat'
          ? 'Release through flat base'
          : 'Committed to new downhill edge',
      'middle',
    );
  } else if (d.visual === 'slap-base') {
    const u = d.turnPhase ?? (phase * 6) % 1,
      cycle = (((d.turnIndex ?? 0) % 2) + u) / 2,
      quick = d.drillMode !== 'gradual';
    const x0 = 24,
      x1 = w - 24,
      span = x1 - x0,
      yMid = 124,
      amp = 42;
    const c = d.transitionCenterPhase ?? 0.14,
      hw = d.transitionWindowHalf ?? (quick ? 0.055 : 0.22);
    for (const offset of [0, 1])
      el('rect', {
        x: x0 + ((offset + Math.max(0, c - hw)) / 2) * span,
        y: yMid - 46,
        width: hw * span,
        height: 92,
        rx: 4,
        class: 'abstract-primary',
        style: 'fill:var(--abstract-line);fill-opacity:.14;stroke:none',
      });
    line({ x: x0, y: yMid }, { x: x1, y: yMid }, 'abstract-guide', 2);
    const swing = (t, fast) => {
      const half = Math.min(1, Math.floor(t * 2)),
        u = t * 2 - half;
      return (half === 0 ? 1 : -1) * slapBaseEdgeRatio(u, fast);
    };
    const quickAt = (t) => swing(t, true);
    const gradAt = (t) => swing(t, false);
    const quickPts = Array.from({ length: 49 }, (_, i) => {
      const t = i / 48;
      return { x: x0 + t * span, y: yMid - amp * quickAt(t) };
    });
    const gradPts = Array.from({ length: 49 }, (_, i) => {
      const t = i / 48;
      return { x: x0 + t * span, y: yMid - amp * gradAt(t) };
    });
    path(quick ? gradPts : quickPts, (p) => p, 'abstract-guide');
    path(quick ? quickPts : gradPts, (p) => p, 'abstract-primary');
    const curY = yMid - amp * (quick ? quickAt(cycle) : gradAt(cycle));
    dot({ x: x0 + cycle * span, y: curY }, 5, 'abstract-primary-dot');
    const snapX = x0 + ((((d.turnIndex ?? 0) % 2) + c) / 2) * span;
    line({ x: snapX, y: yMid - 48 }, { x: snapX, y: yMid + 48 }, 'abstract-reference', 2);
    dot(
      { x: snapX, y: yMid },
      d.inTransitionWindow ? 6 : 4,
      d.inTransitionWindow ? 'abstract-front-dot' : 'abstract-secondary-dot',
    );
    const rollRad = ((s.rollDeg ?? 0) * Math.PI) / 180,
      by = 212;
    line({ x: cx - 54, y: 218 }, { x: cx + 54, y: 218 }, 'abstract-guide', 2);
    line(
      { x: cx - 38 * Math.cos(rollRad), y: by + 38 * Math.sin(rollRad) },
      { x: cx + 38 * Math.cos(rollRad), y: by - 38 * Math.sin(rollRad) },
      'abstract-secondary',
      5,
    );
    label(
      cx,
      242,
      `${quick ? 'Quick edge lowering' : 'Even edge roll'} · tilt ${Math.abs(s.rollDeg ?? 0).toFixed(0)}°`,
      'middle',
    );
    label(
      cx,
      262,
      d.inTransitionWindow ? 'Lower → through flat → other side' : 'Build edge · no hold',
      'middle',
    );
  } else if (d.visual === 'dolphin-turns') {
    const u = d.turnPhase ?? (phase * 4) % 1,
      pitchDeg = d.boardPitchDeg ?? 0,
      liftM = d.liftM ?? 0;
    const stages = [
      ['LAND', 0.2, 'load'],
      ['LOAD', 0.6, 'load'],
      ['POP', 0.8, 'pop'],
    ];
    const x0 = 24,
      x1 = w - 24,
      span = x1 - x0,
      waveY = 112;
    line({ x: x0, y: waveY }, { x: x1, y: waveY }, 'abstract-guide', 2);
    const wavePts = Array.from({ length: 81 }, (_, i) => {
      const t = i / 80,
        h = dolphinTurnEnvelope(t, d.dolphinLoadPercent ?? 100);
      return { x: x0 + t * span, y: waveY - 32 * h.arch + 28 * (h.airborne ? 0 : h.flex - 0.18) };
    });
    path(wavePts, (p) => p, 'abstract-secondary');
    const curPt = wavePts[Math.min(80, Math.round(u * 80))];
    dot(curPt, 5, 'abstract-primary-dot');
    for (const [tag, pos, key] of stages) {
      const sx = x0 + pos * span,
        active = d.energyPhase === key;
      dot(
        { x: sx, y: waveY },
        active ? 5.5 : 3.5,
        active ? 'abstract-front-dot' : 'abstract-secondary-dot',
      );
      label(sx, 72, tag, 'middle');
    }
    const snowY = 218,
      boardY =
        snowY - Math.min(70, liftM * 140) - 52 * Math.abs(Math.sin((pitchDeg * Math.PI) / 180));
    line({ x: 24, y: snowY }, { x: w - 24, y: snowY }, 'abstract-guide', 2);
    const ends = board(cx, boardY, Math.PI / 2 - (pitchDeg * Math.PI) / 180, 104);
    if (contact === 'tail') dot(ends.a, 6, 'abstract-primary-dot');
    if (contact === 'nose') dot(ends.b, 6, 'abstract-front-dot');
    if (contact === 'air') dot({ x: cx, y: boardY }, 5, 'abstract-secondary-dot');
    label(
      cx,
      244,
      `${contact.toUpperCase()} · air ${Math.round(liftM * 100)} cm · load ${Math.round(d.dolphinLoadPercent ?? 100)}%`,
      'middle',
    );
    label(
      cx,
      266,
      `Front → rear · ${Math.round(d.dolphinKneeDelayPercent ?? 10)}% delay · keep flowing`,
      'middle',
    );
  } else if (d.visual === 'static-down') {
    const u = d.cyclePhase ?? (phase * 4) % 1,
      activeSide = d.activeSide ?? 'toe',
      pulse = d.retractionPulse ?? 0,
      proj = d.projectionEnvelope ?? 0;
    const x0 = 24,
      x1 = w - 24,
      span = x1 - x0,
      baseY = 146;
    const bodyPts = Array.from({ length: 49 }, (_, i) => {
      const t = i / 48;
      const pr = t >= 0.14 && t < 0.54 ? Math.sin((Math.PI * (t - 0.14)) / 0.4) ** 2 : 0;
      const rt = t >= 0.46 && t < 0.86 ? Math.sin((Math.PI * (t - 0.46)) / 0.4) ** 2 : 0;
      return { x: x0 + t * span, y: 82 + (10 * pr + 28 * rt) };
    });
    const boardPts = Array.from({ length: 49 }, (_, i) => {
      const t = i / 48;
      const rt = t >= 0.46 && t < 0.86 ? Math.sin((Math.PI * (t - 0.46)) / 0.4) ** 2 : 0;
      return { x: x0 + t * span, y: baseY - 22 * rt };
    });
    path(bodyPts, (p) => p, 'abstract-secondary');
    path(boardPts, (p) => p, 'abstract-primary');
    const idx = Math.min(48, Math.round(u * 48));
    line(bodyPts[idx], boardPts[idx], 'abstract-reference', 2);
    dot(bodyPts[idx], 4.5, 'abstract-secondary-dot');
    dot(boardPts[idx], 4.5, 'abstract-primary-dot');
    const dir = activeSide === 'toe' ? 1 : -1,
      bracketX = cx + dir * (18 + 28 * proj);
    line({ x: cx, y: 178 }, { x: bracketX, y: 178 }, 'abstract-primary', 4);
    line({ x: bracketX, y: 172 }, { x: bracketX, y: 184 }, 'abstract-primary', 3);
    const strapX = cx - 28,
      freeX = cx + 32,
      footY = 208;
    el('rect', {
      x: strapX - 22,
      y: footY - 8,
      width: 44,
      height: 16,
      rx: 4,
      class: 'abstract-primary',
      style: 'fill:var(--abstract-line);fill-opacity:.22',
    });
    dot({ x: strapX, y: footY }, 4.5, 'abstract-front-dot');
    el('circle', {
      cx: freeX,
      cy: footY,
      r: 8,
      class: 'abstract-reference',
      fill: 'none',
      'stroke-dasharray': '3 3',
    });
    dot({ x: freeX, y: footY }, 4, 'abstract-secondary-dot');
    label(strapX, 228, 'STRAPPED', 'middle');
    label(freeX, 228, 'SUPPORT FOOT', 'middle');
    label(
      cx,
      248,
      `${activeSide.toUpperCase()} projection ${Math.round(proj * 100)}% · retraction ${Math.round(pulse * 100)}%`,
      'middle',
    );
    label(cx, 266, 'One-foot rehearsal cue · retract legs to pull board up', 'middle');
  } else if (d.visual === 'butter-yoga') {
    const pitch = ((d.boardPitchDeg ?? 0) * Math.PI) / 180,
      endSign = d.supportEnd === 'tail' ? -1 : 1;
    const snowY = 188,
      half = 68,
      pivotX = cx + endSign * half * 0.78;
    line({ x: 20, y: snowY }, { x: w - 20, y: snowY }, 'abstract-guide', 2);
    el('rect', {
      x: pivotX - 20,
      y: snowY - 5,
      width: 40,
      height: 9,
      rx: 3,
      class: 'abstract-primary',
      style: `fill:var(--abstract-line);fill-opacity:${d.contact === 'snow' ? 0.1 : 0.26}`,
    });
    label(pivotX, snowY + 18, `${(d.supportEnd ?? 'nose').toUpperCase()} SUPPORT`, 'middle');
    const tipDist = half * 1.56,
      liftedX = pivotX - endSign * tipDist * Math.cos(pitch),
      liftedY = snowY - Math.abs(tipDist * Math.sin(pitch)) - 4;
    const tailPt = endSign > 0 ? { x: liftedX, y: liftedY } : { x: pivotX, y: snowY - 3 };
    const nosePt = endSign > 0 ? { x: pivotX, y: snowY - 3 } : { x: liftedX, y: liftedY };
    line(tailPt, nosePt, 'abstract-primary', 6);
    dot(nosePt, 4.5, 'abstract-front-dot');
    dot(tailPt, 4, 'abstract-secondary-dot');
    const hipNorm = d.hipShiftNorm ?? (s.geometry?.foreAftM ?? 0) / 0.45;
    const comNorm = d.comShiftNorm ?? (s.comForeAftM ?? 0) / 0.45;
    const hipX = cx + hipNorm * half * 0.78,
      comX = cx + comNorm * half * 0.78;
    line({ x: hipX, y: 68 }, { x: hipX, y: snowY - 4 }, 'abstract-secondary', 2.5);
    dot({ x: hipX, y: 86 }, 5, 'abstract-secondary-dot');
    label(hipX, 62, 'HIP', 'middle');
    line({ x: comX, y: 92 }, { x: comX, y: snowY - 4 }, 'abstract-reference', 2.5);
    dot({ x: comX, y: 110 }, 5, 'abstract-primary-dot');
    label(comX, 128, 'COM', 'middle');
    label(
      cx,
      236,
      `Contact: ${(d.contact ?? 'snow').toUpperCase()} · Lifted: ${(d.liftedEnd ?? 'opposite').toUpperCase()} (${Math.abs(d.boardPitchDeg ?? 0).toFixed(0)}°)`,
      'middle',
    );
    label(
      cx,
      258,
      d.drillMode === 'rotational'
        ? `Rotational press · yaw ${(d.rotationDeg ?? 0).toFixed(0)}°`
        : 'Hip shifts past foot · torso counterbalances COM',
      'middle',
    );
  } else if (d.visual === 'sliding-press') {
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position];
    const loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scaleX = 108 / Math.max(1, hiX - loX),
      scaleZ = Math.min(60, (w - 96) / Math.max(0.5, hiZ - loZ));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scaleZ, y: 56 + (p.x - loX) * scaleX });
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
    }
    const here = map(s.position);
    board(here.x, here.y, Math.PI / 2 + s.headingRad, 26);
    dot(here, 4, 'abstract-front-dot');
    const badge = d.contact === 'nose' ? 'NOSE' : d.contact === 'tail' ? 'TAIL' : 'FULL';
    for (const [i, tag] of ['NOSE', 'FULL', 'TAIL'].entries()) {
      const bx = cx + (i - 1) * 64,
        by = 188,
        active = tag === badge;
      el('rect', {
        x: bx - 26,
        y: by - 11,
        width: 52,
        height: 20,
        rx: 4,
        class: active ? 'abstract-primary' : 'abstract-guide',
        style: `fill:var(--abstract-line);fill-opacity:${active ? 0.24 : 0.06}`,
      });
      label(bx, by + 4, tag, 'middle');
    }
    const pitch = ((d.boardPitchDeg ?? 0) * Math.PI) / 180,
      py = 222;
    line({ x: cx - 58, y: py + 4 }, { x: cx + 58, y: py + 4 }, 'abstract-guide', 2);
    const tPt = { x: cx - 44 * Math.cos(pitch), y: py - Math.max(0, 44 * Math.sin(pitch)) },
      nPt = { x: cx + 44 * Math.cos(pitch), y: py - Math.max(0, -44 * Math.sin(pitch)) };
    line(tPt, nPt, 'abstract-primary', 5);
    dot(nPt, 4, 'abstract-front-dot');
    label(
      cx,
      244,
      `Support: ${badge} · Pitch ${Math.abs(d.boardPitchDeg ?? 0).toFixed(0)}°`,
      'middle',
    );
    label(
      cx,
      262,
      d.drillMode === 'butter'
        ? `Sliding 180° butter · yaw ${Math.round(d.butterYawDeg ?? 0)}°`
        : 'Moving flatland press progression',
      'middle',
    );
  } else if (d.visual === 'straight-air' && d.terrainProfile?.length) {
    const rows = d.terrainProfile,
      lo = rows[0].x,
      hi = rows.at(-1).x,
      scale = (w - 32) / Math.max(1, hi - lo);
    const map = (p) => ({ x: 16 + (p.x - lo) * scale, y: 198 - p.y * 185 });
    path(rows, map, 'abstract-reference');
    const arcPts = Array.from({ length: 65 }, (_, i) => {
      const u = i / 64,
        px = 18 * u,
        airW = u > 0.42 && u < 0.66,
        t = airW ? (u - 0.42) / 0.24 : 0,
        lift = airW ? 0.24 * Math.sin(Math.PI * t) : 0;
      const baseH = 0.28 * Math.exp(-(((px - 7.5) / 2.35) ** 2));
      return map({ x: px, y: baseH + lift + 0.03 });
    });
    path(arcPts, (p) => p, 'abstract-guide');
    const playedArc = arcPts.slice(0, Math.max(2, Math.round(phase * 64) + 1));
    path(playedArc, (p) => p, 'abstract-primary');
    const pitch = ((d.boardPitchDeg ?? 0) * Math.PI) / 180,
      cy = d.boardCenterHeightM ?? s.position.y;
    const b0 = map({ x: s.position.x - 0.78 * Math.cos(pitch), y: cy + 0.78 * Math.sin(pitch) });
    const b1 = map({ x: s.position.x + 0.78 * Math.cos(pitch), y: cy - 0.78 * Math.sin(pitch) });
    line(b0, b1, 'abstract-primary', 5);
    dot(b1, 4, 'abstract-front-dot');
    const phases = [
      ['APPROACH', 0.16],
      ['TAKE-OFF', 0.36],
      ['FLIGHT', 0.54],
      ['LANDING', 0.76],
    ];
    for (const [name, u] of phases) {
      const px = 16 + (18 * u - lo) * scale,
        active = d.phaseName === name;
      dot(
        { x: px, y: 214 },
        active ? 4.5 : 3,
        active ? 'abstract-primary-dot' : 'abstract-secondary-dot',
      );
      label(px, 230, name, 'middle');
    }
    label(
      cx,
      256,
      air
        ? `AIRBORNE · +${Math.round((d.liftM ?? 0) * 100)} cm clearance`
        : 'SNOW · two-foot contact',
      'middle',
    );
  } else if (d.visual === 'switching-hands') {
    const u = d.turnPhase ?? phase,
      steerDeg = d.lowerSteerDeg ?? 0,
      torsoDiff = d.torsoBoardYawDiffDeg ?? 0;
    const arcPts = Array.from({ length: 37 }, (_, i) => {
      const t = i / 36;
      return { x: 30 + (w - 60) * t, y: 96 - 28 * Math.sin(Math.PI * t) };
    });
    path(arcPts, (p) => p, 'abstract-guide');
    const played = arcPts.filter((_, i) => i / 36 <= u);
    if (played.length > 1) path(played, (p) => p, 'abstract-primary');
    const cur = arcPts[Math.min(36, Math.round(u * 36))];
    dot(cur, 4.5, 'abstract-primary-dot');
    dot(arcPts[0], 4, 'abstract-secondary-dot');
    dot(arcPts[36], 4, 'abstract-secondary-dot');
    const cy = 168,
      len = 48,
      boardAng = 0,
      torsoAng = (torsoDiff * Math.PI) / 180,
      steerAng = (steerDeg * Math.PI) / 180;
    board(cx, cy, Math.PI / 2 + boardAng, 110);
    line(
      { x: cx - len * Math.cos(torsoAng), y: cy - len * Math.sin(torsoAng) },
      { x: cx + len * Math.cos(torsoAng), y: cy + len * Math.sin(torsoAng) },
      'abstract-reference',
      4,
    );
    const arrowTip = { x: cx + 54 * Math.cos(steerAng), y: cy + 34 * Math.sin(steerAng) };
    line({ x: cx, y: cy }, arrowTip, 'abstract-secondary', 3);
    dot(arrowTip, 4.5, 'abstract-secondary-dot');
    label(
      cx,
      122,
      d.switchWindow ? 'HAND SWITCH AT TRANSITION' : 'Hold lead-hand alignment',
      'middle',
    );
    label(
      cx,
      232,
      `Torso-board diff ${Math.abs(torsoDiff).toFixed(1)}° · Lower steer ${Math.abs(steerDeg).toFixed(0)}°`,
      'middle',
    );
    label(
      cx,
      254,
      d.drillMode === 'hip-holster'
        ? 'Hip-holster hand switch cue'
        : 'Lead-hand alignment over board',
      'middle',
    );
  } else if (d.visual === 'arms-restricted') {
    const u = d.turnPhase ?? phase,
      roll = (((d.boardRollDeg ?? Math.abs(s.rollDeg)) * Math.PI) / 180) * (s.rollDeg < 0 ? -1 : 1);
    line({ x: cx - 58, y: 88 }, { x: cx + 58, y: 88 }, 'abstract-reference', 5);
    el('rect', {
      x: cx - 26,
      y: 76,
      width: 52,
      height: 24,
      rx: 4,
      class: 'abstract-reference',
      style: 'fill:var(--abstract-line);fill-opacity:.14',
    });
    label(cx, 66, `UPPER BODY LOCKED (${(d.armMode ?? 'folded').toUpperCase()})`, 'middle');
    line({ x: 26, y: 152 }, { x: w - 26, y: 152 }, 'abstract-guide', 2);
    const half = 52;
    line(
      { x: cx - half * Math.cos(roll), y: 146 + half * Math.sin(roll) },
      { x: cx + half * Math.cos(roll), y: 146 - half * Math.sin(roll) },
      'abstract-primary',
      6,
    );
    const wavePts = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      return { x: 28 + (w - 56) * t, y: 198 - 18 * Math.sin(2 * Math.PI * t) };
    });
    path(wavePts, (p) => p, 'abstract-secondary');
    const curW = wavePts[Math.min(40, Math.round(u * 40))];
    dot(curW, 4.5, 'abstract-secondary-dot');
    label(
      cx,
      236,
      `Upper yaw 0° · Board carve roll ${Math.abs(d.boardRollDeg ?? s.rollDeg).toFixed(0)}°`,
      'middle',
    );
    label(cx, 256, 'Quiet arms above · active ankle/knee/hip carve below', 'middle');
  } else if (d.visual === 'switch-balance') {
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position],
      loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 48) / Math.max(0.8, hiZ - loZ), 142 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scale, y: 58 + (p.x - loX) * scale });
    if (rows.length > 1) {
      path(rows, map, 'abstract-guide');
      const played = rows.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
      if (d.drillMode !== 'switch-only') {
        const mid = rows.find((r) => r.phase >= 0.5);
        if (mid) {
          const mp = map(mid);
          line({ x: 24, y: mp.y }, { x: w - 24, y: mp.y }, 'abstract-reference', 2);
          label(w - 28, mp.y - 6, 'SWITCH', 'end');
        }
      }
    }
    const here = map(s.position),
      ends = board(here.x, here.y, Math.PI / 2 + s.headingRad, 28);
    dot(ends.b, 5, d.travelStance === 'switch' ? 'abstract-secondary-dot' : 'abstract-front-dot');
    label(
      cx,
      234,
      `${(d.travelStance ?? 'forward').toUpperCase()} STANCE · ${(d.leadEnd ?? 'nose').toUpperCase()} LEAD (${(d.leadFoot ?? 'left').toUpperCase()} FOOT)`,
      'middle',
    );
    label(cx, 254, `Matched ${d.pathWidthM ?? 1.9} m turn corridor · symmetric rhythm`, 'middle');
  } else if (d.visual === 'pendulum-leaf') {
    const passIdx = d.passIndex ?? Math.min(3, Math.floor(phase * 4));
    const leafPts = [
      { x: cx - 58, y: 68 },
      { x: cx + 58, y: 102 },
      { x: cx + 58, y: 118 },
      { x: cx - 58, y: 152 },
      { x: cx - 58, y: 168 },
      { x: cx + 58, y: 202 },
    ];
    line({ x: 26, y: 64 }, { x: 26, y: 204 }, 'abstract-reference', 2);
    dot({ x: 26, y: 204 }, 4, 'abstract-secondary-dot');
    label(34, 74, 'FALL LINE', 'start');
    path(leafPts, (p) => p, 'abstract-guide');
    const totalSegs = leafPts.length - 1,
      prog = phase * totalSegs,
      segIdx = Math.min(totalSegs - 1, Math.floor(prog)),
      segU = prog - segIdx;
    const curX = leafPts[segIdx].x + (leafPts[segIdx + 1].x - leafPts[segIdx].x) * segU;
    const curY = leafPts[segIdx].y + (leafPts[segIdx + 1].y - leafPts[segIdx].y) * segU;
    const played = leafPts.slice(0, segIdx + 1).concat([{ x: curX, y: curY }]);
    if (played.length > 1) path(played, (p) => p, 'abstract-primary');
    const yawOffset = (d.directionSign ?? 1) * (d.pendulumPhase === 'diagonal-drift' ? 0.22 : 0);
    board(curX, curY, Math.PI / 2 + yawOffset, 34);
    dot({ x: curX, y: curY }, 4, 'abstract-primary-dot');
    const gy = 226,
      gL = 38,
      gR = w - 38,
      gMid = cx;
    line({ x: gL, y: gy }, { x: gR, y: gy }, 'abstract-guide', 4);
    line({ x: gMid, y: gy - 7 }, { x: gMid, y: gy + 7 }, 'abstract-reference', 2);
    const shiftNorm = Math.max(-1, Math.min(1, (d.foreAftOffsetM ?? 0) / 0.036));
    dot({ x: gMid + shiftNorm * (gR - gL) * 0.42, y: gy }, 5.5, 'abstract-secondary-dot');
    label(gL, gy - 10, 'AFT', 'start');
    label(gMid, gy - 10, 'CENTRED', 'middle');
    label(gR, gy - 10, 'FORE', 'end');
    label(
      cx,
      256,
      `Uphill (${(d.workingEdge ?? s.activeEdge ?? 'heel').toUpperCase()}) edge · ${d.pendulumPhase === 'diagonal-drift' ? 'Diagonal drift' : 'Centred sideslip'} · pass ${passIdx + 1}/4`,
      'middle',
    );
  } else if (d.visual === 'push-glide') {
    const trackL = 28,
      trackR = w - 28,
      trackW = trackR - trackL,
      trackY = 116;
    line({ x: trackL, y: trackY }, { x: trackR, y: trackY }, 'abstract-guide', 3);
    const curX = trackL + phase * trackW;
    line({ x: trackL, y: trackY }, { x: curX, y: trackY }, 'abstract-primary', 4);
    for (const [idx, px] of [0.14, 0.42].entries()) {
      const mx = trackL + px * trackW,
        active = phase >= px - 0.08;
      el('ellipse', {
        cx: mx,
        cy: trackY - 24,
        rx: 11,
        ry: 5,
        class: active ? 'abstract-primary' : 'abstract-guide',
        fill: 'none',
      });
      label(mx, trackY - 34, `PUSH ${idx + 1}`, 'middle');
    }
    board(curX, trackY, Math.PI / 2, 54);
    dot({ x: curX + 12, y: trackY }, 4.5, 'abstract-front-dot');
    const deckY = 176;
    line({ x: cx - 56, y: deckY }, { x: cx + 56, y: deckY }, 'abstract-primary', 8);
    dot({ x: cx + 24, y: deckY }, 5.5, 'abstract-front-dot');
    label(cx + 24, deckY - 13, 'LOCKED', 'middle');
    const onDeck = d.freeFootState === 'on-deck-beside-binding';
    const freePos = onDeck
      ? { x: cx - 14, y: deckY }
      : { x: cx - 22, y: deckY - 24 - 8 * Math.sin(Math.PI * (d.stagePhase ?? 0)) };
    dot(freePos, 5, 'abstract-secondary-dot');
    label(cx - 20, deckY + 20, onDeck ? 'Free foot beside binding' : 'Free foot skating', 'middle');
    const barY = 228,
      p1 = trackL + 0.28 * trackW,
      p2 = trackL + 0.56 * trackW;
    line({ x: trackL, y: barY }, { x: p1, y: barY }, 'abstract-secondary', 5);
    line({ x: p1, y: barY }, { x: p2, y: barY }, 'abstract-reference', 5);
    line({ x: p2, y: barY }, { x: trackR, y: barY }, 'abstract-primary', 5);
    dot({ x: curX, y: barY }, 5.5, 'abstract-primary-dot');
    label(
      cx,
      256,
      d.skatePhase === 'push-1'
        ? 'Stage 1 · First push'
        : d.skatePhase === 'push-2'
          ? 'Stage 2 · Second push'
          : 'Stage 3 · Balanced flat-base glide',
      'middle',
    );
  } else if (d.visual === 'walking-turns') {
    const steps = d.footsteps ?? [];
    const map = (p) => ({ x: cx + p.z * 36, y: 66 + (p.x / 12) * 146 });
    const curvePts = Array.from({ length: 41 }, (_, i) => {
      const t = i / 40;
      return map({ x: 12 * t, z: 1.4 * Math.sin(2 * Math.PI * t) });
    });
    path(curvePts, (p) => p, 'abstract-guide');
    for (const [i, st] of steps.entries()) {
      const pt = map(st),
        done = phase >= st.phase - 0.04;
      dot(pt, done ? 4 : 2.8, done ? 'abstract-primary-dot' : 'abstract-secondary-dot');
      if (i % 3 === 0)
        label(
          pt.x + (st.side === 'left' ? -12 : 12),
          pt.y + 3,
          st.side === 'left' ? 'L' : 'R',
          'middle',
        );
    }
    const ghostPos = map(s.position);
    const angle = Math.PI / 2 + (d.ghostBoardHeadingRad ?? s.headingRad ?? 0);
    const half = 20,
      ga = { x: ghostPos.x - Math.sin(angle) * half, y: ghostPos.y + Math.cos(angle) * half };
    const gb = { x: ghostPos.x + Math.sin(angle) * half, y: ghostPos.y - Math.cos(angle) * half };
    el('line', {
      x1: ga.x,
      y1: ga.y,
      x2: gb.x,
      y2: gb.y,
      class: 'abstract-reference',
      'stroke-width': 5,
      'stroke-dasharray': '4 3',
    });
    dot(gb, 3.5, 'abstract-front-dot');
    label(
      cx,
      236,
      `Board-off footstep trail · step ${Math.min(steps.length, (d.activeStepIndex ?? 0) + 1)}/${steps.length || 12}`,
      'middle',
    );
    label(cx, 256, 'Ghost board outline shows intended turn heading', 'middle');
  } else if (d.visual === 'fore-aft-traces') {
    const boardUnder = d.coordinationMode !== 'body-over-board';
    const x0 = 24,
      x1 = w - 24,
      span = x1 - x0,
      yBoard = 102,
      yBody = 182;
    line({ x: x0, y: yBoard }, { x: x1, y: yBoard }, 'abstract-guide', 2);
    line({ x: x0, y: yBody }, { x: x1, y: yBody }, 'abstract-guide', 2);
    label(x0, yBoard - 28, 'BOARD CENTRE (SNOW REF)', 'start');
    label(x0, yBody - 28, 'BODY CENTRE (SNOW REF)', 'start');
    const bAmp = boardUnder ? 22 : 4,
      cAmp = boardUnder ? 4 : 21;
    const boardPts = Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      return { x: x0 + t * span, y: yBoard - bAmp * Math.cos(6 * Math.PI * t) };
    });
    const bodyPts = Array.from({ length: 65 }, (_, i) => {
      const t = i / 64;
      return {
        x: x0 + t * span,
        y:
          yBody -
          (boardUnder ? cAmp * Math.sin(6 * Math.PI * t) : cAmp * Math.cos(6 * Math.PI * t)),
      };
    });
    path(boardPts, (p) => p, boardUnder ? 'abstract-primary' : 'abstract-reference');
    path(bodyPts, (p) => p, boardUnder ? 'abstract-reference' : 'abstract-primary');
    const idx = Math.min(64, Math.round(phase * 64));
    dot(boardPts[idx], 5, boardUnder ? 'abstract-primary-dot' : 'abstract-secondary-dot');
    dot(bodyPts[idx], 5, boardUnder ? 'abstract-secondary-dot' : 'abstract-primary-dot');
    line(boardPts[idx], bodyPts[idx], 'abstract-guide', 1.5);
    label(
      cx,
      238,
      `Board Δ ${(d.boardShiftM ?? 0) >= 0 ? '+' : ''}${((d.boardShiftM ?? 0) * 100).toFixed(0)} cm · Body Δ ${(d.bodyShiftM ?? 0) >= 0 ? '+' : ''}${((d.bodyShiftM ?? 0) * 100).toFixed(0)} cm`,
      'middle',
    );
    label(
      cx,
      258,
      boardUnder
        ? 'Board shifts fore/aft under a quiet body'
        : 'Whole body sways fore/aft over board',
      'middle',
    );
  } else if (d.visual === 'pedalling-lanes') {
    const pedal = d.pedalMode !== 'simultaneous';
    const footInput = (phase) => pedallingFootInputs(phase, pedal, d.inputEdgeDeg, d.inputTwistDeg);
    const x0 = 24,
      x1 = w - 24,
      span = x1 - x0,
      yLead = 86,
      yRear = 144;
    line({ x: x0, y: yLead }, { x: x1, y: yLead }, 'abstract-guide', 2);
    line({ x: x0, y: yRear }, { x: x1, y: yRear }, 'abstract-guide', 2);
    label(x0, yLead - 20, 'LEAD FOOT INPUT', 'start');
    label(x0, yRear - 20, 'REAR FOOT INPUT', 'start');
    // Show one heel/toe pair rather than squeezing all eight turns into the
    // same width. The peaks' horizontal separation now reads on a phone.
    const leadPts = Array.from({ length: 97 }, (_, i) => {
      const t = i / 96;
      return { x: x0 + t * span, y: yLead - 16 * footInput(t / 4).leadWave };
    });
    const rearPts = Array.from({ length: 97 }, (_, i) => {
      const t = i / 96;
      return { x: x0 + t * span, y: yRear - 16 * footInput(t / 4).rearWave };
    });
    path(leadPts, (p) => p, 'abstract-primary');
    path(rearPts, (p) => p, 'abstract-secondary');
    const pairPhase = (phase * 4) % 1,
      input = footInput(phase),
      playheadX = x0 + pairPhase * span;
    line({ x: playheadX, y: yLead - 18 }, { x: playheadX, y: yRear + 18 }, 'abstract-guide', 1);
    dot(
      { x: playheadX, y: yLead - 16 * input.leadWave },
      4.5 + 2 * input.leadPress,
      'abstract-front-dot',
    );
    dot(
      { x: playheadX, y: yRear - 16 * input.rearWave },
      4.5 + 2 * input.rearPress,
      'abstract-secondary-dot',
    );
    // An oblique deck view retains real width at flat base. Roll each cross
    // section using the same Version 2 nose/tail sign as Monty's board.
    const section = (z, side) => {
      const roll =
        (((d.boardRollDeg ?? 0) -
          (z / 58) * (d.bindingSectionU ?? 0.275 / 0.775) * (d.torsionTwistDeg ?? 0)) *
          Math.PI) /
        180;
      const x = side * 20 * Math.cos(roll),
        y = side * 20 * Math.sin(roll);
      return { x: cx + z + 0.35 * x, y: 202 + 0.12 * z + 0.7 * x - 0.5 * y };
    };
    const rL = section(-58, -1),
      rR = section(-58, 1),
      mL = section(0, -1),
      mR = section(0, 1),
      fL = section(58, -1),
      fR = section(58, 1);
    el('polygon', {
      points: `${rL.x},${rL.y} ${rR.x},${rR.y} ${mR.x},${mR.y} ${mL.x},${mL.y}`,
      class: 'abstract-secondary',
      style: 'fill:var(--abstract-line);fill-opacity:.16',
    });
    el('polygon', {
      points: `${mL.x},${mL.y} ${mR.x},${mR.y} ${fR.x},${fR.y} ${fL.x},${fL.y}`,
      class: 'abstract-primary',
      style: 'fill:var(--abstract-line);fill-opacity:.22',
    });
    line(rL, rR, 'abstract-secondary', 4);
    line(fL, fR, 'abstract-primary', 4);
    dot({ x: (fL.x + fR.x) / 2, y: (fL.y + fR.y) / 2 }, 3.5, 'abstract-front-dot');
    label(
      cx,
      238,
      `Front → rear · twist ${(d.torsionTwistDeg ?? 0) >= 0 ? '+' : ''}${(d.torsionTwistDeg ?? 0).toFixed(1)}°`,
      'middle',
    );
    label(
      cx,
      258,
      pedal ? 'Roll the front edge · rear follows' : 'Simultaneous baseline · zero phase lag',
      'middle',
    );
  } else {
    const rows = s.path ?? [],
      coords = rows.length ? rows : [s.position],
      loX = Math.min(...coords.map((p) => p.x)),
      hiX = Math.max(...coords.map((p) => p.x)),
      loZ = Math.min(...coords.map((p) => p.z)),
      hiZ = Math.max(...coords.map((p) => p.z));
    const scale = Math.min((w - 40) / Math.max(0.8, hiZ - loZ), 165 / Math.max(0.8, hiX - loX));
    const map = (p) => ({ x: cx + (p.z - (loZ + hiZ) / 2) * scale, y: 72 + (p.x - loX) * scale });
    const runs = [];
    let run = [];
    for (const p of rows) {
      if (p.airborne) {
        if (run.length > 1) runs.push(run);
        run = [];
      } else run.push(p);
    }
    if (run.length > 1) runs.push(run);
    for (const r of runs) path(r, map, 'abstract-guide');
    for (const r of runs) {
      const played = r.filter((p) => p.phase <= phase);
      if (played.length > 1) path(played, map, 'abstract-primary');
    }
    const p = map(s.position);
    board(p.x, p.y, Math.PI / 2 + s.headingRad, 24);
    dot(p, 4, 'abstract-secondary-dot');
    if (d.visual === 'spin') {
      el('circle', {
        cx,
        cy: 147,
        r: 49,
        class: 'abstract-reference',
        fill: 'none',
        'stroke-dasharray': '3 6',
      });
      for (const [i, t] of ['12', '3', '6', '9'].entries()) {
        const a = (i * Math.PI) / 2 - Math.PI / 2;
        label(cx + 61 * Math.cos(a), 151 + 61 * Math.sin(a), t, 'middle');
      }
    }
    const detail =
      d.visual === 'turn-size'
        ? (d.turnSize ?? d.size ?? 'Large → medium → short')
        : d.visual === 'slip-progress'
          ? Number.isFinite(d.slipDistanceM)
            ? d.slipDistanceM.toFixed(1) + ' m slip'
            : 'Shorten the slip'
          : d.visual === 'same-edge'
            ? 'Same named edge · forward / switch'
            : d.visual === 'rail'
              ? 'Pencil trace · smooth edge rolls'
              : d.visual === 'hop-carve'
                ? air
                  ? 'Airborne edge change'
                  : 'Land on the new edge'
                : contact === 'air'
                  ? 'Airborne'
                  : 'Board direction / snow track';
    wrap(detail, 255);
  }
  return (
    d.cue ??
    s.description ??
    'Authored teaching movement; inspect Monty and the matching snow trace.'
  );
}

// Fit the displayed curved/deformed mesh, rather than a flat rectangle with
// nominal tip stations. This only changes authored pop/rolling-support scenes.
export function fitSeriesBBoardSupport(THREE, result, board, frame) {
  const d = result.drill;
  if (
    !d ||
    !(
      ['pop', 'butter-yoga', 'sliding-press', 'dolphin-turns'].includes(d.visual) ||
      d.terrainProfile?.length
    )
  )
    return result;
  frame.updateWorldMatrix(true, true);
  const inverse = frame.matrixWorld.clone().invert(),
    points = [];
  board.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const toFrame = inverse.clone().multiply(mesh.matrixWorld);
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
      points.push(mesh.getVertexPosition(i, new THREE.Vector3()).applyMatrix4(toFrame));
  });
  if (!points.length) return result;
  const rows = d.terrainProfile,
    axis =
      rows?.length && Math.abs(rows.at(-1).x - rows[0].x) > Math.abs(rows.at(-1).z - rows[0].z)
        ? 'x'
        : 'z';
  const height = (p) => {
    if (!rows?.length) return 0;
    const t = p[axis];
    let lo = 0,
      hi = rows.length - 1;
    if (t <= rows[lo][axis]) return rows[lo].y;
    if (t >= rows[hi][axis]) return rows[hi].y;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (rows[mid][axis] <= t) lo = mid;
      else hi = mid;
    }
    const f = (t - rows[lo][axis]) / (rows[hi][axis] - rows[lo][axis]);
    return rows[lo].y + (rows[hi].y - rows[lo].y) * f;
  };
  const yaw = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      result.headingRad,
    ),
    position = new THREE.Vector3(result.position.x, result.position.y, result.position.z);
  const world = points.map((p) =>
    p
      .applyQuaternion(result.motion.board)
      .add(result.motion.boardPosition)
      .applyQuaternion(yaw)
      .add(position),
  );
  let clearance = Infinity;
  for (const p of world) clearance = Math.min(clearance, p.y - height(p));
  const wanted = d.airborne ? Math.max(0, d.liftM ?? 0) : 0,
    adjustment = wanted - clearance;
  const nextPosition = { ...result.position },
    boardPosition = result.motion.boardPosition.clone();
  if (rows?.length) nextPosition.y += adjustment;
  else boardPosition.y += adjustment;
  const contacts = world
    .filter((p) => p.y - height(p) < clearance + 0.0003)
    .map((p) => ({ x: p.x, y: p.y + adjustment, z: p.z }));
  const drill = {
    ...d,
    boardCenterHeightM: nextPosition.y + boardPosition.y,
    supportContacts: contacts,
    supportFit: {
      source: 'displayed-deformed-trackk-board-mesh',
      sampleCount: points.length,
      adjustmentM: adjustment,
      minimumClearanceM: wanted,
      measured: false,
    },
  };
  return {
    ...result,
    position: nextPosition,
    drill,
    motion: { ...result.motion, boardPosition, target: { ...result.motion.target, drill } },
  };
}

export function createSeriesBDrillDecorations(THREE, scene) {
  const root = new THREE.Group();
  root.name = 'Series B teaching details';
  scene.add(root);
  const footRollArrows = ['lead', 'rear'].map((foot, i) => {
    const group = new THREE.Group();
    group.name = `B50 ${foot} ankle roll`;
    const radius = 0.105,
      startAngle = (2 * Math.PI) / 3,
      arc = (7 * Math.PI) / 6;
    const points = Array.from({ length: 25 }, (_, j) => {
      const angle = startAngle - (arc * j) / 24;
      return new THREE.Vector3(radius * Math.cos(angle), radius * Math.sin(angle), 0);
    });
    const material = new THREE.MeshBasicMaterial({
      color: i ? 0xf0a840 : 0x52d3df,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    });
    const shaft = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.012, 8, false),
      material,
    );
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.085, 12), material);
    head.position.copy(points.at(-1));
    head.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(Math.sin(startAngle - arc), -Math.cos(startAngle - arc), 0),
    );
    shaft.renderOrder = head.renderOrder = 9;
    group.add(shaft, head);
    group.visible = false;
    root.add(group);
    return { foot, group, material };
  });
  const updateFootRoll = (rider, result, guides, camera) => {
    const d = result.drill,
      input = d?.footRollInputs;
    for (const { group } of footRollArrows) group.visible = false;
    if (d?.code !== 'B50' || !input) return null;
    const stance = result.motion.target.stance,
      leadSide = stance === 'goofy' ? 'Right' : 'Left',
      carrier =
        rider.root.parent?.getWorldQuaternion(new THREE.Quaternion()) ?? new THREE.Quaternion(),
      symbolFrame = camera?.getWorldQuaternion(new THREE.Quaternion()) ?? carrier,
      viewSign =
        new THREE.Vector3(0, 0, 1)
          .applyQuaternion(carrier)
          .dot(new THREE.Vector3(0, 0, 1).applyQuaternion(symbolFrame)) < 0
          ? -1
          : 1;
    const receipt = {};
    for (const { foot, group, material } of footRollArrows) {
      const side = foot === 'lead' ? leadSide : leadSide === 'Left' ? 'Right' : 'Left',
        strength = input[foot],
        direction = input[foot + 'Side'],
        progress = input[foot + 'Progress'];
      const ankle = rider.bones[side + 'Ankle'].getWorldPosition(new THREE.Vector3());
      group.visible = guides && strength > 0.02;
      // This is a rolling symbol anchored to the boot, not a force arrow.
      // Face it toward the viewer so a side view cannot turn it into a stamp.
      group.position.copy(ankle).add(new THREE.Vector3(0, 0.075, 0).applyQuaternion(carrier));
      group.quaternion
        .copy(symbolFrame)
        .multiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 0, 1),
            (-direction * viewSign * (progress - 0.5) * Math.PI) / 6,
          ),
        );
      group.scale.set(direction * viewSign * (0.85 + 0.2 * strength), 0.85 + 0.2 * strength, 1);
      material.opacity = 0.9 * strength;
      receipt[foot] = {
        side,
        strength,
        progress,
        visible: group.visible,
        axisBoard: [0, 0, 1],
        directionSign: -direction,
        position: ankle.toArray(),
        positionMeasured: false,
        symbolPlane: camera ? 'camera-facing' : 'board-frame',
      };
    }
    return {
      visible: footRollArrows.some(({ group }) => group.visible),
      ...receipt,
      source: 'authored-front-then-rear-ankle-roll',
      pressureMeasured: false,
    };
  };
  const snowArrowSteps = 32,
    snowArrowGeometry = new THREE.BufferGeometry();
  snowArrowGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array((snowArrowSteps * 6 + 3) * 3), 3).setUsage(
      THREE.DynamicDrawUsage,
    ),
  );
  const snowArrow = new THREE.Mesh(
    snowArrowGeometry,
    new THREE.MeshBasicMaterial({
      color: 0x137f90,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  snowArrow.name = 'B08 intended steering arrow';
  snowArrow.visible = false;
  root.add(snowArrow);
  const updateSnowArrow = (result, support, guides) => {
    snowArrow.visible = false;
    if (result.drill?.code !== 'B08') return null;
    const smooth = (t) => {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    };
    const phase = result.sequence?.phase ?? result.motion.target.phase ?? 0,
      swivel = (phase * 4) % 1;
    // Four knee flicks occur in each one-way swivel. Draw on flick two,
    // while the edge is rising, then fade before the reverse swivel.
    const progress = smooth((swivel - 0.25) / 0.22),
      fade = 1 - smooth((swivel - 0.72) / 0.25);
    const strength = result.motion.target.lowerBodySteering?.steeringStrength ?? 0;
    const roll = result.motion.target.boardRollDeg ?? 0,
      turnSide = -Math.sign(roll);
    snowArrow.visible =
      guides && progress > 1e-4 && fade > 1e-4 && strength > 1e-4 && Math.abs(roll) > 1e-4;
    snowArrow.material.opacity = 0.9 * fade * Math.min(1, strength * 1.3);
    if (snowArrow.visible) {
      const pos = snowArrowGeometry.attributes.position,
        radius = 1.45,
        halfWidth = 0.032,
        angle = (Math.PI / 4) * progress;
      const point = (t) => ({
        x: turnSide * radius * (1 - Math.cos(t)),
        z: 0.55 + radius * Math.sin(t),
      });
      const normal = (t) => ({ x: Math.cos(t), z: -turnSide * Math.sin(t) });
      let vertex = 0;
      const put = (p) => pos.setXYZ(vertex++, p.x, 0.016, p.z);
      const edge = (p, n, side) => ({
        x: p.x + side * halfWidth * n.x,
        z: p.z + side * halfWidth * n.z,
      });
      for (let i = 0; i < snowArrowSteps; i++) {
        const a = (angle * i) / snowArrowSteps,
          b = (angle * (i + 1)) / snowArrowSteps,
          pa = point(a),
          pb = point(b),
          na = normal(a),
          nb = normal(b);
        const al = edge(pa, na, -1),
          ar = edge(pa, na, 1),
          bl = edge(pb, nb, -1),
          br = edge(pb, nb, 1);
        for (const p of [al, ar, bl, ar, br, bl]) put(p);
      }
      const end = point(angle),
        n = normal(angle),
        t = { x: turnSide * Math.sin(angle), z: Math.cos(angle) };
      const head = Math.min(1, progress * 4);
      put({ x: end.x + 0.16 * head * t.x, z: end.z + 0.16 * head * t.z });
      put({
        x: end.x - 0.025 * t.x + 0.14 * head * n.x,
        z: end.z - 0.025 * t.z + 0.14 * head * n.z,
      });
      put({
        x: end.x - 0.025 * t.x - 0.14 * head * n.x,
        z: end.z - 0.025 * t.z - 0.14 * head * n.z,
      });
      pos.needsUpdate = true;
      snowArrowGeometry.computeBoundingSphere();
      // Keep this intended direction on the snow plane, independent of
      // board roll. It illustrates a possible turn while Monty stays put.
      snowArrow.position.copy(support.point({ x: result.position.x, y: 0, z: result.position.z }));
      snowArrow.quaternion
        .copy(support.rotation)
        .multiply(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), result.headingRad),
        );
    }
    return {
      visible: snowArrow.visible,
      progress,
      opacity: snowArrow.material.opacity,
      turnSide,
      angleDeg: 45 * progress,
      source: 'authored-intended-steering-direction',
      positionMeasured: false,
    };
  };
  const amber = new THREE.MeshBasicMaterial({
    color: 0xe6a24a,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const beams = Array.from({ length: 2 }, () => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), amber);
    root.add(mesh);
    return mesh;
  });
  const cups = Array.from({ length: 2 }, () => {
    const g = new THREE.Group(),
      cup = new THREE.Mesh(
        new THREE.CylinderGeometry(0.052, 0.042, 0.095, 18, 1, true),
        new THREE.MeshStandardMaterial({ color: 0xe4ad50, roughness: 0.8, side: THREE.DoubleSide }),
      );
    const liquid = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 18),
      new THREE.MeshBasicMaterial({ color: 0x5dced9, side: THREE.DoubleSide }),
    );
    liquid.rotation.x = -Math.PI / 2;
    liquid.position.y = 0.022;
    g.add(cup, liquid);
    root.add(g);
    return g;
  });
  const imprints = new THREE.LineSegments(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x697d88, transparent: true, opacity: 0.75 }),
  );
  root.add(imprints);
  const terrain = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({ color: 0xd9e5ed, roughness: 1, side: THREE.DoubleSide }),
  );
  root.add(terrain);
  const crest = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x8298a7, transparent: true, opacity: 0.75 }),
  );
  root.add(crest);
  const topsLine3d = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x2b8cbe, transparent: true, opacity: 0.85 }),
  );
  root.add(topsLine3d);
  const troughsLine3d = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xd95f02, transparent: true, opacity: 0.85 }),
  );
  root.add(troughsLine3d);
  const gateMat = new THREE.MeshStandardMaterial({ color: 0xf07830, roughness: 0.55 });
  const gates = Array.from({ length: 4 }, () => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 16), gateMat);
    cone.geometry.translate(0, 0.19, 0);
    root.add(cone);
    return cone;
  });
  const leaderBoard = new THREE.Group();
  const leaderDeck = new THREE.Mesh(
    new THREE.BoxGeometry(0.29, 0.016, 1.56),
    new THREE.MeshStandardMaterial({
      color: 0x39b8c6,
      roughness: 0.5,
      transparent: true,
      opacity: 0.82,
    }),
  );
  const leaderNose = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 12, 12),
    new THREE.MeshBasicMaterial({ color: 0xf0a840 }),
  );
  leaderNose.position.set(0, 0.025, 0.72);
  leaderBoard.add(leaderDeck, leaderNose);
  root.add(leaderBoard);
  const sponsorPanels = Array.from({ length: 6 }, () => {
    const g = new THREE.Group();
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.55, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x2b6e59, roughness: 0.6 }),
    );
    panel.position.y = 0.32;
    g.add(panel);
    root.add(g);
    return g;
  });
  const footstepMatL = new THREE.MeshStandardMaterial({
    color: 0x39b8c6,
    roughness: 0.65,
    transparent: true,
    opacity: 0.85,
  });
  const footstepMatR = new THREE.MeshStandardMaterial({
    color: 0xf0a840,
    roughness: 0.65,
    transparent: true,
    opacity: 0.85,
  });
  const footstepMeshes = Array.from({ length: 12 }, (_, i) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.012, 0.27),
      i % 2 === 0 ? footstepMatL : footstepMatR,
    );
    m.geometry.translate(0, 0.006, 0);
    root.add(m);
    return m;
  });
  let terrainKey = '';
  const equipmentStates = new Map();
  const offBoardGeometry = (skin) => {
    if (equipmentStates.has(skin)) return equipmentStates.get(skin);
    const original = skin.geometry,
      indices = [],
      groups = [];
    for (let materialIndex = 0; materialIndex < skin.material.length; materialIndex++) {
      const start = indices.length;
      skin.userData.parts.forEach((name, i) => {
        if (/binding|ankle strap|toe strap/.test(name)) return;
        const { range, index } = skin.userData.partGeometry(i);
        if (range.materialIndex !== materialIndex) return;
        for (let k = range.start; k < range.start + range.count; k++) indices.push(index[k]);
      });
      if (indices.length > start)
        groups.push({ start, count: indices.length - start, materialIndex });
    }
    const geometry = original.clone();
    geometry.setIndex(indices);
    geometry.clearGroups();
    for (const group of groups) geometry.addGroup(group.start, group.count, group.materialIndex);
    const state = { original, geometry };
    equipmentStates.set(skin, state);
    return state;
  };
  const v = (p) => new THREE.Vector3(p.x, p.y, p.z),
    world = (p, support) => support.point(p);
  return {
    prepareEquipment(rider) {
      const state = equipmentStates.get(rider.bodyMesh);
      if (state && rider.bodyMesh.geometry === state.geometry)
        rider.bodyMesh.geometry = state.original;
    },
    update(rider, result, support, { board, guides = true, camera } = {}) {
      const d = result.drill;
      root.visible = !!d;
      const steeringProjection = updateSnowArrow(result, support, guides);
      const footRoll = updateFootRoll(rider, result, guides, camera);
      const off = d?.boardOffAnalogy === true || d?.boardOffWalking === true;
      if (board) board.visible = !off;
      if (off) rider.bodyMesh.geometry = offBoardGeometry(rider.bodyMesh).geometry;
      beams.forEach((m) => (m.visible = !!d && d.visual === 'headlights'));
      cups.forEach((m) => (m.visible = !!d && d.visual === 'shoulders'));
      terrain.visible = crest.visible = !!d?.terrainProfile?.length;
      imprints.visible = !!d?.imprints?.length;
      topsLine3d.visible = troughsLine3d.visible = !!(
        d?.topsLine?.length && d?.troughsLine?.length
      );
      gates.forEach((g, i) => (g.visible = !!d?.gates?.[i]));
      leaderBoard.visible = !!d && d.visual === 'top-gun' && !!d.leaderPosition;
      sponsorPanels.forEach((g, i) => {
        const target = d?.sponsorTargets?.[i];
        g.visible = !!d && d.visual === 'sponsor-turns' && !!target;
        if (g.visible) {
          g.position.copy(world({ x: target.x, y: 0, z: target.z }, support));
          g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), support.normal);
        }
      });
      footstepMeshes.forEach((m, i) => {
        const step = d?.footsteps?.[i];
        m.visible = !!d && !!step;
        if (m.visible) {
          m.position.copy(world({ x: step.x, y: step.y ?? 0, z: step.z }, support));
          const align = new THREE.Quaternion().setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            support.normal,
          );
          const yaw = new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            step.headingRad ?? 0,
          );
          m.quaternion.copy(align).multiply(yaw);
        }
      });
      if (!d) return { active: false };
      if (d.visual === 'headlights')
        for (const [i, side] of ['Left', 'Right'].entries()) {
          const knee = rider.bones[side + 'Knee'].getWorldPosition(new THREE.Vector3()),
            ankle = rider.bones[side + 'Ankle'].getWorldPosition(new THREE.Vector3()),
            hip = rider.bones[side + 'Hip'].getWorldPosition(new THREE.Vector3());
          const direction = knee.clone().sub(hip.clone().lerp(ankle, 0.5));
          direction.addScaledVector(support.normal, -direction.dot(support.normal));
          if (direction.lengthSq() < 1e-8) direction.set(1, 0, 0);
          direction.normalize();
          const end = support.gravityProjection(
              knee.clone().addScaledVector(direction, 0.85),
              0.025,
            ),
            sideAxis = direction.clone().cross(support.normal).normalize().multiplyScalar(0.19);
          const points = [knee, end.clone().add(sideAxis), end.clone().sub(sideAxis)];
          beams[i].geometry.setAttribute(
            'position',
            new THREE.Float32BufferAttribute(
              points.flatMap((p) => p.toArray()),
              3,
            ),
          );
          beams[i].geometry.computeBoundingSphere();
        }
      if (d.visual === 'shoulders')
        for (const [i, side] of ['Left', 'Right'].entries()) {
          cups[i].position
            .copy(rider.bones[side + 'Shoulder'].getWorldPosition(new THREE.Vector3()))
            .addScaledVector(support.normal, 0.065);
          cups[i].quaternion.copy(rider.bones.Chest.getWorldQuaternion(new THREE.Quaternion()));
        }
      if (imprints.visible) {
        const points = [];
        for (const mark of d.imprints) {
          const a = v(mark.position),
            axis = new THREE.Vector3(
              Math.sin(mark.headingRad),
              0,
              Math.cos(mark.headingRad),
            ).multiplyScalar(0.84);
          points.push(world(a.clone().sub(axis), support), world(a.clone().add(axis), support));
        }
        imprints.geometry.dispose();
        imprints.geometry = new THREE.BufferGeometry().setFromPoints(points);
      }
      if (terrain.visible) {
        const key = JSON.stringify([d.terrainProfile, d.terrainHalfWidthM, support.slopeDeg]);
        if (key !== terrainKey) {
          terrainKey = key;
          const rows = d.terrainProfile,
            width = d.terrainHalfWidthM ?? 1.5,
            vertices = [];
          const along = v(rows.at(-1)).sub(v(rows[0]));
          along.y = 0;
          along.normalize();
          const across = new THREE.Vector3(along.z, 0, -along.x).multiplyScalar(width);
          for (let i = 1; i < rows.length; i++) {
            const a = v(rows[i - 1]),
              b = v(rows[i]);
            for (const p of [
              a.clone().sub(across),
              a.clone().add(across),
              b.clone().sub(across),
              a.clone().add(across),
              b.clone().add(across),
              b.clone().sub(across),
            ])
              vertices.push(...world(p, support).toArray());
          }
          terrain.geometry.dispose();
          terrain.geometry = new THREE.BufferGeometry();
          terrain.geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
          terrain.geometry.computeVertexNormals();
          crest.geometry.dispose();
          crest.geometry = new THREE.BufferGeometry().setFromPoints(
            rows.map((p) => world({ ...p, y: p.y + 0.005 }, support)),
          );
        }
      }
      if (topsLine3d.visible) {
        topsLine3d.geometry.dispose();
        topsLine3d.geometry = new THREE.BufferGeometry().setFromPoints(
          d.topsLine.map((p) => world({ ...p, y: p.y + 0.012 }, support)),
        );
        troughsLine3d.geometry.dispose();
        troughsLine3d.geometry = new THREE.BufferGeometry().setFromPoints(
          d.troughsLine.map((p) => world({ ...p, y: p.y + 0.012 }, support)),
        );
      }
      if (d.gates?.length)
        d.gates.slice(0, gates.length).forEach((gate, i) => {
          gates[i].position.copy(world({ x: gate.x, y: gate.y ?? 0, z: gate.z }, support));
          gates[i].quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), support.normal);
        });
      if (leaderBoard.visible) {
        leaderBoard.position.copy(
          world({ x: d.leaderPosition.x, y: 0.012, z: d.leaderPosition.z }, support),
        );
        const align = new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          support.normal,
        );
        const yaw = new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          d.leaderHeadingRad ?? 0,
        );
        leaderBoard.quaternion.copy(align).multiply(yaw);
      }
      return {
        active: true,
        code: d.code,
        visual: d.visual,
        headlights: d.visual === 'headlights' ? 2 : 0,
        cups: d.visual === 'shoulders' ? 2 : 0,
        terrain: terrain.visible,
        imprints: d.imprints?.length ?? 0,
        gates: d.gates?.length ?? 0,
        leaderBoard: leaderBoard.visible,
        sponsorPanels: d.sponsorTargets?.length ?? 0,
        steeringProjection,
        footRoll,
      };
    },
    dispose() {
      for (const [skin, state] of equipmentStates) {
        if (skin.geometry === state.geometry) skin.geometry = state.original;
        state.geometry.dispose();
      }
      equipmentStates.clear();
      const geometries = new Set(),
        materials = new Set();
      root.traverse((o) => {
        if (o.geometry) geometries.add(o.geometry);
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          if (m) materials.add(m);
      });
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      root.removeFromParent();
    },
  };
}
