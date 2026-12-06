// Fechas siempre en la zona horaria de la escuela (Europe/Madrid) y en formato español.
export const ZONA = 'Europe/Madrid';

/** Fecha de hoy en Madrid, en formato AAAA-MM-DD. */
export function hoyISO(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

// Una fecha AAAA-MM-DD se trata como un día de calendario (mediodía UTC), sin desfases de zona horaria.
function aFecha(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
}

export function sumarDias(iso: string, n: number): string {
  const f = aFecha(iso);
  f.setUTCDate(f.getUTCDate() + n);
  return f.toISOString().slice(0, 10);
}

/** 1 = lunes … 7 = domingo */
export function diaSemana(iso: string): number {
  return ((aFecha(iso).getUTCDay() + 6) % 7) + 1;
}

/** Lunes de la semana de una fecha. */
export const lunesDe = (iso: string) => sumarDias(iso, 1 - diaSemana(iso));

/** Días que hay de una fecha a otra (negativo si la segunda es anterior). */
export const diasEntre = (desde: string, hasta: string) => Math.round((aFecha(hasta).getTime() - aFecha(desde).getTime()) / 86400000);

/** «sábado, 6 de diciembre» */
export const fechaLarga = (iso: string) =>
  aFecha(iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** «6 dic» */
export const fechaCorta = (iso: string) =>
  aFecha(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** «06/12/2026» */
export const fechaNumerica = (iso: string) => iso.split('-').reverse().join('/');

export const DIAS = ['', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DIAS_C = ['', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
