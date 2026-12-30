-- REVIEW ONLY: database-local bytes; no HTTP, credentials, Edge cost, or automatic schedule.
begin;
create table kx_club_fighter_private.sport_fiche_portrait_maintenance_20241(
 singleton boolean primary key check(singleton),
 enabled boolean not null default false,
 last_attempt timestamptz,last_success timestamptz,
 consecutive_failures integer not null default 0,
 club_purged integer not null default 0,member_purged integer not null default 0
);
insert into kx_club_fighter_private.sport_fiche_portrait_maintenance_20241(singleton) values(true);
alter table kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 enable row level security;
revoke all on kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 from public,anon,authenticated,service_role;

create function kx_club_fighter_private.sport_fiche_portrait_maintenance_tick_20241()
returns void language plpgsql security invoker set search_path='' as $$
declare s kx_club_fighter_private.sport_fiche_portrait_maintenance_20241%rowtype; r jsonb;
begin
 select * into s from kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 where singleton for update skip locked;
 if not found or not s.enabled then return;end if;
 update kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 set last_attempt=clock_timestamp() where singleton;
 begin
  r:=public.kx_sport_fiche_portrait_cleanup_20241(100);
  if jsonb_typeof(r)<>'object' or (select count(*) from jsonb_object_keys(r))<>2 or jsonb_typeof(r->'club_purged')<>'number' or jsonb_typeof(r->'member_purged')<>'number' or not ((r->>'club_purged')::int between 0 and 100 and (r->>'member_purged')::int between 0 and 100) then raise exception 'INVALID_AGGREGATE';end if;
  update kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 set last_success=clock_timestamp(),club_purged=(r->>'club_purged')::int,member_purged=(r->>'member_purged')::int,consecutive_failures=0 where singleton;
 exception when others then
  update kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 set consecutive_failures=least(consecutive_failures+1,1000000) where singleton;
 end;
end$$;

create function kx_club_fighter_private.sport_fiche_portrait_maintenance_start_20241()
returns boolean language plpgsql security invoker set search_path='' as $$
declare cmd constant text:='select kx_club_fighter_private.sport_fiche_portrait_maintenance_tick_20241();'; job_id bigint;
begin
 perform 1 from kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 where singleton for update;
 if not exists(select 1 from pg_catalog.pg_extension where extname='pg_cron') then raise exception 'PORTRAIT_MAINTENANCE_CRON_UNAVAILABLE';end if;
 if exists(select 1 from cron.job where jobname='kx-sport-fiche-portrait-cleanup-20241' and (username<>current_user or command<>cmd or database<>current_database())) then raise exception 'PORTRAIT_MAINTENANCE_JOB_COLLISION';end if;
 job_id:=cron.schedule('kx-sport-fiche-portrait-cleanup-20241','*/5 * * * *',cmd);
 if job_id is null or job_id<=0 then raise exception 'PORTRAIT_MAINTENANCE_REGISTRATION_FAILED';end if;
 update kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 set enabled=true where singleton;
 return true;
end$$;

create function kx_club_fighter_private.sport_fiche_portrait_maintenance_stop_20241()
returns boolean language plpgsql security invoker set search_path='' as $$
declare cmd constant text:='select kx_club_fighter_private.sport_fiche_portrait_maintenance_tick_20241();'; job_id bigint;
begin
 perform 1 from kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 where singleton for update;
 update kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 set enabled=false where singleton;
 if not exists(select 1 from pg_catalog.pg_extension where extname='pg_cron') then return false;end if;
 if exists(select 1 from cron.job where jobname='kx-sport-fiche-portrait-cleanup-20241' and (username<>current_user or command<>cmd or database<>current_database())) then return false;end if;
 select jobid into job_id from cron.job where jobname='kx-sport-fiche-portrait-cleanup-20241' and username=current_user and command=cmd and database=current_database();
 if found then return cron.unschedule(job_id);end if;
 return true;
end$$;

create function kx_club_fighter_private.sport_fiche_portrait_maintenance_health_20241()
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('enabled',s.enabled,'last_attempt',s.last_attempt,'last_success',s.last_success,'consecutive_failures',s.consecutive_failures,'club_purged',s.club_purged,'member_purged',s.member_purged,
 'club_bytes_pending',(select count(*) from kx_club_fighter_private.portrait_20241 r where r.jpeg is not null and (r.revoked_at is not null or not kx_club_fighter_private.grant_current(r.grant_id))),
 'member_bytes_pending',(select count(*) from kx_club_fighter_private.member_portraits_20241 w where w.jpeg is not null and (w.revoked_at is not null or not kx_club_fighter_private.member_portrait_subject_20241(w.club_id,w.socio_id) or not exists(select 1 from public.socios m where m.club_id=w.club_id and m.id=w.socio_id and m.perfil_id is not distinct from w.account_id) or (w.evidence_doc is not null and not kx_club_fighter_private.valid_document(w.club_id,w.socio_id,w.evidence_doc,w.evidence_date)) or (w.evidence_ref is not null and w.evidence_until<current_date))))
 from kx_club_fighter_private.sport_fiche_portrait_maintenance_20241 s where singleton
$$;
revoke all on function kx_club_fighter_private.sport_fiche_portrait_maintenance_tick_20241(),kx_club_fighter_private.sport_fiche_portrait_maintenance_start_20241(),kx_club_fighter_private.sport_fiche_portrait_maintenance_stop_20241(),kx_club_fighter_private.sport_fiche_portrait_maintenance_health_20241() from public,anon,authenticated,service_role;
commit;
