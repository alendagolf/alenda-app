// Tema de color guardado en este dispositivo: automático (según el móvil), claro u oscuro.
export type Tema = 'auto' | 'light' | 'dark';
const CLAVE = 'alenda-tema';

export function leerTema(): Tema {
  try {
    const t = localStorage.getItem(CLAVE);
    return t === 'light' || t === 'dark' ? t : 'auto';
  } catch {
    return 'auto';
  }
}

export function aplicarTema(t: Tema) {
  const root = document.documentElement;
  if (t === 'auto') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', t);
  try {
    if (t === 'auto') localStorage.removeItem(CLAVE);
    else localStorage.setItem(CLAVE, t);
  } catch {
    /* sin almacenamiento local: el tema dura hasta cerrar la app */
  }
}
