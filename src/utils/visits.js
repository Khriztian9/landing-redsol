import { todayInBogota } from './crm.js';
import { pending, segments, visitSections } from './visitQuestions.js';

export const maxPhotos = 16;
export const maxPhotoBytes = 245000;

export function newVisit(client) {
  return {
    clientId: client?.id || '', customer: client?.name || '', city: client?.city || '',
    reference: client?.quoteId || '', address: '', date: todayInBogota(),
    segment: 'Residencial', profile: '', notes: '', answers: {},
  };
}

export function formatAnswer(field, value) {
  if (!['number', 'string'].includes(typeof value)) return '—';
  if (typeof value === 'number' && field.unit) {
    return value.toLocaleString('es-CO', { maximumFractionDigits: 6 }) + ' ' + field.unit;
  }
  return String(value);
}

// A custom entry stays separate from the preset until the form is saved.
export function normalizeAnswer(field, input) {
  const custom = input != null && typeof input === 'object';
  const value = String(custom ? input.custom ?? '' : input ?? '').trim();
  if (!value || value.length > 80) return null;
  if (field.text || value === pending) return value;
  if (!field.unit) {
    return (custom ? field.other : field.options.includes(value)) ? value : null;
  }
  if (!/^\d+([.,]\d{1,6})?$/.test(value)) return null;
  const number = Number(value.replace(',', '.'));
  return number >= field.min && number <= field.max ? number : null;
}

const reviewValues = new Set([
  pending, 'Sin acceso', 'No identificado', 'No identificada', 'Sin evidencia', 'Pendiente',
  'Deterioro visible', 'Deteriorada', 'Requiere intervención', 'Requiere adecuación',
  'Sin espacio', 'Sin espacio definido', 'Sin ventana acordada', 'Sin estudio',
  'Desactualizado', 'Sin documentación', 'Sin cobertura',
]);

export function reviewItems(form, sections) {
  const items = [];
  if (form.profile === pending) items.push({ id: 'profile', label: segments[form.segment][0], value: pending });
  for (const { title, fields } of sections) {
    for (const field of fields) {
      const value = form.answers[field.id];
      if (reviewValues.has(value)) items.push({ id: field.id, label: title + ' · ' + field.label, value });
    }
  }
  return items;
}

export function photoRequested(field, answer) {
  return field.photo && !['No aplica', 'Ninguno', 'No observada', 'No identificado', 'Sin acceso',
    'No identificada', 'Sin evidencia', 'Sin correas', 'Sin vigas'].includes(answer);
}

// Remove hidden answers and only the photo links that no longer describe an active question.
export function activeDraft(form, photos) {
  const fields = visitSections(form.segment, form.answers).flatMap(section => section.fields);
  const ids = new Set(fields.map(field => field.id));
  const visible = new Set(fields.filter(field => photoRequested(field, form.answers[field.id])).map(field => field.id));
  const answers = Object.fromEntries(Object.entries(form.answers).filter(([key]) => ids.has(key)));
  const kept = photos.map(photo => ({ ...photo, fields: photo.fields.filter(id => visible.has(id)) }))
    .filter(photo => photo.fields.length > 0);
  return { form: { ...form, answers }, photos: kept };
}

export function prepareVisit(form, photos) {
  const { answers, ...info } = form;
  const data = Object.fromEntries(Object.entries(info).map(([key, value]) => [key, String(value).trim()]));
  if (!data.customer || !data.city || !data.address) {
    throw new Error('Completa el cliente, municipio y dirección de la visita.');
  }
  if (!Object.hasOwn(segments, data.segment) || !segments[data.segment].slice(1).includes(data.profile)) {
    throw new Error('Verifica el segmento y el perfil del cliente.');
  }
  if (data.date > todayInBogota() || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)
    || new Date(data.date + 'T00:00:00Z').toJSON()?.slice(0, 10) !== data.date) {
    throw new Error('Revisa la fecha de visita.');
  }
  const clean = {};
  const allowed = new Set();
  for (const { title, fields } of visitSections(data.segment, answers)) {
    for (const field of fields) {
      const value = normalizeAnswer(field, answers[field.id]);
      if (value === null) throw new Error('Revisa «' + field.label + '» en ' + title + '.');
      clean[field.id] = value;
      if (photoRequested(field, value)) allowed.add(field.id);
    }
  }
  if (!photos.length || photos.length > maxPhotos) {
    throw new Error('Adjunta entre 1 y ' + maxPhotos + ' fotos desde las preguntas de la visita.');
  }
  for (const photo of photos) {
    if (!photo.fields.length || photo.fields.some(id => !allowed.has(id))) {
      throw new Error('Cada foto debe estar vinculada a una pregunta visible.');
    }
  }
  return { ...data, version: 2, answers: clean, photoCount: photos.length };
}
