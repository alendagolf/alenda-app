-- =====================================================================
-- Alenda Golf · Los profesores solo consultan las fichas de alumnos
-- Crear, editar y borrar alumnos y asignarlos a grupos: solo el administrador.
-- Sirve tanto si antes se aplicó la versión en la que los profesores editaban fichas
-- como si no. Se puede ejecutar más de una vez.
-- =====================================================================
begin;

do $$
declare
  t text;
  pol text;
begin
  foreach t in array array['alumnos', 'alumno_grupo']
  loop
    -- Quita las políticas que hubiera (de cualquiera de las dos versiones)
    foreach pol in array array['equipo ve', 'equipo crea', 'equipo modifica', 'equipo asigna', 'equipo quita',
                                'admin crea', 'admin modifica', 'admin borra']
    loop
      execute format('drop policy if exists %I on public.%I', pol, t);
    end loop;
    -- Y deja las definitivas
    execute format('create policy "equipo ve" on public.%I for select to authenticated using ((select app_priv.es_equipo()))', t);
    execute format('create policy "admin crea" on public.%I for insert to authenticated with check ((select app_priv.es_admin()))', t);
    execute format('create policy "admin modifica" on public.%I for update to authenticated using ((select app_priv.es_admin())) with check ((select app_priv.es_admin()))', t);
    execute format('create policy "admin borra" on public.%I for delete to authenticated using ((select app_priv.es_admin()))', t);
  end loop;
end;
$$;

commit;

-- Comprobación: debe mostrar 8 filas (4 por tabla), todas «equipo ve» o «admin …»
select tablename as tabla, policyname as permiso, cmd as accion
from pg_policies
where schemaname = 'public' and tablename in ('alumnos', 'alumno_grupo')
order by tablename, policyname;
