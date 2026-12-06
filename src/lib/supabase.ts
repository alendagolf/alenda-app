import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Valores públicos del proyecto de Supabase (región UE). Se configuran en Netlify o en un archivo .env.
// La protección de los datos la dan las políticas de seguridad por fila de la base de datos.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigurado = Boolean(url && key);

export const supabase: SupabaseClient | null = supabaseConfigurado ? createClient(url!, key!) : null;

export type EstadoConexion = 'sin-configurar' | 'comprobando' | 'conectada' | 'clave-no-valida' | 'sin-respuesta';

/** Pregunta a Supabase si responde y acepta la clave pública de la app (no lee datos de la escuela). */
export async function comprobarConexion(): Promise<EstadoConexion> {
  if (!url || !key) return 'sin-configurar';
  try {
    const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (r.ok) return 'conectada';
    return r.status === 401 || r.status === 403 ? 'clave-no-valida' : 'sin-respuesta';
  } catch {
    return 'sin-respuesta';
  }
}
