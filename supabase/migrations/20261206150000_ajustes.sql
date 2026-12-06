-- =====================================================================
-- Alenda Golf · Paso 4 · Ajustes
--  1. Castro gestiona alumnos: los da de alta, edita cualquier ficha y los apunta
--     a grupos. No borra nada ni saca a nadie de un grupo (decisión de Juan Pedro,
--     06/12/2026). El permiso va fijo en esta migración; no se cambia desde la app.
--  2. Siempre tiene que quedar al menos un administrador activo con cuenta.
--  3. Un profesor con notas técnicas o pases de lista firmados no se borra: se da de baja.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

-- 1 · Permiso para gestionar alumnos -----------------------------------
alter table public.profesores
  add column if not exists gestiona_alumnos boolean not null default false;
comment on column public.profesores.gestiona_alumnos is
  'Puede dar de alta alumnos, editar fichas y apuntarlos a grupos (sin borrar). Hoy: solo Castro.';

update public.profesores set gestiona_alumnos = (nombre = 'Castro')
 where gestiona_alumnos is distinct from (nombre = 'Castro');

create or replace function app_priv.gestiona_alumnos() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profesores p
                 where p.user_id = (select auth.uid()) and p.activo
                   and (p.rol = 'admin' or p.gestiona_alumnos))
$$;
revoke all on function app_priv.gestiona_alumnos() from public;
grant execute on function app_priv.gestiona_alumnos() to authenticated;

-- Alumnos: el equipo consulta; administrador y Castro crean y editan; solo el administrador borra.
drop policy if exists "admin crea" on public.alumnos;
drop policy if exists "admin modifica" on public.alumnos;
drop policy if exists "gestion crea" on public.alumnos;
drop policy if exists "gestion modifica" on public.alumnos;
create policy "gestion crea" on public.alumnos for insert to authenticated
  with check ((select app_priv.gestiona_alumnos()));
create policy "gestion modifica" on public.alumnos for update to authenticated
  using ((select app_priv.gestiona_alumnos())) with check ((select app_priv.gestiona_alumnos()));

-- Grupos de cada alumno: administrador y Castro apuntan; solo el administrador cambia o quita.
drop policy if exists "admin crea" on public.alumno_grupo;
drop policy if exists "gestion apunta" on public.alumno_grupo;
create policy "gestion apunta" on public.alumno_grupo for insert to authenticated
  with check ((select app_priv.gestiona_alumnos()));

-- 2 · Nunca sin administrador ------------------------------------------
create or replace function app_priv.proteger_ultimo_admin() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if old.rol = 'admin' and old.activo
     and (tg_op = 'DELETE' or new.rol <> 'admin' or not new.activo)
     and not exists (select 1 from public.profesores p
                     where p.id <> old.id and p.rol = 'admin' and p.activo and p.user_id is not null)
  then
    raise exception 'Tiene que quedar al menos un administrador activo con cuenta.'
      using errcode = 'AL001';
  end if;
  return coalesce(new, old);
end;
$$;

drop trigger if exists proteger_ultimo_admin on public.profesores;
create trigger proteger_ultimo_admin
  before update of rol, activo or delete on public.profesores
  for each row execute function app_priv.proteger_ultimo_admin();

-- 3 · Un profesor con historial se da de baja, no se borra --------------
create or replace function app_priv.conservar_historial_profesor() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.notas_tecnicas n where n.profesor_id = old.id)
     or exists (select 1 from public.sesiones s where s.registrada_por = old.id)
  then
    raise exception 'Este profesor tiene notas o pases de lista firmados. Dalo de baja en lugar de borrarlo.'
      using errcode = 'AL002';
  end if;
  return old;
end;
$$;

drop trigger if exists conservar_historial on public.profesores;
create trigger conservar_historial
  before delete on public.profesores
  for each row execute function app_priv.conservar_historial_profesor();

revoke all on function app_priv.proteger_ultimo_admin(), app_priv.conservar_historial_profesor() from public;

commit;

-- Comprobación: el equipo con su rol y quién gestiona alumnos
select nombre,
       case rol when 'admin' then 'Administrador' else 'Profesor' end as rol,
       case when rol = 'admin' or gestiona_alumnos then 'Sí' else 'No' end as gestiona_alumnos,
       case when activo then 'Activo' else 'De baja' end as estado
from public.profesores
order by rol, nombre;
