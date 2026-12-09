// Registro de cambios: lo escribe la base de datos y solo lo lee el administrador.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { mensajeErrorBD, type ErrorBD } from './errores';
import { ZONA } from './fechas';

export type TipoApunte = 'pase' | 'sesion' | 'marca' | 'alumno' | 'grupo' | 'nota' | 'importacion';
export type Apunte = {
  id: number; cuando: string; profesor_id: string | null; profesor_nombre: string; tipo: TipoApunte;
  alumno_id: string | null; grupo_id: string | null; fecha: string | null; detalle: string;
};

export type FiltroTipo = '' | 'asistencia' | 'fichas' | 'notas';
export const FILTROS: [FiltroTipo, string][] = [['', 'Todo'], ['asistencia', 'Asistencia'], ['fichas', 'Fichas y grupos'], ['notas', 'Notas técnicas']];
const TIPOS: Record<Exclude<FiltroTipo, ''>, TipoApunte[]> = {
  asistencia: ['pase', 'sesion', 'marca'], fichas: ['alumno', 'grupo', 'importacion'], notas: ['nota']
};

export type Consulta = { tipo?: FiltroTipo; profesorId?: string; alumnoId?: string; grupoId?: string; fecha?: string; limite?: number };

/** Falta aplicar la migración del registro: la app sigue funcionando sin él. */
const sinTabla = (e: ErrorBD) => e?.code === '42P01' || e?.code === 'PGRST205' || /registro_cambios/.test(e?.message ?? '');

/** Apuntes más recientes que cumplen la consulta (y, para «Ver más», anteriores al id dado). */
export async function leerRegistro(q: Consulta, antesDe?: number): Promise<{ apuntes: Apunte[]; hayMas: boolean } | { error: string; sinMigracion: boolean }> {
  const limite = q.limite ?? 50;
  let c = supabase!.from('registro_cambios').select('*').order('id', { ascending: false }).limit(limite + 1);
  if (q.tipo) c = c.in('tipo', TIPOS[q.tipo]);
  if (q.profesorId) c = c.eq('profesor_id', q.profesorId);
  if (q.alumnoId) c = c.eq('alumno_id', q.alumnoId);
  if (q.grupoId) c = c.eq('grupo_id', q.grupoId);
  if (q.fecha) c = c.eq('fecha', q.fecha);
  if (antesDe) c = c.lt('id', antesDe);
  const { data, error } = await c;
  if (error) return { error: mensajeErrorBD(error), sinMigracion: sinTabla(error) };
  const filas = data as Apunte[];
  return { apuntes: filas.slice(0, limite), hayMas: filas.length > limite };
}

/** Lista paginada de apuntes para una consulta. */
export function useRegistro(q: Consulta, activo = true) {
  const [apuntes, setApuntes] = useState<Apunte[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sinMigracion, setSinMigracion] = useState(false);
  const [cargando, setCargando] = useState(false);
  const clave = JSON.stringify(q);

  const cargar = useCallback(async (mas: boolean, previos: Apunte[]) => {
    if (!supabase || !activo) return;
    setCargando(true); setError(null);
    const r = await leerRegistro(JSON.parse(clave) as Consulta, mas ? previos[previos.length - 1]?.id : undefined);
    setCargando(false);
    if ('error' in r) { setError(r.error); setSinMigracion(r.sinMigracion); return; }
    setApuntes(mas ? [...previos, ...r.apuntes] : r.apuntes);
    setHayMas(r.hayMas);
  }, [clave, activo]);

  useEffect(() => { setApuntes(null); cargar(false, []); }, [cargar]);
  return { apuntes, hayMas, error, sinMigracion, cargando, recargar: () => cargar(false, []), verMas: () => cargar(true, apuntes ?? []) };
}

const fPartes = new Intl.DateTimeFormat('es-ES', {
  timeZone: ZONA, day: 'numeric', month: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});
const partes = (d: Date) => {
  const o: Record<string, string> = {};
  for (const x of fPartes.formatToParts(d)) o[x.type] = x.value.padStart(2, '0');
  return o;
};

/** «09/01 a las 10:58» en hora de Madrid (con el año si no es el actual). */
export function momento(iso: string): string {
  const p = partes(new Date(iso));
  const dia = `${p.day}/${p.month}` + (p.year === partes(new Date()).year ? '' : `/${p.year}`);
  return `${dia} a las ${p.hour}:${p.minute}`;
}
