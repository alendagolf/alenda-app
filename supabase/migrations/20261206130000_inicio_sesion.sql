-- =====================================================================
-- Alenda Golf · Paso 3 · Inicio de sesión
-- Enlaza cada cuenta de acceso con su profesor por el email, en los dos sentidos:
--  · al crear una cuenta en Supabase (Authentication → Users), si su email está en profesores;
--  · al poner o cambiar el email de un profesor, si ya existe una cuenta con ese email.
-- Se puede ejecutar más de una vez.
-- =====================================================================
begin;

-- Cuenta nueva (o email cambiado) → se enlaza con el profesor que tenga ese email
create or replace function app_priv.enlazar_cuenta_con_profesor() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  update public.profesores p
     set user_id = new.id
   where p.email = lower(trim(new.email))
     and (p.user_id is null or p.user_id = new.id);
  return new;
end;
$$;

drop trigger if exists enlazar_profesor on auth.users;
create trigger enlazar_profesor
  after insert or update of email on auth.users
  for each row execute function app_priv.enlazar_cuenta_con_profesor();

-- Email de un profesor puesto o cambiado → se busca su cuenta (o se desenlaza si ya no coincide)
create or replace function app_priv.enlazar_profesor_con_cuenta() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  new.email := nullif(lower(trim(new.email)), '');
  if new.email is null then
    new.user_id := null;
  elsif tg_op = 'INSERT' or new.email is distinct from old.email then
    new.user_id := (select u.id from auth.users u where lower(u.email) = new.email limit 1);
  end if;
  return new;
end;
$$;

drop trigger if exists enlazar_cuenta on public.profesores;
create trigger enlazar_cuenta
  before insert or update of email on public.profesores
  for each row execute function app_priv.enlazar_profesor_con_cuenta();

revoke all on function app_priv.enlazar_cuenta_con_profesor(), app_priv.enlazar_profesor_con_cuenta() from public;

-- Emails del equipo
update public.profesores set email = 'juanpedrogv08@gmail.com' where nombre = 'Juan Pedro' and rol = 'admin';

-- Profesor de prueba (datos ficticios; se borrará cuando la Fase 1 esté validada)
insert into public.profesores (nombre, email, rol)
select 'Profesor de prueba', 'juanpedrogv08+profe@gmail.com', 'profesor'
where not exists (select 1 from public.profesores where email = 'juanpedrogv08+profe@gmail.com');

commit;

-- Comprobación: el equipo con su email y si ya tiene cuenta enlazada
select nombre, rol, coalesce(email, '—') as email,
       case when user_id is null then 'Sin cuenta todavía' else 'Cuenta enlazada' end as acceso
from public.profesores
order by rol, nombre;
