import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { mensajeErrorBD } from '../lib/errores';
import { confirmarSalida, useCambiosPendientes } from '../lib/cambiosPendientes';
import { PUBLICOS, type Nivel, type Publico } from '../lib/grupos';
import type { DatosProgramacion, Ficha } from '../lib/programacion';
import { IconoQuitar } from './Iconos';
import { VerFicha, estiloContenido, paraQuien } from './FichaVista';

type Form = Omit<Ficha, 'id' | 'nivel_id' | 'publico'> & { nivel_id: string; publico: Publico | '' };

const TEXTOS: { k: 'objetivo' | 'metodologia' | 'ejercicios' | 'material'; t: string; ayuda: string; filas: number }[] = [
  { k: 'objetivo', t: 'Objetivo', ayuda: 'Qué tienen que conseguir los alumnos en esta sesión', filas: 2 },
  { k: 'metodologia', t: 'Metodología y sistema', ayuda: 'Cómo se organiza la clase: calentamiento, bloques, rotaciones, sistema de trabajo…', filas: 4 },
  { k: 'ejercicios', t: 'Ejercicios y juegos', ayuda: 'Un ejercicio por línea, con su tiempo si quieres', filas: 5 },
  { k: 'material', t: 'Material', ayuda: 'Conos, aros, varillas de alineación…', filas: 2 }
];

