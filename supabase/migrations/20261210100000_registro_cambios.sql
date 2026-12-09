-- =====================================================================
-- Alenda Golf · Paso 9 · Registro de cambios
--  · registro_cambios: quién y cuándo pasó lista, corrigió una marca, canceló una clase,
--    creó, editó o borró una ficha, apuntó o quitó a un alumno de un grupo, borró una
--    nota técnica o importó alumnos desde Excel.
--  · Lo escribe solo la base de datos (disparadores). Desde la app nadie puede añadir,
--    cambiar ni borrar apuntes; solo el administrador los consulta.
--  · De los datos de contacto y las observaciones se apunta QUÉ cambió, nunca el valor.
--  · Se guardan 12 meses: lo más antiguo se borra solo.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

-- 1. Tabla ------------------------------------------------------------------------
create table if not exists public.registro_cambios (
  id              bigint generated always as identity primary key,
  cuando          timestamptz not null default now(),
  profesor_id     uuid references public.profesores (id) on delete set null,
  profesor_nombre text not null default '',          -- se conserva aunque se borre el profesor
  tipo            text not null check (tipo in ('pase', 'sesion', 'marca', 'alumno', 'grupo', 'nota', 'importacion')),
  alumno_id       uuid,                               -- sin clave ajena: el apunte sigue aunque se borre la ficha
  grupo_id        uuid,
  fecha           date,                               -- día de la clase (pase, sesión y marcas)
  detalle         text not null
);
comment on table public.registro_cambios is 'Registro de cambios (12 meses). Lo escriben los disparadores; solo lo lee el administrador.';
create index if not exists registro_cuando_idx on public.registro_cambios (cuando desc);
create index if not exists registro_alumno_idx on public.registro_cambios (alumno_id, cuando desc);
create index if not exists registro_clase_idx on public.registro_cambios (grupo_id, fecha);

alter table public.registro_cambios enable row level security;
revoke all on table public.registro_cambios from anon, authenticated;
grant select on table public.registro_cambios to authenticated;
drop policy if exists "admin ve" on public.registro_cambios;
create policy "admin ve" on public.registro_cambios for select to authenticated using ((select app_priv.es_admin()));

-- 2. Ayudas -----------------------------------------------------------------------
-- «Sáb 10:00 · Iniciación · Niños»
create or replace function app_priv.texto_grupo(gid uuid) returns text
  language sql stable security definer set search_path = ''
as $$
  select (array['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'])[g.dia_semana] || ' ' || to_char(g.hora_inicio, 'HH24:MI')
         || coalesce(' · ' || n.nombre, '')
         || case g.publico when 'ninos' then ' · Niños' when 'adultos' then ' · Adultos' else '' end
  from public.grupos g left join public.niveles n on n.id = g.nivel_id
  where g.id = gid
$$;

create or replace function app_priv.nombre_alumno(aid uuid) returns text
  language sql stable security definer set search_path = ''
as $$ select trim(a.nombre || ' ' || a.apellidos) from public.alumnos a where a.id = aid $$;

create or replace function app_priv.texto_marca(m text) returns text
  language sql immutable set search_path = ''
as $$ select case m when 'P' then 'presente' when 'F' then 'falta' when 'J' then 'falta justificada' else coalesce(m, '—') end $$;

-- Añade un apunte con el profesor que ha iniciado sesión y borra lo de hace más de 12 meses
create or replace function app_priv.registrar(p_tipo text, p_alumno uuid, p_grupo uuid, p_fecha date, p_detalle text) returns void
  language plpgsql security definer set search_path = ''
as $$
declare
  pid uuid := app_priv.profesor_actual();
begin
  insert into public.registro_cambios (profesor_id, profesor_nombre, tipo, alumno_id, grupo_id, fecha, detalle)
  values (pid, coalesce((select p.nombre from public.profesores p where p.id = pid), 'Administración (Supabase)'),
          p_tipo, p_alumno, p_grupo, p_fecha, p_detalle);
  delete from public.registro_cambios where cuando < now() - interval '12 months';
end;
$$;

-- 3. Pase de lista y sesiones --------------------------------------------------------
create or replace function app_priv.registro_sesion() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  clase text := coalesce(app_priv.texto_grupo(new.grupo_id), 'un grupo borrado') || ' del ' || to_char(new.fecha, 'DD/MM/YYYY');
  cambios text[] := '{}';
begin
  if tg_op = 'INSERT' then
    perform app_priv.registrar('pase', null, new.grupo_id, new.fecha,
      case when new.cancelada then 'marcó como cancelada la clase de ' else 'pasó lista a ' end || clase);
    return null;
  end if;
  if new.cancelada is distinct from old.cancelada then
    cambios := cambios || case when new.cancelada then 'canceló la clase'::text else 'quitó la cancelación de la clase'::text end;
  end if;
  if new.nota is distinct from old.nota then
    cambios := cambios || 'cambió la nota de la sesión'::text;
  end if;
  if cardinality(cambios) > 0 then
    perform app_priv.registrar('sesion', null, new.grupo_id, new.fecha, array_to_string(cambios, ' y ') || ' de ' || clase);
  end if;
  return null;
