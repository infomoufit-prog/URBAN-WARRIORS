-- Optional REVIEW ONLY. Prereq: Sport ID private portrait + account withdrawal.
-- Installing SQL creates disabled local state only. It never schedules a job or queues HTTP.
-- Start explicitly as the database operator AFTER isolated verification, Vault setup and
-- successful Edge deployment. Keep running even when portrait creation is disabled.
begin;
create table kx_sport_id_private.portrait_cleanup_cron_v1(
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false,
 pending_request bigint,
 pending_since timestamptz,
 last_attempt timestamptz,
 last_success timestamptz,
 last_status text not null default 'disabled' check(last_status in ('disabled','scheduled','queued','pending','queue_stalled','ok','http_failed','response_invalid','response_lost','credentials_blocked','dispatch_error')),
 consecutive_failures integer not null default 0 check(consecutive_failures>=0),
 next_attempt_at timestamptz,
 last_purged integer check(last_purged between 0 and 25),
 last_failed integer check(last_failed between 0 and 25)
);
alter table kx_sport_id_private.portrait_cleanup_cron_v1 enable row level security;
revoke all on kx_sport_id_private.portrait_cleanup_cron_v1 from public,anon,authenticated,service_role;
insert into kx_sport_id_private.portrait_cleanup_cron_v1(singleton) values(true);

-- Only the definer-free database operator can execute any scheduler function.
-- Do not create Data API RPCs or leak queue headers. Supabase pg_net temporarily
-- stores decrypted headers; refuse operation if ordinary DB login/app roles (or
-- roles they can assume) can read them or the Vault plaintext. Do not silently
-- change permissions of shared extensions or other jobs.
create function kx_sport_id_private.portrait_cleanup_validate_or_dispatch_v1(p_enqueue boolean)
returns bigint language plpgsql security invoker set search_path='' as $$
declare m text; a text; b text; claims jsonb; n integer; request_id bigint;
begin
 if exists(
   select 1 from pg_catalog.pg_roles r
   join pg_catalog.pg_roles g on pg_catalog.pg_has_role(r.oid,g.oid,'MEMBER')
   where (r.rolcanlogin or r.rolname in ('anon','authenticated','service_role','authenticator'))
     and not r.rolsuper and r.rolname not in ('postgres','supabase_admin')
     and (pg_catalog.has_column_privilege(g.oid,'net.http_request_queue','headers','SELECT')
          or pg_catalog.has_column_privilege(g.oid,'vault.decrypted_secrets','decrypted_secret','SELECT'))
 ) then raise exception 'SID_CLEANUP_SECRET_ACCESS_BLOCKED';end if;
 select count(*),min(decrypted_secret) into n,m from vault.decrypted_secrets where name='kx_sid_photo_maintenance_v1';
 if n<>1 or m is null or m !~ '^[A-Za-z0-9_-]{32,128}$' then raise exception 'SID_CLEANUP_MAINTENANCE_SECRET_REQUIRED';end if;
 select count(*),min(decrypted_secret) into n,a from vault.decrypted_secrets where name='kx_sid_photo_gateway_anon_jwt_v1';
 if n<>1 or a is null or length(a)>4096 or a !~ '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$' then raise exception 'SID_CLEANUP_ANON_JWT_REQUIRED';end if;
 -- Legacy anon JWT solely for verify_jwt gateway. Never queue a service_role or secret API key.
 -- The claim format is a safety gate, not signature validation; hosted gateway verifies JWT.
 begin
  b:=translate(split_part(a,'.',2),'-_','+/');b:=b||repeat('=',(4-length(b)%4)%4);
  claims:=convert_from(decode(b,'base64'),'UTF8')::jsonb;
  if claims->>'role' is distinct from 'anon' or claims->>'ref' is distinct from 'poggsobhtutbuagjiydc'
     or jsonb_typeof(claims->'exp') is distinct from 'number'
     or (claims->>'exp')::numeric<=extract(epoch from statement_timestamp()) then raise exception 'invalid';end if;
 exception when others then raise exception 'SID_CLEANUP_ANON_JWT_REQUIRED';end;
 if p_enqueue is distinct from true then return null;end if;
 -- The helper never returns headers or secrets, even if an operator calls it.
 -- Do not dispatch outside the enabled, idle scheduler contract.
 perform 1 from kx_sport_id_private.portrait_cleanup_cron_v1 where singleton and enabled and pending_request is null and (next_attempt_at is null or next_attempt_at<=clock_timestamp()) for update;
 if not found then raise exception 'SID_CLEANUP_DISPATCH_DISABLED';end if;
 begin
  request_id:=net.http_post(
   url:='https://poggsobhtutbuagjiydc.supabase.co/functions/v1/sport-id-portrait-v1',
   body:='{"action":"maintenance"}'::jsonb,
   headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||a,'apikey',a,'x-kx-sid-photo-maintenance',m),
   timeout_milliseconds:=120000
  );
  if request_id is null or request_id<=0 then raise exception 'SID_CLEANUP_DISPATCH_FAILED';end if;
  update kx_sport_id_private.portrait_cleanup_cron_v1 set pending_request=request_id,pending_since=clock_timestamp(),last_attempt=clock_timestamp(),last_status='queued' where singleton;
  return request_id;
 exception when others then raise exception 'SID_CLEANUP_DISPATCH_FAILED';end;
