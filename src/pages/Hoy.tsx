import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { usePerfil } from '../lib/sesion';
import { IconoAnterior, IconoSiguiente, IconoTelefono } from '../components/Iconos';
import { diaSemana, fechaLarga, fechaNumerica, hoyISO, sumarDias } from '../lib/fechas';
import { alumnosDe, coloresGrupo, hora, nombreAlumno, nombreBloque, useDatosGrupos, type DatosGrupos, type Grupo } from '../lib/grupos';
import NombreGrupo, { LeyendaPublico } from '../components/NombreGrupo';
import { leerSesionesDia, type Sesion } from '../lib/asistencia';
import HojaPase from '../components/HojaPase';
import { ContenidoZona } from '../components/FichaVista';
import { claseDeGrupo, useProgramacion, type DatosProgramacion } from '../lib/programacion';
import { esDeRotacion, primerDiaMes, profesorEn, useCuadranteMes, type CuadranteMes } from '../lib/calendario';
import AvisoCuadrante from '../components/AvisoCuadrante';

type Aviso = { alumno_id: string; faltas: number; ultima_clase: string };
type Resumen = { porcentaje_30_dias: number | null };

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Datos que no dependen del día: asistencia de los últimos 30 días, avisos y áreas de las notas. */
function useDatosEscuela() {
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const recargar = useCallback(async () => {
    const [r, a, ar] = await Promise.all([
      supabase!.from('asistencia_resumen').select('porcentaje_30_dias'),
      supabase!.from('asistencia_alumnos').select('alumno_id, faltas, ultima_clase').eq('aviso', true),
      supabase!.from('areas_notas').select('nombre').order('orden')
    ]);
    // Si algo falla (por ejemplo, falta aplicar la migración) la pantalla sigue funcionando sin ese dato
    if (!r.error) setResumen((r.data as Resumen[])[0] ?? null);
    if (!a.error) setAvisos(a.data as Aviso[]);
    if (!ar.error) setAreas((ar.data as { nombre: string }[]).map(x => x.nombre));
  }, []);
  useEffect(() => { recargar(); }, [recargar]);
  return { resumen, avisos, areas, recargar };
}

