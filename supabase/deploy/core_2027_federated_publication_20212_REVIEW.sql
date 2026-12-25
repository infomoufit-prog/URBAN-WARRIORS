-- REVIEW after Event model, federation coordination, license consent and R120.
-- No data seed, activation, real publication, contact or payment.
begin;
create schema if not exists kx_event_publication_private;
revoke all on schema kx_event_publication_private from public,anon,authenticated;
create table if not exists kx_event_publication_private.config(
 singleton boolean primary key default true check(singleton),enabled boolean not null default false,withdrawals boolean not null default false
);
insert into kx_event_publication_private.config(singleton) values(true) on conflict do nothing;
create table if not exists kx_event_publication_private.evidence(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.kombax_eventos_publicos(id) on delete restrict,federation_id uuid not null,
 authority_version text not null,kind text not null check(kind in('policy','insurance')),path text not null unique,actor uuid not null,
 created_at timestamptz not null default now(),object_id uuid,object_version text,registered_at timestamptz,
 check((object_id is null)=(registered_at is null) and (object_id is null)=(object_version is null))
);
create table if not exists kx_event_publication_private.policies(
 event_id uuid primary key references public.kombax_eventos_publicos(id) on delete restrict,federation_id uuid not null,authority_version text not null,
 revision int not null check(revision>0),status text not null check(status in('pending','approved','rejected','withdrawn','revoked')),
 policy jsonb not null,policy_evidence_id uuid not null references kx_event_publication_private.evidence(id),insurance_evidence_id uuid references kx_event_publication_private.evidence(id),
 submitted_by uuid not null,submitted_at timestamptz not null default now(),reviewed_by uuid,reviewed_at timestamptz
);
create table if not exists kx_event_publication_private.officials(
 id uuid primary key default gen_random_uuid(),event_id uuid not null references public.kombax_eventos_publicos(id) on delete restrict,federation_id uuid not null,authority_version text not null,
 profile_id uuid not null,credential_id uuid not null,invited_by uuid not null,status text not null check(status in('pending','accepted','rejected','withdrawn','cancelled')),
 accepted_by uuid,revision int not null default 1,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create unique index if not exists kx_event_pub_live_official on kx_event_publication_private.officials(event_id,profile_id) where status in('pending','accepted');
create table if not exists kx_event_publication_private.requests(
 id uuid primary key,actor uuid not null,event_id uuid,subject_type text not null,subject_id uuid not null,operation text not null,digest text not null,receipt jsonb not null,created_at timestamptz not null default now()
);
create index if not exists kx_event_pub_evidence_event on kx_event_publication_private.evidence(event_id);
create index if not exists kx_event_pub_official_profile on kx_event_publication_private.officials(profile_id,event_id);
do $$ declare t text;begin
 foreach t in array array['config','evidence','policies','officials','requests'] loop execute format('alter table kx_event_publication_private.%I enable row level security',t);end loop;
end $$;
revoke all on all tables in schema kx_event_publication_private from public,anon,authenticated;
create or replace function kx_event_publication_private.session_live() returns boolean language plpgsql stable security definer set search_path='' as $$
declare s text:=auth.jwt()->>'session_id';begin
 return coalesce(kx_fed_event_transfer_private.active_account(auth.uid()) and s~'^[0-9a-fA-F-]{36}$' and exists(select 1 from auth.sessions a where a.id=s::uuid and a.user_id=auth.uid() and (a.not_after is null or a.not_after>now())),false);
exception when invalid_text_representation then return false;end $$;
create or replace function kx_event_publication_private.owner_actor(p_actor uuid) returns boolean language sql stable set search_path='' as $$
 select kx_fed_event_transfer_private.active_account(p_actor) and exists(select 1 from public.kombax_platform_admins a where a.perfil_id=p_actor and a.activo and a.nivel::text='owner')
$$;
create or replace function kx_event_publication_private.owner_live() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_event_publication_private.session_live() and auth.jwt()->>'aal'='aal2' and kx_event_publication_private.owner_actor(auth.uid()) and public.app_kombax_es_platform_admin_v055(),false)
$$;
create or replace function kx_event_publication_private.authority(p_event uuid) returns table(federation_id uuid,authority_version text) language sql stable set search_path='' as $$
 select d.id,encode(sha256(convert_to(jsonb_build_array(m.revision,kx_event_fed_coord_private.event_version(e),d.id,d.perfil_id,0)::text,'UTF8')),'hex')
 from public.kombax_eventos_publicos e join kx_event_model_private.settings m on m.event_id=e.id and m.event_class='federated'
 join public.perfiles_kombax_directos d on e.creador_tipo='perfil_directo' and d.id=e.creador_perfil_directo_id
 where e.id=p_event and m.organizer_type=e.creador_tipo and m.organizer_id=d.id and kx_fed_event_transfer_private.organizer_eligible(d.id)
 and kx_event_fed_coord_private.direct_owner(d.id,d.perfil_id,true) and e.estado not in('cancelado','finalizado')
 union all
 select d.id,encode(sha256(convert_to(jsonb_build_array(m.revision,kx_event_fed_coord_private.event_version(e),d.id,d.perfil_id,i.id,i.revision)::text,'UTF8')),'hex')
 from public.kombax_eventos_publicos e join kx_event_model_private.settings m on m.event_id=e.id and m.event_class='federated'
 join kx_event_fed_coord_private.invitations i on i.event_id=e.id and i.kind='aval' and i.status='accepted'
 join public.perfiles_kombax_directos d on d.id=i.target_id
 where e.id=p_event and m.organizer_type=e.creador_tipo and m.organizer_id=case when e.creador_tipo='club' then e.creador_club_id else e.creador_perfil_directo_id end
 and not(e.creador_tipo='perfil_directo' and kx_fed_event_transfer_private.organizer_eligible(e.creador_perfil_directo_id))
 and kx_fed_event_transfer_private.organizer_eligible(d.id) and kx_event_fed_coord_private.invitation_current(i) and kx_event_fed_coord_private.direct_owner(d.id,i.decided_by,true)
$$;
create or replace function kx_event_publication_private.federation_actor(p_event uuid,p_profile uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_event_publication_private.authority(p_event) a where a.federation_id=p_profile and kx_event_fed_coord_private.direct_owner(p_profile,auth.uid(),true))
$$;
create or replace function kx_event_publication_private.object_version(o storage.objects) returns text language sql stable set search_path='' as $$
 select encode(sha256(convert_to(jsonb_build_array(o.id,o.name,o.updated_at,o.metadata)::text,'UTF8')),'hex')
$$;
create or replace function kx_event_publication_private.evidence_current(p_id uuid,p_event uuid,p_fed uuid,p_version text,p_kind text) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_event_publication_private.evidence e join storage.objects o on o.id=e.object_id and o.name=e.path and o.bucket_id='kx-event-publication-evidence'
 where e.id=p_id and e.event_id=p_event and e.federation_id=p_fed and e.authority_version=p_version and e.kind=p_kind
 and e.registered_at is not null and e.object_version=kx_event_publication_private.object_version(o))
$$;
create or replace function kx_event_publication_private.credential_current(p_profile uuid,p_credential uuid,p_until date) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.perfiles_kombax_directos d join public.kombax_professional_credentials_v198 c on c.professional_profile_id=d.id
 where d.id=p_profile and d.tipo='profesional' and kx_event_fed_coord_private.direct_owner(d.id,d.perfil_id,false)
 and c.id=p_credential and c.specialty_code='arbitro_juez' and c.estado='verificada' and c.verified_at is not null and c.verified_by is not null
 and (c.expires_on is null or c.expires_on>=greatest(current_date,p_until))
 and public.app_kombax_professional_has_specialty_v198(d.id,'arbitro_juez')
 and exists(select 1 from public.kombax_professional_credential_acceptances_r118 a where a.credential_id=c.id and a.professional_profile_id=d.id)
 and exists(select 1 from public.kombax_professional_credential_evidence_r118 x join storage.objects o on o.bucket_id='kombax-verification-docs' and o.name=x.storage_path
 where x.credential_id=c.id and x.professional_profile_id=d.id and x.estado='active'))
