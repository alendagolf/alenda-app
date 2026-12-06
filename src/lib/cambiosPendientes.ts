import { useEffect } from 'react';

// Secciones con cambios sin guardar. Sirve para avisar antes de salir de la pantalla.
const pendientes = new Set<string>();

export const hayCambiosPendientes = () => pendientes.size > 0;

/** Pregunta antes de abandonar cambios sin guardar. Devuelve true si se puede salir. */
export function confirmarSalida(): boolean {
  if (!hayCambiosPendientes()) return true;
  const ok = window.confirm('Tienes cambios sin guardar en Ajustes. ¿Salir sin guardarlos?');
  if (ok) pendientes.clear();
  return ok;
}

window.addEventListener('beforeunload', e => {
  if (hayCambiosPendientes()) e.preventDefault();
});

/** Registra si una sección tiene cambios sin guardar mientras está en pantalla. */
export function useCambiosPendientes(id: string, hayCambios: boolean) {
  useEffect(() => {
    if (hayCambios) pendientes.add(id); else pendientes.delete(id);
    return () => { pendientes.delete(id); };
  }, [id, hayCambios]);
}
