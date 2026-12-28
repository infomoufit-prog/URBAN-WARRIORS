-- REVIEW only; no invitations or grants created. Preserve the legacy ticket team.
begin;
do $$ begin
 if md5(pg_get_functiondef('kombax_payments.can_event_ticket_action_r6252(uuid,uuid,text)'::regprocedure))<>'342c134a2924f2cb8bded8d61d4db388' or
 md5(pg_get_functiondef('public.app_kombax_event_ticket_access_status_r6252(uuid)'::regprocedure))<>'3edcd014468e501b672237c8f17a9c70' or
 md5(pg_get_functiondef('public.app_kombax_event_ticket_dashboard_r6252(uuid)'::regprocedure))<>'bfd1277f893be29119507b80c564af7d'
 or md5(pg_get_functiondef('public.app_kombax_event_ticket_staff_mutate_r6252(uuid,text,text,boolean)'::regprocedure))<>'60c188782eda13873baf4d8d1e7e45be'
 or md5(pg_get_functiondef('public.app_kombax_event_ticket_checkin_r6252(uuid,text)'::regprocedure))<>'f18acfe5d9584aa7d1cb8488fd6eb716'
 or md5(pg_get_functiondef('kx_free_event_private.checkin(uuid,uuid)'::regprocedure))<>'3424681c35218a8bf1fa9b4e9b4c99bb'
 or md5(pg_get_functiondef('public.app_kombax_eventos_sujeto_puede_organizar_v160(text,uuid)'::regprocedure))<>'f9b0ff37d4db0b00722b9840564698fb'
 or md5(pg_get_functiondef('public.app_kombax_eventos_sujeto_legacy_r118(text,uuid)'::regprocedure))<>'dda4d1f72a3dd9fc48d3e5167c4b2d81'
 then raise exception 'EVENT_STAFF_BASELINE_CHANGED';end if;
end $$;
create schema kx_event_staff_20235;
revoke all on schema kx_event_staff_20235 from public,anon,authenticated,service_role;
-- Existing clients still support direct assignment by the authorized organizer.
-- Tightening that contract requires a later separately approved rollout after
-- the new UI is live. New UI always uses accepted invitations.
create table kx_event_staff_20235.config(singleton boolean primary key default true check(singleton),legacy_requires_invite boolean not null default false);
insert into kx_event_staff_20235.config(singleton) values(true);
alter table kx_event_staff_20235.config enable row level security;
create table kx_event_staff_20235.invites(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.kombax_eventos_publicos(id), issuer uuid not null,
 subject_type text not null,subject_id uuid not null, token_hash bytea unique not null, recipient_hash bytea not null,
 roles text[] not null check(cardinality(roles) between 1 and 8 and roles <@ array['access_control','box_office','ticketing_manager','giveaway_drafts','sponsor_drafts','event_fight_registry','event_media_registry','event_coordination']::text[]),
 created_at timestamptz not null default now(),expires_at timestamptz not null default now()+interval '24 hours',
 redeemed_by uuid,redeemed_at timestamptz,revoked_at timestamptz,check((redeemed_by is null)=(redeemed_at is null))
);
create table kx_event_staff_20235.grants(
 event_id uuid not null references public.kombax_eventos_publicos(id),actor uuid not null,role_code text not null check(role_code in('access_control','box_office','ticketing_manager','giveaway_drafts','sponsor_drafts','event_fight_registry','event_media_registry','event_coordination')),
 invite_id uuid not null references kx_event_staff_20235.invites(id),granted_at timestamptz not null default now(),revoked_at timestamptz,primary key(event_id,actor,role_code)
);
create table kx_event_staff_20235.role_changes(
 id uuid primary key default gen_random_uuid(), event_id uuid not null references public.kombax_eventos_publicos(id),actor uuid not null,
 organizer uuid not null,before_roles text[] not null,after_roles text[] not null,changed_at timestamptz not null default clock_timestamp()
);
alter table kx_event_staff_20235.role_changes enable row level security;
alter table kx_event_staff_20235.invites enable row level security;
alter table kx_event_staff_20235.grants enable row level security;
revoke all on all tables in schema kx_event_staff_20235 from public,anon,authenticated,service_role;
create function kx_event_staff_20235.account_ok(a uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u join public.perfiles p on p.id=u.id where u.id=a and u.deleted_at is null and not coalesce(u.is_anonymous,false) and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=now()))
$$;
create function kx_event_staff_20235.issuer_ok(e uuid,a uuid,t text,s uuid) returns boolean language sql stable set search_path='' as $$
 select kx_event_staff_20235.account_ok(a) and kx_event_work_r321.eligible_creator_20233(e,a,t,s)
 -- Exact current organizer service alternatives, without impersonating the issuer.
 and (t='perfil_directo' or (t='club' and (
 exists(select 1 from public.kombax_entitlements x where x.sujeto_tipo='club' and x.sujeto_id=s and x.capacidad_clave='events.public.organize' and x.activa and x.inicia_en<=now() and (x.termina_en is null or x.termina_en>now()))
 or kombax_commercial.active_plan_r64('club',s) in('club','premium','enterprise','club_saas','club_pro')
 or kombax_commercial.unconsumed_event_publication_entitlement_r64('club',s) is not null
 or exists(select 1 from public.kombax_solicitudes_alta x where x.club_id=s and x.tipo='club' and x.estado='verified'))))
 and not exists(select 1 from kx_event_lifecycle_private.actions x where x.event_id=e)
