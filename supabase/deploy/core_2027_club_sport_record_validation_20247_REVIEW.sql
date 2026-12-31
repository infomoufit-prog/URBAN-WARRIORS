-- REVIEW ONLY. Explicit club validation of the saved summary revision, not
-- publication, federation accreditation, identity creation or official bouts.
begin;
create schema kx_club_record_validation_20247;
revoke all on schema kx_club_record_validation_20247 from public,anon,authenticated,service_role;
create table kx_club_record_validation_20247.config(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_club_record_validation_20247.config values(true,false);
create table kx_club_record_validation_20247.decisions(id uuid primary key default gen_random_uuid(), club uuid not null, subject uuid not null, kind text not null check(kind in('member','athlete')), scope uuid, source_revision bigint not null, summary jsonb not null, decision_revision bigint not null check(decision_revision>0), status text not null check(status in('verified','revoked','stale')), actor uuid not null, decided_at timestamptz not null default clock_timestamp(),unique(club,subject,kind),check((kind='member')=(scope is null)));
create table kx_club_record_validation_20247.audit(id bigint generated always as identity primary key,decision uuid not null references kx_club_record_validation_20247.decisions(id),revision bigint not null,status text not null,actor uuid,source_revision bigint not null,at timestamptz not null default clock_timestamp(),unique(decision,revision));
alter table kx_club_record_validation_20247.config enable row level security;
alter table kx_club_record_validation_20247.decisions enable row level security;
alter table kx_club_record_validation_20247.audit enable row level security;
revoke all on all tables in schema kx_club_record_validation_20247 from public,anon,authenticated,service_role;
create function kx_club_record_validation_20247.enabled() returns boolean language sql stable set search_path='' as $$select exists(select 1 from kx_club_record_validation_20247.config where singleton and enabled)$$;
create function kx_club_record_validation_20247.source(c uuid,s uuid,k text,sc uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('revision',r.revision,'summary',jsonb_build_object('fights',r.fights,'wins',r.wins,'losses',r.losses,'draws',r.draws,'no_contests',r.no_contests))
 from kx_club_fighter_private.member_sport_records r join public.socios m on m.id=r.socio_id and m.club_id=r.club_id and m.estado='activo' and m.perfil_id is not distinct from r.linked_account
 join public.clubes cl on cl.id=r.club_id and cl.activo
 where k='member' and sc is null and r.club_id=c and r.socio_id=s and r.fights is not null and (m.perfil_id is null or (m.kombax_acceso_estado='activo' and m.kombax_acceso_modo='alumno' and (select count(*) from public.socios ss where ss.club_id=c and ss.perfil_id=m.perfil_id)=1 and exists(select 1 from public.miembros_club mc where mc.club_id=c and mc.perfil_id=m.perfil_id and mc.activo and mc.rol='alumno'))) and not exists(select 1 from public.kx_sport_athletes_r280 a where a.account_id=m.perfil_id)
 union all
 select jsonb_build_object('revision',a.record_revision,'summary',jsonb_build_object('fights',a.fights,'wins',a.wins,'losses',a.losses,'draws',a.draws,'no_contests',a.no_contests))
 from public.kx_sport_athletes_r280 a join kx_sport_record_private.grants g on g.athlete_id=a.id and g.id=sc join kx_club_fighter_private.publication_grants p on p.id=g.club_grant_id and p.club_id=c
 where k='athlete' and a.id=s and a.fights is not null and kx_sport_record_private.current_scope(g.id) and kx_sport_record_private.coherent(a.id,a.fights,a.wins,a.losses,a.draws,a.no_contests)
$$;
create function kx_club_record_validation_20247.current(d kx_club_record_validation_20247.decisions) returns boolean language sql stable set search_path='' as $$
 select d.status='verified' and kx_club_record_validation_20247.enabled() and kx_club_fighter_private.manager(d.club,d.actor) and kx_club_record_validation_20247.source(d.club,d.subject,d.kind,d.scope)=jsonb_build_object('revision',d.source_revision,'summary',d.summary)
$$;
create function kx_club_record_validation_20247.invalidate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 with changed as(update kx_club_record_validation_20247.decisions d set status='stale',decision_revision=decision_revision+1 where d.status='verified' and (not coalesce(kx_club_fighter_private.manager(d.club,d.actor),false) or kx_club_record_validation_20247.source(d.club,d.subject,d.kind,d.scope) is distinct from jsonb_build_object('revision',d.source_revision,'summary',d.summary)) returning d.*)
 insert into kx_club_record_validation_20247.audit(decision,revision,status,actor,source_revision) select id,decision_revision,status,auth.uid(),source_revision from changed;
 return null;
end$$;
create trigger kx_club_record_member_revision_20247 after update or delete on kx_club_fighter_private.member_sport_records for each statement execute function kx_club_record_validation_20247.invalidate();
create trigger kx_club_record_athlete_revision_20247 after insert or update or delete on public.kx_sport_athletes_r280 for each statement execute function kx_club_record_validation_20247.invalidate();
create trigger kx_club_record_member_link_20247 after update or delete on public.socios for each statement execute function kx_club_record_validation_20247.invalidate();
create trigger kx_club_record_manager_20247 after update or delete on public.miembros_club for each statement execute function kx_club_record_validation_20247.invalidate();
create trigger kx_club_record_club_20247 after update or delete on public.clubes for each statement execute function kx_club_record_validation_20247.invalidate();
create trigger kx_club_record_scope_20247 after update or delete on kx_sport_record_private.grants for each statement execute function kx_club_record_validation_20247.invalidate();
create trigger kx_club_record_grant_20247 after update or delete on kx_club_fighter_private.publication_grants for each statement execute function kx_club_record_validation_20247.invalidate();
create function kx_club_record_validation_20247.authorized(c uuid,s uuid,k text,sc uuid) returns boolean language plpgsql stable set search_path='' as $$
begin
 if c is null or s is null or k is null or k not in('member','athlete') or not coalesce(kx_club_fighter_private.member_record_actor(c),false) then return false;end if;
 if k='member' and sc is null then return coalesce((public.kx_club_member_sport_record_read_20237(c,s)->>'editable')::boolean,false);end if;
 return coalesce(k='athlete' and sc is not null and kx_sport_record_private.allowed(s,'club',c,sc),false);
end$$;
create function public.kx_club_sport_validation_status_20247(p_club uuid,p_subject uuid,p_kind text,p_scope uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare d kx_club_record_validation_20247.decisions;v jsonb;
begin
 if not kx_club_record_validation_20247.enabled() or not kx_club_record_validation_20247.authorized(p_club,p_subject,p_kind,p_scope) then raise exception 'CLUB_RECORD_VALIDATION_FORBIDDEN';end if;
 select * into d from kx_club_record_validation_20247.decisions where club=p_club and subject=p_subject and kind=p_kind;
 v:=kx_club_record_validation_20247.source(p_club,p_subject,p_kind,p_scope);
 return jsonb_build_object('source_revision',v->'revision','decision_revision',coalesce(d.decision_revision,0),'status',case when d.id is null then 'declared' when d.scope is not distinct from p_scope and kx_club_record_validation_20247.current(d) then 'verified' when d.status='revoked' then 'revoked' else 'stale' end,'can_verify',v is not null);
end$$;
create function public.kx_club_sport_validation_decide_20247(p_club uuid,p_subject uuid,p_kind text,p_scope uuid,p_source_revision bigint,p_decision_revision bigint,p_action text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare d kx_club_record_validation_20247.decisions;v jsonb;
begin
 if not kx_club_record_validation_20247.enabled() or p_confirm is distinct from true or p_action is null or p_action not in('verify','revoke') or not kx_club_record_validation_20247.authorized(p_club,p_subject,p_kind,p_scope) then raise exception 'CLUB_RECORD_VALIDATION_FORBIDDEN';end if;
 -- Prevent a same-transaction manager or source revocation race. The query-time guard remains independent.
 perform 1 from public.clubes where id=p_club for share;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=auth.uid() and activo and rol in ('direccion','secretaria') for share;
 if p_kind='member' then
 perform 1 from public.socios where club_id=p_club and id=p_subject for share;
 perform 1 from kx_club_fighter_private.member_sport_records where club_id=p_club and socio_id=p_subject for share;
 else
 perform 1 from public.kx_sport_athletes_r280 where id=p_subject for share;
 perform 1 from kx_sport_record_private.grants g join kx_club_fighter_private.publication_grants c on c.id=g.club_grant_id where g.id=p_scope and g.athlete_id=p_subject and c.club_id=p_club for share of g,c;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_club::text||p_subject::text||p_kind,747));
 if not kx_club_record_validation_20247.authorized(p_club,p_subject,p_kind,p_scope) then raise exception 'CLUB_RECORD_VALIDATION_FORBIDDEN';end if;
 select * into d from kx_club_record_validation_20247.decisions where club=p_club and subject=p_subject and kind=p_kind for update;
 if p_decision_revision is distinct from coalesce(d.decision_revision,0) then raise exception 'CLUB_RECORD_VALIDATION_STALE';end if;
 v:=kx_club_record_validation_20247.source(p_club,p_subject,p_kind,p_scope);
 if p_action='verify' then
 if v is null or p_source_revision is distinct from (v->>'revision')::bigint then raise exception 'CLUB_RECORD_VALIDATION_STALE';end if;
 insert into kx_club_record_validation_20247.decisions(club,subject,kind,scope,source_revision,summary,decision_revision,status,actor) values(p_club,p_subject,p_kind,p_scope,p_source_revision,v->'summary',coalesce(d.decision_revision,0)+1,'verified',auth.uid()) on conflict(club,subject,kind) do update set scope=excluded.scope,source_revision=excluded.source_revision,summary=excluded.summary,decision_revision=excluded.decision_revision,status='verified',actor=excluded.actor,decided_at=clock_timestamp() returning * into d;
 else
 if d.id is null or d.status='revoked' or d.scope is distinct from p_scope then raise exception 'CLUB_RECORD_VALIDATION_STALE';end if;
 update kx_club_record_validation_20247.decisions set status='revoked',decision_revision=decision_revision+1,actor=auth.uid(),decided_at=clock_timestamp() where id=d.id returning * into d;
 end if;
 insert into kx_club_record_validation_20247.audit(decision,revision,status,actor,source_revision) values(d.id,d.decision_revision,d.status,auth.uid(),d.source_revision);
 return public.kx_club_sport_validation_status_20247(p_club,p_subject,p_kind,p_scope);
end$$;
-- Only match exact already-disclosed totals, never add hidden fields/identity.
create function kx_club_record_validation_20247.match_summary(s jsonb,c jsonb) returns boolean language sql immutable set search_path='' as $$select s->'fights' is not null and s->>'fights' is not null and not exists(select 1 from unnest(array['fights','wins','losses','draws','no_contests']) k where coalesce(s->k,'null'::jsonb) is distinct from coalesce(c->k,'null'::jsonb))$$;
create function public.kx_directory_club_record_validation_20247(p_slug text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare card jsonb;pr jsonb;extra jsonb;result jsonb;
begin
 if not kx_club_record_validation_20247.enabled() or p_slug is null or p_slug!~'^(kx|km)-[a-f0-9]{32}$' then return '[]'::jsonb;end if;
 pr:=public.kx_directory_profile_v2(p_slug);card:=pr->'full_card';if pr->>'slug' is distinct from p_slug or card is null then return '[]'::jsonb;end if;
 if p_slug like 'km-%' then
 extra:=public.kx_member_sport_public_extras_20241(p_slug)->'totals';
 if extra->>'source' is distinct from 'club_declared' then return '[]'::jsonb;end if;
 select coalesce(jsonb_agg(jsonb_build_object('issuer',cl.nombre,'date',d.decided_at::date,'summary',d.summary,'source','club_verified') order by d.id),'[]'::jsonb) into result from kx_directory.member_sports_only_20237 x join kx_club_fighter_private.member_directory_publications p on p.slug=x.slug join kx_club_fighter_private.member_sport_transition_candidates c on c.id=p.candidate_id join kx_club_record_validation_20247.decisions d on d.club=c.club_id and d.subject=c.socio_id and d.kind='member' join public.clubes cl on cl.id=d.club and cl.nombre=x.public_club where x.slug=p_slug and cl.nombre=pr->>'public_club' and kx_club_record_validation_20247.current(d) and kx_club_record_validation_20247.match_summary(d.summary,extra);
 else
 select coalesce(jsonb_agg(jsonb_build_object('issuer',cl.nombre,'date',d.decided_at::date,'summary',d.summary,'source','club_verified') order by d.id),'[]'::jsonb) into result from kx_directory.self_publication_v1 p join public.kx_sport_athletes_r280 a on a.account_id=p.account_id and a.competitor_id=p.competitor_id join kx_club_record_validation_20247.decisions d on d.kind='athlete' and d.subject=a.id join kx_sport_record_private.grants g on g.id=d.scope and g.allow_public and g.public_totals join public.clubes cl on cl.id=d.club where p.slug=p_slug and cl.nombre=pr->>'public_club' and kx_club_record_validation_20247.current(d) and kx_club_record_validation_20247.match_summary(d.summary,card);
 end if;
 return result;
end$$;
create function public.kx_sport_card_club_record_validation_20247(p_athlete uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c jsonb;s text;marks jsonb;
begin
 if not kx_club_record_validation_20247.enabled() or not kx_event_publication_private.session_live() then return '[]'::jsonb;end if;
 c:=public.kx_sport_card_extensions_r280(p_athlete);if c->>'id' is distinct from p_athlete::text then return '[]'::jsonb;end if;
 select case when count(*)=1 then min(p.slug) end into s from kx_directory.self_publication_v1 p join public.kx_sport_athletes_r280 a on a.account_id=p.account_id and a.competitor_id=p.competitor_id where a.id=p_athlete;
 marks:=public.kx_directory_club_record_validation_20247(s);
 return coalesce((select jsonb_agg(m) from jsonb_array_elements(marks) m where kx_club_record_validation_20247.match_summary(m->'summary',c)),'[]'::jsonb);
end$$;
revoke all on all functions in schema kx_club_record_validation_20247 from public,anon,authenticated,service_role;
revoke all on function public.kx_club_sport_validation_status_20247(uuid,uuid,text,uuid),public.kx_club_sport_validation_decide_20247(uuid,uuid,text,uuid,bigint,bigint,text,boolean),public.kx_directory_club_record_validation_20247(text),public.kx_sport_card_club_record_validation_20247(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_sport_validation_status_20247(uuid,uuid,text,uuid),public.kx_club_sport_validation_decide_20247(uuid,uuid,text,uuid,bigint,bigint,text,boolean),public.kx_sport_card_club_record_validation_20247(uuid) to authenticated;
grant execute on function public.kx_directory_club_record_validation_20247(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
