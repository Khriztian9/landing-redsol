import { useState } from 'react';
import { saveVisit } from '../../services/visits';
import { todayInBogota } from '../../utils/crm';
import { activeDraft, formatAnswer, maxPhotos, newVisit, normalizeAnswer, photoRequested, reviewItems } from '../../utils/visits';
import { pending, segments, visitSections } from '../../utils/visitQuestions';
import { PhotoPicker, PhotoStrip } from './VisitPhotos';

function Question({ field, value, change, photos, ask, unlink }) {
  const { id, label, unit, options, text } = field;
  const custom = value && typeof value === 'object';
  const controlId = 'answer-' + id;
  const linked = photos.some(photo => photo.fields.includes(id));
  const capture = photoRequested(field, value);
  return <div className="visit-question">
    <label htmlFor={controlId}>{label}{unit && ' (' + unit + ')'}</label>
    {text ? <input className="form-control" id={controlId} name={id} required maxLength={80}
      pattern=".*\S.*" value={value || ''} onChange={e => change(e.target.value)} /> :
      <select className="form-select" id={controlId} name={id} required value={custom ? 'custom' : value ?? ''}
        onChange={e => change(e.target.value === 'custom' ? { custom: '' } : e.target.value)}>
        <option value="">Seleccionar…</option>
        {options.filter(option => option !== pending).map(option => <option key={option} value={option}>
          {unit ? formatAnswer(field, Number(option)) : option}</option>)}
        {(unit || field.other) && <option value="custom">{unit ? 'Otro valor exacto…' : 'Otro · especificar…'}</option>}
        <option>{pending}</option>
      </select>}
    {custom && <input className="form-control" aria-label={label + ' · especificar'} required
      inputMode={unit ? 'decimal' : 'text'} maxLength={80} placeholder={unit ? 'Valor exacto en ' + unit : 'Especifica el valor'}
      value={value.custom} onChange={e => change({ custom: e.target.value })}
      ref={el => el?.setCustomValidity(normalizeAnswer(field, value) === null
        ? (unit ? 'Usa un valor entre ' + field.min + ' y ' + field.max + ' ' + unit + '.' : 'Especifica un valor.') : '')} />}
    {capture && <>
      <button type="button" className={'visit-camera' + (linked ? ' linked' : '')} onClick={() => ask(field)}
        aria-label={'Añadir foto · ' + label} title={field.photo}>
        <i className={linked ? 'bi bi-camera-fill' : 'bi bi-camera'} /> {linked ? 'Añadir otra foto' : 'Foto · ' + field.photo}
      </button>
      <PhotoStrip photos={photos} field={field} unlink={photo => unlink(photo, id)} />
    </>}
  </div>;
}

function General({ form, client, update }) {
  const profile = segments[form.segment];
  function field(name, label, props = {}) {
    return <label>{label}
      <input className="form-control" name={name} value={form[name]} required
        onChange={e => update({ ...form, [name]: e.target.value })} {...props} />
    </label>;
  }
  return <>
    {client && <p>Vinculada al cliente del CRM <strong>{client.name}</strong></p>}
    <div className="visit-grid">
      {field('customer', 'Cliente o razón social', { maxLength: 120, readOnly: !!client })}
      {field('city', 'Municipio', { maxLength: 100 })}
      {field('address', 'Dirección del proyecto', { maxLength: 200 })}
      {field('date', 'Fecha de visita', { type: 'date', max: todayInBogota() })}
      <label>{profile[0]}
        <select id="answer-profile" className="form-select" name="profile" required value={form.profile}
          onChange={e => update({ ...form, profile: e.target.value })}>
          <option value="">Seleccionar…</option>
          {profile.slice(1).map(item => <option key={item}>{item}</option>)}
        </select>
      </label>
      {field('reference', 'Referencia de cotización (opcional)', { maxLength: 200, required: false })}
    </div>
  </>;
}