$$;
create or replace function kx_event_publication_private.policy_current(p_event uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_event_publication_private.policies p join kx_event_publication_private.authority(p_event) a on a.federation_id=p.federation_id and a.authority_version=p.authority_version
 join public.kombax_eventos_publicos e on e.id=p.event_id
 where p.event_id=p_event and p.status='approved' and p.reviewed_by is distinct from p.submitted_by and p.reviewed_at is not null and kx_event_publication_private.owner_actor(p.reviewed_by)
 and (p.policy->>'valid_until')::date>=greatest(current_date,coalesce(e.fecha_fin,e.fecha_inicio)::date)
 and e.fecha_inicio is not null
 and kx_event_publication_private.evidence_current(p.policy_evidence_id,p_event,p.federation_id,p.authority_version,'policy')
 and (not (p.policy->>'insurance_required')::boolean or kx_event_publication_private.evidence_current(p.insurance_evidence_id,p_event,p.federation_id,p.authority_version,'insurance'))
 and exists(select 1 from kx_event_publication_private.config c where c.singleton and c.enabled and c.withdrawals)
 and exists(select 1 from kx_event_fed_coord_private.config c where c.enabled))
$$;
create or replace function kx_event_publication_private.registration_policy(p_event uuid,p_discipline text,p_category text) returns jsonb language sql stable set search_path='' as $$
 select coalesce((select jsonb_build_object('eligible',true,'weight_min',c->'weight_min','weight_max',c->'weight_max','age_min',c->'age_min','age_max',c->'age_max','federation_id',p.federation_id,'policy_version',encode(sha256(convert_to(jsonb_build_array(p.authority_version,p.revision,p.policy_evidence_id,p.insurance_evidence_id,p.reviewed_at)::text,'UTF8')),'hex'))
 from kx_event_publication_private.policies p cross join lateral jsonb_array_elements(p.policy->'categories') c
 where p.event_id=p_event and kx_event_publication_private.policy_current(p_event) and lower(btrim(c->>'discipline'))=lower(btrim(p_discipline)) and lower(btrim(c->>'category'))=lower(btrim(p_category))),jsonb_build_object('eligible',false))
$$;
create or replace function kx_event_publication_private.lock_registration_policy(p_event uuid) returns void language plpgsql set search_path='' as $$
begin
 perform 1 from public.kombax_eventos_publicos where id=p_event for share;
 perform 1 from kx_event_model_private.settings where event_id=p_event for share;
 perform 1 from kx_event_fed_coord_private.invitations where event_id=p_event and kind='aval' for share;
 perform 1 from kx_event_publication_private.config where singleton for share;
 perform 1 from kx_event_publication_private.policies where event_id=p_event for share;
 perform 1 from kx_event_publication_private.evidence where event_id=p_event for share;
 perform 1 from storage.objects o join kx_event_publication_private.evidence e on e.object_id=o.id where e.event_id=p_event for share of o;
 perform 1 from public.perfiles_kombax_directos d join kx_event_publication_private.policies p on p.federation_id=d.id where p.event_id=p_event for share of d;
 perform 1 from public.kombax_platform_admins a join kx_event_publication_private.policies p on p.reviewed_by=a.perfil_id where p.event_id=p_event for share of a;
end $$;
create or replace function kx_event_publication_private.official_count(p_event uuid) returns integer language sql stable set search_path='' as $$
 select count(distinct o.profile_id)::integer from kx_event_publication_private.officials o
 join kx_event_publication_private.authority(p_event) a on a.federation_id=o.federation_id and a.authority_version=o.authority_version
 join public.kombax_eventos_publicos e on e.id=o.event_id
 where o.event_id=p_event and o.status='accepted' and kx_event_fed_coord_private.direct_owner(o.profile_id,o.accepted_by,false)
 and kx_event_publication_private.credential_current(o.profile_id,o.credential_id,coalesce(e.fecha_fin,e.fecha_inicio)::date)
$$;
create or replace function kx_event_publication_private.blockers(p_event uuid) returns jsonb language sql stable set search_path='' as $$
 select to_jsonb(array_remove(array[
 case when not exists(select 1 from kx_event_publication_private.authority(p_event)) then 'aval_required' end,
 case when not kx_event_publication_private.policy_current(p_event) then 'license_policy_unverified' end,
 case when exists(select 1 from kx_event_model_private.settings m where m.event_id=p_event and m.audience is distinct from public.app_kombax_event_visibility_mode_v236(p_event)) then 'audience_required' end,
 case when not exists(select 1 from kx_event_publication_private.policies p where p.event_id=p_event and kx_event_publication_private.official_count(p_event)>=(p.policy->>'required_officials')::int) then 'officials_unverified' end,
 case when exists(select 1 from kx_event_publication_private.policies p where p.event_id=p_event and (p.policy->>'insurance_required')::boolean and not kx_event_publication_private.evidence_current(p.insurance_evidence_id,p_event,p.federation_id,p.authority_version,'insurance')) then 'insurance_review_required' end,
 case when exists(select 1 from public.kombax_evento_participantes_publicos r where r.evento_id=p_event and r.estado_inscripcion='aceptada' and not exists(
 select 1 from kx_event_license_private.consents c join lateral kx_event_license_private.candidate(c.event_id,c.registration_id,c.license_id) v on v.holder_id=c.holder_id and v.scope_version=c.scope_version
 join kx_event_publication_private.authority(p_event) a on a.federation_id=c.federation_id
 where c.event_id=p_event and c.registration_id=r.id and c.withdrawn_at is null
 and (kx_event_publication_private.registration_policy(p_event,r.disciplina,r.categoria)->>'eligible')::boolean
 )) then 'registered_license_unverified' end
 ],null))
$$;
create table if not exists kx_event_publication_private.access_grants(
 actor uuid not null,session_id uuid not null,evidence_id uuid not null references kx_event_publication_private.evidence(id),expires_at timestamptz not null,primary key(actor,session_id,evidence_id)
);
alter table kx_event_publication_private.access_grants enable row level security;
revoke all on kx_event_publication_private.access_grants from public,anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('kx-event-publication-evidence','kx-event-publication-evidence',false,10485760,array['application/pdf']) on conflict(id) do nothing;
do $$ begin
 if not exists(select 1 from storage.buckets where id='kx-event-publication-evidence' and not public and file_size_limit=10485760 and allowed_mime_types=array['application/pdf']) then raise exception 'EVENT_PUB_BUCKET_UNSAFE';end if;
end $$;
create or replace function public.app_kx_event_publication_storage_v1(p_path text,p_action text) returns boolean language sql stable security definer set search_path='' as $$
 select kx_event_publication_private.session_live() and exists(select 1 from kx_event_publication_private.evidence e where e.path=p_path
 and ((p_action='upload' and e.actor=auth.uid() and e.object_id is null and e.created_at>now()-interval '15 minutes'
 and exists(select 1 from kx_event_publication_private.config c where c.enabled and c.withdrawals)
 and kx_event_publication_private.federation_actor(e.event_id,e.federation_id)
 and exists(select 1 from kx_event_publication_private.authority(e.event_id) a where a.federation_id=e.federation_id and a.authority_version=e.authority_version))
 or (p_action='read' and e.object_id is not null and exists(select 1 from kx_event_publication_private.access_grants g where g.actor=auth.uid() and g.session_id=(auth.jwt()->>'session_id')::uuid and g.evidence_id=e.id and g.expires_at>now())
 and kx_event_publication_private.evidence_current(e.id,e.event_id,e.federation_id,e.authority_version,e.kind)
 and exists(select 1 from kx_event_publication_private.authority(e.event_id) a where a.federation_id=e.federation_id and a.authority_version=e.authority_version)
 and (kx_event_publication_private.owner_live() or kx_event_publication_private.federation_actor(e.event_id,e.federation_id)))))