end;
$$;

-- Marcas: se apuntan las correcciones (cambiar o quitar una marca). Las marcas nuevas, solo si
-- se añaden a un pase guardado hace más de 15 minutos (no al pasar lista por primera vez).
create or replace function app_priv.registro_marca() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  s record;
  fila record := case when tg_op = 'DELETE' then old else new end;
  alumno text := app_priv.nombre_alumno(fila.alumno_id);
begin
  select se.grupo_id, se.fecha into s from public.sesiones se where se.id = fila.sesion_id;
  if not found or alumno is null then return null; end if;   -- borrado en cascada (alumno o sesión)
  if tg_op = 'UPDATE' then
    if new.marca = old.marca then return null; end if;
    perform app_priv.registrar('marca', new.alumno_id, s.grupo_id, s.fecha,
      'cambió la asistencia de ' || alumno || ' en ' || coalesce(app_priv.texto_grupo(s.grupo_id), 'un grupo borrado') || ' del '
      || to_char(s.fecha, 'DD/MM/YYYY') || ': ' || app_priv.texto_marca(old.marca) || ' → ' || app_priv.texto_marca(new.marca));
  elsif tg_op = 'DELETE' then
    perform app_priv.registrar('marca', old.alumno_id, s.grupo_id, s.fecha,
      'quitó la marca de ' || alumno || ' (' || app_priv.texto_marca(old.marca) || ') en '
      || coalesce(app_priv.texto_grupo(s.grupo_id), 'un grupo borrado') || ' del ' || to_char(s.fecha, 'DD/MM/YYYY'));
  elsif not exists (select 1 from public.registro_cambios r
                    where r.tipo = 'pase' and r.grupo_id = s.grupo_id and r.fecha = s.fecha
                      and r.cuando > now() - interval '15 minutes') then
    perform app_priv.registrar('marca', new.alumno_id, s.grupo_id, s.fecha,
      'añadió la marca de ' || alumno || ' (' || app_priv.texto_marca(new.marca) || ') en '
      || coalesce(app_priv.texto_grupo(s.grupo_id), 'un grupo borrado') || ' del ' || to_char(s.fecha, 'DD/MM/YYYY'));
  end if;
  return null;
end;
$$;

-- 4. Fichas de alumnos ---------------------------------------------------------------
-- Alta: una ficha → «dio de alta a…»; varias de una vez (Excel) → un solo apunte «importó N alumnos»
create or replace function app_priv.registro_alta_alumnos() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  n int;
  uno record;
begin
  select count(*) into n from nuevos;
  if n = 0 then return null; end if;
  if n = 1 then
    select * into uno from nuevos;
    perform app_priv.registrar('alumno', uno.id, null, null, 'dio de alta a ' || trim(uno.nombre || ' ' || uno.apellidos));
  else
    perform app_priv.registrar('importacion', null, null, null, 'importó ' || n || ' alumnos');
  end if;
  return null;
end;
$$;

-- Edición: qué datos cambian. Estado, nivel y autorización de imagen, con el valor anterior y el nuevo;
-- el resto (contacto, tutor, observaciones…), solo el nombre del dato.
create or replace function app_priv.registro_ficha() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  c text[] := '{}';
  est constant jsonb := '{"activo": "Activo", "espera": "Lista de espera", "baja": "Baja"}';
begin
  if tg_op = 'DELETE' then
    perform app_priv.registrar('alumno', old.id, null, null, 'borró la ficha de ' || trim(old.nombre || ' ' || old.apellidos));
    return null;
  end if;
  if (new.nombre, new.apellidos) is distinct from (old.nombre, old.apellidos) then c := c || 'nombre'::text; end if;
  if new.estado is distinct from old.estado then
    c := c || ('estado (' || (est ->> old.estado) || ' → ' || (est ->> new.estado) || ')');
  end if;
  if new.nivel_id is distinct from old.nivel_id then
    c := c || ('nivel (' || coalesce((select n.nombre from public.niveles n where n.id = old.nivel_id), 'sin nivel') || ' → '
               || coalesce((select n.nombre from public.niveles n where n.id = new.nivel_id), 'sin nivel') || ')');
  end if;
  if new.autoriza_imagen is distinct from old.autoriza_imagen then
    c := c || ('autorización de imagen (' || case when new.autoriza_imagen then 'No → Sí' else 'Sí → No' end || ')');
  end if;
  if new.fecha_nacimiento is distinct from old.fecha_nacimiento then c := c || 'fecha de nacimiento'::text; end if;
  if new.tutor is distinct from old.tutor then c := c || 'tutor/a'::text; end if;
  if new.telefono is distinct from old.telefono then c := c || 'teléfono'::text; end if;
  if new.email is distinct from old.email then c := c || 'email'::text; end if;
  if new.contacto_emergencia is distinct from old.contacto_emergencia then c := c || 'contacto de emergencia'::text; end if;
  if new.observaciones is distinct from old.observaciones then c := c || 'observaciones'::text; end if;
  if new.fecha_alta is distinct from old.fecha_alta then c := c || 'fecha de alta'::text; end if;
  if cardinality(c) > 0 then
    perform app_priv.registrar('alumno', new.id, null, null,
      'editó la ficha de ' || trim(new.nombre || ' ' || new.apellidos) || ': ' || array_to_string(c, ', '));
  end if;
  return null;
