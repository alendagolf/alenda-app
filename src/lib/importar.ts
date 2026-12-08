// Importación y exportación de alumnos (Excel .xlsx o CSV). Solo la usa el administrador.
// La lógica de este archivo no toca la base de datos: lee, interpreta y comprueba las filas.
import { DIAS } from './fechas';
import { hora, nombreBloque, ordenGrupos, type DatosGrupos, type EstadoAlumno, type Grupo, type Nivel } from './grupos';

export type Celda = string | number | boolean | Date | null;
export type Tabla = Celda[][];

/** Sin tildes, en minúsculas y con los espacios justos. */
export const normal = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// ---------------------------------------------------------------------------------------------
// Columnas
// ---------------------------------------------------------------------------------------------
export type Campo = '' | 'nombre' | 'apellidos' | 'completo' | 'nacimiento' | 'nivel' | 'estado' | 'grupo'
  | 'tutor' | 'telefono' | 'email' | 'emergencia' | 'imagen' | 'observaciones';

export const CAMPOS: [Campo, string][] = [
  ['', 'No importar'], ['nombre', 'Nombre'], ['apellidos', 'Apellidos'], ['completo', 'Nombre y apellidos (juntos)'],
  ['nacimiento', 'Fecha de nacimiento'], ['nivel', 'Nivel'], ['estado', 'Estado'], ['grupo', 'Grupo'],
  ['tutor', 'Tutor/a'], ['telefono', 'Teléfono'], ['email', 'Email'], ['emergencia', 'Contacto de emergencia'],
  ['imagen', 'Autoriza imagen'], ['observaciones', 'Observaciones']
];

/** Títulos de la plantilla y de la exportación (en este orden). */
export const TITULOS = ['Nombre', 'Apellidos', 'Fecha de nacimiento', 'Nivel', 'Estado', 'Grupo', 'Tutor/a', 'Teléfono',
  'Email', 'Contacto de emergencia', 'Autoriza imagen', 'Observaciones'];

/** Qué dato parece una columna por su título. */
export function adivinarCampo(titulo: string): Campo {
  const n = normal(titulo);
  if (!n) return '';
  if (/emergencia/.test(n)) return 'emergencia';
  if (/apellido/.test(n) && /nombre/.test(n)) return 'completo';
  if (/apellido/.test(n)) return 'apellidos';
  if (/tel|movil|whats/.test(n)) return 'telefono';
  if (/mail|correo/.test(n)) return 'email';
  if (/tutor|padre|madre|responsable|familia/.test(n)) return 'tutor';
  if (/nacim|cumple|edad/.test(n)) return 'nacimiento';
  if (/grupo|horario|clase/.test(n)) return 'grupo';
  if (/nivel|categoria/.test(n)) return 'nivel';
  if (/estado|situacion/.test(n)) return 'estado';
  if (/imagen|foto/.test(n)) return 'imagen';
  if (/observ|nota|alerg|coment/.test(n)) return 'observaciones';
  if (/nombre completo|alumno|jugador/.test(n)) return 'completo';
  if (/nombre/.test(n)) return 'nombre';
  return '';
}

/** Un dato por columna; las observaciones pueden venir de varias. */
export function mapaInicial(titulos: Celda[]): Campo[] {
  const usados = new Set<Campo>();
  return titulos.map(t => {
    const c = adivinarCampo(celdaTexto(t));
    if (!c || (usados.has(c) && c !== 'observaciones')) return '';
    usados.add(c);
    return c;
  });
}

// ---------------------------------------------------------------------------------------------
// Lectura de archivos y de celdas pegadas
// ---------------------------------------------------------------------------------------------
/** CSV o celdas copiadas de Excel (tabuladores). Admite comillas y saltos de línea dentro de una celda. */
export function leerTexto(texto: string): Tabla {
  const t = texto.replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const primera = t.split('\n').find(l => l.trim()) ?? '';
  const sep = primera.includes('\t') ? '\t' : (primera.split(';').length >= primera.split(',').length ? ';' : ',');
  const filas: Tabla = [];
  let fila: Celda[] = [], celda = '', comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"') { if (t[i + 1] === '"') { celda += '"'; i++; } else comillas = false; } else celda += c;
    } else if (c === '"' && !celda.trim()) { comillas = true; celda = ''; }
    else if (c === sep) { fila.push(celda.trim()); celda = ''; }
    else if (c === '\n') { fila.push(celda.trim()); filas.push(fila); fila = []; celda = ''; }
    else celda += c;
  }
  if (celda || fila.length) { fila.push(celda.trim()); filas.push(fila); }
  return filas.filter(f => f.some(x => String(x ?? '').trim()));
}