end $$;

create function kx_sport_id_private.portrait_cleanup_cron_start_v1()
returns boolean language plpgsql security invoker set search_path='' as $$
declare job_id bigint; command_text constant text:='select kx_sport_id_private.portrait_cleanup_cron_tick_v1();';
begin
 perform 1 from kx_sport_id_private.portrait_cleanup_cron_v1 where singleton for update;
 -- No output or logs contain credentials; only validate before registration.
 perform kx_sport_id_private.portrait_cleanup_validate_or_dispatch_v1(false);
 if exists(select 1 from cron.job where jobname='kx-sid-portrait-cleanup-v1' and (username<>current_user or command<>command_text or database<>current_database())) then raise exception 'SID_CLEANUP_JOB_COLLISION';end if;
 job_id:=cron.schedule('kx-sid-portrait-cleanup-v1','*/5 * * * *',command_text);
 if job_id is null or job_id<=0 then raise exception 'SID_CLEANUP_JOB_REGISTRATION_FAILED';end if;
 update kx_sport_id_private.portrait_cleanup_cron_v1 set enabled=true,last_status=case when enabled then last_status else 'scheduled' end where singleton;
 return true;
end $$;

create function kx_sport_id_private.portrait_cleanup_cron_stop_v1()
returns boolean language plpgsql security invoker set search_path='' as $$
declare j record; command_text constant text:='select kx_sport_id_private.portrait_cleanup_cron_tick_v1();';
begin
 perform 1 from kx_sport_id_private.portrait_cleanup_cron_v1 where singleton for update;
 if exists(select 1 from cron.job where jobname='kx-sid-portrait-cleanup-v1' and (username<>current_user or command<>command_text or database<>current_database())) then
  -- Disable local dispatch even if operator must resolve an unknown cron job manually.
  update kx_sport_id_private.portrait_cleanup_cron_v1 set enabled=false,last_status='disabled' where singleton;
  return false;
 end if;
 select jobid into j from cron.job where jobname='kx-sid-portrait-cleanup-v1' and username=current_user and command=command_text and database=current_database();
 if found then
  if cron.unschedule(j.jobid) is distinct from true then raise exception 'SID_CLEANUP_JOB_STOP_FAILED';end if;
 end if;
 -- A previously dispatched request may be processed after stop; never dispatch another
 -- and retain the reference so re-start can reconcile it, rather than duplicate it.
 update kx_sport_id_private.portrait_cleanup_cron_v1 set enabled=false,last_status='disabled' where singleton;
 return true;
end $$;

-- Runs under cron job owner via an explicit no-argument private function.
-- Single persisted row serializes all starts/ticks/stops. At most one outstanding HTTP
-- request, fixed endpoint and body, no IDs, images, user inputs, or credentials in cron command.
create function kx_sport_id_private.portrait_cleanup_cron_tick_v1()
returns void language plpgsql security invoker set search_path='' as $$
declare s kx_sport_id_private.portrait_cleanup_cron_v1%rowtype;
 response_row record; payload jsonb;
 purged integer; failed integer; state text; fail_count integer;