end;
$$;

-- 5. Alumnos en grupos ---------------------------------------------------------------
-- Apuntar: uno a uno, un apunte por grupo; varios alumnos de una vez (Excel), un solo apunte
create or replace function app_priv.registro_apuntar() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  n int; alumnos int;
  f record;
begin
  select count(*), count(distinct alumno_id) into n, alumnos from nuevos;
  if n = 0 then return null; end if;
  if alumnos > 1 then
    perform app_priv.registrar('importacion', null, null, null,
      'apuntó a ' || alumnos || ' alumnos a sus grupos (' || n || case when n = 1 then ' plaza)' else ' plazas)' end);
    return null;
  end if;
  for f in select * from nuevos loop
    perform app_priv.registrar('grupo', f.alumno_id, f.grupo_id, null,
      'apuntó a ' || app_priv.nombre_alumno(f.alumno_id) || ' en ' || app_priv.texto_grupo(f.grupo_id));
  end loop;
  return null;
end;
$$;

-- Quitar: no se apunta lo que se borra en cascada al eliminar la ficha o el grupo
create or replace function app_priv.registro_quitar() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  f record;
begin
  for f in select q.* from quitados q
           where exists (select 1 from public.alumnos a where a.id = q.alumno_id)
             and exists (select 1 from public.grupos g where g.id = q.grupo_id) loop
    perform app_priv.registrar('grupo', f.alumno_id, f.grupo_id, null,
      'quitó a ' || app_priv.nombre_alumno(f.alumno_id) || ' de ' || app_priv.texto_grupo(f.grupo_id));
  end loop;
  return null;
end;
$$;

-- 6. Notas técnicas borradas ---------------------------------------------------------
create or replace function app_priv.registro_nota() returns trigger
  language plpgsql security definer set search_path = ''
as $$
declare
  alumno text := app_priv.nombre_alumno(old.alumno_id);
begin
  if alumno is null then return null; end if;   -- se borró la ficha entera
  perform app_priv.registrar('nota', old.alumno_id, null, null,
    'borró una nota técnica de ' || old.area || ' de ' || alumno || ' (del ' || to_char(old.fecha, 'DD/MM/YYYY')
    || coalesce(', escrita por ' || (select p.nombre from public.profesores p where p.id = old.profesor_id), '') || ')');
  return null;
end;
$$;

revoke all on function app_priv.texto_grupo(uuid), app_priv.nombre_alumno(uuid), app_priv.texto_marca(text),
  app_priv.registrar(text, uuid, uuid, date, text), app_priv.registro_sesion(), app_priv.registro_marca(),
  app_priv.registro_alta_alumnos(), app_priv.registro_ficha(), app_priv.registro_apuntar(), app_priv.registro_quitar(),
  app_priv.registro_nota() from public;

-- 7. Disparadores --------------------------------------------------------------------
drop trigger if exists registro_sesion on public.sesiones;
create trigger registro_sesion after insert or update on public.sesiones
  for each row execute function app_priv.registro_sesion();

drop trigger if exists registro_marca on public.asistencias;
create trigger registro_marca after insert or update or delete on public.asistencias
  for each row execute function app_priv.registro_marca();

drop trigger if exists registro_alta on public.alumnos;
create trigger registro_alta after insert on public.alumnos
  referencing new table as nuevos for each statement execute function app_priv.registro_alta_alumnos();

drop trigger if exists registro_ficha on public.alumnos;
create trigger registro_ficha after update or delete on public.alumnos
  for each row execute function app_priv.registro_ficha();

drop trigger if exists registro_apuntar on public.alumno_grupo;
create trigger registro_apuntar after insert on public.alumno_grupo
  referencing new table as nuevos for each statement execute function app_priv.registro_apuntar();

drop trigger if exists registro_quitar on public.alumno_grupo;
create trigger registro_quitar after delete on public.alumno_grupo
  referencing old table as quitados for each statement execute function app_priv.registro_quitar();

drop trigger if exists registro_nota on public.notas_tecnicas;
create trigger registro_nota after delete on public.notas_tecnicas
  for each row execute function app_priv.registro_nota();

commit;

-- Comprobación: la tabla con los permisos activados y 1 regla, y 7 disparadores
select (select relrowsecurity from pg_class where oid = 'public.registro_cambios'::regclass) as permisos_activados,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'registro_cambios') as reglas,
       (select count(*) from pg_trigger where tgname like 'registro\_%' and not tgisinternal) as disparadores;
