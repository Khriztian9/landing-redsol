import { useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { listVisits, optimizePhoto, saveVisit, visitClient, visitPhotos } from '../services/visits';
import { formatDate, todayInBogota } from '../utils/crm';
import { categories, maxPhotos, newVisit, segments, supplies } from '../utils/visits';
import './TechnicalVisits.css';

function Photo({ photo, index, change, remove }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    const link = URL.createObjectURL(photo.blob);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [photo.blob]);
  if (!url) return null;
  return <figure>
    <a href={url} target="_blank" rel="noopener noreferrer" title="Ampliar fotografía">
      <img src={url} alt={photo.category + ' · ' + (index + 1)} />
    </a>
    {change ? <div className="d-flex gap-1 mt-2">
      <select aria-label={'Categoría de foto ' + (index + 1)} className="form-select form-select-sm"
        value={photo.category} onChange={e => change(e.target.value)}>
        {categories.map(item => <option key={item}>{item}</option>)}
      </select>
      <button type="button" className="btn btn-sm btn-outline-danger" onClick={remove}
        aria-label={'Quitar foto ' + (index + 1)}><i className="bi bi-trash" /></button>
    </div> : <figcaption><a href={url} download={photo.category + '-' + (index + 1) + '.jpg'}>
      {photo.category} <i className="bi bi-download" /></a></figcaption>}
  </figure>;
}

