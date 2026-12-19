// Movement-first catalogue. Titles share existing Monty mechanics; tactics are optional uses.
export const CASI_COLLECTION_VERSION = 'monty-movements-v25-athletic-down-300';
export const casiLessons = [
  {
    number: 1,
    id: 'movement-flat-base-glide',
    title: 'Flat-base glide',
    facet: 'Travel state',
    observedMovementDefinition:
      'Board travels approximately along its longitudinal axis with a flat-base interval.',
    visualDistinction:
      'Straight trace; low edge; body stays mobile, distinct from a held edge or sideways drift.',
    optionalTacticLinks: 'Straight running',
    guidePages: [
      {
        pdfPage: 73,
        printedPage: 73,
      },
      {
        pdfPage: 74,
        printedPage: 74,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Board attitude and yaw can support low-edge/low-rotation description; independent travel direction and snow-plane reference still needed to call flat-base glide.',
    pyramidCrosswalk: 'P7 held-flat reference',
    cameraBrief: 'Low quarter front camera makes flat board visible.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 1,
    family: 'glide',
    variant: 'flat',
    edgeAmplitudeDeg: 0,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 73,
        printedPage: 73,
      },
      {
        pdfPage: 74,
        printedPage: 74,
      },
    ],
    cue: 'Straight trace; low edge; body stays mobile, distinct from a held edge or sideways drift.',
    objective: 'Board travels approximately along its longitudinal axis with a flat-base interval.',
    limit:
      'Board attitude and yaw can support low-edge/low-rotation description; independent travel direction and snow-plane reference still needed to call flat-base glide.',
    distinctiveMovement:
      'Straight trace; low edge; body stays mobile, distinct from a held edge or sideways drift.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Travel state',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 2,
    id: 'movement-working-edge-traverse',
    title: 'Working-edge traverse',
    facet: 'Travel state',
    observedMovementDefinition: 'Continued travel across slope on one supported edge.',
    visualDistinction:
      'Long across-slope trace and sustained heel/toe support without repeatedly crossing fall line.',
    optionalTacticLinks: 'Carved traverse; traverse with flexion',
    guidePages: [
      {
        pdfPage: 87,
        printedPage: 87,
      },
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 97,
        printedPage: 97,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Need slope/fall-line direction and independent travel path; sustained IMU roll is not proof of grip.',
    pyramidCrosswalk: 'P14 hold line',
    cameraBrief: 'Low downhill-side tracking camera; heel/toe as side variants.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 2,
    family: 'traverse',
    variant: 'heel',
    edgeAmplitudeDeg: 24,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 87,
        printedPage: 87,
      },
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 97,
        printedPage: 97,
      },
    ],
    cue: 'Long across-slope trace and sustained heel/toe support without repeatedly crossing fall line.',
    objective: 'Continued travel across slope on one supported edge.',
    limit:
      'Need slope/fall-line direction and independent travel path; sustained IMU roll is not proof of grip.',
    distinctiveMovement:
      'Long across-slope trace and sustained heel/toe support without repeatedly crossing fall line.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Travel state',
    buildStatus: 'Existing animation; catalogue integration for review',
    reuseStatus: 'Reuse existing studio',
    studioUrl: 'traverse.html',
    reuseFrom: 'Traverse & flex',
  },
  {
    number: 3,
    id: 'movement-sideslip',
    title: 'Sideslip',
    facet: 'Travel state',
    observedMovementDefinition: 'Board stays across fall line while travelling mainly down slope.',
    visualDistinction:
      'Board orientation stays across hill; broad sideways track, modulated edge, gentle stopping.',
    optionalTacticLinks: 'Stop-and-go sideslip',
    guidePages: [
      {
        pdfPage: 77,
        printedPage: 77,
      },
      {
        pdfPage: 78,
        printedPage: 78,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Need board heading versus travel direction; board angular rate alone cannot distinguish slipping from static edge hold.',
    pyramidCrosswalk: 'P1 board across travel',
    cameraBrief: 'Three-quarter downhill camera; uphill-facing toe pose differs from heel.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 3,
    family: 'sideslip',
    variant: 'heel',
    edgeAmplitudeDeg: 14,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 77,
        printedPage: 77,
      },
      {
        pdfPage: 78,
        printedPage: 78,
      },
    ],
    cue: 'Board orientation stays across hill; broad sideways track, modulated edge, gentle stopping.',
    objective: 'Board stays across fall line while travelling mainly down slope.',
    limit:
      'Need board heading versus travel direction; board angular rate alone cannot distinguish slipping from static edge hold.',
    distinctiveMovement:
      'Board orientation stays across hill; broad sideways track, modulated edge, gentle stopping.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Travel state',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 4,
    id: 'movement-diagonal-drift',
    title: 'Diagonal drift',
    facet: 'Travel state',
    observedMovementDefinition: 'Sideways sliding includes a component toward the nose or tail.',
    visualDistinction:
      'Narrow diagonal zigzag with short board shuffles; regular left boot strapped in and right heel half over the heel edge beside the unused rear binding.',
    optionalTacticLinks: 'Pendulum',
    guidePages: [
      {
        pdfPage: 79,
        printedPage: 79,
      },
      {
        pdfPage: 80,
        printedPage: 80,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Path direction and board heading needed; foot-pressure cause is not observable from board IMUs.',
    pyramidCrosswalk: 'P1/P14',
    cameraBrief: 'Overhead track with low oblique inset.',
    sideVariants:
      'Authored regular one-foot heel-side example: left foot strapped, right foot free beside the unused rear binding',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 4,
    family: 'pendulum',
    variant: 'diagonal',
    oneFootRear: true,
    fixedWorkingEdge: true,
    edgeAmplitudeDeg: 16,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 79,
        printedPage: 79,
      },
      {
        pdfPage: 80,
        printedPage: 80,
      },
    ],
    cue: 'Keep the left foot strapped in. Rest the free right boot beside the unused rear binding, with the heel half over the heel edge. Follow a narrow zigzag with small board shuffles.',
    objective: 'Sideways sliding includes a component toward the nose or tail.',
    limit:
      'Path direction and board heading needed; foot-pressure cause is not observable from board IMUs.',
    distinctiveMovement:
      'Regular one-foot heel-side drift with the free rear boot braced beside the unused binding, a narrower zigzag and small front-binding pivots.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Travel state',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 5,
    corridorDefaultM: 8,
    corridorReferenceId: 'l1-sliding',
    id: 'movement-linked-sliding-turns',
    title: 'Linked sliding turns',
    facet: 'Turn/contact outcome',
    observedMovementDefinition: 'Successive sliding arcs joined by edge transitions.',
    visualDistinction:
      'Several broad tracks; transition continuity differentiates linked versus isolated example.',
    optionalTacticLinks: 'Novice turns; follow-the-leader',
    guidePages: [
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 87,
        printedPage: 87,
      },
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 95,
        printedPage: 95,
      },
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 83,
        printedPage: 83,
      },
      {
        pdfPage: 84,
        printedPage: 84,
      },
      {
        pdfPage: 85,
        printedPage: 85,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'IMU can describe rhythm and held-flat gaps; sliding still requires independent path evidence.',
    pyramidCrosswalk: 'P6/P7',
    cameraBrief: 'Tracking camera plus persistent short track history.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 6,
    family: 'linked',
    variant: 'sliding',
    edgeAmplitudeDeg: 22,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 87,
        printedPage: 87,
      },
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 95,
        printedPage: 95,
      },
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 83,
        printedPage: 83,
      },
      {
        pdfPage: 84,
        printedPage: 84,
      },
      {
        pdfPage: 85,
        printedPage: 85,
      },
    ],
    cue: 'Several broad tracks; transition continuity differentiates linked versus isolated example.',
    objective: 'Successive sliding arcs joined by edge transitions.',
    limit:
      'IMU can describe rhythm and held-flat gaps; sliding still requires independent path evidence.',
    distinctiveMovement:
      'Several broad tracks; transition continuity differentiates linked versus isolated example.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Turn/contact outcome',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
    mergedVariant:
      'Isolated sliding turn is a single-turn view within this asset, not a separate title.',
  },
  {
    number: 6,
    corridorDefaultM: 11,
    corridorReferenceId: 'carving-carved',
    id: 'movement-carved-turns',
    title: 'Carved turns',
    facet: 'Turn/contact outcome',
    observedMovementDefinition: 'Tail follows nose on a clean edged arc.',
    visualDistinction:
      'Board yaw follows the authored path tangent; the projected board edges illustrate its path, not a simulated cut in the snow.',
    optionalTacticLinks: 'Sidecut turns; rail-to-rail',
    guidePages: [
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 97,
        printedPage: 97,
      },
      {
        pdfPage: 98,
        printedPage: 98,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'IMU edge/gyro alone cannot establish pencil-line track; synchronized video/path or other independent witness needed.',
    pyramidCrosswalk: 'P6 pencil-line/banana',
    cameraBrief: 'Near-snow side view then gently lift to show track.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 7,
    family: 'linked',
    variant: 'carve',
    edgeAmplitudeDeg: 32,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 97,
        printedPage: 97,
      },
      {
        pdfPage: 98,
        printedPage: 98,
      },
    ],
    cue: 'Board yaw follows the authored path tangent; the projected board edges illustrate its path, not a simulated cut in the snow.',
    objective: 'Tail follows nose on a clean edged arc.',
    limit:
      'IMU edge/gyro alone cannot establish pencil-line track; synchronized video/path or other independent witness needed.',
    distinctiveMovement:
      'Board yaw follows the authored path tangent; the projected board edges illustrate its path, not a simulated cut in the snow.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Turn/contact outcome',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 7,
    corridorDefaultM: 8,
    corridorReferenceId: 'l3-medium',
    id: 'movement-blended-sliding-carving',
    title: 'Blended sliding and carving',
    facet: 'Turn/contact outcome',
    observedMovementDefinition:
      'Amount of lateral sliding changes through a turn or between turns.',
    visualDistinction:
      'Board-to-path yaw difference decreases into a tangent-aligned arc and returns; the projected trail does not simulate snow smear or grip.',
    optionalTacticLinks: 'Steering versatility; tactical free riding',
    guidePages: [
      {
        pdfPage: 58,
        printedPage: 58,
      },
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 119,
        printedPage: 119,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Needs contact-style evidence throughout interval, not one session label; neither blend direction is automatically a fault.',
    pyramidCrosswalk: 'P1/P6',
    cameraBrief: 'Moving oblique camera emphasizes changing trail width.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 8,
    family: 'linked',
    variant: 'blend',
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 58,
        printedPage: 58,
      },
      {
        pdfPage: 60,
        printedPage: 60,
      },
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 119,
        printedPage: 119,
      },
    ],
    cue: 'Board-to-path yaw difference decreases into a tangent-aligned arc and returns; the projected trail does not simulate snow smear or grip.',
    objective: 'Amount of lateral sliding changes through a turn or between turns.',
    limit:
      'Needs contact-style evidence throughout interval, not one session label; neither blend direction is automatically a fault.',
    distinctiveMovement:
      'Board-to-path yaw difference decreases into a tangent-aligned arc and returns; the projected trail does not simulate snow smear or grip.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Turn/contact outcome',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 8,
    corridorDefaultM: 8,
    corridorReferenceId: 'l3-medium',
    id: 'movement-switch-turns',
    title: 'Switch turns',
    facet: 'Travel-direction facet',
    observedMovementDefinition:
      'Opposite end leads relative to rider natural stance while turns continue.',
    visualDistinction: 'Travel/gaze switches end while bindings and natural stance stay unchanged.',
    optionalTacticLinks: 'Switch isolated/linked turns',
    guidePages: [
      {
        pdfPage: 101,
        printedPage: 101,
      },
      {
        pdfPage: 102,
        printedPage: 102,
      },
      {
        pdfPage: 174,
        printedPage: 174,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Natural stance plus travel direction required; regular rider remains regular during switch.',
    pyramidCrosswalk: 'Stance identity / sensor role provenance',
    cameraBrief:
      'Front-quarter camera from leading end; regular/goofy natural stance separately explicit.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 9,
    family: 'linked',
    variant: 'switch',
    edgeAmplitudeDeg: 20,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 101,
        printedPage: 101,
      },
      {
        pdfPage: 102,
        printedPage: 102,
      },
      {
        pdfPage: 174,
        printedPage: 174,
      },
    ],
    cue: 'Travel/gaze switches end while bindings and natural stance stay unchanged.',
    objective: 'Opposite end leads relative to rider natural stance while turns continue.',
    limit:
      'Natural stance plus travel direction required; regular rider remains regular during switch.',
    distinctiveMovement:
      'Travel/gaze switches end while bindings and natural stance stay unchanged.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Travel-direction facet',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 9,
    corridorDefaultM: 3.5,
    corridorReferenceId: 'l3-short',
    id: 'movement-short-radius',
    title: 'Short-radius turns',
    facet: 'Scale facet',
    observedMovementDefinition: 'Rapid redirection produces relatively small curved paths.',
    visualDistinction:
      'Narrow corridor and compact arcs; compare under same travel scale, not simply accelerate loop.',
    optionalTacticLinks: 'Sideslipping to short turns; tornado turns',
    guidePages: [
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Metric radius needs trustworthy speed/path and yaw or trajectory curvature; frequency alone is not radius.',
    pyramidCrosswalk: 'P12 radius/context',
    cameraBrief: 'Higher tracking camera over the shared flat snow plane.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 10,
    family: 'linked',
    variant: 'short',
    unweightingChoices: true,
    edgeChange: 'extension',
    exaggerateUnweighting: true,
    defaultAmountPercent: 100,
    maxAmountPercent: 200,
    edgeAmplitudeDeg: 24,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    cue: 'Narrow corridor and compact arcs; compare under same travel scale, not simply accelerate loop.',
    objective: 'Rapid redirection produces relatively small curved paths.',
    limit:
      'Metric radius needs trustworthy speed/path and yaw or trajectory curvature; frequency alone is not radius.',
    distinctiveMovement:
      'Narrow corridor and compact arcs; compare under same travel scale, not simply accelerate loop.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Scale facet',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 10,
    corridorDefaultM: 8,
    corridorReferenceId: 'l3-medium',
    id: 'movement-medium-radius',
    title: 'Medium-radius turns',
    facet: 'Scale facet',
    observedMovementDefinition: 'Intermediate-sized arcs relative to the shown conditions.',
    visualDistinction:
      'A middle-sized example displayed on same snow plane and time basis as short/large.',
    optionalTacticLinks: 'Rhythm and corridor variation',
    guidePages: [
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 87,
        printedPage: 87,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'No universal metres cutoff in these sources; retain continuous path/radius estimate and context rather than arbitrary skill bins.',
    pyramidCrosswalk: 'P12 radius/context',
    cameraBrief: 'Oblique wide enough to see entire single arc.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 11,
    family: 'linked',
    variant: 'medium',
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 87,
        printedPage: 87,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    cue: 'A middle-sized example displayed on same snow plane and time basis as short/large.',
    objective: 'Intermediate-sized arcs relative to the shown conditions.',
    limit:
      'No universal metres cutoff in these sources; retain continuous path/radius estimate and context rather than arbitrary skill bins.',
    distinctiveMovement:
      'A middle-sized example displayed on same snow plane and time basis as short/large.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Scale facet',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 11,
    corridorDefaultM: 11,
    corridorReferenceId: 'l3-large',
    id: 'movement-large-radius',
    title: 'Large-radius turns',
    facet: 'Scale facet',
    observedMovementDefinition: 'Longer/wider arcs use more across-slope travel.',
    visualDistinction:
      'Wide trace on same snow plane; no implication that long sweep is low-skill.',
    optionalTacticLinks: 'Tornado turns; pump turns',
    guidePages: [
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 177,
        printedPage: 177,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Needs spatial path; slow yaw rate can also mean static traverse, low speed, or a short turn performed slowly.',
    pyramidCrosswalk: 'P12 radius/context',
    cameraBrief: 'Wider tracking view with Monty inset available.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 12,
    family: 'linked',
    variant: 'large',
    shouldersLevelToSnow: true,
    edgeAmplitudeDeg: 32,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    upperBodyOpenDeg: 35,
    upperBodyOpenLocked: true,
    sources: [
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 177,
        printedPage: 177,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    cue: 'Wide trace on same snow plane; no implication that long sweep is low-skill.',
    objective: 'Longer/wider arcs use more across-slope travel.',
    limit:
      'Needs spatial path; slow yaw rate can also mean static traverse, low speed, or a short turn performed slowly.',
    distinctiveMovement:
      'Wide trace on same snow plane; no implication that long sweep is low-skill.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Scale facet',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 12,
    corridorDefaultM: 4.5,
    corridorReferenceId: 'l1-open-carve',
    id: 'movement-open-completion',
    title: 'Open turn completion',
    facet: 'Shape/completion facet',
    observedMovementDefinition: 'Turn exits with a stronger downhill travel component.',
    visualDistinction:
      'Arc exits toward fall line before becoming deeply across/uphill; contrast with closed on equal scale.',
    optionalTacticLinks: 'Speed control through shape',
    guidePages: [
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 119,
        printedPage: 119,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Independent travel versus slope direction needed; board heading alone is not exit trajectory.',
    pyramidCrosswalk: 'P14/P12',
    cameraBrief: 'High oblique camera with clearly separate fall-line arrow.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 13,
    family: 'linked',
    variant: 'open-completion',
    edgeAmplitudeDeg: 24,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    upperBodyOpenDeg: 35,
    upperBodyOpenLocked: true,
    sources: [
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 119,
        printedPage: 119,
      },
    ],
    cue: 'Arc exits toward fall line before becoming deeply across/uphill; contrast with closed on equal scale.',
    objective: 'Turn exits with a stronger downhill travel component.',
    limit:
      'Independent travel versus slope direction needed; board heading alone is not exit trajectory.',
    distinctiveMovement:
      'Arc exits toward fall line before becoming deeply across/uphill; contrast with closed on equal scale.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Shape/completion facet',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 13,
    corridorDefaultM: 8,
    corridorReferenceId: 'l3-medium',
    id: 'movement-closed-completion',
    title: 'Closed turn completion',
    facet: 'Shape/completion facet',
    observedMovementDefinition: 'Turn travels more across or toward uphill before next transition.',
    visualDistinction:
      'Arc visibly completes farther across/uphill than open example; radius need not change.',
    optionalTacticLinks: 'Speed control through shape',
    guidePages: [
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 119,
        printedPage: 119,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Exit direction and contextual slope needed; speed change is not guaranteed without terrain/snow dynamics.',
    pyramidCrosswalk: 'P14/P12',
    cameraBrief: 'Same camera/snow plane as open completion.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 14,
    family: 'linked',
    variant: 'closed-completion',
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 24,
    turnArcDurationSec: 2.5,
    traverseBetweenTurnsSec: 0.5,
    sources: [
      {
        pdfPage: 88,
        printedPage: 88,
      },
      {
        pdfPage: 119,
        printedPage: 119,
      },
    ],
    cue: 'Arc visibly completes farther across/uphill than open example; radius need not change.',
    objective: 'Turn travels more across or toward uphill before next transition.',
    limit:
      'Exit direction and contextual slope needed; speed change is not guaranteed without terrain/snow dynamics.',
    distinctiveMovement:
      'Arc visibly completes farther across/uphill than open example; radius need not change.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Shape/completion facet',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 14,
    id: 'movement-centre-biased-pivot',
    title: 'Centre-biased board pivot',
    facet: 'Pivot-location research',
    observedMovementDefinition: 'Board rotates around a moving reference nearer its centre.',
    visualDistinction:
      'Front and back foot trajectories sweep in opposed directions around moving centre reference.',
    optionalTacticLinks: 'X-turns; centre-pivot illustration',
    guidePages: [
      {
        pdfPage: 47,
        printedPage: 47,
      },
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 175,
        printedPage: 175,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'CASI page175 mentions centre pivot in short turns; actual pivot location needs planar position/velocity and path data, not angular velocity alone.',
    pyramidCrosswalk: 'Existing swivel centre mode',
    cameraBrief: 'Top-down then45-degree; foot trails and moving reference labeled.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 15,
    family: 'pivot',
    variant: 'centre',
    edgeAmplitudeDeg: 0,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 47,
        printedPage: 47,
      },
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 175,
        printedPage: 175,
      },
    ],
    cue: 'Front and back foot trajectories sweep in opposed directions around moving centre reference.',
    objective: 'Board rotates around a moving reference nearer its centre.',
    limit:
      'CASI page175 mentions centre pivot in short turns; actual pivot location needs planar position/velocity and path data, not angular velocity alone.',
    distinctiveMovement:
      'Front and back foot trajectories sweep in opposed directions around moving centre reference.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Pivot-location research',
    buildStatus: 'Existing animation; catalogue integration for review',
    reuseStatus: 'Reuse existing studio',
    studioUrl: 'swivel.html?mode=centre',
    reuseFrom: 'Board swivel',
  },
  {
    number: 15,
    id: 'movement-front-biased-pivot',
    title: 'Front-foot-biased board pivot',
    facet: 'Pivot-location research',
    observedMovementDefinition:
      'Moving rotation reference is nearer lead binding; tail sweeps wider.',
    visualDistinction:
      'Front foot still moves; rear trajectory has larger lateral sweep than centre-biased example.',
    optionalTacticLinks: 'Front/rear progressive steering; authored swivel comparison',
    guidePages: [
      {
        pdfPage: 47,
        printedPage: 47,
      },
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 174,
        printedPage: 174,
      },
    ],
    CASIStatus: 'Chewy research extension with general CASI pivot context',
    sensorObservabilityLimit:
      'Chewy research label, not an official discrete CASI turn category. Board gyro cannot localize pivot; needs synchronized foot/board motion evidence.',
    pyramidCrosswalk: 'Existing swivel front mode',
    cameraBrief: 'Low three-quarter plus overhead inset; never freeze front foot in world.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 16,
    family: 'pivot',
    variant: 'front',
    edgeAmplitudeDeg: 0,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 47,
        printedPage: 47,
      },
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 174,
        printedPage: 174,
      },
    ],
    cue: 'Front foot still moves; rear trajectory has larger lateral sweep than centre-biased example.',
    objective: 'Moving rotation reference is nearer lead binding; tail sweeps wider.',
    limit:
      'Chewy research label, not an official discrete CASI turn category. Board gyro cannot localize pivot; needs synchronized foot/board motion evidence.',
    distinctiveMovement:
      'Front foot still moves; rear trajectory has larger lateral sweep than centre-biased example.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Pivot-location research',
    buildStatus: 'Existing animation; catalogue integration for review',
    reuseStatus: 'Reuse existing studio',
    studioUrl: 'swivel.html?mode=front',
    reuseFrom: 'Board swivel',
  },
  {
    number: 16,
    id: 'movement-lower-body-steering',
    title: 'Lower-body rotational steering',
    facet: 'Body coordination',
    observedMovementDefinition:
      'Lower joints guide board while torso has a distinct, steadier response.',
    visualDistinction:
      'Ankles → knees → hips: both knees sweep with the board, and the orange arrows follow the steering direction.',
    optionalTacticLinks: 'Headlights on knees; twist-the-disks; static steering',
    guidePages: [
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 57,
        printedPage: 57,
      },
      {
        pdfPage: 95,
        printedPage: 95,
      },
      {
        pdfPage: 174,
        printedPage: 174,
      },
      {
        pdfPage: 175,
        printedPage: 175,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Needs validated torso/pelvis/thigh placement and aligned clocks or independent video; board steering alone cannot assign anatomical cause.',
    pyramidCrosswalk: 'P4 quiet/busy torso',
    cameraBrief: '45-degree from nose-side emphasizes upper/lower distinction.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 17,
    family: 'linked',
    variant: 'lower-body',
    edgeAmplitudeDeg: 18,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 57,
        printedPage: 57,
      },
      {
        pdfPage: 95,
        printedPage: 95,
      },
      {
        pdfPage: 174,
        printedPage: 174,
      },
      {
        pdfPage: 175,
        printedPage: 175,
      },
    ],
    cue: 'Ankles → knees → hips: both knees sweep with the board, and the orange arrows follow the steering direction.',
    objective: 'Lower joints guide board while torso has a distinct, steadier response.',
    limit:
      'Needs validated torso/pelvis/thigh placement and aligned clocks or independent video; board steering alone cannot assign anatomical cause.',
    distinctiveMovement:
      'Ankles → knees → hips: both knees sweep with the board, and the orange arrows follow the steering direction.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Body coordination',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 17,
    id: 'movement-coupled-body-rotation',
    title: 'Coupled whole-body rotation',
    facet: 'Body coordination',
    observedMovementDefinition:
      'Upper and lower body rotate together in the same general direction.',
    visualDistinction:
      'Shoulder, pelvis and board reference lines rotate with an explicit positive relationship.',
    optionalTacticLinks: 'Static rotation; early learning turns',
    guidePages: [
      {
        pdfPage: 47,
        printedPage: 47,
      },
      {
        pdfPage: 48,
        printedPage: 48,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Needs synchronized segment rotations; correlated orientation does not prove muscle transmission, force, or intent.',
    pyramidCrosswalk: 'P4 body-board coupling',
    cameraBrief: 'Oblique upper-body view with matching shoulder/pelvis lines.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 18,
    family: 'linked',
    variant: 'coupled',
    edgeAmplitudeDeg: 18,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 47,
        printedPage: 47,
      },
      {
        pdfPage: 48,
        printedPage: 48,
      },
    ],
    cue: 'Shoulder, pelvis and board reference lines rotate with an explicit positive relationship.',
    objective: 'Upper and lower body rotate together in the same general direction.',
    limit:
      'Needs synchronized segment rotations; correlated orientation does not prove muscle transmission, force, or intent.',
    distinctiveMovement:
      'Shoulder, pelvis and board reference lines rotate with an explicit positive relationship.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Body coordination',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 18,
    id: 'movement-counter-rotation',
    title: 'Counter-rotation',
    assetVersion: '2026-10-05-mid-arc',
    teachingApproval: {
      reviewer: 'Alex Burr (Chewy)',
      date: '2026-10-05',
      scope: 'Authored trunk, hip and board counter-rotation mechanics',
    },
    facet: 'Body coordination',
    observedMovementDefinition:
      'Upper and lower body rotate in opposite directions during a bounded interval.',
    visualDistinction:
      'Ordinary linked lower-body turns continue while the upper body twists against the board through the middle of the arc, in quarters two and three, then prepares for the next turn.',
    optionalTacticLinks: 'Speed check; appropriate upper/lower separation',
    guidePages: [
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
      {
        pdfPage: 120,
        printedPage: 120,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Needs validated segment frames/time alignment; arm-only motion and sensor heading jumps can mimic opposition.',
    pyramidCrosswalk: 'P4/P11 relative timing',
    cameraBrief: 'Low side45-degree with optional overhead segment lines.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'Teaching mechanics approved by Chewy on 2026-10-05',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 19,
    family: 'linked',
    variant: 'counter-rotation',
    counterCue: 'mid-arc',
    counterTwistDeg: 60,
    counterTimingPercent: 0,
    edgeAmplitudeDeg: 18,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 48,
        printedPage: 48,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
      {
        pdfPage: 120,
        printedPage: 120,
      },
    ],
    cue: 'Ordinary linked lower-body turns continue while the upper body twists against the board through the middle of the arc, in quarters two and three, then prepares for the next turn.',
    objective: 'Upper and lower body rotate in opposite directions during a bounded interval.',
    limit:
      'Needs validated segment frames/time alignment; arm-only motion and sensor heading jumps can mimic opposition.',
    distinctiveMovement:
      'Ordinary linked lower-body turns continue while the upper body twists against the board through the middle of the arc, in quarters two and three, then prepares for the next turn.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Body coordination',
    buildStatus: 'Teaching mechanics approved by Chewy',
    reuseStatus: 'Canonical counter-rotation teaching asset',
  },
  {
    number: 19,
    id: 'movement-inclination',
    title: 'Inclination',
    facet: 'Edging/body coordination',
    observedMovementDefinition: 'Body moves inside turn with a more whole-body lateral tilt.',
    visualDistinction:
      'Body reference line leans into arc with comparatively less joint angulation; moving context explicit.',
    optionalTacticLinks: 'Lateral tipping',
    guidePages: [
      {
        pdfPage: 49,
        printedPage: 49,
      },
      {
        pdfPage: 50,
        printedPage: 50,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Board sensors alone show edge not body inclination; torso orientation still not whole-body COM or snow slope.',
    pyramidCrosswalk: 'P11 board/body transition',
    cameraBrief: 'Front/back end-on camera showing inside/outside of turn.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 20,
    family: 'inclination',
    variant: '',
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 49,
        printedPage: 49,
      },
      {
        pdfPage: 50,
        printedPage: 50,
      },
    ],
    cue: 'Body reference line leans into arc with comparatively less joint angulation; moving context explicit.',
    objective: 'Body moves inside turn with a more whole-body lateral tilt.',
    limit:
      'Board sensors alone show edge not body inclination; torso orientation still not whole-body COM or snow slope.',
    distinctiveMovement:
      'Body reference line leans into arc with comparatively less joint angulation; moving context explicit.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Edging/body coordination',
    buildStatus: 'Existing animation; catalogue integration for review',
    reuseStatus: 'Reuse existing studio',
    studioUrl: 'stance.html?mode=inclination',
    reuseFrom: 'Stance, inclination & angulation',
  },
  {
    number: 20,
    id: 'movement-angulation',
    title: 'Angulation',
    facet: 'Edging/body coordination',
    observedMovementDefinition:
      'Joint coordination increases board edge while body stays relatively closer to supporting line.',
    visualDistinction:
      'Heel squat versus more open toe hips; spine/chest remain adaptable, not mirrored or universally locked.',
    optionalTacticLinks: 'Drinks on shoulders; static edging',
    guidePages: [
      {
        pdfPage: 50,
        printedPage: 50,
      },
      {
        pdfPage: 176,
        printedPage: 176,
      },
      {
        pdfPage: 120,
        printedPage: 120,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Adjacent anatomical segments plus independent reference needed; body-to-board ratio is a proxy and COM remains modeled unless independently measured.',
    pyramidCrosswalk: 'P2/P3/P13',
    cameraBrief: 'Matched toe/heel side camera; label joint angles as model pose.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 21,
    family: 'angulation',
    variant: '',
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 50,
        printedPage: 50,
      },
      {
        pdfPage: 176,
        printedPage: 176,
      },
      {
        pdfPage: 120,
        printedPage: 120,
      },
    ],
    cue: 'Heel squat versus more open toe hips; spine/chest remain adaptable, not mirrored or universally locked.',
    objective:
      'Joint coordination increases board edge while body stays relatively closer to supporting line.',
    limit:
      'Adjacent anatomical segments plus independent reference needed; body-to-board ratio is a proxy and COM remains modeled unless independently measured.',
    distinctiveMovement:
      'Heel squat versus more open toe hips; spine/chest remain adaptable, not mirrored or universally locked.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Edging/body coordination',
    buildStatus: 'Existing animation; catalogue integration for review',
    reuseStatus: 'Reuse existing studio',
    studioUrl: 'stance.html?mode=angulation',
    reuseFrom: 'Stance, inclination & angulation',
  },
  {
    number: 21,
    id: 'movement-fore-aft-body-movement',
    title: 'Fore/aft body movement',
    facet: 'Position/balance movement',
    observedMovementDefinition:
      'Body segment configuration shifts along board nose-tail direction.',
    visualDistinction:
      'Visible authored body reference shifts noseward/tailward while board continues moving.',
    optionalTacticLinks: 'Fore/aft/centred riding',
    guidePages: [
      {
        pdfPage: 44,
        printedPage: 44,
      },
      {
        pdfPage: 53,
        printedPage: 53,
      },
      {
        pdfPage: 173,
        printedPage: 173,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Torso point is not COM or foot load. Need validated multi-segment geometry and independent load evidence for pressure claims.',
    pyramidCrosswalk: 'P9 nose-light caution',
    cameraBrief: 'Board-length side view with separate pelvis and model-COM markers.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 22,
    family: 'linked',
    variant: 'fore-aft',
    edgeAmplitudeDeg: 18,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 44,
        printedPage: 44,
      },
      {
        pdfPage: 53,
        printedPage: 53,
      },
      {
        pdfPage: 173,
        printedPage: 173,
      },
    ],
    cue: 'Visible authored body reference shifts noseward/tailward while board continues moving.',
    objective: 'Body segment configuration shifts along board nose-tail direction.',
    limit:
      'Torso point is not COM or foot load. Need validated multi-segment geometry and independent load evidence for pressure claims.',
    distinctiveMovement:
      'Visible authored body reference shifts noseward/tailward while board continues moving.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Position/balance movement',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 22,
    id: 'movement-extension-transition',
    title: 'Up-unweighting · extension-led edge change',
    facet: 'Transition coordination',
    observedMovementDefinition:
      'Lower joints extend before/through transition, then adjust into next arc.',
    visualDistinction:
      'Pelvis rises around edge change; contrast with retraction while holding path/timing comparable.',
    optionalTacticLinks: 'Up-unweighting comparison',
    guidePages: [
      {
        pdfPage: 51,
        printedPage: 51,
      },
      {
        pdfPage: 52,
        printedPage: 52,
      },
      {
        pdfPage: 61,
        printedPage: 61,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Extension may be visible with segment data/video; pressure release and contact cannot be assumed from pose alone.',
    pyramidCrosswalk: 'P11/P13',
    cameraBrief: 'Low side follow camera showing whole body and board.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 23,
    family: 'linked',
    variant: 'up-unweighting',
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 51,
        printedPage: 51,
      },
    ],
    cue: 'Extend the lower joints and bring the model mass up through the edge change; unloading remains a conceptual cue.',
    objective: 'Lower joints extend before/through transition, then adjust into next arc.',
    limit:
      'Extension may be visible with segment data/video; pressure release and contact cannot be assumed from pose alone.',
    distinctiveMovement:
      'Pelvis rises around edge change; contrast with retraction while holding path/timing comparable.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Transition coordination',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 23,
    id: 'movement-retraction-transition',
    title: 'Down-unweighting · retraction-led edge change',
    facet: 'Transition coordination',
    observedMovementDefinition:
      'Lower joints retract rapidly while edge changes, then lengthen into arc.',
    visualDistinction:
      'Board approaches body during transition; distinguish body-height change from lower-leg retraction.',
    optionalTacticLinks: 'Down-unweighting',
    guidePages: [
      {
        pdfPage: 52,
        printedPage: 52,
      },
      {
        pdfPage: 61,
        printedPage: 61,
      },
      {
        pdfPage: 108,
        printedPage: 108,
      },
      {
        pdfPage: 178,
        printedPage: 178,
      },
    ],
    CASIStatus: 'CASI movement/turn concept with authored isolated illustration',
    sensorObservabilityLimit:
      'Needs segment geometry and transition clocks; acceleration is not direct force or proof of unloading.',
    pyramidCrosswalk: 'P11/P13',
    cameraBrief: 'Same camera/path as extension contrast.',
    sideVariants:
      'Heel and toe use distinct anatomical poses within the same item where applicable; not two extra labels',
    assetStatus: 'First motion draft; browser review required',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
    previousNumber: 24,
    family: 'linked',
    variant: 'down-unweighting',
    maxAmountPercent: 300,
    edgeAmplitudeDeg: 28,
    edge: 'heel',
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 52,
        printedPage: 52,
      },
    ],
    cue: 'Keep the chest softly forward and quiet, with a tucked pelvis and athletic knees. Keep the legs cycling: retract underneath, then extend a little into each arc without locking. Stronger Movement settings lower the steady COM height. Keep the board on the snow.',
    objective: 'Lower joints retract rapidly while edge changes, then lengthen into arc.',
    limit:
      'Needs segment geometry and transition clocks; acceleration is not direct force or proof of unloading.',
    distinctiveMovement:
      'Board approaches body during transition; distinguish body-height change from lower-leg retraction.',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    studyGroup: 'Transition coordination',
    buildStatus: 'Draft motion for review',
    reuseStatus: 'Adapt shared mechanics',
  },
  {
    number: 24,
    id: 'movement-mid-weighting',
    title: 'Mid-weighting · combined edge change',
    family: 'linked',
    variant: 'mid-weighting',
    edge: 'heel',
    edgeAmplitudeDeg: 24,
    cycles: 4,
    durationSec: 20,
    sources: [
      {
        pdfPage: 52,
        printedPage: 52,
      },
      {
        pdfPage: 110,
        printedPage: 110,
      },
    ],
    cue: 'Combine model COM crossover with simultaneous lower-joint retraction, then lengthen into the next arc.',
    objective:
      'Combine model COM crossover with simultaneous lower-joint retraction, then lengthen into the next arc.',
    limit:
      'Generic segment COM is modeled; motion alone cannot establish snow pressure or unloading.',
    distinctiveMovement:
      'Combine model COM crossover with simultaneous lower-joint retraction, then lengthen into the next arc.',
    studyGroup: 'Transition coordination',
    reuseStatus: 'Adapt shared mechanics',
    buildStatus: 'Draft motion for review',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
  },
  {
    number: 25,
    id: 'movement-open',
    title: 'Open riding posture',
    family: 'open-posture',
    variant: 'open',
    edge: 'heel',
    edgeAmplitudeDeg: 0,
    cycles: 4,
    durationSec: 12,
    sources: [
      {
        pdfPage: 57,
        printedPage: 57,
      },
      {
        pdfPage: 188,
        printedPage: 188,
      },
    ],
    cue: 'Open the pelvis and chest toward travel within Monty’s joint limits while boots keep the same natural stance.',
    objective:
      'Open the pelvis and chest toward travel within Monty’s joint limits while boots keep the same natural stance.',
    limit:
      'An open chest is distinct from open turn completion; the achieved model pose is not a universal expert stance.',
    distinctiveMovement:
      'Open the pelvis and chest toward travel within Monty’s joint limits while boots keep the same natural stance.',
    studyGroup: 'Body orientation',
    reuseStatus: 'Adapt shared mechanics',
    buildStatus: 'Draft motion for review',
    qualification: 'authored-teaching-example-not-measured-or-certified',
    detectorStatus: 'Not validated; no automatic manoeuvre assignment',
  },
];
export const lessonById = (id) => casiLessons.find((lesson) => lesson.id === id) || casiLessons[0];

