import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { usePerfil } from '../lib/sesion';
import { useEscuela } from '../lib/escuela';
import { diaSemana, fechaCorta, fechaNumerica, hoyISO } from '../lib/fechas';
import { duracionMin, hora, useDatosGrupos, type DatosGrupos } from '../lib/grupos';
import { useProgramacion } from '../lib/programacion';
import {
  DIA_LIMITE, DIA_PUBLICAR, MAX_SEGUIDAS_MIN, diaLargo, diasDelMes, esDeRotacion, esTarde, fechaMadrid, generarPropuesta, horasTxt, limiteAusencias,
  listaNombres, motivoSinClase, nombreMes, primerDiaMes, profesorEn, resumenMes, soloMes, sumarMeses, textoWhatsApp, totalesMes, useCalendario,
  type DatosCalendario
} from '../lib/calendario';
import { compartirImagen, compartirTexto, imagenCuadrante } from '../lib/compartir';
import HojaDia from '../components/HojaDia';
import { IconoAnterior, IconoQuitar, IconoSiguiente } from '../components/Iconos';

const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const CABECERA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Calendario del equipo: mis días y ausencias; para el administrador, además, el cuadrante del mes. */
export default function Calendario() {
  const perfil = usePerfil();
  const admin = perfil.rol === 'admin';
  const hoy = hoyISO();
  const esteMes = primerDiaMes(hoy);
  const [mes, setMes] = useState(() => sumarMeses(esteMes, 1));
  const [vista, setVista] = useState<'mios' | 'cuadrante'>('mios');
  const [dia, setDia] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const grupos = useDatosGrupos();
  const cal = useCalendario(mes);
  const { programacion } = useProgramacion();

  const cambiarMes = (m: string) => { setMes(m); setDia(null); setMensaje(null); };
  const error = grupos.error ?? cal.error;
  const datos = grupos.datos, c = cal.datos;

  return (
    <div className="vista">
      <div className="datenav">
        <button className="iconbtn" onClick={() => cambiarMes(sumarMeses(mes, -1))} aria-label="Mes anterior"><IconoAnterior /></button>
        <div className="d">
          <b>{mayus(nombreMes(mes))}</b>
          {mes === esteMes ? <span>Este mes</span> : mes === sumarMeses(esteMes, 1) ? <span>El mes que viene</span>
            : <button className="chip" style={{ padding: '2px 10px', fontSize: 12 }} onClick={() => cambiarMes(sumarMeses(esteMes, 1))}>Ir al mes que viene</button>}
        </div>
        <button className="iconbtn" onClick={() => cambiarMes(sumarMeses(mes, 1))} aria-label="Mes siguiente"><IconoSiguiente /></button>
      </div>

      {admin && (
        <div className="tabs2" role="group" aria-label="Qué ver">
          <button aria-pressed={vista === 'mios'} onClick={() => { setVista('mios'); setMensaje(null); }}>Mis días</button>
          <button aria-pressed={vista === 'cuadrante'} onClick={() => { setVista('cuadrante'); setMensaje(null); }}>Cuadrante del equipo</button>
        </div>
      )}
      {mensaje && <p className="ok-msg" role="status">{mensaje}</p>}

      {error ? <>
        <p className="error" role="alert">{error}</p>
        <button className="btn sm ghost" onClick={() => { grupos.recargar(); cal.recargar(); }}>Reintentar</button>
      </> : !datos || !c ? <p className="muted">Cargando…</p> : admin && vista === 'cuadrante'
        ? <VistaCuadrante datos={datos} cal={c} hoy={hoy} onDia={setDia} recargar={cal.recargar} setMensaje={setMensaje} />
        : <MisDias datos={datos} cal={c} hoy={hoy} perfilId={perfil.id} admin={admin} onDia={setDia} />}

      {datos && c && dia && (
        <HojaDia datos={datos} cal={c} prog={programacion} fecha={dia} perfilId={perfil.id} modo={admin && vista === 'cuadrante' ? 'admin' : 'mios'}
          onCerrar={() => setDia(null)}
          onCambiado={async texto => { await cal.recargar(); if (texto) setMensaje(texto); if (!(admin && vista === 'cuadrante')) setDia(null); }} />
      )}
    </div>
  );
}