/** Lee la primera hoja de un .xlsx o un CSV. */
export async function leerArchivo(archivo: File): Promise<Tabla> {
  const nombre = archivo.name.toLowerCase();
  if (nombre.endsWith('.xls')) throw new Error('Ese archivo es del Excel antiguo (.xls). Ábrelo en Excel y guárdalo como «Libro de Excel (.xlsx)» o como CSV.');
  if (nombre.endsWith('.xlsx') || archivo.type.includes('spreadsheetml')) {
    const { readSheet } = await import('read-excel-file/browser');
    try {
      return (await readSheet(archivo)).filter(f => f.some(x => x !== null && String(x).trim()));
    } catch {
      throw new Error('No se ha podido leer el Excel. Comprueba que el archivo no está dañado o guárdalo como CSV.');
    }
  }
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  let texto: string;
  try { texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { texto = new TextDecoder('windows-1252').decode(bytes); }   // CSV guardado por Excel en español
  return leerTexto(texto);
}

const dos = (n: number) => String(n).padStart(2, '0');

/** Lo que se ve en una celda. */
export function celdaTexto(v: Celda | undefined): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : `${dos(v.getUTCDate())}/${dos(v.getUTCMonth() + 1)}/${v.getUTCFullYear()}`;
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : String(v).replace('.', ',');
  return String(v).trim();
}

// ---------------------------------------------------------------------------------------------
// Interpretación de cada dato
// ---------------------------------------------------------------------------------------------
const fechaValida = (y: number, m: number, d: number) => {
  const f = new Date(Date.UTC(y, m - 1, d));
  return f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
};

/** Fecha de nacimiento: fecha de Excel, «15/03/2015», «15-3-15», «2015-03-15» o número de serie de Excel. */
export function aFecha(v: Celda | undefined, hoy: string): string | null {
  if (v === null || v === undefined || v === '') return null;
  let y: number, m: number, d: number;
  if (v instanceof Date) { if (isNaN(v.getTime())) return null; y = v.getUTCFullYear(); m = v.getUTCMonth() + 1; d = v.getUTCDate(); }
  else if (typeof v === 'number') {
    if (v < 1 || v > 80000) return null;
    const f = new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
    y = f.getUTCFullYear(); m = f.getUTCMonth() + 1; d = f.getUTCDate();
  } else {
    const s = String(v).trim();
    let r = s.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/);
    if (r) {
      d = +r[1]; m = +r[2]; y = +r[3];
      if (y < 100) y += (2000 + y > +hoy.slice(0, 4)) ? 1900 : 2000;
    } else if ((r = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/))) { y = +r[1]; m = +r[2]; d = +r[3]; }
    else return null;
  }
  if (!fechaValida(y, m, d)) return null;
  const iso = `${y}-${dos(m)}-${dos(d)}`;
  return iso > hoy || y < 1920 ? null : iso;
}

/** Nivel por su nombre (sin tildes); vale el principio del nombre («Inic» → Iniciación). */
export function aNivel(texto: string, niveles: Nivel[]): Nivel | null {
  const n = normal(texto);
  if (!n) return null;
  return niveles.find(x => normal(x.nombre) === n)
    ?? niveles.find(x => normal(x.nombre).startsWith(n) && n.length >= 3)
    ?? niveles.find(x => n.startsWith(normal(x.nombre)))
    ?? null;
}

export function aEstado(texto: string): EstadoAlumno | null {
  const n = normal(texto);
  if (!n || /^(activ|alta|si$|s$)/.test(n)) return 'activo';
  if (/espera|pendiente|reserva/.test(n)) return 'espera';
  if (/baja|inactiv|no$/.test(n)) return 'baja';
  return null;
}

export function aSiNo(v: Celda | undefined): boolean | null {
  if (typeof v === 'boolean') return v;
  const n = normal(celdaTexto(v ?? null));
  if (!n) return false;
  if (/^(si|s|x|1|true|yes|autoriza)/.test(n)) return true;
  if (/^(no|n|0|false)/.test(n)) return false;
  return null;
}

