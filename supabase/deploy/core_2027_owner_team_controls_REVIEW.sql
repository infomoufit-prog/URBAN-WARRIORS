-- UNAPPLIED REVIEW ONLY. Exact Owner task approvals and existing HQ transport revocation.
-- No service provisioning, external task send, scheduler, agent wake, role grant or publication.
begin;
do $guard$
begin
 if to_regclass('public.kx_hq_owner_tasks_r280') is not null or to_regclass('public.kx_hq_owner_audit_r280') is not null
 or to_regprocedure('public.kx_hq_owner_queue_r280(text,uuid,text,text,text)') is not null then raise exception 'OWNER_TEAM_LEGACY_TASKS_PRESENT';end if;
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd' and pg_get_userbyid(proowner)='postgres' and prosecdef)
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_hq_owner_grants_r306(uuid)') and md5(prosrc)='7452db8872008f2f67741ada578e980c' and md5(pg_get_functiondef(oid))='e82f215fe6e20ebaec496b0354aa3728' and pg_get_userbyid(proowner)='postgres' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_hq_provision_grant_r306(uuid,text,text,text,text,text[],text[],timestamptz)') and md5(prosrc)='957dbb3f0bac27333d683badd9d1365b' and proacl::text='{postgres=X/postgres,service_role=X/postgres}')
 or not exists(select 1 from pg_proc where oid=to_regprocedure('public.kx_hq_check_transport_r306(text,text,text,timestamptz,text,text)') and md5(prosrc)='2ff1e4411c12a74e94dd4c5b4a8b6bfe' and proacl::text='{postgres=X/postgres,service_role=X/postgres}')
 or to_regclass('public.kx_hq_agent_grants_r306') is null or to_regclass('public.kx_hq_agent_audit_r306') is null
 or to_regclass('public.kombax_platform_entity_sessions') is null then raise exception 'OWNER_TEAM_PREDECESSOR_REQUIRED';end if;
end $guard$;
create schema kx_owner_team_private;
revoke all on schema kx_owner_team_private from public,anon,authenticated,service_role;
create table kx_owner_team_private.gate(singleton boolean primary key check(singleton), enabled boolean not null default false);
insert into kx_owner_team_private.gate values(true,false);
create table kx_owner_team_private.tasks(
 id uuid primary key default gen_random_uuid(), owner_id uuid not null,
 target text not null check(target in('dot','chus','codex','claude')),
 scope text not null check(scope in('planificacion','borrador','revision')),
 channel text not null check(channel in('general','producto','desarrollo','marketing','auditoria')),
 brief text not null check(length(btrim(brief)) between 5 and 2000),
 evidence text not null check(evidence in('test','report','draft')),
 due_at timestamptz not null, cadence_minutes integer not null check(cadence_minutes in(0,10,30,60,1440,10080)),
 stop_at timestamptz not null, created_at timestamptz not null default clock_timestamp(),
 state text not null default 'draft' check(state in('draft','approved','revoked')),
 revision integer not null default 1 check(revision>0), approved_until timestamptz,
 check(due_at>created_at and stop_at>=due_at and stop_at<=created_at+interval '365 days'),
 check(state<>'approved' or approved_until is not null));
create index owner_team_tasks_recent on kx_owner_team_private.tasks(owner_id,created_at desc,id);
create table kx_owner_team_private.requests(
 request_id uuid primary key,owner_id uuid not null,fingerprint jsonb not null,result jsonb not null,created_at timestamptz not null default clock_timestamp());
create table kx_owner_team_private.audit(
 id bigint generated always as identity primary key,owner_id uuid not null,record_id uuid not null,action text not null check(action in('draft','approve','revoke_task','revoke_grant')),revision integer,
 request_id uuid not null unique,created_at timestamptz not null default clock_timestamp());