type Celda = { texto?: string; tono?: 'ok' | 'warn' | 'bad' | 'mute' | 'rot'; aria: string; otros?: number };

function Cuadricula({ mes, hoy, celda, onDia, titulo }: { mes: string; hoy: string; celda: (f: string) => Celda; onDia: (f: string) => void; titulo: string }) {
  const dias = diasDelMes(mes);
  const huecos = diaSemana(mes) - 1;
  return (
    <div className="cal" role="grid" aria-label={titulo}>
      {CABECERA.map((x, i) => <div key={x} className={`cal-cab${i >= 5 ? ' finde' : ''}`} role="columnheader" aria-hidden="true">{x}</div>)}
      {Array.from({ length: huecos }, (_, i) => <div key={`h${i}`} aria-hidden="true" />)}
      {dias.map(f => {
        const x = celda(f);
        return (
          <button key={f} className={`cal-dia${x.tono ? ' ' + x.tono : ''}${f === hoy ? ' hoy' : ''}${diaSemana(f) >= 6 ? ' finde' : ''}`}
            onClick={() => onDia(f)} aria-label={`${diaLargo(f)}: ${x.aria}`}>
            <b className="num">{Number(f.slice(8))}</b>
            {x.texto && <span>{x.texto}</span>}
            {!!x.otros && <i className="cal-otros" aria-hidden="true">{x.otros}</i>}
          </button>
        );
      })}
    </div>
  );
}