$$;
create function kx_event_staff_20235.roles(e uuid,a uuid) returns text[] language sql stable set search_path='' as $$
 select coalesce(array_agg(g.role_code order by g.role_code),array[]::text[]) from kx_event_staff_20235.grants g
 join kx_event_staff_20235.invites i on i.id=g.invite_id and i.event_id=g.event_id and i.redeemed_by=g.actor
 where g.event_id=e and g.actor=a and coalesce(kx_event_publication_private.session_live(),false) and g.revoked_at is null and i.revoked_at is null and kx_event_staff_20235.account_ok(a)
 and kx_event_staff_20235.issuer_ok(e,i.issuer,i.subject_type,i.subject_id)
$$;
create function public.app_kx_event_staff_20235(p_event uuid,p_action text,p jsonb default '{}'::jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); ev public.kombax_eventos_publicos; s uuid; typ text; mail text; code text; invite kx_event_staff_20235.invites; roles text[]; target uuid; selected_role text; rid uuid; prior_roles text[];
begin
 if not kx_event_staff_20235.account_ok(a) or not coalesce(kx_event_publication_private.session_live(),false) or jsonb_typeof(p) is distinct from 'object' then raise exception 'EVENT_STAFF_DENIED' using errcode='42501';end if;
 if p_action='mine' then
 return (select coalesce(jsonb_agg(jsonb_build_object('event_id',x.event_id,'title',x.nombre,'roles',x.roles,'promotions_allowed',coalesce(kx_event_promotions_private.entitled(x.event_id),false)) order by x.nombre),'[]'::jsonb) from (
 select distinct v.id event_id,v.nombre,kx_event_staff_20235.roles(v.id,a) roles from public.kombax_eventos_publicos v join kx_event_staff_20235.grants g on g.event_id=v.id and g.actor=a and g.revoked_at is null
 where cardinality(kx_event_staff_20235.roles(v.id,a))>0 limit 100) x);
 end if;
 if p_action='summary' then
 if not kx_event_staff_20235.roles(p_event,a) && array['box_office','ticketing_manager']::text[] then raise exception 'EVENT_STAFF_DENIED' using errcode='42501';end if;
 return (select jsonb_build_object('paid',(select coalesce(sum(quantity),0) from kombax_payments.event_ticket_orders where event_id=p_event and status='paid'),'used',count(*) filter(where status='used'),'refunded',count(*) filter(where status='refunded')) from kombax_payments.event_tickets where event_id=p_event);
 end if;
 if p_action='claim' then
 code:=lower(btrim(coalesce(p->>'code','')));
 if code !~ '^[a-f0-9]{64}$' or p->>'notice' is distinct from 'event-staff-v1' then raise exception 'EVENT_STAFF_INVITE_UNAVAILABLE' using errcode='42501';end if;
 select * into invite from kx_event_staff_20235.invites i where i.token_hash=sha256(convert_to(code,'UTF8'));
 if not found then raise exception 'EVENT_STAFF_INVITE_UNAVAILABLE' using errcode='42501';end if;
 perform 1 from public.kombax_eventos_publicos where id=invite.event_id for update;
 select * into invite from kx_event_staff_20235.invites i where i.id=invite.id for update;
 select lower(btrim(u.email)) into mail from auth.users u where u.id=a;
 if invite.revoked_at is not null or invite.redeemed_at is not null or invite.expires_at<=clock_timestamp() or invite.recipient_hash is distinct from sha256(convert_to(code||':'||mail,'UTF8')) or
 not kx_event_staff_20235.issuer_ok(invite.event_id,invite.issuer,invite.subject_type,invite.subject_id) then raise exception 'EVENT_STAFF_INVITE_UNAVAILABLE' using errcode='42501';end if;
 update kx_event_staff_20235.invites set redeemed_by=a,redeemed_at=clock_timestamp() where id=invite.id;
 insert into kx_event_staff_20235.grants(event_id,actor,role_code,invite_id) select invite.event_id,a,unnest(invite.roles),invite.id
 on conflict(event_id,actor,role_code) do update set invite_id=excluded.invite_id,granted_at=clock_timestamp(),revoked_at=null;
 return jsonb_build_object('event_id',invite.event_id,'roles',kx_event_staff_20235.roles(invite.event_id,a));
 end if;
 select * into ev from public.kombax_eventos_publicos where id=p_event for update;
 typ:=ev.creador_tipo;s:=case when typ='club' then ev.creador_club_id else ev.creador_perfil_directo_id end;
 if ev.id is null or not kx_event_staff_20235.issuer_ok(p_event,a,typ,s) or not coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(typ,s),false) or not coalesce(kx_event_lifecycle_private.principal(p_event,typ,s),false) then raise exception 'EVENT_STAFF_MANAGE_DENIED' using errcode='42501';end if;
 if p_action='create' then
 mail:=lower(btrim(coalesce(p->>'email','')));
 if length(mail)>254 or mail !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or jsonb_typeof(p->'roles') is distinct from 'array' or jsonb_array_length(p->'roles') not between 1 and 8 then raise exception 'EVENT_STAFF_INVITE_INVALID';end if;
 select array_agg(distinct v order by v) into roles from jsonb_array_elements_text(p->'roles') x(v);
 if not roles <@ array['access_control','box_office','ticketing_manager','giveaway_drafts','sponsor_drafts','event_fight_registry','event_media_registry','event_coordination']::text[] then raise exception 'EVENT_STAFF_ROLE_INVALID';end if;
 if roles && array['giveaway_drafts','sponsor_drafts']::text[] and not coalesce(kx_event_promotions_private.entitled(p_event),false) then raise exception 'EVENT_STAFF_PROMOTION_DENIED';end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text,20235));
 if (select count(*) from kx_event_staff_20235.invites where issuer=a and created_at>now()-interval '1 day')>=25 then raise exception 'EVENT_STAFF_INVITE_LIMIT';end if;
 code:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
 insert into kx_event_staff_20235.invites(event_id,issuer,subject_type,subject_id,token_hash,recipient_hash,roles) values(p_event,a,typ,s,sha256(convert_to(code,'UTF8')),sha256(convert_to(code||':'||mail,'UTF8')),roles) returning id into rid;
 return jsonb_build_object('id',rid,'code',code,'hours',24);
 elsif p_action='list' then
 return jsonb_build_object('promotions_allowed',coalesce(kx_event_promotions_private.entitled(p_event),false),'grants',(select coalesce(jsonb_agg(jsonb_build_object('actor',g.actor,'role',g.role_code,'active',g.role_code=any(kx_event_staff_20235.roles(p_event,g.actor)),'name',btrim(concat_ws(' ',u.nombre,u.apellidos))) order by g.actor,g.role_code),'[]'::jsonb) from kx_event_staff_20235.grants g join public.perfiles u on u.id=g.actor where g.event_id=p_event),
 'legacy',(select coalesce(jsonb_agg(jsonb_build_object('actor',g.perfil_id,'role',g.role_code,'active',g.status='active','name',btrim(concat_ws(' ',u.nombre,u.apellidos)))),'[]'::jsonb) from kombax_payments.event_ticket_access_staff g join public.perfiles u on u.id=g.perfil_id where g.event_id=p_event),
 'invites',(select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (select id,roles,created_at,expires_at,redeemed_at,revoked_at from kx_event_staff_20235.invites where event_id=p_event order by created_at desc limit 100)x));
 elsif p_action='replace_roles' then
 target:=(p->>'actor')::uuid;
 if not kx_event_staff_20235.account_ok(target) or jsonb_typeof(p->'roles') is distinct from 'array' or jsonb_array_length(p->'roles') not between 0 and 8 then raise exception 'EVENT_STAFF_ROLE_INVALID';end if;
 select coalesce(array_agg(distinct v order by v),array[]::text[]) into roles from jsonb_array_elements_text(p->'roles') x(v);
 if not roles <@ array['access_control','box_office','ticketing_manager','giveaway_drafts','sponsor_drafts','event_fight_registry','event_media_registry','event_coordination']::text[] then raise exception 'EVENT_STAFF_ROLE_INVALID';end if;
 prior_roles:=kx_event_staff_20235.roles(p_event,target);
 if exists(select 1 from unnest(roles) r where r in('giveaway_drafts','sponsor_drafts') and not r=any(prior_roles)) and not coalesce(kx_event_promotions_private.entitled(p_event),false) then raise exception 'EVENT_STAFF_PROMOTION_DENIED';end if;
 if cardinality(prior_roles)=0 then raise exception 'EVENT_STAFF_ACCEPTANCE_REQUIRED' using errcode='42501';end if;
 select i.id into rid from kx_event_staff_20235.invites i where i.event_id=p_event and i.redeemed_by=target and i.revoked_at is null and kx_event_staff_20235.issuer_ok(p_event,i.issuer,i.subject_type,i.subject_id) order by i.redeemed_at desc limit 1;
 if rid is null then raise exception 'EVENT_STAFF_ACCEPTANCE_REQUIRED' using errcode='42501';end if;
 update kx_event_staff_20235.grants g set revoked_at=clock_timestamp() where g.event_id=p_event and actor=target and revoked_at is null and not (role_code=any(roles));
 insert into kx_event_staff_20235.grants(event_id,actor,role_code,invite_id) select p_event,target,unnest(roles),rid
 on conflict(event_id,actor,role_code) do update set invite_id=excluded.invite_id,granted_at=clock_timestamp(),revoked_at=null;
 insert into kx_event_staff_20235.role_changes(event_id,actor,organizer,before_roles,after_roles) values(p_event,target,a,prior_roles,roles);
 return jsonb_build_object('ok',true,'roles',kx_event_staff_20235.roles(p_event,target));
 elsif p_action='revoke' then
 target:=(p->>'actor')::uuid;selected_role:=p->>'role';prior_roles:=kx_event_staff_20235.roles(p_event,target);
 update kx_event_staff_20235.grants set revoked_at=clock_timestamp() where event_id=p_event and actor=target and role_code=selected_role and revoked_at is null;
 update kombax_payments.event_ticket_access_staff set status='revoked',revoked_at=clock_timestamp() where event_id=p_event and perfil_id=target and role_code=selected_role and status='active';
 insert into kx_event_staff_20235.role_changes(event_id,actor,organizer,before_roles,after_roles) values(p_event,target,a,prior_roles,kx_event_staff_20235.roles(p_event,target)); return jsonb_build_object('ok',true);
 elsif p_action='revoke_invite' then
 update kx_event_staff_20235.invites set revoked_at=clock_timestamp() where event_id=p_event and id=(p->>'id')::uuid and redeemed_at is null and revoked_at is null;
 return jsonb_build_object('ok',true);
 end if;
 raise exception 'EVENT_STAFF_ACTION_INVALID';