/** Pases de lista de una fecha. */
function useSesionesDia(fecha: string) {
  const [estado, setEstado] = useState<{ fecha: string; sesiones: Map<string, Sesion> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Evita que la respuesta de un día anterior pise la del día que se está viendo al cambiar de fecha deprisa
  const vista = useRef(fecha);
  const cargar = useCallback(async (f: string) => {
    setError(null);
    const r = await leerSesionesDia(f);
    if (f !== vista.current) return;
    if ('error' in r) { setError(mensajeErrorBD(r.error)); return; }
    setEstado({ fecha: f, sesiones: r.sesiones });
  }, []);
  useEffect(() => { vista.current = fecha; cargar(fecha); }, [fecha, cargar]);
  const sesiones = estado?.fecha === fecha ? estado.sesiones : null;
  return { sesiones, error, recargar: () => cargar(fecha) };
}

export default function Hoy() {
  const perfil = usePerfil();
  const [fecha, setFecha] = useState(hoyISO);
  const hoy = hoyISO();
  const esHoy = fecha === hoy;
  const { datos, error, recargar } = useDatosGrupos();
  const escuela = useDatosEscuela();
  const dia = useSesionesDia(fecha);
  const { programacion } = useProgramacion();   // si falla, «Hoy» sigue funcionando sin el contenido de la semana
  const { cm } = useCuadranteMes(primerDiaMes(fecha));   // cuadrante del mes (si no hay, profesor fijo o de pareja)
  // El equipo solo ve el cuadrante publicado; el administrador ve también la propuesta en borrador, marcada como «Sin publicar»
  const verBorrador = perfil.rol === 'admin';
  const [filtro, setFiltro] = useState<'mios' | 'todos' | null>(null);
  const [pase, setPase] = useState<string | null>(null);   // id del grupo con la hoja abierta
  const [aviso, setAviso] = useState<string | null>(null);

  const cambiarFecha = (f: string) => { setFecha(f); setFiltro(null); setAviso(null); };

  return (
    <div className="vista">
      <div className="datenav">
        <button className="iconbtn" onClick={() => cambiarFecha(sumarDias(fecha, -1))} aria-label="Día anterior"><IconoAnterior /></button>
        <div className="d">
          <b>{fechaLarga(fecha)}</b>
          {esHoy ? (
            <span>Hoy</span>
          ) : (
            <button className="chip" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => cambiarFecha(hoy)}>Volver a hoy</button>
          )}
        </div>
        <button className="iconbtn" onClick={() => cambiarFecha(sumarDias(fecha, 1))} aria-label="Día siguiente"><IconoSiguiente /></button>
      </div>

      {esHoy && <AvisoCuadrante hoy={hoy} admin={perfil.rol === 'admin'} perfilId={perfil.id} />}

      {error ? <>
        <p className="error" role="alert">{error}</p>
        <button className="btn sm ghost" onClick={recargar}>Reintentar</button>
      </> : !datos ? <p className="muted">Cargando…</p> : <>
        <Indicadores d={datos} asistencia={escuela.resumen?.porcentaje_30_dias ?? null} />
        <GruposDelDia d={datos} fecha={fecha} hoy={hoy} sesiones={dia.sesiones} error={dia.error} reintentar={dia.recargar}
          filtro={filtro} setFiltro={setFiltro} perfilId={perfil.id} prog={programacion} cm={cm} verBorrador={verBorrador} onAbrir={g => { setAviso(null); setPase(g.id); }} aviso={aviso} />
        <Avisos d={datos} avisos={escuela.avisos} />
      </>}

      {datos && pase && dia.sesiones && (() => {
        const g = datos.grupos.find(x => x.id === pase);
        if (!g) return null;
        return (
          <HojaPase datos={datos} grupo={g} fecha={fecha} sesion={dia.sesiones.get(g.id) ?? null} areas={escuela.areas}
            clase={claseDeGrupo(programacion, datos, g, fecha)} profesorId={profesorEn(datos, cm, g, fecha, verBorrador)}
            onCerrar={() => setPase(null)}
            onGuardado={async texto => { await Promise.all([dia.recargar(), escuela.recargar()]); setPase(null); setAviso(texto); }} />
        );
      })()}
    </div>
  );
}

function Indicadores({ d, asistencia }: { d: DatosGrupos; asistencia: number | null }) {
  const activos = d.alumnos.filter(a => a.estado === 'activo').length;
  const espera = d.alumnos.filter(a => a.estado === 'espera').length;
  const plazas = d.grupos.reduce((t, g) => t + g.aforo, 0);
  const ocupadas = d.grupos.reduce((t, g) => t + alumnosDe(d, g.id).activos.length, 0);
  return (
    <div className="kpis">
      <div className="kpi"><b className="num">{activos}</b><span>alumnos activos</span></div>
      <div className="kpi"><b className="num">{plazas ? `${Math.round((ocupadas / plazas) * 100)} %` : '—'}</b>
        <span>ocupación de grupos{plazas ? ` (${ocupadas}/${plazas})` : ''}</span></div>
      <div className="kpi"><b className="num">{asistencia === null ? '—' : `${asistencia} %`}</b><span>asistencia últimos 30 días</span></div>
      <div className="kpi"><b className="num">{espera}</b><span>en lista de espera</span></div>
    </div>
  );
}