create index owner_team_audit_recent on kx_owner_team_private.audit(owner_id,record_id,id desc);
alter table kx_owner_team_private.gate enable row level security;
alter table kx_owner_team_private.tasks enable row level security;
alter table kx_owner_team_private.requests enable row level security;
alter table kx_owner_team_private.audit enable row level security;
revoke all on all tables in schema kx_owner_team_private from public,anon,authenticated,service_role;
revoke all on all sequences in schema kx_owner_team_private from public,anon,authenticated,service_role;
create function kx_owner_team_private.owner_guard() returns uuid language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid();s text:=auth.jwt()->>'session_id';
begin
 if u is null or kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 perform 1 from public.kombax_platform_admins a where a.perfil_id=u and a.activo and a.nivel::text='owner' for share;
 if not found then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 perform 1 from auth.sessions a where a.id=s::uuid and a.user_id=u and (a.not_after is null or a.not_after>clock_timestamp()) for share;
 if not found or kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if exists(select 1 from public.kombax_platform_entity_sessions e where e.actor_perfil_id=u and e.auth_session_id=s and e.terminado_en is null and e.expira_en>clock_timestamp()) then raise exception 'OWNER_TEAM_SUPPORT_DENIED' using errcode='42501';end if;
 return u;
exception when invalid_text_representation then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end $f$;
revoke all on function kx_owner_team_private.owner_guard() from public,anon,authenticated,service_role;
-- Preserve the actual existing transport administration function and signature;
-- close the legacy AAL1/session bypass. Provision/check remain unchanged and service-only.
create or replace function public.kx_hq_owner_grants_r306(p_revoke uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $f$
declare v_owner uuid:=kx_owner_team_private.owner_guard();
begin
 if p_revoke is not null then
  update public.kx_hq_agent_grants_r306 set revoked_at=clock_timestamp()
  where id=p_revoke and owner_id=v_owner and revoked_at is null;
  if not found then raise exception 'Grant unavailable' using errcode='42501';end if;
  insert into public.kx_hq_agent_audit_r306(grant_id,actor,action) values(p_revoke,v_owner::text,'revoked');
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'agent',agent,'channels',channels,'scopes',scopes,'expires_at',expires_at,'revoked_at',revoked_at) order by created_at desc)
 from public.kx_hq_agent_grants_r306 where owner_id=v_owner),'[]'::jsonb);
end $f$;
create function kx_owner_team_private.grant_revision(g public.kx_hq_agent_grants_r306) returns text language sql stable set search_path='' as $f$
 select encode(sha256(convert_to(jsonb_build_array(g.id,g.owner_id,g.agent,g.channels,g.scopes,extract(epoch from g.expires_at),extract(epoch from g.revoked_at))::text,'UTF8')),'hex')
$f$;
revoke all on function kx_owner_team_private.grant_revision(public.kx_hq_agent_grants_r306) from public,anon,authenticated,service_role;
create function public.kx_owner_team_read_review(p_page integer default 1,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=kx_owner_team_private.owner_guard();out jsonb;tasks jsonb;
begin
 if p_page is null or p_page not between 1 and 10000 then raise exception 'OWNER_TEAM_INVALID';end if;
 if p_id is not null and not exists(select 1 from kx_owner_team_private.tasks t where t.id=p_id and t.owner_id=u) and not exists(select 1 from public.kx_hq_agent_grants_r306 g where g.id=p_id and g.owner_id=u) then raise exception 'OWNER_TEAM_SCOPE' using errcode='42501';end if;
 select jsonb_build_object('ok',true,'drafts_enabled',(select enabled from kx_owner_team_private.gate where singleton),
 'dispatch_verified',false,'schedule_verified',false,'page',p_page,
 'task_total',(select count(*) from kx_owner_team_private.tasks t where t.owner_id=u),
 'tasks',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'target',t.target,'scope',t.scope,'channel',t.channel,'brief',t.brief,'evidence',t.evidence,'due_at',t.due_at,'cadence_minutes',t.cadence_minutes,'stop_at',t.stop_at,'state',case when t.state='approved' and t.approved_until<=clock_timestamp() then 'expired' else t.state end,'revision',t.revision,'approved_until',t.approved_until,'created_at',t.created_at,
 'audit',coalesce((select jsonb_agg(jsonb_build_object('action',a.action,'at',a.created_at) order by a.id desc) from kx_owner_team_private.audit a where a.owner_id=u and a.record_id=t.id),'[]'::jsonb)) order by t.created_at desc,t.id)
 from (select * from kx_owner_team_private.tasks t where t.owner_id=u and (p_id is null or t.id=p_id) order by t.created_at desc,t.id limit 20 offset case when p_id is null then(p_page-1)*20 else 0 end)t),'[]'::jsonb),
 'grants',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'agent',g.agent,'channels',g.channels,'scopes',g.scopes,'expires_at',g.expires_at,'revoked_at',g.revoked_at,'revision',g.grant_revision,'active',g.revoked_at is null and g.expires_at>clock_timestamp()) order by g.created_at desc,g.id)
 from (select g.*,kx_owner_team_private.grant_revision(g) grant_revision from public.kx_hq_agent_grants_r306 g where g.owner_id=u and (p_id is null or g.id=p_id) order by(g.revoked_at is null and g.expires_at>clock_timestamp()) desc,g.created_at desc,g.id limit 100)g),'[]'::jsonb),
 'grant_total',(select count(*) from public.kx_hq_agent_grants_r306 g where g.owner_id=u)) into out;
 return out;
