import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Valores públicos del proyecto de Supabase (región UE). Se configuran en Netlify o en un archivo .env.
// La protección de los datos la dan las políticas de seguridad por fila de la base de datos.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigurado = Boolean(url && key);

export const supabase: SupabaseClient | null = supabaseConfigurado ? createClient(url!, key!) : null;
