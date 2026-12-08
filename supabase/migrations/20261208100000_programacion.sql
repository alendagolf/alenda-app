-- =====================================================================
-- Alenda Golf · Paso 5b.2 · Programación semanal por bloque
--  · contenidos: Swing completo, Juego corto (con bunker), Putt y Juego en el campo, con su zona.
--  · fichas: fichas de sesión (objetivo, metodología, ejercicios, material, enlace al PDF).
--  · programacion: lo que trabaja cada bloque (nivel + público) cada semana. Si una semana no
--    tiene fila, la app aplica el ciclo por defecto (escalonado de 4 semanas).
--  · grupos.sigue_programacion: un grupo concreto puede quedar fuera de la programación.
--  · profesores.coordina_programacion: además del administrador, edita la programación y las
--    fichas y saca grupos de la programación. Hoy: Castro (decisión de Juan Pedro, 08/12/2026).
--    Igual que gestiona_alumnos, no se cambia desde la app, solo con una migración.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

-- 1. Quién coordina la programación ---------------------------------------
alter table public.profesores add column if not exists coordina_programacion boolean not null default false;
comment on column public.profesores.coordina_programacion is
  'Edita la programación y las fichas y saca grupos de la programación (además del administrador). Hoy: Castro.';
update public.profesores set coordina_programacion = true where nombre = 'Castro' and not coordina_programacion;

create or replace function app_priv.coordina_programacion() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profesores p
                 where p.user_id = (select auth.uid()) and p.activo
                   and (p.rol = 'admin' or p.coordina_programacion))
$$;
revoke all on function app_priv.coordina_programacion() from public;
grant execute on function app_priv.coordina_programacion() to authenticated;

-- 2. Contenidos y su zona ----------------------------------------------------
create table if not exists public.contenidos (
  id     text primary key,
  nombre text not null check (length(trim(nombre)) > 0),
  zona   text not null default '',
  color  text not null default '#8A948F' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  orden  smallint not null default 0
);
comment on table public.contenidos is 'Contenidos de la programación, con la zona del club donde se trabajan. El orden marca el ciclo por defecto.';
insert into public.contenidos (id, nombre, zona, color, orden) values
  ('swing', 'Swing completo',    'Campo de prácticas',                                '#2F7D5B', 1),
  ('corto', 'Juego corto',       'Zona de approach y putt (hoyo 10) · bunker en el Hoyo 19', '#B7791F', 2),
  ('putt',  'Putt',              'Zona de putt (putting green grande)',               '#3A6FB0', 3),
  ('campo', 'Juego en el campo', 'Hoyo 19',                                           '#8A5A9E', 4)
on conflict (id) do nothing;

-- 3. Fichas de sesión ----------------------------------------------------------
create table if not exists public.fichas (
  id           uuid primary key default gen_random_uuid(),
  titulo       text not null check (length(trim(titulo)) > 0),
  contenido_id text not null references public.contenidos (id) on delete restrict,
  nivel_id     text references public.niveles (id) on delete restrict,       -- vacío = cualquier nivel
  publico      text check (publico in ('adultos', 'ninos')),                  -- vacío = niños y adultos
  objetivo     text not null default '',
  metodologia  text not null default '',
  ejercicios   text not null default '',
  material     text not null default '',
  enlace       text not null default '' check (enlace = '' or enlace ~* '^https://'),
  actualizada  timestamptz not null default now()
);
comment on table public.fichas is 'Fichas de sesión reutilizables: qué y cómo se trabaja un contenido en un nivel.';
create index if not exists fichas_contenido_idx on public.fichas (contenido_id);
create index if not exists fichas_nivel_idx on public.fichas (nivel_id);
drop trigger if exists fichas_actualizada on public.fichas;
create trigger fichas_actualizada before update on public.fichas
  for each row execute function app_priv.marcar_actualizada();

