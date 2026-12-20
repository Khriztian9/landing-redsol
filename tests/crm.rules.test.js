import { prepareVisit, maxPhotos, maxPhotoBytes } from '../src/utils/visits.js';
import { sampleVisit } from './visitFixture.js';
import { before, after, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

// Optional tooling lives outside application dependencies; see CRM-SEGURIDAD.md.
const requireTooling = createRequire(new URL('../work/crm-emulator/package.json', import.meta.url));
const { initializeTestEnvironment, assertSucceeds, assertFails } = requireTooling('@firebase/rules-unit-testing');
const { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp, Timestamp } = requireTooling('firebase/firestore');
const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
let environment;
let owner;
let stranger;
let visitor;
const clientPath = 'advisors/advisor-a/crmClients/first';
const data = (overrides = {}) => ({
  name: 'Cliente de prueba', email: 'cliente@example.com', phone: '', city: 'Pereira',
  interest: 'Solar', source: 'Sitio web', stage: 'nuevo', value: 1000000,
  nextFollowUp: '', nextAction: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  ...overrides,
});

before(async () => {
  environment = await initializeTestEnvironment({
    projectId: 'demo-redsolar-crm',
    firestore: {
      host: '127.0.0.1', port: 8088,
      rules,
    },
  });
  await environment.clearFirestore();
  owner = environment.authenticatedContext('advisor-a').firestore();
  stranger = environment.authenticatedContext('advisor-b').firestore();
  visitor = environment.unauthenticatedContext().firestore();
});

after(async () => { await environment?.cleanup(); });

test('Owner can atomically create a client and initial activity, then read their collection', async () => {
  const batch = writeBatch(owner);
  batch.set(doc(owner, clientPath), data());
  batch.set(doc(owner, `${clientPath}/activities/initial`), { type: 'stage', text: 'Cliente registrado.', createdAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(doc(owner, clientPath)));
  await assertSucceeds(getDocs(collection(owner, 'advisors/advisor-a/crmClients')));
  await assertSucceeds(getDocs(collection(owner, `${clientPath}/activities`)));
});

test('A different signed-in advisor cannot read, query or write the owner’s clients or history', async () => {
  await assertFails(getDoc(doc(stranger, clientPath)));
  await assertFails(getDocs(collection(stranger, 'advisors/advisor-a/crmClients')));
  await assertFails(updateDoc(doc(stranger, clientPath), { stage: 'ganado', updatedAt: serverTimestamp() }));
  await assertFails(setDoc(doc(stranger, 'advisors/advisor-a/crmClients/injected'), data()));
  await assertFails(getDoc(doc(stranger, `${clientPath}/activities/initial`)));
  await assertFails(setDoc(doc(stranger, `${clientPath}/activities/injected`), { type: 'note', text: 'Ajena', createdAt: serverTimestamp() }));
});

test('Unauthenticated visitors cannot read or write clients or activities', async () => {
  await assertFails(getDoc(doc(visitor, clientPath)));
  await assertFails(setDoc(doc(visitor, 'advisors/advisor-a/crmClients/anonymous'), data()));
  await assertFails(getDoc(doc(visitor, `${clientPath}/activities/initial`)));
  await assertFails(setDoc(doc(visitor, `${clientPath}/activities/anonymous`), { type: 'note', text: 'Anónima', createdAt: serverTimestamp() }));
});

test('Rules reject extra fields, missing contact, negative values, invalid stages and forged timestamps', async () => {
  const invalid = [
    { ownerId: 'advisor-b' }, { email: '', phone: '' }, { value: -1 }, { stage: 'admin' },
    { createdAt: Timestamp.fromMillis(1) }, { updatedAt: Timestamp.fromMillis(1) },
    { nextFollowUp: '2026-10-11', nextAction: '' },
  ];
  for (const [index, fields] of invalid.entries()) {
    await assertFails(setDoc(doc(owner, `advisors/advisor-a/crmClients/invalid-${index}`), data(fields)));
  }
  await assertFails(updateDoc(doc(owner, clientPath), { createdAt: Timestamp.fromMillis(1), updatedAt: serverTimestamp() }));
});

test('Owner can update opportunity and followup with immutable activity history', async () => {
  const batch = writeBatch(owner);
  batch.update(doc(owner, clientPath), { stage: 'propuesta', nextFollowUp: '2026-10-11', nextAction: 'Llamar', updatedAt: serverTimestamp() });
  batch.set(doc(owner, `${clientPath}/activities/proposal`), { type: 'stage', text: 'Propuesta enviada.', createdAt: serverTimestamp() });
  await assertSucceeds(batch.commit());
  const complete = writeBatch(owner);
  complete.update(doc(owner, clientPath), { nextFollowUp: '', nextAction: '', updatedAt: serverTimestamp() });
  complete.set(doc(owner, `${clientPath}/activities/completed`), { type: 'task_done', text: 'Llamada realizada.', createdAt: serverTimestamp() });
  await assertSucceeds(complete.commit());
  await assertFails(updateDoc(doc(owner, `${clientPath}/activities/initial`), { text: 'Historia modificada' }));
  await assertFails(deleteDoc(doc(owner, `${clientPath}/activities/initial`)));
  await assertFails(deleteDoc(doc(owner, clientPath)));
});

test('Activities require a parent client and valid fields', async () => {
  await assertFails(setDoc(doc(owner, 'advisors/advisor-a/crmClients/missing/activities/orphan'), { type: 'note', text: 'Sin cliente', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(owner, `${clientPath}/activities/empty`), { type: 'note', text: '', createdAt: serverTimestamp() }));
  await assertFails(setDoc(doc(owner, `${clientPath}/activities/extra`), { type: 'note', text: 'Nota', ownerId: 'advisor-a', createdAt: serverTimestamp() }));
});

test('Existing private quotation policies remain usable by their owner', async () => {
  const path = 'cotizaciones/existing-policy';
  await assertSucceeds(setDoc(doc(owner, path), { userId: 'advisor-a', nombre: 'Prueba', modo: 'datos', matricula: '00123' }));
  await assertSucceeds(getDoc(doc(owner, path)));
  await assertFails(getDoc(doc(stranger, path)));
  await assertFails(getDoc(doc(visitor, path)));
  await assertSucceeds(updateDoc(doc(owner, path), { nombre: 'Actualizada' }));
  await assertSucceeds(deleteDoc(doc(owner, path)));
});

test('Only the configured UID can review public quotes, without editing or gaining private access', async () => {
  const path = 'cotizaciones_publicas/submission';
  const admin = environment.authenticatedContext('mz8ktQfJEONCaub7yccYN1gDCSI3').firestore();
  await assertSucceeds(setDoc(doc(visitor, path), { nombre: 'Solicitud pública', modo: 'factura', matricula: 'AB-00123', fecha: serverTimestamp() }));
  for (const db of [visitor, owner, stranger]) {
    await assertFails(getDoc(doc(db, path)));
    await assertFails(getDocs(collection(db, 'cotizaciones_publicas')));
  }
  await assertSucceeds(getDoc(doc(admin, path)));
  await assertSucceeds(getDocs(collection(admin, 'cotizaciones_publicas')));
  await assertFails(updateDoc(doc(admin, path), { nombre: 'Cambio' }));
  await assertFails(deleteDoc(doc(admin, path)));
  await assertFails(getDoc(doc(admin, clientPath)));
  await assertSucceeds(setDoc(doc(owner, 'cotizaciones/private'), { userId: 'advisor-a', modo: 'datos', matricula: '12345' }));
  await assertFails(getDoc(doc(admin, 'cotizaciones/private')));
});

test('Manual quotes require a service registration string and preserve leading zeros', async () => {
  for (const [db, path] of [[visitor, 'cotizaciones_publicas'], [owner, 'cotizaciones']]) {
    const ref = doc(db, path + '/matricula');
    const data = { userId: 'advisor-a', modo: 'datos' };
    await assertFails(setDoc(ref, data));
    for (const matricula of [123, null, '', ' ', 'N/A', 'abc', '1'.repeat(41)]) {
      await assertFails(setDoc(ref, { ...data, matricula }));
    }
    await assertSucceeds(setDoc(ref, { ...data, matricula: '00123-4' }));
    await environment.withSecurityRulesDisabled(async context => {
      const stored = await getDoc(doc(context.firestore(), ref.path));
      if (stored.data().matricula !== '00123-4') throw new Error('Matrícula alterada');
    });
  }
});

test('PDF quotes allow an unreadable registration only as null', async () => {
  for (const [db, path] of [[visitor, 'cotizaciones_publicas'], [owner, 'cotizaciones']]) {
    const ref = doc(db, path + '/factura');
    const data = { userId: 'advisor-a', modo: 'factura' };
    await assertFails(setDoc(ref, { ...data, modo: 'otro', matricula: null }));
    await assertFails(setDoc(ref, { ...data, matricula: 'N/A' }));
    await assertSucceeds(setDoc(ref, { ...data, matricula: null }));
  }
});

const { Bytes, query, where } = requireTooling('firebase/firestore');
const visitsPath = 'technicalVisits';
const visit = {
  ownerId: 'advisor-a', customer: 'Prueba', city: 'Pereira', address: 'Calle 1',
  reference: '', date: '2026-01-01', segment: 'Industrial', profile: 'Un turno',
  meter: '001', breaker: 150, gauge: '2 AWG', distance: 20, supply: 'Trifásico',
  box: 'Metálica', roof: 'Panel', shade: 'Sin sombra', notes: '', clientId: '',
};
const jpeg = { image: Bytes.fromUint8Array(new Uint8Array([255, 216, 255, 217])), category: 'Medidor' };

function writeVisit(db, id, fields = {}, photo = jpeg, count = 1) {
  const ref = doc(db, visitsPath, id);
  const batch = writeBatch(db);
  batch.set(ref, { ...visit, createdAt: serverTimestamp(), photoCount: count, ...fields });
  if (photo) for (let i = 0; i < count; i++) batch.set(doc(ref, 'photos', String(i)), photo);
  return batch.commit();
}

test('Advisor and admin can read a private visit and its photos, including an eight-photo batch', async () => {
  const admin = environment.authenticatedContext('mz8ktQfJEONCaub7yccYN1gDCSI3').firestore();
  await assertSucceeds(writeVisit(owner, 'site', {}, jpeg, 8));
  await assertSucceeds(getDocs(query(collection(owner, visitsPath), where('ownerId', '==', 'advisor-a'))));
  await assertFails(getDocs(collection(owner, visitsPath)));
  await assertSucceeds(getDocs(collection(admin, visitsPath)));
  for (const db of [owner, admin, visitor, stranger]) {
    const ref = doc(db, visitsPath, 'site');
    const check = db === owner || db === admin ? assertSucceeds : assertFails;
    await check(getDoc(ref));
    await check(getDocs(collection(ref, 'photos')));
    await check(getDoc(doc(ref, 'photos', '0')));
    await assertFails(updateDoc(ref, { meter: '99' }));
    await assertFails(deleteDoc(doc(ref, 'photos', '0')));
  }
});

test('Invalid visits and unauthorized photos are rejected atomically', async () => {
  for (const db of [stranger, visitor]) await assertFails(writeVisit(db, 'fake'));
  for (const fields of [{ clientId: 'missing' }, { profile: 'Alto' }, { distance: -1 }, { extra: 1 }]) {
    await assertFails(writeVisit(owner, 'bad', fields));
  }
  await assertFails(writeVisit(owner, 'bad', {}, null));
  await assertFails(writeVisit(owner, 'bad', {}, { ...jpeg, image: 'https://example.org' }));
  await assertFails(writeVisit(owner, 'bad', {}, { ...jpeg, image: Bytes.fromUint8Array(new Uint8Array(700001)) }));
  await assertFails(setDoc(doc(owner, 'technicalVisits/missing/photos/0'), jpeg));
  await assertSucceeds(writeVisit(owner, 'bad'));
});

test('Question-linked photos work for all segments and retain owner/admin permissions', async () => {
  const admin = environment.authenticatedContext('mz8ktQfJEONCaub7yccYN1gDCSI3').firestore();
  for (const segment of ['Residencial', 'Comercial', 'Industrial']) {
    const fields = segment === 'Residencial' ? ['meter'] : ['roof1_purlinSpacing', 'roof2_beamSpacing'];
    const count = segment === 'Industrial' ? maxPhotos : 1;
    const survey = prepareVisit({ ...sampleVisit(segment), clientId: 'first' }, Array(count).fill({ fields }));
    const batch = writeBatch(owner);
    const path = visitsPath + '/' + segment;
    batch.set(doc(owner, path), { ...survey, ownerId: 'advisor-a', createdAt: serverTimestamp() });
    for (let i = 0; i < count; i++) {
      batch.set(doc(owner, path + '/photos/' + i), { fields, image: Bytes.fromUint8Array(new Uint8Array(maxPhotoBytes)) });
    }
    batch.set(doc(owner, clientPath + '/activities/visit-' + segment), { type: 'meeting', text: segment, createdAt: serverTimestamp() });
    await assertSucceeds(batch.commit());
    for (const db of [owner, admin, stranger, visitor]) {
      const check = db === owner || db === admin ? assertSucceeds : assertFails;
      await check(getDoc(doc(db, path)));
      await check(getDoc(doc(db, path + '/photos/0')));
      await assertFails(updateDoc(doc(db, path + '/photos/0'), { fields: ['gauge'] }));
    }
  }
});

test('New surveys reject orphan photos, invalid links, oversize data and incomplete technical answers', async () => {
  const data = prepareVisit(sampleVisit(), [{ fields: ['meter'] }]);
  const photo = { fields: ['meter'], image: jpeg.image };
  const ref = doc(owner, visitsPath, 'invalidV2');
  async function create(extra, image) {
    const batch = writeBatch(owner);
    batch.set(ref, { ...data, ownerId: 'advisor-a', createdAt: serverTimestamp(), ...extra });
    if (image) batch.set(doc(ref, 'photos', '0'), image);
    return batch.commit();
  }
  for (const invalid of [null, jpeg, { ...photo, fields: [] }, { ...photo, fields: ['roof7_area'] },
    { ...photo, image: Bytes.fromUint8Array(new Uint8Array(maxPhotoBytes + 1)) }]) {
    await assertFails(create({}, invalid));
  }
  const answers = { ...data.answers };
  delete answers.roof1_beamSpacing;
  for (const invalid of [{ answers }, { ownerId: 'advisor-b' }, { photoCount: maxPhotos + 1 },
    { version: 3 }, { clientId: 'missing' }, { answers: { ...data.answers, distance: -1 } }]) {
    await assertFails(create(invalid, photo));
  }
  await assertSucceeds(create({}, photo));
  await assertFails(setDoc(doc(ref, 'photos', '1'), photo));
});
