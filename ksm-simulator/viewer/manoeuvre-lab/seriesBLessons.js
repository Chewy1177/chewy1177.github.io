// Series B adds teaching tasks to the unchanged 25-item movement vocabulary.
// Source terms are CASI; timing and presentation are authored review choices.
import { seriesBNextLessons } from './seriesBNextLessons.js';
export const SERIES_B_VERSION = 'series-b-b08-b22-teaching-drafts-v15-2026-10-16';
const garland = Object.freeze({
  series: 'B',
  family: 'garland',
  variant: 'chicken-out',
  fixedWorkingEdge: true,
  edgeAmplitudeDeg: 8,
  steeringAmplitudeDeg: 65,
  cycles: 3,
  durationSec: 12,
  maxAmountPercent: 100,
  sources: [
    { pdfPage: 86, printedPage: 86 },
    { pdfPage: 174, printedPage: 174 },
  ],
  courseSources: [
    { level: 1, pdfPage: 14 },
    { level: 2, pdfPage: 12 },
  ],
  aliases: ['Garland Exercise', 'Chicken-Out Turns', 'Fall-Line Pivot Exercise'],
  cue: 'Keep the shoulders and hips aligned over the bindings, with the head turned along the travel direction. Release the edge slightly and steer towards the fall line around a moving leading-foot reference, letting the tail drift. Re-engage and steer back across the hill. Keep the same working edge for all three garlands.',
  objective: 'Practise initiation and completion without changing edges.',
  distinctiveMovement:
    'Three Chicken-Out Turns: steer farther down the fall line, then turn back across the hill on the same edge.',
  reuseStatus: 'Shared garland motion and Monty rig',
  buildStatus: 'Teaching draft for review',
  qualification: 'authored-teaching-example-not-measured-or-certified',
  detectorStatus: 'No automatic drill detection or rider grade.',
  limit:
    'One-edge path and movement timing are authored. No snow friction, pressure or turn force is simulated. The full sequence resets at replay end.',
});
const jTurn = Object.freeze({
  series: 'B',
  family: 'j-turn',
  variant: 'two-foot-revisit',
  fixedWorkingEdge: true,
  edgeAmplitudeDeg: 8,
  teachingSlopeDeg: 20,
  durationSec: 8,
  maxAmountPercent: 100,
  sources: [
    { pdfPage: 74, printedPage: 74 },
    { pdfPage: 86, printedPage: 86 },
  ],
  courseSources: [
    { level: 1, pdfPage: 15 },
    { level: 2, pdfPage: 13 },
  ],
  aliases: ['J-Turns', 'QuickRide J-Turn Revisit'],
  cue: 'Start with a balanced straight glide on a flat base. Look into the turn and steer mainly with the knees around a moving front-foot reference. Let the tail slide out a little, then align across the hill and stop on the uphill edge.',
  objective:
    'Build one complete turn from the fall line to a stop on one uphill edge before linking turns.',
  distinctiveMovement:
    'Straight fall-line glide on a flat base, progressive lower-body steering and uphill edge engagement, then an across-slope stop in a J-shaped trace.',
  reuseStatus:
    'Shared J-turn motion and Monty two-foot rig (QuickRide Phase 4 Turning revisit, p. 86)',
  buildStatus: 'Teaching draft for review',
  qualification: 'authored-teaching-example-not-measured-or-certified',
  detectorStatus: 'No automatic drill detection or rider grade.',
  limit:
    'Two-foot Turning revisit (p. 86); one-foot sliding heel/toe drag (p. 74) is not simulated. Path, deceleration and edge build are authored geometry, not snow friction or pressure.',
});
const moustache = Object.freeze({
  id: 'b03-moustache',
  catalogueLabel: 'B03',
  title: 'Moustache · Fall-Line Edge Change',
  series: 'B',
  family: 'pendulum',
  variant: 'moustache',
  edge: 'heel',
  edgeChoices: false,
  fixedWorkingEdge: false,
  edgeAmplitudeDeg: 8,
  cycles: 4,
  teachingSlopeDeg: 20,
  durationSec: 24,
  maxAmountPercent: 100,
  sources: [{ pdfPage: 86, printedPage: 86 }],
  courseSources: [{ level: 1, pdfPage: 15 }],
  aliases: ['The Moustache', 'Fall-Line Edge Change'],
  cue: 'Start pointing uphill and pause. Flatten while stopped, then release straight downhill, tail-first on the first U. Engage the new edge and follow one continuous U until the opposite tip points uphill. Pause and repeat forward and switch.',
  objective:
    'Chain repeated uphill-pointing edge changes without accelerating in the fall line, alternating forward and switch across the slope.',
  distinctiveMovement:
    'Four uphill arcs linked by a visible stopped edge release and a straight flat-base rollback before the new edge engages. The first rollback is tail-first; subsequent arcs alternate nose and tail leadership.',
  reuseStatus: 'Shared Monty rig with multi-cycle uphill-reversal edge changes',
  buildStatus: 'Teaching draft for review',
  qualification: 'authored-teaching-example-not-measured-or-certified',
  detectorStatus: 'No automatic drill detection or rider grade.',
  limit:
    'Stopped edge releases, flat-base rollbacks and forward/switch arcs are authored path and timing cues, not a friction-stop or snow-force solver. The full path resets at replay end.',
});
export const seriesBLessons = Object.freeze([
  Object.freeze({
    ...garland,
    id: 'b01-garlands',
    catalogueLabel: 'B01',
    title: 'Garlands · Heel side',
    edge: 'heel',
  }),
  Object.freeze({
    ...garland,
    id: 'b01-garlands-toe',
    catalogueLabel: 'B01T',
    title: 'Garlands · Toe side',
    edge: 'toe',
    teachingSlopeDeg: 20,
  }),
  Object.freeze({
    ...jTurn,
    id: 'b02-j-turns',
    catalogueLabel: 'B02',
    title: 'J-Turns · Heel side',
    edge: 'heel',
  }),
  Object.freeze({
    ...jTurn,
    id: 'b02-j-turns-toe',
    catalogueLabel: 'B02T',
    title: 'J-Turns · Toe side',
    edge: 'toe',
  }),
  moustache,
  Object.freeze({
    id: 'b04-power-pendulum',
    catalogueLabel: 'B04',
    title: 'Power Pendulum',
    series: 'B',
    family: 'pendulum',
    variant: 'power-pendulum',
    edge: 'heel',
    edgeChoices: true,
    fixedWorkingEdge: false,
    edgeAmplitudeDeg: 8,
    cycles: 8,
    teachingSlopeDeg: 20,
    durationSec: 36,
    maxAmountPercent: 100,
    trackAsCreated: true,
    sources: [{ pdfPage: 81, printedPage: 81 }],
    aliases: ['The Power Pendulum'],
    cue: 'Begin in a sideslip. Guide the leading end downhill with the core, hips, knees and feet while relaxing the lead ankle. Look and steer back uphill to slow, then repeat in the opposite direction on the same edge.',
    objective:
      'Use core rotation and edge release to guide arcing pendulum runs in both directions.',
    distinctiveMovement:
      'A short sideslip followed by four back-and-forths (eight deep U-shaped passes). Each leading end finishes straight uphill before reversing on the same working edge. The snow track appears only as it is created.',
    reuseStatus: 'Shared Monty rig, sloped snow, core and lower-body steering',
    buildStatus: 'Teaching draft for review',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    detectorStatus: 'No automatic drill detection or rider grade.',
    limit:
      'Travel, slowing, core rotation and board deformation are authored. Foot references remain fixed to the bindings; pressure, boot forces and snow friction are not simulated.',
  }),
  Object.freeze({
    id: 'b05-static-edging',
    catalogueLabel: 'B05',
    title: 'Static edging exercise',
    series: 'B',
    family: 'static-edging',
    variant: 'one-foot-static',
    edge: 'heel',
    pairedEdges: true,
    edgeChoices: false,
    fixedWorkingEdge: true,
    edgeAmplitudeDeg: 20,
    maxEdgeAmplitudeDeg: 20,
    durationSec: 24,
    maxAmountPercent: 200,
    sources: [{ pdfPage: 176, printedPage: 176 }],
    sourceNote:
      'CASI Static Edging Exercise and QuickRide Control; page reference is the glossary edition used by this library.',
    aliases: ['Static Edging Exercise', 'Gas Pedal'],
    cue: 'Start with the free foot between the bindings. Step off and incline with the board leg holding its ready shape; roll the ankle both upright and inclined. Return to the board. Then step off, angulate through the ankle, knee and hip, and roll the ankle once more while keeping the body low. Return smoothly. Heel and toe views play together.',
    objective:
      'See how the ankles, knees and hips tip the board while the free foot supports the rider.',
    distinctiveMovement:
      'Ready-shape inclination with upright and inclined ankle rolls, followed by one full angulation and a separate ankle release-and-retip beneath the low body. Shorter standing pauses make time for the final roll. The free foot steps off the matching edge; movement amount reaches 200%.',
    reuseStatus: 'Shared Monty rig and snow-anchored one-foot support',
    buildStatus: 'Teaching draft for review',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    detectorStatus: 'No automatic drill detection or rider grade.',
    limit:
      'Flat-ground teaching draft: the free foot plants outside the matching heel or toe edge. Spacing, posture and timing are authored for review; this is not the separate moving one-foot sideslip. No pressure or snow force is simulated.',
  }),
  Object.freeze({
    id: 'b06-hopping-traverse',
    catalogueLabel: 'B06',
    title: 'Hopping Through the Traverse',
    series: 'B',
    family: 'traverse',
    variant: 'hop-traverse',
    edge: 'heel',
    edgeChoices: true,
    fixedWorkingEdge: false,
    edgeAmplitudeDeg: 14,
    cycles: 4,
    teachingSlopeDeg: 18,
    durationSec: 16,
    defaultAmountPercent: 250,
    maxAmountPercent: 250,
    sources: [{ pdfPage: 173, printedPage: 173 }],
    courseSources: [
      { level: 1, pdfPage: 14 },
      { level: 2, pdfPage: 17 },
    ],
    aliases: ['Hopping Between the Turns', 'Hopping Through the Traverse'],
    cue: 'How do you know if you are really centred on your board before the slope gets steeper? While traversing on one uphill edge along a straight, flat track, sink deeply into your ankles, knees and hips to preload, then pop with a full two-foot impulse into the air. Both feet leave the snow together and land together on the same straight traverse line, absorbing softly through all three joints.',
    objective:
      'Self-check centred fore-aft stance by generating an even two-foot upward impulse and landing softly on both feet across four hops in the traverse.',
    distinctiveMovement:
      'Four rhythmic two-foot hops across a straight 18° traverse: full-range preload flex, explosive upward impulse into clear air above a flat snow track (SNOW → AIR → SNOW gaps without any wave in the snow line), and soft simultaneous two-foot landings.',
    reuseStatus:
      'Shared Monty rig, sloped snow, preload-and-pop impulse and flat segmented snow track',
    buildStatus: 'Teaching draft for review',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    detectorStatus: 'No automatic drill detection or rider grade.',
    limit:
      'Preload crouch, upward two-foot pop clearance, simultaneous takeoff/landing and flat snow-track air gaps are authored geometry, not simulated jump impulse or snow impact forces.',
  }),
  Object.freeze({
    id: 'b07-riding-fore-aft',
    catalogueLabel: 'B07',
    title: 'Riding fore and aft',
    series: 'B',
    family: 'linked',
    variant: 'fore-aft-blocks',
    edge: 'heel',
    edgeChoices: false,
    fixedWorkingEdge: false,
    cycles: 10,
    durationSec: 60,
    edgeAmplitudeDeg: 8,
    maxEdgeAmplitudeDeg: 20,
    maxAmountPercent: 100,
    foreAftAmplitudeM: 0.06,
    foreAftComTravelM: 0.045,
    sources: [
      { pdfPage: 44, printedPage: 44 },
      { pdfPage: 53, printedPage: 53 },
      { pdfPage: 173, printedPage: 173 },
    ],
    aliases: ['Fore/aft/centred riding', 'Riding Forward, Centred and Back'],
    cue: 'Ride four turns forward, four centered, four aft, four centered, then four forward and repeat. Keep travelling nose-first. Use COM travel to set how far the center of mass moves toward the nose and tail; ease each stance change through the edge-change link.',
    objective:
      'Compare forward, centered and aft riding, returning to centered between the two biases.',
    distinctiveMovement:
      'Twenty alternating-edge turns in five four-turn blocks, with a synchronized stance label, turn counter and achieved whole-body COM companion.',
    reuseStatus: 'Shared linked-turn path, Monty rig and fore/aft position companion',
    buildStatus: 'Teaching draft for review',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    detectorStatus: 'No automatic drill detection or rider grade.',
    limit:
      'Fore/aft shifts, turn path, timing and board shape are authored. Whole-body COM uses Monty’s generic segment masses; it is not measured rider position or pressure. The travel path resets after twenty turns; the last and first forward poses join.',
  }),
  ...seriesBNextLessons,
]);
export function seriesBLessonById(id) {
  return seriesBLessons.find((row) => row.id === id) ?? null;
}

