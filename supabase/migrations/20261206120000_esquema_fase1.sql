-- =====================================================================
-- Alenda Golf · Fase 1 · Tablas de la escuela y permisos por rol
-- Se ejecuta una sola vez en Supabase → SQL Editor.
-- Todo va en una transacción: si algo falla, no se aplica nada.
-- =====================================================================
begin;

-- ---------------------------------------------------------------------
-- Esquema privado para las funciones de permisos (no se publica en la API)
-- ---------------------------------------------------------------------
create schema if not exists app_priv;
revoke all on schema app_priv from public;
grant usage on schema app_priv to authenticated;

-- ---------------------------------------------------------------------
-- Configuración de la escuela
-- ---------------------------------------------------------------------
create table public.escuela (
  id            boolean primary key default true check (id),          -- una sola fila
  nombre        text not null check (length(trim(nombre)) > 0),
  logo_url      text,
  aforo_defecto smallint not null default 6 check (aforo_defecto between 1 and 40),
  actualizada   timestamptz not null default now()
);
comment on table public.escuela is 'Datos generales de la escuela (una sola fila).';

create table public.niveles (
  id          text primary key default gen_random_uuid()::text,
  nombre      text not null check (length(trim(nombre)) > 0),
  color       text not null default '#8A948F' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  orden       smallint not null default 0,
  indicadores text[] not null default '{}'
);
comment on table public.niveles is 'Niveles de la escuela, con sus indicadores de evaluación.';

create table public.profesores (
  id       uuid primary key default gen_random_uuid(),
  nombre   text not null check (length(trim(nombre)) > 0),
  email    text unique check (email is null or email = lower(trim(email))),
  rol      text not null default 'profesor' check (rol in ('admin', 'profesor')),
  user_id  uuid unique references auth.users (id) on delete set null,
  activo   boolean not null default true,
  creado   timestamptz not null default now()
);
comment on table public.profesores is 'Equipo de la escuela. user_id enlaza con la cuenta de inicio de sesión.';

create table public.periodos (
  id     text primary key default gen_random_uuid()::text,
  nombre text not null check (length(trim(nombre)) > 0),
  inicio date not null,
  fin    date not null,
  check (fin >= inicio)
);
comment on table public.periodos is 'Periodos de evaluación (trimestres).';

create table public.areas_notas (
  id     uuid primary key default gen_random_uuid(),
  nombre text not null unique check (length(trim(nombre)) > 0),
  orden  smallint not null default 0
);
comment on table public.areas_notas is 'Áreas en las que se ordenan las notas técnicas.';

-- ---------------------------------------------------------------------
-- Grupos y alumnos
-- ---------------------------------------------------------------------
create table public.grupos (
  id          uuid primary key default gen_random_uuid(),
  dia_semana  smallint not null check (dia_semana between 1 and 7),   -- 1 = lunes … 7 = domingo
  hora_inicio time not null,
  hora_fin    time not null,
  nivel_id    text not null references public.niveles (id) on delete restrict,   -- no se borra un nivel en uso
  profesor_id uuid references public.profesores (id) on delete restrict,         -- no se borra un profesor con grupos
  aforo       smallint not null default 6 check (aforo between 1 and 40),
  check (hora_fin > hora_inicio)
);
create index grupos_dia_idx on public.grupos (dia_semana, hora_inicio);
create index grupos_nivel_idx on public.grupos (nivel_id);
create index grupos_profesor_idx on public.grupos (profesor_id);

create table public.alumnos (
  id                  uuid primary key default gen_random_uuid(),
  nombre              text not null check (length(trim(nombre)) > 0),
  apellidos           text not null default '',
  fecha_nacimiento    date,
  nivel_id            text references public.niveles (id) on delete restrict,
  estado              text not null default 'activo' check (estado in ('activo', 'espera', 'baja')),
  tutor               text not null default '',
  telefono            text not null default '',
  email               text not null default '',
  contacto_emergencia text not null default '',
  autoriza_imagen     boolean not null default false,
  observaciones       text not null default '',          -- solo lo necesario para las clases
  fecha_alta          date not null default (now() at time zone 'Europe/Madrid')::date,
  actualizada         timestamptz not null default now()
);
comment on table public.alumnos is 'Ficha única de cada alumno. Datos de menores: mínimos y de acceso restringido.';
create index alumnos_estado_idx on public.alumnos (estado);
create index alumnos_nivel_idx on public.alumnos (nivel_id);