end $$;
revoke all on all functions in schema kx_event_staff_20235 from public,anon,authenticated,service_role;
revoke all on function public.app_kx_event_staff_20235(uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_staff_20235(uuid,text,jsonb) to authenticated;
-- A delegated promotional worker prepares canonical private drafts only. Never
-- grants sponsorship, publishes campaigns, draws prizes or handles payments.
create function public.app_kx_event_staff_promotion_20235(p_event uuid,p_kind text,p_action text,p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); d kx_event_promotions_private.drafts; role_name text; title text; description text; instructions text; prize text; sponsor uuid; request uuid;
begin
 role_name:=case p_kind when 'giveaway' then 'giveaway_drafts' when 'sponsor' then 'sponsor_drafts' end;
 if role_name is null or not role_name=any(kx_event_staff_20235.roles(p_event,a)) or not coalesce(kx_event_publication_private.session_live(),false)
 or not coalesce(kx_event_promotions_private.entitled(p_event),false) then raise exception 'EVENT_STAFF_PROMOTION_DENIED' using errcode='42501';end if;
 if p_action='list' then
 return jsonb_build_object('drafts',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',x.title,'kind',x.kind,'status',x.status,'updated_at',x.updated_at)),'[]'::jsonb) from (select z.id,z.title,z.kind,z.status,z.updated_at from kx_event_promotions_private.drafts z where z.event_id=p_event and z.kind=p_kind and z.created_by=a and z.status='draft' order by z.updated_at desc limit 50)x),
 'sponsors',(select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'role',s.rol,'name',coalesce(nullif(s.nombre_externo,''),sp.nombre_publico,'KOMBAX'))),'[]'::jsonb) from public.kombax_evento_entidades s left join public.kombax_social_perfiles sp on sp.id=s.social_profile_id where s.evento_id=p_event and s.estado='aceptada' and s.rol in('patrocinador_principal','patrocinador_oficial','patrocinador')));
 end if;
 if p_action is distinct from 'create' or jsonb_typeof(p) is distinct from 'object' or exists(select 1 from jsonb_object_keys(p) k where k not in('title','description','instructions','prize','sponsor_id','request_id')) then raise exception 'EVENT_STAFF_PROMOTION_INVALID';end if;
 title:=btrim(coalesce(p->>'title',''));description:=btrim(coalesce(p->>'description',''));instructions:=btrim(coalesce(p->>'instructions',''));prize:=btrim(coalesce(p->>'prize',''));sponsor:=nullif(p->>'sponsor_id','')::uuid;request:=(p->>'request_id')::uuid;
 if request is null or length(title) not between 3 and 160 or length(description)>3000 or length(instructions)>6000 or length(prize)>1200
 or (p_kind='sponsor' and (sponsor is null or prize<>'')) then raise exception 'EVENT_STAFF_PROMOTION_INVALID';end if;
 perform 1 from public.kombax_eventos_publicos where id=p_event for update;
 perform 1 from kx_event_promotions_private.entitlements where event_id=p_event for update;
 if not role_name=any(kx_event_staff_20235.roles(p_event,a)) or not coalesce(kx_event_promotions_private.entitled(p_event),false) then raise exception 'EVENT_STAFF_PROMOTION_DENIED' using errcode='42501';end if;
 if sponsor is not null then
 perform 1 from public.kombax_evento_entidades s where s.id=sponsor and s.evento_id=p_event and s.estado='aceptada' and s.rol in('patrocinador_principal','patrocinador_oficial','patrocinador') for share;
 if not found then raise exception 'EVENT_STAFF_SPONSOR_INVALID';end if;end if;
 select * into d from kx_event_promotions_private.drafts where id=request;
 if found then
 if d.event_id<>p_event or d.created_by<>a or d.kind<>p_kind or d.title<>title or d.description<>description or d.instructions<>instructions or d.prize<>prize or d.sponsor_id is distinct from sponsor then raise exception 'EVENT_STAFF_PROMOTION_CONFLICT';end if;
 return jsonb_build_object('id',d.id,'status',d.status,'title',d.title);
 end if;
 if (select count(*) from kx_event_promotions_private.drafts where event_id=p_event and status='draft')>=100 then raise exception 'PROMOTION_LIMIT';end if;
 insert into kx_event_promotions_private.drafts(id,event_id,kind,sponsor_id,title,description,instructions,prize,created_by,updated_by)
 values(request,p_event,p_kind,sponsor,title,description,instructions,prize,a,a) returning * into d;
 return jsonb_build_object('id',d.id,'status',d.status,'title',d.title);
