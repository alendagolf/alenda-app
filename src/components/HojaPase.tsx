import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD, type ErrorBD } from '../lib/errores';
import { DIAS, fechaLarga, hoyISO } from '../lib/fechas';
import { confirmarSalida, useCambiosPendientes } from '../lib/cambiosPendientes';
import { MARCAS, ORDEN_MARCAS, type Marca, type Sesion } from '../lib/asistencia';
import { alumnosDe, coloresGrupo, hora, nombreAlumno, ordenAlumnos, profesorDe, type AlumnoBreve, type DatosGrupos, type Grupo } from '../lib/grupos';
import { IconoLapiz, IconoQuitar } from './Iconos';
import { ClaseDeLaSemana } from './FichaVista';
import NombreGrupo from './NombreGrupo';
import { HistorialCambios } from './Registro';
import { momento } from '../lib/registro';
import { usePerfil } from '../lib/sesion';
import type { ClaseSemana } from '../lib/programacion';

const ESTADO: Record<string, string> = { espera: 'Lista de espera', baja: 'Baja' };

/** Hoja inferior para pasar lista a un grupo en una fecha. Cualquier profesor del equipo puede pasar lista. */
export default function HojaPase({ datos, grupo, fecha, sesion, areas, clase, profesorId, onCerrar, onGuardado }: {
  datos: DatosGrupos; grupo: Grupo; fecha: string; sesion: Sesion | null; areas: string[]; clase: ClaseSemana | null;
  profesorId?: { id: string | null; delCuadrante: boolean };   // profesor del cuadrante publicado (si lo hay)
  onCerrar: () => void; onGuardado: (texto: string) => Promise<void>;
}) {
  const editable = fecha <= hoyISO();
  const guardadas = sesion?.marcas ?? {};
  const [marcas, setMarcas] = useState<Record<string, Marca | undefined>>(() => ({ ...guardadas }));
  const [cancelada, setCancelada] = useState(sesion?.cancelada ?? false);
  const [nota, setNota] = useState(sesion?.nota ?? '');
  const [notaAbierta, setNotaAbierta] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);

  // Alumnos activos del grupo y, además, los que ya tienen marca en este pase (por ejemplo, dados de baja después)
  const activos = alumnosDe(datos, grupo.id).activos;
  const conMarca = datos.alumnos.filter(a => guardadas[a.id] && !activos.includes(a));
  const alumnos = [...activos, ...conMarca].sort(ordenAlumnos);

  const original = JSON.stringify({ m: Object.fromEntries(Object.entries(guardadas).sort()), c: sesion?.cancelada ?? false, n: sesion?.nota ?? '' });
  const actual = JSON.stringify({ m: Object.fromEntries(Object.entries(marcas).filter(([, v]) => v).sort()), c: cancelada, n: nota.trim() });
  const hayCambios = editable && original !== actual;
  useCambiosPendientes('pase', hayCambios);

  // Pregunta si quedan marcas o una nota técnica sin guardar
  const cerrar = () => { if (confirmarSalida()) onCerrar(); };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const sinMarcar = alumnos.filter(a => !marcas[a.id]);
  const cuenta = (m: Marca) => alumnos.filter(a => marcas[a.id] === m).length;
  const marcar = (id: string, m: Marca) => { setMarcas(x => ({ ...x, [id]: x[id] === m ? undefined : m })); setMensaje(null); };
  const restoPresentes = () => { setMarcas(x => { const c = { ...x }; sinMarcar.forEach(a => { c[a.id] = 'P'; }); return c; }); setMensaje(null); };

  const etiqueta = `${DIAS[grupo.dia_semana]} ${hora(grupo.hora_inicio)}`;
  const guardar = async () => {
    if (!cancelada && sinMarcar.length && !window.confirm(
      `${sinMarcar.length === 1 ? 'Queda 1 alumno' : `Quedan ${sinMarcar.length} alumnos`} sin marcar. ¿Guardar el pase de lista igualmente?`)) return;
    setOcupado(true); setMensaje(null);
    const fallo = (e: ErrorBD) => { setOcupado(false); setMensaje({ ok: false, texto: mensajeErrorBD(e) }); };
    // Una sola sesión por grupo y día: si ya existe (otro profesor pasó lista), se actualiza
    const s = await supabase!.from('sesiones')
      .upsert({ fecha, grupo_id: grupo.id, cancelada, nota: nota.trim() }, { onConflict: 'fecha,grupo_id' })
      .select('id').single();
    if (s.error) return fallo(s.error);
    const sesionId = (s.data as { id: string }).id;
    const filas = alumnos.filter(a => marcas[a.id]).map(a => ({ sesion_id: sesionId, alumno_id: a.id, marca: marcas[a.id] }));
    if (filas.length) {
      const { error } = await supabase!.from('asistencias').upsert(filas, { onConflict: 'sesion_id,alumno_id' });
      if (error) return fallo(error);
    }
    const quitadas = Object.keys(guardadas).filter(id => !marcas[id]);
    if (quitadas.length) {
      const { error } = await supabase!.from('asistencias').delete().eq('sesion_id', sesionId).in('alumno_id', quitadas);
      if (error) return fallo(error);
    }
    await onGuardado(cancelada ? `Clase del ${etiqueta.toLowerCase()} marcada como cancelada.` : `Pase de lista del ${etiqueta.toLowerCase()} guardado.`);
  };

  const idProfe = profesorId ? profesorId.id : profesorDe(datos, grupo, fecha);
  const profe = datos.profesores.find(p => p.id === idProfe);
  const esAdmin = usePerfil().rol === 'admin';
  const firma = sesion?.registrada_por ? datos.profesores.find(p => p.id === sesion.registrada_por)?.nombre : null;

  return (
    <div className="hoja-fondo" onClick={e => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="pase-titulo" style={coloresGrupo(datos, grupo) as CSSProperties}>
        <div className="hoja-cab">
          <div>
            <div className="antetitulo">Pase de lista</div>
            <h2 id="pase-titulo">{hora(grupo.hora_inicio)}–{hora(grupo.hora_fin)} · <NombreGrupo d={datos} g={grupo} /></h2>
            <div className="sm muted"><span className="primera-mayus">{fechaLarga(fecha)}</span> · {profe ? profe.nombre : profesorId?.delCuadrante ? 'Falta profesor en el cuadrante' : 'Sin profesor fijo (rotación)'}</div>
            {firma && <div className="sm muted">Último guardado: {firma}{sesion?.actualizada ? `, ${momento(sesion.actualizada)}` : ''}</div>}
          </div>
          <button className="iconbtn" onClick={cerrar} aria-label="Cerrar"><IconoQuitar /></button>
        </div>

        <div className="hoja-cuerpo">
          {!editable && <p className="banner"><b>Día futuro.</b> Se podrá pasar lista el mismo día de la clase o después.</p>}
          {clase && <ClaseDeLaSemana clase={clase} />}

          {!cancelada && (
            <section className="alumnos-grupo">
              <div className="sec-t">
                <h2>Alumnos</h2>
                <span className="num" aria-live="polite">{alumnos.length - sinMarcar.length}/{alumnos.length} marcados · {cuenta('P')} P · {cuenta('F')} F · {cuenta('J')} J</span>
              </div>
              {!alumnos.length ? <p className="sm muted">Este grupo no tiene alumnos activos.</p> : <>
                {editable && (
                  <button className="btn sm ghost" onClick={restoPresentes} disabled={!sinMarcar.length || ocupado}>
                    {sinMarcar.length === alumnos.length ? 'Marcar a todos como presentes' : 'Marcar el resto como presentes'}
                  </button>
                )}
                <ul className="lista-pase">
                  {alumnos.map(a => (
                    <FilaPase key={a.id} a={a} marca={marcas[a.id]} editable={editable && !ocupado}
                      onMarcar={m => marcar(a.id, m)} notaAbierta={notaAbierta === a.id}
                      onNota={() => setNotaAbierta(x => (x === a.id ? null : a.id))}
                      nota={<NotaRapida alumno={a} areas={areas} onCerrar={() => setNotaAbierta(null)} />} />
                  ))}
                </ul>
                <p className="sm muted leyenda">P presente · F falta · J falta justificada. Toca otra vez una marca para quitarla. El lápiz añade una nota técnica.</p>
              </>}
            </section>
          )}

          {editable && (
            <label className="casilla cancelar-clase">
              <input type="checkbox" checked={cancelada} onChange={e => { setCancelada(e.target.checked); setMensaje(null); }} />
              <span><b>Clase cancelada</b><br /><span className="sm muted">Por lluvia, campo cerrado… No cuenta para la asistencia.</span></span>
            </label>
          )}

          <label className="fld"><span>Nota de la sesión (opcional)</span>
            {editable
              ? <textarea className="inp" rows={2} maxLength={500} value={nota} placeholder={cancelada ? 'Motivo de la cancelación' : 'Qué se ha trabajado, incidencias…'}
                  onChange={e => { setNota(e.target.value); setMensaje(null); }} />
              : <p className="sm">{nota || 'Sin nota.'}</p>}
          </label>

          {mensaje && <p className={mensaje.ok ? 'ok-msg' : 'error'} role="status">{mensaje.texto}</p>}
          {esAdmin && sesion && <HistorialCambios titulo="Cambios de este pase" consulta={{ grupoId: grupo.id, fecha }} comoTarjeta={false} />}
        </div>

        <div className="hoja-pie">
          <button className="btn ghost" onClick={cerrar} disabled={ocupado}>{hayCambios ? 'Cancelar' : 'Cerrar'}</button>
          {editable && (
            <button className="btn" onClick={guardar} disabled={ocupado || (!!sesion && !hayCambios)}>
              {ocupado ? 'Guardando…' : 'Guardar pase'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function FilaPase({ a, marca, editable, onMarcar, notaAbierta, onNota, nota }: {
  a: AlumnoBreve; marca: Marca | undefined; editable: boolean; onMarcar: (m: Marca) => void;
  notaAbierta: boolean; onNota: () => void; nota: ReactNode;
}) {
  const nombre = nombreAlumno(a);
  return (
    <li>
      <div className="fila-pase">
        <span className="pase-nombre">
          <Link to={`/alumnos/${a.id}`} onClick={e => { if (!confirmarSalida()) e.preventDefault(); }}>{nombre}</Link>
          {ESTADO[a.estado] && <span className="pill mute">{ESTADO[a.estado]}</span>}
        </span>
        <span className="pase-marcas" role="group" aria-label={`Asistencia de ${nombre}`}>
          {ORDEN_MARCAS.map(m => (
            <button key={m} className={`pm ${m}`} aria-pressed={marca === m} aria-label={`${MARCAS[m]}: ${nombre}`}
              disabled={!editable} onClick={() => onMarcar(m)}>{m}</button>
          ))}
        </span>
        <button className={`mini lapiz${notaAbierta ? ' activo' : ''}`} onClick={onNota} aria-expanded={notaAbierta}
          aria-label={`Nota técnica para ${nombre}`}><IconoLapiz /></button>
      </div>
      {notaAbierta && nota}
    </li>
  );
}

/** Nota técnica rápida para un alumno desde el pase de lista. Se guarda al momento, aparte del pase. */
function NotaRapida({ alumno, areas, onCerrar }: { alumno: AlumnoBreve; areas: string[]; onCerrar: () => void }) {
  const [area, setArea] = useState(areas[0] ?? '');
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  useCambiosPendientes('nota-rapida', texto.trim().length > 0);

  const guardar = async () => {
    if (!area || !texto.trim()) return setMensaje({ ok: false, texto: 'Elige el área y escribe la nota.' });
    setOcupado(true); setMensaje(null);
    const { error } = await supabase!.from('notas_tecnicas').insert({ alumno_id: alumno.id, area, texto: texto.trim() });
    setOcupado(false);
    if (error) return setMensaje({ ok: false, texto: mensajeErrorBD(error) });
    setTexto(''); setMensaje({ ok: true, texto: `Nota guardada en la ficha de ${alumno.nombre}.` });
  };

  return (
    <div className="nota-rapida">
      <select className="inp" value={area} onChange={e => setArea(e.target.value)} aria-label={`Área de la nota de ${alumno.nombre}`}>
        {areas.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
      <textarea className="inp" rows={2} maxLength={1000} value={texto} autoFocus placeholder={`Nota técnica para ${alumno.nombre}…`}
        aria-label={`Texto de la nota de ${alumno.nombre}`} onChange={e => { setTexto(e.target.value); setMensaje(null); }} />
      {mensaje && <p className={mensaje.ok ? 'ok-msg' : 'error'} role="status">{mensaje.texto}</p>}
      <div className="botones-nota">
        <button className="btn sm ghost" onClick={() => { if (!texto.trim() || window.confirm('¿Descartar la nota sin guardarla?')) onCerrar(); }} disabled={ocupado}>Cerrar</button>
        <button className="btn sm" onClick={guardar} disabled={ocupado || !texto.trim()}>{ocupado ? 'Guardando…' : 'Guardar nota'}</button>
      </div>
    </div>
  );
}
