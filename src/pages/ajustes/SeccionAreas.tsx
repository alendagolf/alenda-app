import { supabase } from '../../lib/supabase';
import { mensajeErrorBD } from '../../lib/errores';
import { BotonesFila, Seccion, idsQuitados, listaNombres, mover, nuevoId, repetido, useEditable } from './comun';

type Fila = { id: string; nombre: string };

async function cargar(): Promise<Fila[]> {
  const { data, error } = await supabase!.from('areas_notas').select('id, nombre').order('orden').order('nombre');
  if (error) throw new Error(mensajeErrorBD(error));
  return data as Fila[];
}

export default function SeccionAreas() {
  const ed = useEditable('areas', cargar);
  const filas = ed.borrador;

  const guardar = () => ed.guardar(async (b, o) => {
    if (!b.length) return 'Tiene que haber al menos un área.';
    if (b.some(f => !f.nombre.trim())) return 'Todas las áreas necesitan un nombre.';
    const rep = repetido(b.map(f => f.nombre));
    if (rep) return `El área «${rep}» está repetida.`;
    const quitados = idsQuitados(o, b);
    if (quitados.length && !window.confirm(`Se quitará ${quitados.length === 1 ? 'el área' : 'las áreas'} ${listaNombres(quitados.map(q => q.nombre))}. Las notas ya escritas no se borran. ¿Continuar?`)) return 'No se ha guardado nada.';
    if (quitados.length) {
      const { error } = await supabase!.from('areas_notas').delete().in('id', quitados.map(q => q.id));
      if (error) return mensajeErrorBD(error);
    }
    const { error } = await supabase!.from('areas_notas').upsert(b.map((f, i) => ({ id: f.id, nombre: f.nombre.trim(), orden: i + 1 })));
    return error ? mensajeErrorBD(error, { duplicado: 'Hay dos áreas con el mismo nombre.' }) : null;
  });

  return (
    <Seccion titulo="Áreas de las notas técnicas" ed={ed} onGuardar={guardar}
      descripcion="Las áreas en las que se ordenan las notas de cada alumno. Si cambias o quitas un área, las notas ya escritas conservan su nombre anterior.">
      {filas && <>
        <div className="lista">
          {filas.map((f, i) => (
            <div className="fila" key={f.id}>
              <input className="inp" value={f.nombre} maxLength={40} placeholder="Nombre del área" aria-label="Nombre del área"
                onChange={e => ed.editar(l => l.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} />
              <BotonesFila nombre={f.nombre} i={i} total={filas.length}
                onMover={(a, z) => ed.editar(l => mover(l, a, z))}
                onQuitar={() => ed.editar(l => l.filter((_, j) => j !== i))} />
            </div>
          ))}
        </div>
        <button className="btn sm ghost" type="button" onClick={() => ed.editar(l => [...l, { id: nuevoId(), nombre: '' }])}>+ Añadir área</button>
      </>}
    </Seccion>
  );
}
