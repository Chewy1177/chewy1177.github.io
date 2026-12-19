// Coach Mode presets, clean Level 1-4 mandatory turns, speed stops, and live turn-phase helpers
// for Trackk KSM Simulator V8.7.

export const POCKET_KNIFE_VERSION = Object.freeze({
  version: '2.20.0',
  engine: 'V8.7',
  buildNumber: 23,
  label: 'KSM Simulator v2.20.0 · Build #23 · KSM V8.7',
});

export const POCKET_OUTFIT_PRESETS = Object.freeze([
  Object.freeze({
    id: 'trackk-alpine',
    label: 'Alpine',
    title: '2027 Trackk Alpine (Mantis / Ochre)',
  }),
  Object.freeze({
    id: 'kai',
    label: 'KAI',
    title: 'KAI Fluorescent Yellow (Chartreuse Shell / Graphite)',
  }),
  Object.freeze({
    id: 'glacier-teal',
    label: 'Petrol',
    title: 'Glacier Petrol (Petrol / Rust)',
  }),
  Object.freeze({
    id: 'canadian-mogul',
    label: 'Mogul',
    title: 'Canadian Mogul (Raisin / Gold)',
  }),
  Object.freeze({
    id: 'biomech-lr',
    label: 'Carbon L/R',
    title: 'Biomech Carbon (Right Blue / Left Orange)',
  }),
]);

export const POCKET_DEFAULT_SPEED = 1;
export const POCKET_SPEED_STOPS = Object.freeze([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5]);
export const POCKET_SWITCH_TURN_COUNTS = Object.freeze([2, 3, 4]);
export const DEFAULT_SWITCH_TURN_COUNT = 3;