/** Hoja para ver, crear o editar una ficha de sesión. */
export default function HojaFicha({ prog, niveles, fichaId, contenidoInicial, puedeEditar, onCerrar, onCambiado }: {
  prog: DatosProgramacion; niveles: Nivel[]; fichaId: string | null; contenidoInicial?: string; puedeEditar: boolean;
  onCerrar: () => void; onCambiado: (texto: string) => Promise<void>;
}) {
  const ficha = fichaId ? prog.fichas.find(f => f.id === fichaId) ?? null : null;
  const inicial: Form = ficha
    ? { ...ficha, nivel_id: ficha.nivel_id ?? '', publico: ficha.publico ?? '' }
    : { titulo: '', contenido_id: contenidoInicial ?? prog.contenidos[0]?.id ?? '', nivel_id: '', publico: '', objetivo: '', metodologia: '', ejercicios: '', material: '', enlace: '' };
  const [form, setForm] = useState<Form>(inicial);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hayCambios = puedeEditar && JSON.stringify(form) !== JSON.stringify(inicial);
  useCambiosPendientes('ficha', hayCambios);

  const cerrar = () => { if (!hayCambios || confirmarSalida()) onCerrar(); };
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') cerrar(); };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });
  const cambiar = (c: Partial<Form>) => { setForm(f => ({ ...f, ...c })); setError(null); };
  const contenido = prog.contenidos.find(c => c.id === form.contenido_id);

  const guardar = async () => {
    const titulo = form.titulo.trim(), enlace = form.enlace.trim();
    if (!titulo) return setError('Escribe un título para la ficha.');
    if (!form.contenido_id) return setError('Elige el contenido de la ficha.');
    if (enlace && !/^https:\/\/\S+$/i.test(enlace)) return setError('El enlace tiene que empezar por https:// (por ejemplo, el enlace para compartir de Google Drive).');
    setOcupado(true); setError(null);
    const fila = {
      titulo, contenido_id: form.contenido_id, nivel_id: form.nivel_id || null, publico: form.publico || null,
      objetivo: form.objetivo.trim(), metodologia: form.metodologia.trim(), ejercicios: form.ejercicios.trim(), material: form.material.trim(), enlace
    };
    const { error } = ficha
      ? await supabase!.from('fichas').update(fila).eq('id', ficha.id)
      : await supabase!.from('fichas').insert(fila);
    if (error) { setOcupado(false); setError(mensajeErrorBD(error)); return; }
    await onCambiado(ficha ? `Ficha «${titulo}» guardada.` : `Ficha «${titulo}» creada.`);
  };

  const eliminar = async () => {
    if (!ficha) return;
    const usos = prog.filas.filter(f => f.ficha_id === ficha.id).length;
    if (!window.confirm(`Se eliminará la ficha «${ficha.titulo}».` +
      (usos ? ` ${usos === 1 ? 'La semana que la usaba pasará' : `Las ${usos} semanas que la usaban pasarán`} a la ficha automática.` : '') + ' ¿Continuar?')) return;
    setOcupado(true); setError(null);
    const { error } = await supabase!.from('fichas').delete().eq('id', ficha.id);
    if (error) { setOcupado(false); setError(mensajeErrorBD(error)); return; }
    await onCambiado(`Ficha «${ficha.titulo}» eliminada.`);
  };

  return (
    <div className="hoja-fondo" onClick={e => { if (e.target === e.currentTarget) cerrar(); }}>
      <div className="hoja" role="dialog" aria-modal="true" aria-labelledby="ficha-titulo" style={{ ['--lv' as string]: contenido?.color }}>
        <div className="hoja-cab">
          <div>
            <div className="antetitulo">{ficha ? 'Ficha de sesión' : 'Nueva ficha de sesión'}</div>
            <h2 id="ficha-titulo">{ficha ? ficha.titulo : form.titulo.trim() || 'Nueva ficha'}</h2>
            {ficha && <div className="sm muted">{contenido?.nombre} · {paraQuien(ficha, niveles)}</div>}
          </div>
          <button className="iconbtn" onClick={cerrar} aria-label="Cerrar"><IconoQuitar /></button>
        </div>

        <div className="hoja-cuerpo">
          {puedeEditar ? (
            <div className="form-grupo">
              <label className="fld"><span>Título</span>
                <input className="inp" maxLength={120} value={form.titulo} placeholder="Por ejemplo: Putt corto · puerta y escalera" onChange={e => cambiar({ titulo: e.target.value })} /></label>
              <div className="fld"><span>Contenido</span>
                <div className="seg" role="group" aria-label="Contenido de la ficha">
                  {prog.contenidos.map(c => (
                    <button key={c.id} type="button" className="segbtn ct" style={estiloContenido(c)} aria-pressed={form.contenido_id === c.id}
                      onClick={() => cambiar({ contenido_id: c.id })}>{c.nombre}</button>
                  ))}
                </div></div>
              <label className="fld"><span>Nivel</span>
                <select className="inp" value={form.nivel_id} onChange={e => cambiar({ nivel_id: e.target.value })}>
                  <option value="">Todos los niveles</option>
                  {niveles.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select></label>
              <div className="fld"><span>Para</span>
                <div className="seg" role="group" aria-label="Público de la ficha">
                  {([['', 'Niños y adultos'], ['ninos', PUBLICOS.ninos], ['adultos', PUBLICOS.adultos]] as const).map(([v, t]) => (
                    <button key={v} type="button" className="segbtn" aria-pressed={form.publico === v} onClick={() => cambiar({ publico: v })}>{t}</button>
                  ))}
                </div></div>
              {TEXTOS.map(x => (
                <label key={x.k} className="fld"><span>{x.t}</span>
                  <textarea className="inp" rows={x.filas} maxLength={4000} value={form[x.k]} placeholder={x.ayuda} onChange={e => cambiar({ [x.k]: e.target.value })} /></label>
              ))}
              <label className="fld"><span>Enlace al documento (opcional)</span>
                <input className="inp" type="url" inputMode="url" maxLength={500} value={form.enlace} placeholder="https://drive.google.com/…" onChange={e => cambiar({ enlace: e.target.value })} />
                <span className="sm muted">Por ejemplo, el PDF del programa en Google Drive («Compartir» → «Copiar enlace»).</span></label>
            </div>
          ) : ficha && <VerFicha ficha={ficha} />}

          {error && <p className="error" role="alert">{error}</p>}
          {puedeEditar && ficha && <button className="btn sm peligro" onClick={eliminar} disabled={ocupado}>Eliminar ficha</button>}
        </div>

        <div className="hoja-pie">
          <button className="btn ghost" onClick={cerrar} disabled={ocupado}>{hayCambios ? 'Cancelar' : 'Cerrar'}</button>
          {puedeEditar && <button className="btn" onClick={guardar} disabled={ocupado || (!!ficha && !hayCambios)}>{ocupado ? 'Guardando…' : ficha ? 'Guardar cambios' : 'Crear ficha'}</button>}
        </div>
      </div>
    </div>
  );
}