end $$;
revoke all on function public.app_kx_event_staff_promotion_20235(uuid,text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_staff_promotion_20235(uuid,text,text,jsonb) to authenticated;
-- Keep legacy behavior exactly, additive permissions for accepted grants only.
do $$ begin execute replace(pg_get_functiondef('kombax_payments.can_event_ticket_action_r6252(uuid,uuid,text)'::regprocedure),'FUNCTION kombax_payments.can_event_ticket_action_r6252(', 'FUNCTION kombax_payments.can_event_ticket_action_pre_staff_20235('); end $$;
create or replace function kombax_payments.can_event_ticket_action_r6252(p_event_id uuid,p_actor uuid,p_action text) returns boolean language sql stable security definer set search_path='' as $$
 select kombax_payments.can_event_ticket_action_pre_staff_20235(p_event_id,p_actor,p_action) or
 (p_actor=auth.uid() and ((lower(p_action) in('checkin','read','dashboard') and kx_event_staff_20235.roles(p_event_id,p_actor) && array['access_control','ticketing_manager']::text[])))
$$;
revoke all on function kombax_payments.can_event_ticket_action_r6252(uuid,uuid,text),kombax_payments.can_event_ticket_action_pre_staff_20235(uuid,uuid,text) from public,anon,authenticated;
grant execute on function kombax_payments.can_event_ticket_action_r6252(uuid,uuid,text) to service_role;
revoke all on function kombax_payments.can_event_ticket_action_pre_staff_20235(uuid,uuid,text) from service_role;
do $$ begin execute replace(pg_get_functiondef('public.app_kombax_event_ticket_access_status_r6252(uuid)'::regprocedure),'FUNCTION public.app_kombax_event_ticket_access_status_r6252(', 'FUNCTION public.app_kombax_event_ticket_access_status_pre_staff_20235('); end $$;
create or replace function public.app_kombax_event_ticket_access_status_r6252(p_event_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb:=public.app_kombax_event_ticket_access_status_pre_staff_20235(p_event_id); roles text[]:=kx_event_staff_20235.roles(p_event_id,auth.uid());
begin
 if roles && array['access_control','ticketing_manager']::text[] then result:=result||jsonb_build_object('can_checkin',true,'can_dashboard',true,'event_staff_roles',roles,'role_code',coalesce(result->>'role_code',roles[1]));end if;
 return result;
end $$;
revoke all on function public.app_kombax_event_ticket_access_status_r6252(uuid),public.app_kombax_event_ticket_access_status_pre_staff_20235(uuid) from public,anon,authenticated;
grant execute on function public.app_kombax_event_ticket_access_status_r6252(uuid) to authenticated;
-- For new delegated readers never expose money; legacy dashboard preserved.
do $$ begin execute replace(pg_get_functiondef('public.app_kombax_event_ticket_dashboard_r6252(uuid)'::regprocedure),'FUNCTION public.app_kombax_event_ticket_dashboard_r6252(', 'FUNCTION public.app_kombax_event_ticket_dashboard_pre_staff_20235('); end $$;
create or replace function public.app_kombax_event_ticket_dashboard_r6252(p_event_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; free_count integer:=0;
begin
 if kombax_payments.can_event_ticket_action_pre_staff_20235(p_event_id,auth.uid(),'dashboard') then return public.app_kombax_event_ticket_dashboard_pre_staff_20235(p_event_id);end if;
 if not kx_event_staff_20235.roles(p_event_id,auth.uid()) && array['access_control','ticketing_manager']::text[] then raise exception 'EVENT_TICKET_ACCESS_REQUIRED';end if;
 select count(*) into free_count from kx_free_event_private.admissions where event_id=p_event_id and status='used';
 select jsonb_build_object('event_id',p_event_id,'used',count(*) filter(where status='used'),'free_used',free_count,'restricted',true) into result from kombax_payments.event_tickets where event_id=p_event_id;
 return result;
end $$;
revoke all on function public.app_kombax_event_ticket_dashboard_r6252(uuid),public.app_kombax_event_ticket_dashboard_pre_staff_20235(uuid) from public,anon,authenticated;
grant execute on function public.app_kombax_event_ticket_dashboard_r6252(uuid) to authenticated;
-- Exact live implementation patches preserve original function identity/ACL and
-- canonical ticket counters. Role change takes event FOR UPDATE; recheck after
-- the scanner's event lock before either ticket row can be consumed.
do $recheck$
declare src text; new_src text;
begin
 src:=pg_get_functiondef('public.app_kombax_event_ticket_checkin_r6252(uuid,text)'::regprocedure);
 new_src:=replace(src,'if not found then return jsonb_build_object(''ok'',false,''outcome'',''cancelled'',''message'',''Evento cancelado.'');end if;',
 'if not found then return jsonb_build_object(''ok'',false,''outcome'',''cancelled'',''message'',''Evento cancelado.'');end if;'||chr(10)||
 '  if not kombax_payments.can_event_ticket_action_r6252(p_event_id,v_uid,''checkin'') then raise exception ''EVENT_TICKET_CHECKIN_REQUIRED''; end if;');
 if new_src=src then raise exception 'EVENT_STAFF_PAID_CHECKIN_ANCHOR_CHANGED';end if;execute new_src;
 src:=pg_get_functiondef('kx_free_event_private.checkin(uuid,uuid)'::regprocedure);
 new_src:=replace(src,'perform 1 from public.kombax_eventos_publicos where id=p_event for update;',
 'perform 1 from public.kombax_eventos_publicos where id=p_event for update;'||chr(10)||
 ' if auth.uid() is null or not coalesce((public.app_kombax_event_ticket_access_status_r6252(p_event)->>''can_checkin'')::boolean,false) then raise exception ''EVENT_ACCESS_REQUIRED'';end if;');
 if new_src=src then raise exception 'EVENT_STAFF_FREE_CHECKIN_ANCHOR_CHANGED';end if;execute new_src;
 src:=pg_get_functiondef('public.app_kombax_event_ticket_staff_mutate_r6252(uuid,text,text,boolean)'::regprocedure);
 new_src:=replace(src,'if v_role not in(''ticketing_manager'',''access_control'',''box_office'') then raise exception ''EVENT_TICKET_ROLE_INVALID''; end if;',
 'if v_role not in(''ticketing_manager'',''access_control'',''box_office'') then raise exception ''EVENT_TICKET_ROLE_INVALID''; end if;'||chr(10)||
 '  if p_active is distinct from false and exists(select 1 from kx_event_staff_20235.config where singleton and legacy_requires_invite) then raise exception ''EVENT_STAFF_ACCEPTANCE_REQUIRED'' using errcode=''42501'';end if;'||chr(10)||
 '  perform 1 from public.kombax_eventos_publicos where id=p_event_id for update;'||chr(10)||
 '  if not found or not public.app_kombax_evento_puede_gestionar_v160(p_event_id) then raise exception ''EVENT_MANAGE_REQUIRED'';end if;');
 if new_src=src then raise exception 'EVENT_STAFF_LEGACY_MUTATION_ANCHOR_CHANGED';end if;execute new_src;
end $recheck$;
commit;