$$;
revoke all on function public.app_kx_event_publication_storage_v1(text,text) from public,anon,authenticated;
grant execute on function public.app_kx_event_publication_storage_v1(text,text) to authenticated;
drop policy if exists kx_event_pub_insert on storage.objects;
create policy kx_event_pub_insert on storage.objects for insert to authenticated with check(bucket_id='kx-event-publication-evidence' and public.app_kx_event_publication_storage_v1(name,'upload'));
drop policy if exists kx_event_pub_read on storage.objects;
create policy kx_event_pub_read on storage.objects for select to authenticated using(bucket_id='kx-event-publication-evidence' and public.app_kx_event_publication_storage_v1(name,'read'));
drop policy if exists kx_event_pub_deny_anon on storage.objects;
create policy kx_event_pub_deny_anon on storage.objects as restrictive for all to anon using(bucket_id<>'kx-event-publication-evidence') with check(bucket_id<>'kx-event-publication-evidence');
drop policy if exists kx_event_pub_guard_insert on storage.objects;
create policy kx_event_pub_guard_insert on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'kx-event-publication-evidence' or public.app_kx_event_publication_storage_v1(name,'upload'));
drop policy if exists kx_event_pub_guard_read on storage.objects;
create policy kx_event_pub_guard_read on storage.objects as restrictive for select to authenticated using(bucket_id<>'kx-event-publication-evidence' or public.app_kx_event_publication_storage_v1(name,'read'));
drop policy if exists kx_event_pub_guard_update on storage.objects;
create policy kx_event_pub_guard_update on storage.objects as restrictive for update to public using(bucket_id<>'kx-event-publication-evidence') with check(bucket_id<>'kx-event-publication-evidence');
drop policy if exists kx_event_pub_guard_delete on storage.objects;
create policy kx_event_pub_guard_delete on storage.objects as restrictive for delete to public using(bucket_id<>'kx-event-publication-evidence');
create or replace function kx_event_publication_private.normalize(p jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare c jsonb;cs jsonb:='[]';labels text[]:='{}';label text;disc text;cat text;lo numeric;hi numeric;amin int;amax int;
begin
 if jsonb_typeof(p) is distinct from 'object' or length(p::text)>24000 or exists(select 1 from jsonb_object_keys(p) k where k not in('categories','required_officials','insurance_required','valid_until','rule_reference','ranking_rule')) or jsonb_typeof(p->'categories') is distinct from 'array' or jsonb_array_length(p->'categories') not between 1 and 50
 or jsonb_typeof(p->'required_officials') is distinct from 'number' or (p->>'required_officials')!~'^[0-9]{1,3}$' or (p->>'required_officials')::int not between 1 and 100
 or jsonb_typeof(p->'insurance_required') is distinct from 'boolean' or coalesce(p->>'valid_until','')!~'^\d{4}-\d{2}-\d{2}$' or char_length(btrim(coalesce(p->>'rule_reference',''))) not between 3 and 160 or char_length(btrim(coalesce(p->>'ranking_rule',''))) not between 3 and 500 then raise exception 'EVENT_PUB_POLICY_INVALID';end if;
 for c in select value from jsonb_array_elements(p->'categories') loop
  if jsonb_typeof(c) is distinct from 'object' or not(c ?& array['discipline','category','weight_min','weight_max','age_min','age_max']) or exists(select 1 from jsonb_object_keys(c) k where k not in('discipline','category','weight_min','weight_max','age_min','age_max')) then raise exception 'EVENT_PUB_POLICY_INVALID';end if;
  disc:=btrim(coalesce(c->>'discipline',''));cat:=btrim(coalesce(c->>'category',''));label:=lower(disc)||chr(31)||lower(cat);
  if char_length(disc) not between 1 and 100 or char_length(cat) not between 1 and 100 or label=any(labels) or (c->>'weight_min') is null or (c->>'weight_min')!~'^[0-9]{1,3}(\.[0-9]{1,2})?$' or (c->>'weight_max') is null or (c->>'weight_max')!~'^[0-9]{1,3}(\.[0-9]{1,2})?$'
  or (c->>'age_min') is null or (c->>'age_min')!~'^[0-9]{1,3}$' or (c->>'age_max' is not null and (c->>'age_max')!~'^[0-9]{1,3}$') then raise exception 'EVENT_PUB_POLICY_INVALID';end if;
  lo:=(c->>'weight_min')::numeric;hi:=(c->>'weight_max')::numeric;amin:=(c->>'age_min')::int;amax:=(c->>'age_max')::int;
  if lo<=0 or hi>300 or hi<lo or amin<18 or amin>120 or (amax is not null and (amax<amin or amax>120)) then raise exception 'EVENT_PUB_POLICY_INVALID';end if;
  labels:=array_append(labels,label);cs:=cs||jsonb_build_array(jsonb_build_object('discipline',disc,'category',cat,'weight_min',lo,'weight_max',hi,'age_min',amin,'age_max',amax));
 end loop;
 return jsonb_build_object('categories',cs,'required_officials',(p->>'required_officials')::int,'insurance_required',(p->>'insurance_required')::boolean,'valid_until',(p->>'valid_until')::date,'rule_reference',btrim(p->>'rule_reference'),'ranking_rule',btrim(p->>'ranking_rule'));
end $$;
create or replace function public.app_kx_event_publication_v1(p_event_id uuid,p_subject_type text,p_subject_id uuid,p_action text,p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();e public.kombax_eventos_publicos%rowtype;a record;p kx_event_publication_private.policies%rowtype;ev kx_event_publication_private.evidence%rowtype;o kx_event_publication_private.officials%rowtype;
 req kx_event_publication_private.requests%rowtype;obj storage.objects%rowtype;role_name text;key_id uuid;digest text;rev int;target uuid;cred uuid;policy_doc uuid;insurance_doc uuid;normalized jsonb;receipt jsonb;rows jsonb;docs jsonb;offs jsonb;enabled boolean;can_withdraw boolean;scope_ok boolean;kind text;lim int;off int;
begin
 if not kx_event_publication_private.session_live() or p_subject_type is null or p_subject_type not in('club','perfil_directo','owner') or p_subject_id is null or p_action is null or p_action not in('index','state','reserve','register','access','submit_policy','approve_policy','reject_policy','withdraw_policy','revoke_policy','invite_official','accept_official','reject_official','withdraw_official','cancel_official') or jsonb_typeof(p_payload) is distinct from 'object' or length(p_payload::text)>30000 then raise exception 'EVENT_PUB_FORBIDDEN';end if;
 select c.enabled and c.withdrawals,c.withdrawals into enabled,can_withdraw from kx_event_publication_private.config c where c.singleton for share;
 enabled:=coalesce(enabled,false);can_withdraw:=coalesce(can_withdraw,false);if not enabled and not can_withdraw then raise exception 'EVENT_PUB_DISABLED';end if;
 if p_subject_type='owner' and p_subject_id=u and kx_event_publication_private.owner_live() then role_name:='owner';
 elsif p_subject_type='perfil_directo' and kx_event_fed_coord_private.direct_owner(p_subject_id,u,false) then role_name:='direct';
 elsif p_subject_type='club' and kx_event_fed_coord_private.club_staff(p_subject_id,u) then role_name:='club';
 else raise exception 'EVENT_PUB_FORBIDDEN';end if;
 if p_action='index' then
  if p_event_id is not null then raise exception 'EVENT_PUB_INVALID';end if;
  lim:=least(50,greatest(1,coalesce((p_payload->>'limit')::int,30)));off:=least(10000,greatest(0,coalesce((p_payload->>'offset')::int,0)));
  select coalesce(jsonb_agg(q.row order by q.id),'[]') into rows from (
   select x.id,jsonb_build_object('event_id',x.id,'name',x.nombre,'status',coalesce(k.status,'pending')) row
   from public.kombax_eventos_publicos x join kx_event_model_private.settings m on m.event_id=x.id and m.event_class='federated'
   left join kx_event_publication_private.policies k on k.event_id=x.id
   where (enabled or can_withdraw) and ((role_name='owner' and k.event_id is not null) or kx_event_fed_coord_private.organizer(x.id,p_subject_type,p_subject_id)
    or (role_name='direct' and (kx_event_publication_private.federation_actor(x.id,p_subject_id) or exists(select 1 from kx_event_publication_private.officials oo where oo.event_id=x.id and oo.profile_id=p_subject_id))))
   order by x.id limit lim+1 offset off) q;
  return jsonb_build_object('subject_type',p_subject_type,'subject_id',p_subject_id,'items',case when jsonb_array_length(rows)>lim then rows-lim else rows end,'has_more',jsonb_array_length(rows)>lim);
 end if;
 if p_event_id is null then raise exception 'EVENT_PUB_INVALID';end if;
 -- Global lock ordering begins at the event, not at mutable reviewer records.
 select * into e from public.kombax_eventos_publicos x where x.id=p_event_id for update;
 if not found or not exists(select 1 from kx_event_model_private.settings m where m.event_id=e.id and m.event_class='federated') then raise exception 'EVENT_PUB_FORBIDDEN';end if;
 perform kx_event_publication_private.lock_registration_policy(e.id);
 select * into a from kx_event_publication_private.authority(e.id);
 select * into p from kx_event_publication_private.policies x where x.event_id=e.id;
 if role_name='owner' then if p.event_id is null then raise exception 'EVENT_PUB_FORBIDDEN';end if;
 elsif role_name='direct' and kx_event_publication_private.federation_actor(e.id,p_subject_id) then role_name:='authority';
 elsif kx_event_fed_coord_private.organizer(e.id,p_subject_type,p_subject_id) then role_name:='organizer';
 elsif role_name='direct' and exists(select 1 from kx_event_publication_private.officials x where x.event_id=e.id and x.profile_id=p_subject_id) then role_name:='official';
 else raise exception 'EVENT_PUB_FORBIDDEN';end if;
 if p_action not in('state','access') then
  perform 1 from auth.users x where x.id=u and x.deleted_at is null and not coalesce(x.is_anonymous,false) and (x.banned_until is null or x.banned_until<=now()) for share;
  if not found then raise exception 'EVENT_PUB_FORBIDDEN';end if;
  perform 1 from auth.sessions x where x.id=(auth.jwt()->>'session_id')::uuid and x.user_id=u and (x.not_after is null or x.not_after>now()) for share;
  if not found or not kx_event_publication_private.session_live() then raise exception 'EVENT_PUB_FORBIDDEN';end if;
  if role_name='owner' then perform 1 from public.kombax_platform_admins x where x.perfil_id=u and x.activo and x.nivel::text='owner' for share;if not found or not kx_event_publication_private.owner_live() then raise exception 'EVENT_PUB_FORBIDDEN';end if;
  elsif role_name in('authority','official') then perform 1 from public.perfiles_kombax_directos x where x.id=p_subject_id and x.perfil_id=u and x.estado='activo' and x.verificacion_estado='verificado' and x.moderacion_estado='normal' and x.workflow_estado in('verified','limited') for share;if not found then raise exception 'EVENT_PUB_FORBIDDEN';end if; end if;
  if p_action in('reject_policy','withdraw_policy','revoke_policy','reject_official','withdraw_official','cancel_official') then
   if not can_withdraw then raise exception 'EVENT_PUB_DISABLED';end if;
  elsif not enabled or e.estado in('cancelado','finalizado') then raise exception 'EVENT_PUB_DISABLED';end if;
  key_id:=(p_payload->>'request_id')::uuid;if key_id is null then raise exception 'EVENT_PUB_INVALID';end if;
  digest:=encode(sha256(convert_to(p_payload::text,'UTF8')),'hex');
  perform pg_advisory_xact_lock(hashtextextended(key_id::text,20212));
  select * into req from kx_event_publication_private.requests x where x.id=key_id;
  if found then
   if req.actor<>u or req.event_id<>e.id or req.subject_type<>p_subject_type or req.subject_id<>p_subject_id or req.operation<>p_action or req.digest<>digest then raise exception 'EVENT_PUB_REPLAY';end if;
   receipt:=req.receipt;
  else
   if p_action='reserve' and role_name='authority' then
    kind:=p_payload->>'kind';if kind not in('policy','insurance') or kind is null then raise exception 'EVENT_PUB_INVALID';end if;
    if (select count(*) from kx_event_publication_private.evidence x where x.event_id=e.id and x.created_at>now()-interval '1 hour')>=20 then raise exception 'EVENT_PUB_LIMIT';end if;
    target:=gen_random_uuid();insert into kx_event_publication_private.evidence(id,event_id,federation_id,authority_version,kind,path,actor)
    values(target,e.id,a.federation_id,a.authority_version,kind,e.id::text||'/'||target::text||'.pdf',u) returning * into ev;
    receipt:=jsonb_build_object('evidence_id',ev.id,'path',ev.path,'kind',ev.kind);
   elsif p_action='register' and role_name='authority' then
    select * into ev from kx_event_publication_private.evidence x where x.id=(p_payload->>'evidence_id')::uuid and x.event_id=e.id and x.actor=u and x.federation_id=a.federation_id and x.authority_version=a.authority_version for update;
    if not found or ev.object_id is not null or ev.created_at<now()-interval '30 minutes' then raise exception 'EVENT_PUB_EVIDENCE_INVALID';end if;
    select * into obj from storage.objects x where x.bucket_id='kx-event-publication-evidence' and x.name=ev.path for share;
    if not found or obj.metadata->>'mimetype' is distinct from 'application/pdf' or coalesce(obj.metadata->>'size','')!~'^[0-9]{1,8}$' or (obj.metadata->>'size')::bigint not between 1 and 10485760 then raise exception 'EVENT_PUB_EVIDENCE_INVALID';end if;
    update kx_event_publication_private.evidence set object_id=obj.id,object_version=kx_event_publication_private.object_version(obj),registered_at=now() where id=ev.id;
    receipt:=jsonb_build_object('evidence_id',ev.id,'kind',ev.kind);
   elsif p_action='submit_policy' and role_name='authority' then
    rev:=coalesce((p_payload->>'expected_revision')::int,-1);if rev<>coalesce(p.revision,0) or p.status='pending' then raise exception 'EVENT_PUB_STALE';end if;
    normalized:=kx_event_publication_private.normalize(p_payload->'policy');policy_doc:=(p_payload->>'policy_evidence_id')::uuid;insurance_doc:=nullif(p_payload->>'insurance_evidence_id','')::uuid;
    if e.fecha_inicio is null or (normalized->>'valid_until')::date<greatest(current_date,coalesce(e.fecha_fin,e.fecha_inicio)::date) or not kx_event_publication_private.evidence_current(policy_doc,e.id,a.federation_id,a.authority_version,'policy')
    or ((normalized->>'insurance_required')::boolean and not kx_event_publication_private.evidence_current(insurance_doc,e.id,a.federation_id,a.authority_version,'insurance')) or (not (normalized->>'insurance_required')::boolean and insurance_doc is not null) then raise exception 'EVENT_PUB_EVIDENCE_INVALID';end if;
    insert into kx_event_publication_private.policies(event_id,federation_id,authority_version,revision,status,policy,policy_evidence_id,insurance_evidence_id,submitted_by)
    values(e.id,a.federation_id,a.authority_version,rev+1,'pending',normalized,policy_doc,insurance_doc,u)
    on conflict(event_id) do update set federation_id=excluded.federation_id,authority_version=excluded.authority_version,revision=excluded.revision,status='pending',policy=excluded.policy,policy_evidence_id=excluded.policy_evidence_id,insurance_evidence_id=excluded.insurance_evidence_id,submitted_by=u,submitted_at=now(),reviewed_by=null,reviewed_at=null;
    receipt:=jsonb_build_object('revision',rev+1,'status','pending');
   elsif p_action in('approve_policy','reject_policy','revoke_policy') and role_name='owner' then
    if not kx_event_publication_private.owner_live() or p.revision is distinct from (p_payload->>'expected_revision')::int or p.submitted_by=u or (p_action in('approve_policy','reject_policy') and p.status<>'pending') or (p_action='revoke_policy' and p.status<>'approved') then raise exception 'EVENT_PUB_FORBIDDEN';end if;
    if p_action='approve_policy' and (p_payload->'reviewed_documents' is distinct from 'true'::jsonb or p.authority_version is distinct from a.authority_version or not kx_event_publication_private.evidence_current(p.policy_evidence_id,e.id,p.federation_id,p.authority_version,'policy') or ((p.policy->>'insurance_required')::boolean and not kx_event_publication_private.evidence_current(p.insurance_evidence_id,e.id,p.federation_id,p.authority_version,'insurance'))
      or not exists(select 1 from kx_event_publication_private.requests r where r.actor=u and r.event_id=e.id and r.operation='review_access' and r.receipt->>'evidence_id'=p.policy_evidence_id::text and r.created_at>p.submitted_at)
      or ((p.policy->>'insurance_required')::boolean and not exists(select 1 from kx_event_publication_private.requests r where r.actor=u and r.event_id=e.id and r.operation='review_access' and r.receipt->>'evidence_id'=p.insurance_evidence_id::text and r.created_at>p.submitted_at))) then raise exception 'EVENT_PUB_REVIEW_REQUIRED';end if;
    update kx_event_publication_private.policies set status=case p_action when 'approve_policy' then 'approved' when 'reject_policy' then 'rejected' else 'revoked' end,revision=revision+1,reviewed_by=u,reviewed_at=now() where event_id=e.id returning * into p;
    receipt:=jsonb_build_object('revision',p.revision,'status',p.status);
   elsif p_action='withdraw_policy' and role_name='authority' then
    if p.revision is distinct from (p_payload->>'expected_revision')::int or p.status not in('pending','approved') then raise exception 'EVENT_PUB_STALE';end if;
    update kx_event_publication_private.policies set status='withdrawn',revision=revision+1 where event_id=e.id returning * into p;
    receipt:=jsonb_build_object('revision',p.revision,'status',p.status);
   elsif p_action='invite_official' and role_name='authority' then
    target:=(p_payload->>'profile_id')::uuid;
    select c.id into cred from public.kombax_professional_credentials_v198 c where c.professional_profile_id=target and kx_event_publication_private.credential_current(target,c.id,coalesce(e.fecha_fin,e.fecha_inicio)::date) order by c.verified_at desc,c.id limit 1;
    if cred is null or e.fecha_inicio is null or not exists(select 1 from public.perfiles_kombax_directos d where d.id=target and d.perfil_id<>u) then raise exception 'EVENT_PUB_OFFICIAL_INVALID';end if;
    insert into kx_event_publication_private.officials(event_id,federation_id,authority_version,profile_id,credential_id,invited_by,status) values(e.id,a.federation_id,a.authority_version,target,cred,u,'pending') returning * into o;
    receipt:=jsonb_build_object('assignment_id',o.id,'revision',o.revision,'status',o.status);
   elsif p_action in('accept_official','reject_official','withdraw_official','cancel_official') then
    select * into o from kx_event_publication_private.officials x where x.id=(p_payload->>'assignment_id')::uuid and x.event_id=e.id for update;
    if not found or o.revision is distinct from (p_payload->>'expected_revision')::int or (p_action='cancel_official' and role_name not in('authority','owner')) or (p_action<>'cancel_official' and (role_name<>'official' or o.profile_id<>p_subject_id)) or (p_action in('accept_official','reject_official') and o.status<>'pending') or (p_action in('withdraw_official','cancel_official') and o.status not in('pending','accepted')) then raise exception 'EVENT_PUB_FORBIDDEN';end if;
    if p_action='accept_official' and (o.authority_version is distinct from a.authority_version or not kx_event_publication_private.credential_current(o.profile_id,o.credential_id,coalesce(e.fecha_fin,e.fecha_inicio)::date)) then raise exception 'EVENT_PUB_OFFICIAL_INVALID';end if;
    update kx_event_publication_private.officials set status=case p_action when 'accept_official' then 'accepted' when 'reject_official' then 'rejected' when 'withdraw_official' then 'withdrawn' else 'cancelled' end,revision=revision+1,accepted_by=case when p_action='accept_official' then u else accepted_by end,updated_at=now() where id=o.id returning * into o;
    receipt:=jsonb_build_object('assignment_id',o.id,'revision',o.revision,'status',o.status);
   else raise exception 'EVENT_PUB_FORBIDDEN';end if;
   receipt:=receipt||jsonb_build_object('request_id',key_id,'operation',p_action);
   insert into kx_event_publication_private.requests(id,actor,event_id,subject_type,subject_id,operation,digest,receipt) values(key_id,u,e.id,p_subject_type,p_subject_id,p_action,digest,receipt);
  end if;
 elsif p_action='access' then
  select * into ev from kx_event_publication_private.evidence x where x.id=(p_payload->>'evidence_id')::uuid and x.event_id=e.id and x.registered_at is not null;
  if not found or role_name not in('owner','authority') or (role_name='authority' and ev.federation_id<>p_subject_id) or (role_name='owner' and ev.id is distinct from p.policy_evidence_id and ev.id is distinct from p.insurance_evidence_id) or not kx_event_publication_private.evidence_current(ev.id,e.id,ev.federation_id,ev.authority_version,ev.kind) then raise exception 'EVENT_PUB_FORBIDDEN';end if;
  insert into kx_event_publication_private.access_grants(actor,session_id,evidence_id,expires_at) values(u,(auth.jwt()->>'session_id')::uuid,ev.id,now()+interval '60 seconds') on conflict(actor,session_id,evidence_id) do update set expires_at=excluded.expires_at;
  insert into kx_event_publication_private.requests(id,actor,event_id,subject_type,subject_id,operation,digest,receipt) values(gen_random_uuid(),u,e.id,p_subject_type,p_subject_id,'review_access','',jsonb_build_object('evidence_id',ev.id));
  receipt:=jsonb_build_object('evidence_id',ev.id,'path',ev.path,'expires_in',60);
 end if;
 select * into p from kx_event_publication_private.policies x where x.event_id=e.id;
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'kind',x.kind,'registered',x.registered_at is not null) order by x.created_at desc),'[]') into docs from kx_event_publication_private.evidence x
 where x.event_id=e.id and ((role_name='authority' and x.federation_id=p_subject_id and x.authority_version=a.authority_version) or (role_name='owner' and x.id in(p.policy_evidence_id,p.insurance_evidence_id)));
 select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'profile_id',x.profile_id,'name',d.nombre_publico,'status',x.status,'revision',x.revision,'current',x.authority_version=a.authority_version and kx_event_publication_private.credential_current(x.profile_id,x.credential_id,coalesce(e.fecha_fin,e.fecha_inicio)::date)) order by x.created_at),'[]') into offs
 from kx_event_publication_private.officials x join public.perfiles_kombax_directos d on d.id=x.profile_id where x.event_id=e.id and (role_name in('authority','owner','organizer') or (role_name='official' and x.profile_id=p_subject_id));
 return jsonb_build_object('event_id',e.id,'subject_type',p_subject_type,'subject_id',p_subject_id,'role',role_name,'enabled',enabled,'withdrawals',can_withdraw,'official_count',kx_event_publication_private.official_count(e.id),'publication_ready',jsonb_array_length(kx_event_publication_private.blockers(e.id))=0,'blockers',kx_event_publication_private.blockers(e.id),
 'policy',case when role_name in('authority','owner') and p.event_id is not null then jsonb_build_object('revision',p.revision,'status',p.status,'data',p.policy,'policy_evidence_id',p.policy_evidence_id,'insurance_evidence_id',p.insurance_evidence_id) else null end,
 'evidence',docs,'assignments',offs,'receipt',receipt);
