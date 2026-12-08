import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { AuthError, Session } from '@supabase/supabase-js';
import { supabase } from './supabase';

export type Perfil = {
  id: string; nombre: string; email: string | null; rol: 'admin' | 'profesor';
  gestiona_alumnos: boolean;   // puede dar de alta y editar alumnos (administrador y, hoy, Castro)
  coordina_programacion: boolean;   // edita la programación y las fichas (administrador y, hoy, Castro)
};

type EstadoSesion =
  | { fase: 'cargando' }
  | { fase: 'sin-sesion' }
  | { fase: 'sin-perfil'; session: Session }        // cuenta que no está en la lista de profesores
  | { fase: 'error-perfil'; session: Session }      // no se ha podido leer el perfil (conexión)
  | { fase: 'dentro'; session: Session; perfil: Perfil };

type Contexto = EstadoSesion & {
  entrar: (email: string, password: string) => Promise<string | null>;
  salir: () => Promise<void>;
  cambiarPassword: (nueva: string) => Promise<string | null>;
  reintentar: () => void;
  recargarPerfil: () => Promise<void>;
};

const Ctx = createContext<Contexto | null>(null);

/** Mensajes de error de Supabase, en español y en lenguaje sencillo. */
export function mensajeError(e: AuthError | Error | null | undefined): string {
  if (!e) return 'Ha ocurrido un error. Inténtalo de nuevo.';
  const code = 'code' in e ? (e as AuthError).code : undefined;
  switch (code) {
    case 'invalid_credentials': return 'Email o contraseña incorrectos.';
    case 'email_not_confirmed': return 'Esta cuenta todavía no está activada. Habla con el administrador.';
    case 'user_banned': return 'Esta cuenta está desactivada. Habla con el administrador.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit': return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.';
    case 'same_password': return 'La nueva contraseña tiene que ser distinta de la actual.';
    case 'weak_password': return 'La contraseña es demasiado débil. Usa al menos 8 caracteres, mezclando letras y números.';
  }
  if (/fetch|network|Failed to fetch|NetworkError/i.test(e.message)) return 'No hay conexión. Comprueba la cobertura e inténtalo de nuevo.';
  return 'Ha ocurrido un error. Inténtalo de nuevo.';
}

async function leerPerfil(session: Session): Promise<EstadoSesion> {
  if (!supabase) return { fase: 'sin-sesion' };
  const { data, error } = await supabase
    .from('profesores')
    .select('*')
    .eq('user_id', session.user.id)
    .eq('activo', true)
    .maybeSingle();
  if (error) return { fase: 'error-perfil', session };
  if (!data) return { fase: 'sin-perfil', session };
  const perfil: Perfil = {
    id: data.id, nombre: data.nombre, email: data.email, rol: data.rol,
    gestiona_alumnos: data.rol === 'admin' || data.gestiona_alumnos === true,
    coordina_programacion: data.rol === 'admin' || data.coordina_programacion === true
  };
  return { fase: 'dentro', session, perfil };
}

export function SesionProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoSesion>({ fase: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    if (!supabase) { setEstado({ fase: 'sin-sesion' }); return; }
    let vivo = true;
    let ultimoUsuario: string | null = null;

    const aplicar = async (session: Session | null) => {
      if (!session) { ultimoUsuario = null; if (vivo) setEstado({ fase: 'sin-sesion' }); return; }
      // Al renovarse el token cada hora no hace falta volver a leer el perfil
      if (session.user.id === ultimoUsuario) {
        setEstado(prev => ('session' in prev ? { ...prev, session } : prev));
        return;
      }
      ultimoUsuario = session.user.id;
      const nuevo = await leerPerfil(session);
      if (vivo) setEstado(nuevo);
    };

    supabase.auth.getSession().then(({ data }) => aplicar(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, session) => {
      // Las llamadas a Supabase dentro de este aviso se hacen fuera del propio aviso (recomendación de Supabase)
      setTimeout(() => aplicar(session), 0);
    });
    return () => { vivo = false; sub.subscription.unsubscribe(); };
  }, [intento]);

  const valor: Contexto = {
    ...estado,
    entrar: async (email, password) => {
      if (!supabase) return 'La app no está conectada a la base de datos.';
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      return error ? mensajeError(error) : null;
    },
    salir: async () => {
      if (!supabase) return;
      await supabase.auth.signOut();
      setEstado({ fase: 'sin-sesion' });
    },
    cambiarPassword: async nueva => {
      if (!supabase) return 'La app no está conectada a la base de datos.';
      const { error } = await supabase.auth.updateUser({ password: nueva });
      return error ? mensajeError(error) : null;
    },
    reintentar: () => { setEstado({ fase: 'cargando' }); setIntento(i => i + 1); },
    // Vuelve a leer el perfil sin pantalla de carga (por ejemplo, tras cambiar el nombre en Ajustes)
    recargarPerfil: async () => {
      if (!('session' in estado)) return;
      const nuevo = await leerPerfil(estado.session);
      if (nuevo.fase === 'dentro') setEstado(nuevo);
    }
  };

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useSesion(): Contexto {
  const c = useContext(Ctx);
  if (!c) throw new Error('useSesion fuera de SesionProvider');
  return c;
}

/** Perfil del profesor que ha iniciado sesión (solo dentro de la app, ya identificado). */
export function usePerfil(): Perfil {
  const s = useSesion();
  if (s.fase !== 'dentro') throw new Error('usePerfil sin sesión');
  return s.perfil;
}
