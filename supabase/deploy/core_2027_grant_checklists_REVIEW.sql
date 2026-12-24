-- Additive. Requires core_2027_entity_documents_REVIEW.sql.
begin;
create schema if not exists kx_grants_private;
revoke all on schema kx_grants_private from public,anon,authenticated;
create table if not exists kx_grants_private.templates(
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubes(id) on delete restrict,
 name text not null check(length(name) between 1 and 150),
 requirements jsonb not null check(jsonb_typeof(requirements)='array' and jsonb_array_length(requirements) between 1 and 30 and octet_length(requirements::text)<=20000),
 version integer not null default 1 check(version>=1),
 state text not null default 'active' check(state in ('active','archived')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 created_by uuid not null, updated_by uuid not null
);
create unique index if not exists kx_grants_template_name_uq on kx_grants_private.templates(club_id,lower(name)) where state='active';
create index if not exists kx_grants_list_idx on kx_grants_private.templates(club_id,state,updated_at desc);
create table if not exists kx_grants_private.audit(
 id bigint generated always as identity primary key,
 club_id uuid not null, template_id uuid not null references kx_grants_private.templates(id) on delete restrict,
 actor uuid not null, version integer not null, action text not null check(action in ('create','update','archive','restore')), at timestamptz not null default clock_timestamp()
);
alter table kx_grants_private.templates enable row level security;
alter table kx_grants_private.audit enable row level security;
revoke all on all tables in schema kx_grants_private from public,anon,authenticated;

create or replace function kx_grants_private.allowed(p_club uuid,p_requirements jsonb)
returns boolean language sql stable security definer set search_path='' as $$
 select kx_entity_docs_private.allowed(p_club,'subvenciones',false)
 and not exists(select 1 from jsonb_array_elements(p_requirements) r where not coalesce(kx_entity_docs_private.allowed(p_club,r->>'category',false),false));
$$;
create or replace function kx_grants_private.clean_requirements(p_club uuid,p_requirements jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r jsonb; category text; term text; deadline text; responsible text; out jsonb:='[]'; seen text[]:='{}';
begin
 if p_requirements is null or jsonb_typeof(p_requirements)<>'array' or octet_length(p_requirements::text)>20000 then raise exception 'KX_GRANT_INVALID';end if;
 if jsonb_array_length(p_requirements) not between 1 and 30 then raise exception 'KX_GRANT_INVALID';end if;
 for r in select value from jsonb_array_elements(p_requirements) loop
   if jsonb_typeof(r)<>'object' or exists(select 1 from jsonb_object_keys(r) k where k not in ('category','term','deadline','responsible')) then raise exception 'KX_GRANT_INVALID';end if;
   if jsonb_typeof(r->'category') is distinct from 'string' or jsonb_typeof(r->'term') is distinct from 'string' or coalesce(jsonb_typeof(r->'deadline'),'null') not in ('string','null') or coalesce(jsonb_typeof(r->'responsible'),'null') not in ('string','null') then raise exception 'KX_GRANT_INVALID';end if;
   category:=r->>'category';term:=btrim(r->>'term');deadline:=nullif(btrim(coalesce(r->>'deadline','')),'');responsible:=nullif(btrim(coalesce(r->>'responsible','')),'');
   if category not in ('facturas','gastos','fiscalidad','federativas','subvenciones','otro') or length(term) not between 1 and 150 or responsible is not null and responsible not in ('direccion','economia','secretaria') or (deadline is not null and (deadline !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' or to_char(deadline::date,'YYYY-MM-DD')<>deadline)) then raise exception 'KX_GRANT_INVALID';end if;
   if not coalesce(kx_entity_docs_private.allowed(p_club,category,true),false) then raise exception 'KX_GRANT_FORBIDDEN' using errcode='42501';end if;
   if category||':'||lower(term)=any(seen) then raise exception 'KX_GRANT_DUPLICATE_REQUIREMENT';end if;
   seen:=array_append(seen,category||':'||lower(term));
   out:=out||jsonb_build_array(jsonb_build_object('category',category,'term',term,'deadline',deadline,'responsible',responsible));
 end loop; return out;
end;$$;
create or replace function public.app_kx_grant_templates_list_v1(p_club_id uuid,p_state text default 'active')
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_entity_docs_private.allowed(p_club_id,'subvenciones',false) then raise exception 'KX_GRANT_FORBIDDEN' using errcode='42501';end if;
 if p_state not in ('active','archived') or p_state is null then raise exception 'KX_GRANT_INVALID';end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.updated_at desc,x.id) from
 (select t.id,t.club_id,t.name,t.requirements,t.version,t.state,t.updated_at from kx_grants_private.templates t where t.club_id=p_club_id and t.state=p_state and kx_grants_private.allowed(t.club_id,t.requirements) order by updated_at desc,id limit 100)x),'[]'::jsonb);
end;$$;
create or replace function public.app_kx_grant_templates_save_v1(p_club_id uuid,p_id uuid,p_expected_version integer,p_name text,p_requirements jsonb,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r kx_grants_private.templates; req jsonb; operation text;
begin
 if not kx_entity_docs_private.allowed(p_club_id,'subvenciones',true) then raise exception 'KX_GRANT_FORBIDDEN' using errcode='42501';end if;
 if p_confirm is distinct from true or length(coalesce(btrim(p_name),'')) not between 1 and 150 then raise exception 'KX_GRANT_INVALID';end if;
 req:=kx_grants_private.clean_requirements(p_club_id,p_requirements);
 if p_id is null then
  if p_expected_version is not null then raise exception 'KX_GRANT_INVALID';end if;
  perform pg_advisory_xact_lock(hashtextextended('grant:'||p_club_id::text,0));
  if (select count(*) from kx_grants_private.templates where club_id=p_club_id)>=100 then raise exception 'KX_GRANT_LIMIT';end if;
  insert into kx_grants_private.templates(club_id,name,requirements,created_by,updated_by) values(p_club_id,btrim(p_name),req,auth.uid(),auth.uid()) returning * into r;
  operation:='create';
 else
  select * into r from kx_grants_private.templates where id=p_id and club_id=p_club_id for update;
  if not found or not kx_grants_private.allowed(p_club_id,r.requirements) then raise exception 'KX_GRANT_FORBIDDEN' using errcode='42501';end if;
  if r.state<>'active' or r.version is distinct from p_expected_version then raise exception 'KX_GRANT_STALE';end if;
  update kx_grants_private.templates set name=btrim(p_name),requirements=req,version=version+1,updated_at=clock_timestamp(),updated_by=auth.uid() where id=r.id returning * into r;
  operation:='update';
 end if;
 insert into kx_grants_private.audit(club_id,template_id,actor,version,action) values(p_club_id,r.id,auth.uid(),r.version,operation);
 return jsonb_build_object('id',r.id,'version',r.version,'state',r.state);
end;$$;
create or replace function public.app_kx_grant_templates_state_v1(p_club_id uuid,p_id uuid,p_expected_version integer,p_action text,p_confirm boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r kx_grants_private.templates; next_state text;
begin
 if not kx_entity_docs_private.allowed(p_club_id,'subvenciones',true) then raise exception 'KX_GRANT_FORBIDDEN' using errcode='42501';end if;
 if p_confirm is distinct from true or p_action not in ('archive','restore') or p_action is null then raise exception 'KX_GRANT_INVALID';end if;
 select * into r from kx_grants_private.templates where id=p_id and club_id=p_club_id for update;
 if not found or not kx_grants_private.allowed(p_club_id,r.requirements) then raise exception 'KX_GRANT_FORBIDDEN' using errcode='42501';end if;
 if r.version is distinct from p_expected_version then raise exception 'KX_GRANT_STALE';end if;
 if p_action='archive' and r.state='active' then next_state:='archived';
 elsif p_action='restore' and r.state='archived' then next_state:='active';
 else raise exception 'KX_GRANT_STALE';end if;
 update kx_grants_private.templates set state=next_state,version=version+1,updated_at=clock_timestamp(),updated_by=auth.uid() where id=r.id returning * into r;
 insert into kx_grants_private.audit(club_id,template_id,actor,version,action) values(p_club_id,r.id,auth.uid(),r.version,p_action);
 return jsonb_build_object('id',r.id,'version',r.version,'state',r.state);
end;$$;
revoke all on function kx_grants_private.allowed(uuid,jsonb),kx_grants_private.clean_requirements(uuid,jsonb) from public,anon,authenticated;
revoke all on function public.app_kx_grant_templates_list_v1(uuid,text),public.app_kx_grant_templates_save_v1(uuid,uuid,integer,text,jsonb,boolean),public.app_kx_grant_templates_state_v1(uuid,uuid,integer,text,boolean) from public,anon;
grant execute on function public.app_kx_grant_templates_list_v1(uuid,text),public.app_kx_grant_templates_save_v1(uuid,uuid,integer,text,jsonb,boolean),public.app_kx_grant_templates_state_v1(uuid,uuid,integer,text,boolean) to authenticated;
commit;