export const LEVEL_MANDATORY_TURNS = Object.freeze([
  {
    id: 'l1',
    label: 'Level 1',
    turns: Object.freeze([
      {
        id: 'l1-beginner',
        label: 'Beginner (Reg + Sw)',
        shortLabel: 'Beg Reg+Sw',
        meta: '5.5 m · Mid-Run Flip',
        midRunSwitchTurns: 3,
        frontFootPivot: 0.34,
        widthM: 5.5,
        carvePct: 0,
        movement: 'sliding',
        edgeDeg: 16,
        weightMode: 'extension',
        weightAmount: 100,
        inclinationPct: 50,
        stance: 'regular',
      },
      {
        id: 'l1-intermediate-sliding',
        label: 'Med Sliding',
        shortLabel: 'Med Slide',
        meta: '8.0 m · Sliding',
        midRunSwitchTurns: 0,
        frontFootPivot: 0.28,
        widthM: 8.0,
        carvePct: 15,
        movement: 'sliding',
        edgeDeg: 18,
        weightMode: 'extension',
        weightAmount: 100,
        inclinationPct: 50,
        stance: 'regular',
      },
      {
        id: 'l1-open-carved',
        label: 'Open Carved',
        shortLabel: 'Open Carve',
        meta: '5.0 m · Carved',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 5.0,
        carvePct: 90,
        movement: 'carve',
        edgeDeg: 26,
        weightMode: 'extension',
        weightAmount: 100,
        inclinationPct: 60,
        stance: 'regular',
      },
    ]),
  },
  {
    id: 'l2',
    label: 'Level 2',
    turns: Object.freeze([
      {
        id: 'l2-novice',
        label: 'Novice (Reg + Sw)',
        shortLabel: 'Nov Reg+Sw',
        meta: '5.0 m · Mid-Run Flip',
        midRunSwitchTurns: 3,
        frontFootPivot: 0.26,
        widthM: 5.0,
        carvePct: 0,
        movement: 'sliding',
        edgeDeg: 16,
        weightMode: 'extension',
        weightAmount: 100,
        inclinationPct: 50,
        stance: 'regular',
      },
      {
        id: 'l2-short-sliding',
        label: 'Short Sliding',
        shortLabel: 'Short Slide',
        meta: '4.0 m · Sliding',
        midRunSwitchTurns: 0,
        frontFootPivot: 0.22,
        widthM: 4.0,
        carvePct: 15,
        movement: 'sliding',
        edgeDeg: 20,
        weightMode: 'extension',
        weightAmount: 110,
        inclinationPct: 30,
        stance: 'regular',
      },
      {
        id: 'l2-intermediate-carved',
        label: 'Med Carved',
        shortLabel: 'Med Carve',
        meta: '9.5 m · Carved',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 9.5,
        carvePct: 100,
        movement: 'carve',
        edgeDeg: 28,
        weightMode: 'extension',
        weightAmount: 100,
        inclinationPct: 55,
        stance: 'regular',
      },
    ]),
  },
  {
    id: 'l3',
    label: 'Level 3',
    turns: Object.freeze([
      {
        id: 'l3-medium',
        label: 'Medium (Reg + Sw)',
        shortLabel: 'Med Reg+Sw',
        meta: '7.5 m · Mid-Run Flip',
        midRunSwitchTurns: 3,
        frontFootPivot: 0,
        widthM: 7.5,
        carvePct: 45,
        movement: 'blend',
        edgeDeg: 24,
        weightMode: 'mid-weighting',
        weightAmount: 120,
        inclinationPct: 45,
        stance: 'regular',
      },
      {
        id: 'l3-short-turns',
        label: 'Short Turns',
        shortLabel: 'Short 3.5m',
        meta: '3.5 m · Dynamic',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 3.5,
        carvePct: 40,
        movement: 'blend',
        edgeDeg: 26,
        weightMode: 'mid-weighting',
        weightAmount: 140,
        inclinationPct: 20,
        stance: 'regular',
      },
      {
        id: 'l3-long-turns',
        label: 'Long Turns',
        shortLabel: 'Long 12m',
        meta: '12.0 m · Blend',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 12.0,
        carvePct: 65,
        movement: 'blend',
        edgeDeg: 28,
        weightMode: 'extension',
        weightAmount: 110,
        inclinationPct: 55,
        stance: 'regular',
      },
    ]),
  },
  {
    id: 'l4',
    label: 'Level 4',
    turns: Object.freeze([
      {
        id: 'l4-expert-short',
        label: 'Expert Short',
        shortLabel: 'Exp Short',
        meta: '2.5 m · Dynamic',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 2.5,
        carvePct: 45,
        movement: 'blend',
        edgeDeg: 28,
        weightMode: 'mid-weighting',
        weightAmount: 145,
        inclinationPct: 10,
        stance: 'regular',
      },
      {
        id: 'l4-medium',
        label: 'Medium (Reg + Sw)',
        shortLabel: 'Exp Reg+Sw',
        meta: '7.0 m · Mid-Run Flip',
        midRunSwitchTurns: 3,
        frontFootPivot: 0,
        widthM: 7.0,
        carvePct: 50,
        movement: 'blend',
        edgeDeg: 26,
        weightMode: 'mid-weighting',
        weightAmount: 125,
        inclinationPct: 30,
        stance: 'regular',
      },
      {
        id: 'l4-long-turns',
        label: 'Long Turns',
        shortLabel: 'Exp Long',
        meta: '12.0 m · Dynamic',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 12.0,
        carvePct: 70,
        movement: 'blend',
        edgeDeg: 30,
        weightMode: 'mid-weighting',
        weightAmount: 125,
        inclinationPct: 45,
        stance: 'regular',
      },
      {
        id: 'l4-corridor',
        label: '8m Corridor',
        shortLabel: '8m Corridor',
        meta: '8.0 m · Steep Line',
        midRunSwitchTurns: 0,
        frontFootPivot: 0,
        widthM: 8.0,
        carvePct: 80,
        movement: 'blend',
        edgeDeg: 30,
        weightMode: 'mid-weighting',
        weightAmount: 130,
        inclinationPct: 30,
        stance: 'regular',
      },
    ]),
  },
]);

export function findMandatoryTurnById(id) {
  for (const level of LEVEL_MANDATORY_TURNS) {
    const turn = level.turns.find((t) => t.id === id);
    if (turn) return { level, turn };
  }
  return null;
}

/**
 * Step playback speed through the canonical 50% to 250% quick-toggle increments
 * (0.5x, 0.75x, 1.0x, 1.25x, 1.5x, 1.75x, 2.0x, 2.25x, 2.5x), wrapping cleanly from 2.5x back down to 0.5x.
 */
export function nextPocketSpeed(currentSpeed, stops = POCKET_SPEED_STOPS) {
  const cur = Number.isFinite(Number(currentSpeed)) ? Number(currentSpeed) : POCKET_DEFAULT_SPEED;
  const exactIdx = stops.findIndex((s) => Math.abs(cur - s) < 0.04);
  if (exactIdx >= 0) return stops[(exactIdx + 1) % stops.length];
  const higher = stops.find((s) => s > cur + 0.04);
  return higher ?? stops[0];
}