create table public.alumno_grupo (
  alumno_id uuid not null references public.alumnos (id) on delete cascade,
  grupo_id  uuid not null references public.grupos (id) on delete cascade,   -- al borrar un grupo se quita de las fichas
  primary key (alumno_id, grupo_id)
);
create index alumno_grupo_grupo_idx on public.alumno_grupo (grupo_id);

-- ---------------------------------------------------------------------
-- Pase de lista y notas técnicas
-- ---------------------------------------------------------------------
create table public.sesiones (
  id             uuid primary key default gen_random_uuid(),
  fecha          date not null,
  grupo_id       uuid references public.grupos (id) on delete set null,   -- el histórico se conserva aunque se borre el grupo
  cancelada      boolean not null default false,
  nota           text not null default '',
  registrada_por uuid references public.profesores (id) on delete set null,
  actualizada    timestamptz not null default now(),
  unique (fecha, grupo_id)
);
create index sesiones_fecha_idx on public.sesiones (fecha);
create index sesiones_grupo_idx on public.sesiones (grupo_id);
create index sesiones_registrada_por_idx on public.sesiones (registrada_por);

create table public.asistencias (
  sesion_id uuid not null references public.sesiones (id) on delete cascade,
  alumno_id uuid not null references public.alumnos (id) on delete cascade,
  marca     char(1) not null check (marca in ('P', 'F', 'J')),   -- presente, falta, falta justificada
  primary key (sesion_id, alumno_id)
);
create index asistencias_alumno_idx on public.asistencias (alumno_id);

create table public.notas_tecnicas (
  id          uuid primary key default gen_random_uuid(),
  alumno_id   uuid not null references public.alumnos (id) on delete cascade,
  area        text not null check (length(trim(area)) > 0),
  texto       text not null check (length(trim(texto)) > 0),
  fecha       date not null default (now() at time zone 'Europe/Madrid')::date,
  profesor_id uuid references public.profesores (id) on delete set null,
  creada      timestamptz not null default now()
);
create index notas_alumno_idx on public.notas_tecnicas (alumno_id, fecha desc);
create index notas_profesor_idx on public.notas_tecnicas (profesor_id);

-- ---------------------------------------------------------------------
-- Funciones de permisos: quién es la persona que ha iniciado sesión
-- ---------------------------------------------------------------------
create function app_priv.profesor_actual() returns uuid
  language sql stable security definer set search_path = ''
as $$
  select p.id from public.profesores p
  where p.user_id = (select auth.uid()) and p.activo
$$;

create function app_priv.es_equipo() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profesores p
                 where p.user_id = (select auth.uid()) and p.activo)
$$;

create function app_priv.es_admin() returns boolean
  language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profesores p
                 where p.user_id = (select auth.uid()) and p.activo and p.rol = 'admin')
$$;

revoke all on function app_priv.profesor_actual(), app_priv.es_equipo(), app_priv.es_admin() from public;
grant execute on function app_priv.profesor_actual(), app_priv.es_equipo(), app_priv.es_admin() to authenticated;

-- Fecha de la última modificación
create function app_priv.marcar_actualizada() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  new.actualizada := now();
  return new;
end;
$$;

-- El pase de lista queda firmado por el profesor que lo guarda
create function app_priv.firmar_sesion() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  new.actualizada := now();
  new.registrada_por := coalesce(app_priv.profesor_actual(), new.registrada_por);
  return new;
end;
$$;

-- Cada nota técnica queda firmada por quien la escribe
create function app_priv.firmar_nota() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  new.profesor_id := coalesce(app_priv.profesor_actual(), new.profesor_id);
  return new;
end;
$$;

revoke all on function app_priv.marcar_actualizada(), app_priv.firmar_sesion(), app_priv.firmar_nota() from public;

create trigger escuela_actualizada before update on public.escuela
  for each row execute function app_priv.marcar_actualizada();
create trigger alumnos_actualizada before update on public.alumnos
  for each row execute function app_priv.marcar_actualizada();
