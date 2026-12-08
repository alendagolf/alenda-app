import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { DIAS, hoyISO, sumarDias } from '../lib/fechas';
import { usePerfil } from '../lib/sesion';
import { useEscuela } from '../lib/escuela';
import { confirmarSalida, useCambiosPendientes } from '../lib/cambiosPendientes';
import {
  PUBLICOS, alumnosDe, coloresGrupo, companeroDe, etiquetaGrupo, hora, nombreAlumno, nombreBloque, ordenAlumnos, profesorDe, seSolapan,
  type DatosGrupos, type Grupo, type Publico
} from '../lib/grupos';
import NombreGrupo from './NombreGrupo';
import { IconoQuitar } from './Iconos';

type Form = { dia: string; inicio: string; fin: string; nivel_id: string; publico: Publico | ''; profesor_id: string; aforo: string };

const ESTADO: Record<string, string> = { espera: 'Lista de espera', baja: 'Baja' };

/** Hoja inferior para ver, crear o editar un grupo y apuntar a sus alumnos. */
export default function HojaGrupo({ datos, grupoId, diaInicial, onCerrar, onCambiado }: {
  datos: DatosGrupos; grupoId: string | null; diaInicial: number;
  onCerrar: () => void; onCambiado: () => Promise<void>;
}) {
  const perfil = usePerfil();
  const { escuela } = useEscuela();
  const esAdmin = perfil.rol === 'admin';
  const [id, setId] = useState(grupoId);
  const grupo = id ? datos.grupos.find(g => g.id === id) ?? null : null;

  const desdeGrupo = (g: Grupo | null): Form => g
    ? { dia: String(g.dia_semana), inicio: hora(g.hora_inicio), fin: hora(g.hora_fin), nivel_id: g.nivel_id, publico: g.publico ?? '',
        profesor_id: g.profesor_id ?? '', aforo: String(g.aforo) }
    : { dia: String(diaInicial), inicio: diaInicial >= 6 ? '10:00' : '17:00', fin: diaInicial >= 6 ? '11:00' : '18:00',
        nivel_id: datos.niveles[0]?.id ?? '', publico: '', profesor_id: '', aforo: String(escuela.aforo_defecto) };
  const [guardado, setGuardado] = useState<Form>(() => desdeGrupo(grupo));
  const [form, setForm] = useState<Form>(guardado);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const hayCambios = esAdmin && JSON.stringify(form) !== JSON.stringify(guardado);
  useCambiosPendientes('grupo', hayCambios);

  const cerrar = () => { if (!hayCambios || confirmarSalida()) onCerrar(); };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const { lista, activos } = grupo ? alumnosDe(datos, grupo.id) : { lista: [], activos: [] };
  const nivel = (nid: string | null) => datos.niveles.find(n => n.id === nid);
  const profe = (pid: string | null) => datos.profesores.find(p => p.id === pid);
  const cambiar = (c: Partial<Form>) => { setForm(f => ({ ...f, ...c })); setMensaje(null); };

  const guardar = async () => {
    const aforo = Number(form.aforo), dia = Number(form.dia);
    if (!form.inicio || !form.fin) return setMensaje({ ok: false, texto: 'Indica la hora de inicio y de fin.' });
    if (form.fin <= form.inicio) return setMensaje({ ok: false, texto: 'La hora de fin tiene que ser posterior a la de inicio.' });
    if (!form.nivel_id) return setMensaje({ ok: false, texto: 'Elige el nivel del grupo.' });
    if (!form.publico) return setMensaje({ ok: false, texto: 'Indica si el grupo es de niños o de adultos.' });
    if (grupo?.pareja_id && (dia !== grupo.dia_semana || form.inicio !== hora(grupo.hora_inicio) || form.fin !== hora(grupo.hora_fin)))
      return setMensaje({ ok: false, texto: 'Este grupo está en una pareja de rotación: para cambiar el día o la hora, deshaz antes la pareja en Grupos → Horario semanal.' });
    if (!Number.isInteger(aforo) || aforo < 1 || aforo > 40) return setMensaje({ ok: false, texto: 'El aforo tiene que ser un número entre 1 y 40.' });
    if (aforo < activos.length) return setMensaje({ ok: false, texto: `El grupo ya tiene ${activos.length} alumnos activos: el aforo no puede ser menor.` });
    const nuevo = { dia_semana: dia, hora_inicio: form.inicio, hora_fin: form.fin, nivel_id: form.nivel_id, publico: form.publico,
      profesor_id: grupo?.pareja_id ? null : form.profesor_id || null, aforo };
    if (nuevo.profesor_id) {
      // También cuentan los grupos en pareja de rotación: los dos profesores de la pareja están ocupados a esa hora
      const ocupa = (g: Grupo) => { const pa = datos.parejas.find(x => x.id === g.pareja_id); return pa ? [pa.profesor_1, pa.profesor_2] : [g.profesor_id]; };
      const choque = datos.grupos.find(g => g.id !== id && ocupa(g).includes(nuevo.profesor_id) && g.dia_semana === dia && seSolapan(g, nuevo));
      if (choque && !window.confirm(`${profe(nuevo.profesor_id)?.nombre} ya tiene el grupo del ${DIAS[dia].toLowerCase()} de ${hora(choque.hora_inicio)} a ${hora(choque.hora_fin)}, que coincide en horario. ¿Guardar de todas formas?`)) return;
    }
    setOcupado(true); setMensaje(null);
    const nuevoId = id ?? crypto.randomUUID();
    const { error } = id
      ? await supabase!.from('grupos').update(nuevo).eq('id', id)
      : await supabase!.from('grupos').insert({ id: nuevoId, ...nuevo });
    if (error) { setOcupado(false); setMensaje({ ok: false, texto: mensajeErrorBD(error) }); return; }
    await onCambiado();
    setId(nuevoId); setGuardado(form); setOcupado(false);
    setMensaje({ ok: true, texto: id ? 'Grupo guardado.' : 'Grupo creado. Ya puedes apuntar a sus alumnos.' });
  };

  const eliminar = async () => {
    if (!grupo) return;
    const n = lista.length;
    const texto = `Se eliminará el grupo del ${etiquetaGrupo(grupo).toLowerCase()}.` +
      (n ? ` Se quitará de la ficha de ${n === 1 ? 'su alumno' : `sus ${n} alumnos`}.` : '') +
      ' El historial de asistencia se conserva. ¿Continuar?';
    if (!window.confirm(texto)) return;
    setOcupado(true);
    const { error } = await supabase!.from('grupos').delete().eq('id', grupo.id);
    if (error) { setOcupado(false); setMensaje({ ok: false, texto: mensajeErrorBD(error) }); return; }
    await onCambiado();
    onCerrar();
  };

  const apuntar = async (alumnoId: string) => {
    if (!grupo || !alumnoId) return;
    if (activos.length >= grupo.aforo) return setMensaje({ ok: false, texto: 'El grupo está completo. Para apuntar a más alumnos, sube el aforo.' });
    setOcupado(true); setMensaje(null);
    const { error } = await supabase!.from('alumno_grupo').insert({ alumno_id: alumnoId, grupo_id: grupo.id });
    if (error) setMensaje({ ok: false, texto: mensajeErrorBD(error, { duplicado: 'Ese alumno ya estaba en el grupo.' }) });
    await onCambiado();
    setOcupado(false);
  };

  const quitar = async (alumnoId: string, nombre: string) => {
    if (!grupo || !window.confirm(`¿Quitar a ${nombre} de este grupo?`)) return;
    setOcupado(true); setMensaje(null);
    const { error } = await supabase!.from('alumno_grupo').delete().eq('alumno_id', alumnoId).eq('grupo_id', grupo.id);
    if (error) setMensaje({ ok: false, texto: mensajeErrorBD(error) });
    await onCambiado();
    setOcupado(false);
  };

  // Alumnos que se pueden apuntar: activos que no están ya en el grupo; primero los del mismo nivel
  const enGrupo = new Set(lista.map(a => a.id));
  const libres = grupo ? datos.alumnos.filter(a => a.estado === 'activo' && !enGrupo.has(a.id))
    .sort((a, b) => Number(b.nivel_id === grupo.nivel_id) - Number(a.nivel_id === grupo.nivel_id) || ordenAlumnos(a, b)) : [];
  const puedeApuntar = perfil.gestiona_alumnos;
  const profesoresElegibles = datos.profesores.filter(p => p.activo || p.id === form.profesor_id);

  // Programación: el administrador y quien coordina la programación pueden sacar un grupo de ella
  const cambiarProgramacion = async (sigue: boolean) => {
    if (!grupo) return;
    setOcupado(true); setMensaje(null);
    const { error } = await supabase!.rpc('cambiar_programacion_grupo', { grupo: grupo.id, sigue });
    if (error) setMensaje({ ok: false, texto: mensajeErrorBD(error) });
    else {
      await onCambiado();
      setMensaje({ ok: true, texto: sigue ? 'El grupo vuelve a seguir la programación de su bloque.' : 'El grupo queda fuera de la programación.' });
    }
    setOcupado(false);
  };
  const casillaProgramacion = grupo && (perfil.coordina_programacion ? (
    <label className="casilla">
      <input type="checkbox" checked={grupo.sigue_programacion} disabled={ocupado} onChange={e => cambiarProgramacion(e.target.checked)} />
      <span><b>Sigue la programación</b><br /><span className="sm muted">Cada semana trabaja el contenido de su bloque ({nombreBloque(datos, grupo)}). Se guarda al momento.</span></span>
    </label>
  ) : <p className="sm muted">{grupo.sigue_programacion ? `Sigue la programación semanal de ${nombreBloque(datos, grupo)}.` : 'Este grupo no sigue la programación semanal.'}</p>);

  const companero = grupo ? companeroDe(datos, grupo) : null;
  const hoy = hoyISO();
  const infoPareja = grupo?.pareja_id && (
    <div className="pareja-info">
      <b>Rotación semanal</b> con el grupo de {companero ? nombreBloque(datos, companero) : 'otro grupo'} a la misma hora.
      <br />Esta semana: <b>{profe(profesorDe(datos, grupo, hoy))?.nombre ?? '—'}</b> · la que viene: <b>{profe(profesorDe(datos, grupo, sumarDias(hoy, 7)))?.nombre ?? '—'}</b>
    </div>
  );

  const titulo = grupo ? `${DIAS[grupo.dia_semana]} ${hora(grupo.hora_inicio)}–${hora(grupo.hora_fin)}` : 'Nuevo grupo';
  const n = nivel(grupo?.nivel_id ?? form.nivel_id);

  let cuerpo: ReactNode;
  if (esAdmin) {
    cuerpo = (
      <div className="form-grupo">
        <label className="fld"><span>Día</span>
          <select className="inp" value={form.dia} onChange={e => cambiar({ dia: e.target.value })}>
            {[1, 2, 3, 4, 5, 6, 7].map(d => <option key={d} value={d}>{DIAS[d]}</option>)}
          </select></label>
        <div className="fechas">
          <label className="fld"><span>Empieza</span><input className="inp" type="time" step={300} value={form.inicio} onChange={e => cambiar({ inicio: e.target.value })} /></label>
          <label className="fld"><span>Termina</span><input className="inp" type="time" step={300} value={form.fin} onChange={e => cambiar({ fin: e.target.value })} /></label>
        </div>
        <label className="fld"><span>Nivel</span>
          <select className="inp" value={form.nivel_id} onChange={e => cambiar({ nivel_id: e.target.value })}>
            {datos.niveles.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select></label>
        <div className="fld"><span>Público</span>
          <div className="seg" role="group" aria-label="Público">
            {(['ninos', 'adultos'] as const).map(x => (
              <button key={x} type="button" className="segbtn" aria-pressed={form.publico === x} onClick={() => cambiar({ publico: x })}>{PUBLICOS[x]}</button>
            ))}
          </div></div>
        {grupo?.pareja_id ? <div className="fld"><span>Profesor</span>{infoPareja}</div> : (
          <label className="fld"><span>Profesor</span>
            <select className="inp" value={form.profesor_id} onChange={e => cambiar({ profesor_id: e.target.value })}>
              <option value="">Sin profesor fijo (rotación)</option>
              {profesoresElegibles.map(p => <option key={p.id} value={p.id}>{p.nombre}{p.activo ? '' : ' (de baja)'}</option>)}
            </select></label>
        )}
        <label className="fld"><span>Aforo (máximo de alumnos)</span>
          <input className="inp corto" type="number" inputMode="numeric" min={1} max={40} value={form.aforo} onChange={e => cambiar({ aforo: e.target.value })} /></label>
      </div>
    );
  } else if (grupo) {
    const p = profe(grupo.profesor_id);
    cuerpo = (
      <dl className="datos">
        <dt>Nivel</dt><dd>{n?.nombre ?? 'Sin nivel'}</dd>
        <dt>Público</dt><dd>{grupo.publico ? PUBLICOS[grupo.publico] : 'Sin indicar'}</dd>
        <dt>Profesor</dt><dd>{grupo.pareja_id ? infoPareja : p ? `${p.nombre}${p.activo ? '' : ' (de baja)'}` : 'Sin profesor fijo (rotación)'}</dd>
        <dt>Aforo</dt><dd>{grupo.aforo} alumnos</dd>
      </dl>
    );
  }

  return (
    <div className="hoja-fondo" onClick={e => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="hoja-titulo" style={(grupo ? coloresGrupo(datos, grupo) : { ['--lv' as string]: n?.color }) as CSSProperties}>
        <div className="hoja-cab">
          <div>
            <div className="antetitulo">{grupo ? 'Grupo' : 'Crear grupo'}</div>
            <h2 id="hoja-titulo">{titulo}</h2>
            {grupo && <div className="sm muted"><NombreGrupo d={datos} g={grupo} /></div>}
          </div>
          <button className="iconbtn" onClick={cerrar} aria-label="Cerrar"><IconoQuitar /></button>
        </div>

        <div className="hoja-cuerpo">
          {cuerpo}
          {casillaProgramacion}

          {grupo ? (
            <section className="alumnos-grupo">
              <div className="sec-t"><h2>Alumnos</h2><span className="num">{activos.length}/{grupo.aforo}</span></div>
              {lista.length ? (
                <ul className="lista-alumnos">
                  {lista.map(a => (
                    <li key={a.id}>
                      <span><b>{nombreAlumno(a)}</b> <span className="sm muted">{nivel(a.nivel_id)?.nombre ?? ''}</span>
                        {ESTADO[a.estado] && <span className="pill mute">{ESTADO[a.estado]}</span>}</span>
                      {esAdmin && <button className="mini quitar" onClick={() => quitar(a.id, nombreAlumno(a))} disabled={ocupado}
                        aria-label={`Quitar a ${nombreAlumno(a)} del grupo`}><IconoQuitar /></button>}
                    </li>
                  ))}
                </ul>
              ) : <p className="sm muted">Todavía no hay alumnos apuntados a este grupo.</p>}
              {puedeApuntar && (activos.length >= grupo.aforo
                ? <p className="sm muted">Grupo completo. Para apuntar a más alumnos, sube el aforo.</p>
                : libres.length
                  ? <label className="fld"><span>Apuntar a un alumno</span>
                      <select className="inp" value="" disabled={ocupado} onChange={e => apuntar(e.target.value)}>
                        <option value="">Elegir alumno…</option>
                        {libres.map(a => <option key={a.id} value={a.id}>{nombreAlumno(a)}{a.nivel_id === grupo.nivel_id ? ' · mismo nivel' : ` · ${nivel(a.nivel_id)?.nombre ?? 'sin nivel'}`}</option>)}
                      </select></label>
                  : <p className="sm muted">No hay más alumnos activos para apuntar. Los alumnos se dan de alta en la pestaña Alumnos.</p>)}
            </section>
          ) : <p className="sm muted">Guarda el grupo para poder apuntar a sus alumnos.</p>}

          {mensaje && <p className={mensaje.ok ? 'ok-msg' : 'error'} role="status">{mensaje.texto}</p>}
          {esAdmin && grupo && <button className="btn sm peligro" onClick={eliminar} disabled={ocupado}>Eliminar grupo</button>}
        </div>

        {esAdmin && (
          <div className="hoja-pie">
            <button className="btn ghost" onClick={cerrar} disabled={ocupado}>{hayCambios ? 'Cancelar' : 'Cerrar'}</button>
            <button className="btn" onClick={guardar} disabled={ocupado || (!!grupo && !hayCambios)}>
              {ocupado ? 'Guardando…' : grupo ? 'Guardar cambios' : 'Crear grupo'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
