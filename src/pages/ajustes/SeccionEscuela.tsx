import { supabase } from '../../lib/supabase';
import { mensajeErrorBD } from '../../lib/errores';
import { useEscuela } from '../../lib/escuela';
import { Seccion, useEditable } from './comun';

type Datos = { nombre: string; aforo: string };

async function cargar(): Promise<Datos> {
  const { data, error } = await supabase!.from('escuela').select('nombre, aforo_defecto').maybeSingle();
  if (error || !data) throw new Error(mensajeErrorBD(error));
  return { nombre: data.nombre, aforo: String(data.aforo_defecto) };
}

export default function SeccionEscuela() {
  const ed = useEditable('escuela', cargar);
  const { recargarEscuela } = useEscuela();
  const b = ed.borrador;

  const guardar = () => ed.guardar(async d => {
    const nombre = d.nombre.trim();
    const aforo = Number(d.aforo);
    if (!nombre) return 'Escribe el nombre de la escuela.';
    if (!Number.isInteger(aforo) || aforo < 1 || aforo > 40) return 'El aforo por defecto tiene que ser un número entre 1 y 40.';
    const { error } = await supabase!.from('escuela').update({ nombre, aforo_defecto: aforo }).eq('id', true);
    if (error) return mensajeErrorBD(error);
    await recargarEscuela();
    return null;
  });

  return (
    <Seccion titulo="Escuela" ed={ed} onGuardar={guardar}>
      {b && <>
        <label className="fld"><span>Nombre de la escuela</span>
          <input className="inp" value={b.nombre} maxLength={80}
            onChange={e => ed.editar(x => ({ ...x, nombre: e.target.value }))} /></label>
        <label className="fld"><span>Aforo por defecto de los grupos nuevos (de 1 a 40)</span>
          <input className="inp corto" type="number" inputMode="numeric" min={1} max={40} value={b.aforo}
            onChange={e => ed.editar(x => ({ ...x, aforo: e.target.value }))} /></label>
      </>}
    </Seccion>
  );
}
