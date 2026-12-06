import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import { mensajeErrorBD } from '../../lib/errores';
import { BotonesFila, Seccion, contar, idsQuitados, listaNombres, mover, nuevoId, plural, repetido, useEditable } from './comun';

type Fila = { id: string; nombre: string; color: string; indicadores: string };

const aLineas = (texto: string) => texto.split('\n').map(s => s.trim()).filter(Boolean);

async function cargar(): Promise<Fila[]> {
  const { data, error } = await supabase!.from('niveles').select('id, nombre, color, indicadores').order('orden').order('nombre');
  if (error) throw new Error(mensajeErrorBD(error));
  return data.map(n => ({ id: n.id, nombre: n.nombre, color: n.color, indicadores: (n.indicadores ?? []).join('\n') }));
}

export default function SeccionNiveles() {
  const ed = useEditable('niveles', cargar);
  const [comprobando, setComprobando] = useState<string | null>(null);
  const filas = ed.borrador;

  const cambiar = (i: number, c: Partial<Fila>) => ed.editar(l => l.map((f, j) => (j === i ? { ...f, ...c } : f)));

  const quitar = async (i: number) => {
    const f = filas![i];
    const guardado = ed.original!.some(o => o.id === f.id);
    if (guardado) {
      setComprobando(f.id);
      try {
        const [alumnos, grupos] = await Promise.all([contar('alumnos', 'nivel_id', f.id), contar('grupos', 'nivel_id', f.id)]);
        if (alumnos + grupos > 0) {
          const uso = [alumnos && plural(alumnos, 'alumno', 'alumnos'), grupos && plural(grupos, 'grupo', 'grupos')].filter(Boolean).join(' y ');
          ed.avisar(`No se puede borrar «${f.nombre}»: tiene ${uso}. Cámbialos antes a otro nivel.`);
          return;
        }
      } catch (e) {
        ed.avisar(e instanceof Error ? e.message : 'No se ha podido comprobar si el nivel está en uso.');
        return;
      } finally {
        setComprobando(null);
      }
    }
    ed.editar(l => l.filter((_, j) => j !== i));
  };

  const guardar = () => ed.guardar(async (b, o) => {
    if (!b.length) return 'Tiene que haber al menos un nivel.';
    if (b.some(f => !f.nombre.trim())) return 'Todos los niveles necesitan un nombre.';
    const rep = repetido(b.map(f => f.nombre));
    if (rep) return `Hay dos niveles con el nombre «${rep}».`;
    const quitados = idsQuitados(o, b);
    if (quitados.length && !window.confirm(`Se borrará ${quitados.length === 1 ? 'el nivel' : 'los niveles'} ${listaNombres(quitados.map(q => q.nombre))}. ¿Continuar?`)) return 'No se ha guardado nada.';
    if (quitados.length) {
      const { error } = await supabase!.from('niveles').delete().in('id', quitados.map(q => q.id));
      if (error) return mensajeErrorBD(error, { enUso: 'Algún nivel que quieres borrar ya tiene alumnos o grupos.' });
    }
    const { error } = await supabase!.from('niveles').upsert(b.map((f, i) => ({
      id: f.id, nombre: f.nombre.trim(), color: f.color, orden: i + 1, indicadores: aLineas(f.indicadores)
    })));
    return error ? mensajeErrorBD(error) : null;
  });

  return (
    <Seccion titulo="Niveles" ed={ed} onGuardar={guardar}
      descripcion="Ordenados de menor a mayor. Un nivel con alumnos o grupos no se puede borrar. Los indicadores de cada nivel son los aspectos que se valoran en la evaluación trimestral.">
      {filas && <>
        <div className="lista">
          {filas.map((f, i) => (
            <div className="item" key={f.id}>
              <div className="fila">
                <input type="color" className="color" value={f.color} aria-label={`Color de ${f.nombre || 'nivel nuevo'}`}
                  onChange={e => cambiar(i, { color: e.target.value.toUpperCase() })} />
                <input className="inp" value={f.nombre} maxLength={40} placeholder="Nombre del nivel" aria-label="Nombre del nivel"
                  onChange={e => cambiar(i, { nombre: e.target.value })} />
                <BotonesFila nombre={f.nombre} i={i} total={filas.length}
                  onMover={(a, z) => ed.editar(l => mover(l, a, z))}
                  onQuitar={() => quitar(i)} quitarBloqueado={comprobando === f.id} />
              </div>
              <details className="det">
                <summary>Indicadores de evaluación · {aLineas(f.indicadores).length}</summary>
                <textarea className="inp" rows={7} value={f.indicadores} aria-label={`Indicadores de ${f.nombre}`}
                  placeholder="Escribe un indicador por línea"
                  onChange={e => cambiar(i, { indicadores: e.target.value })} />
                <span className="sm muted">Uno por línea. Las evaluaciones ya hechas no cambian aunque edites esta lista.</span>
              </details>
            </div>
          ))}
        </div>
        <button className="btn sm ghost" type="button"
          onClick={() => ed.editar(l => [...l, { id: nuevoId(), nombre: '', color: '#6F8F80', indicadores: '' }])}>
          + Añadir nivel
        </button>
      </>}
    </Seccion>
  );
}
