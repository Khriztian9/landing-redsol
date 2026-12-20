import test from 'node:test';
import assert from 'node:assert/strict';
import { newVisit, prepareVisit, segments } from '../src/utils/visits.js';

const sample = {
  ...newVisit({ name: 'Cliente', id: 'a', city: 'Pereira', quoteId: 'q' }),
  address: 'Calle 1', profile: 'Medio', meter: ' 000123 ', breaker: '60', gauge: '6 AWG',
  distance: '12.5', supply: 'Bifásico', box: 'Exterior', roof: 'Metálica', shade: 'Oeste',
};

test('Each visit segment saves its own profile, CRM reference, meter and measurements', () => {
  for (const [segment, options] of Object.entries(segments)) {
    const visit = prepareVisit({ ...sample, segment, profile: options[1] }, 8);
    assert.equal(visit.meter, '000123');
    assert.equal(visit.distance, 12.5);
    assert.equal(visit.clientId, 'a');
    assert.equal(visit.reference, 'q');
    assert.equal(visit.photoCount, 8);
  }
});

test('Invalid profiles, missing fields, dates and photo counts are rejected', () => {
  for (const overrides of [{ meter: '  ' }, { breaker: 0 }, { distance: -1 }, { distance: 'n/a' },
    { date: '2025-02-30' }, { date: '2999-01-01' }, { segment: 'Industrial' }, { supply: 'Otro' }]) {
    assert.throws(() => prepareVisit({ ...sample, ...overrides }, 1));
  }
  for (const number of [0, 9]) assert.throws(() => prepareVisit(sample, number));
});
