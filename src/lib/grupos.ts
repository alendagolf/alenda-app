import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { mensajeErrorBD } from './errores';
import { DIAS } from './fechas';

export type Nivel = { id: string; nombre: string; color: string; orden: number };
export type ProfesorBreve = { id: string; nombre: string; activo: boolean };
export type Grupo = {
  id: string; dia_semana: number; hora_inicio: string; hora_fin: string;
  nivel_id: string; profesor_id: string | null; aforo: number;
};
export type AlumnoBreve = { id: string; nombre: string; apellidos: string; nivel_id: string | null; estado: 'activo' | 'espera' | 'baja' };

export type DatosGrupos = {
  niveles: Nivel[]; profesores: ProfesorBreve[]; grupos: Grupo[]; alumnos: AlumnoBreve[];
  asignaciones: { alumno_id: string; grupo_id: string }[];
};

/** «10:00:00» → «10:00» */
export const hora = (t: string) => t.slice(0, 5);
const minutos = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const duracionMin = (g: Pick<Grupo, 'hora_inicio' | 'hora_fin'>) => Math.max(0, minutos(g.hora_fin) - minutos(g.hora_inicio));
export const seSolapan = (a: Pick<Grupo, 'hora_inicio' | 'hora_fin'>, b: Pick<Grupo, 'hora_inicio' | 'hora_fin'>) =>
  minutos(a.hora_inicio) < minutos(b.hora_fin) && minutos(b.hora_inicio) < minutos(a.hora_fin);

export const ordenGrupos = (a: Grupo, b: Grupo) =>
  a.dia_semana - b.dia_semana || a.hora_inicio.localeCompare(b.hora_inicio) || a.hora_fin.localeCompare(b.hora_fin);

export const etiquetaGrupo = (g: Grupo) => `${DIAS[g.dia_semana]} ${hora(g.hora_inicio)}`;

/** «4,5 h» */
export const formatoHoras = (min: number) => `${(min / 60).toLocaleString('es-ES', { maximumFractionDigits: 1 })} h`;

export const nombreAlumno = (a: AlumnoBreve) => `${a.nombre} ${a.apellidos}`.trim();
export const ordenAlumnos = (a: AlumnoBreve, b: AlumnoBreve) =>
  a.nombre.localeCompare(b.nombre, 'es') || a.apellidos.localeCompare(b.apellidos, 'es');

/** Alumnos apuntados a un grupo (todos los estados) y cuántos cuentan para la ocupación (activos). */
export function alumnosDe(d: DatosGrupos, grupoId: string) {
  const ids = new Set(d.asignaciones.filter(x => x.grupo_id === grupoId).map(x => x.alumno_id));
  const lista = d.alumnos.filter(a => ids.has(a.id)).sort(ordenAlumnos);
  return { lista, activos: lista.filter(a => a.estado === 'activo') };
}

/** Grupos, niveles, profesores y alumnos (solo los datos necesarios para la pantalla de grupos). */
export function useDatosGrupos() {
  const [datos, setDatos] = useState<DatosGrupos | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const [n, p, g, a, ag] = await Promise.all([
      supabase.from('niveles').select('id, nombre, color, orden').order('orden'),
      supabase.from('profesores').select('id, nombre, activo').order('nombre'),
      supabase.from('grupos').select('id, dia_semana, hora_inicio, hora_fin, nivel_id, profesor_id, aforo'),
      supabase.from('alumnos').select('id, nombre, apellidos, nivel_id, estado'),
      supabase.from('alumno_grupo').select('alumno_id, grupo_id')
    ]);
    const fallo = [n, p, g, a, ag].find(r => r.error);
    if (fallo) { setError(mensajeErrorBD(fallo.error)); return; }
    setDatos({
      niveles: n.data as Nivel[], profesores: p.data as ProfesorBreve[],
      grupos: (g.data as Grupo[]).sort(ordenGrupos), alumnos: a.data as AlumnoBreve[],
      asignaciones: ag.data as DatosGrupos['asignaciones']
    });
  }, []);

  useEffect(() => { recargar(); }, [recargar]);
  return { datos, error, recargar };
}