/** «Apellidos, Nombre» o «Nombre Apellido Apellido». */
export function partirNombre(texto: string): { nombre: string; apellidos: string } {
  const t = texto.replace(/\s+/g, ' ').trim();
  if (t.includes(',')) {
    const [ap, ...no] = t.split(',');
    return { nombre: no.join(',').trim(), apellidos: ap.trim() };
  }
  const p = t.split(' ');
  if (p.length <= 1) return { nombre: t, apellidos: '' };
  const enNombre = p.length >= 4 ? 2 : 1;   // «María José García López»
  return { nombre: p.slice(0, enNombre).join(' '), apellidos: p.slice(enNombre).join(' ') };
}

// ---------------------------------------------------------------------------------------------
// Grupos: «Sábado 10:00», «sab 10h Iniciación niños», varios separados por «;»
// ---------------------------------------------------------------------------------------------
const DIAS_TEXTO: [RegExp, number][] = [
  [/^lun/, 1], [/^mar/, 2], [/^mie/, 3], [/^jue/, 4], [/^vie/, 5], [/^sab/, 6], [/^dom/, 7]
];

/** «Sábado 10:00 · Iniciación · Niños»: el texto con el que se exporta y que se puede volver a importar. */
export const textoGrupo = (d: Pick<DatosGrupos, 'niveles'>, g: Grupo) => `${DIAS[g.dia_semana]} ${hora(g.hora_inicio)} · ${nombreBloque(d, g)}`;

export function partirGrupos(texto: string): string[] {
  return texto.split(/[;\n|+]|\s\/\s|,(?=\s*(?:lun|mar|mi[eé]|jue|vie|s[aá]b|dom))|\sy\s(?=(?:lun|mar|mi[eé]|jue|vie|s[aá]b|dom))/i)
    .map(s => s.trim()).filter(Boolean);
}

type Pista = { nivelId: string | null; publico: 'ninos' | 'adultos' | null };
export type ResultadoGrupo = { grupo: Grupo } | { error: string };

