import { Bytes, collection, doc, getDocFromServer, getDocsFromServer, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { db } from '../firestore';
import { maxPhotoBytes, prepareVisit } from '../utils/visits';

const visits = collection(db, 'technicalVisits');

export async function visitClient(uid, id) {
  if (id.includes('/')) throw new Error('Cliente inválido');
  const item = await getDocFromServer(doc(db, 'advisors', uid, 'crmClients', id));
  if (!item.exists()) throw new Error('Cliente inexistente');
  return { ...item.data(), id: item.id };
}

export async function listVisits(uid, isSuperuser) {
  const source = isSuperuser ? visits : query(visits, where('ownerId', '==', uid));
  const snapshot = await getDocsFromServer(source);
  return snapshot.docs.map(item => ({ ...item.data(), id: item.id }))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.toMillis() - a.createdAt.toMillis());
}

export async function visitPhotos(id) {
  const snapshot = await getDocsFromServer(collection(visits, id, 'photos'));
  return snapshot.docs.map(item => ({
    id: item.id,
    fields: item.get('fields') || [],
    category: item.get('category'),
    blob: new Blob([item.get('image').toUint8Array()], { type: 'image/jpeg' }),
  })).sort((a, b) => Number(a.id) - Number(b.id));
}

export async function saveVisit(uid, form, photos) {
  const data = prepareVisit(form, photos);
  const ref = doc(visits);
  const batch = writeBatch(db);
  batch.set(ref, { ...data, ownerId: uid, createdAt: serverTimestamp() });
  for (const [index, photo] of photos.entries()) {
    const image = Bytes.fromUint8Array(new Uint8Array(await photo.blob.arrayBuffer()));
    batch.set(doc(ref, 'photos', String(index)), { fields: photo.fields, image });
  }
  if (data.clientId) {
    const history = collection(db, 'advisors', uid, 'crmClients', data.clientId, 'activities');
    batch.set(doc(history), {
      type: 'meeting', createdAt: serverTimestamp(),
      text: 'Visita técnica · ' + data.segment + ' · ' + data.date + ' · ' + data.address + ' · ' + data.photoCount + ' fotos',
    });
  }
  await batch.commit();
  return ref.id;
}

// Re-encode pixels without the original metadata. Keep the entire batch below 10 MiB.
export async function optimizePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
    throw new Error('Usa fotos JPG, PNG o WebP de hasta 20 MB cada una.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    for (const size of [1920, 1600, 1280, 1024, 900, 720, 600]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .84));
      if (blob && blob.size <= maxPhotoBytes) return blob;
    }
    throw new Error('No se pudo reducir la foto. Prueba con otra imagen.');
  } finally {
    bitmap.close();
  }
}
