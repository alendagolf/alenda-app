// Calendario del equipo: ausencias, cuadrante mensual y reparto de los fines de semana (paso 5b.3).
import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { mensajeErrorBD } from './errores';
import { ZONA, diaSemana, lunesDe, sumarDias } from './fechas';
import { duracionMin, hora, nombreBloque, profesorDe, seSolapan, type DatosGrupos, type Grupo } from './grupos';
import type { Periodo } from './periodos';

export type ProfesorCal = { id: string; nombre: string; activo: boolean; rol: 'admin' | 'profesor'; dias_rotacion: number[] };
export type Ausencia = { id: string; profesor_id: string; fecha: string; motivo: string; creada: string };
/** Ausencia vista por el resto del equipo: quién y qué día, sin motivo. */
export type AusenciaEquipo = { profesor_id: string; fecha: string };
export type EstadoCuadrante = 'borrador' | 'publicado';
export type Cuadrante = { mes: string; estado: EstadoCuadrante; sin_clase: string[]; generado: string | null; publicado: string | null };
/** fijo: profesor del grupo · pareja: rotación semanal de martes y viernes · rotacion: fin de semana · sustituto/manual: cambiado por el administrador */
export type Origen = 'fijo' | 'pareja' | 'rotacion' | 'sustituto' | 'manual';
export type ClaseCuadrante = { fecha: string; grupo_id: string; profesor_id: string | null; origen: Origen };

/** Día del mes en que se cierra el plazo de ausencias del mes siguiente. */
export const DIA_LIMITE = 20;
/** Último día para revisar y publicar el cuadrante del mes siguiente. */
export const DIA_PUBLICAR = 25;

// ---------------------------------------------------------------------------------------------
// Meses
// ---------------------------------------------------------------------------------------------
export const primerDiaMes = (iso: string) => iso.slice(0, 8) + '01';
export function sumarMeses(mes: string, n: number): string {
  const [y, m] = mes.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-01`;
}
export function diasDelMes(mes: string): string[] {
  const dias: string[] = [];
  for (let f = mes; f.slice(0, 7) === mes.slice(0, 7); f = sumarDias(f, 1)) dias.push(f);
  return dias;
}
const fechaUTC = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)); };
/** «enero de 2027» */
export const nombreMes = (mes: string) => fechaUTC(mes).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** «enero» */
export const soloMes = (mes: string) => fechaUTC(mes).toLocaleDateString('es-ES', { month: 'long', timeZone: 'UTC' });
/** «sáb 9» */
export const diaCorto = (iso: string) => fechaUTC(iso).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace(',', '');
/** «Sábado 9» */
export const diaLargo = (iso: string) => {
  const t = fechaUTC(iso).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', timeZone: 'UTC' }).replace(',', '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
/** Fecha (en Madrid) de un instante guardado en la base de datos. */
export const fechaMadrid = (instante: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(instante));

/** Último día para marcar las ausencias de un mes: el 20 del mes anterior. */
export const limiteAusencias = (mes: string) => sumarMeses(mes, -1).slice(0, 8) + String(DIA_LIMITE);
/** «Castro», «Castro y Gustavo», «Castro, Gustavo y Kirstie». */
export function listaNombres(n: string[]): string {
  return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`;
}

/** Ausencia marcada después del día 20 del mes anterior. */
export const esTarde = (a: Ausencia) => fechaMadrid(a.creada) > limiteAusencias(primerDiaMes(a.fecha));

/** Días sin clases: los marcados en el cuadrante y los que quedan fuera de los trimestres (si hay trimestres configurados). */
export function motivoSinClase(fecha: string, cuadrante: Cuadrante | null, periodos: Periodo[]): string | null {
  if (cuadrante?.sin_clase.includes(fecha)) return 'Día sin clases';
  const validos = periodos.filter(p => p.inicio && p.fin);
  if (validos.length && !validos.some(p => p.inicio <= fecha && fecha <= p.fin)) return 'Fuera del trimestre';
  return null;
}

