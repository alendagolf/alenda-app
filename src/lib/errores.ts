// Errores de la base de datos traducidos a mensajes sencillos en español.
export type ErrorBD = { code?: string; message?: string; details?: string | null } | null | undefined;

export function mensajeErrorBD(e: ErrorBD, contexto?: { duplicado?: string; enUso?: string }): string {
  if (!e) return 'Ha ocurrido un error. Inténtalo de nuevo.';
  switch (e.code) {
    case 'AL001': return 'Tiene que quedar al menos un administrador activo con cuenta.';
    case 'AL003': return e.message ?? 'No se ha podido crear la pareja de rotación.';
    case 'AL002': return 'Este profesor tiene notas o pases de lista firmados. Dalo de baja en lugar de borrarlo.';
    case '23505': return contexto?.duplicado ?? 'Hay un dato repetido que tiene que ser único.';
    case '23503': return contexto?.enUso ?? 'No se puede borrar porque está en uso.';
    case '23514':
    case '23502':
    case '22P02': return 'Algún dato no es válido. Revisa los campos e inténtalo de nuevo.';
    case '42501': return 'No tienes permiso para hacer este cambio.';
    case '42P01':
    case '42883':
    case 'PGRST202':
    case 'PGRST205': return 'Falta aplicar en Supabase la última actualización de la base de datos.';
  }
  if (/fetch|network|Failed to fetch|NetworkError|Load failed/i.test(e.message ?? '')) {
    return 'No hay conexión. Comprueba la cobertura e inténtalo de nuevo.';
  }
  return 'Ha ocurrido un error. Inténtalo de nuevo.';
}
