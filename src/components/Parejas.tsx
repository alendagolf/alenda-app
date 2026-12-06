import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { DIAS, hoyISO, sumarDias } from '../lib/fechas';
import { usePerfil } from '../lib/sesion';
import { confirmarSalida, useCambiosPendientes } from '../lib/cambiosPendientes';
import { hora, nombreBloque, profesorDe, seSolapan, type DatosGrupos, type Grupo, type Pareja } from '../lib/grupos';
import { IconoQuitar } from './Iconos';

const franja = (g: Grupo) => `${DIAS[g.dia_semana]} ${hora(g.hora_inicio)}–${hora(g.hora_fin)}`;
const mismaHora = (a: Grupo, b: Grupo) => a.dia_semana === b.dia_semana && a.hora_inicio === b.hora_inicio && a.hora_fin === b.hora_fin;

/** Parejas de rotación semanal: dos grupos a la misma hora cuyos profesores se intercambian cada semana. */
export default function Parejas({ datos, onCambiado }: { datos: DatosGrupos; onCambiado: () => Promise<void> }) {
  const esAdmin = usePerfil().rol === 'admin';
  const [nueva, setNueva] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const hoy = hoyISO();
  const nombre = (id: string | null) => datos.profesores.find(p => p.id === id)?.nombre ?? '—';

  const lista = datos.parejas
    .map(p => ({ p, gs: datos.grupos.filter(g => g.pareja_id === p.id).sort((a, b) => (a.pareja_lado ?? 0) - (b.pareja_lado ?? 0)) }))
    .filter(x => x.gs.length)
    .sort((a, b) => a.gs[0].dia_semana - b.gs[0].dia_semana || a.gs[0].hora_inicio.localeCompare(b.gs[0].hora_inicio));
  if (!esAdmin && !lista.length) return null;

  const intercambiar = async (p: Pareja) => {
    setOcupado(p.id); setMensaje(null);
    const { error } = await supabase!.from('parejas_rotacion').update({ profesor_1: p.profesor_2, profesor_2: p.profesor_1 }).eq('id', p.id);
    if (error) setMensaje({ ok: false, texto: mensajeErrorBD(error) });
    else { await onCambiado(); setMensaje({ ok: true, texto: 'Pareja intercambiada: cambia quién da cada grupo esta semana y las siguientes.' }); }
    setOcupado(null);
  };
  const deshacer = async (p: Pareja, gs: Grupo[]) => {
    if (!window.confirm(`Se deshará la pareja del ${franja(gs[0]).toLowerCase()}. Los dos grupos quedarán «Sin profesor fijo»: asígnales profesor en cada grupo. ¿Continuar?`)) return;
    setOcupado(p.id); setMensaje(null);
    const { error } = await supabase!.from('parejas_rotacion').delete().eq('id', p.id);
    if (error) setMensaje({ ok: false, texto: mensajeErrorBD(error) });
    else { await onCambiado(); setMensaje({ ok: true, texto: 'Pareja deshecha.' }); }
    setOcupado(null);
  };

  return (
    <section className="card parejas" aria-label="Parejas de rotación semanal">
      <div className="sec-t">
        <h3>Parejas de rotación semanal</h3>
        {esAdmin && <button className="btn sm" onClick={() => { setMensaje(null); setNueva(true); }}>+ Nueva pareja</button>}
      </div>
      <p>Dos grupos a la misma hora con dos profesores que se intercambian los grupos cada semana.</p>
      {!lista.length && <p className="sm muted">Todavía no hay parejas. Por ejemplo: martes de 17:30 a 18:30, Juan Pedro y Castro.</p>}
      {lista.map(({ p, gs }) => (
        <div className="pareja" key={p.id}>
          <b>{franja(gs[0])}</b>
          <ul>
            {gs.map(g => (
              <li key={g.id}>
                <span className="punto" style={{ background: datos.niveles.find(n => n.id === g.nivel_id)?.color }} />
                <span><b>{nombreBloque(datos, g)}</b><br />
                  <span className="sm muted">Esta semana: {nombre(profesorDe(datos, g, hoy))} · la que viene: {nombre(profesorDe(datos, g, sumarDias(hoy, 7)))}</span></span>
              </li>
            ))}
          </ul>
          {gs.length < 2 && <p className="sm muted">Falta el otro grupo de la pareja: deshazla y vuelve a crearla.</p>}
          {esAdmin && (
            <div className="botones-nota">
              <button className="btn sm ghost" onClick={() => intercambiar(p)} disabled={ocupado === p.id}>Intercambiar</button>
              <button className="btn sm peligro" onClick={() => deshacer(p, gs)} disabled={ocupado === p.id}>Deshacer pareja</button>
            </div>
          )}
        </div>
      ))}
      {mensaje && <p className={mensaje.ok ? 'ok-msg' : 'error'} role="status">{mensaje.texto}</p>}
      {nueva && <HojaNuevaPareja datos={datos} onCerrar={() => setNueva(false)}
        onCreada={async () => { await onCambiado(); setNueva(false); setMensaje({ ok: true, texto: 'Pareja creada. Cada semana se intercambian los grupos.' }); }} />}
    </section>
  );
}

