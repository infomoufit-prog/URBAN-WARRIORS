-- Minimal hosted TEST prerequisites for the groups RPC, not production migrations.
-- Run only against project ltsqqpgsjmkyhxtgnsbx with the explicit session marker below.
begin;
do $$
begin
  if current_setting('kombax.fixture_project',true) is distinct from 'ltsqqpgsjmkyhxtgnsbx' then
    raise exception 'Set the pilot sandbox session marker only after verifying the destination';
  end if;
  if to_regclass('auth.users') is null or to_regprocedure('auth.uid()') is null then raise exception 'Managed Supabase Auth is required'; end if;
  if to_regtype('public.rol_club') is null then
    create type public.rol_club as enum ('direccion','secretaria','economia','comunicacion','monitor','familia','alumno');
  end if;
  if to_regclass('public.clubes') is null then
    create table public.clubes(id uuid primary key default gen_random_uuid(),nombre text not null,slug text not null unique,activo boolean not null default true,
      creado_en timestamptz not null default now(),actualizado_en timestamptz not null default now());
    alter table public.clubes enable row level security;
    revoke all on public.clubes from public,anon,authenticated,service_role;
  end if;
  if to_regclass('public.perfiles') is null then
    create table public.perfiles(id uuid primary key references auth.users(id) on delete cascade,nombre text,apellidos text,
      creado_en timestamptz not null default now(),actualizado_en timestamptz not null default now());
    alter table public.perfiles enable row level security;
    revoke all on public.perfiles from public,anon,authenticated,service_role;
  end if;
  if to_regclass('public.miembros_club') is null then
    create table public.miembros_club(id uuid primary key default gen_random_uuid(),
      club_id uuid not null references public.clubes(id) on delete cascade,perfil_id uuid not null references public.perfiles(id) on delete cascade,
      rol public.rol_club not null,activo boolean not null default true,creado_en timestamptz not null default now(),unique(club_id,perfil_id,rol));
    alter table public.miembros_club enable row level security;
    revoke all on public.miembros_club from public,anon,authenticated,service_role;
  end if;
  if to_regclass('public.kombax_account_private_r117') is null then
    create table public.kombax_account_private_r117(perfil_id uuid primary key references public.perfiles(id) on delete cascade,
      fecha_nacimiento date not null,age_gate_version text not null,source text not null,
      actualizado_en timestamptz not null default now());
    alter table public.kombax_account_private_r117 enable row level security;
    revoke all on public.kombax_account_private_r117 from public,anon,authenticated,service_role;
  end if;
end $$;

-- Existing tables are not altered. Reject mismatches instead.
do $$
declare bad text;
begin
  select string_agg(f.tbl||'.'||f.col, ', ') into bad
  from (values
    ('clubes','id','uuid'),('clubes','nombre','text'),('clubes','slug','text'),('clubes','activo','bool'),
    ('perfiles','id','uuid'),('perfiles','nombre','text'),('perfiles','apellidos','text'),
    ('miembros_club','club_id','uuid'),('miembros_club','perfil_id','uuid'),('miembros_club','rol','rol_club'),('miembros_club','activo','bool'),
    ('kombax_account_private_r117','perfil_id','uuid'),('kombax_account_private_r117','fecha_nacimiento','date'),
    ('kombax_account_private_r117','age_gate_version','text'),('kombax_account_private_r117','source','text')
  ) f(tbl,col,typ)
  left join information_schema.columns c on c.table_schema='public' and c.table_name=f.tbl and c.column_name=f.col
  where c.udt_name is distinct from f.typ;
  if bad is not null then raise exception 'Incompatible TEST fixture dependencies: %',bad; end if;
end $$;
commit;