/** Busca el grupo de un texto. Si hay varios a esa hora, decide por el nivel o el público escritos o por los del alumno. */
export function buscarGrupo(texto: string, d: DatosGrupos, alumno: Pista): ResultadoGrupo {
  const n = normal(texto);
  const palabras = n.split(/[\s·.,\-–]+/).filter(Boolean);
  const dia = palabras.map(p => DIAS_TEXTO.find(([re]) => re.test(p))?.[1]).find(Boolean);
  const h = n.match(/(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?/);
  if (!dia || !h) return { error: `no se entiende el grupo «${texto}» (escribe el día y la hora, por ejemplo «Sábado 10:00»)` };
  const hh = +h[1], mm = h[2] ? +h[2] : 0;
  if (hh > 23 || mm > 59) return { error: `hora no válida en «${texto}»` };
  const horaTxt = `${dos(hh)}:${dos(mm)}`;
  let cands = d.grupos.filter(g => g.dia_semana === dia && hora(g.hora_inicio) === horaTxt);
  if (!cands.length) return { error: `no hay ningún grupo el ${DIAS[dia].toLowerCase()} a las ${horaTxt}` };
  if (cands.length > 1) {
    // Pistas escritas tras la hora («Iniciación», «niños»)
    const resto = n.slice((h.index ?? 0) + h[0].length);
    const nivel = d.niveles.filter(x => resto.includes(normal(x.nombre))).sort((a, b) => b.nombre.length - a.nombre.length)[0];
    const publico = /nin/.test(resto) ? 'ninos' : /adult/.test(resto) ? 'adultos' : null;
    const filtrar = (f: (g: Grupo) => boolean) => { const r = cands.filter(f); if (r.length) cands = r; };
    if (nivel) filtrar(g => g.nivel_id === nivel.id);
    if (publico) filtrar(g => g.publico === publico);
    if (cands.length > 1 && alumno.nivelId) filtrar(g => g.nivel_id === alumno.nivelId);
    if (cands.length > 1 && alumno.publico) filtrar(g => g.publico === alumno.publico);
  }
  if (cands.length > 1) {
    return { error: `hay ${cands.length} grupos el ${DIAS[dia].toLowerCase()} a las ${horaTxt} (${cands.map(g => nombreBloque(d, g)).join(', ')}): añade el nivel, por ejemplo «${textoGrupo(d, cands[0])}»` };
  }
  return { grupo: cands[0] };
}

// ---------------------------------------------------------------------------------------------
// Análisis de todas las filas
// ---------------------------------------------------------------------------------------------
export type AlumnoNuevo = {
  nombre: string; apellidos: string; fecha_nacimiento: string | null; nivel_id: string | null; estado: EstadoAlumno;
  tutor: string; telefono: string; email: string; contacto_emergencia: string; autoriza_imagen: boolean; observaciones: string;
};
export type FilaAnalizada = {
  fila: number;                       // número de fila en la hoja (la 1 son los títulos)
  alumno: AlumnoNuevo;
  grupos: Grupo[];
  tipo: 'nuevo' | 'repetido' | 'error';
  problemas: string[];                // en un alumno nuevo: datos que no se importan; en un error: por qué no se importa
};
export type Analisis = { filas: FilaAnalizada[]; nuevos: FilaAnalizada[]; repetidos: FilaAnalizada[]; errores: FilaAnalizada[]; conAvisos: FilaAnalizada[] };

const edad = (nac: string, hoy: string) => {
  const a = +hoy.slice(0, 4) - +nac.slice(0, 4);
  return hoy.slice(5) < nac.slice(5) ? a - 1 : a;
};

export const MAX_FILAS = 2000;

export function analizar(tabla: Tabla, mapa: Campo[], d: DatosGrupos, hoy: string): Analisis {
  // Alumnos que ya están en la app (mismo nombre y apellidos) y plazas ocupadas por alumnos activos
  const existentes = new Set(d.alumnos.map(a => normal(`${a.nombre} ${a.apellidos}`)));
  const ocupadas = new Map<string, number>();
  const activos = new Set(d.alumnos.filter(a => a.estado === 'activo').map(a => a.id));
  for (const x of d.asignaciones) if (activos.has(x.alumno_id)) ocupadas.set(x.grupo_id, (ocupadas.get(x.grupo_id) ?? 0) + 1);

  const filas: FilaAnalizada[] = [];
  tabla.slice(1, MAX_FILAS + 1).forEach((r, i) => {
    const val = (c: Campo) => mapa.map((m, j) => (m === c ? r[j] : undefined)).filter(x => x !== undefined && x !== null && celdaTexto(x) !== '');
    const txt = (c: Campo, sep = ' ') => val(c).map(celdaTexto).join(sep).trim();
    const problemas: string[] = [];

    let nombre = txt('nombre'), apellidos = txt('apellidos');
    if (!nombre && txt('completo')) ({ nombre, apellidos } = partirNombre(txt('completo')));
    else if (nombre && !apellidos && txt('completo')) apellidos = partirNombre(txt('completo')).apellidos;

    const alumno: AlumnoNuevo = {
      nombre: nombre.slice(0, 80), apellidos: apellidos.slice(0, 120), fecha_nacimiento: null, nivel_id: null, estado: 'activo',
      tutor: txt('tutor').slice(0, 120), telefono: txt('telefono', ' / ').slice(0, 60), email: txt('email').toLowerCase().slice(0, 120),
      contacto_emergencia: txt('emergencia', ' / ').slice(0, 200), autoriza_imagen: false, observaciones: txt('observaciones', ' · ').slice(0, 1000)
    };
    const fila: FilaAnalizada = { fila: i + 2, alumno, grupos: [], tipo: 'nuevo', problemas };
    filas.push(fila);
    if (!alumno.nombre) {
      fila.tipo = 'error';
      problemas.push('falta el nombre del alumno');
      return;
    }

    const nac = val('nacimiento')[0];
    if (nac !== undefined) {
      alumno.fecha_nacimiento = aFecha(nac, hoy);
      if (!alumno.fecha_nacimiento) problemas.push(`fecha de nacimiento no válida («${celdaTexto(nac)}»)`);
    }
    if (txt('nivel')) {
      const nv = aNivel(txt('nivel'), d.niveles);
      if (nv) alumno.nivel_id = nv.id; else problemas.push(`nivel desconocido («${txt('nivel')}»)`);
    }
    if (txt('estado')) {
      const e = aEstado(txt('estado'));
      if (e) alumno.estado = e; else problemas.push(`estado desconocido («${txt('estado')}»): se importa como activo`);
    }
    const img = val('imagen')[0];
    if (img !== undefined) {
      const s = aSiNo(img);
      if (s === null) problemas.push(`«Autoriza imagen» no se entiende («${celdaTexto(img)}»): se deja en No`);
      else alumno.autoriza_imagen = s;
    }
    if (alumno.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(alumno.email)) { problemas.push(`email no válido («${alumno.email}»)`); alumno.email = ''; }

    const clave = normal(`${alumno.nombre} ${alumno.apellidos}`);
    if (existentes.has(clave)) { fila.tipo = 'repetido'; return; }
    existentes.add(clave);

    // Grupos
    const publico = alumno.fecha_nacimiento ? (edad(alumno.fecha_nacimiento, hoy) < 18 ? 'ninos' : 'adultos') : null;
    for (const parte of partirGrupos(txt('grupo', '; '))) {
      const r = buscarGrupo(parte, d, { nivelId: alumno.nivel_id, publico });
      if ('error' in r) { problemas.push(r.error); continue; }
      const g = r.grupo;
      if (fila.grupos.includes(g)) continue;
      if (alumno.estado === 'activo') {
        const n = ocupadas.get(g.id) ?? 0;
        if (n >= g.aforo) { problemas.push(`el grupo ${textoGrupo(d, g)} está completo (${g.aforo} ${g.aforo === 1 ? "plaza" : "plazas"}): no se le apunta`); continue; }
        ocupadas.set(g.id, n + 1);
      }
      fila.grupos.push(g);
    }
    // Sin nivel escrito, el del grupo
    if (!alumno.nivel_id && fila.grupos.length) alumno.nivel_id = fila.grupos[0].nivel_id;
  });

  return {
    filas,
    nuevos: filas.filter(f => f.tipo === 'nuevo'),
    repetidos: filas.filter(f => f.tipo === 'repetido'),
    errores: filas.filter(f => f.tipo === 'error'),
    conAvisos: filas.filter(f => f.tipo === 'nuevo' && f.problemas.length)
  };
}

// ---------------------------------------------------------------------------------------------
// Exportación
// ---------------------------------------------------------------------------------------------
export type AlumnoCompleto = AlumnoNuevo & { id: string; fecha_alta: string };
export const ESTADO_TXT: Record<EstadoAlumno, string> = { activo: 'Activo', espera: 'Lista de espera', baja: 'Baja' };

/** Filas de la exportación, con los mismos títulos que la plantilla (y la fecha de alta al final). */
export function filasExportacion(alumnos: AlumnoCompleto[], d: DatosGrupos): (string | Date | null)[][] {
  const aFechaUTC = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`) : null);
  return [...alumnos]
    .sort((a, b) => a.apellidos.localeCompare(b.apellidos, 'es') || a.nombre.localeCompare(b.nombre, 'es'))
    .map(a => {
      const gs = d.asignaciones.filter(x => x.alumno_id === a.id).map(x => d.grupos.find(g => g.id === x.grupo_id))
        .filter((g): g is Grupo => !!g).sort(ordenGrupos);
      return [a.nombre, a.apellidos, aFechaUTC(a.fecha_nacimiento), d.niveles.find(n => n.id === a.nivel_id)?.nombre ?? '',
        ESTADO_TXT[a.estado], gs.map(g => textoGrupo(d, g)).join('; '), a.tutor, a.telefono, a.email, a.contacto_emergencia,
        a.autoriza_imagen ? 'Sí' : 'No', a.observaciones, aFechaUTC(a.fecha_alta)];
    });
}

/** CSV para Excel en español: separado por «;», con BOM para que respete las tildes. */
export function aCSV(filas: (string | Date | null)[][]): string {
  const celda = (v: string | Date | null) => {
    const s = v instanceof Date ? celdaTexto(v) : (v ?? '');
    return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + filas.map(f => f.map(celda).join(';')).join('\r\n') + '\r\n';
}

/** Hoja de ayuda de la plantilla: grupos, niveles y valores admitidos. */
export function filasAyuda(d: DatosGrupos): string[][] {
  const grupos = [...d.grupos].sort(ordenGrupos).map(g => textoGrupo(d, g));
  const filas: string[][] = [
    ['Cómo rellenar la plantilla'],
    ['· Una fila por alumno. Solo el nombre es obligatorio.'],
    ['· Grupo: copia el texto de la lista de abajo. Si va a varios grupos, sepáralos con punto y coma (;).'],
    ['· Basta con el día y la hora («Sábado 10:00») si a esa hora solo hay un grupo.'],
    ['· Estado: Activo, Lista de espera o Baja (si se deja vacío, Activo).'],
    ['· Fecha de nacimiento: día/mes/año, por ejemplo 15/03/2015.'],
    ['· Autoriza imagen: Sí o No.'],
    ['· Si un alumno ya está en la app (mismo nombre y apellidos), no se vuelve a crear.'],
    [''],
    ['Niveles'], ...d.niveles.map(n => [n.nombre]),
    [''],
    ['Grupos'], ...grupos.map(g => [g])
  ];
  return filas;
}

