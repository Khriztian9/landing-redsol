import test from 'node:test';
import assert from 'node:assert/strict';
import { activeDraft, newVisit, prepareVisit, maxPhotos, reviewItems } from '../src/utils/visits.js';
import { pending, segments, visitSections } from '../src/utils/visitQuestions.js';
import { sampleVisit } from './visitFixture.js';

const photos = [{ fields: ['meter', 'voltage'] }];
test('Every profile saves its own survey, CRM link, meter, exact units and leading zeros', () => {
  for (const segment of Object.keys(segments)) {
    const client = newVisit({ name: 'Cliente', id: 'a', city: 'Pereira', quoteId: 'q' });
    const form = sampleVisit(segment, { distance: { custom: '12,5' }, breaker: '100', box: { custom: 'Caja doble' } });
    const visit = prepareVisit({ ...form, clientId: client.clientId, reference: client.reference }, photos);
    assert.equal(visit.answers.meter, '000123');
    assert.equal(visit.answers.distance, 12.5);
    assert.equal(visit.answers.breaker, 100);
    assert.equal(visit.answers.box, 'Caja doble');
    assert.equal(visit.clientId, 'a');
    assert.equal(visit.reference, 'q');
    assert.equal(visit.version, 2);
    assert.equal(visit.photoCount, 1);
    assert.equal('panel1_name' in visit.answers, segment !== 'Residencial');
    assert.equal('trafo1_impedance' in visit.answers, segment === 'Industrial');
  }
});

test('Commercial and industrial measurements are separate by equipment and zone', () => {
  for (const segment of ['Industrial', 'Comercial']) {
    const form = sampleVisit(segment, { roof1_beamSpacing: '6', roof2_beamSpacing: { custom: '4.735' },
      roof1_purlinSpacing: { custom: '0.93' }, roof2_purlinSpacing: pending, panel2_run: '30' });
    const data = prepareVisit(form, [{ fields: ['panel2_run', 'roof2_purlinSpacing'] }]).answers;
    assert.equal(data.roof1_beamSpacing, 6);
    assert.equal(data.roof2_beamSpacing, 4.735);
    assert.equal(data.roof1_purlinSpacing, 0.93);
    assert.equal(data.roof2_purlinSpacing, pending);
    assert.equal(data.panel2_run, 30);
    assert.equal(data.transfer1_type, 'Manual');
    assert.equal(data.trafo1_capacity, 10);
    assert.equal(data.resistance, 1);
  }
});

test('Hidden equipment cannot retain answers or photo associations, shared photos survive', () => {
  const form = sampleVisit();
  form.answers.panel = '1';
  form.answers.earthTest = 'No';
  const draft = activeDraft(form, [{ fields: ['meter', 'panel2_name'] }, { fields: ['panel2_run'] }]);
  assert.deepEqual(draft.photos, [{ fields: ['meter'] }]);
  assert.ok(!('panel2_name' in draft.form.answers));
  assert.ok(!('resistance' in draft.form.answers));
  const residential = activeDraft({ ...form, segment: 'Residencial' }, photos);
  assert.ok(!('panel1_name' in residential.form.answers));
  assert.ok(!('roof2_beamSpacing' in residential.form.answers));
});

test('Reject missing data, invalid measurements, options, dates and photo links', () => {
  const form = sampleVisit();
  for (const overrides of [{ meter: '  ' }, { breaker: 0 }, { distance: -1 }, { distance: 'n/a' },
    { distance: { custom: '0' } }, { roof2_pitch: 91 }, { roof1_purlinSpacing: '' },
    { panel: '13' }, { supply: 'Otro' }, { panel2_name: '' }, { trafo1_capacity: -1 }]) {
    assert.throws(() => prepareVisit({ ...form, answers: { ...form.answers, ...overrides } }, photos));
  }
  for (const date of ['2025-02-30', '2999-01-01']) assert.throws(() => prepareVisit({ ...form, date }, photos));
  for (const bad of [[], Array(maxPhotos + 1).fill(photos[0]), [{ fields: [] }], [{ fields: ['roof5_area'] }]]) {
    assert.throws(() => prepareVisit(form, bad));
  }
});

test('All segments use unique keys and fit within the survey limits', () => {
  for (const segment of Object.keys(segments)) {
    const sections = visitSections(segment, { panel: '12', transfer: '6', trafo: '6', roof: '8', earthTest: 'Sí' });
    const ids = sections.flatMap(s => s.fields.map(f => f.id));
    assert.equal(ids.length, new Set(ids).size);
    assert.ok(ids.length <= 400);
  }
});

test('Excluded structural members have no spacing. Review flags stay attached to the right zone', () => {
  const survey = sampleVisit('Comercial', {
    roof1_purlin: 'Sin correas', roof1_beam: 'Sin vigas',
    roof2_beamSpacing: pending, roof2_condition: 'Deterioro visible',
  });
  const stored = prepareVisit(survey, photos);
  assert.ok(!('roof1_purlinSpacing' in stored.answers));
  assert.ok(!('roof1_beamSpacing' in stored.answers));
  const checks = reviewItems(stored, visitSections(stored.segment, stored.answers));
  assert.deepEqual(checks.filter(item => item.label.startsWith('Cubierta o zona 2')).map(item => item.id),
    ['roof2_condition', 'roof2_beamSpacing']);
});