export default function VisitForm({ client, uid, close, saved }) {
  const [form, setForm] = useState(() => newVisit(client));
  const [photos, setPhotos] = useState([]);
  const [question, setQuestion] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const sections = visitSections(form.segment, form.answers);
  const labels = new Map(sections.flatMap(s => s.fields.map(f => [f.id, s.title + ' · ' + f.label])));
  const checks = reviewItems(form, sections);
  const linkedFields = new Set(photos.flatMap(photo => photo.fields));
  const noPhoto = sections.flatMap(s => s.fields.filter(f => photoRequested(f, form.answers[f.id])
    && form.answers[f.id] && !linkedFields.has(f.id)));
  const unanswered = sections.flatMap(s => s.fields.filter(f => normalizeAnswer(f, form.answers[f.id]) === null));

  function change(next) {
    const draft = activeDraft(next, photos);
    const losesAnswers = Object.keys(form.answers).some(id => form.answers[id] && !(id in draft.form.answers));
    if ((losesAnswers || photos.length > draft.photos.length)
      && !window.confirm('Se quitarán las respuestas y las fotos exclusivas de las preguntas que ya no aplican. ¿Continuar?')) return;
    setForm(draft.form);
    setPhotos(draft.photos);
    setError('');
  }

  function unlink(photo, id) {
    setPhotos(photos.map(p => p === photo ? { ...p, fields: p.fields.filter(key => key !== id) } : p)
      .filter(p => p.fields.length));
  }

  function focusAnswer(id) {
    const input = document.getElementById('answer-' + id);
    const block = input.closest('details');
    if (block) block.open = true;
    input.focus();
  }

  function jump(id) {
    const section = document.getElementById('visit-' + id);
    if (!section) return;
    section.open = true;
    section.scrollIntoView({ block: 'start' });
  }

  async function submit(event) {
    event.preventDefault();
    if (busy || question) return;
    setBusy(true);
    setError('');
    try {
      const id = await saveVisit(uid, form, photos);
      saved(id);
    } catch (err) {
      setError(err.name === 'Error' ? err.message : 'No se guardó la visita. Revisa la conexión y los permisos de Firestore.');
      setBusy(false);
    }
  }

  return <form onSubmit={submit} onInvalidCapture={event => {
    const section = event.target.closest('details');
    if (section) section.open = true;
  }}>
    <fieldset disabled={busy}>
      <div className="visit-segments" role="group" aria-label="Segmento de cliente">
        {Object.keys(segments).map(segment => <button type="button" key={segment}
          aria-pressed={segment === form.segment}
          onClick={() => segment !== form.segment && change({ ...form, segment, profile: '' })}>{segment}</button>)}
      </div>
      <h2>Datos de la visita</h2>
      <General form={form} client={client} update={setForm} />
      <div className="visit-guidance">
        <i className="bi bi-shield-check" />
        <div>Registra solo datos visibles o documentados. Si hay riesgo, elige «Por verificar».
          No abras equipos energizados ni accedas a una cubierta sin condiciones seguras.
          <small>Adjunta al menos una foto autorizada. Puedes reutilizarla en varias preguntas. Solo tú y el superusuario tendrán acceso.</small>
        </div>
      </div>
      <div className="visit-progress">
        <label>Inspección · {labels.size - unanswered.length} de {labels.size}
          <progress max={labels.size} value={labels.size - unanswered.length} /></label>
        <span><i className="bi bi-camera" /> {photos.length}/{maxPhotos} fotos</span>
      </div>
      {sections.map(({ id, title, fields }, i) => {
        const complete = fields.filter(f => normalizeAnswer(f, form.answers[f.id]) !== null).length;
        return <details className="visit-block" id={'visit-' + id} key={id} open={i === 0}>
          <summary>
            <span className="visit-index">{String(i + 1).padStart(2, '0')}</span>
            <strong>{title}</strong>
            <span className="visit-count">{complete === fields.length && <i className="bi bi-check-circle-fill" />} {complete}/{fields.length}</span>
            <i className="bi bi-chevron-down" />
          </summary>
          <div className="visit-grid">
            {fields.map(field => <Question key={field.id} field={field} value={form.answers[field.id]}
              change={value => change({ ...form, answers: { ...form.answers, [field.id]: value } })}
              photos={photos} ask={setQuestion} unlink={unlink} />)}
          </div>
          {sections[i + 1] && <button className="visit-next" type="button" onClick={() => jump(sections[i + 1].id)}>
            Siguiente · {sections[i + 1].title} <i className="bi bi-arrow-down" /></button>}
        </details>;
      })}
      <h2>Cierre de la visita</h2>
      <label>Observaciones y adecuaciones (opcional)
        <textarea className="form-control" rows="3" maxLength={2000} value={form.notes}
          onChange={e => setForm({ ...form, notes: e.target.value })} />
      </label>
      <p className="my-3" role="status">{photos.length} de {maxPhotos} fotos
        {unanswered.length > 0 && <> · <button className="visit-text-link" type="button"
          onClick={() => focusAnswer(unanswered[0].id)}>Completar respuestas ({unanswered.length})</button></>}
      </p>
      {checks.length > 0 && <details className="visit-checks mb-3">
        <summary>Revisar antes de cotizar ({checks.length})</summary>
        <ul>{checks.map(item => <li key={item.id}>
          <button type="button" className="visit-text-link" onClick={() => focusAnswer(item.id)}>
            {item.label} · {item.value}
          </button></li>)}</ul>
      </details>}
      {noPhoto.length > 0 && <details className="visit-checks visit-optional mb-3">
        <summary>Fotos sugeridas sin adjuntar ({noPhoto.length})</summary>
        <p>Solo adjunta las que aporten información y puedas obtener de forma segura.</p>
        <ul>{noPhoto.map(field => <li key={field.id}>
          <button type="button" className="visit-text-link" onClick={() => setQuestion(field)}>
            <i className="bi bi-camera" /> {labels.get(field.id)}
          </button></li>)}</ul>
      </details>}
      {error && <p className="alert alert-danger" role="alert">{error}</p>}
      <div className="d-flex flex-wrap gap-2">
        <button className="btn btn-dark" type="submit">{busy ? 'Guardando visita…' : 'Guardar visita'}</button>
        <button className="btn btn-outline-dark" type="button" onClick={close}>Cancelar</button>
      </div>
    </fieldset>
    {question && <PhotoPicker question={question} photos={photos} labels={labels}
      update={items => { setPhotos(items); setError(''); }} close={() => setQuestion(null)} />}
  </form>;
}
