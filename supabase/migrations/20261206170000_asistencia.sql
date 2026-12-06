-- =====================================================================
-- Alenda Golf · Paso 7 · Cálculo de la asistencia
-- Dos vistas de solo lectura que calculan la asistencia en la base de datos:
--  · asistencia_alumnos: por alumno, % de asistencia, faltas y aviso (dos últimas marcas = falta).
--  · asistencia_resumen: asistencia de toda la escuela en los últimos 30 días.
-- Asistencia % = P / (P + F + J), sin contar las clases canceladas.
-- Las vistas respetan los permisos de las tablas (security_invoker): sin sesión no se ve nada.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

create or replace view public.asistencia_alumnos with (security_invoker = true) as
with marcas as (
  select x.alumno_id, x.marca, s.fecha,
         row_number() over (partition by x.alumno_id order by s.fecha desc, s.actualizada desc) as orden
  from public.asistencias x
  join public.sesiones s on s.id = x.sesion_id
  where not s.cancelada
)
select alumno_id,
       count(*)::int                                   as clases,
       count(*) filter (where marca = 'P')::int        as presentes,
       count(*) filter (where marca = 'F')::int        as faltas,
       count(*) filter (where marca = 'J')::int        as justificadas,
       round(100.0 * count(*) filter (where marca = 'P') / count(*))::int as porcentaje,
       max(fecha)                                      as ultima_clase,
       -- Aviso: las dos marcas más recientes son falta sin justificar
       count(*) filter (where orden <= 2 and marca = 'F') = 2 as aviso
from marcas
group by alumno_id;

comment on view public.asistencia_alumnos is 'Asistencia de cada alumno (sin clases canceladas) y aviso si sus dos últimas marcas son falta.';

create or replace view public.asistencia_resumen with (security_invoker = true) as
select count(*)::int as clases_marcadas,
       case when count(*) = 0 then null
            else round(100.0 * count(*) filter (where x.marca = 'P') / count(*))::int end as porcentaje_30_dias
from public.asistencias x
join public.sesiones s on s.id = x.sesion_id
where not s.cancelada
  and s.fecha > (now() at time zone 'Europe/Madrid')::date - 30;

comment on view public.asistencia_resumen is 'Asistencia de toda la escuela en los últimos 30 días.';

revoke all on public.asistencia_alumnos, public.asistencia_resumen from anon, authenticated;
grant select on public.asistencia_alumnos, public.asistencia_resumen to authenticated;

commit;

-- Comprobación: las dos vistas existen y responden
select 'asistencia_alumnos' as vista, count(*) as filas from public.asistencia_alumnos
union all
select 'asistencia_resumen', count(*) from public.asistencia_resumen;
