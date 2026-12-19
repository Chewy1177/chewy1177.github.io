import { resolvePocketSettings, pocketKnifeLesson } from './casiLessons.js';
import { feedbackDefault } from './feedbackPresets.js';

export function pocketFeedbackDefault(values) {
  const selected = resolvePocketSettings(values);
  const settings = resolvePocketSettings({
    course: selected.course,
    movement: selected.movement,
    referenceId: selected.referenceId,
  });
  const lesson = pocketKnifeLesson(settings),
    preset = feedbackDefault(lesson.pocketSourceLessonId);
  return {
    ...preset,
    workingEdge: 'heel',
    corridorWidthM: lesson.pocketIsolated ? undefined : settings.widthM,
    unweighting: lesson.unweightingChoices ? 'extension' : undefined,
    pocketSettings: settings,
  };
}