end $$;
revoke all on function public.app_kx_event_publication_v1(uuid,text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.app_kx_event_publication_v1(uuid,text,uuid,text,jsonb) to authenticated;
-- Replace only the institutional trigger, preserving historical non-federated
-- routes and terminal transitions. A publication cannot change reviewed facts.
create or replace function kx_event_fed_coord_private.guard_publication() returns trigger language plpgsql security definer set search_path='' as $$
declare m kx_event_model_private.settings%rowtype;new_publication boolean;
begin
 if NEW.estado='borrador' then return NEW;end if;
 if TG_OP='UPDATE' and NEW.estado in('cancelado','finalizado') and NEW.visibilidad is not distinct from OLD.visibilidad and NEW.publicado_en is not distinct from OLD.publicado_en and kx_event_fed_coord_private.event_version(NEW)=kx_event_fed_coord_private.event_version(OLD) and (NEW.estado='cancelado' or OLD.estado not in('borrador','cancelado')) then return NEW;end if;
 select * into m from kx_event_model_private.settings where event_id=NEW.id;
 if TG_OP='INSERT' then new_publication:=true;
 else new_publication:=OLD.estado='borrador' or NEW.tipo is distinct from OLD.tipo or NEW.publicado_en is distinct from OLD.publicado_en or NEW.visibilidad is distinct from OLD.visibilidad;end if;
 if m.event_id is not null and (public.app_kombax_event_visibility_mode_v236(NEW.id) is distinct from m.audience or (m.audience='public' and NEW.visibilidad<>'publico')
 or (m.audience='selected_clubs' and (NEW.visibilidad<>'invitacion' or not exists(select 1 from public.kombax_event_visibility_clubs_v236 vc join public.clubes c on c.id=vc.club_id and c.activo where vc.event_id=NEW.id)))) then raise exception 'KX_EVENT_MODEL_AUDIENCE_REQUIRED' using errcode='42501';end if;
 if m.event_class='federated' or (new_publication and NEW.tipo='federativo') then
  if m.event_id is null or m.event_class<>'federated' or m.organizer_type is distinct from NEW.creador_tipo or m.organizer_id is distinct from (case when NEW.creador_tipo='club' then NEW.creador_club_id else NEW.creador_perfil_directo_id end) then raise exception 'KX_EVENT_FED_MODEL_REQUIRED' using errcode='42501';end if;
  if TG_OP='INSERT' or kx_event_fed_coord_private.event_version(NEW) is distinct from kx_event_fed_coord_private.event_version(OLD) then raise exception 'KX_EVENT_FED_REVIEW_CHANGED' using errcode='42501';end if;
  perform kx_event_publication_private.lock_registration_policy(NEW.id);
  -- Serialize verified credential rows, accepted assignments and registered consents
  -- against revocation while evaluating. Credential/evidence validity rechecked below.
  perform 1 from kx_event_publication_private.officials o where o.event_id=NEW.id for share;
  perform 1 from public.kombax_professional_credentials_v198 c join kx_event_publication_private.officials o on o.credential_id=c.id where o.event_id=NEW.id for share of c;
  perform 1 from public.kombax_professional_credential_evidence_r118 x join kx_event_publication_private.officials o on o.credential_id=x.credential_id where o.event_id=NEW.id for share of x;
  perform 1 from storage.objects s join public.kombax_professional_credential_evidence_r118 x on x.storage_path=s.name join kx_event_publication_private.officials o on o.credential_id=x.credential_id where o.event_id=NEW.id and s.bucket_id='kombax-verification-docs' for share of s;
  perform 1 from public.perfiles_kombax_directos d join kx_event_publication_private.officials o on o.profile_id=d.id where o.event_id=NEW.id for share of d;
  perform 1 from public.kombax_evento_participantes_publicos r where r.evento_id=NEW.id for share;
  perform 1 from kx_event_license_private.consents c where c.event_id=NEW.id for share;
  if not kx_event_publication_private.session_live() or jsonb_array_length(kx_event_publication_private.blockers(NEW.id))<>0 then raise exception 'KX_EVENT_FED_OFFICIAL_EVIDENCE_REQUIRED' using errcode='42501';end if;
 end if;
 return NEW;
end $$;
revoke all on function kx_event_fed_coord_private.guard_publication() from public,anon,authenticated;
drop trigger if exists kx_event_fed_coord_publication on public.kombax_eventos_publicos;
create trigger kx_event_fed_coord_publication before insert or update on public.kombax_eventos_publicos for each row execute function kx_event_fed_coord_private.guard_publication();
-- Preserve the existing coordination RPC and extend ONLY authenticated, authorized
-- state responses; stale/disabled responses remain blocked as before.
do $$ begin
 if to_regprocedure('public.app_kx_event_federation_coord_20211_base_v1(uuid,text,uuid,text,jsonb)') is null then
  alter function public.app_kx_event_federation_coord_v1(uuid,text,uuid,text,jsonb) rename to app_kx_event_federation_coord_20211_base_v1;
 end if;
end $$;
revoke all on function public.app_kx_event_federation_coord_20211_base_v1(uuid,text,uuid,text,jsonb) from public,anon,authenticated;
create or replace function public.app_kx_event_federation_coord_v1(p_event_id uuid,p_subject_type text,p_subject_id uuid,p_action text default 'state',p_payload jsonb default '{}') returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;b jsonb;
begin
 result:=public.app_kx_event_federation_coord_20211_base_v1(p_event_id,p_subject_type,p_subject_id,p_action,p_payload);
 if result->>'event_class'='federated' and result->'enabled'='true'::jsonb then
  b:=kx_event_publication_private.blockers(p_event_id);
  result:=result||jsonb_build_object('publication_ready',kx_event_publication_private.session_live() and jsonb_array_length(b)=0,'publication_blockers',b);
 end if;
 return result;
end $$;
revoke all on function public.app_kx_event_federation_coord_v1(uuid,text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.app_kx_event_federation_coord_v1(uuid,text,uuid,text,jsonb) to authenticated;
-- Effective discoverability is derived on every read. Revocation/expiry
-- suppresses new federated event from discovery without deleting tickets,
-- payment records, lifecycle state, or historical private reports.
create or replace function kx_event_publication_private.discoverable(p_event uuid) returns boolean language sql stable set search_path='' as $$
 select not exists(select 1 from kx_event_model_private.settings m where m.event_id=p_event and m.event_class='federated')
 or ((auth.uid() is null or kx_event_publication_private.session_live()) and jsonb_array_length(kx_event_publication_private.blockers(p_event))=0)
$$;
-- Preserve the existing canonical helper (including retire guard) and exact
-- owner/manager access; changing eligibility must not take away operations.
create or replace function public.app_kombax_event_can_view_v236(p_evento_id uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_mode text;v_club uuid;v_fed uuid;federated boolean;
begin
 select exists(select 1 from kx_event_model_private.settings where event_id=p_evento_id and event_class='federated') into federated;
 if federated and auth.uid() is not null and not kx_event_publication_private.session_live() then return false;end if;
 if exists(select 1 from kx_event_lifecycle_private.actions where event_id=p_evento_id and operation='retire') then return false;end if;
 if public.app_kombax_evento_puede_gestionar_v160(p_evento_id) and (not federated or kx_event_publication_private.session_live()) then return true;end if;
 if not kx_event_publication_private.discoverable(p_evento_id) then return false;end if;
 select coalesce(v.mode,case e.visibilidad when 'publico' then 'public' when 'kombax' then 'kombax' else 'invitation' end),v.target_club_id,v.target_federation_social_id into v_mode,v_club,v_fed from public.kombax_eventos_publicos e left join public.kombax_event_visibility_v236 v on v.event_id=e.id where e.id=p_evento_id;
 if v_mode is null then return false;end if;
 if v_mode='public' then return true;end if;
 if auth.uid() is null or (federated and not kx_event_publication_private.session_live()) then return false;end if;
 if v_mode='kombax' then return true;end if;
 if v_mode='network' then return public.app_kombax_event_user_in_organizer_network_v236(p_evento_id);end if;
 if v_mode='club' then return public.app_kombax_social_usuario_pertenece_club_v083(v_club);end if;
 if v_mode='federation' then return public.app_kombax_social_usuario_afiliado_federacion_v083(v_fed,false);end if;
 if v_mode='selected_clubs' then return exists(select 1 from public.kombax_event_visibility_clubs_v236 c where c.event_id=p_evento_id and public.app_kombax_social_usuario_pertenece_club_v083(c.club_id));end if;
 if v_mode='invitation' then return public.app_kombax_event_user_invited_v236(p_evento_id);end if;
 return false;
end $$;
revoke all on function public.app_kombax_event_can_view_v236(uuid) from public,anon,authenticated;
-- Legacy table-returning feeds and promotion endpoints historically filtered
-- literal visibilidad, not v236. Scope the public output without changing names,
-- SQL result shape or existing grants. The old implementation is not callable.
do $$ declare r record;oid_ oid;arglist text;rettype text;orig text;base text;sig text;argcall text;filter_col text;allow_anon boolean;allow_auth boolean;
begin
 for r in select * from (values
 ('app_kombax_eventos_publicos_v159','text,text,text,integer',4,'id'),
 ('app_kombax_eventos_publicos_v173','text,text,text,integer',4,'id'),
 ('app_kombax_eventos_publicos_v178','text,text,text,integer',4,'id'),
 ('app_kombax_promoted_events_r64','integer',1,'id'),
 ('app_kombax_evento_publico_detalle_v159','uuid',1,'id'),
 ('app_kombax_eventos_social_links_v162','uuid[]',1,'evento_id'),
 ('app_kombax_evento_historial_competidor_v166','uuid,integer',2,'evento_id')
 ) z(n,types,nargs,col) loop
  orig:='public.'||r.n;base:=r.n||'_20212_base';sig:='('||r.types||')';oid_:=to_regprocedure(orig||sig);
  if oid_ is null or to_regprocedure('public.'||base||sig) is not null then continue;end if;
  select pg_get_function_arguments(oid_),pg_get_function_result(oid_),has_function_privilege('anon',oid_,'execute'),has_function_privilege('authenticated',oid_,'execute') into arglist,rettype,allow_anon,allow_auth;
  select string_agg('$'||i,',' order by i) into argcall from generate_series(1,r.nargs) i;
  execute format('alter function %s%s rename to %I',orig,sig,base);
  execute format('revoke all on function public.%I%s from public,anon,authenticated',base,sig);
  execute format('create function %s(%s) returns %s language sql stable security definer set search_path='''' as $body$select x.* from public.%I(%s) x where kx_event_publication_private.discoverable(x.%I)$body$',orig,arglist,rettype,base,argcall,r.col);
  execute format('revoke all on function %s%s from public,anon,authenticated',orig,sig);
  if allow_anon then execute format('grant execute on function %s%s to anon',orig,sig);end if;
  if allow_auth then execute format('grant execute on function %s%s to authenticated',orig,sig);end if;
 end loop;
end $$;
-- Keyset readers must evaluate eligibility BEFORE limit/cursor, never filter
-- an already paginated set (would create false empty pages).
do $do$ declare r record;oid_ oid;body text;revised text;
begin
 for r in select * from (values
 ('public.app_kombax_eventos_publicos_page_v191(text,text,text,text,integer,text,uuid,integer)', 'where[[:space:]]+e[.]visibilidad[[:space:]]*=[[:space:]]*''publico'''),
 ('public.app_kombax_eventos_visible_page_v236(text,text,text,text,integer,text,uuid,integer)', 'where[[:space:]]+public[.]app_kombax_event_can_view_v236[(]e[.]id[)]')
 ) z(sig,pattern) loop
  oid_:=to_regprocedure(r.sig);if oid_ is null then continue;end if;
  body:=pg_get_functiondef(oid_);if position('kx_event_publication_private.discoverable(e.id)' in body)>0 then continue;end if;
  revised:=regexp_replace(body,'('||r.pattern||')',E'\\1 and kx_event_publication_private.discoverable(e.id)','i');
  if revised=body then raise exception 'EVENT_PUB_KEYSET_BODY_DRIFT';end if;
  execute revised;
 end loop;
end $do$;
-- JSON detail and slug RPCs (legacy aliases plus current bundle). Only filter
-- their outputs; the original function still enforces the old authorization.
do $$ declare r record;oid_ oid;arglist text;rettype text;orig text;base text;sig text;argcall text;condition text;allow_anon boolean;allow_auth boolean;
begin
 for r in select * from (values
 ('app_kombax_evento_publico_detalle_v160','uuid',1,false),('app_kombax_evento_publico_detalle_v161','uuid',1,false),
 ('app_kombax_evento_publico_detalle_v173','uuid',1,false),('app_kombax_evento_publico_detalle_v178','uuid',1,false),
 ('app_kombax_evento_bundle_v189','uuid,uuid',2,false),('app_kombax_evento_bundle_v253','uuid,uuid',2,false),
 ('app_kombax_evento_publico_slug_v162','text',1,true),('app_kombax_evento_publico_slug_v166','text',1,true),('app_kombax_evento_publico_slug_v173','text',1,true),('app_kombax_evento_publico_slug_v178','text',1,true),('app_kombax_evento_slug_v253','text',1,true)
 ) z(n,types,nargs,is_slug) loop
  orig:='public.'||r.n;base:=r.n||'_20212_base';sig:='('||r.types||')';oid_:=to_regprocedure(orig||sig);
  if oid_ is null or to_regprocedure('public.'||base||sig) is not null then continue;end if;
  select pg_get_function_arguments(oid_),pg_get_function_result(oid_),has_function_privilege('anon',oid_,'execute'),has_function_privilege('authenticated',oid_,'execute') into arglist,rettype,allow_anon,allow_auth;
  if rettype<>'jsonb' then raise exception 'EVENT_PUB_DETAIL_SHAPE_DRIFT';end if;
  select string_agg('$'||i,',' order by i) into argcall from generate_series(1,r.nargs) i;
  condition:=case when r.is_slug then 'exists(select 1 from public.kombax_eventos_publicos e where e.slug=lower(btrim($1)) and kx_event_publication_private.discoverable(e.id))' else 'public.app_kombax_event_can_view_v236($1)' end;
  execute format('alter function %s%s rename to %I',orig,sig,base);
  execute format('revoke all on function public.%I%s from public,anon,authenticated',base,sig);
  execute format('create function %s(%s) returns jsonb language sql stable security definer set search_path='''' as $body$select case when %s then public.%I(%s) else null::jsonb end$body$',orig,arglist,condition,base,argcall);
  execute format('revoke all on function %s%s from public,anon,authenticated',orig,sig);
  if allow_anon then execute format('grant execute on function %s%s to anon',orig,sig);end if;
  if allow_auth then execute format('grant execute on function %s%s to authenticated',orig,sig);end if;
 end loop;
end $$;
create or replace function kx_event_publication_private.dto_visible(p_event uuid) returns boolean language sql stable set search_path='' as $$
 select not exists(select 1 from kx_event_model_private.settings m where m.event_id=p_event and m.event_class='federated')
 or public.app_kombax_event_can_view_v236(p_event)
$$;
do $$ declare r record;oid_ oid;arglist text;rettype text;orig text;base text;sig text;argcall text;condition text;allow_anon boolean;allow_auth boolean;
begin
 for r in select * from (values
 ('app_kombax_evento_entidades_v160','uuid',1,false),('app_kombax_evento_participantes_v161','uuid',1,false),
 ('app_kombax_evento_combates_v161','uuid',1,false),('app_kombax_evento_resultados_v164','uuid',1,false),
 ('app_kombax_evento_media_v165','uuid',1,false),('app_kombax_evento_media_v175','uuid,uuid',2,false),
 ('app_kombax_evento_media_asset_v165','uuid',1,true),('app_kombax_evento_media_asset_v251','uuid,text',2,true),
 ('app_kombax_evento_media_asset_v253','uuid,text',2,true),('app_kombax_evento_engagement_v162','uuid',1,false)
 ) z(n,types,nargs,is_asset) loop
  orig:='public.'||r.n;base:=r.n||'_20212_base';sig:='('||r.types||')';oid_:=to_regprocedure(orig||sig);
  if oid_ is null or to_regprocedure('public.'||base||sig) is not null then continue;end if;
  select pg_get_function_arguments(oid_),pg_get_function_result(oid_),has_function_privilege('anon',oid_,'execute'),has_function_privilege('authenticated',oid_,'execute') into arglist,rettype,allow_anon,allow_auth;
  select string_agg('$'||i,',' order by i) into argcall from generate_series(1,r.nargs) i;
  condition:=case when r.is_asset then 'exists(select 1 from public.kombax_evento_media m where m.id=$1 and kx_event_publication_private.dto_visible(m.evento_id))' else 'kx_event_publication_private.dto_visible($1)' end;
  execute format('alter function %s%s rename to %I',orig,sig,base);
  execute format('revoke all on function public.%I%s from public,anon,authenticated',base,sig);
  execute format('create function %s(%s) returns %s language sql stable security definer set search_path='''' as $body$select x.* from public.%I(%s) x where %s$body$',orig,arglist,rettype,base,argcall,condition);
  execute format('revoke all on function %s%s from public,anon,authenticated',orig,sig);
  if allow_anon then execute format('grant execute on function %s%s to anon',orig,sig);end if;
  if allow_auth then execute format('grant execute on function %s%s to authenticated',orig,sig);end if;
 end loop;
end $$;
do $$ declare n text;oid_ oid;arglist text;orig text;base text;allow_anon boolean;allow_auth boolean;
begin
 foreach n in array array['app_kombax_evento_inscripciones_estado_v173','app_kombax_evento_entradas_estado_v173'] loop
  orig:='public.'||n;base:=n||'_20212_base';oid_:=to_regprocedure(orig||'(uuid)');
  if oid_ is null or to_regprocedure('public.'||base||'(uuid)') is not null then continue;end if;
  select pg_get_function_arguments(oid_),has_function_privilege('anon',oid_,'execute'),has_function_privilege('authenticated',oid_,'execute') into arglist,allow_anon,allow_auth;
  execute format('alter function %s(uuid) rename to %I',orig,base);
  execute format('revoke all on function public.%I(uuid) from public,anon,authenticated',base);
  execute format('create function %s(%s) returns text language sql stable security definer set search_path='''' as $body$select case when kx_event_publication_private.dto_visible($1) then public.%I($1) else null::text end$body$',orig,arglist,base);
  execute format('revoke all on function %s(uuid) from public,anon,authenticated',orig);
  if allow_anon then execute format('grant execute on function %s(uuid) to anon',orig);end if;
  if allow_auth then execute format('grant execute on function %s(uuid) to authenticated',orig);end if;
 end loop;
end $$;
-- Known event media paths: no direct signing by a stale session or public
-- viewer if the federated event is suspended. Existing nonfederated media
-- policy behavior remains unchanged. Signed URLs already issued expire naturally.
create or replace function public.app_kx_event_fed_storage_guard_v1(p_name text,p_write boolean) returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_id uuid;v_path_event uuid;v_name text:=split_part(coalesce(p_name,''),'/',1);
begin
 if v_name~'^[0-9a-fA-F-]{36}$' then begin v_path_event:=v_name::uuid;exception when others then v_path_event:=null;end;end if;
 -- Include historical/noncanonical paths and derivative cover/thumb mappings,
 -- not only the folder convention. Multiple references take the stricter path.
 for v_id in select distinct z.id from (
   select v_path_event id union all
   select m.evento_id from public.kombax_evento_media m where
    (m.storage_bucket='kombax-events-media' and m.storage_path=p_name)
    or (m.media_presentation->>'cover_storage_bucket'='kombax-events-media' and m.media_presentation->>'cover_storage_path'=p_name)
    or (m.media_presentation->>'thumb_storage_bucket'='kombax-events-media' and m.media_presentation->>'thumb_storage_path'=p_name)
 ) z join kx_event_model_private.settings cfg on cfg.event_id=z.id and cfg.event_class='federated' loop
  if p_write then if not (kx_event_publication_private.session_live() and public.app_kombax_evento_puede_gestionar_v160(v_id)) then return false;end if;
  elsif not public.app_kombax_event_can_view_v236(v_id) then return false;end if;
 end loop;
 return true;
end $$;
revoke all on function public.app_kx_event_fed_storage_guard_v1(text,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_event_fed_storage_guard_v1(text,boolean) to authenticated;
drop policy if exists kx_event_fed_media_read_guard on storage.objects;
create policy kx_event_fed_media_read_guard on storage.objects as restrictive for select to authenticated using(bucket_id<>'kombax-events-media' or public.app_kx_event_fed_storage_guard_v1(name,false));
drop policy if exists kx_event_fed_media_insert_guard on storage.objects;
create policy kx_event_fed_media_insert_guard on storage.objects as restrictive for insert to authenticated with check(bucket_id<>'kombax-events-media' or public.app_kx_event_fed_storage_guard_v1(name,true));
drop policy if exists kx_event_fed_media_update_guard on storage.objects;
create policy kx_event_fed_media_update_guard on storage.objects as restrictive for update to authenticated using(bucket_id<>'kombax-events-media' or public.app_kx_event_fed_storage_guard_v1(name,true)) with check(bucket_id<>'kombax-events-media' or public.app_kx_event_fed_storage_guard_v1(name,true));
drop policy if exists kx_event_fed_media_delete_guard on storage.objects;
create policy kx_event_fed_media_delete_guard on storage.objects as restrictive for delete to authenticated using(bucket_id<>'kombax-events-media' or public.app_kx_event_fed_storage_guard_v1(name,true));
do $$ declare n text;arglist text;oid_ oid;base text;orig text;is_write boolean;
begin
 foreach n in array array['app_kombax_evento_storage_manage_v165','app_kombax_evento_media_public_path_v165'] loop
  orig:='public.'||n;base:=n||'_20212_base';oid_:=to_regprocedure(orig||'(text)');
  if oid_ is null or to_regprocedure('public.'||base||'(text)') is not null then continue;end if;
  select pg_get_function_arguments(oid_) into arglist;is_write:=n='app_kombax_evento_storage_manage_v165';
  execute format('alter function %s(text) rename to %I',orig,base);
  execute format('revoke all on function public.%I(text) from public,anon,authenticated',base);
  execute format('create function %s(%s) returns boolean language sql stable security definer set search_path='''' as $body$select public.%I($1) and public.app_kx_event_fed_storage_guard_v1($1,%L)$body$',orig,arglist,base,is_write);
  execute format('revoke all on function %s(text) from public,anon,authenticated',orig);
  execute format('grant execute on function %s(text) to authenticated',orig);
 end loop;
end $$;
revoke all on all functions in schema kx_event_publication_private from public,anon,authenticated;
commit;