create trigger sesiones_firma before insert or update on public.sesiones
  for each row execute function app_priv.firmar_sesion();
create trigger notas_firma before insert on public.notas_tecnicas
  for each row execute function app_priv.firmar_nota();

-- ---------------------------------------------------------------------
-- Acceso desde la app: solo usuarios con sesión iniciada.
-- Nadie sin sesión (anon) ve nada. Las políticas de abajo deciden el resto.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['escuela', 'niveles', 'profesores', 'periodos', 'areas_notas', 'grupos',
                           'alumnos', 'alumno_grupo', 'sesiones', 'asistencias', 'notas_tecnicas']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
  end loop;
end;
$$;

-- Ajustes (escuela, niveles, profesores, periodos, áreas) y grupos:
-- todo el equipo los ve; solo el administrador los cambia.
do $$
declare t text;
begin
  foreach t in array array['escuela', 'niveles', 'profesores', 'periodos', 'areas_notas', 'grupos']
  loop
    execute format('create policy "equipo ve" on public.%I for select to authenticated using ((select app_priv.es_equipo()))', t);
    execute format('create policy "admin crea" on public.%I for insert to authenticated with check ((select app_priv.es_admin()))', t);
    execute format('create policy "admin modifica" on public.%I for update to authenticated using ((select app_priv.es_admin())) with check ((select app_priv.es_admin()))', t);
    execute format('create policy "admin borra" on public.%I for delete to authenticated using ((select app_priv.es_admin()))', t);
  end loop;
end;
$$;

-- Alumnos: el equipo los ve, los da de alta y edita su ficha; solo el administrador los borra.
create policy "equipo ve" on public.alumnos for select to authenticated using ((select app_priv.es_equipo()));
create policy "equipo crea" on public.alumnos for insert to authenticated with check ((select app_priv.es_equipo()));
create policy "equipo modifica" on public.alumnos for update to authenticated
  using ((select app_priv.es_equipo())) with check ((select app_priv.es_equipo()));
create policy "admin borra" on public.alumnos for delete to authenticated using ((select app_priv.es_admin()));

-- Asignación de alumnos a grupos: el equipo.
create policy "equipo ve" on public.alumno_grupo for select to authenticated using ((select app_priv.es_equipo()));
create policy "equipo asigna" on public.alumno_grupo for insert to authenticated with check ((select app_priv.es_equipo()));
create policy "equipo quita" on public.alumno_grupo for delete to authenticated using ((select app_priv.es_equipo()));

-- Pase de lista: el equipo lo registra y corrige; solo el administrador borra una sesión.
create policy "equipo ve" on public.sesiones for select to authenticated using ((select app_priv.es_equipo()));
create policy "equipo crea" on public.sesiones for insert to authenticated with check ((select app_priv.es_equipo()));
create policy "equipo modifica" on public.sesiones for update to authenticated
  using ((select app_priv.es_equipo())) with check ((select app_priv.es_equipo()));
create policy "admin borra" on public.sesiones for delete to authenticated using ((select app_priv.es_admin()));

create policy "equipo ve" on public.asistencias for select to authenticated using ((select app_priv.es_equipo()));
create policy "equipo marca" on public.asistencias for insert to authenticated with check ((select app_priv.es_equipo()));
create policy "equipo cambia" on public.asistencias for update to authenticated
  using ((select app_priv.es_equipo())) with check ((select app_priv.es_equipo()));
create policy "equipo desmarca" on public.asistencias for delete to authenticated using ((select app_priv.es_equipo()));

-- Notas técnicas: el equipo las ve y escribe; cada profesor borra las suyas y el administrador, cualquiera.
create policy "equipo ve" on public.notas_tecnicas for select to authenticated using ((select app_priv.es_equipo()));
create policy "equipo escribe" on public.notas_tecnicas for insert to authenticated with check ((select app_priv.es_equipo()));
create policy "autor o admin borra" on public.notas_tecnicas for delete to authenticated
  using ((select app_priv.es_admin()) or profesor_id = (select app_priv.profesor_actual()));
revoke update on table public.notas_tecnicas from authenticated;   -- las notas no se editan: se borran y se escriben de nuevo

commit;
