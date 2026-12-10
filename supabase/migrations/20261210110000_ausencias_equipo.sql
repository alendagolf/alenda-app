-- =====================================================================
-- Alenda Golf · Ausencias visibles para todo el equipo
--  · ausencias_equipo(desde, hasta): quién falta y qué día, para cualquier profesor
--    del equipo, en cuanto se marca (sin esperar al cierre del plazo).
--  · El MOTIVO no se comparte: solo lo ven quien marca la ausencia y el administrador
--    (la tabla «ausencias» y sus permisos no cambian).
--  · Solo devuelve ausencias de profesores activos; sin sesión o fuera del equipo, nada.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

create or replace function public.ausencias_equipo(desde date, hasta date)
  returns table (profesor_id uuid, fecha date)
  language sql stable security definer set search_path = ''
as $$
  select a.profesor_id, a.fecha
  from public.ausencias a
  join public.profesores p on p.id = a.profesor_id and p.activo
  where (select app_priv.es_equipo())
    and a.fecha >= desde and a.fecha < hasta
  order by a.fecha, p.nombre
$$;
comment on function public.ausencias_equipo(date, date) is
  'Ausencias del equipo entre «desde» (incluido) y «hasta» (excluido): solo profesor y día, sin motivo.';
revoke all on function public.ausencias_equipo(date, date) from public, anon;
grant execute on function public.ausencias_equipo(date, date) to authenticated;

commit;

-- Comprobación: la función existe y solo la pueden usar las cuentas con sesión
select exists (select 1 from pg_proc where proname = 'ausencias_equipo') as funcion_creada,
       has_function_privilege('anon', 'public.ausencias_equipo(date, date)', 'execute') as sin_sesion_puede,
       has_function_privilege('authenticated', 'public.ausencias_equipo(date, date)', 'execute') as equipo_puede;
