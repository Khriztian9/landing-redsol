import { useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import { listVisits, visitClient, visitPhotos } from '../services/visits';
import { formatDate } from '../utils/crm';
import { formatAnswer, reviewItems } from '../utils/visits';
import { segments, visitSections } from '../utils/visitQuestions';
import VisitForm from './visits/VisitForm';
import { PhotoStrip } from './visits/VisitPhotos';
import './TechnicalVisits.css';

function Inspection({ visit, photos }) {
  const sections = visitSections(visit.segment, visit.answers);
  const checks = reviewItems(visit, sections);
  return <>
    {checks.length > 0 && <details className="visit-checks">
      <summary>Revisar antes de cotizar ({checks.length})</summary>
      <ul>{checks.map(item => <li key={item.id}>{item.label} · <strong>{item.value}</strong></li>)}</ul>
    </details>}
    {sections.map(({ id, title, fields }) => <section key={id} className="visit-report">
      <h2>{title}</h2>
      <dl className="visit-grid">
        {fields.map(field => <div key={field.id}>
          <dt>{field.label}</dt>
          <dd>{formatAnswer(field, visit.answers[field.id])}
            <PhotoStrip photos={photos} field={field} section={title} />
          </dd>
        </div>)}
      </dl>
    </section>)}
  </>;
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
    [segments[v.segment][0], v.profile],
    ...(v.version === 2 ? [] : [
      ['Serial del medidor', v.meter], ['Servicio', v.supply],
      ['Breaker principal', v.breaker + ' A'], ['Acometida', v.gauge + ' · ' + v.distance + ' m'],
      ['Tipo de caja', v.box], ['Cubierta y área', v.roof], ['Sombras y orientación', v.shade],
    ]),
    ['Cotización', v.reference || 'Sin referencia'], ['Asesor', v.ownerId === uid ? 'Mi cuenta' : v.ownerId],
  ];
  return <article>
    <h2>{v.customer}</h2>
    <dl className="visit-grid">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    {v.notes && <p className="visit-notes">{v.notes}</p>}
    {error && <p role="alert">No se pudieron cargar las fotos. Vuelve a abrir la ficha.</p>}
    {!error && !photos && <p role="status">Cargando fotos…</p>}
    {v.version === 2 ? <Inspection visit={v} photos={photos || []} /> : <>
      <h2>Archivo fotográfico</h2>
      <PhotoStrip photos={photos || []} />
    </>}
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
    && [v.customer, v.city, v.answers?.meter ?? v.meter, v.segment, v.reference, v.ownerId].join(' ').toLowerCase().includes(search.trim().toLowerCase()));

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