end $f$;
create function public.kx_owner_team_mutate_review(p_action text,p_request uuid,p_payload jsonb,p_confirm boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare u uuid:=kx_owner_team_private.owner_guard();oldreq kx_owner_team_private.requests;t kx_owner_team_private.tasks;g public.kx_hq_agent_grants_r306;
 fp jsonb;res jsonb;v_id uuid;v_revision integer;v_due timestamptz;v_stop timestamptz;v_cadence integer;keys text[];
begin
 if p_request is null or p_action is null or p_action not in('draft','approve','revoke_task','revoke_grant') or jsonb_typeof(p_payload) is distinct from 'object' or length(p_payload::text)>4000 or p_confirm is distinct from true then raise exception 'OWNER_TEAM_INVALID';end if;
 fp:=jsonb_build_object('action',p_action,'payload',p_payload);
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 if kx_owner_team_private.owner_guard() is distinct from u then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 select * into oldreq from kx_owner_team_private.requests where request_id=p_request;
 if found then
  if oldreq.owner_id<>u or oldreq.fingerprint is distinct from fp then raise exception 'OWNER_TEAM_REQUEST_CONFLICT' using errcode='42501';end if;
  return oldreq.result||jsonb_build_object('reused',true);
 end if;
 if p_action in('draft','approve') then
  perform 1 from kx_owner_team_private.gate where singleton and enabled for share;
  if not found then raise exception 'OWNER_TEAM_REVIEW_OFF';end if;
 end if;
 select array_agg(k order by k) into keys from jsonb_object_keys(p_payload) k;
 if p_action='draft' then
  if keys is distinct from array['brief','cadence_minutes','channel','due_at','evidence','scope','stop_at','target']::text[]
   or exists(select 1 from unnest(array['brief','channel','due_at','evidence','scope','stop_at','target'])k where jsonb_typeof(p_payload->k) is distinct from 'string')
   or jsonb_typeof(p_payload->'cadence_minutes') is distinct from 'number' or (p_payload->>'cadence_minutes')!~'^[0-9]{1,5}$'
   or p_payload->>'scope' not in('planificacion','borrador','revision') or p_payload->>'target' not in('dot','chus','codex','claude') or p_payload->>'channel' not in('general','producto','desarrollo','marketing','auditoria')
   or p_payload->>'evidence' not in('test','report','draft') or length(btrim(p_payload->>'brief')) not between 5 and 2000
   or (p_payload->>'due_at')!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' or (p_payload->>'stop_at')!~'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$' then raise exception 'OWNER_TEAM_INVALID';end if;
  v_due:=(p_payload->>'due_at')::timestamptz;v_stop:=(p_payload->>'stop_at')::timestamptz;v_cadence:=(p_payload->>'cadence_minutes')::integer;
  if v_due<=clock_timestamp() or v_stop<v_due or v_stop>clock_timestamp()+interval '365 days' or v_cadence not in(0,10,30,60,1440,10080) or (v_cadence=0 and v_stop<>v_due) or(v_cadence<>0 and v_stop<=v_due) then raise exception 'OWNER_TEAM_INVALID';end if;
  insert into kx_owner_team_private.tasks(owner_id,target,scope,channel,brief,evidence,due_at,cadence_minutes,stop_at)
  values(u,p_payload->>'target',p_payload->>'scope',p_payload->>'channel',btrim(p_payload->>'brief'),p_payload->>'evidence',v_due,v_cadence,v_stop)
  returning * into t;
  v_id:=t.id;v_revision:=t.revision;
 elsif p_action in('approve','revoke_task') then
  if keys is distinct from array['expected','id']::text[] or jsonb_typeof(p_payload->'id') is distinct from 'string' or jsonb_typeof(p_payload->'expected') is distinct from 'number' or(p_payload->>'expected')!~'^[1-9][0-9]{0,8}$' then raise exception 'OWNER_TEAM_INVALID';end if;
  select * into t from kx_owner_team_private.tasks where id=(p_payload->>'id')::uuid and owner_id=u for update;
  if not found then raise exception 'OWNER_TEAM_SCOPE' using errcode='42501';end if;
  if t.revision<>(p_payload->>'expected')::integer then raise exception 'OWNER_TEAM_STALE';end if;
  if p_action='approve' and (t.state<>'draft' or t.stop_at<=clock_timestamp()) or p_action='revoke_task' and(t.state not in('draft','approved') or(t.state='approved' and t.approved_until<=clock_timestamp())) then raise exception 'OWNER_TEAM_TRANSITION';end if;
  update kx_owner_team_private.tasks set state=case when p_action='approve' then 'approved' else 'revoked' end,
   approved_until=case when p_action='approve' then least(clock_timestamp()+interval '24 hours',t.stop_at) else t.approved_until end,revision=revision+1 where id=t.id returning * into t;
  v_id:=t.id;v_revision:=t.revision;
 else
  if keys is distinct from array['expected','id']::text[] or jsonb_typeof(p_payload->'id') is distinct from 'string' or jsonb_typeof(p_payload->'expected') is distinct from 'string' or (p_payload->>'expected')!~'^[a-f0-9]{64}$' then raise exception 'OWNER_TEAM_INVALID';end if;
  select * into g from public.kx_hq_agent_grants_r306 where id=(p_payload->>'id')::uuid and owner_id=u for update;
  if not found then raise exception 'OWNER_TEAM_SCOPE' using errcode='42501';end if;
  if kx_owner_team_private.grant_revision(g) is distinct from p_payload->>'expected' then raise exception 'OWNER_TEAM_STALE';end if;
  if g.revoked_at is not null then raise exception 'OWNER_TEAM_TRANSITION';end if;
  perform public.kx_hq_owner_grants_r306(g.id);
  v_id:=g.id;v_revision:=null;
 end if;
 if kx_owner_team_private.owner_guard() is distinct from u then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 res:=jsonb_build_object('ok',true,'id',v_id,'revision',v_revision,'action',p_action,'request_id',p_request,'reused',false,'dispatch_verified',false,'schedule_verified',false);
 insert into kx_owner_team_private.requests(request_id,owner_id,fingerprint,result) values(p_request,u,fp,res);
 insert into kx_owner_team_private.audit(owner_id,record_id,action,revision,request_id) values(u,v_id,p_action,v_revision,p_request);
 return res;
exception when invalid_text_representation or datetime_field_overflow or invalid_datetime_format or numeric_value_out_of_range then raise exception 'OWNER_TEAM_INVALID';end $f$;
revoke all on function public.kx_owner_team_read_review(integer,uuid),public.kx_owner_team_mutate_review(text,uuid,jsonb,boolean) from public,anon,authenticated,service_role;
grant execute on function public.kx_owner_team_read_review(integer,uuid),public.kx_owner_team_mutate_review(text,uuid,jsonb,boolean) to authenticated;
commit;