-- 4. Programación semanal por bloque ---------------------------------------
create table if not exists public.programacion (
  semana       date not null check (extract(isodow from semana) = 1),        -- lunes de la semana
  nivel_id     text not null references public.niveles (id) on delete cascade,
  publico      text not null check (publico in ('adultos', 'ninos')),
  contenido_id text not null references public.contenidos (id) on delete restrict,
  ficha_id     uuid references public.fichas (id) on delete set null,         -- vacío = la ficha automática
  nota         text not null default '',
  actualizada  timestamptz not null default now(),
  primary key (semana, nivel_id, publico)
);
comment on table public.programacion is 'Contenido de cada bloque (nivel + público) cada semana. Sin fila, se aplica el ciclo por defecto.';
create index if not exists programacion_ficha_idx on public.programacion (ficha_id);
create index if not exists programacion_nivel_idx on public.programacion (nivel_id);
drop trigger if exists programacion_actualizada on public.programacion;
create trigger programacion_actualizada before update on public.programacion
  for each row execute function app_priv.marcar_actualizada();

-- 5. Permisos: el equipo ve; el administrador y quien coordina la programación editan
do $$
declare t text;
begin
  foreach t in array array['contenidos', 'fichas', 'programacion']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists "equipo ve" on public.%I', t);
    execute format('drop policy if exists "coordina crea" on public.%I', t);
    execute format('drop policy if exists "coordina modifica" on public.%I', t);
    execute format('drop policy if exists "coordina borra" on public.%I', t);
    execute format('drop policy if exists "admin crea" on public.%I', t);
    execute format('drop policy if exists "admin modifica" on public.%I', t);
    execute format('drop policy if exists "admin borra" on public.%I', t);
    execute format('create policy "equipo ve" on public.%I for select to authenticated using ((select app_priv.es_equipo()))', t);
  end loop;
  -- Los contenidos y sus zonas solo los cambia el administrador
  create policy "admin crea" on public.contenidos for insert to authenticated with check ((select app_priv.es_admin()));
  create policy "admin modifica" on public.contenidos for update to authenticated
    using ((select app_priv.es_admin())) with check ((select app_priv.es_admin()));
  create policy "admin borra" on public.contenidos for delete to authenticated using ((select app_priv.es_admin()));
  foreach t in array array['fichas', 'programacion']
  loop
    execute format('create policy "coordina crea" on public.%I for insert to authenticated with check ((select app_priv.coordina_programacion()))', t);
    execute format('create policy "coordina modifica" on public.%I for update to authenticated using ((select app_priv.coordina_programacion())) with check ((select app_priv.coordina_programacion()))', t);
    execute format('create policy "coordina borra" on public.%I for delete to authenticated using ((select app_priv.coordina_programacion()))', t);
  end loop;
end;
$$;

-- 6. Grupos fuera de la programación -------------------------------------
alter table public.grupos add column if not exists sigue_programacion boolean not null default true;
comment on column public.grupos.sigue_programacion is 'false = este grupo no sigue la programación semanal de su bloque.';

-- Los grupos solo los cambia el administrador; esta función deja cambiar solo esta casilla
-- a quien coordina la programación.
create or replace function public.cambiar_programacion_grupo(grupo uuid, sigue boolean)
  returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not app_priv.coordina_programacion() then
    raise exception 'Solo el administrador o quien coordina la programación puede cambiarlo.' using errcode = '42501';
  end if;
  if sigue is null then
    raise exception 'Falta indicar si el grupo sigue la programación.' using errcode = '22004';
  end if;
  update public.grupos set sigue_programacion = sigue where id = grupo;
  if not found then
    raise exception 'El grupo no existe.' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.cambiar_programacion_grupo(uuid, boolean) from public, anon;
grant execute on function public.cambiar_programacion_grupo(uuid, boolean) to authenticated;

commit;

-- Comprobación: contenidos con su zona y quién coordina la programación
select 'Contenido' as que, nombre, zona as detalle from public.contenidos
union all
select 'Coordina la programación', nombre, case when rol = 'admin' then 'administrador' else 'profesor' end
  from public.profesores where activo and (rol = 'admin' or coordina_programacion)
order by 1, 2;
