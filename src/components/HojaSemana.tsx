import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { fechaCorta, sumarDias } from '../lib/fechas';
import { confirmarSalida, useCambiosPendientes } from '../lib/cambiosPendientes';
import { etiquetaCorta, type DatosGrupos } from '../lib/grupos';
import {
  claseSemana, contenidoPorDefecto, fichasPara, gruposDelBloque, nombreDeBloque, type Bloque, type DatosProgramacion
} from '../lib/programacion';
import { IconoQuitar } from './Iconos';
import { VerFicha, estiloContenido } from './FichaVista';

export const textoSemana = (lunes: string) => `Semana del ${fechaCorta(lunes)} al ${fechaCorta(sumarDias(lunes, 6))}`;

/** Hoja de una casilla de la programación: qué trabaja un bloque una semana, con su ficha. */
export default function HojaSemana({ datos, prog, bloque, semana, puedeEditar, onCerrar, onGuardado }: {
  datos: DatosGrupos; prog: DatosProgramacion; bloque: Bloque; semana: string; puedeEditar: boolean;
  onCerrar: () => void; onGuardado: (texto: string) => Promise<void>;
}) {
  const clase = claseSemana(prog, datos.niveles, bloque, semana);
  const defecto = contenidoPorDefecto(prog, datos.niveles, bloque, semana);
  const inicial = { contenido: clase?.contenido.id ?? '', ficha: clase?.fila?.ficha_id ?? '', nota: clase?.nota ?? '' };
  const [form, setForm] = useState(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hayCambios = puedeEditar && JSON.stringify(form) !== JSON.stringify(inicial);
  useCambiosPendientes('semana', hayCambios);

  const cerrar = () => { if (!hayCambios || confirmarSalida()) onCerrar(); };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  const nombre = nombreDeBloque(datos.niveles, bloque);
  const grupos = gruposDelBloque(datos, bloque);
  const contenido = prog.contenidos.find(c => c.id === form.contenido) ?? null;
  const posibles = contenido ? fichasPara(prog, contenido.id, bloque) : [];
  const fichaVista = form.ficha ? prog.fichas.find(f => f.id === form.ficha) ?? null : posibles[0] ?? null;
  const n = datos.niveles.find(x => x.id === bloque.nivel_id);

  const elegirContenido = (id: string) => {
    setError(null);
    // Si la ficha elegida no es de este contenido, se vuelve a la automática
    setForm(f => ({ ...f, contenido: id, ficha: prog.fichas.find(x => x.id === f.ficha)?.contenido_id === id ? f.ficha : '' }));
  };

  const borrarFila = async () => {
    const { error } = await supabase!.from('programacion').delete()
      .eq('semana', semana).eq('nivel_id', bloque.nivel_id).eq('publico', bloque.publico);
    return error;
  };

  const guardar = async () => {
    if (!contenido) return setError('Elige el contenido de la semana.');
    setOcupado(true); setError(null);
    // Si queda igual que el ciclo, sin ficha elegida ni indicaciones, no hace falta guardar nada a mano
    const comoCiclo = contenido.id === defecto?.id && !form.ficha && !form.nota.trim();
    const { error } = comoCiclo
      ? clase?.fila ? { error: await borrarFila() } : { error: null }
      : await supabase!.from('programacion').upsert({
          semana, nivel_id: bloque.nivel_id, publico: bloque.publico, contenido_id: contenido.id,
          ficha_id: form.ficha || null, nota: form.nota.trim()
        }, { onConflict: 'semana,nivel_id,publico' });
    if (error) { setOcupado(false); setError(mensajeErrorBD(error)); return; }
    await onGuardado(`${nombre}: ${contenido.nombre.toLowerCase()} en la ${textoSemana(semana).toLowerCase()}.`);
  };

  const volverAlCiclo = async () => {
    setOcupado(true); setError(null);
    const error = await borrarFila();
    if (error) { setOcupado(false); setError(mensajeErrorBD(error)); return; }
    await onGuardado(`${nombre} vuelve al ciclo en la ${textoSemana(semana).toLowerCase()}.`);
  };

  return (
    <div className="hoja-fondo" onClick={e => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="semana-titulo" style={{ ['--lv' as string]: n?.color }}>
        <div className="hoja-cab">
          <div>
            <div className="antetitulo">{textoSemana(semana)}</div>
            <h2 id="semana-titulo">{nombre}</h2>
            <div className="sm muted">{grupos.length ? `Grupos: ${grupos.map(etiquetaCorta).join(' · ')}` : 'Sin grupos que sigan la programación'}</div>
          </div>
          <button className="iconbtn" onClick={cerrar} aria-label="Cerrar"><IconoQuitar /></button>
        </div>

        <div className="hoja-cuerpo">
          {puedeEditar ? (
            <div className="form-grupo">
              <div className="fld"><span>Contenido</span>
                <div className="seg" role="group" aria-label="Contenido">
                  {prog.contenidos.map(c => (
                    <button key={c.id} type="button" className="segbtn ct" style={estiloContenido(c)} aria-pressed={form.contenido === c.id}
                      onClick={() => elegirContenido(c.id)}>{c.nombre}</button>
                  ))}
                </div>
                {contenido && <span className="sm muted zona">Zona: {contenido.zona || 'sin indicar'}{contenido.id === defecto?.id ? ' · es el que toca según el ciclo' : ` · el ciclo proponía ${defecto?.nombre ?? '—'}`}</span>}
              </div>
              <label className="fld"><span>Ficha de sesión</span>
                <select className="inp" value={form.ficha} onChange={e => { setForm(f => ({ ...f, ficha: e.target.value })); setError(null); }}>
                  <option value="">{posibles.length ? `Automática: ${posibles[0].titulo}` : 'Automática (no hay fichas de este contenido)'}</option>
                  {posibles.map(f => <option key={f.id} value={f.id}>{f.titulo}</option>)}
                </select></label>
              <label className="fld"><span>Indicaciones para esta semana (opcional)</span>
                <textarea className="inp" rows={2} maxLength={500} value={form.nota} placeholder="Por ejemplo: terminar con el juego de puntos"
                  onChange={e => { setForm(f => ({ ...f, nota: e.target.value })); setError(null); }} /></label>
            </div>
          ) : clase && (
            <dl className="datos">
              <dt>Contenido</dt><dd>{clase.contenido.nombre}</dd>
              <dt>Zona</dt><dd>{clase.contenido.zona || 'Sin indicar'}</dd>
              {clase.nota && <><dt>Indicaciones</dt><dd>{clase.nota}</dd></>}
            </dl>
          )}

          <section className="ficha-semana" aria-label="Ficha de sesión">
            <div className="sec-t"><h2>{fichaVista ? fichaVista.titulo : 'Ficha de sesión'}</h2>{fichaVista && !form.ficha && <span>automática</span>}</div>
            {fichaVista ? <VerFicha ficha={fichaVista} />
              : <p className="sm muted">Todavía no hay ninguna ficha de {contenido?.nombre.toLowerCase() ?? 'este contenido'} para este nivel. Se crean en Programación → Fichas.</p>}
          </section>

          {!puedeEditar && <p className="sm muted">La programación la preparan Juan Pedro y Castro.</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>

        <div className="hoja-pie">
          {puedeEditar && clase?.fila && !hayCambios
            ? <button className="btn ghost" onClick={volverAlCiclo} disabled={ocupado}>Volver al ciclo</button>
            : <button className="btn ghost" onClick={cerrar} disabled={ocupado}>{hayCambios ? 'Cancelar' : 'Cerrar'}</button>}
          {puedeEditar && <button className="btn" onClick={guardar} disabled={ocupado || !hayCambios}>{ocupado ? 'Guardando…' : 'Guardar'}</button>}
        </div>
      </div>
    </div>
  );
}
