import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { HistorialCambios } from '../components/Registro';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { usePerfil } from '../lib/sesion';
import { DIAS_C, fechaNumerica, hoyISO } from '../lib/fechas';
import { confirmarSalida, useCambiosPendientes } from '../lib/cambiosPendientes';
import {
  alumnosDe, hora, iniciales, useDatosGrupos, type DatosGrupos, type EstadoAlumno
} from '../lib/grupos';
import { IconoAnterior, IconoQuitar } from '../components/Iconos';

type Form = {
  nombre: string; apellidos: string; fecha_nacimiento: string; nivel_id: string; estado: EstadoAlumno;
  tutor: string; telefono: string; email: string; contacto_emergencia: string; autoriza_imagen: boolean;
  observaciones: string; grupos: string[];
};
const VACIO: Form = {
  nombre: '', apellidos: '', fecha_nacimiento: '', nivel_id: '', estado: 'activo', tutor: '', telefono: '', email: '',
  contacto_emergencia: '', autoriza_imagen: false, observaciones: '', grupos: []
};
const ESTADOS: [EstadoAlumno, string][] = [['activo', 'Activo'], ['espera', 'Lista de espera'], ['baja', 'Baja']];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normal = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

function edad(nacimiento: string): number | null {
  if (!nacimiento) return null;
  const [y, m, d] = nacimiento.split('-').map(Number), [hy, hm, hd] = hoyISO().split('-').map(Number);
  return hy - y - (hm < m || (hm === m && hd < d) ? 1 : 0);
}

