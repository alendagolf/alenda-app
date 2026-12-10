import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { diaSemana, fechaLarga, fechaNumerica, hoyISO } from '../lib/fechas';
import { coloresGrupo, companeroDe, hora, nombreBloque, seSolapan, type DatosGrupos } from '../lib/grupos';
import NombreGrupo from './NombreGrupo';
import { claseDeGrupo, type DatosProgramacion } from '../lib/programacion';
import {
  esDeRotacion, esTarde, listaNombres, fechaMadrid, libresPara, pasariaDeSeguidas, limiteAusencias, motivoSinClase, primerDiaMes, profesorEn, soloMes,
  type Ausencia, type ClaseCuadrante, type DatosCalendario, type Origen
} from '../lib/calendario';
import { IconoQuitar } from './Iconos';
import { ContenidoZona } from './FichaVista';

/**
 * Hoja de un día del calendario.
 *  · «Mis días»: las clases del profesor ese día y su ausencia (marcar o quitar).
 *  · Administrador (cuadrante): quién da cada clase, ausencias del equipo y día sin clases.
 */
export default function HojaDia({ datos, cal, prog, fecha, perfilId, modo, onCerrar, onCambiado }: {
  datos: DatosGrupos; cal: DatosCalendario; prog: DatosProgramacion | null; fecha: string; perfilId: string;
  modo: 'mios' | 'admin'; onCerrar: () => void; onCambiado: (texto: string | null) => Promise<void>;
}) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [motivo, setMotivo] = useState('');
  const [nuevoAusente, setNuevoAusente] = useState('');

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const hoy = hoyISO();
  const pasado = fecha < hoy;
  const { cm } = cal;
  const cuadrante = cm.cuadrante;
  const publicado = cuadrante?.estado === 'publicado';
  const sinClase = motivoSinClase(fecha, cuadrante, cal.periodos);
  const delDia = datos.grupos.filter(g => g.dia_semana === diaSemana(fecha));
  const nombre = (id: string | null) => cal.profesores.find(p => p.id === id)?.nombre ?? null;
  const ausenciasDia = cal.ausencias.filter(a => a.fecha === fecha);
  const miAusencia = ausenciasDia.find(a => a.profesor_id === perfilId) ?? null;
  const limite = limiteAusencias(primerDiaMes(fecha));
  const mesTxt = soloMes(primerDiaMes(fecha));

  const hacer = async (accion: () => PromiseLike<{ error: unknown }>, texto: string | null) => {
    setOcupado(true); setError(null);
    const { error } = await accion();
    if (error) { setOcupado(false); setError(mensajeErrorBD(error as never)); return; }
    await onCambiado(texto);
    setOcupado(false);
  };

  const marcarAusencia = (profesorId: string, motivoTxt: string) =>
    hacer(() => supabase!.from('ausencias').insert({ profesor_id: profesorId, fecha, motivo: motivoTxt.trim() }),
      `Ausencia del ${fechaNumerica(fecha)} marcada${profesorId === perfilId ? '' : ` para ${nombre(profesorId)}`}.`);
  const quitarAusencia = (a: Ausencia) =>
    hacer(() => supabase!.from('ausencias').delete().eq('id', a.id), `Ausencia del ${fechaNumerica(fecha)} quitada.`);

  // ------------------------------------------------------------------ Mis días
  if (modo === 'mios') {
    const mias = delDia
      .map(g => ({ g, p: profesorEn(datos, cm, g, fecha) }))
      .filter(x => x.p.id === perfilId && !sinClase)
      .sort((a, b) => a.g.hora_inicio.localeCompare(b.g.hora_inicio));
    const yo = cal.profesores.find(p => p.id === perfilId);
    const rotacionPosible = !publicado && !sinClase && (yo?.dias_rotacion ?? []).includes(diaSemana(fecha)) && delDia.some(esDeRotacion);
    const tarde = hoy > limite;
    const soyAdmin = yo?.rol === 'admin';
    const otrosAusentes = cal.equipo.filter(a => a.fecha === fecha && a.profesor_id !== perfilId).map(a => nombre(a.profesor_id) ?? 'Un compañero');

    return (
      <Hoja titulo={fechaLarga(fecha)} antetitulo="Mis días" onCerrar={onCerrar}
        pie={<>
          <button className="btn ghost" onClick={onCerrar} disabled={ocupado}>Cerrar</button>
          {!pasado && (miAusencia
            ? <button className="btn peligro" onClick={() => quitarAusencia(miAusencia)} disabled={ocupado}>Quitar ausencia</button>
            : <button className="btn" onClick={() => marcarAusencia(perfilId, motivo)} disabled={ocupado}>{ocupado ? 'Guardando…' : 'Marcar ausencia'}</button>)}
        </>}>
        {sinClase && <p className="banner"><b>{sinClase}.</b> Este día no hay clases.</p>}
        {miAusencia && (
          <p className="banner aus"><b>Ausente.</b> {miAusencia.motivo || 'Sin motivo indicado'}{esTarde(miAusencia) ? ' · comunicada fuera de plazo' : ''}</p>
        )}
        {otrosAusentes.length > 0 && (
          <p className="banner otros-aus" role="note"><b>Ese día también {otrosAusentes.length === 1 ? 'falta' : 'faltan'}:</b> {listaNombres(otrosAusentes)}.</p>
        )}

        {!sinClase && <section aria-label="Mis clases de este día">
          <div className="sec-t"><h2>Mis clases</h2><span>{publicado ? 'según el cuadrante publicado' : 'previstas (aún sin cuadrante)'}</span></div>
          {mias.length ? (
            <ul className="clases-dia">
              {mias.map(({ g, p }) => {
                const clase = claseDeGrupo(prog, datos, g, fecha);
                return (
                  <li key={g.id} className={g.publico ? 'pb' : undefined} style={coloresGrupo(datos, g) as CSSProperties}>
                    <b className="num">{hora(g.hora_inicio)}–{hora(g.hora_fin)}</b>
                    <span><NombreGrupo d={datos} g={g} />{p.origen === 'sustituto' && <span className="pill mute">Sustitución</span>}</span>
                    {clase && <ContenidoZona clase={clase} />}
                  </li>
                );
              })}
            </ul>
          ) : <p className="sm muted">{rotacionPosible ? 'Ninguna fija.' : 'No tienes clases este día.'}</p>}
          {rotacionPosible && <p className="sm muted">Este día entras en la rotación de fin de semana: el reparto de los bloques sale en el cuadrante.</p>}
        </section>}

        {!pasado && !miAusencia && <>
          <label className="fld"><span>Motivo de la ausencia (opcional{soyAdmin ? '' : '; solo lo ve Juan Pedro'})</span>
            <input className="inp" maxLength={200} value={motivo} placeholder="Por ejemplo: torneo, médico…" onChange={e => setMotivo(e.target.value)} /></label>
          {tarde && <p className="sm aviso-txt">El plazo para las ausencias de {mesTxt} terminó el {fechaNumerica(limite)}. {soyAdmin ? 'Saldrá en los avisos del cuadrante.' : 'Puedes marcarla igualmente: Juan Pedro verá el aviso para buscar sustituto.'}</p>}
        </>}
        {pasado && <p className="sm muted">Los días pasados no se pueden cambiar.</p>}
        {error && <p className="error" role="alert">{error}</p>}
      </Hoja>
    );
  }

  // ------------------------------------------------------------------ Administrador
  const generado = !!cuadrante?.generado;
  const filas: ClaseCuadrante[] = delDia.map(g => {
    const p = profesorEn(datos, cm, g, fecha, true);
    return { fecha, grupo_id: g.id, profesor_id: p.id, origen: (p.origen ?? 'fijo') as Origen };
  });
  const ausentes = new Set(ausenciasDia.map(a => a.profesor_id));
  const sinAusencia = cal.profesores.filter(p => p.activo && !ausentes.has(p.id));

  const cambiarSinClase = (sin: boolean) => {
    const lista = new Set(cuadrante?.sin_clase ?? []);
    if (sin) lista.add(fecha); else lista.delete(fecha);
    return hacer(() => supabase!.from('cuadrantes').upsert({ mes: primerDiaMes(fecha), sin_clase: [...lista].sort() }, { onConflict: 'mes' }),
      sin ? `${fechaNumerica(fecha)}: día sin clases.` : `${fechaNumerica(fecha)}: vuelve a haber clases.`);
  };

  const cambiarProfesor = (grupoId: string, profesorId: string, antes: ClaseCuadrante) => {
    const nuevo = profesorId || null;
    const origen: Origen = !antes.profesor_id || ausentes.has(antes.profesor_id) ? 'sustituto' : 'manual';
    const g = datos.grupos.find(x => x.id === grupoId)!;
    return hacer(() => supabase!.from('cuadrante_clases').upsert(
      { mes: primerDiaMes(fecha), fecha, grupo_id: grupoId, profesor_id: nuevo, origen: nuevo ? origen : antes.origen },
      { onConflict: 'fecha,grupo_id' }), `${hora(g.hora_inicio)} ${nombreBloque(datos, g)}: ${nombre(nuevo) ?? 'sin profesor'}.`);
  };

  return (
    <Hoja titulo={fechaLarga(fecha)} antetitulo={`Cuadrante de ${mesTxt}`} onCerrar={onCerrar}
      pie={<button className="btn ghost" onClick={onCerrar} disabled={ocupado}>Cerrar</button>}>
      <label className={`casilla${ocupado ? ' bloqueada' : ''}`}>
        <input type="checkbox" checked={cuadrante?.sin_clase.includes(fecha) ?? false} disabled={ocupado || motivoSinClase(fecha, null, cal.periodos) !== null}
          onChange={e => cambiarSinClase(e.target.checked)} />
        <span><b>Día sin clases</b><br /><span className="sm muted">
          {motivoSinClase(fecha, null, cal.periodos) ? 'Este día está fuera de los trimestres de Ajustes.' : 'Festivo o cierre: no se reparten clases y no sale en el cuadrante.'}</span></span>
      </label>

      {!sinClase && <section aria-label="Clases del día">
        <div className="sec-t"><h2>Clases</h2><span>{delDia.length} {delDia.length === 1 ? 'grupo' : 'grupos'}</span></div>
        {!generado && <p className="sm muted">Todavía no hay propuesta: se ve el profesor fijo de cada grupo. Genera la propuesta para repartir el fin de semana y cambiar profesores.</p>}
        {!delDia.length ? <p className="sm muted">No hay grupos este día.</p> : (
          <ul className="clases-dia admin">
            {[...delDia].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)).map(g => {
              const fila = filas.find(f => f.grupo_id === g.id)!;
              const libres = libresPara(datos, cal.profesores, cal.ausencias, filas, g, fecha);
              const otros = cal.profesores.filter(p => p.activo && !libres.includes(p));
              const companero = companeroDe(datos, g);
              const otroDePareja = companero ? profesorEn(datos, cm, companero, fecha, true).id : null;
              const ausenteAsignado = fila.profesor_id && ausentes.has(fila.profesor_id);
              return (
                <li key={g.id} className={g.publico ? 'pb' : undefined} style={coloresGrupo(datos, g) as CSSProperties}>
                  <b className="num">{hora(g.hora_inicio)}–{hora(g.hora_fin)}</b>
                  <span><NombreGrupo d={datos} g={g} />{g.pareja_id && <span className="pill mute">Pareja</span>}{esDeRotacion(g) && <span className="pill mute">Rotación</span>}</span>
                  <select className="inp" aria-label={`Profesor de ${hora(g.hora_inicio)} ${nombreBloque(datos, g)}`} value={fila.profesor_id ?? ''}
                    disabled={ocupado || !generado} onChange={e => cambiarProfesor(g.id, e.target.value, fila)}>
                    <option value="">— Falta profesor —</option>
                    {libres.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                    {otros.map(p => <option key={p.id} value={p.id}>{p.nombre} ({ausentes.has(p.id) ? 'ausente'
                      : pasariaDeSeguidas(datos, filas, g, p.id) && !filas.some(f => f.profesor_id === p.id && f.grupo_id !== g.id && seSolapan(datos.grupos.find(x => x.id === f.grupo_id)!, g))
                        ? 'más de 4 h seguidas' : 'ocupado a esa hora'})</option>)}
                  </select>
                  {!fila.profesor_id && <span className="sm aviso-txt">
                    Falta sustituto.{companero && otroDePareja ? ` ${nombre(otroDePareja)} da el otro grupo de la pareja a la misma hora y no puede cubrirlo.` : ''}
                    {libres.length ? ` Libres: ${libres.map(p => p.nombre).join(', ')}.` : ' No hay nadie libre a esa hora.'}</span>}
                  {ausenteAsignado && <span className="sm aviso-txt">{nombre(fila.profesor_id)} tiene marcada una ausencia este día.</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>}

      <section aria-label="Ausencias del día">
        <div className="sec-t"><h2>Ausencias</h2><span>{ausenciasDia.length || 'ninguna'}</span></div>
        {ausenciasDia.length > 0 && (
          <ul className="lista-simple ausencias">
            {ausenciasDia.map(a => (
              <li key={a.id}>
                <span><b>{nombre(a.profesor_id)}</b>{a.motivo ? ` · ${a.motivo}` : ''}
                  {esTarde(a) && <span className="pill warn">Fuera de plazo ({fechaNumerica(fechaMadrid(a.creada))})</span>}</span>
                <button className="mini quitar" onClick={() => quitarAusencia(a)} disabled={ocupado} aria-label={`Quitar la ausencia de ${nombre(a.profesor_id)}`}><IconoQuitar /></button>
              </li>
            ))}
          </ul>
        )}
        {sinAusencia.length > 0 && (
          <div className="fila">
            <select className="inp" aria-label="Profesor ausente" value={nuevoAusente} onChange={e => setNuevoAusente(e.target.value)} disabled={ocupado}>
              <option value="">Añadir ausencia de…</option>
              {sinAusencia.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
            <button className="btn sm" disabled={!nuevoAusente || ocupado} onClick={async () => { await marcarAusencia(nuevoAusente, ''); setNuevoAusente(''); }}>Añadir</button>
          </div>
        )}
        {generado && ausenciasDia.length > 0 && <p className="sm muted">Las ausencias marcadas después de generar la propuesta no cambian el cuadrante: elige el sustituto en cada clase.</p>}
      </section>
      {error && <p className="error" role="alert">{error}</p>}
    </Hoja>
  );
}

function Hoja({ titulo, antetitulo, onCerrar, pie, children }: {
  titulo: string; antetitulo: string; onCerrar: () => void; pie: ReactNode; children: ReactNode;
}) {
  return (
    <div className="hoja-fondo" onClick={e => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="dia-titulo">
        <div className="hoja-cab">
          <div>
            <div className="antetitulo">{antetitulo}</div>
            <h2 id="dia-titulo" className="primera-mayus">{titulo}</h2>
          </div>
          <button className="iconbtn" onClick={onCerrar} aria-label="Cerrar"><IconoQuitar /></button>
        </div>
        <div className="hoja-cuerpo">{children}</div>
        <div className="hoja-pie">{pie}</div>
      </div>
    </div>
  );
}