// ---------------------------------------------------------------------------------------------
// Profesor de cada clase
// ---------------------------------------------------------------------------------------------
export const clave = (fecha: string, grupoId: string) => `${fecha}|${grupoId}`;
export type CuadranteMes = { cuadrante: Cuadrante | null; clases: Map<string, ClaseCuadrante> };

export type ProfesorClase = { id: string | null; origen: Origen | null; delCuadrante: boolean };
/** Profesor que da un grupo en una fecha: el del cuadrante publicado, si lo hay; si no, el fijo o el de la pareja. */
export function profesorEn(d: DatosGrupos, cm: CuadranteMes | null, g: Grupo, fecha: string, verBorrador = false): ProfesorClase {
  const vale = cm?.cuadrante && cm.cuadrante.mes === primerDiaMes(fecha) && (verBorrador || cm.cuadrante.estado === 'publicado');
  const c = vale ? cm!.clases.get(clave(fecha, g.id)) : undefined;
  if (c) return { id: c.profesor_id, origen: c.origen, delCuadrante: true };
  return { id: profesorDe(d, g, fecha), origen: null, delCuadrante: false };
}

/** El grupo entra en la rotación de fin de semana: sábado o domingo, sin profesor fijo y sin pareja. */
export const esDeRotacion = (g: Grupo) => g.dia_semana >= 6 && !g.profesor_id && !g.pareja_id;

// ---------------------------------------------------------------------------------------------
// Propuesta del cuadrante
// ---------------------------------------------------------------------------------------------
export type EntradaPropuesta = {
  mes: string; d: DatosGrupos; profesores: ProfesorCal[]; ausencias: Ausencia[];
  cuadrante: Cuadrante | null; periodos: Periodo[];
  anterior: ClaseCuadrante[];   // clases del mes anterior (para cambiar de bloque respecto al último fin de semana)
};

const minutos = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
type Tramo = { ini: number; fin: number };
const tramo = (g: Grupo): Tramo => ({ ini: minutos(g.hora_inicio), fin: minutos(g.hora_fin) });
const chocan = (a: Tramo, b: Tramo) => a.ini < b.fin && b.ini < a.fin;

/** Un profesor no da más de 4 horas de grupos seguidas (un descanso de 30 minutos o más corta la racha). */
export const MAX_SEGUIDAS_MIN = 240;
const DESCANSO_MIN = 30;
function rachaMax(ts: Tramo[]): number {
  const o = [...ts].sort((a, b) => a.ini - b.ini);
  let max = 0, ini = 0, fin = -Infinity;
  for (const t of o) {
    if (t.ini - fin >= DESCANSO_MIN) { ini = t.ini; fin = t.fin; } else fin = Math.max(fin, t.fin);
    max = Math.max(max, fin - ini);
  }
  return max;
}
/** Minutos de la racha más larga de clases seguidas de unos grupos. */
export const rachaDeGrupos = (gs: Grupo[]) => rachaMax(gs.map(tramo));

/** Clave del bloque de un grupo (nivel + público); los grupos sin público van solos. */
export const claveDeGrupo = (g: Grupo) => (g.publico ? `${g.nivel_id}|${g.publico}` : `grupo:${g.id}`);

type Unidad = { clave: string; grupos: Grupo[]; tramos: Tramo[]; total: number };

/** Unidades de reparto de un día: los grupos de un mismo bloque, hora tras hora. Si dos coinciden a la vez, van en unidades distintas. */
function unidadesDelDia(grupos: Grupo[]) {
  const porBloque = new Map<string, Grupo[]>();
  for (const g of [...grupos].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))) {
    const k = claveDeGrupo(g);
    porBloque.set(k, [...(porBloque.get(k) ?? []), g]);
  }
  const unidades: Unidad[] = [];
  for (const [k, lista] of porBloque) {
    const carriles: Grupo[][] = [];
    for (const g of lista) {
      const libre = carriles.find(c => !seSolapan(c[c.length - 1], g));
      if (libre) libre.push(g); else carriles.push([g]);
    }
    // Un carril de más de 4 h seguidas se parte: nadie puede darlo entero
    for (const c of carriles) {
      let trozo: Grupo[] = [];
      for (const g of c) {
        if (trozo.length && rachaDeGrupos([...trozo, g]) > MAX_SEGUIDAS_MIN) { unidades.push({ clave: k, grupos: trozo, tramos: trozo.map(tramo), total: trozo.length }); trozo = []; }
        trozo.push(g);
      }
      if (trozo.length) unidades.push({ clave: k, grupos: trozo, tramos: trozo.map(tramo), total: trozo.length });
    }
  }
  return unidades.sort((a, b) => a.tramos[0].ini - b.tramos[0].ini);
}