export const COACH_STORY_PRESETS = Object.freeze([
  {
    id: 'beginner-slide',
    label: 'Beginner Slide',
    shortLabel: 'Beginner',
    tag: 'L1',
    summary: 'Calm skidded medium turns · clean snow tracks only',
    carvePct: 0,
    movement: 'sliding',
    edgeDeg: 16,
    widthM: 6.5,
    weightMode: 'extension',
    weightAmount: 100,
    inclinationPct: 50,
    bindingPreset: 'duck',
    frontDeg: 15,
    rearDeg: -15,
    view: 'angle',
    overlays: { tracks: true, force: false, com: false },
  },
  {
    id: 'clean-medium-carve',
    label: 'Clean Carve',
    shortLabel: 'Carve',
    tag: 'L2–L3',
    summary: 'Pure pencil-line carved medium turns · full physics overlays',
    carvePct: 100,
    movement: 'carve',
    edgeDeg: 28,
    widthM: 6.5,
    weightMode: 'extension',
    weightAmount: 100,
    inclinationPct: 50,
    bindingPreset: 'duck',
    frontDeg: 15,
    rearDeg: -15,
    view: 'angle',
    overlays: { tracks: true, force: true, com: true },
  },
  {
    id: 'dynamic-short',
    label: 'Dynamic Short',
    shortLabel: 'Dyn Short',
    tag: 'L3–L4',
    summary: 'Squiggles-grounded deep short-turn flexion & crisp angulation',
    carvePct: 45,
    movement: 'blend',
    edgeDeg: 26,
    widthM: 3.0,
    weightMode: 'mid-weighting',
    weightAmount: 140,
    inclinationPct: 15,
    bindingPreset: 'duck',
    frontDeg: 15,
    rearDeg: -15,
    view: 'tail-low',
    overlays: { tracks: true, force: true, com: true },
  },
  {
    id: 'down-unweight-short',
    label: 'Down-Unweight',
    shortLabel: 'Down-Unw',
    tag: 'L3–L4',
    summary: 'Steep & bumpy cross-under leg retraction through edge change',
    carvePct: 50,
    movement: 'blend',
    edgeDeg: 26,
    widthM: 3.0,
    weightMode: 'retraction',
    weightAmount: 160,
    inclinationPct: 15,
    bindingPreset: 'duck',
    frontDeg: 15,
    rearDeg: -15,
    view: 'angle',
    overlays: { tracks: true, force: true, com: true },
  },
  {
    id: 'mid-weight-swoop',
    label: 'Mid-Weight Swoop',
    shortLabel: 'Swoop',
    tag: 'L3',
    summary: 'Combined crossover + retraction swoop · Freeride stance',
    carvePct: 85,
    movement: 'carve',
    edgeDeg: 28,
    widthM: 6.5,
    weightMode: 'mid-weighting',
    weightAmount: 120,
    inclinationPct: 50,
    bindingPreset: 'freeride',
    frontDeg: 21,
    rearDeg: -3,
    view: 'angle',
    overlays: { tracks: true, force: true, com: true },
  },
  {
    id: 'posi-euro-carve',
    label: 'Posi Euro Carve',
    shortLabel: 'Posi Carve',
    tag: 'Carve',
    summary: 'High-inclination Posi-Posi (+27°/+12°) wide arc · Tail Low',
    carvePct: 100,
    movement: 'carve',
    edgeDeg: 32,
    widthM: 11.0,
    weightMode: 'extension',
    weightAmount: 100,
    inclinationPct: 85,
    bindingPreset: 'posi',
    frontDeg: 27,
    rearDeg: 12,
    view: 'tail-low',
    overlays: { tracks: true, force: true, com: true },
  },
]);

