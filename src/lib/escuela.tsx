import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

export type Escuela = { nombre: string; aforo_defecto: number };

const POR_DEFECTO: Escuela = { nombre: 'Alenda Golf', aforo_defecto: 6 };

type Contexto = { escuela: Escuela; recargarEscuela: () => Promise<void> };
const Ctx = createContext<Contexto>({ escuela: POR_DEFECTO, recargarEscuela: async () => {} });

/** Datos generales de la escuela (nombre y aforo por defecto), leídos una vez al entrar. */
export function EscuelaProvider({ children }: { children: ReactNode }) {
  const [escuela, setEscuela] = useState<Escuela>(POR_DEFECTO);

  const recargarEscuela = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('escuela').select('nombre, aforo_defecto').maybeSingle();
    if (data) setEscuela(data as Escuela);
  }, []);

  useEffect(() => { recargarEscuela(); }, [recargarEscuela]);

  return <Ctx.Provider value={{ escuela, recargarEscuela }}>{children}</Ctx.Provider>;
}

export const useEscuela = () => useContext(Ctx);