function VisitForm({ client, uid, close, saved }) {
  const [form, setForm] = useState(() => newVisit(client));
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const profile = segments[form.segment];

  async function attach(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    setError('');
    if (files.length + photos.length > maxPhotos) return setError('Puedes adjuntar hasta 8 fotos por visita.');
    setBusy('Optimizando fotos…');
    try {
      const additions = [];
      for (const file of files) {
        additions.push({ blob: await optimizePhoto(file), category: 'Otro' });
      }
      setPhotos([...photos, ...additions]);
    } catch (err) {
      setError(err.name === 'Error' ? err.message : 'No se pudieron leer las imágenes. Prueba con fotos JPG.');
    } finally {
      setBusy('');
    }
  }

  async function submit(event) {
    event.preventDefault();
    setBusy('Guardando visita…');
    setError('');
    try {
      const id = await saveVisit(uid, form, photos);
      saved(id);
    } catch (err) {
      setError(err.name === 'Error' ? err.message : 'No se guardó la visita. Revisa la conexión y los permisos de Firestore.');
      setBusy('');
    }
  }

  function field(name, label, props = {}, options) {
    const control = {
      required: true, value: form[name], onChange: e => setForm({ ...form, [name]: e.target.value }),
      name, ...props,
    };
    return <label>{label}
      {options ? <select className="form-select" {...control}><option value="">Seleccionar…</option>
        {options.map(value => <option key={value}>{value}</option>)}</select>
        : <input className="form-control" {...control} />}
    </label>;
  }

  return <form onSubmit={submit}>
    <fieldset disabled={!!busy}>
      <div className="visit-segments" role="group" aria-label="Segmento de cliente">
        {Object.keys(segments).map(segment => <button type="button" key={segment}
          aria-pressed={segment === form.segment}
          onClick={() => segment !== form.segment && setForm({ ...form, segment, profile: '' })}>{segment}</button>)}
      </div>
      <h2>01 · Datos de la visita</h2>
      {client && <p>Vinculada al cliente del CRM <strong>{client.name}</strong></p>}
      <div className="visit-grid">
        {field('customer', 'Cliente o razón social', { maxLength: 120, readOnly: !!client })}
        {field('city', 'Municipio', { maxLength: 100 })}
        {field('address', 'Dirección del proyecto', { maxLength: 200 })}
        {field('date', 'Fecha de visita', { type: 'date', max: todayInBogota() })}
        {field('profile', profile[0], {}, profile.slice(1))}
        {field('reference', 'Referencia de cotización (opcional)', { maxLength: 200, required: false })}
      </div>
      <h2>02 · Instalación eléctrica y cubierta</h2>
      <p>Registra los datos visibles o verificados por personal calificado. Evita abrir equipos energizados.</p>
      <div className="visit-grid">
        {field('meter', 'Serial del medidor', { maxLength: 80 })}
        {field('supply', 'Tipo de servicio', {}, supplies)}
        {field('breaker', 'Breaker principal (A)', { type: 'number', min: .01, max: 100000, step: 'any' })}
        {field('gauge', 'Calibre y material de acometida', { maxLength: 80, placeholder: 'Ej. 6 AWG Cu' })}
        {field('distance', 'Distancia de acometida (m)', { type: 'number', min: .01, max: 100000, step: 'any' })}
        {field('box', 'Tipo de caja', { maxLength: 80, placeholder: 'Ej. metálica empotrada' })}
        {field('roof', 'Cubierta y área útil estimada', { maxLength: 120, placeholder: 'Ej. teja metálica, 55 m²' })}
        {field('shade', 'Sombras y orientación', { maxLength: 120 })}
      </div>
      <label className="mt-3">Observaciones y adecuaciones (opcional)
        <textarea className="form-control" rows="3" maxLength={2000} value={form.notes}
          onChange={e => setForm({ ...form, notes: e.target.value })} />
      </label>
      <h2>03 · Archivo fotográfico · {photos.length}/{maxPhotos}</h2>
      <p>Adjunta de 1 a 8 fotos autorizadas. Incluye el medidor, el tablero, la acometida y el techo.
        Evita rostros y documentos. Solo tú y el superusuario podrán consultarlas.</p>
      <label className="visit-upload">Añadir fotos · JPG, PNG o WebP hasta 20 MB cada una
        <input className="form-control" type="file" accept="image/jpeg,image/png,image/webp"
          multiple disabled={photos.length >= maxPhotos} onChange={attach} />
      </label>
      <label className="mt-2">Tomar foto con la cámara
        <input className="form-control" type="file" accept="image/*" capture="environment"
          disabled={photos.length >= maxPhotos} onChange={attach} />
      </label>
      <div className="visit-photos">{photos.map((photo, i) => <Photo key={i} photo={photo} index={i}
        change={category => setPhotos(photos.map(p => p === photo ? { ...p, category } : p))}
        remove={() => setPhotos(photos.filter(p => p !== photo))} />)}</div>
      {error && <p className="alert alert-danger" role="alert">{error}</p>}
      <div className="d-flex flex-wrap gap-2">
        <button className="btn btn-dark" type="submit">{busy || 'Guardar visita'}</button>
        <button className="btn btn-outline-dark" type="button" onClick={close}>Cancelar</button>
      </div>
    </fieldset>
  </form>;
}