// Fixed recipient view, stored with the source rather than overwritten by
// experiments or a saved Pocket Knife recipe. Feedback notch restores it.
const garlandFeedback = Object.freeze({
  version: SERIES_B_VERSION,
  qualification: 'authored-feedback-draft',
  amountPercent: 100,
  edgeAmplitudeDeg: 8,
  speed: 0.5,
  zoom: 1,
  elevation: 35,
  azimuth: -55,
  joints: true,
  guides: true,
  showCorridor: false,
  trails: true,
  boardFlexEnabled: true,
  boardBendMm: 35,
  boardTwistDeg: -10,
  boardTwistLimitDeg: 10,
  boardTwistLocked: true,
});
export const SERIES_B_FEEDBACK_DEFAULTS = Object.freeze({
  'b01-garlands': Object.freeze({ ...garlandFeedback, id: 'b01-garlands', workingEdge: 'heel' }),
  'b01-garlands-toe': Object.freeze({
    ...garlandFeedback,
    id: 'b01-garlands-toe',
    workingEdge: 'toe',
  }),
  'b02-j-turns': Object.freeze({ ...garlandFeedback, id: 'b02-j-turns', workingEdge: 'heel' }),
  'b02-j-turns-toe': Object.freeze({
    ...garlandFeedback,
    id: 'b02-j-turns-toe',
    workingEdge: 'toe',
  }),
  'b03-moustache': Object.freeze({ ...garlandFeedback, id: 'b03-moustache', workingEdge: 'heel' }),
  'b04-power-pendulum': Object.freeze({
    ...garlandFeedback,
    id: 'b04-power-pendulum',
    workingEdge: 'heel',
    zoom: 0.65,
  }),
  'b05-static-edging': Object.freeze({
    ...garlandFeedback,
    id: 'b05-static-edging',
    workingEdge: 'heel',
    edgeAmplitudeDeg: 20,
    freeFootDistanceM: 0.12,
    staticFootClose: false,
    zoom: 1.05,
    elevation: 20,
    azimuth: 0,
    trails: false,
    boardFlexEnabled: false,
    boardBendMm: 0,
    boardTwistDeg: 0,
    boardTwistLocked: false,
  }),
  'b06-hopping-traverse': Object.freeze({
    ...garlandFeedback,
    id: 'b06-hopping-traverse',
    workingEdge: 'heel',
    amountPercent: 250,
    edgeAmplitudeDeg: 14,
    zoom: 0.85,
  }),
  'b07-riding-fore-aft': Object.freeze({
    ...garlandFeedback,
    id: 'b07-riding-fore-aft',
    workingEdge: 'heel',
    edgeAmplitudeDeg: 8,
    foreAftComTravelCm: 4.5,
    speed: 1,
    zoom: 1.05,
    elevation: 20,
    azimuth: 65,
  }),
  ...Object.fromEntries(
    seriesBNextLessons.map((row) => [
      row.id,
      Object.freeze({
        ...garlandFeedback,
        id: row.id,
        workingEdge: row.edge,
        edgeAmplitudeDeg: row.edgeAmplitudeDeg,
        amountPercent: row.defaultAmountPercent ?? 100,
        drillVariant: row.defaultDrillVariant,
        ...row.feedback,
      }),
    ]),
  ),
});
export const SERIES_B_EDGE_DEFAULTS = Object.freeze(
  Object.fromEntries(
    [
      'b03-moustache',
      'b04-power-pendulum',
      'b06-hopping-traverse',
      ...seriesBNextLessons.filter((row) => row.edgeChoices).map((row) => row.id),
    ].map((id) => [
      id,
      Object.freeze(
        Object.fromEntries(
          ['heel', 'toe'].map((workingEdge) => [
            workingEdge,
            Object.freeze({ ...SERIES_B_FEEDBACK_DEFAULTS[id], workingEdge }),
          ]),
        ),
      ),
    ]),
  ),
);
