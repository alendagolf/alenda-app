// Pase de lista: tipos y lectura de las sesiones de un día.
import { supabase } from './supabase';
import type { ErrorBD } from './errores';

export type Marca = 'P' | 'F' | 'J';
export const MARCAS: Record<Marca, string> = { P: 'Presente', F: 'Falta', J: 'Falta justificada' };
export const ORDEN_MARCAS: Marca[] = ['P', 'F', 'J'];

/** Pase de lista de un grupo en una fecha (fila de `sesiones`) con sus marcas. */
export type Sesion = {
  id: string; grupo_id: string | null; cancelada: boolean; nota: string; registrada_por: string | null; actualizada: string | null;
  marcas: Record<string, Marca>;   // alumno_id → marca
};

/** Lee los pases de lista de una fecha. Devuelve un mapa grupo_id → sesión. */
export async function leerSesionesDia(fecha: string): Promise<{ sesiones: Map<string, Sesion> } | { error: ErrorBD }> {
  const s = await supabase!.from('sesiones').select('id, grupo_id, cancelada, nota, registrada_por, actualizada').eq('fecha', fecha);
  if (s.error) return { error: s.error };
  const filas = s.data as Omit<Sesion, 'marcas'>[];
  const sesiones = new Map<string, Sesion>();
  if (!filas.length) return { sesiones };
  const a = await supabase!.from('asistencias').select('sesion_id, alumno_id, marca').in('sesion_id', filas.map(x => x.id));
  if (a.error) return { error: a.error };
  for (const f of filas) {
    if (!f.grupo_id) continue;   // grupo eliminado: el histórico se conserva, pero no se muestra en «Hoy»
    const marcas: Record<string, Marca> = {};
    for (const x of a.data as { sesion_id: string; alumno_id: string; marca: Marca }[]) if (x.sesion_id === f.id) marcas[x.alumno_id] = x.marca;
    sesiones.set(f.grupo_id, { ...f, nota: f.nota ?? '', marcas });
  }
  return { sesiones };
}