// Pesos del reparto (cuanto más alto, más se evita)
const P_SIN_PROFESOR = 1000;   // una clase sin profesor
const P_PROFESOR_MAS = 100;    // un profesor más trabajando ese día
const P_DIA_TRABAJADO = 30;    // por cada fin de semana que ya ha trabajado ese mes (reparto equilibrado)
const P_MISMO_BLOQUE = 40;     // repetir el bloque del fin de semana anterior
const P_PARTIR_BLOQUE = 60;    // un bloque del día repartido entre dos profesores
const P_HUECO_MIN = 0.2;       // por minuto de hueco entre clases del mismo profesor
const P_EXCESO_MIN = 0.5;      // por minuto por encima de 4 horas

/**
 * Propuesta de cuadrante del mes.
 *  · Entre semana: el profesor fijo de cada grupo o el que toca en la pareja de rotación.
 *  · Sábado y domingo: los grupos sin profesor fijo se reparten por bloques entre los profesores que
 *    tienen ese día en su rotación, con el menor número de profesores, horas seguidas (mejor 3-4 h y
 *    nunca más de 4 h seguidas),
 *    días equilibrados en el mes y cambiando de bloque respecto al fin de semana anterior.
 *  · Si el profesor está ausente, la clase queda sin profesor (falta sustituto).
 */
