-- =====================================================================
-- Alenda Golf · Paso 6 · Alumnos de ejemplo
-- Marca «ejemplo» en las fichas y 12 alumnos inventados para probar la app.
-- Todos los datos son ficticios (teléfonos 600 000 0xx, emails @ejemplo.test).
-- Se borran con supabase/utilidades/borrar_alumnos_ejemplo.sql cuando la Fase 1 esté validada.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

alter table public.alumnos add column if not exists ejemplo boolean not null default false;
comment on column public.alumnos.ejemplo is 'Alumno inventado para pruebas. Se borran todos juntos antes de cargar los reales.';

insert into public.alumnos (nombre, apellidos, fecha_nacimiento, nivel_id, estado, tutor, telefono, email,
                            contacto_emergencia, autoriza_imagen, observaciones, ejemplo)
select v.nombre, v.apellidos, v.nacimiento::date, n.id, v.estado, v.tutor, v.telefono, v.email,
       v.emergencia, v.imagen, v.observaciones, true
from (values
  ('Lucía',  'Ejemplo Martín',  '2018-03-14', 1, 'activo', 'Marta Martín',     '600 000 001', 'familia01@ejemplo.test', 'Abuela · 600 000 101', true,  ''),
  ('Hugo',   'Ejemplo Pérez',   '2017-07-02', 1, 'activo', 'Javier Pérez',     '600 000 002', 'familia02@ejemplo.test', 'Madre · 600 000 102',  true,  'Zurdo.'),
  ('Martina','Ejemplo Sánchez', '2016-11-20', 1, 'espera', 'Laura Sánchez',    '600 000 003', 'familia03@ejemplo.test', 'Padre · 600 000 103',  false, ''),
  ('Leo',    'Ejemplo Gómez',   '2015-01-09', 2, 'activo', 'Ana Gómez',        '600 000 004', 'familia04@ejemplo.test', 'Tía · 600 000 104',    true,  ''),
  ('Sofía',  'Ejemplo Ruiz',    '2014-05-30', 2, 'activo', 'Pablo Ruiz',       '600 000 005', 'familia05@ejemplo.test', 'Madre · 600 000 105',  true,  'Lleva gafas.'),
  ('Daniel', 'Ejemplo Torres',  '2014-09-12', 2, 'activo', 'Elena Torres',     '600 000 006', 'familia06@ejemplo.test', 'Padre · 600 000 106',  false, ''),
  ('Valeria','Ejemplo Navarro', '2012-02-17', 3, 'activo', 'Sergio Navarro',   '600 000 007', 'familia07@ejemplo.test', 'Madre · 600 000 107',  true,  ''),
  ('Mateo',  'Ejemplo Romero',  '2011-08-04', 3, 'activo', 'Cristina Romero',  '600 000 008', 'familia08@ejemplo.test', 'Padre · 600 000 108',  true,  ''),
  ('Carla',  'Ejemplo Díaz',    '2010-12-23', 3, 'baja',   'Raúl Díaz',        '600 000 009', 'familia09@ejemplo.test', 'Madre · 600 000 109',  true,  ''),
  ('Álvaro', 'Ejemplo Moreno',  '2009-04-11', 4, 'activo', 'Isabel Moreno',    '600 000 010', 'familia10@ejemplo.test', 'Padre · 600 000 110',  true,  'Compite en el circuito juvenil.'),
  ('Paula',  'Ejemplo Alonso',  '2008-10-06', 4, 'activo', 'Diego Alonso',     '600 000 011', 'familia11@ejemplo.test', 'Madre · 600 000 111',  true,  ''),
  ('Adrián', 'Ejemplo Herrera', '2010-06-28', 4, 'espera', 'Lucía Herrera',    '600 000 012', 'familia12@ejemplo.test', 'Padre · 600 000 112',  false, '')
) as v(nombre, apellidos, nacimiento, orden_nivel, estado, tutor, telefono, email, emergencia, imagen, observaciones)
-- Nivel según su posición en la lista de niveles de la escuela (1.º, 2.º, 3.º y 4.º)
left join lateral (
  select id from public.niveles order by orden, nombre offset v.orden_nivel - 1 limit 1
) n on true
where not exists (
  select 1 from public.alumnos a where a.nombre = v.nombre and a.apellidos = v.apellidos
);

commit;

-- Comprobación: los alumnos de ejemplo por estado
select case estado when 'activo' then 'Activos' when 'espera' then 'Lista de espera' else 'Bajas' end as estado,
       count(*) as alumnos_de_ejemplo
from public.alumnos
where ejemplo
group by estado
order by 1;
