// Programación semanal por bloque (nivel + público): contenidos, fichas de sesión y ciclo por defecto.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { mensajeErrorBD } from './errores';
import { diasEntre, lunesDe } from './fechas';
import { PUBLICOS, type DatosGrupos, type Grupo, type Nivel, type Publico } from './grupos';

export type Contenido = { id: string; nombre: string; zona: string; color: string; orden: number };
export type Ficha = {
  id: string; titulo: string; contenido_id: string; nivel_id: string | null; publico: Publico | null;
  objetivo: string; metodologia: string; ejercicios: string; material: string; enlace: string;
};
/** Semana programada a mano para un bloque. Si no hay fila, se aplica el ciclo por defecto. */
export type FilaProgramacion = {
  semana: string; nivel_id: string; publico: Publico; contenido_id: string; ficha_id: string | null; nota: string;
};
export type DatosProgramacion = { contenidos: Contenido[]; fichas: Ficha[]; filas: FilaProgramacion[] };

/** Bloque: todos los grupos de un nivel y un público trabajan lo mismo cada semana. */
export type Bloque = { nivel_id: string; publico: Publico };

/** Lunes en que empieza el ciclo por defecto (primera semana del 2.º trimestre). */
export const INICIO_CICLO = '2027-01-04';

export const claveBloque = (b: Bloque) => `${b.nivel_id}|${b.publico}`;
export const nombreDeBloque = (niveles: Nivel[], b: Bloque) =>
  `${niveles.find(n => n.id === b.nivel_id)?.nombre ?? 'Sin nivel'} · ${PUBLICOS[b.publico]}`;

/** Bloques con al menos un grupo que sigue la programación, ordenados por nivel (primero niños). */
export function bloquesDe(d: DatosGrupos): Bloque[] {
  const vistos = new Map<string, Bloque>();
  for (const g of d.grupos) {
    if (!g.publico || !g.sigue_programacion) continue;
    const b = { nivel_id: g.nivel_id, publico: g.publico };
    vistos.set(claveBloque(b), b);
  }
  const orden = (id: string) => d.niveles.find(n => n.id === id)?.orden ?? 999;
  return [...vistos.values()].sort((a, b) => orden(a.nivel_id) - orden(b.nivel_id) || (a.publico === 'ninos' ? -1 : 1) - (b.publico === 'ninos' ? -1 : 1));
}

/** Grupos de un bloque que siguen la programación. */
export const gruposDelBloque = (d: DatosGrupos, b: Bloque) =>
  d.grupos.filter(g => g.nivel_id === b.nivel_id && g.publico === b.publico && g.sigue_programacion);

/**
 * Ciclo por defecto escalonado: cada semana el bloque pasa al contenido siguiente, y cada bloque
 * empieza por uno distinto, para que el mismo fin de semana los bloques estén repartidos por zonas.
 */
export function contenidoPorDefecto(p: DatosProgramacion, niveles: Nivel[], b: Bloque, semana: string): Contenido | null {
  const lista = [...p.contenidos].sort((x, y) => x.orden - y.orden);
  if (!lista.length) return null;
  const nivel = niveles.find(n => n.id === b.nivel_id);
  const desfase = ((nivel?.orden ?? 1) - 1) * 2 + (b.publico === 'adultos' ? 1 : 0);
  const semanas = Math.round(diasEntre(INICIO_CICLO, semana) / 7);
  const n = lista.length;
  return lista[(((desfase + semanas) % n) + n) % n];
}

/** Fichas que encajan con un contenido y un bloque, de la más concreta a la más general. */
export function fichasPara(p: DatosProgramacion, contenidoId: string, b: Bloque): Ficha[] {
  const puntos = (f: Ficha) => (f.nivel_id ? 2 : 0) + (f.publico ? 1 : 0);
  return p.fichas
    .filter(f => f.contenido_id === contenidoId && (!f.nivel_id || f.nivel_id === b.nivel_id) && (!f.publico || f.publico === b.publico))
    .sort((x, y) => puntos(y) - puntos(x) || x.titulo.localeCompare(y.titulo, 'es'));
}

export type ClaseSemana = {
  contenido: Contenido; ficha: Ficha | null; fichaAutomatica: Ficha | null; nota: string;
  fila: FilaProgramacion | null;   // null = la semana sigue el ciclo por defecto
};

/** Qué trabaja un bloque en una semana (lunes). */
export function claseSemana(p: DatosProgramacion, niveles: Nivel[], b: Bloque, semana: string): ClaseSemana | null {
  const fila = p.filas.find(f => f.semana === semana && f.nivel_id === b.nivel_id && f.publico === b.publico) ?? null;
  const contenido = (fila && p.contenidos.find(c => c.id === fila.contenido_id)) || contenidoPorDefecto(p, niveles, b, semana);
  if (!contenido) return null;
  const fichaAutomatica = fichasPara(p, contenido.id, b)[0] ?? null;
  const elegida = fila?.ficha_id ? p.fichas.find(f => f.id === fila.ficha_id) ?? null : null;
  return { contenido, ficha: elegida ?? fichaAutomatica, fichaAutomatica, nota: fila?.nota ?? '', fila };
}

/** Clase de un grupo en una fecha según la programación (null si el grupo no la sigue o no indica niños/adultos). */
export function claseDeGrupo(p: DatosProgramacion | null, d: DatosGrupos, g: Grupo, fecha: string): ClaseSemana | null {
  if (!p || !g.publico || !g.sigue_programacion) return null;
  return claseSemana(p, d.niveles, { nivel_id: g.nivel_id, publico: g.publico }, lunesDe(fecha));
}

/** Contenidos, fichas y semanas programadas. Si la migración aún no está aplicada, devuelve null y la app sigue sin programación. */
export function useProgramacion() {
  const [datos, setDatos] = useState<DatosProgramacion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const [c, f, pr] = await Promise.all([
      supabase.from('contenidos').select('id, nombre, zona, color, orden').order('orden'),
      supabase.from('fichas').select('id, titulo, contenido_id, nivel_id, publico, objetivo, metodologia, ejercicios, material, enlace').order('titulo'),
      supabase.from('programacion').select('semana, nivel_id, publico, contenido_id, ficha_id, nota')
    ]);
    const fallo = [c, f, pr].find(r => r.error);
    if (fallo) { setError(mensajeErrorBD(fallo.error)); setDatos(null); return; }
    setDatos({
      contenidos: c.data as Contenido[],
      fichas: (f.data as Ficha[]).map(x => ({ ...x, objetivo: x.objetivo ?? '', metodologia: x.metodologia ?? '', ejercicios: x.ejercicios ?? '', material: x.material ?? '', enlace: x.enlace ?? '' })),
      filas: (pr.data as FilaProgramacion[]).map(x => ({ ...x, nota: x.nota ?? '' }))
    });
  }, []);
  useEffect(() => { recargar(); }, [recargar]);
  return { programacion: datos, error, recargar };
}