export function generarPropuesta(e: EntradaPropuesta): ClaseCuadrante[] {
  const { d } = e;
  const ausente = new Set(e.ausencias.map(a => clave(a.fecha, a.profesor_id)));
  const inactivo = new Set(e.profesores.filter(p => !p.activo).map(p => p.id));
  const puede = (pid: string | null, fecha: string) => !!pid && !inactivo.has(pid) && !ausente.has(clave(fecha, pid));
  const finesTrabajados = new Map<string, number>();
  // Bloques de cada profesor por semana (lunes), para cambiar de bloque cada fin de semana
  const bloquesSemana = new Map<string, Map<string, Set<string>>>();
  const anotarBloque = (fecha: string, pid: string, k: string) => {
    const s = lunesDe(fecha);
    if (!bloquesSemana.has(s)) bloquesSemana.set(s, new Map());
    const m = bloquesSemana.get(s)!;
    if (!m.has(pid)) m.set(pid, new Set());
    m.get(pid)!.add(k);
  };
  for (const c of e.anterior) {
    const g = d.grupos.find(x => x.id === c.grupo_id);
    if (c.origen === 'rotacion' && c.profesor_id && g) anotarBloque(c.fecha, c.profesor_id, claveDeGrupo(g));
  }

  const clases: ClaseCuadrante[] = [];
  for (const fecha of diasDelMes(e.mes)) {
    if (motivoSinClase(fecha, e.cuadrante, e.periodos)) continue;
    const dia = diaSemana(fecha);
    const delDia = d.grupos.filter(g => g.dia_semana === dia);
    const ocupado = new Map<string, Tramo[]>();
    const rotacion: Grupo[] = [];
    for (const g of delDia) {
      if (g.pareja_id) {
        const pid = profesorDe(d, g, fecha);
        const ok = puede(pid, fecha);
        clases.push({ fecha, grupo_id: g.id, profesor_id: ok ? pid : null, origen: 'pareja' });
        if (ok) ocupado.set(pid!, [...(ocupado.get(pid!) ?? []), tramo(g)]);
      } else if (g.profesor_id || dia < 6) {
        const ok = puede(g.profesor_id, fecha);
        clases.push({ fecha, grupo_id: g.id, profesor_id: ok ? g.profesor_id : null, origen: 'fijo' });
        if (ok) ocupado.set(g.profesor_id!, [...(ocupado.get(g.profesor_id!) ?? []), tramo(g)]);
      } else rotacion.push(g);
    }
    if (!rotacion.length) continue;

    const candidatos = e.profesores
      .filter(p => p.activo && p.dias_rotacion.includes(dia) && puede(p.id, fecha))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    const previos = bloquesSemana.get(sumarDias(lunesDe(fecha), -7));

    // Busca el mejor reparto de unas unidades (ramificación y poda, con un tope de nodos)
    const repartir = (unidades: Unidad[]) => {
      const asignado: (string | null)[] = unidades.map(() => null);
      let mejor: (string | null)[] = unidades.map(() => null);
      let mejorCoste = Infinity;
      let nodos = 0;
      const tramosDe = new Map<string, Tramo[]>(candidatos.map(p => [p.id, [...(ocupado.get(p.id) ?? [])]]));

      const costeFinal = () => {
        let c = 0;
        for (const p of candidatos) {
          const ts = [...tramosDe.get(p.id)!].sort((a, b) => a.ini - b.ini);
          if (!ts.length) continue;
          let total = 0;
          for (let i = 0; i < ts.length; i++) {
            total += ts[i].fin - ts[i].ini;
            if (i) c += Math.max(0, ts[i].ini - ts[i - 1].fin) * P_HUECO_MIN;
          }
          c += Math.max(0, total - 240) * P_EXCESO_MIN;
        }
        // Mejor un solo profesor por bloque en el día
        const porBloque = new Map<string, Set<string>>();
        unidades.forEach((u, i) => {
          if (!asignado[i]) return;
          if (!porBloque.has(u.clave)) porBloque.set(u.clave, new Set());
          porBloque.get(u.clave)!.add(asignado[i]!);
        });
        for (const s of porBloque.values()) c += (s.size - 1) * P_PARTIR_BLOQUE;
        return c;
      };

      const buscar = (i: number, coste: number) => {
        if (coste >= mejorCoste || ++nodos > 200000) return;
        if (i === unidades.length) {
          const total = coste + costeFinal();
          if (total < mejorCoste) { mejorCoste = total; mejor = [...asignado]; }
          return;
        }
        const u = unidades[i];
        for (const p of candidatos) {
          const ts = tramosDe.get(p.id)!;
          if (u.tramos.some(t => ts.some(o => chocan(t, o)))) continue;
          // Nunca más de 4 h seguidas (si sus clases fijas ya pasan de 4 h, al menos no las alarga)
          const racha = rachaMax([...ts, ...u.tramos]);
          if (racha > MAX_SEGUIDAS_MIN && racha > rachaMax(ts)) continue;
          const nuevo = !ts.length;
          const extra = (nuevo ? P_PROFESOR_MAS : 0)
            + (nuevo || !asignado.includes(p.id) ? (finesTrabajados.get(p.id) ?? 0) * P_DIA_TRABAJADO : 0)
            + (previos?.get(p.id)?.has(u.clave) ? P_MISMO_BLOQUE * u.grupos.length / Math.max(1, u.total) : 0);
          asignado[i] = p.id; ts.push(...u.tramos);
          buscar(i + 1, coste + extra);
          ts.splice(ts.length - u.tramos.length, u.tramos.length); asignado[i] = null;
        }
        buscar(i + 1, coste + P_SIN_PROFESOR * u.grupos.length);
      };
      buscar(0, 0);
      const sinProfesor = unidades.reduce((t, u, i) => t + (mejor[i] ? 0 : u.grupos.length), 0);
      return { mejor, sinProfesor };
    };

    // Primero por bloques enteros; si quedan clases sin profesor, se prueba repartiendo grupo a grupo
    let unidades = unidadesDelDia(rotacion);
    let { mejor, sinProfesor } = repartir(unidades);
    if (sinProfesor > 0 && unidades.some(u => u.grupos.length > 1)) {
      const sueltas = unidades.flatMap(u => u.grupos.map(g => ({ clave: u.clave, grupos: [g], tramos: [tramo(g)], total: u.total })));
      const otro = repartir(sueltas);
      if (otro.sinProfesor < sinProfesor) { unidades = sueltas; mejor = otro.mejor; sinProfesor = otro.sinProfesor; }
    }

    const conRotacion = new Set<string>();
    unidades.forEach((u, i) => {
      const pid = mejor[i];
      for (const g of u.grupos) clases.push({ fecha, grupo_id: g.id, profesor_id: pid, origen: 'rotacion' });
      if (pid) { conRotacion.add(pid); anotarBloque(fecha, pid, u.clave); }
    });
    for (const pid of conRotacion) finesTrabajados.set(pid, (finesTrabajados.get(pid) ?? 0) + 1);
  }
  return clases;
}

