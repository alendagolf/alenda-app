import { Link } from 'react-router-dom';
import { momento, useRegistro, type Apunte, type Consulta } from '../lib/registro';

/** Lista de apuntes del registro de cambios: cuándo, quién y qué. */
export function ListaApuntes({ apuntes, enlaces = false }: { apuntes: Apunte[]; enlaces?: boolean }) {
  return (
    <ul className="lista-registro">
      {apuntes.map(a => (
        <li key={a.id}>
          <span className="ap-cuando num">{momento(a.cuando)}</span>
          <span className="ap-texto"><b>{a.profesor_nombre || 'Sin firmar'}</b> {a.detalle}</span>
          {enlaces && a.alumno_id && !a.detalle.startsWith('borró la ficha') &&
            <Link className="ap-enlace" to={`/alumnos/${a.alumno_id}`}>Ver ficha</Link>}
        </li>
      ))}
    </ul>
  );
}

/** Bloque con los apuntes de una consulta (ficha de un alumno, un pase de lista…). Si no hay ninguno, no se ve nada. */
export function HistorialCambios({ titulo, consulta, vacio, comoTarjeta = true }: {
  titulo: string; consulta: Consulta; vacio?: string; comoTarjeta?: boolean;
}) {
  const r = useRegistro({ limite: 20, ...consulta });
  if (r.sinMigracion || (!r.apuntes?.length && !vacio && !r.error)) return null;
  const cuerpo = <>
    <h3>{titulo}</h3>
    {r.error ? <p className="error" role="alert">{r.error}</p>
      : !r.apuntes ? <p className="sm muted">Cargando…</p>
        : !r.apuntes.length ? <p className="sm muted">{vacio}</p>
          : <ListaApuntes apuntes={r.apuntes} />}
    {r.hayMas && <button className="enlace" onClick={r.verMas} disabled={r.cargando}>{r.cargando ? 'Cargando…' : 'Ver más'}</button>}
  </>;
  return comoTarjeta ? <section className="card" aria-label={titulo}>{cuerpo}</section> : <div className="historial" aria-label={titulo}>{cuerpo}</div>;
}
