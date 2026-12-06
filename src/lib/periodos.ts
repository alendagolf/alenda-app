export type Periodo = { id: string; nombre: string; inicio: string; fin: string };

/** Periodo actual: el que contiene la fecha de hoy; si no hay ninguno, el último ya empezado. */
export function periodoActual<T extends Periodo>(periodos: T[], hoy: string): T | null {
  const validos = periodos.filter(p => p.inicio && p.fin);
  const dentro = validos.find(p => p.inicio <= hoy && hoy <= p.fin);
  if (dentro) return dentro;
  const empezados = validos.filter(p => p.inicio <= hoy).sort((a, b) => b.inicio.localeCompare(a.inicio));
  return empezados[0] ?? null;
}
