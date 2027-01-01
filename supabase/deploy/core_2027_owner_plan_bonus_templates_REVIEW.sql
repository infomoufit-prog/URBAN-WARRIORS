-- REVIEW ONLY. Plan-level courtesy/founder templates; not arbitrary service grants.
begin;
create table if not exists kx_owner_club_admin_private.bonus_template(
 id uuid primary key default gen_random_uuid(), created_by uuid not null, created_at timestamptz not null default now()
);
create table if not exists kx_owner_club_admin_private.bonus_version(
 template_id uuid not null references kx_owner_club_admin_private.bonus_template(id), version integer not null check(version>0),
 title text not null check(length(btrim(title)) between 2 and 100), plan_code text not null check(plan_code in('club','premium','enterprise')),
 program text not null check(program in('courtesy','founder')), duration_days integer not null check(duration_days between 1 and 365),
 reason text not null check(length(btrim(reason)) between 10 and 500), state text not null check(state in('active','retired')),
 actor uuid not null, created_at timestamptz not null default now(), primary key(template_id,version)
);
create table if not exists kx_owner_club_admin_private.bonus_application(
 id uuid primary key default gen_random_uuid(), template_id uuid not null, version integer not null,
 club_id uuid not null, benefit_id uuid not null unique, actor uuid not null, reason text not null,
 created_at timestamptz not null default now(), foreign key(template_id,version) references kx_owner_club_admin_private.bonus_version(template_id,version)
);
alter table kx_owner_club_admin_private.bonus_template enable row level security;
alter table kx_owner_club_admin_private.bonus_version enable row level security;
alter table kx_owner_club_admin_private.bonus_application enable row level security;
revoke all on kx_owner_club_admin_private.bonus_template,kx_owner_club_admin_private.bonus_version,kx_owner_club_admin_private.bonus_application from public,anon,authenticated,service_role;
create or replace function public.app_kx_owner_plan_bonus_list_v1(p_page integer default 1) returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if coalesce(p_page,0) not between 1 and 10000 then raise exception 'INVALID_PAGE';end if;
 return (select jsonb_build_object('total',(select count(*) from kx_owner_club_admin_private.bonus_template),
 'items',coalesce((select jsonb_agg(to_jsonb(x)-'actor' order by x.created_at desc,x.template_id) from (
 select v.* from kx_owner_club_admin_private.bonus_template t join lateral(select * from kx_owner_club_admin_private.bonus_version where template_id=t.id order by version desc limit 1) v on true order by v.created_at desc,v.template_id limit 20 offset (p_page-1)*20)x),'[]'::jsonb)));
end $$;
create or replace function public.app_kx_owner_plan_bonus_version_v1(p_template uuid,p_expected integer,p_title text,p_plan text,p_program text,p_days integer,p_reason text,p_state text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tid uuid; v integer; x kx_owner_club_admin_private.bonus_version%rowtype;
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if length(btrim(coalesce(p_title,''))) not between 2 and 100 or length(btrim(coalesce(p_reason,''))) not between 10 and 500 or p_days is null or p_days not between 1 and 365 or p_state is null or p_state not in('active','retired') or p_program is null or p_program not in('courtesy','founder') or p_plan is null or p_plan not in('club','premium','enterprise') or not exists(select 1 from kombax_commercial.plan_pricing_r64 p where p.plan_code=p_plan and p.audience='club' and p.active) then raise exception 'INVALID_TEMPLATE';end if;
 if p_template is null then
  if p_expected is distinct from 0 or p_state<>'active' then raise exception 'INVALID_NEW_TEMPLATE';end if;
  insert into kx_owner_club_admin_private.bonus_template(created_by) values(auth.uid()) returning id into tid;v:=1;
 else
  select id into tid from kx_owner_club_admin_private.bonus_template where id=p_template for update;
  if tid is null then raise exception 'TEMPLATE_NOT_FOUND';end if;
  select max(version) into v from kx_owner_club_admin_private.bonus_version where template_id=tid;
  if p_expected is distinct from v then raise exception 'STALE_TEMPLATE';end if;v:=v+1;
 end if;
 insert into kx_owner_club_admin_private.bonus_version(template_id,version,title,plan_code,program,duration_days,reason,state,actor) values(tid,v,btrim(p_title),p_plan,p_program,p_days,btrim(p_reason),p_state,auth.uid()) returning * into x;
 return jsonb_build_object('ok',true,'template',to_jsonb(x)-'actor','billing_activation_performed',false);
end $$;
create or replace function public.app_kx_owner_plan_bonus_apply_v1(p_template uuid,p_version integer,p_club uuid,p_revision text,p_start timestamptz,p_reason text,p_replace boolean,p_benefit uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v kx_owner_club_admin_private.bonus_version%rowtype; r jsonb; tid uuid;
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 select id into tid from kx_owner_club_admin_private.bonus_template where id=p_template for update;
 if tid is null then raise exception 'TEMPLATE_NOT_FOUND';end if;
 select * into v from kx_owner_club_admin_private.bonus_version where template_id=tid order by version desc limit 1;
 if v.version is distinct from p_version or v.state<>'active' then raise exception 'STALE_OR_RETIRED_TEMPLATE';end if;
 -- Existing mutation handles exact club revision, dates, overlap, audit, active plan and strict Owner.
 r:=public.app_kx_owner_club_benefit_v1(p_club,p_revision,'grant',v.plan_code,v.program,p_start,greatest(p_start,now())+make_interval(days=>v.duration_days),p_reason,p_replace,p_benefit);
 if r->>'ok'<>'true' or r->>'benefit_id' is null or r->>'billing_activation_performed'<>'false' then raise exception 'BENEFIT_NOT_CONFIRMED';end if;
 insert into kx_owner_club_admin_private.bonus_application(template_id,version,club_id,benefit_id,actor,reason) values(tid,p_version,p_club,(r->>'benefit_id')::uuid,auth.uid(),btrim(p_reason));
 return r||jsonb_build_object('template_id',tid,'template_version',p_version);
end $$;
revoke all on function public.app_kx_owner_plan_bonus_list_v1(integer),public.app_kx_owner_plan_bonus_version_v1(uuid,integer,text,text,text,integer,text,text),public.app_kx_owner_plan_bonus_apply_v1(uuid,integer,uuid,text,timestamptz,text,boolean,uuid) from public,anon,service_role;
grant execute on function public.app_kx_owner_plan_bonus_list_v1(integer),public.app_kx_owner_plan_bonus_version_v1(uuid,integer,text,text,text,integer,text,text),public.app_kx_owner_plan_bonus_apply_v1(uuid,integer,uuid,text,timestamptz,text,boolean,uuid) to authenticated;
commit;