function HojaNuevaPareja({ datos, onCerrar, onCreada }: { datos: DatosGrupos; onCerrar: () => void; onCreada: () => Promise<void> }) {
  const libres = datos.grupos.filter(g => !g.pareja_id);
  // Grupos que tienen al menos otro grupo libre el mismo día y a la misma hora
  const candidatos = libres.filter(g => libres.some(o => o.id !== g.id && mismaHora(g, o)));
  const [g1, setG1] = useState('');
  const [g2, setG2] = useState('');
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hayCambios = !!(g1 || g2 || p1 || p2);
  useCambiosPendientes('pareja', hayCambios);

  const cerrar = () => { if (confirmarSalida()) onCerrar(); };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const grupo = (id: string) => datos.grupos.find(g => g.id === id);
  const primero = grupo(g1);
  const segundos = primero ? libres.filter(o => o.id !== primero.id && mismaHora(primero, o)) : [];
  const activos = datos.profesores.filter(p => p.activo);
  const etiqueta = (g: Grupo) => `${franja(g)} · ${nombreBloque(datos, g)}`;

  const elegirPrimero = (id: string) => {
    setG1(id); setError(null);
    const g = grupo(id);
    const otros = g ? libres.filter(o => o.id !== g.id && mismaHora(g, o)) : [];
    const otro = otros.length === 1 ? otros[0] : null;
    setG2(otro?.id ?? '');
    // Si los grupos ya tenían profesor fijo, se proponen como punto de partida
    setP1(g?.profesor_id ?? ''); setP2(otro?.profesor_id ?? '');
  };

  const crear = async () => {
    if (!primero || !g2) return setError('Elige los dos grupos de la pareja.');
    if (!p1 || !p2) return setError('Elige qué profesor da cada grupo esta semana.');
    if (p1 === p2) return setError('Tienen que ser dos profesores distintos.');
    const choque = datos.grupos.find(g => g.id !== g1 && g.id !== g2 && g.profesor_id && [p1, p2].includes(g.profesor_id)
      && g.dia_semana === primero.dia_semana && seSolapan(g, primero));
    if (choque && !window.confirm(`${datos.profesores.find(p => p.id === choque.profesor_id)?.nombre} ya tiene otro grupo a esa hora (${hora(choque.hora_inicio)}–${hora(choque.hora_fin)}). ¿Crear la pareja de todas formas?`)) return;
    setOcupado(true); setError(null);
    const { error } = await supabase!.rpc('crear_pareja_rotacion', { grupo_1: g1, grupo_2: g2, profesor_1: p1, profesor_2: p2 });
    if (error) { setOcupado(false); setError(mensajeErrorBD(error)); return; }
    await onCreada();
  };

  const profe = (id: string) => datos.profesores.find(p => p.id === id)?.nombre;
  const segundo = grupo(g2);

  return (
    <div className="hoja-fondo" onClick={e => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="pareja-titulo">
        <div className="hoja-cab">
          <div>
            <div className="antetitulo">Rotación semanal</div>
            <h2 id="pareja-titulo">Nueva pareja</h2>
          </div>
          <button className="iconbtn" onClick={cerrar} aria-label="Cerrar"><IconoQuitar /></button>
        </div>
        <div className="hoja-cuerpo">
          {!candidatos.length ? (
            <p className="sm muted">No hay dos grupos libres el mismo día y a la misma hora. Crea antes los dos grupos en «Por día» (mismo día, misma hora de inicio y de fin).</p>
          ) : <div className="form-grupo">
            <label className="fld"><span>Primer grupo</span>
              <select className="inp" value={g1} onChange={e => elegirPrimero(e.target.value)}>
                <option value="">Elegir grupo…</option>
                {candidatos.map(g => <option key={g.id} value={g.id}>{etiqueta(g)}</option>)}
              </select></label>
            <label className="fld"><span>Segundo grupo (misma hora)</span>
              <select className="inp" value={g2} disabled={!primero} onChange={e => { setG2(e.target.value); setError(null); }}>
                <option value="">Elegir grupo…</option>
                {segundos.map(g => <option key={g.id} value={g.id}>{etiqueta(g)}</option>)}
              </select></label>
            <label className="fld"><span>Esta semana da el primer grupo</span>
              <select className="inp" value={p1} onChange={e => { setP1(e.target.value); setError(null); }}>
                <option value="">Elegir profesor…</option>
                {activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select></label>
            <label className="fld"><span>Esta semana da el segundo grupo</span>
              <select className="inp" value={p2} onChange={e => { setP2(e.target.value); setError(null); }}>
                <option value="">Elegir profesor…</option>
                {activos.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select></label>
            {primero && segundo && p1 && p2 && p1 !== p2 && (
              <p className="pareja-info">
                Esta semana: <b>{profe(p1)}</b> con {nombreBloque(datos, primero)} y <b>{profe(p2)}</b> con {nombreBloque(datos, segundo)}.
                <br />La semana que viene se intercambian, y así cada semana.
              </p>
            )}
          </div>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="hoja-pie">
          <button className="btn ghost" onClick={cerrar} disabled={ocupado}>Cancelar</button>
          <button className="btn" onClick={crear} disabled={ocupado || !candidatos.length}>{ocupado ? 'Guardando…' : 'Crear pareja'}</button>
        </div>
      </div>
    </div>
  );
}
