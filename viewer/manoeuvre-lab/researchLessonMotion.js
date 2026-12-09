import { casiLessonMotion as originalMotion } from './casiLessonMotion.js';
import { seriesBNextMotion } from './seriesBNextMotion.js';
import { powerPendulumMotion } from './powerPendulumMotion.js';
export * from './casiLessonMotion.js';
// Explicit research entry: the production catalogue never imports these drafts.
export function casiLessonMotion(values = {}) {
  return originalMotion(values, {
    motion: (input) => (input.seriesBDrill ? seriesBNextMotion(input, casiLessonMotion) : null),
    powerPendulum: powerPendulumMotion,
  });
}
