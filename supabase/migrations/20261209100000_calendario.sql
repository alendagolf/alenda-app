-- =====================================================================
-- Alenda Golf · Paso 5b.3 · Calendario, ausencias y cuadrante mensual
--  · ausencias: días en que un profesor no puede dar clase. Cada profesor marca las suyas
--    (desde hoy en adelante); el administrador, las de cualquiera. El plazo para el mes
--    siguiente es el día 20: la app avisa de las que llegan tarde (columna creada).
--  · cuadrantes: un cuadrante por mes, en borrador (solo lo ve el administrador) o publicado
--    (lo ve todo el equipo), con los días sin clases (festivos o cierres).
--  · cuadrante_clases: quién da cada grupo cada día del mes. Sin profesor = falta sustituto.
--  · guardar_cuadrante: guarda de una vez la propuesta generada en la app (todo o nada).
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

-- Fecha de hoy en Madrid
create or replace function app_priv.hoy_madrid() returns date
  language sql stable set search_path = ''
as $$ select (now() at time zone 'Europe/Madrid')::date $$;
revoke all on function app_priv.hoy_madrid() from public;
grant execute on function app_priv.hoy_madrid() to authenticated;

-- 1. Ausencias ---------------------------------------------------------------
create table if not exists public.ausencias (
  id          uuid primary key default gen_random_uuid(),
  profesor_id uuid not null references public.profesores (id) on delete cascade,
  fecha       date not null,
  motivo      text not null default '' check (length(motivo) <= 200),
  creada      timestamptz not null default now(),
  creada_por  uuid references public.profesores (id) on delete set null,
  unique (profesor_id, fecha)
);
comment on table public.ausencias is 'Días en que un profesor no puede dar clase. El plazo para el mes siguiente es el día 20.';
create index if not exists ausencias_fecha_idx on public.ausencias (fecha);
create index if not exists ausencias_creada_por_idx on public.ausencias (creada_por);

-- La fecha de aviso y quién la marca los pone la base de datos (no se pueden falsear)
create or replace function app_priv.firmar_ausencia() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.creada := now();
    new.creada_por := app_priv.profesor_actual();
  else
    new.creada := old.creada;
    new.creada_por := old.creada_por;
  end if;
  return new;
end;
$$;
revoke all on function app_priv.firmar_ausencia() from public;
drop trigger if exists ausencias_firmar on public.ausencias;
create trigger ausencias_firmar before insert or update on public.ausencias
  for each row execute function app_priv.firmar_ausencia();

-- 2. Cuadrante del mes ---------------------------------------------------------
-- true si todas las fechas son del mes que empieza en «mes»
create or replace function app_priv.fechas_del_mes(mes date, fechas date[]) returns boolean
  language sql immutable set search_path = ''
as $$ select coalesce(bool_and(date_trunc('month', f)::date = mes), true) from unnest(fechas) f $$;
revoke all on function app_priv.fechas_del_mes(date, date[]) from public;
grant execute on function app_priv.fechas_del_mes(date, date[]) to authenticated;

create table if not exists public.cuadrantes (
  mes         date primary key check (extract(day from mes) = 1),             -- día 1 del mes
  estado      text not null default 'borrador' check (estado in ('borrador', 'publicado')),
  sin_clase   date[] not null default '{}',                                    -- festivos y cierres
  generado    timestamptz,                                                     -- vacío = propuesta sin generar
  publicado   timestamptz,
  actualizada timestamptz not null default now(),
  check (app_priv.fechas_del_mes(mes, sin_clase))
);
comment on table public.cuadrantes is 'Cuadrante mensual de profesores: borrador (solo el administrador) o publicado (todo el equipo).';

create or replace function app_priv.marcar_cuadrante() returns trigger
  language plpgsql set search_path = ''
as $$
begin
  new.actualizada := now();
  if new.estado = 'borrador' then
    new.publicado := null;
  elsif tg_op = 'INSERT' or old.estado is distinct from 'publicado' then
    new.publicado := now();
  else
    new.publicado := old.publicado;
  end if;
  return new;
end;
$$;
revoke all on function app_priv.marcar_cuadrante() from public;
drop trigger if exists cuadrantes_marcar on public.cuadrantes;
create trigger cuadrantes_marcar before insert or update on public.cuadrantes
  for each row execute function app_priv.marcar_cuadrante();

create table if not exists public.cuadrante_clases (
  mes         date not null references public.cuadrantes (mes) on delete cascade,
  fecha       date not null,
  grupo_id    uuid not null references public.grupos (id) on delete cascade,
  profesor_id uuid references public.profesores (id) on delete set null,      -- vacío = falta sustituto
  origen      text not null check (origen in ('fijo', 'pareja', 'rotacion', 'sustituto', 'manual')),
  primary key (fecha, grupo_id),
  check (date_trunc('month', fecha)::date = mes)
);
comment on table public.cuadrante_clases is 'Quién da cada grupo cada día del mes. Sin profesor = falta sustituto.';
create index if not exists cuadrante_clases_mes_idx on public.cuadrante_clases (mes);
create index if not exists cuadrante_clases_grupo_idx on public.cuadrante_clases (grupo_id);
create index if not exists cuadrante_clases_profesor_idx on public.cuadrante_clases (profesor_id);

