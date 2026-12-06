import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../../lib/supabase';
import { useCambiosPendientes } from '../../lib/cambiosPendientes';
import { mensajeErrorBD } from '../../lib/errores';
import { IconoBajar, IconoQuitar, IconoSubir } from '../../components/Iconos';

type Mensaje = { ok: boolean; texto: string } | null;

/**
 * Estado de una sección editable de Ajustes: lo guardado en la base de datos (original)
 * y lo que se está editando (borrador). Solo se guarda al pulsar «Guardar cambios».
 */
export function useEditable<T>(id: string, cargar: () => Promise<T>) {
  const [original, setOriginal] = useState<T | null>(null);
  const [borrador, setBorrador] = useState<T | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState<Mensaje>(null);

  const recargar = useCallback(async () => {
    setErrorCarga(null);
    try {
      const datos = await cargar();
      setOriginal(datos);
      setBorrador(datos);
    } catch (e) {
      setErrorCarga(e instanceof Error ? e.message : 'No se han podido cargar los datos.');
    }
  }, [cargar]);

  useEffect(() => { recargar(); }, [recargar]);

  const hayCambios = original !== null && borrador !== null && JSON.stringify(original) !== JSON.stringify(borrador);
  useCambiosPendientes(id, hayCambios);

  const editar = (f: (b: T) => T) => { setBorrador(b => (b === null ? b : f(b))); setMensaje(null); };
  const descartar = () => { setBorrador(original); setMensaje(null); };
  const avisar = (texto: string) => setMensaje({ ok: false, texto });

  /** La acción devuelve un mensaje de error o null si todo ha ido bien. */
  const guardar = async (accion: (borrador: T, original: T) => Promise<string | null>) => {
    if (borrador === null || original === null) return;
    setGuardando(true); setMensaje(null);
    const error = await accion(borrador, original);
    if (error) { setMensaje({ ok: false, texto: error }); setGuardando(false); return; }
    await recargar();
    setGuardando(false);
    setMensaje({ ok: true, texto: 'Cambios guardados.' });
  };

  return { original, borrador, errorCarga, guardando, mensaje, hayCambios, editar, descartar, avisar, guardar, recargar };
}

export type Editable<T> = ReturnType<typeof useEditable<T>>;

/** Tarjeta de una sección de Ajustes con sus botones «Guardar cambios» y «Descartar». */
export function Seccion<T>({ titulo, descripcion, ed, onGuardar, children }: {
  titulo: string; descripcion?: ReactNode; ed: Editable<T>; onGuardar: () => void; children: ReactNode;
}) {
  return (
    <section className="card" aria-label={titulo}>
      <h3>{titulo}</h3>
      {descripcion && <p>{descripcion}</p>}
      {ed.errorCarga ? (
        <>
          <p className="error" role="alert">No se han podido cargar los datos. Comprueba la conexión.</p>
          <button className="btn sm ghost" onClick={ed.recargar}>Reintentar</button>
        </>
      ) : ed.borrador === null ? (
        <p className="muted sm">Cargando…</p>
      ) : (
        <>
          {children}
          {ed.mensaje && <p className={ed.mensaje.ok ? 'ok-msg' : 'error'} role="status">{ed.mensaje.texto}</p>}
          {ed.hayCambios && (
            <div className="pie-seccion">
              <button className="btn sm" onClick={onGuardar} disabled={ed.guardando}>
                {ed.guardando ? 'Guardando…' : 'Guardar cambios'}
              </button>
              <button className="btn sm ghost" onClick={ed.descartar} disabled={ed.guardando}>Descartar</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}

/** Botones pequeños para subir, bajar y quitar una fila. */
export function BotonesFila({ nombre, i, total, onMover, onQuitar, quitarBloqueado, motivoBloqueo }: {
  nombre: string; i: number; total: number;
  onMover?: (desde: number, hasta: number) => void;
  onQuitar: () => void; quitarBloqueado?: boolean; motivoBloqueo?: string;
}) {
  const n = nombre.trim() || 'sin nombre';
  return (
    <div className="botones-fila">
      {onMover && <>
        <button className="mini" type="button" onClick={() => onMover(i, i - 1)} disabled={i === 0} aria-label={`Subir ${n}`}><IconoSubir /></button>
        <button className="mini" type="button" onClick={() => onMover(i, i + 1)} disabled={i === total - 1} aria-label={`Bajar ${n}`}><IconoBajar /></button>
      </>}
      <button className="mini quitar" type="button" onClick={onQuitar} disabled={quitarBloqueado}
        aria-label={`Borrar ${n}`} title={quitarBloqueado ? motivoBloqueo : `Borrar ${n}`}><IconoQuitar /></button>
    </div>
  );
}

export function mover<T>(lista: T[], desde: number, hasta: number): T[] {
  if (hasta < 0 || hasta >= lista.length) return lista;
  const copia = [...lista];
  const [x] = copia.splice(desde, 1);
  copia.splice(hasta, 0, x);
  return copia;
}

export const nuevoId = () => crypto.randomUUID();

/** Nombres repetidos (sin distinguir mayúsculas). Devuelve el primero repetido, si lo hay. */
export function repetido(nombres: string[]): string | null {
  const vistos = new Set<string>();
  for (const n of nombres) {
    const k = n.trim().toLocaleLowerCase('es');
    if (vistos.has(k)) return n.trim();
    vistos.add(k);
  }
  return null;
}

/** Cuántas filas de una tabla cumplen columna = valor (sin descargarlas). */
export async function contar(tabla: string, columna: string, valor: string): Promise<number> {
  if (!supabase) throw new Error('sin conexión');
  const { count, error } = await supabase.from(tabla).select('*', { count: 'exact', head: true }).eq(columna, valor);
  if (error) throw new Error(mensajeErrorBD(error));
  return count ?? 0;
}

/** Ids que estaban guardados y ya no están en el borrador (se borrarán al guardar). */
export function idsQuitados<T extends { id: string }>(original: T[], borrador: T[]): T[] {
  const quedan = new Set(borrador.map(b => b.id));
  return original.filter(o => !quedan.has(o.id));
}

export const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Lista de nombres en español: «A», «A y B», «A, B y C». */
export const listaNombres = (nombres: string[]) => {
  const q = nombres.map(n => `«${n}»`);
  return q.length <= 1 ? q.join('') : `${q.slice(0, -1).join(', ')} y ${q[q.length - 1]}`;
};
