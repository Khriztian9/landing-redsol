import { todayInBogota } from './crm.js';

export const segments = {
  Residencial: ['Consumo diurno del hogar', 'Bajo', 'Medio', 'Alto', 'Por verificar'],
  Comercial: ['Horario de operación', 'Diurno', 'Nocturno', 'Mixto', '24 horas'],
  Industrial: ['Turnos de producción', 'Un turno', 'Dos turnos', 'Tres turnos', 'Continuo'],
};
export const supplies = ['Monofásico', 'Bifásico', 'Trifásico', 'Por verificar'];
export const categories = ['Medidor', 'Tablero y breaker', 'Acometida', 'Caja', 'Cubierta', 'Inversor', 'Otro'];
export const maxPhotos = 8;

export function newVisit(client) {
  return {
    clientId: client?.id || '', customer: client?.name || '', city: client?.city || '',
    reference: client?.quoteId || '', address: '', date: todayInBogota(),
    segment: 'Residencial', profile: '', meter: '', breaker: '', gauge: '',
    distance: '', supply: '', box: '', roof: '', shade: '', notes: '',
  };
}

export function prepareVisit(form, photoCount) {
  const data = Object.fromEntries(Object.entries(form).map(([key, value]) => [key, String(value).trim()]));
  if (Object.entries(data).some(([key, value]) => !value && !['clientId', 'reference', 'notes'].includes(key))) {
    throw new Error('Completa los campos obligatorios de la visita.');
  }
  if (!Object.hasOwn(segments, data.segment) || !segments[data.segment].slice(1).includes(data.profile)
    || !supplies.includes(data.supply)) throw new Error('Verifica el segmento y el servicio eléctrico.');
  if (data.date > todayInBogota() || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)
    || new Date(data.date + 'T00:00:00Z').toJSON()?.slice(0, 10) !== data.date) {
    throw new Error('Revisa la fecha de visita.');
  }
  for (const key of ['breaker', 'distance']) {
    data[key] = Number(data[key]);
    if (!Number.isFinite(data[key]) || data[key] <= 0 || data[key] > 100000) {
      throw new Error('Revisa los amperios del breaker y la distancia en metros.');
    }
  }
  if (!Number.isInteger(photoCount) || photoCount < 1 || photoCount > maxPhotos) {
    throw new Error('Adjunta entre 1 y 8 fotos de la visita.');
  }
  return { ...data, photoCount };
}