// The shared asset batch must never substitute an unrelated movement for an
// unavailable link. Keep the historical authoring lookup above unchanged.
export function feedbackLessonById(id, settings) {
  if (id === 'pocket-knife') return pocketKnifeLesson(settings);
  return casiLessons.find((lesson) => lesson.id === id) ?? null;
}

// Width references transcribed from official course-guide assessment tables.
// Selecting a width never changes the lesson's technique or certifies a grade.
const base = 'https://members.casi-acms.com/documents/';
const guides = {
  l1: { url: base + 'LEVEL%201%20COURSE%20GUIDE_EN.pdf', pdfPage: 7 },
  l2: { url: base + 'LEVEL%202%20COURSE%20GUIDE-EN.pdf', pdfPage: 7 },
  l3: { url: base + 'RidingModule_LEVEL%203%20COURSE%20GUIDE-EN.pdf', pdfPage: 6 },
  l4: { url: base + 'Riding_LV4_EN.pdf', pdfPage: 6 },
  carving: { url: base + 'CARVING%20INSTRUCTOR%20COURSE%20GUIDE%20EN.pdf', pdfPage: 6 },
};
export const CASI_CORRIDOR_REFERENCES = [
  ['l1-beginner', 'Level 1 · beginner forward / switch', 3, 6, 'l1'],
  ['l1-open-carve', 'Level 1 · open carved', 3, 6, 'l1'],
  ['l1-sliding', 'Level 1 · intermediate sliding', 6, 10, 'l1'],
  ['l1-hopping', 'Level 1 · hopping through turns', 6, 10, 'l1'],
  ['l2-short', 'Level 2 · short sliding', 3, 5, 'l2'],
  ['l2-novice', 'Level 2 · novice forward / switch', 4, 6, 'l2'],
  ['l2-carved', 'Level 2 · intermediate carved', 7, 15, 'l2'],
  ['l3-short', 'Level 3 · short', 3, 4, 'l3'],
  ['l3-medium', 'Level 3 · medium sliding forward / switch', 6, 10, 'l3'],
  ['l3-large', 'Level 3 · large', 7, 15, 'l3'],
  ['l4-short', 'Level 4 · short expert', 2, 3, 'l4'],
  ['l4-corridor', 'Level 4 · corridor run', 8, 8, 'l4'],
  ['l4-medium', 'Level 4 · medium sliding forward / switch', 6, 10, 'l4'],
  ['l4-large', 'Level 4 · large expert carving', 7, 15, 'l4', 7],
  ['carving-rail', 'Carving Instructor · rail-to-rail', 3, 5, 'carving'],
  ['carving-carved', 'Carving Instructor · carved turns', 7, 15, 'carving'],
  ['carving-hop', 'Carving Instructor · hop at edge change', 7, 15, 'carving'],
].map(([id, label, minM, maxM, guide, pdfPage]) => ({
  id,
  label,
  minM,
  maxM,
  course: guide,
  ...guides[guide],
  ...(pdfPage ? { pdfPage } : {}),
  qualification: 'width-reference-only',
}));
export const CASI_CORRIDOR_NOTCHES = [
  ...new Set(CASI_CORRIDOR_REFERENCES.flatMap((r) => [r.minM, r.maxM])),
].sort((a, b) => a - b);
export const corridorReferenceById = (id) => CASI_CORRIDOR_REFERENCES.find((row) => row.id === id);

