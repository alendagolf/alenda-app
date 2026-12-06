-- =====================================================================
-- Alenda Golf · Configuración inicial (generada desde docs/config_actual.json)
-- No editar a mano: node scripts/generar-semilla.mjs
-- Se puede ejecutar más de una vez: lo que ya existe no se duplica.
-- =====================================================================
begin;

-- Escuela
insert into public.escuela (id, nombre, aforo_defecto) values (true, 'Alenda Golf', 6)
  on conflict (id) do nothing;

-- Niveles con sus indicadores de evaluación
insert into public.niveles (id, nombre, color, orden, indicadores) values
  ('ini', 'Iniciación', '#5E9E5B', 1, array['Agarre, postura y alineación', 'Putt: dirección y distancia en putts cortos', 'Chip y approach: contacto con la bola', 'Swing completo: equilibrio y final', 'Seguridad y normas en el campo de prácticas', 'Actitud, atención y esfuerzo']::text[]),
  ('bas', 'Intermedio', '#3A86B4', 2, array['Rutina de preparación: agarre, postura y alineación', 'Swing completo: contacto con hierros y maderas', 'Juego corto: chip, pitch y salida de bunker', 'Putt: control de la velocidad y lectura de la caída', 'Reglas y etiqueta en el campo', 'Actitud, autonomía y compromiso']::text[]),
  ('int', 'Avanzado', '#C29A1F', 3, array['Consistencia de contacto y dirección con hierros', 'Golpe de salida: dirección y distancia', 'Juego corto: control de distancias y recuperaciones', 'Putt: rendimiento de 1 a 3 metros', 'Rutina pre-golpe y gestión del recorrido', 'Actitud, autonomía y compromiso']::text[]),
  ('ava', 'Competición', '#CF6436', 4, array['Golpe largo: dispersión y control de la trayectoria', 'Wedges: control de distancias', 'Juego corto: up & down y bunker', 'Putt: embocados de 1 a 3 m y control de la velocidad', 'Estrategia y gestión del riesgo en el campo', 'Preparación mental y rutina de competición', 'Condición física y prevención']::text[]),
  ('com', 'Competición plus', '#7A50B0', 5, array['Golpe largo: dispersión, distancia y forma de golpe', 'Wedges: precisión a distancias objetivo', 'Juego corto: up & down bajo presión', 'Putt: rendimiento y control de la velocidad bajo presión', 'Estrategia de competición y análisis de estadísticas', 'Preparación mental: control emocional y foco', 'Condición física y prevención de lesiones']::text[])
  on conflict (id) do nothing;

-- Periodos de evaluación
insert into public.periodos (id, nombre, inicio, fin) values
  ('2026-27-T1', '1.er trimestre 2026-27', '2026-09-01', '2026-12-22'),
  ('2026-27-T2', '2.º trimestre 2026-27', '2027-01-07', '2027-03-26'),
  ('2026-27-T3', '3.er trimestre 2026-27', '2027-04-05', '2027-06-30')
  on conflict (id) do nothing;

-- Áreas de las notas técnicas
insert into public.areas_notas (nombre, orden) values
  ('Swing completo', 1),
  ('Juego corto', 2),
  ('Putt', 3),
  ('Juego en el campo', 4),
  ('Físico y mental', 5)
  on conflict (nombre) do nothing;

-- Profesores (el email se añade al crear sus cuentas de acceso)
insert into public.profesores (nombre, rol)
select v.nombre, v.rol from (values
  ('Juan Pedro', 'admin'),
  ('Castro', 'profesor'),
  ('Gustavo', 'profesor'),
  ('Kirstie', 'profesor')
) as v (nombre, rol)
where not exists (select 1 from public.profesores p where p.nombre = v.nombre);

commit;

-- Comprobación: niveles, periodos, áreas y profesores cargados
select 'Niveles' as dato, count(*)::text as cantidad, string_agg(nombre, ', ' order by orden) as detalle from public.niveles
union all select 'Periodos', count(*)::text, string_agg(nombre, ', ' order by inicio) from public.periodos
union all select 'Áreas de notas', count(*)::text, string_agg(nombre, ', ' order by orden) from public.areas_notas
union all select 'Profesores', count(*)::text, string_agg(nombre || ' (' || rol || ')', ', ' order by rol, nombre) from public.profesores;