begin
 select * into s from kx_sport_id_private.portrait_cleanup_cron_v1 where singleton for update;
 if not s.enabled then return;end if;
 if s.pending_request is not null then
  select status_code,timed_out,error_msg,content into response_row from net._http_response where id=s.pending_request order by created desc limit 1;
  if not found then
   -- pg_net tables are unlogged. A restart can lose a queued response. Reattempt
   -- only if queue absent AND older than 10 minutes; live/stalled queue never duplicated.
   if exists(select 1 from net.http_request_queue where id=s.pending_request) then
    update kx_sport_id_private.portrait_cleanup_cron_v1 set last_status=case when s.pending_since<clock_timestamp()-interval '10 minutes' then 'queue_stalled' else 'pending' end where singleton;
    return;
   end if;
   if s.pending_since>=clock_timestamp()-interval '10 minutes' then return;end if;
   state:='response_lost';
  else
   state:='http_failed';
   if response_row.status_code in (200,503) and response_row.timed_out is not true and response_row.error_msg is null then
    state:='response_invalid';
    begin
     if length(response_row.content)<=512 then
      payload:=response_row.content::jsonb;
      if jsonb_typeof(payload)='object' and jsonb_typeof(payload->'ok')='boolean'
         and (select count(*) from jsonb_object_keys(payload))=3
         and payload->>'purged' ~ '^(0|[1-9][0-9]?)$' and payload->>'failed' ~ '^(0|[1-9][0-9]?)$'
         and jsonb_typeof(payload->'purged')='number' and jsonb_typeof(payload->'failed')='number' then
       purged:=(payload->>'purged')::integer;failed:=(payload->>'failed')::integer;
       if purged+failed<=25 then
        if response_row.status_code=200 and payload->'ok'='true'::jsonb and failed=0 then state:='ok';
        elsif response_row.status_code=503 and payload->'ok'='false'::jsonb and failed>0 then state:='http_failed';
        else purged:=null;failed:=null;end if;
       else purged:=null;failed:=null;end if;
      end if;
     end if;
    exception when others then state:='response_invalid';end;
   end if;
  end if;
  if state='ok' then
   update kx_sport_id_private.portrait_cleanup_cron_v1 set pending_request=null,pending_since=null,last_success=clock_timestamp(),last_status='ok',consecutive_failures=0,next_attempt_at=null,last_purged=purged,last_failed=0 where singleton;
  else
   fail_count:=least(s.consecutive_failures+1,1000000);
   update kx_sport_id_private.portrait_cleanup_cron_v1 set pending_request=null,pending_since=null,last_status=state,consecutive_failures=fail_count,next_attempt_at=clock_timestamp()+make_interval(mins=>least(60,5*(2^least(fail_count-1,4))::integer)),last_purged=purged,last_failed=failed where singleton;
   return;
  end if;
 end if;
 -- Read the locked row again after collecting previous response. Do not send a
 -- second request in one tick if a response was just processed successfully.
 if s.pending_request is not null then return;end if;
 if s.next_attempt_at is not null and s.next_attempt_at>clock_timestamp() then return;end if;
 begin
  perform kx_sport_id_private.portrait_cleanup_validate_or_dispatch_v1(true);
 exception when others then
  -- No raw SQLERRM/headers/body logged or returned, only fixed status categories.
  fail_count:=least(s.consecutive_failures+1,1000000);
  update kx_sport_id_private.portrait_cleanup_cron_v1 set last_status=case when sqlerrm like 'SID_CLEANUP_%' and sqlerrm not in ('SID_CLEANUP_DISPATCH_FAILED','SID_CLEANUP_DISPATCH_DISABLED') then 'credentials_blocked' else 'dispatch_error' end,consecutive_failures=fail_count,next_attempt_at=clock_timestamp()+make_interval(mins=>least(60,5*(2^least(fail_count-1,4))::integer)) where singleton;
 end;
end $$;

create function kx_sport_id_private.portrait_cleanup_cron_health_v1()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
   'enabled',s.enabled,'registered',exists(select 1 from cron.job j where j.jobname='kx-sid-portrait-cleanup-v1' and j.username=current_user and j.database=current_database() and j.command='select kx_sport_id_private.portrait_cleanup_cron_tick_v1();' and j.schedule='*/5 * * * *' and j.active),
   'status',s.last_status,'last_attempt',s.last_attempt,'last_success',s.last_success,
   'pending_since',s.pending_since,'consecutive_failures',s.consecutive_failures,'retry_after',s.next_attempt_at,
   'last_purged',s.last_purged,'last_failed',s.last_failed,
   'ready_to_purge',(select count(*) from kx_sport_id_private.portraits_v1 p where p.state='retired' and p.delete_after<=statement_timestamp()),
   'oldest_ready',(select min(p.delete_after) from kx_sport_id_private.portraits_v1 p where p.state='retired' and p.delete_after<=statement_timestamp()),
   'expired_reservations',(select count(*) from kx_sport_id_private.portraits_v1 p where p.state='reserved' and p.reserved_until<=statement_timestamp())
 ) from kx_sport_id_private.portrait_cleanup_cron_v1 s where s.singleton
$$;
revoke all on function kx_sport_id_private.portrait_cleanup_validate_or_dispatch_v1(boolean),kx_sport_id_private.portrait_cleanup_cron_start_v1(),kx_sport_id_private.portrait_cleanup_cron_stop_v1(),kx_sport_id_private.portrait_cleanup_cron_tick_v1(),kx_sport_id_private.portrait_cleanup_cron_health_v1() from public,anon,authenticated,service_role;
commit;
