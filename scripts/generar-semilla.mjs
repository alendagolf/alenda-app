// Genera la carga inicial de la base de datos a partir de docs/config_actual.json.
// Uso: node scripts/generar-semilla.mjs  →  escribe supabase/migrations/20261206120100_configuracion_inicial.sql
import { readFileSync, writeFileSync } from 'node:fs';

const cfg = JSON.parse(readFileSync(new URL('../docs/config_actual.json', import.meta.url), 'utf8'));
const destino = new URL('../supabase/migrations/20261206120100_configuracion_inicial.sql', import.meta.url);

const q = v => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const arr = a => `array[${a.map(q).join(', ')}]::text[]`;

const lineas = [
  '-- =====================================================================',
  '-- Alenda Golf · Configuración inicial (generada desde docs/config_actual.json)',
  '-- No editar a mano: node scripts/generar-semilla.mjs',
  '-- Se puede ejecutar más de una vez: lo que ya existe no se duplica.',
  '-- =====================================================================',
  'begin;',
  '',
  '-- Escuela',
  `insert into public.escuela (id, nombre, aforo_defecto) values (true, ${q(cfg.escuela.nombre)}, ${Number(cfg.escuela.aforo_defecto)})`,
  '  on conflict (id) do nothing;',
  '',
  '-- Niveles con sus indicadores de evaluación',
  'insert into public.niveles (id, nombre, color, orden, indicadores) values',
  cfg.niveles
    .map(n => `  (${q(n.id)}, ${q(n.nombre)}, ${q(n.color)}, ${Number(n.orden)}, ${arr(n.indicadores)})`)
    .join(',\n'),
  '  on conflict (id) do nothing;',
  '',
  '-- Periodos de evaluación',
  'insert into public.periodos (id, nombre, inicio, fin) values',
  cfg.periodos.map(p => `  (${q(p.id)}, ${q(p.nombre)}, ${q(p.inicio)}, ${q(p.fin)})`).join(',\n'),
  '  on conflict (id) do nothing;',
  '',
  '-- Áreas de las notas técnicas',
  'insert into public.areas_notas (nombre, orden) values',
  cfg.areas_notas.map((a, i) => `  (${q(a)}, ${i + 1})`).join(',\n'),
  '  on conflict (nombre) do nothing;',
  '',
  '-- Profesores (el email se añade al crear sus cuentas de acceso)',
  'insert into public.profesores (nombre, rol)',
  'select v.nombre, v.rol from (values',
  cfg.profesores.map(p => `  (${q(p.nombre)}, ${q(p.rol)})`).join(',\n'),
  ') as v (nombre, rol)',
  'where not exists (select 1 from public.profesores p where p.nombre = v.nombre);',
  '',
  'commit;',
  '',
  '-- Comprobación: niveles, periodos, áreas y profesores cargados',
  "select 'Niveles' as dato, count(*)::text as cantidad, string_agg(nombre, ', ' order by orden) as detalle from public.niveles",
  "union all select 'Periodos', count(*)::text, string_agg(nombre, ', ' order by inicio) from public.periodos",
  "union all select 'Áreas de notas', count(*)::text, string_agg(nombre, ', ' order by orden) from public.areas_notas",
  "union all select 'Profesores', count(*)::text, string_agg(nombre || ' (' || rol || ')', ', ' order by rol, nombre) from public.profesores;",
  ''
];

writeFileSync(destino, lineas.join('\n'));
console.log('Escrito', destino.pathname);
