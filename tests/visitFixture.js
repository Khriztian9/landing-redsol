import { newVisit } from '../src/utils/visits.js';
import { segments, visitSections } from '../src/utils/visitQuestions.js';

export function sampleVisit(segment = 'Industrial', overrides = {}) {
  const answers = { roof: '2', panel: '2', transfer: '1', trafo: '1', earthTest: 'Sí', ...overrides };
  for (const { fields } of visitSections(segment, answers)) {
    for (const field of fields) {
      answers[field.id] ??= field.text ? ' 000123 ' : field.options[0];
    }
  }
  return {
    ...newVisit(), customer: 'Cliente', city: 'Pereira', address: 'Calle 1',
    segment, profile: segments[segment][1], answers,
  };
}