function Detail({ visit: v, uid }) {
  const [photos, setPhotos] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    visitPhotos(v.id).then(items => {
      if (active) setPhotos(items);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [v.id]);
  const rows = [
    ['Dirección', v.address + ', ' + v.city], ['Fecha', formatDate(v.date)], ['Segmento', v.segment],
    [segments[v.segment][0], v.profile], ['Serial del medidor', v.meter], ['Servicio', v.supply],
    ['Breaker principal', v.breaker + ' A'], ['Acometida', v.gauge + ' · ' + v.distance + ' m'],
    ['Tipo de caja', v.box], ['Cubierta y área', v.roof], ['Sombras y orientación', v.shade],
    ['Cotización', v.reference || 'Sin referencia'], ['Asesor', v.ownerId === uid ? 'Mi cuenta' : v.ownerId],
  ];
  return <article>
    <h2>{v.customer}</h2>
    <dl className="visit-grid">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    {v.notes && <p className="visit-notes">{v.notes}</p>}
    <h2>Archivo fotográfico</h2>
    {error ? <p role="alert">No se pudieron cargar las fotos. Vuelve a abrir la ficha.</p>
      : !photos ? <p role="status">Cargando fotos…</p>
        : <div className="visit-photos">{photos.map((photo, index) => <Photo key={index} {...{ photo, index }} />)}</div>}
  </article>;
}

export default function TechnicalVisits() {
  const { user, isSuperuser } = useOutletContext();
  const [params, navigate] = useSearchParams();
  const clientId = params.get('cliente');
  const [client, setClient] = useState(null);
  const [visits, setVisits] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [retry, setRetry] = useState(0);
  const [saved, setSaved] = useState(null);
  const editing = params.has('nueva');
  const selected = visits?.find(item => item.id === params.get('ficha'));
  const scope = clientId ? { cliente: clientId } : {};
  const back = () => navigate(scope);

  useEffect(() => {
    if (!clientId) return;
    let active = true;
    visitClient(user.uid, clientId).then(item => {
      if (active) setClient(item);
    }).catch(() => { if (active) setError('No se pudo cargar el cliente de tu CRM.'); });
    return () => { active = false; };
  }, [clientId, user.uid, retry]);

  useEffect(() => {
    if (editing) return;
    let active = true;
    listVisits(user.uid, isSuperuser).then(items => {
      if (active) setVisits(items);
    }).catch(() => { if (active) setError('No se pudieron cargar las visitas. Revisa la conexión y los permisos.'); });
    return () => { active = false; };
  }, [user.uid, isSuperuser, editing, retry]);

  const filtered = visits?.filter(v => (!clientId || (v.clientId === clientId && v.ownerId === user.uid))
    && [v.customer, v.city, v.meter, v.segment, v.reference, v.ownerId].join(' ').toLowerCase().includes(search.trim().toLowerCase()));

  return <section className="visits">
    <span className="workspace-eyebrow">Trabajo de campo</span>
    <div className="d-flex gap-3 flex-wrap justify-content-between align-items-center mb-4">
      <h1>{editing ? 'Nueva visita' : 'Visitas técnicas'}</h1>
      {!editing && !selected && <button type="button" className="btn btn-dark"
        onClick={() => { setSaved(null); setError(''); navigate({ ...scope, nueva: '1' }); }}>+ Nueva visita</button>}
      {selected && !editing && <button className="btn btn-outline-dark" onClick={back}>Volver al listado</button>}
    </div>
    {saved && saved === selected?.id && !editing && <p role="status" className="alert alert-success">Visita guardada con sus fotografías.</p>}
    {error ? <div role="alert">{error} <button className="btn btn-link" onClick={() => { setError(''); setRetry(retry + 1); }}>Reintentar</button> <Link to="/crm">Volver al CRM</Link></div>
      : clientId && client?.id !== clientId ? <p role="status">Cargando cliente…</p>
      : editing ? <VisitForm key={clientId} client={clientId ? client : null} uid={user.uid} close={back}
        saved={id => { setSaved(id); setVisits(null); setSearch(''); navigate({ ...scope, ficha: id }, { replace: true }); }} />
      : !visits ? <p role="status">Cargando visitas…</p>
      : selected ? <Detail key={selected.id} uid={user.uid} visit={selected} />
      : <>
        {clientId && <p>{client.name} · <Link to="/visitas">Ver todas las visitas</Link></p>}
        <input type="search" className="form-control mb-4" placeholder="Buscar cliente, municipio, serial o referencia"
          aria-label="Buscar visitas" value={search} onChange={e => setSearch(e.target.value)} />
        {filtered.length === 0 && <p>{search ? 'No hay coincidencias.' : 'Aún no hay visitas registradas. También puedes iniciar una desde la ficha del CRM.'}</p>}
        {filtered.map(v => <button className="visit-item" key={v.id}
          onClick={() => { setSaved(null); setError(''); navigate({ ...scope, ficha: v.id }); }}>
          <span><strong>{v.customer}</strong><small>{v.city} · {v.segment}</small></span>
          <span>{formatDate(v.date)}</span><span><i className="bi bi-camera" /> {v.photoCount}</span>
          <i className="bi bi-chevron-right" /></button>)}
      </>}
  </section>;
}