function EstadoMes({ cal, hoy, admin }: { cal: DatosCalendario; hoy: string; admin: boolean }) {
  const limite = limiteAusencias(cal.mes);
  const futuro = cal.mes > primerDiaMes(hoy);
  const q = cal.cm.cuadrante;
  return (
    <section className="card estado-mes" aria-label="Estado del mes">
      <div className="etiquetas">
        {q?.estado === 'publicado'
          ? <span className="pill ok">Cuadrante publicado{q.publicado ? ` el ${fechaCorta(fechaMadrid(q.publicado))}` : ''}</span>
          : admin && q?.generado ? <span className="pill warn">Propuesta en borrador</span>
            : <span className="pill mute">Cuadrante en preparación</span>}
      </div>
      {futuro && (hoy <= limite
        ? <p>Marca tus ausencias de {soloMes(cal.mes)} hasta el <b>{fechaCorta(limite)}</b>: toca el día en el calendario.
          {' '}El {DIA_LIMITE + 1} se prepara el cuadrante y se publica como tarde el {DIA_PUBLICAR}.</p>
        : <p>El plazo de ausencias de {soloMes(cal.mes)} terminó el {fechaCorta(limite)}.
          {admin ? ' Las que se marquen ahora salen en los avisos como «fuera de plazo».' : ' Si necesitas faltar, márcalo igualmente: Juan Pedro verá el aviso.'}</p>)}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Mis días
// ---------------------------------------------------------------------------------------------
function MisDias({ datos, cal, hoy, perfilId, admin, onDia }: { datos: DatosGrupos; cal: DatosCalendario; hoy: string; perfilId: string; admin: boolean; onDia: (f: string) => void }) {
  const yo = cal.profesores.find(p => p.id === perfilId);
  const publicado = cal.cm.cuadrante?.estado === 'publicado';
  const mias = (f: string) => datos.grupos.filter(g => g.dia_semana === diaSemana(f) && profesorEn(datos, cal.cm, g, f).id === perfilId);
  const ausencias = cal.ausencias.filter(a => a.profesor_id === perfilId);
  const nombre = (id: string) => cal.profesores.find(p => p.id === id)?.nombre ?? 'Un compañero';
  const companeros = cal.equipo.filter(a => a.profesor_id !== perfilId);
  const faltan = (f: string) => companeros.filter(a => a.fecha === f).map(a => nombre(a.profesor_id));
  const porDia = [...new Set(companeros.map(a => a.fecha))].sort().map(f => ({ f, nombres: faltan(f) }));
  let dias = 0, minutos = 0;

  const celda = (f: string): Celda => {
    const x = celdaPropia(f);
    const otros = faltan(f);
    return otros.length ? { ...x, otros: otros.length, aria: `${x.aria}; también falta ${listaNombres(otros)}` } : x;
  };
  const celdaPropia = (f: string): Celda => {
    const sin = motivoSinClase(f, cal.cm.cuadrante, cal.periodos);
    if (sin) return { texto: '—', tono: 'mute', aria: sin };
    if (ausencias.some(a => a.fecha === f)) return { texto: 'Ausente', tono: 'bad', aria: 'ausente' };
    const gs = mias(f);
    if (gs.length) {
      const m = gs.reduce((t, g) => t + duracionMin(g), 0);
      dias++; minutos += m;
      return { texto: horasTxt(m), tono: 'ok', aria: `${gs.length} ${gs.length === 1 ? 'clase' : 'clases'}, ${horasTxt(m)}` };
    }
    if (!publicado && (yo?.dias_rotacion ?? []).includes(diaSemana(f)) && datos.grupos.some(g => g.dia_semana === diaSemana(f) && esDeRotacion(g)))
      return { texto: 'Rot.', tono: 'rot', aria: 'puedes entrar en la rotación' };
    return { aria: 'sin clases' };
  };
  const celdas = new Map(diasDelMes(cal.mes).map(f => [f, celda(f)]));

  return <>
    <EstadoMes cal={cal} hoy={hoy} admin={admin} />
    <Cuadricula mes={cal.mes} hoy={hoy} celda={f => celdas.get(f)!} onDia={onDia} titulo={`Mis días de ${nombreMes(cal.mes)}`} />
    <div className="leyenda-cal sm muted">
      <span><i className="ok" />Clases</span><span><i className="bad" />Ausente</span>
      {!publicado && <span><i className="rot" />Rotación de fin de semana</span>}<span><i className="mute" />Sin clases</span>
      <span><i className="otros">1</i>Compañeros ausentes</span>
    </div>
    <section className="card" aria-label="Resumen de mis días">
      <h3>{publicado ? `En ${soloMes(cal.mes)} trabajas ${dias} ${dias === 1 ? 'día' : 'días'} · ${horasTxt(minutos)}` : `Previsto en ${soloMes(cal.mes)}: ${dias} ${dias === 1 ? 'día' : 'días'} · ${horasTxt(minutos)}`}</h3>
      <p>{publicado ? 'Según el cuadrante publicado. Toca un día para ver tus clases.'
        : 'Solo cuentan tus grupos fijos y de pareja: los fines de semana de rotación se reparten en el cuadrante.'}</p>
      {ausencias.length > 0 && <>
        <h3>Mis ausencias</h3>
        <ul className="lista-simple">
          {ausencias.map(a => <li key={a.id}><b>{diaLargo(a.fecha)}</b>{a.motivo ? ` · ${a.motivo}` : ''}{esTarde(a) && <span className="pill warn">Fuera de plazo</span>}</li>)}
        </ul>
      </>}
    </section>
    <section className="card" aria-label="Ausencias del equipo">
      <h3>Ausencias del equipo en {soloMes(cal.mes)} <span className="pill mute">{companeros.length}</span></h3>
      {porDia.length ? (
        <ul className="lista-simple">
          {porDia.map(x => <li key={x.f}><b>{diaLargo(x.f)}</b> · {listaNombres(x.nombres)}</li>)}
        </ul>
      ) : <p>Ningún compañero ha marcado ausencias en {soloMes(cal.mes)}.</p>}
      <p className="sm muted">Salen en cuanto un compañero las marca. El motivo solo lo ve quien la marca y Juan Pedro.</p>
    </section>
  </>;
}

// ---------------------------------------------------------------------------------------------
// Cuadrante (administrador)
// ---------------------------------------------------------------------------------------------
function VistaCuadrante({ datos, cal, hoy, onDia, recargar, setMensaje }: {
  datos: DatosGrupos; cal: DatosCalendario; hoy: string; onDia: (f: string) => void; recargar: () => Promise<void>; setMensaje: (t: string | null) => void;
}) {
  const { escuela } = useEscuela();
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const q = cal.cm.cuadrante;
  const generado = !!q?.generado;
  const publicado = q?.estado === 'publicado';
  const dias = resumenMes(cal.mes, datos, cal.profesores, cal.cm, cal.periodos);
  const totales = totalesMes(dias, cal.profesores);
  const nombre = (id: string) => cal.profesores.find(p => p.id === id)?.nombre ?? '—';
  const ausente = new Set(cal.ausencias.map(a => `${a.fecha}|${a.profesor_id}`));

  // Avisos
  const faltan = dias.flatMap(x => x.faltan.map(f => ({ fecha: x.fecha, ...f })));
  const choques = dias.flatMap(x => x.lineas.filter(l => l.profesor && ausente.has(`${x.fecha}|${l.profesor.id}`)).map(l => ({ fecha: x.fecha, l })));
  const tarde = cal.ausencias.filter(esTarde);
  const largas = dias.flatMap(x => x.lineas.filter(l => l.profesor && l.seguidas > MAX_SEGUIDAS_MIN).map(l => ({ fecha: x.fecha, l })));
  // Fines de semana con grupos de rotación y nadie que tenga ese día en su rotación (Ajustes → Profesores)
  const sinRotacion = [6, 7].filter(d => datos.grupos.some(g => g.dia_semana === d && esDeRotacion(g))
    && !cal.profesores.some(p => p.activo && p.dias_rotacion.includes(d)));
  const sinFila = generado ? dias.filter(x => !x.sinClase).flatMap(x =>
    datos.grupos.filter(g => g.dia_semana === diaSemana(x.fecha) && !cal.cm.clases.has(`${x.fecha}|${g.id}`)).map(g => ({ fecha: x.fecha, g }))) : [];

  const accion = async (cual: string, hacer: () => PromiseLike<{ error: unknown }>, texto: string) => {
    setOcupado(cual); setError(null); setMensaje(null);
    const { error } = await hacer();
    if (error) { setOcupado(null); setError(mensajeErrorBD(error as never)); return; }
    await recargar(); setOcupado(null); setMensaje(texto);
  };

  const generar = () => {
    if (generado && !confirm(`Se vuelve a calcular el cuadrante de ${soloMes(cal.mes)} y se pierden los cambios hechos a mano.${publicado ? ' Además, vuelve a borrador hasta que lo publiques otra vez.' : ''}`)) return;
    const clases = generarPropuesta({
      mes: cal.mes, d: datos, profesores: cal.profesores, ausencias: cal.ausencias, cuadrante: q, periodos: cal.periodos, anterior: cal.anterior
    });
    return accion('generar', () => supabase!.rpc('guardar_cuadrante', { primer_dia: cal.mes, clases }),
      `Propuesta de ${soloMes(cal.mes)} generada: revísala y publícala.`);
  };
  const publicar = () => {
    const pendientes = faltan.length + choques.length + largas.length;
    if (pendientes && !confirm(`Quedan ${pendientes} ${pendientes === 1 ? 'aviso' : 'avisos'} sin resolver (falta profesor, profesor ausente o más de 4 h seguidas). ¿Publicar igualmente?`)) return;
    return accion('publicar', () => supabase!.from('cuadrantes').update({ estado: 'publicado' }).eq('mes', cal.mes),
      `Cuadrante de ${soloMes(cal.mes)} publicado: ya lo ve todo el equipo. Compártelo por WhatsApp.`);
  };
  const despublicar = () => {
    if (!confirm(`El cuadrante de ${soloMes(cal.mes)} deja de verse en el equipo hasta que lo publiques otra vez.`)) return;
    return accion('despublicar', () => supabase!.from('cuadrantes').update({ estado: 'borrador' }).eq('mes', cal.mes), 'Cuadrante en borrador otra vez.');
  };
  const quitarAusencia = (id: string) => accion('ausencia', () => supabase!.from('ausencias').delete().eq('id', id), 'Ausencia quitada.');

  const compartir = async (como: 'texto' | 'imagen') => {
    setOcupado(como); setError(null); setMensaje(null);
    try {
      const r = como === 'texto'
        ? await compartirTexto(textoWhatsApp(escuela.nombre, cal.mes, dias, totales))
        : await compartirImagen(await imagenCuadrante(escuela.nombre, cal.mes, dias, totales), `cuadrante-${cal.mes.slice(0, 7)}.png`);
      if (r === 'descargado') setMensaje('Imagen guardada en Descargas: envíala desde WhatsApp.');
    } catch { setError('No se ha podido compartir. Inténtalo de nuevo.'); }
    setOcupado(null);
  };

  const celda = (f: string): Celda => {
    const x = dias.find(d => d.fecha === f)!;
    if (x.sinClase) return { texto: '—', tono: 'mute', aria: x.sinClase };
    const problemas = x.faltan.length + choques.filter(c => c.fecha === f).length;
    if (!x.lineas.length && !x.faltan.length) return { aria: 'sin clases' };
    if (problemas) return { texto: `${problemas} sin prof.`, tono: 'warn', aria: `${problemas} ${problemas === 1 ? 'clase' : 'clases'} sin profesor` };
    const n = x.lineas.length;
    return { texto: `${n} prof.`, tono: 'ok', aria: `${n} ${n === 1 ? 'profesor' : 'profesores'}` };
  };
  const antesDel21 = hoy < sumarMeses(cal.mes, -1).slice(0, 8) + String(DIA_LIMITE + 1);

  return <>
    <EstadoMes cal={cal} hoy={hoy} admin />
    <section className="card" aria-label="Propuesta del cuadrante">
      <h3>{publicado ? 'Cuadrante publicado' : generado ? 'Propuesta en borrador' : 'Sin propuesta todavía'}</h3>
      <p>{publicado ? 'Lo ve todo el equipo, y «Hoy» usa este reparto. Los cambios que hagas se ven al momento: vuelve a compartirlo si cambias algo.'
        : generado ? 'Solo la ves tú. Revisa los avisos, cambia lo que quieras tocando cada día y publícala.'
          : `La propuesta reparte los fines de semana y deja sin profesor las clases de quien esté ausente.${antesDel21 ? ` Lo normal es generarla a partir del ${DIA_LIMITE + 1}, cuando se cierra el plazo de ausencias.` : ''}`}</p>
      <div className="botones">
        <button className={generado ? 'btn ghost' : 'btn'} onClick={generar} disabled={!!ocupado}>{ocupado === 'generar' ? 'Generando…' : generado ? 'Volver a generar' : 'Generar propuesta'}</button>
        {generado && !publicado && <button className="btn" onClick={publicar} disabled={!!ocupado}>{ocupado === 'publicar' ? 'Publicando…' : 'Publicar'}</button>}
        {publicado && <>
          <button className="btn" onClick={() => compartir('texto')} disabled={!!ocupado}>Compartir texto</button>
          <button className="btn" onClick={() => compartir('imagen')} disabled={!!ocupado}>{ocupado === 'imagen' ? 'Preparando…' : 'Compartir imagen'}</button>
          <button className="btn ghost" onClick={despublicar} disabled={!!ocupado}>Volver a borrador</button>
        </>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>

    {(faltan.length + choques.length + tarde.length + sinFila.length + sinRotacion.length + largas.length) > 0 && (
      <section className="card avisos" aria-label="Avisos del cuadrante">
        <h3>Avisos <span className="pill warn">{faltan.length + choques.length + tarde.length + sinFila.length + sinRotacion.length + largas.length}</span></h3>
        <ul className="lista-avisos-cal">
          {sinRotacion.map(d => <li key={`r${d}`} className="aviso-rotacion"><span>
            <b>Nadie tiene el {d === 6 ? 'sábado' : 'domingo'} en su rotación</b>
            Las clases de rotación de los {d === 6 ? 'sábados' : 'domingos'} quedan sin profesor. Ve a Ajustes → Profesores, elige en cada uno su «Rotación de fin de semana», guarda y pulsa otra vez «Generar propuesta».
          </span></li>)}
          {faltan.map(f => <li key={`f${f.fecha}${f.g.id}`}><button onClick={() => onDia(f.fecha)}>
            <b>{diaLargo(f.fecha)} · {hora(f.g.hora_inicio)}</b><span>{f.bloque}: falta profesor{f.g.pareja_id ? ' (grupo de pareja: el compañero no puede cubrirlo)' : ''}</span></button></li>)}
          {choques.map(c => <li key={`c${c.fecha}${c.l.profesor!.id}`}><button onClick={() => onDia(c.fecha)}>
            <b>{diaLargo(c.fecha)}</b><span>{c.l.profesor!.nombre} está ausente y tiene clase ({c.l.horas}): elige sustituto</span></button></li>)}
          {largas.map(c => <li key={`l${c.fecha}${c.l.profesor!.id}`}><button onClick={() => onDia(c.fecha)}>
            <b>{diaLargo(c.fecha)}</b><span>{c.l.profesor!.nombre} tiene {horasTxt(c.l.seguidas)} de clases seguidas ({c.l.horas}): el máximo son 4 h, pasa alguna clase a otro profesor</span></button></li>)}
          {tarde.map(a => <li key={`t${a.id}`}><button onClick={() => onDia(a.fecha)}>
            <b>{diaLargo(a.fecha)}</b><span>{nombre(a.profesor_id)} marcó la ausencia fuera de plazo, el {fechaNumerica(fechaMadrid(a.creada))}</span></button></li>)}
          {sinFila.length > 0 && <li><span className="sm">{sinFila.length} {sinFila.length === 1 ? 'clase de un grupo creado o cambiado' : 'clases de grupos creados o cambiados'} después de generar la propuesta usan su profesor fijo. Vuelve a generar o revisa esos días.</span></li>}
        </ul>
      </section>
    )}

    <Cuadricula mes={cal.mes} hoy={hoy} celda={celda} onDia={onDia} titulo={`Cuadrante de ${nombreMes(cal.mes)}`} />
    <div className="leyenda-cal sm muted"><span><i className="ok" />Profesores que trabajan</span><span><i className="warn" />Falta profesor</span><span><i className="mute" />Sin clases</span></div>

    {totales.length > 0 && (
      <section className="card" aria-label="Resumen por profesor">
        <h3>Resumen por profesor</h3>
        <dl className="datos">
          {totales.map(t => <div key={t.profesor.id} className="contents"><dt>{t.profesor.nombre}</dt>
            <dd>{t.dias} {t.dias === 1 ? 'día' : 'días'} · {t.fines} de fin de semana · {horasTxt(t.minutos)}</dd></div>)}
        </dl>
      </section>
    )}

    <section className="card" aria-label="Ausencias del mes">
      <h3>Ausencias de {soloMes(cal.mes)} <span className="pill mute">{cal.ausencias.length}</span></h3>
      {cal.ausencias.length ? (
        <ul className="lista-simple ausencias">
          {cal.ausencias.map(a => (
            <li key={a.id}>
              <span><b>{nombre(a.profesor_id)}</b> · {diaLargo(a.fecha)}{a.motivo ? ` · ${a.motivo}` : ''}{esTarde(a) && <span className="pill warn">Fuera de plazo</span>}</span>
              <button className="mini quitar" onClick={() => quitarAusencia(a.id)} disabled={!!ocupado} aria-label={`Quitar la ausencia de ${nombre(a.profesor_id)} del ${fechaNumerica(a.fecha)}`}><IconoQuitar /></button>
            </li>
          ))}
        </ul>
      ) : <p>Nadie ha marcado ausencias. Para añadir la de otro profesor, toca el día en el calendario.</p>}
    </section>
  </>;
}