export const COACH_MANEUVER_CATEGORIES = Object.freeze([
  {
    id: 'basics',
    label: 'L1–L2 Basics',
    moves: [
      { id: 'pocket-knife', title: '3-Dial Turn Sandbox', tag: 'Sandbox' },
      { id: 'movement-flat-base-glide', title: 'Flat-Base Glide', tag: 'L1' },
      { id: 'movement-sideslip', title: 'Sideslip', tag: 'L1' },
      { id: 'movement-diagonal-drift', title: 'Diagonal Drift', tag: 'L1' },
      { id: 'b36-inverse-traverse', title: 'Inverse Traverse', tag: 'B36' },
      { id: 'b02-j-turns', title: 'J-Turns · Heel', tag: 'B02' },
      { id: 'b02-j-turns-toe', title: 'J-Turns · Toe', tag: 'B02' },
      { id: 'b01-garlands', title: 'Garlands · Heel', tag: 'B01' },
      { id: 'b01-garlands-toe', title: 'Garlands · Toe', tag: 'B01' },
      { id: 'b03-moustache', title: 'Moustache · Edge Change', tag: 'B03' },
      { id: 'b46-pendulum', title: 'Pendulum', tag: 'B46' },
      { id: 'movement-linked-sliding-turns', title: 'Linked Sliding Turns', tag: 'L1–L2' },
      { id: 'movement-switch-turns', title: 'Switch Turns', tag: 'L2' },
    ],
  },
  {
    id: 'turns',
    label: 'Turns & Carve',
    moves: [
      { id: 'movement-short-radius', title: 'Short-Radius Turns', tag: 'L3–L4' },
      { id: 'movement-medium-radius', title: 'Medium-Radius Turns', tag: 'L2' },
      { id: 'movement-large-radius', title: 'Large-Radius Turns', tag: 'L3' },
      { id: 'movement-blended-sliding-carving', title: 'Blended Slide & Carve', tag: 'L2–L3' },
      { id: 'movement-carved-turns', title: 'Carved Turns', tag: 'L3–L4' },
      { id: 'movement-open-completion', title: 'Open Turn Completion', tag: 'L2' },
      { id: 'movement-closed-completion', title: 'Closed Turn Completion', tag: 'L3' },
      { id: 'b30-sidecut-turns', title: 'Sidecut Turns', tag: 'B30' },
      { id: 'b15-rail-to-rail', title: 'Rail to Rail', tag: 'B15' },
      { id: 'b31-carved-traverses', title: 'Carved Traverses', tag: 'B31' },
      { id: 'b11-x-turns', title: 'X-Turns', tag: 'B11' },
      { id: 'b14-toe-heel-same-edge', title: 'Toe-to-Toe · Heel-to-Heel', tag: 'B14' },
    ],
  },
  {
    id: 'mechanics',
    label: 'Body & Weight',
    moves: [
      { id: 'movement-extension-transition', title: 'Up-Unweighting (Extend)', tag: 'L2' },
      { id: 'movement-retraction-transition', title: 'Down-Unweighting (Retract)', tag: 'L3–L4' },
      { id: 'movement-mid-weighting', title: 'Mid-Weighting (Swoop)', tag: 'L3' },
      { id: 'b24-edge-pressure-steer', title: 'Edge, Pressure, Steer', tag: 'B24' },
      { id: 'b29-pour-water-boots', title: 'Pour Water From Boots (Ankle)', tag: 'B29' },
      { id: 'movement-lower-body-steering', title: 'Lower-Body Steering', tag: 'L2–L3' },
      { id: 'movement-coupled-body-rotation', title: 'Coupled Whole-Body Rotation', tag: 'L1' },
      { id: 'movement-counter-rotation', title: 'Counter-Rotation', tag: 'L3' },
      { id: 'movement-fore-aft-body-movement', title: 'Fore / Aft Movement', tag: 'Skill' },
      { id: 'movement-open', title: 'Open Riding Posture', tag: 'Stance' },
      { id: 'b07-riding-fore-aft', title: 'Riding Fore & Aft', tag: 'B07' },
      { id: 'b09-headlights-knees', title: 'Headlights on Knees', tag: 'B09' },
      { id: 'b10-twist-disks', title: 'Twist the Disks', tag: 'B10' },
      { id: 'b16-drinks-shoulders', title: 'Drinks on Shoulders', tag: 'B16' },
      { id: 'b28-cowboy-knees', title: 'Cowboy Knees', tag: 'B28' },
    ],
  },
  {
    id: 'drills',
    label: 'Drills & Air',
    moves: [
      { id: 'b04-power-pendulum', title: 'Power Pendulum', tag: 'B04' },
      { id: 'b06-hopping-traverse', title: 'Hopping Traverse', tag: 'B06' },
      { id: 'b18-hop-carves', title: 'Hop-Carved Turns', tag: 'B18' },
      { id: 'b19-ollies-nollies', title: 'Ollies & Nollies', tag: 'B19' },
      { id: 'b20-bump-traverse', title: 'Bump Traverse · Absorbers', tag: 'B20' },
      { id: 'b21-sideslip-short-turns', title: 'Sideslip to Short Turns', tag: 'B21' },
      { id: 'b23-pump-turns', title: 'Pump Turns', tag: 'B23' },
      { id: 'b38-dolphin-turns', title: 'Dolphin Turns', tag: 'B38' },
      { id: 'b41-nose-tail-presses', title: 'Nose & Tail Presses', tag: 'B41' },
      { id: 'b13-sliding-360', title: 'Sliding 360s on Snow', tag: 'B13' },
      { id: 'b42-small-straight-airs', title: 'Small Straight Airs', tag: 'B42' },
      { id: 'b32-fall-line-stops', title: 'Fall-Line Stops', tag: 'B32' },
      { id: 'b33-speed-checks', title: 'Speed Checks', tag: 'B33' },
      { id: 'b35-sponsor-turns', title: 'Sponsor Turns', tag: 'B35' },
    ],
  },
]);