// Feedback titles keep their own domain. Broader combinations belong in the
// separate authoring playground, not in a card still titled "Short-radius".
const CARD_CORRIDOR_RULES = {
  5: {
    range: [2, 10],
    ids: ['l1-sliding', 'l2-short', 'l2-novice', 'l3-short', 'l3-medium', 'l4-short', 'l4-medium'],
  },
  6: {
    range: [3, 15],
    ids: ['l1-open-carve', 'l2-carved', 'l3-large', 'l4-large', 'carving-rail', 'carving-carved'],
  },
  7: {
    range: [2, 10],
    ids: ['l1-sliding', 'l2-short', 'l2-novice', 'l3-short', 'l3-medium', 'l4-short', 'l4-medium'],
  },
  8: { range: [3, 10], ids: ['l1-beginner', 'l2-novice', 'l3-medium', 'l4-medium'] },
  9: { range: [2, 5], ids: ['l2-short', 'l3-short', 'l4-short'] },
  10: { range: [6, 10], ids: ['l1-sliding', 'l3-medium', 'l4-medium'] },
  11: { range: [7, 15], ids: ['l2-carved', 'l3-large', 'l4-large', 'carving-carved'] },
  12: { range: [3, 6], ids: ['l1-open-carve'] },
  13: {
    range: [2, 10],
    ids: ['l1-sliding', 'l2-short', 'l3-short', 'l3-medium', 'l4-short', 'l4-medium'],
  },
};
export function corridorPolicyForLesson(lesson) {
  const policy = CARD_CORRIDOR_RULES[lesson.number];
  return policy ? { ...policy, references: policy.ids.map(corridorReferenceById) } : null;
}
export function clampCorridorWidth(value, range) {
  return Math.max(
    range[0],
    Math.min(range[1], Number.isFinite(value) ? value : (range[0] + range[1]) / 2),
  );
}

