import { supabase } from '../../lib/supabase';
import { mensajeErrorBD } from '../../lib/errores';
import { fechaNumerica, hoyISO, sumarDias } from '../../lib/fechas';
import { periodoActual, type Periodo } from '../../lib/periodos';
import { BotonesFila, Seccion, idsQuitados, listaNombres, nuevoId, repetido, useEditable } from './comun';

async function cargar(): Promise<Periodo[]> {
  const { data, error } = await supabase!.from('periodos').select('id, nombre, inicio, fin').order('inicio');
  if (error) throw new Error(mensajeErrorBD(error));
  return data as Periodo[];
}

export default function SeccionPeriodos() {
  const ed = useEditable('periodos', cargar);
  const filas = ed.borrador;
  const actual = filas ? periodoActual(filas, hoyISO()) : null;

  const cambiar = (i: number, c: Partial<Periodo>) => ed.editar(l => l.map((f, j) => (j === i ? { ...f, ...c } : f)));

  const anadir = () => ed.editar(l => {
    const ultimo = [...l].filter(p => p.fin).sort((a, b) => a.fin.localeCompare(b.fin)).pop();
    const inicio = ultimo ? sumarDias(ultimo.fin, 1) : hoyISO();
    return [...l, { id: nuevoId(), nombre: '', inicio, fin: sumarDias(inicio, 89) }];
  });

  const guardar = () => ed.guardar(async (b, o) => {
    if (b.some(p => !p.nombre.trim())) return 'Todos los periodos necesitan un nombre.';
    const rep = repetido(b.map(p => p.nombre));
    if (rep) return `Hay dos periodos con el nombre «${rep}».`;
    const sinFecha = b.find(p => !p.inicio || !p.fin);
    if (sinFecha) return `Falta la fecha de inicio o de fin de «${sinFecha.nombre.trim()}».`;
    const alReves = b.find(p => p.fin < p.inicio);
    if (alReves) return `«${alReves.nombre.trim()}» termina antes de empezar. Revisa sus fechas.`;
    const orden = [...b].sort((x, y) => x.inicio.localeCompare(y.inicio));
    for (let i = 1; i < orden.length; i++) {
      if (orden[i].inicio <= orden[i - 1].fin) return `«${orden[i - 1].nombre.trim()}» y «${orden[i].nombre.trim()}» se solapan. Un día solo puede pertenecer a un periodo.`;
    }
    const quitados = idsQuitados(o, b);
    if (quitados.length && !window.confirm(`Se borrará ${quitados.length === 1 ? 'el periodo' : 'los periodos'} ${listaNombres(quitados.map(q => q.nombre))}. ¿Continuar?`)) return 'No se ha guardado nada.';
    if (quitados.length) {
      const { error } = await supabase!.from('periodos').delete().in('id', quitados.map(q => q.id));
      if (error) return mensajeErrorBD(error, { enUso: 'Algún periodo que quieres borrar ya tiene evaluaciones.' });
    }
    const { error } = await supabase!.from('periodos').upsert(b.map(p => ({ id: p.id, nombre: p.nombre.trim(), inicio: p.inicio, fin: p.fin })));
    return error ? mensajeErrorBD(error) : null;
  });

  return (
    <Seccion titulo="Periodos de evaluación" ed={ed} onGuardar={guardar}
      descripcion="Los trimestres en los que se hacen las evaluaciones y los informes. El periodo actual es el que incluye la fecha de hoy.">
      {filas && <>
        <div className="lista">
          {filas.map((p, i) => (
            <div className="item" key={p.id}>
              <div className="fila">
                <input className="inp" value={p.nombre} maxLength={60} placeholder="Nombre del periodo" aria-label="Nombre del periodo"
                  onChange={e => cambiar(i, { nombre: e.target.value })} />
                <BotonesFila nombre={p.nombre} i={i} total={filas.length} onQuitar={() => ed.editar(l => l.filter((_, j) => j !== i))} />
              </div>
              <div className="fechas">
                <label className="fld"><span>Inicio</span>
                  <input className="inp" type="date" value={p.inicio} onChange={e => cambiar(i, { inicio: e.target.value })} /></label>
                <label className="fld"><span>Fin</span>
                  <input className="inp" type="date" value={p.fin} onChange={e => cambiar(i, { fin: e.target.value })} /></label>
              </div>
              <div className="etiquetas">
                {actual?.id === p.id && <span className="pill ok">Periodo actual</span>}
                {p.inicio && p.fin && <span className="sm muted">Del {fechaNumerica(p.inicio)} al {fechaNumerica(p.fin)}</span>}
              </div>
            </div>
          ))}
        </div>
        <button className="btn sm ghost" type="button" onClick={anadir}>+ Añadir periodo</button>
      </>}
    </Seccion>
  );
}