export function findCoachPresetById(id) {
  return COACH_STORY_PRESETS.find((preset) => preset.id === id) ?? null;
}

export function findCoachMoveMeta(lessonId) {
  for (const cat of COACH_MANEUVER_CATEGORIES) {
    const move = cat.moves.find((m) => m.id === lessonId);
    if (move) return { category: cat, move };
  }
  return null;
}

/**
 * Derive actual Heel Apex, Toe Apex, and Edge Change scrubber markers directly from
 * sampled track rows (boardRollDeg zero-crossings and local roll peaks), so ticks
 * always align to the real maneuver instead of hardcoded fractions.
 */
export function computePhaseTickMarkers(rows, { stance = 'regular', maxMarkers = 24 } = {}) {
  if (!Array.isArray(rows) || rows.length < 8) return [];
  const n = rows.length;
  const rollAt = (i) => {
    const row = rows[i];
    const r = row?.boardRollDeg ?? row?._trackMeta?.boardRollDeg;
    return Number.isFinite(r) ? r : 0;
  };
  const edgeAt = (i) => {
    const row = rows[i];
    const e = row?.activeEdge ?? row?._trackMeta?.activeEdge;
    if (e === 'heel' || e === 'toe') return e;
    const r = rollAt(i);
    if (Math.abs(r) < 1.5) return 'flat';
    return stance === 'goofy' ? (r > 0 ? 'heel' : 'toe') : r < 0 ? 'heel' : 'toe';
  };
  const phaseAt = (i) => {
    const p = rows[i]?.phase;
    return Number.isFinite(p) ? p : i / Math.max(1, n - 1);
  };
  const isAirborneAt = (i) => Boolean(rows[i]?.airborne ?? rows[i]?._trackMeta?.airborne);

  const edgeChanges = [];
  const apexes = [];
  const airMarkers = [];

  // 1. Edge changes (hysteresis sign crossings of boardRollDeg — works at any sample density)
  let lastCrossPhase = -1;
  let lastSign = 0;
  let lastSignIdx = -1;
  for (let i = 0; i < n; i++) {
    const r = rollAt(i);
    const sign = r > 1.5 ? 1 : r < -1.5 ? -1 : 0;
    if (sign !== 0) {
      if (lastSign !== 0 && sign !== lastSign && lastSignIdx >= 0) {
        const r0 = rollAt(lastSignIdx);
        const r1 = r;
        const denom = Math.abs(r1 - r0) || 1;
        const t = Math.max(0, Math.min(1, Math.abs(r0) / denom));
        const p = phaseAt(lastSignIdx) + (phaseAt(i) - phaseAt(lastSignIdx)) * t;
        if (p - lastCrossPhase >= 0.045) {
          edgeChanges.push({
            phase: p,
            kind: 'edge-change',
            label: 'Edge Change',
            shortLabel: 'EC',
          });
          lastCrossPhase = p;
        }
      }
      lastSign = sign;
      lastSignIdx = i;
    }
  }

  // 2. Local roll peaks (Heel Apex / Toe Apex), including flat-topped plateaus
  const stride = Math.max(1, Math.floor(n / 120));
  let lastApexPhase = -1;
  let i = stride;
  while (i < n - stride) {
    const a = Math.abs(rollAt(i));
    if (a < 6) {
      i++;
      continue;
    }
    const aPrev = Math.abs(rollAt(i - stride));
    if (a >= aPrev) {
      let j = i;
      while (j + stride < n && Math.abs(Math.abs(rollAt(j + stride)) - a) <= 0.15) {
        j += stride;
      }
      const nextIdx = Math.min(n - 1, j + stride);
      const aNext = Math.abs(rollAt(nextIdx));
      const isPeak = a > aNext || (nextIdx === n - 1 && a > aPrev + 1);
      if (isPeak) {
        const mid = Math.round((i + j) * 0.5);
        const p = phaseAt(mid);
        if (p - lastApexPhase >= 0.05) {
          const edge = edgeAt(mid);
          if (edge === 'heel' || edge === 'toe') {
            apexes.push({
              phase: p,
              kind: edge === 'heel' ? 'heel-apex' : 'toe-apex',
              label: edge === 'heel' ? 'Heel Apex' : 'Toe Apex',
              shortLabel: edge === 'heel' ? 'Heel' : 'Toe',
            });
            lastApexPhase = p;
          }
        }
        i = j + stride;
        continue;
      }
    }
    i++;
  }

  // 3. Airborne segments (for hop, ollie, dolphin, and straight-air drills)
  let airStart = -1;
  for (let k = 0; k < n; k++) {
    const air = isAirborneAt(k);
    if (air && airStart < 0) airStart = k;
    const ended = (!air || k === n - 1) && airStart >= 0;
    if (ended) {
      const airEnd = air ? k : k - 1;
      const mid = Math.round((airStart + airEnd) * 0.5);
      airMarkers.push({
        phase: phaseAt(mid),
        kind: 'airborne',
        label: 'Airborne Peak',
        shortLabel: 'Air',
      });
      airStart = -1;
    }
  }

  let markers = [...edgeChanges, ...apexes, ...airMarkers].sort((a, b) => a.phase - b.phase);
  if (markers.length <= maxMarkers) return markers;

  // Preserve both apexes and edge changes proportionally rather than dropping an entire parity
  const downsample = (list, cap) => {
    if (list.length <= cap || cap <= 0) return list.slice(0, Math.max(0, cap));
    const out = [];
    for (let k = 0; k < cap; k++) {
      const idx = Math.min(
        list.length - 1,
        Math.round((k * (list.length - 1)) / Math.max(1, cap - 1)),
      );
      out.push(list[idx]);
    }
    return out;
  };
  const airCap = Math.min(airMarkers.length, Math.max(2, Math.floor(maxMarkers * 0.25)));
  const rem = Math.max(2, maxMarkers - airCap);
  const apexCap = Math.min(apexes.length, Math.ceil(rem * 0.5));
  const ecCap = Math.min(edgeChanges.length, rem - apexCap);
  markers = [
    ...downsample(edgeChanges, ecCap),
    ...downsample(apexes, apexCap),
    ...downsample(airMarkers, airCap),
  ].sort((a, b) => a.phase - b.phase);
  return markers;
}

/**
 * Concise live stage badge for the Phase Scrubber readout.
 */
export function describeLiveTurnPhase({
  boardRollDeg = 0,
  activeEdge = 'flat',
  edgeAmplitudeDeg = 20,
  airborne = false,
} = {}) {
  const absRoll = Math.abs(Number.isFinite(boardRollDeg) ? boardRollDeg : 0);
  if (airborne) {
    return { kind: 'airborne', label: 'Airborne', degText: `${Math.round(absRoll)}°` };
  }
  const peak = Math.max(8, Number.isFinite(edgeAmplitudeDeg) ? edgeAmplitudeDeg : 20);
  if (absRoll < 3.5) {
    return { kind: 'edge-change', label: 'Edge Change', degText: `${Math.round(absRoll)}°` };
  }
  const edgeWord = activeEdge === 'toe' ? 'Toe' : 'Heel';
  const stageWord = absRoll >= peak * 0.78 ? 'Apex' : 'Arc';
  return {
    kind: activeEdge === 'toe' ? 'toe-apex' : 'heel-apex',
    label: `${edgeWord} ${stageWord}`,
    degText: `${Math.round(absRoll)}°`,
  };
}
