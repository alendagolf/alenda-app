-- =====================================================================
-- Alenda Golf · Paso 5b.1 · Configuración de las rotaciones
--  · grupos.publico: cada grupo es de adultos o de niños (nivel + público = «bloque»).
--  · profesores.dias_rotacion: días del fin de semana que cada profesor entra en la rotación
--    (6 = sábado, 7 = domingo; vacío = no entra).
--  · parejas_rotacion: dos grupos del mismo día y hora con dos profesores que se intercambian
--    los grupos cada semana (martes y viernes de 17:30 a 19:30).
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

-- 1. Público del grupo (se rellena desde la app al editar cada grupo)
alter table public.grupos add column if not exists publico text;
alter table public.grupos drop constraint if exists grupos_publico_check;
alter table public.grupos add constraint grupos_publico_check check (publico in ('adultos', 'ninos'));
comment on column public.grupos.publico is 'adultos o ninos. Con el nivel forma el «bloque» que sigue la misma programación.';

-- 2. Días de rotación de fin de semana de cada profesor
alter table public.profesores add column if not exists dias_rotacion smallint[] not null default '{}';
alter table public.profesores drop constraint if exists profesores_dias_rotacion_check;
alter table public.profesores add constraint profesores_dias_rotacion_check check (dias_rotacion <@ array[6, 7]::smallint[]);
comment on column public.profesores.dias_rotacion is 'Días del fin de semana en los que entra en la rotación: 6 = sábado, 7 = domingo.';
-- Valores iniciales acordados (solo si todavía no se han tocado)
update public.profesores set dias_rotacion = '{6,7}' where nombre in ('Juan Pedro', 'Castro', 'Gustavo') and dias_rotacion = '{}';
update public.profesores set dias_rotacion = '{7}' where nombre = 'Kirstie' and dias_rotacion = '{}';

-- 3. Parejas de rotación semanal
create table if not exists public.parejas_rotacion (
  id                uuid primary key default gen_random_uuid(),
  profesor_1        uuid not null references public.profesores (id) on delete restrict,
  profesor_2        uuid not null references public.profesores (id) on delete restrict,
  -- Lunes de una semana en la que profesor_1 da el grupo del lado 1 (y profesor_2 el del lado 2).
  -- En las semanas pares a partir de esa fecha se repite; en las impares se intercambian.
  semana_referencia date not null check (extract(isodow from semana_referencia) = 1),
  creada            timestamptz not null default now(),
  check (profesor_1 <> profesor_2)
);
comment on table public.parejas_rotacion is 'Dos grupos simultáneos cuyos dos profesores se intercambian cada semana.';
create index if not exists parejas_profesor_1_idx on public.parejas_rotacion (profesor_1);
create index if not exists parejas_profesor_2_idx on public.parejas_rotacion (profesor_2);

alter table public.grupos add column if not exists pareja_id uuid;
alter table public.grupos add column if not exists pareja_lado smallint;
alter table public.grupos drop constraint if exists grupos_pareja_fk;
alter table public.grupos drop constraint if exists grupos_pareja_lado_check;
alter table public.grupos drop constraint if exists grupos_pareja_unica;
-- Al deshacer una pareja, sus dos grupos quedan libres
alter table public.grupos add constraint grupos_pareja_fk foreign key (pareja_id)
  references public.parejas_rotacion (id) on delete set null;
-- Sin pareja no hay lado (también cuando la pareja se borra)
create or replace function app_priv.limpiar_lado_pareja() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if new.pareja_id is null then new.pareja_lado := null; end if;
  return new;
end;
$$;
revoke all on function app_priv.limpiar_lado_pareja() from public;
drop trigger if exists grupos_limpiar_lado on public.grupos;
create trigger grupos_limpiar_lado before insert or update on public.grupos
  for each row execute function app_priv.limpiar_lado_pareja();
