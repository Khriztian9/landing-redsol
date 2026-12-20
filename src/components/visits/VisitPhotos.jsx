import { useEffect, useRef, useState } from 'react';
import { optimizePhoto } from '../../services/visits';
import { maxPhotos } from '../../utils/visits';

function Thumbnail({ photo, label, download }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const link = URL.createObjectURL(photo.blob);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [photo.blob]);
  if (!url) return null;
  const image = <img src={url} alt={label} loading="lazy" />;
  if (download === undefined) return image;
  return <>
    <a href={url} target="_blank" rel="noopener noreferrer" title="Ampliar fotografía">{image}</a>
    {download && <a href={url} download={label + '.jpg'} className="visit-download">
      <i className="bi bi-download" /> {label}</a>}
  </>;
}

export function PhotoStrip({ photos, field, section, unlink }) {
  const items = photos.map((photo, index) => ({ photo, index }))
    .filter(({ photo }) => !field || photo.fields.includes(field.id));
  if (!items.length) return null;
  return <div className="visit-strip">
    {items.map(({ photo, index }) => {
      const label = (section ? section + ' · ' : '') + (field?.label || photo.category) + ' · ' + (index + 1);
      return <figure key={photo.id}>
        <Thumbnail photo={photo} label={label} download={!unlink} />
        {unlink && <button type="button" onClick={() => unlink(photo)}
          aria-label={'Desvincular ' + label} title="Quitar de esta pregunta"><i className="bi bi-x-lg" /></button>}
      </figure>;
    })}
  </div>;
}

export function PhotoPicker({ question, photos, update, close, labels }) {
  const dialog = useRef(null);
  const camera = useRef(null);
  const gallery = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { id, photo: hint } = question;
  const reusable = photos.filter(photo => !photo.fields.includes(id));
  const full = photos.length >= maxPhotos;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function attach(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (!files.length) return;
    if (files.length + photos.length > maxPhotos) {
      setError('Espacios disponibles para fotos nuevas: ' + (maxPhotos - photos.length));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const additions = [];
      for (const file of files) {
        const blob = await optimizePhoto(file);
        additions.push({ blob, fields: [id], id: crypto.randomUUID() });
      }
      update([...photos, ...additions]);
      close();
    } catch (err) {
      setError(err.name === 'Error' ? err.message : 'No se pudieron leer las fotos. Prueba con imágenes JPG.');
      setBusy(false);
    }
  }

  return <dialog className="visit-picker" ref={dialog} aria-labelledby="photo-question"
    onCancel={event => { event.preventDefault(); if (!busy) close(); }}>
    <fieldset disabled={busy}>
      <button type="button" className="btn-close float-end" aria-label="Cerrar" onClick={close} />
      <span className="workspace-eyebrow">Foto de la visita</span>
      <h2 id="photo-question">{labels.get(id)}</h2>
      <p>{hint}. Evita rostros, documentos y maniobras de riesgo.</p>
      <input type="file" hidden ref={camera} accept="image/*" capture="environment" onChange={attach} />
      <input type="file" hidden ref={gallery} accept="image/jpeg,image/png,image/webp" multiple onChange={attach} />
      <div className="d-flex gap-2 flex-wrap mb-2">
        <button type="button" className="btn btn-dark" onClick={() => camera.current.click()} disabled={full}>
          <i className="bi bi-camera" /> Tomar foto</button>
        <button type="button" className="btn btn-outline-dark" onClick={() => gallery.current.click()} disabled={full}>
          <i className="bi bi-images" /> Galería</button>
      </div>
      <small>{full ? 'Límite alcanzado. Puedes reutilizar una foto o quitar otra.' : 'JPG, PNG o WebP · Hasta 20 MB por archivo.'}</small>
      {busy && <p role="status">Optimizando fotografías…</p>}
      {error && <p role="alert" className="text-danger">{error}</p>}
      {reusable.length > 0 && <>
        <h3>Usar una foto de esta visita</h3>
        <div className="visit-reuse">
          {reusable.map(photo => <button type="button" key={photo.id} onClick={() => {
            update(photos.map(p => p === photo ? { ...p, fields: [...p.fields, id] } : p));
            close();
          }}>
            <Thumbnail photo={photo} label="" />
            {labels.get(photo.fields[0])}
          </button>)}
        </div>
      </>}
    </fieldset>
  </dialog>;
}