/** Alumnos activos cuyas dos últimas clases han sido falta sin justificar. */
function Avisos({ d, avisos }: { d: DatosGrupos; avisos: Aviso[] }) {
  const lista = avisos
    .map(x => ({ ...x, a: d.alumnos.find(a => a.id === x.alumno_id && a.estado === 'activo') }))
    .filter(x => x.a)
    .sort((x, y) => y.ultima_clase.localeCompare(x.ultima_clase));
  if (!lista.length) return null;
  return (
    <section className="card avisos" aria-label="Avisos de asistencia">
      <h3>Avisos de asistencia <span className="pill warn">{lista.length}</span></h3>
      <p>Han faltado sin justificar a sus dos últimas clases. Conviene llamar a la familia.</p>
      <ul className="lista-avisos">
        {lista.map(({ a, ultima_clase }) => (
          <li key={a!.id}>
            <Link to={`/alumnos/${a!.id}`} className="aviso-info">
              <b>{nombreAlumno(a!)}</b>
              <span>{a!.tutor ? `${a!.tutor} · ` : ''}última clase {fechaNumerica(ultima_clase)}</span>
            </Link>
            {a!.telefono && (
              <a className="mini llamar" href={`tel:${a!.telefono.replace(/[^\d+]/g, '')}`} aria-label={`Llamar a la familia de ${a!.nombre}: ${a!.telefono}`}>
                <IconoTelefono />
              </a>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function GruposDelDia({ d, fecha, hoy, sesiones, error, reintentar, filtro, setFiltro, perfilId, prog, cm, verBorrador, onAbrir, aviso }: {
  d: DatosGrupos; fecha: string; hoy: string; sesiones: Map<string, Sesion> | null; error: string | null; reintentar: () => void; prog: DatosProgramacion | null;
  cm: CuadranteMes | null; verBorrador: boolean;
  filtro: 'mios' | 'todos' | null; setFiltro: (f: 'mios' | 'todos') => void; perfilId: string; onAbrir: (g: Grupo) => void; aviso: string | null;
}) {
  // Día sin clases según el cuadrante publicado (festivo o cierre)
  const borrador = verBorrador && cm?.cuadrante?.estado === 'borrador';
  const cerrado = (cm?.cuadrante?.estado === 'publicado' || borrador) && !!cm?.cuadrante?.sin_clase.includes(fecha);
  const delDia = cerrado ? [] : d.grupos.filter(g => g.dia_semana === diaSemana(fecha));
  const mios = delDia.filter(g => profesorEn(d, cm, g, fecha, verBorrador).id === perfilId);
  // Si el profesor tiene grupos ese día, ve primero los suyos
  const ver = filtro ?? (mios.length ? 'mios' : 'todos');
  const lista = ver === 'mios' ? mios : delDia;
  const pendientes = fecha <= hoy && sesiones ? lista.filter(g => !sesiones.has(g.id)).length : 0;

  return (
    <section className="vista-cab">
      <div className="sec-t">
        <h2>Grupos del día</h2>
        <span>{plural(lista.length, 'grupo', 'grupos')}{pendientes ? ` · ${pendientes} sin pasar lista` : ''}</span>
      </div>
      {delDia.length > 0 && (
        <div className="tabs2" role="group" aria-label="Qué grupos ver">
          <button aria-pressed={ver === 'mios'} onClick={() => setFiltro('mios')}>Mis grupos <span className="tab-n">{mios.length}</span></button>
          <button aria-pressed={ver === 'todos'} onClick={() => setFiltro('todos')}>Todos <span className="tab-n">{delDia.length}</span></button>
        </div>
      )}
      {borrador && delDia.length > 0 && <p className="nota-borrador sm">El cuadrante de este mes está <b>sin publicar</b>: tú ves la propuesta, pero el equipo todavía no. Publícalo en Calendario → Cuadrante del equipo.</p>}
      {lista.length > 0 && <LeyendaPublico />}
      {aviso && <p className="ok-msg" role="status">{aviso}</p>}
      {error ? <>
        <p className="error" role="alert">{error}</p>
        <button className="btn sm ghost" onClick={reintentar}>Reintentar</button>
      </> : cerrado ? (
        <div className="empty"><b>Día sin clases</b>Así está marcado en el cuadrante del mes (festivo o cierre).</div>
      ) : !delDia.length ? (
        <div className="empty">
          <b>{d.grupos.length ? 'No hay grupos este día' : 'Todavía no hay grupos creados'}</b>
          {d.grupos.length ? 'Usa las flechas para ir a otro día.' : 'Aquí aparecerán los grupos de cada día con su pase de lista.'}
        </div>
      ) : !lista.length ? (
        <div className="empty"><b>No tienes grupos asignados este día</b>Pulsa «Todos» para ver los grupos de la escuela y pasar lista a cualquiera.</div>
      ) : !sesiones ? <p className="muted">Cargando pases de lista…</p> : (
        <div className="lista-grupos">
          {lista.map(g => <TarjetaPase key={g.id} d={d} g={g} fecha={fecha} prog={prog} cm={cm} verBorrador={verBorrador} sesion={sesiones.get(g.id) ?? null} futuro={fecha > hoy} esHoy={fecha === hoy} onAbrir={() => onAbrir(g)} />)}
        </div>
      )}
    </section>
  );
}

function TarjetaPase({ d, g, fecha, prog, cm, verBorrador, sesion, futuro, esHoy, onAbrir }: {
  d: DatosGrupos; g: Grupo; fecha: string; prog: DatosProgramacion | null; cm: CuadranteMes | null; verBorrador: boolean; sesion: Sesion | null; futuro: boolean; esHoy: boolean; onAbrir: () => void;
}) {
  const quien = profesorEn(d, cm, g, fecha, verBorrador);
  const sinPublicar = quien.delCuadrante && cm?.cuadrante?.estado === 'borrador';
  const p = d.profesores.find(x => x.id === quien.id);
  const { activos } = alumnosDe(d, g.id);
  const marcas = sesion ? Object.values(sesion.marcas) : [];
  const presentes = marcas.filter(m => m === 'P').length;
  const sinMarcar = sesion ? activos.filter(a => !sesion.marcas[a.id]).length : 0;
  const clase = claseDeGrupo(prog, d, g, fecha);

  let estado;
  if (sesion?.cancelada) estado = <span className="pill mute">Cancelada</span>;
  else if (sesion) estado = sinMarcar ? <span className="pill warn">{sinMarcar} sin marcar</span> : <span className="pill ok">Lista pasada</span>;
  else if (futuro) estado = <span className="pill mute">Próximamente</span>;
  else estado = <span className="pill warn">{esHoy ? 'Pasar lista' : 'Sin pase'}</span>;

  const detalle = sesion?.cancelada
    ? (sesion.nota || 'Clase cancelada')
    : sesion ? `${presentes} de ${marcas.length} presentes${sesion.nota ? ` · ${sesion.nota}` : ''}`
      : activos.length ? activos.slice(0, 4).map(a => a.nombre).join(', ') + (activos.length > 4 ? ` y ${activos.length - 4} más` : '')
        : 'Sin alumnos apuntados';

  return (
    <button className={`gcard${g.publico ? ' pb' : ''}`} style={coloresGrupo(d, g) as CSSProperties} onClick={onAbrir}
      aria-label={`${hora(g.hora_inicio)} ${nombreBloque(d, g)}: abrir pase de lista`}>
      <div className="t"><b>{hora(g.hora_inicio)}</b><span>{hora(g.hora_fin)}</span></div>
      <div className="m">
        <b><NombreGrupo d={d} g={g} /></b>
        <span>{p ? p.nombre : quien.delCuadrante ? <span className="pill warn">Falta profesor</span> : esDeRotacion(g) ? 'Rotación: pendiente del cuadrante' : 'Sin profesor fijo'}
          {quien.origen === 'sustituto' && <span className="pill mute">Sustitución</span>}
          {sinPublicar && <span className="pill warn">Sin publicar</span>}
          {g.pareja_id && !quien.delCuadrante && <span className="pill mute">Rotación semanal</span>}
          {p && !p.activo && <span className="pill warn">Profesor de baja</span>}</span>
        {clase && !sesion?.cancelada && <ContenidoZona clase={clase} />}
        <div className="names">{detalle}</div>
      </div>
      <div className="r">
        {estado}
        <span className="sm muted num">{activos.length}/{g.aforo}</span>
      </div>
    </button>
  );
}
