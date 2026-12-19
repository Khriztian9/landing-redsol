import { useEffect, useState } from 'react';
import { Navigate, useOutletContext } from 'react-router-dom';
import { collection, getDocsFromServer, limit, orderBy, query, startAfter, Timestamp } from 'firebase/firestore';
import { db } from '../firestore';

const pageSize = 25;
const currency = new Intl.NumberFormat('es-CO', {
  style: 'currency', currency: 'COP', maximumFractionDigits: 0,
});
const dateFormat = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Bogota',
});

// Public submissions can contain arbitrary Firestore types.
function scalar(value) {
  if (typeof value === 'string') return value.trim().slice(0, 250);
  return Number.isFinite(value) ? String(value) : '';
}

function Quote({ snapshot }) {
  const data = snapshot.data();
  const field = key => scalar(data[key]) || scalar(data.manual?.[key]);
  const price = field('precio_total');
  const date = data.fecha instanceof Timestamp ? dateFormat.format(data.fecha.toDate()) : 'Sin fecha';
  const details = [
    ['Matrícula', field('matricula')],
    ['Dirección', field('direccion')],
    ['Estrato', field('estrato')],
    ['Servicio', field('tipo_servicio')],
    ['Consumo mensual (kWh)', field('consumo_kwh')],
    ['Potencia (kWp)', field('potencia_kwp')],
    ['Paneles', field('numero_paneles')],
    ['Inversor', field('inversor_utilizado') || field('tipoInversor')],
    ['Cobertura (%)', field('porcentaje_generacion') || field('porcentajeGeneracion')],
    ['Origen', data.modo === 'factura' ? 'Factura' : data.modo === 'datos' ? 'Datos manuales' : 'Sin especificar'],
    ['Referencia', snapshot.id],
  ];

  return (
    <details className="border-bottom py-3 text-break">
      <summary className="d-flex align-items-center gap-3">
        <i className="bi bi-chevron-right" aria-hidden="true" />
        <div className="row flex-grow-1 align-items-center gy-1">
          <div className="col-md-5">
            <strong>{field('nombre') || 'Sin nombre'}</strong>
            <div className="small text-secondary">{field('municipio') || 'Sin municipio'}</div>
          </div>
          <div className="col-md-4 small">{date}</div>
          <strong className="col-md-3 text-md-end">
            {price && Number.isFinite(Number(price)) ? currency.format(Number(price)) : 'Sin precio'}
          </strong>
        </div>
      </summary>
      <dl className="row row-cols-1 row-cols-sm-2 row-cols-lg-3 g-3 p-3 mt-2 mb-0 bg-light">
        {details.map(([label, value]) => (
          <div key={label}><dt className="small text-secondary">{label}</dt><dd>{value || '—'}</dd></div>
        ))}
      </dl>
    </details>
  );
}

function QuoteList() {
  const [cursors, setCursors] = useState([]);
  const [page, setPage] = useState(null);

  useEffect(() => {
    let active = true;
    const cursor = cursors.at(-1);
    const request = query(collection(db, 'cotizaciones_publicas'), orderBy('fecha', 'desc'),
      ...(cursor ? [startAfter(cursor)] : []), limit(pageSize + 1));
    getDocsFromServer(request).then(({ docs }) => {
      if (active) setPage({ docs: docs.slice(0, pageSize), more: docs.length > pageSize });
    }).catch(() => {
      if (active) setPage({ error: true });
    });
    return () => { active = false; };
  }, [cursors]);

  function load(next) {
    setPage(null);
    setCursors(next);
  }

  return (
    <section className="dashboard-container">
      <span className="workspace-eyebrow">Administración</span>
      <h1 className="dashboard-title">Cotizaciones públicas</h1>
      <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-4">
        <span>Selecciona una cotización para ver sus detalles. Valores en COP.</span>
        <button className="btn btn-sm btn-outline-dark" disabled={!page} onClick={() => load([])}>
          <i className="bi bi-arrow-clockwise me-2" aria-hidden="true" />Actualizar
        </button>
      </div>
      {!page && <p role="status">Cargando cotizaciones…</p>}
      {page?.error && <p role="alert">No se pudieron consultar las cotizaciones. Revisa tu conexión y tus permisos.</p>}
      {page?.docs?.length === 0 && <p>No hay cotizaciones para mostrar.</p>}
      {page?.docs?.map(snapshot => <Quote key={snapshot.id} snapshot={snapshot} />)}
      {page && (cursors.length > 0 || page.more) && (
        <div className="d-flex justify-content-between align-items-center mt-4">
          <button className="btn btn-outline-dark" disabled={!cursors.length}
            onClick={() => load(cursors.slice(0, -1))}>Anterior</button>
          <span>Página {cursors.length + 1}</span>
          <button className="btn btn-outline-dark" disabled={!page.more}
            onClick={() => load([...cursors, page.docs.at(-1)])}>Siguiente</button>
        </div>
      )}
    </section>
  );
}

export default function PublicQuotes() {
  const { isSuperuser } = useOutletContext();
  return isSuperuser ? <QuoteList /> : <Navigate to="/crm" replace />;
}