export default function FichaAlumno() {
  const { id: param } = useParams();
  const nuevo = param === 'nuevo';
  const perfil = usePerfil();
  const navegar = useNavigate();
  const { datos, error: errorDatos, recargar: recargarDatos } = useDatosGrupos();
  const [guardado, setGuardado] = useState<Form | null>(nuevo ? VACIO : null);
  const [ejemplo, setEjemplo] = useState(false);
  const [noExiste, setNoExiste] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [pestana, setPestana] = useState<'seguimiento' | 'datos'>(nuevo || perfil.gestiona_alumnos ? 'datos' : 'seguimiento');

  const cargar = useCallback(async () => {
    if (nuevo || !param) return;
    if (!/^[0-9a-f-]{36}$/i.test(param)) { setNoExiste(true); return; }
    setErrorCarga(null);
    const [a, ag] = await Promise.all([
      supabase!.from('alumnos').select('*').eq('id', param).maybeSingle(),
      supabase!.from('alumno_grupo').select('grupo_id').eq('alumno_id', param)
    ]);
    if (a.error || ag.error) { setErrorCarga(mensajeErrorBD(a.error ?? ag.error)); return; }
    if (!a.data) { setNoExiste(true); return; }
    const x = a.data;
    setEjemplo(x.ejemplo === true);
    setGuardado({
      nombre: x.nombre, apellidos: x.apellidos ?? '', fecha_nacimiento: x.fecha_nacimiento ?? '', nivel_id: x.nivel_id ?? '',
      estado: x.estado, tutor: x.tutor ?? '', telefono: x.telefono ?? '', email: x.email ?? '',
      contacto_emergencia: x.contacto_emergencia ?? '', autoriza_imagen: x.autoriza_imagen === true,
      observaciones: x.observaciones ?? '', grupos: ag.data.map(r => r.grupo_id).sort()
    });
  }, [nuevo, param]);
  useEffect(() => { cargar(); }, [cargar]);

  const volver = (
    <Link to="/alumnos" className="volver" onClick={e => { if (!confirmarSalida()) e.preventDefault(); }}>
      <IconoAnterior /> Alumnos
    </Link>
  );

  if (noExiste) return <div className="vista">{volver}<div className="empty"><b>Este alumno ya no existe</b>Puede que se haya eliminado.</div></div>;
  if (errorCarga || errorDatos) return (
    <div className="vista">{volver}
      <p className="error" role="alert">{errorCarga ?? errorDatos}</p>
      <button className="btn sm ghost" onClick={() => { cargar(); recargarDatos(); }}>Reintentar</button>
    </div>
  );
  if (!guardado || !datos) return <div className="vista">{volver}<p className="muted">Cargando ficha…</p></div>;

  const n = datos.niveles.find(x => x.id === guardado.nivel_id);
  const e = edad(guardado.fecha_nacimiento);
  const recargarTodo = async () => { await Promise.all([cargar(), recargarDatos()]); };

  return (
    <div className="vista">
      {volver}
      <header className="ficha-cab">
        <span className="avatar grande" style={{ ['--lv' as string]: n?.color } as CSSProperties}>{nuevo ? '+' : iniciales(guardado)}</span>
        <div>
          <h2>{nuevo ? 'Nuevo alumno' : `${guardado.nombre} ${guardado.apellidos}`.trim()}</h2>
          {!nuevo && <div className="etiquetas">
            <span className="sm muted">{n?.nombre ?? 'Sin nivel'}{e !== null ? ` · ${e} años` : ''}</span>
            {guardado.estado !== 'activo' && <span className="pill warn">{guardado.estado === 'espera' ? 'Lista de espera' : 'Baja'}</span>}
            {ejemplo && <span className="pill mute">Ejemplo</span>}
          </div>}
        </div>
      </header>

      {!nuevo && (
        <div className="tabs2" role="group" aria-label="Apartado de la ficha">
          <button aria-pressed={pestana === 'seguimiento'} onClick={() => confirmarSalida() && setPestana('seguimiento')}>Seguimiento</button>
          <button aria-pressed={pestana === 'datos'} onClick={() => setPestana('datos')}>Datos y familia</button>
        </div>
      )}

      {pestana === 'datos' || nuevo
        ? <DatosAlumno key={param} id={nuevo ? null : param!} guardado={guardado} datos={datos}
            onGuardado={async nuevoId => {
              if (nuevo) { await recargarDatos(); navegar(`/alumnos/${nuevoId}`, { replace: true }); }
              else await recargarTodo();
            }}
            onEliminado={() => navegar('/alumnos', { replace: true })} />
        : <Seguimiento alumnoId={param!} datos={datos} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Datos y familia                                                     */
/* ------------------------------------------------------------------ */
function DatosAlumno({ id, guardado, datos, onGuardado, onEliminado }: {
  id: string | null; guardado: Form; datos: DatosGrupos;
  onGuardado: (id: string) => Promise<void>; onEliminado: () => void;
}) {
  const perfil = usePerfil();
  const esAdmin = perfil.rol === 'admin';
  const editable = perfil.gestiona_alumnos;
  const [form, setForm] = useState<Form>(guardado);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  useEffect(() => { setForm(guardado); }, [guardado]);

  const hayCambios = editable && JSON.stringify(form) !== JSON.stringify(guardado);
  useCambiosPendientes('ficha', hayCambios);
  const cambiar = (c: Partial<Form>) => { setForm(f => ({ ...f, ...c })); setMensaje(null); };
  const nivel = (nid: string | null) => datos.niveles.find(x => x.id === nid);

  const alternarGrupo = (gid: string, marcar: boolean) =>
    cambiar({ grupos: marcar ? [...form.grupos, gid].sort() : form.grupos.filter(x => x !== gid) });

  const guardar = async () => {
    const f = { ...form, nombre: form.nombre.trim(), apellidos: form.apellidos.trim(), email: form.email.trim().toLowerCase() };
    if (!f.nombre) return setMensaje({ ok: false, texto: 'Escribe el nombre del alumno.' });
    if (f.email && !EMAIL.test(f.email)) return setMensaje({ ok: false, texto: 'El email no es válido.' });
    if (f.fecha_nacimiento && f.fecha_nacimiento > hoyISO()) return setMensaje({ ok: false, texto: 'La fecha de nacimiento no puede ser posterior a hoy.' });
    const anadidos = f.grupos.filter(g => !guardado.grupos.includes(g));
    const quitados = guardado.grupos.filter(g => !f.grupos.includes(g));
    if (quitados.length && !esAdmin) return setMensaje({ ok: false, texto: 'Solo el administrador puede sacar a un alumno de un grupo.' });
    if (f.estado === 'activo') {
      const lleno = datos.grupos.find(g => anadidos.includes(g.id) && alumnosDe(datos, g.id).activos.filter(a => a.id !== id).length >= g.aforo);
      if (lleno) return setMensaje({ ok: false, texto: `El grupo del ${DIAS_C[lleno.dia_semana]} ${hora(lleno.hora_inicio)} está completo.` });
    }
    if (!id) {
      const igual = datos.alumnos.find(a => normal(`${a.nombre} ${a.apellidos}`) === normal(`${f.nombre} ${f.apellidos}`));
      if (igual && !window.confirm(`Ya hay un alumno llamado ${igual.nombre} ${igual.apellidos}. ¿Dar de alta otro con el mismo nombre?`)) return;
    }
    setOcupado(true); setMensaje(null);
    const fila = {
      nombre: f.nombre, apellidos: f.apellidos, fecha_nacimiento: f.fecha_nacimiento || null, nivel_id: f.nivel_id || null,
      estado: f.estado, tutor: f.tutor.trim(), telefono: f.telefono.trim(), email: f.email,
      contacto_emergencia: f.contacto_emergencia.trim(), autoriza_imagen: f.autoriza_imagen, observaciones: f.observaciones.trim()
    };
    const alumnoId = id ?? crypto.randomUUID();
    const r1 = id ? await supabase!.from('alumnos').update(fila).eq('id', id) : await supabase!.from('alumnos').insert({ id: alumnoId, ...fila });
    let error = r1.error;
    if (!error && quitados.length) error = (await supabase!.from('alumno_grupo').delete().eq('alumno_id', alumnoId).in('grupo_id', quitados)).error;
    if (!error && anadidos.length) error = (await supabase!.from('alumno_grupo').insert(anadidos.map(g => ({ alumno_id: alumnoId, grupo_id: g })))).error;
    setOcupado(false);
    if (error) { setMensaje({ ok: false, texto: mensajeErrorBD(error) }); if (!id && !r1.error) await onGuardado(alumnoId); return; }
    setMensaje({ ok: true, texto: id ? 'Cambios guardados.' : 'Alumno dado de alta.' });
    await onGuardado(alumnoId);
  };

  const eliminar = async () => {
    if (!id) return;
    if (!window.confirm(`Se eliminará la ficha de ${guardado.nombre} ${guardado.apellidos} con su asistencia y sus notas técnicas. ` +
      'Si deja la escuela, es mejor cambiar su estado a «Baja» para conservar su historial. ¿Eliminar de todas formas?')) return;
    setOcupado(true);
    const { error } = await supabase!.from('alumnos').delete().eq('id', id);
    setOcupado(false);
    if (error) return setMensaje({ ok: false, texto: mensajeErrorBD(error) });
    onEliminado();
  };

  // Vista de solo lectura para los profesores sin permiso de edición
  if (!editable) {
    const gs = datos.grupos.filter(g => guardado.grupos.includes(g.id));
    return (
      <section className="card">
        <dl className="datos">
          <dt>Nacimiento</dt><dd>{guardado.fecha_nacimiento ? fechaNumerica(guardado.fecha_nacimiento) : '—'}</dd>
          <dt>Nivel</dt><dd>{nivel(guardado.nivel_id)?.nombre ?? 'Sin nivel'}</dd>
          <dt>Grupos</dt><dd>{gs.length ? gs.map(g => `${DIAS_C[g.dia_semana]} ${hora(g.hora_inicio)}`).join(', ') : 'Sin grupo'}</dd>
          <dt>Tutor/a</dt><dd>{guardado.tutor || '—'}</dd>
          <dt>Teléfono</dt><dd>{guardado.telefono ? <a href={`tel:${guardado.telefono.replace(/\s/g, '')}`}>{guardado.telefono}</a> : '—'}</dd>
          <dt>Email</dt><dd>{guardado.email ? <a href={`mailto:${guardado.email}`}>{guardado.email}</a> : '—'}</dd>
          <dt>Emergencia</dt><dd>{guardado.contacto_emergencia || '—'}</dd>
          <dt>Imagen</dt><dd>{guardado.autoriza_imagen ? 'Autoriza fotos y vídeos' : 'No autoriza fotos ni vídeos'}</dd>
          <dt>Observaciones</dt><dd className="pre">{guardado.observaciones || '—'}</dd>
        </dl>
      </section>
    );
  }

  return (
    <>
      <section className="card form-alumno" aria-label="Datos del alumno">
        <h3>Alumno</h3>
        <label className="fld"><span>Nombre *</span>
          <input className="inp" value={form.nombre} maxLength={60} autoComplete="off" onChange={e => cambiar({ nombre: e.target.value })} /></label>
        <label className="fld"><span>Apellidos</span>
          <input className="inp" value={form.apellidos} maxLength={80} autoComplete="off" onChange={e => cambiar({ apellidos: e.target.value })} /></label>
        <div className="fechas">
          <label className="fld"><span>Fecha de nacimiento</span>
            <input className="inp" type="date" value={form.fecha_nacimiento} max={hoyISO()} onChange={e => cambiar({ fecha_nacimiento: e.target.value })} /></label>
          <label className="fld"><span>Nivel</span>
            <select className="inp" value={form.nivel_id} onChange={e => cambiar({ nivel_id: e.target.value })}>
              <option value="">Sin nivel</option>
              {datos.niveles.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
            </select></label>
        </div>
        <div className="fld"><span>Estado</span>
          <div className="seg" role="group" aria-label="Estado del alumno">
            {ESTADOS.map(([v, l]) => <button key={v} type="button" className="segbtn" aria-pressed={form.estado === v} onClick={() => cambiar({ estado: v })}>{l}</button>)}
          </div></div>
      </section>

      <section className="card" aria-label="Grupos del alumno">
        <h3>Grupos</h3>
        {!datos.grupos.length ? <p>Todavía no hay grupos creados.</p> : (
          <div className="casillas">
            {datos.grupos.map(g => {
              const marcado = form.grupos.includes(g.id);
              const estaba = guardado.grupos.includes(g.id);
              const ocupados = alumnosDe(datos, g.id).activos.filter(a => a.id !== id).length;
              const lleno = !marcado && ocupados >= g.aforo && form.estado === 'activo';
              const bloqueado = lleno || (estaba && marcado && !esAdmin);
              const gn = nivel(g.nivel_id);
              return (
                <label key={g.id} className={`casilla${bloqueado ? ' bloqueada' : ''}`} style={{ ['--lv' as string]: gn?.color } as CSSProperties}>
                  <input type="checkbox" checked={marcado} disabled={bloqueado} onChange={e => alternarGrupo(g.id, e.target.checked)} />
                  <span><b>{DIAS_C[g.dia_semana]} {hora(g.hora_inicio)}–{hora(g.hora_fin)}</b> · {gn?.nombre ?? 'Sin nivel'}</span>
                  <span className="num sm muted">{lleno ? 'Completo' : `${ocupados + (marcado && form.estado === 'activo' ? 1 : 0)}/${g.aforo}`}</span>
                </label>
              );
            })}
          </div>
        )}
        {!esAdmin && guardado.grupos.length > 0 && <p className="sm">Para sacar a un alumno de un grupo, habla con el administrador.</p>}
      </section>

      <section className="card form-alumno" aria-label="Familia">
        <h3>Familia y contacto</h3>
        <label className="fld"><span>Tutor/a</span>
          <input className="inp" value={form.tutor} maxLength={80} autoComplete="off" onChange={e => cambiar({ tutor: e.target.value })} /></label>
        <div className="fechas">
          <label className="fld"><span>Teléfono</span>
            <input className="inp" type="tel" inputMode="tel" value={form.telefono} maxLength={30} autoComplete="off" onChange={e => cambiar({ telefono: e.target.value })} /></label>
          <label className="fld"><span>Email</span>
            <input className="inp" type="email" inputMode="email" value={form.email} maxLength={120} autoComplete="off" onChange={e => cambiar({ email: e.target.value })} /></label>
        </div>
        <label className="fld"><span>Contacto de emergencia (nombre y teléfono)</span>
          <input className="inp" value={form.contacto_emergencia} maxLength={120} autoComplete="off" onChange={e => cambiar({ contacto_emergencia: e.target.value })} /></label>
        <div className="fld"><span>Autorización de imagen (fotos y vídeos)</span>
          <div className="seg" role="group" aria-label="Autorización de imagen">
            <button type="button" className="segbtn" aria-pressed={form.autoriza_imagen} onClick={() => cambiar({ autoriza_imagen: true })}>Autoriza</button>
            <button type="button" className="segbtn" aria-pressed={!form.autoriza_imagen} onClick={() => cambiar({ autoriza_imagen: false })}>No autoriza</button>
          </div></div>
        <label className="fld"><span>Observaciones para las clases</span>
          <textarea className="inp" rows={3} value={form.observaciones} maxLength={500} onChange={e => cambiar({ observaciones: e.target.value })} />
          <span className="ayuda-campo">Solo lo necesario para las clases. No anotes datos médicos detallados.</span></label>
      </section>

      {mensaje && <p className={mensaje.ok ? 'ok-msg' : 'error'} role="status">{mensaje.texto}</p>}
      {(hayCambios || !id) && (
        <div className="pie-ficha">
          <button className="btn" onClick={guardar} disabled={ocupado}>{ocupado ? 'Guardando…' : id ? 'Guardar cambios' : 'Dar de alta'}</button>
          {id && <button className="btn ghost" onClick={() => { setForm(guardado); setMensaje(null); }} disabled={ocupado}>Descartar</button>}
        </div>
      )}
      {esAdmin && id && <button className="btn sm peligro" onClick={eliminar} disabled={ocupado}>Eliminar alumno</button>}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Seguimiento: asistencia y notas técnicas                             */
/* ------------------------------------------------------------------ */
type Nota = { id: string; area: string; texto: string; fecha: string; profesor_id: string | null };
type Marca = { marca: 'P' | 'F' | 'J'; fecha: string };
const MARCAS = { P: 'Presente', F: 'Falta', J: 'Falta justificada' };

function Seguimiento({ alumnoId, datos }: { alumnoId: string; datos: DatosGrupos }) {
  const perfil = usePerfil();
  const [notas, setNotas] = useState<Nota[] | null>(null);
  const [areas, setAreas] = useState<string[]>([]);
  const [marcas, setMarcas] = useState<Marca[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  const [area, setArea] = useState('');
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  useCambiosPendientes('nota', texto.trim().length > 0);

  const cargar = useCallback(async () => {
    setError(null);
    const [n, a, s] = await Promise.all([
      supabase!.from('notas_tecnicas').select('id, area, texto, fecha, profesor_id').eq('alumno_id', alumnoId)
        .order('fecha', { ascending: false }).order('creada', { ascending: false }),
      supabase!.from('areas_notas').select('nombre').order('orden'),
      supabase!.from('asistencias').select('marca, sesiones(fecha, cancelada)').eq('alumno_id', alumnoId)
    ]);
    const fallo = [n, a, s].find(r => r.error);
    if (fallo) { setError(mensajeErrorBD(fallo.error)); return; }
    setNotas(n.data as Nota[]);
    const nombres = (a.data as { nombre: string }[]).map(x => x.nombre);
    setAreas(nombres);
    setArea(x => x || nombres[0] || '');
    type FilaAsistencia = { marca: Marca['marca']; sesiones: { fecha: string; cancelada: boolean } | null };
    setMarcas((s.data as unknown as FilaAsistencia[])
      .filter(r => r.sesiones && !r.sesiones.cancelada)
      .map(r => ({ marca: r.marca, fecha: r.sesiones!.fecha }))
      .sort((x, y) => y.fecha.localeCompare(x.fecha)));
  }, [alumnoId]);
  useEffect(() => { cargar(); }, [cargar]);

  if (error) return <><p className="error" role="alert">{error}</p><button className="btn sm ghost" onClick={cargar}>Reintentar</button></>;
  if (!notas) return <p className="muted">Cargando seguimiento…</p>;

  const cuenta = (m: Marca['marca']) => marcas.filter(x => x.marca === m).length;
  const pct = marcas.length ? Math.round((cuenta('P') / marcas.length) * 100) : null;
  const profe = (pid: string | null) => datos.profesores.find(p => p.id === pid)?.nombre ?? 'Profesor';
  const todasAreas = [...areas, ...new Set(notas.map(x => x.area).filter(x => !areas.includes(x)))];

  const guardarNota = async () => {
    if (!area || !texto.trim()) return setAviso({ ok: false, texto: 'Elige el área y escribe la nota.' });
    setOcupado(true); setAviso(null);
    const { error } = await supabase!.from('notas_tecnicas').insert({ alumno_id: alumnoId, area, texto: texto.trim() });
    setOcupado(false);
    if (error) return setAviso({ ok: false, texto: mensajeErrorBD(error) });
    setTexto(''); setAviso({ ok: true, texto: 'Nota guardada.' });
    await cargar();
  };
  const borrarNota = async (nota: Nota) => {
    if (!window.confirm('¿Borrar esta nota técnica?')) return;
    const { error } = await supabase!.from('notas_tecnicas').delete().eq('id', nota.id);
    if (error) return setAviso({ ok: false, texto: mensajeErrorBD(error) });
    await cargar();
  };

  return (
    <>
      <section className="card" aria-label="Asistencia">
        <h3>Asistencia</h3>
        {!marcas.length ? <p>Todavía no hay clases registradas. Se rellenará con el pase de lista.</p> : <>
          <div className="kpis tres">
            <div className="kpi"><b>{pct}%</b><span>asistencia</span></div>
            <div className="kpi"><b>{marcas.length}</b><span>clases registradas</span></div>
            <div className="kpi"><b>{cuenta('F')}</b><span>faltas sin justificar</span></div>
          </div>
          <div className="historial" aria-label="Últimas clases, de la más reciente a la más antigua">
            {marcas.slice(0, 20).map((m, i) => <span key={i} className={`marca ${m.marca}`} title={`${fechaNumerica(m.fecha)} · ${MARCAS[m.marca]}`}>{m.marca}</span>)}
          </div>
        </>}
      </section>

      <section className="card" aria-label="Evaluación del trimestre">
        <h3>Evaluación del trimestre</h3>
        <p>Las evaluaciones y los informes para las familias llegarán en la Fase 2.</p>
      </section>

      <section className="card" aria-label="Notas técnicas">
        <h3>Notas técnicas</h3>
        <div className="nota-nueva">
          <select className="inp" value={area} onChange={e => setArea(e.target.value)} aria-label="Área de la nota">
            {areas.map(x => <option key={x} value={x}>{x}</option>)}
          </select>
          <textarea className="inp" rows={2} value={texto} maxLength={1000} placeholder="Escribe una nota técnica…" aria-label="Texto de la nota"
            onChange={e => { setTexto(e.target.value); setAviso(null); }} />
          <button className="btn sm" onClick={guardarNota} disabled={ocupado || !texto.trim()}>{ocupado ? 'Guardando…' : 'Guardar nota'}</button>
        </div>
        {aviso && <p className={aviso.ok ? 'ok-msg' : 'error'} role="status">{aviso.texto}</p>}
        {todasAreas.map(ar => {
          const deArea = notas.filter(x => x.area === ar);
          const abierta = abiertas.has(ar);
          return (
            <div className="area-notas" key={ar}>
              <div className="sec-t"><h2>{ar}</h2><span>{deArea.length ? `${deArea.length} ${deArea.length === 1 ? 'nota' : 'notas'}` : 'Sin notas'}</span></div>
              {(abierta ? deArea : deArea.slice(0, 3)).map(x => (
                <div className="nota" key={x.id}>
                  <div className="nota-txt"><p className="pre">{x.texto}</p><span className="sm muted">{fechaNumerica(x.fecha)} · {profe(x.profesor_id)}</span></div>
                  {(perfil.rol === 'admin' || x.profesor_id === perfil.id) &&
                    <button className="mini quitar" onClick={() => borrarNota(x)} aria-label="Borrar nota"><IconoQuitar /></button>}
                </div>
              ))}
              {deArea.length > 3 && (
                <button className="enlace" onClick={() => setAbiertas(s => { const c = new Set(s); if (abierta) c.delete(ar); else c.add(ar); return c; })}>
                  {abierta ? 'Ver menos' : `Ver todas (${deArea.length})`}
                </button>
              )}
            </div>
          );
        })}
      </section>
      {perfil.rol === 'admin' && <HistorialCambios titulo="Historial de cambios" consulta={{ alumnoId }} vacio="Todavía no hay cambios registrados de este alumno." />}
    </>
  );
}
