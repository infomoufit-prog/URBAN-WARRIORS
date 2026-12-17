-- Populate only after both groups migrations and Auth Admin creation of the three TEST accounts.
-- Use a temporary, non-logged secret to sign in directly; this file does not create Auth records.
begin;
do $$
declare
  c constant uuid:='a868b306-c115-4700-a98d-000000000306';
  d uuid; m uuid;
begin
  if current_setting('kombax.fixture_project',true) is distinct from 'ltsqqpgsjmkyhxtgnsbx' then raise exception 'Invalid sandbox session marker'; end if;
  select id into strict d from auth.users where lower(email)='kx-grupos-director@example.invalid' and email_confirmed_at is not null;
  select id into strict m from auth.users where lower(email)='kx-grupos-miembro@example.invalid' and email_confirmed_at is not null;
  if d=m then raise exception 'Independent test subjects are required'; end if;
  insert into public.clubes(id,nombre,slug,activo) values (c,'Club ficticio Grupos R306','qa-grupos-r306-sandbox',true);
  insert into public.perfiles(id,nombre,apellidos) values (d,'Dirección','Ficticia'),(m,'Miembro','Ficticio') on conflict (id) do nothing;
  insert into public.kombax_account_private_r117(perfil_id,fecha_nacimiento,age_gate_version,source) values
    (d,date '1988-01-01','fixture-r306','isolated-fixture'),(m,date '1997-01-01','fixture-r306','isolated-fixture');
  insert into public.miembros_club(club_id,perfil_id,rol,activo) values(c,d,'direccion',true),(c,m,'alumno',true);
  insert into kx_groups_r299.scopes(kind,id,enabled) values('club',c,true);
end $$;
commit;