-- 3. Permisos -------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['ausencias', 'cuadrantes', 'cuadrante_clases']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists "ve" on public.%I', t);
    execute format('drop policy if exists "crea" on public.%I', t);
    execute format('drop policy if exists "modifica" on public.%I', t);
    execute format('drop policy if exists "borra" on public.%I', t);
  end loop;
end;
$$;

-- Ausencias: cada profesor ve y marca las suyas (de hoy en adelante); el administrador, todas
create policy "ve" on public.ausencias for select to authenticated
  using ((select app_priv.es_admin()) or profesor_id = (select app_priv.profesor_actual()));
create policy "crea" on public.ausencias for insert to authenticated
  with check ((select app_priv.es_admin())
              or (profesor_id = (select app_priv.profesor_actual()) and fecha >= (select app_priv.hoy_madrid())));
create policy "modifica" on public.ausencias for update to authenticated
  using ((select app_priv.es_admin())
         or (profesor_id = (select app_priv.profesor_actual()) and fecha >= (select app_priv.hoy_madrid())))
  with check ((select app_priv.es_admin())
              or (profesor_id = (select app_priv.profesor_actual()) and fecha >= (select app_priv.hoy_madrid())));
create policy "borra" on public.ausencias for delete to authenticated
  using ((select app_priv.es_admin())
         or (profesor_id = (select app_priv.profesor_actual()) and fecha >= (select app_priv.hoy_madrid())));

-- Cuadrantes: el equipo ve los publicados; el administrador ve los borradores y lo cambia todo
create policy "ve" on public.cuadrantes for select to authenticated
  using ((select app_priv.es_admin()) or (estado = 'publicado' and (select app_priv.es_equipo())));
create policy "crea" on public.cuadrantes for insert to authenticated with check ((select app_priv.es_admin()));
create policy "modifica" on public.cuadrantes for update to authenticated
  using ((select app_priv.es_admin())) with check ((select app_priv.es_admin()));
create policy "borra" on public.cuadrantes for delete to authenticated using ((select app_priv.es_admin()));

create policy "ve" on public.cuadrante_clases for select to authenticated
  using ((select app_priv.es_admin())
         or ((select app_priv.es_equipo())
             and exists (select 1 from public.cuadrantes c where c.mes = cuadrante_clases.mes and c.estado = 'publicado')));
create policy "crea" on public.cuadrante_clases for insert to authenticated with check ((select app_priv.es_admin()));
create policy "modifica" on public.cuadrante_clases for update to authenticated
  using ((select app_priv.es_admin())) with check ((select app_priv.es_admin()));
create policy "borra" on public.cuadrante_clases for delete to authenticated using ((select app_priv.es_admin()));

-- 4. Guardar la propuesta generada en la app (todo o nada). Deja el cuadrante en borrador.
create or replace function public.guardar_cuadrante(primer_dia date, clases jsonb)
  returns void language plpgsql security invoker set search_path = ''
as $$
begin
  if not app_priv.es_admin() then
    raise exception 'Solo el administrador puede preparar el cuadrante.' using errcode = '42501';
  end if;
  if primer_dia is null or extract(day from primer_dia) <> 1 then
    raise exception 'El cuadrante empieza el día 1 del mes.' using errcode = '22023';
  end if;
  insert into public.cuadrantes (mes, estado, generado) values (primer_dia, 'borrador', now())
    on conflict (mes) do update set estado = 'borrador', generado = now();
  delete from public.cuadrante_clases where mes = primer_dia;
  insert into public.cuadrante_clases (mes, fecha, grupo_id, profesor_id, origen)
    select primer_dia, x.fecha, x.grupo_id, x.profesor_id, x.origen
    from jsonb_to_recordset(coalesce(clases, '[]'::jsonb)) as x(fecha date, grupo_id uuid, profesor_id uuid, origen text);
end;
$$;
revoke all on function public.guardar_cuadrante(date, jsonb) from public, anon;
grant execute on function public.guardar_cuadrante(date, jsonb) to authenticated;

commit;

-- Comprobación: deben salir 3 tablas, con los permisos activados y 4 reglas cada una
select c.relname as tabla, c.relrowsecurity as permisos_activados,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as reglas
from pg_class c
where c.relnamespace = 'public'::regnamespace and c.relname in ('ausencias', 'cuadrantes', 'cuadrante_clases')
order by 1;