alter table public.grupos add constraint grupos_pareja_lado_check
  check ((pareja_id is null and pareja_lado is null) or (pareja_id is not null and pareja_lado in (1, 2)));
alter table public.grupos add constraint grupos_pareja_unica unique (pareja_id, pareja_lado);
create index if not exists grupos_pareja_idx on public.grupos (pareja_id);

-- Permisos: el equipo las ve; solo el administrador las crea, cambia y borra
alter table public.parejas_rotacion enable row level security;
revoke all on table public.parejas_rotacion from anon, authenticated;
grant select, insert, update, delete on table public.parejas_rotacion to authenticated;
drop policy if exists "equipo ve" on public.parejas_rotacion;
drop policy if exists "admin crea" on public.parejas_rotacion;
drop policy if exists "admin modifica" on public.parejas_rotacion;
drop policy if exists "admin borra" on public.parejas_rotacion;
create policy "equipo ve" on public.parejas_rotacion for select to authenticated using ((select app_priv.es_equipo()));
create policy "admin crea" on public.parejas_rotacion for insert to authenticated with check ((select app_priv.es_admin()));
create policy "admin modifica" on public.parejas_rotacion for update to authenticated
  using ((select app_priv.es_admin())) with check ((select app_priv.es_admin()));
create policy "admin borra" on public.parejas_rotacion for delete to authenticated using ((select app_priv.es_admin()));

-- Si se elimina uno de los dos grupos, la pareja desaparece y el otro grupo queda libre
create or replace function app_priv.borrar_pareja_de_grupo() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if old.pareja_id is not null then
    delete from public.parejas_rotacion where id = old.pareja_id;
  end if;
  return old;
end;
$$;
revoke all on function app_priv.borrar_pareja_de_grupo() from public;
drop trigger if exists grupos_borrar_pareja on public.grupos;
create trigger grupos_borrar_pareja after delete on public.grupos
  for each row execute function app_priv.borrar_pareja_de_grupo();

-- Crear una pareja en un solo paso (todo o nada). Respeta los permisos de quien la llama.
create or replace function public.crear_pareja_rotacion(grupo_1 uuid, grupo_2 uuid, profesor_1 uuid, profesor_2 uuid)
  returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  g1 public.grupos;
  g2 public.grupos;
  nueva uuid;
begin
  if not app_priv.es_admin() then
    raise exception 'Solo el administrador puede crear parejas de rotación.' using errcode = '42501';
  end if;
  select * into g1 from public.grupos where id = grupo_1 for update;
  select * into g2 from public.grupos where id = grupo_2 for update;
  if g1.id is null or g2.id is null or g1.id = g2.id then
    raise exception 'Elige dos grupos distintos.' using errcode = 'AL003';
  end if;
  if g1.dia_semana <> g2.dia_semana or g1.hora_inicio <> g2.hora_inicio or g1.hora_fin <> g2.hora_fin then
    raise exception 'Los dos grupos tienen que ser el mismo día y a la misma hora.' using errcode = 'AL003';
  end if;
  if g1.pareja_id is not null or g2.pareja_id is not null then
    raise exception 'Uno de los grupos ya está en una pareja de rotación.' using errcode = 'AL003';
  end if;
  insert into public.parejas_rotacion (profesor_1, profesor_2, semana_referencia)
  values (profesor_1, profesor_2, date_trunc('week', now() at time zone 'Europe/Madrid')::date)
  returning id into nueva;
  update public.grupos set pareja_id = nueva, pareja_lado = 1, profesor_id = null where id = grupo_1;
  update public.grupos set pareja_id = nueva, pareja_lado = 2, profesor_id = null where id = grupo_2;
  return nueva;
end;
$$;
revoke all on function public.crear_pareja_rotacion(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.crear_pareja_rotacion(uuid, uuid, uuid, uuid) to authenticated;

commit;

-- Comprobación: profesores y sus días de rotación (6 = sábado, 7 = domingo)
select nombre, dias_rotacion from public.profesores order by nombre;