/** Si el profesor diera también este grupo, pasaría de 4 h seguidas ese día. */
export function pasariaDeSeguidas(d: DatosGrupos, clasesDia: ClaseCuadrante[], g: Grupo, pid: string): boolean {
  const suyos = clasesDia.filter(c => c.profesor_id === pid && c.grupo_id !== g.id)
    .map(c => d.grupos.find(x => x.id === c.grupo_id)).filter((x): x is Grupo => !!x);
  return rachaDeGrupos([...suyos, g]) > MAX_SEGUIDAS_MIN;
}

/** Profesores que podrían cubrir una clase: activos, sin ausencia ese día y sin otra clase a esa hora. Primero los que ya trabajan ese día. */
export function libresPara(d: DatosGrupos, profesores: ProfesorCal[], ausencias: Ausencia[], clasesDia: ClaseCuadrante[], g: Grupo, fecha: string): ProfesorCal[] {
  const ausentes = new Set(ausencias.filter(a => a.fecha === fecha).map(a => a.profesor_id));
  const ocupados = new Set(clasesDia.filter(c => {
    const o = d.grupos.find(x => x.id === c.grupo_id);
    return c.profesor_id && c.grupo_id !== g.id && o && seSolapan(o, g);
  }).map(c => c.profesor_id!));
  const trabajan = new Set(clasesDia.map(c => c.profesor_id).filter(Boolean));
  return profesores
    .filter(p => p.activo && !ausentes.has(p.id) && !ocupados.has(p.id) && !pasariaDeSeguidas(d, clasesDia, g, p.id))
    .sort((a, b) => Number(trabajan.has(b.id)) - Number(trabajan.has(a.id)) || a.nombre.localeCompare(b.nombre, 'es'));
}

// ---------------------------------------------------------------------------------------------
// Resúmenes y texto para compartir
// ---------------------------------------------------------------------------------------------
/** «9:00–11:00 y 12:00–13:00»: las horas de un profesor en un día, juntando las clases seguidas. */
export function horasJuntas(grupos: Grupo[]): string {
  const ts = grupos.map(g => [g.hora_inicio, g.hora_fin] as [string, string]).sort((a, b) => a[0].localeCompare(b[0]));
  const juntas: [string, string][] = [];
  for (const t of ts) {
    const u = juntas[juntas.length - 1];
    if (u && t[0] <= u[1]) { if (t[1] > u[1]) u[1] = t[1]; } else juntas.push([...t]);
  }
  const txt = juntas.map(([a, b]) => `${hora(a).replace(/^0/, '')}–${hora(b).replace(/^0/, '')}`);
  return txt.length > 1 ? `${txt.slice(0, -1).join(', ')} y ${txt[txt.length - 1]}` : txt[0] ?? '';
}

export type LineaDia = { profesor: ProfesorCal | null; horas: string; bloques: string[]; minutos: number; seguidas: number };
export type DiaCuadrante = { fecha: string; sinClase: string | null; lineas: LineaDia[]; faltan: { g: Grupo; bloque: string }[] };

