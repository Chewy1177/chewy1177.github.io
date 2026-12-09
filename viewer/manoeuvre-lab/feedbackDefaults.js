// Compatibility entry for local research; canonical owners stay in the shared modules.
import { feedbackDefault as originalFeedbackDefault } from './feedbackPresets.js';
import { SERIES_B_FEEDBACK_DEFAULTS, SERIES_B_EDGE_DEFAULTS } from './seriesBLessons.js';
export { FEEDBACK_DEFAULT_VERSION, FEEDBACK_DEFAULTS } from './feedbackPresets.js';
export { pocketFeedbackDefault } from './pocketFeedbackDefault.js';
export { fitFeedbackBodyToRig } from './feedbackBodyFit.js';
export {
  KSM_AUTOTUNE_SPEC,
  whippedSin,
  evaluateGoldenNeutralWaveform,
  buildAttenuatedStream,
  applyKsmAutoTuneToBoardFlex,
  applyKsmAutoTuneToMotion,
  applyFeedbackControls,
  updateFeedbackNotch,
  mountPocketKsm3Dial,
  mountStudentFeedbackLayout,
} from './feedbackControls.js';
export function feedbackDefault(id, edge) {
  return (
    SERIES_B_EDGE_DEFAULTS[id]?.[edge] ??
    originalFeedbackDefault(id) ??
    SERIES_B_FEEDBACK_DEFAULTS[id] ??
    null
  );
}