export const POCKET_KNIFE_ID = 'pocket-knife';
export const POCKET_MOVEMENTS = [
  ['sliding', 'Linked sliding turns'],
  ['carve', 'Carved turns'],
  ['blend', 'Blended sliding and carving'],
  ['switch', 'Switch turns'],
  ['centre', 'Centre swivel'],
  ['front', 'Front-foot swivel'],
  ['sweep', 'Tail sweep'],
  ['lower-body', 'Lower-body steering · knee arrows'],
  ['coupled', 'Whole-body rotation'],
  ['counter-rotation', 'Counter-rotation'],
  ['fore-aft', 'Fore/aft movement'],
  ['inclination', 'Inclination'],
  ['angulation', 'Angulation'],
].map(([id, title]) => ({ id, title }));
const pocketWidthTasks = {
  sliding: [
    'l1-beginner',
    'l1-sliding',
    'l2-short',
    'l2-novice',
    'l3-short',
    'l3-medium',
    'l4-short',
    'l4-medium',
    'l4-corridor',
  ],
  carve: ['l1-open-carve', 'l2-carved', 'l3-large', 'l4-large', 'carving-rail', 'carving-carved'],
  blend: [
    'l1-beginner',
    'l1-sliding',
    'l2-short',
    'l2-novice',
    'l3-short',
    'l3-medium',
    'l4-short',
    'l4-medium',
  ],
  switch: ['l1-beginner', 'l2-novice', 'l3-medium', 'l4-medium'],
};
export function pocketReferences(course, movement) {
  const ids =
    pocketWidthTasks[movement] ??
    (['lower-body', 'coupled', 'counter-rotation', 'fore-aft'].includes(movement)
      ? pocketWidthTasks.sliding
      : []);
  return ids.map(corridorReferenceById).filter((row) => row.course === course);
}
export function resolvePocketSettings(values = {}) {
  const course = ['l1', 'l2', 'l3', 'l4', 'carving'].includes(values.course) ? values.course : 'l3';
  const movement = POCKET_MOVEMENTS.some((row) => row.id === values.movement)
    ? values.movement
    : 'sliding';
  const references = pocketReferences(course, movement);
  const reference =
    references.find((row) => row.id === values.referenceId) ?? references[0] ?? null;
  const locked = values.locked !== false && !!reference;
  const referenceRange = reference ? [reference.minM, reference.maxM] : null;
  const widthM = clampCorridorWidth(
    values.widthM ?? (reference ? (reference.minM + reference.maxM) / 2 : 3.5),
    locked ? referenceRange : [2, 18],
  );
  const defaultCarving = movement === 'carve' ? 100 : movement === 'blend' ? 50 : 0;
  return {
    course,
    movement,
    references,
    reference,
    referenceId: reference?.id ?? 'custom',
    locked,
    referenceRange,
    widthM,
    carvingPercent: locked
      ? defaultCarving
      : clampCorridorWidth(values.carvingPercent ?? defaultCarving, [0, 100]),
    swivelPercent: clampCorridorWidth(values.swivelPercent ?? 100, [0, 200]),
    upper: ['follow', 'quiet', 'counter'].includes(values.upper) ? values.upper : 'quiet',
    qualification: 'authored-authoring-tool-not-detected-riding',
  };
}
export function pocketKnifeLesson(values = {}) {
  const settings = resolvePocketSettings(values);
  const swivel = ['centre', 'front', 'sweep'].includes(settings.movement);
  const size =
    settings.referenceId.includes('short') || settings.referenceId === 'carving-rail'
      ? 'short'
      : settings.referenceId.includes('large') || settings.movement === 'carve'
        ? 'large'
        : 'medium';
  const sources = {
    'lower-body': 'movement-lower-body-steering',
    coupled: 'movement-coupled-body-rotation',
    'counter-rotation': 'movement-counter-rotation',
    'fore-aft': 'movement-fore-aft-body-movement',
    inclination: 'movement-inclination',
    angulation: 'movement-angulation',
  };
  const mechanic = sources[settings.movement];
  const baseLesson = lessonById(
    mechanic ?? (swivel ? 'movement-open' : 'movement-' + size + '-radius'),
  );
  const isolated = ['inclination', 'angulation'].includes(settings.movement);
  return {
    ...baseLesson,
    id: POCKET_KNIFE_ID,
    number: 26,
    title: 'Pocket Knife',
    studioUrl: undefined,
    family: swivel ? 'pocket-swivel' : baseLesson.family,
    variant: swivel ? settings.movement : mechanic ? baseLesson.variant : size,
    pocketSourceLessonId: baseLesson.id,
    pocketIsolated: isolated,
    turnStyle:
      settings.movement === 'carve' ? 'carve' : settings.movement === 'blend' ? 'blend' : 'sliding',
    turnSize: size,
    switch: settings.movement === 'switch',
    pocketKnife: true,
    pocketSwivel: swivel,
    settings,
    durationSec: swivel ? 16 : baseLesson.durationSec,
    maxAmountPercent: !mechanic && size === 'short' ? 200 : 140,
    upperBodyOpenLocked: false,
    unweightingChoices: !swivel && !isolated,
    corridorDefaultM: isolated ? undefined : settings.widthM,
    corridorReferenceId: settings.referenceId,
    reuseStatus: 'Shared Monty mechanics',
    buildStatus: 'Authoring playground',
    objective:
      'Combine sliding, carving and swivel mechanics with an inspectable course-width reference.',
    distinctiveMovement:
      'Manual movement recipes using the existing Monty, board, bindings and snow tracks.',
    cue: 'Compare the movement, its snow tracks and the highlighted course width.',
    limit:
      'Authored illustration. Course locks constrain published corridor widths only; other model controls are not CASI joint-angle requirements.',
    detectorStatus: 'Manual recipe; no detected manoeuvre or rider grade',
  };
}