/** El cuadrante de un mes, día a día y profesor a profesor. */
export function resumenMes(mes: string, d: DatosGrupos, profesores: ProfesorCal[], cm: CuadranteMes, periodos: Periodo[]): DiaCuadrante[] {
  return diasDelMes(mes).map(fecha => {
    const sinClase = motivoSinClase(fecha, cm.cuadrante, periodos);
    const grupos = sinClase ? [] : d.grupos.filter(g => g.dia_semana === diaSemana(fecha));
    const porProfesor = new Map<string, Grupo[]>();
    const faltan: DiaCuadrante['faltan'] = [];
    for (const g of grupos) {
      const p = profesorEn(d, cm, g, fecha, true).id;
      if (!p) faltan.push({ g, bloque: nombreBloque(d, g) });
      else porProfesor.set(p, [...(porProfesor.get(p) ?? []), g]);
    }
    const lineas = [...porProfesor].map(([pid, gs]) => ({
      profesor: profesores.find(p => p.id === pid) ?? null,
      horas: horasJuntas(gs),
      bloques: [...new Set([...gs].sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio)).map(g => nombreBloque(d, g)))],
      minutos: gs.reduce((t, g) => t + duracionMin(g), 0),
      seguidas: rachaDeGrupos(gs)
    })).sort((a, b) => (a.profesor?.nombre ?? '').localeCompare(b.profesor?.nombre ?? '', 'es'));
    return { fecha, sinClase, lineas, faltan };
  });
}

export type TotalProfesor = { profesor: ProfesorCal; dias: number; fines: number; minutos: number };
export function totalesMes(dias: DiaCuadrante[], profesores: ProfesorCal[]): TotalProfesor[] {
  return profesores.map(p => {
    const suyos = dias.filter(x => x.lineas.some(l => l.profesor?.id === p.id));
    return {
      profesor: p, dias: suyos.length, fines: suyos.filter(x => diaSemana(x.fecha) >= 6).length,
      minutos: suyos.reduce((t, x) => t + (x.lineas.find(l => l.profesor?.id === p.id)?.minutos ?? 0), 0)
    };
  }).filter(t => t.dias > 0).sort((a, b) => a.profesor.nombre.localeCompare(b.profesor.nombre, 'es'));
}

const horasTxt = (min: number) => `${(min / 60).toLocaleString('es-ES', { maximumFractionDigits: 1 })} h`;
export { horasTxt };

/** Texto del cuadrante para WhatsApp (negritas con *asteriscos*). */
export function textoWhatsApp(escuela: string, mes: string, dias: DiaCuadrante[], totales: TotalProfesor[]): string {
  const t: string[] = [`*Cuadrante de ${nombreMes(mes)} · ${escuela}*`];
  const cerrados = dias.filter(x => x.sinClase === 'Día sin clases').map(x => Number(x.fecha.slice(8)));
  if (cerrados.length) t.push(`Sin clases: ${cerrados.length > 1 ? cerrados.slice(0, -1).join(', ') + ' y ' + cerrados[cerrados.length - 1] : cerrados[0]}`);
  for (const x of dias) {
    if (x.sinClase || (!x.lineas.length && !x.faltan.length)) continue;
    t.push('', `*${diaLargo(x.fecha)}*`);
    for (const l of x.lineas) t.push(`• ${l.profesor?.nombre ?? '—'}: ${l.horas} · ${l.bloques.join(', ')}`);
    for (const f of x.faltan) t.push(`⚠️ ${hora(f.g.hora_inicio)} ${f.bloque}: falta profesor`);
  }
  if (totales.length) {
    t.push('', '*Resumen del mes*');
    for (const r of totales) t.push(`• ${r.profesor.nombre}: ${r.dias} ${r.dias === 1 ? 'día' : 'días'} (${r.fines} de fin de semana) · ${horasTxt(r.minutos)}`);
  }
  return t.join('\n');
}

// ---------------------------------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------------------------------
const aCuadrante = (x: Cuadrante): Cuadrante => ({ ...x, sin_clase: x.sin_clase ?? [] });
const aMapa = (filas: ClaseCuadrante[]) => new Map(filas.map(c => [clave(c.fecha, c.grupo_id), c]));

/** Cuadrante de un mes (el administrador ve también el borrador; el equipo, solo el publicado). Si falta la migración, devuelve vacío. */
export function useCuadranteMes(mes: string) {
  const [estado, setEstado] = useState<{ mes: string; cm: CuadranteMes } | null>(null);
  const cargar = useCallback(async () => {
    if (!supabase) return;
    const [c, cl] = await Promise.all([
      supabase.from('cuadrantes').select('mes, estado, sin_clase, generado, publicado').eq('mes', mes),
      supabase.from('cuadrante_clases').select('fecha, grupo_id, profesor_id, origen').eq('mes', mes)
    ]);
    const cuadrante = !c.error && (c.data as Cuadrante[]).length ? aCuadrante((c.data as Cuadrante[])[0]) : null;
    setEstado({ mes, cm: { cuadrante, clases: aMapa(cl.error ? [] : cl.data as ClaseCuadrante[]) } });
  }, [mes]);
  useEffect(() => { cargar(); }, [cargar]);
  return { cm: estado?.mes === mes ? estado.cm : null, recargar: cargar };
}

export type DatosCalendario = {
  mes: string; profesores: ProfesorCal[]; ausencias: Ausencia[]; periodos: Periodo[];
  cm: CuadranteMes; anterior: ClaseCuadrante[];
  /** Ausencias de todo el equipo (sin motivo), para que cada profesor vea quién falta. */
  equipo: AusenciaEquipo[];
};

/** Todo lo del calendario de un mes: profesores, ausencias (las propias con motivo, o todas si es el administrador; las del equipo sin motivo), cuadrante y trimestres. */
export function useCalendario(mes: string) {
  const [datos, setDatos] = useState<DatosCalendario | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const anterior = sumarMeses(mes, -1);
    const [p, a, pe, c, cl, an, eq] = await Promise.all([
      supabase.from('profesores').select('id, nombre, activo, rol, dias_rotacion').order('nombre'),
      supabase.from('ausencias').select('id, profesor_id, fecha, motivo, creada').gte('fecha', mes).lt('fecha', sumarMeses(mes, 1)).order('fecha'),
      supabase.from('periodos').select('id, nombre, inicio, fin'),
      supabase.from('cuadrantes').select('mes, estado, sin_clase, generado, publicado').eq('mes', mes),
      supabase.from('cuadrante_clases').select('fecha, grupo_id, profesor_id, origen').eq('mes', mes),
      supabase.from('cuadrante_clases').select('fecha, grupo_id, profesor_id, origen').eq('mes', anterior),
      supabase.rpc('ausencias_equipo', { desde: mes, hasta: sumarMeses(mes, 1) })
    ]);
    const fallo = [p, a, pe, c, cl, an].find(r => r.error);
    if (fallo) { setError(mensajeErrorBD(fallo.error)); return; }
    const cuadrantes = (c.data as Cuadrante[]).map(aCuadrante);
    const ausencias = (a.data as Ausencia[]).map(x => ({ ...x, motivo: x.motivo ?? '' }));
    // Sin la migración «ausencias_equipo» cada uno ve solo las que le deja ver la tabla
    const equipo = eq.error ? ausencias.map(x => ({ profesor_id: x.profesor_id, fecha: x.fecha })) : (eq.data as AusenciaEquipo[]);
    setDatos({
      mes,
      profesores: (p.data as ProfesorCal[]).map(x => ({ ...x, dias_rotacion: x.dias_rotacion ?? [] })),
      ausencias,
      periodos: pe.data as Periodo[],
      equipo,
      cm: { cuadrante: cuadrantes[0] ?? null, clases: aMapa(cl.data as ClaseCuadrante[]) },
      anterior: an.data as ClaseCuadrante[]
    });
  }, [mes]);
  useEffect(() => { setDatos(null); recargar(); }, [recargar]);
  return { datos: datos?.mes === mes ? datos : null, error, recargar };
}
