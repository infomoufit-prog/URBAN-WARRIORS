-- REVIEW ONLY. No public activation or API grants. Entity declarations only.
begin;
create schema kx_palmares_private;
revoke all on schema kx_palmares_private from public,anon,authenticated,service_role;
create table kx_palmares_private.config(singleton boolean primary key check(singleton),write_enabled boolean not null default false,public_enabled boolean not null default false,check(not public_enabled or write_enabled));
insert into kx_palmares_private.config values(true,false,false);
create table kx_palmares_private.awards(
 id uuid primary key default gen_random_uuid(),social_id uuid not null references public.kombax_social_perfiles(id) on delete restrict,
 entity_kind text not null check(entity_kind in ('club','federation')),entity_id uuid not null,actor_id uuid not null,
 kind text not null check(kind in ('trophy','championship','title','medal','recognition')),
 title text not null check(char_length(title) between 2 and 100),earned_on date not null check(isfinite(earned_on)),discipline text not null check(char_length(discipline) between 2 and 60),category text check(category is null or char_length(category) between 1 and 60),
 event_id uuid references public.kombax_eventos_publicos(id) on delete restrict, state text not null default 'draft' check(state in ('draft','published','withdrawn')),revision integer not null default 1 check(revision>0),
 publication_consent_at timestamptz,moderation text not null default 'pending' check(moderation in ('pending','approved','hidden')),moderation_revision integer,moderation_actor uuid,moderated_at timestamptz,updated_at timestamptz not null default clock_timestamp(),
 check(state<>'published' or publication_consent_at is not null),check(moderation<>'approved' or (moderation_revision=revision and moderation_actor is not null and moderated_at is not null and moderation_actor<>actor_id)));
create unique index kx_palmares_award_signature on kx_palmares_private.awards(social_id,kind,lower(title),earned_on,lower(discipline),coalesce(lower(category),''),coalesce(event_id,'00000000-0000-0000-0000-000000000000'::uuid)) where state<>'withdrawn';
create index kx_palmares_public_rows on kx_palmares_private.awards(social_id,earned_on desc,id) where state='published' and moderation='approved';
create table kx_palmares_private.requests(id uuid primary key,actor uuid not null,social_id uuid not null,digest bytea not null,award_id uuid references kx_palmares_private.awards(id),result_revision integer);
create table kx_palmares_private.audit(id uuid primary key default gen_random_uuid(),award_id uuid not null references kx_palmares_private.awards(id),actor uuid not null,operation text not null,revision integer not null,created_at timestamptz not null default clock_timestamp());
alter table kx_palmares_private.config enable row level security;
alter table kx_palmares_private.awards enable row level security;
alter table kx_palmares_private.requests enable row level security;
alter table kx_palmares_private.audit enable row level security;
revoke all on all tables in schema kx_palmares_private from public,anon,authenticated,service_role;
-- Exact subjects; no global administrator/support mode or merely affiliated club.
create function kx_palmares_private.subject(p_social uuid) returns table(kind text,id uuid) language sql stable security definer set search_path='' as $$
 select 'club'::text,c.id from public.kombax_social_perfiles s join public.clubes c on c.id=s.club_id join public.perfiles_club_publicos p on p.club_id=c.id
 where s.id=p_social and s.sujeto_tipo='club' and s.visible and s.estado='activo' and c.activo and p.visible and not p.moderacion_oculta
 union all
 select 'federation'::text,d.id from public.kombax_social_perfiles s join public.perfiles_kombax_directos d on d.id=s.perfil_directo_id
 where s.id=p_social and s.sujeto_tipo='perfil_directo' and s.visible and s.estado='activo' and d.tipo='federacion' and d.estado='activo' and d.publico and d.moderacion_estado='normal' and d.verificacion_estado='verificado' and kx_fed_directory_private.active_account(d.perfil_id)
$$;
create function kx_palmares_private.actor(p_kind text,p_entity uuid,p_actor uuid) returns boolean language sql stable security definer set search_path='' as $$
 select kx_fed_directory_private.active_account(p_actor) and (case when p_kind='club' then
 exists(select 1 from public.miembros_club m where m.club_id=p_entity and m.perfil_id=p_actor and m.activo and (m.rol='direccion' or coalesce(m.coordinacion,false)))
 when p_kind='federation' then
 exists(select 1 from public.perfiles_kombax_directos d where d.id=p_entity and d.perfil_id=p_actor and d.tipo='federacion' and d.estado='activo' and d.verificacion_estado='verificado') else false end)
$$;
-- Event link optional only for a public finalised canonical event of the declaring entity in phase 1.
-- This proves an organizer link, not any award or official status.
create function kx_palmares_private.event_current(p_kind text,p_entity uuid,p_event uuid) returns boolean language sql stable security definer set search_path='' as $$
 select p_event is null or exists(select 1 from public.kombax_eventos_publicos e
 where e.id=p_event and e.estado='finalizado' and e.visibilidad='publico' and e.publicado_en is not null and (p_kind='club' and e.creador_tipo='club' and e.creador_club_id=p_entity or p_kind='federation' and e.creador_tipo='perfil_directo' and e.creador_perfil_directo_id=p_entity)
 and exists(select 1 from public.app_kombax_evento_publico_detalle_v159(p_event) d where d.id=e.id))
$$;
-- Bounded labels, no contact, private ids, URLs or document upload fields; content
-- safety requires explicit no-person declaration and independent moderation before read.
create function kx_palmares_private.label(p text,p_min integer,p_max integer) returns text language plpgsql immutable set search_path='' as $$
declare s text:=btrim(p);begin
 if s is null or length(s) not between p_min and p_max or s~'[[:cntrl:]@<>]' or s~*'(https?://|www\.|[0-9]{7,}|[0-9]{8}[A-Z])' then raise exception 'PALMARES_LABEL_INVALID';end if;
 return s;
end$$;
create function kx_palmares_private.mutate(p_social uuid,p_action text,p_award uuid,p_revision integer,p_request uuid,p_kind text,p_title text,p_day date,p_discipline text,p_category text,p_event uuid,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();s record;a kx_palmares_private.awards;r kx_palmares_private.requests;sig bytea;new_id uuid;new_revision integer;
begin
 if p_action is null or p_action not in ('save','publish','withdraw') or p_request is null or p_revision is null or p_revision<0 then raise exception 'PALMARES_REQUEST_INVALID';end if;
 -- Withdraw remains available even if feature disabled/identity hidden, to current entity owner.
 if p_action<>'withdraw' and not exists(select 1 from kx_palmares_private.config where singleton and write_enabled for share) then raise exception 'PALMARES_DISABLED';end if;
 perform 1 from public.kombax_social_perfiles where id=p_social for share;
 perform pg_advisory_xact_lock(hashtextextended(p_social::text,77949));
 if p_action='withdraw' then select entity_kind as kind,entity_id as id into s from kx_palmares_private.awards where id=p_award and social_id=p_social;
 else select * into s from kx_palmares_private.subject(p_social);end if;
 if s.id is null or not kx_palmares_private.actor(s.kind,s.id,u) or (s.kind='club' and coalesce(public.app_kombax_support_club_v140(s.id),false)) or (s.kind='federation' and coalesce(public.app_kombax_support_direct_profile_v140(s.id),false)) then raise exception 'NOT_AUTHORIZED';end if;
 if s.kind='club' then
 perform 1 from public.clubes where id=s.id for share;
 perform 1 from public.perfiles_club_publicos where club_id=s.id for share;
 perform 1 from public.miembros_club where club_id=s.id and perfil_id=u for share;
 else perform 1 from public.perfiles_kombax_directos where id=s.id for share;end if;
 perform 1 from auth.users where id=u for share;
 if not kx_palmares_private.actor(s.kind,s.id,u) or p_action<>'withdraw' and not exists(select 1 from kx_palmares_private.subject(p_social) k where k.kind=s.kind and k.id=s.id) then raise exception 'NOT_AUTHORIZED';end if;
 if p_action='save' then
 if p_kind is null or p_kind not in ('trophy','championship','title','medal','recognition') or p_day is null or not isfinite(p_day) or p_day>current_date or p_day<date '1900-01-01' or p_confirm is distinct from true then raise exception 'PALMARES_DECLARATION_REQUIRED';end if;
 p_title:=kx_palmares_private.label(p_title,2,100);p_discipline:=kx_palmares_private.label(p_discipline,2,60);p_category:=case when nullif(btrim(p_category),'') is null then null else kx_palmares_private.label(p_category,1,60) end;
 if p_event is not null then perform 1 from public.kombax_eventos_publicos where id=p_event for share;end if;
 if not kx_palmares_private.event_current(s.kind,s.id,p_event) then raise exception 'PALMARES_EVENT_INVALID';end if;
 elsif p_award is null or p_kind is not null or p_title is not null or p_day is not null or p_discipline is not null or p_category is not null or p_event is not null or p_confirm is distinct from true then raise exception 'PALMARES_CONFIRM_REQUIRED';end if;
 sig:=sha256(convert_to(jsonb_build_array(p_action,p_award,p_revision,p_kind,p_title,p_day,p_discipline,p_category,p_event,p_confirm)::text,'UTF8'));
 insert into kx_palmares_private.requests(id,actor,social_id,digest) values(p_request,u,p_social,sig) on conflict(id) do nothing;
 select * into r from kx_palmares_private.requests where id=p_request for update;
 if r.actor is distinct from u or r.social_id is distinct from p_social or r.digest is distinct from sig then raise exception 'PALMARES_REQUEST_CONFLICT';end if;
 if r.result_revision is not null then
 -- No stale successful replay after a newer action.
 if not exists(select 1 from kx_palmares_private.awards where id=r.award_id and social_id=p_social and revision=r.result_revision) then raise exception 'PALMARES_REVISION_CONFLICT';end if;
 return jsonb_build_object('id',r.award_id,'revision',r.result_revision);
 end if;
 if p_award is null then
 if p_action<>'save' or p_revision<>0 then raise exception 'PALMARES_REVISION_CONFLICT';end if;
 insert into kx_palmares_private.awards(social_id,entity_kind,entity_id,actor_id,kind,title,earned_on,discipline,category,event_id) values(p_social,s.kind,s.id,u,p_kind,p_title,p_day,p_discipline,p_category,p_event) returning id,revision into new_id,new_revision;
 else
 select * into a from kx_palmares_private.awards where id=p_award and social_id=p_social and entity_kind=s.kind and entity_id=s.id for update;
 if not found or a.revision<>p_revision or a.state='withdrawn' then raise exception 'PALMARES_REVISION_CONFLICT';end if;
 if p_action='publish' and (a.state<>'draft' or not kx_palmares_private.event_current(s.kind,s.id,a.event_id)) then raise exception 'PALMARES_PUBLICATION_INVALID';end if;
 update kx_palmares_private.awards set revision=revision+1,actor_id=u,state=case p_action when 'publish' then 'published' when 'withdraw' then 'withdrawn' else 'draft' end,
 title=case when p_action='save' then p_title else title end,kind=case when p_action='save' then p_kind else kind end,earned_on=case when p_action='save' then p_day else earned_on end, discipline=case when p_action='save' then p_discipline else discipline end, category=case when p_action='save' then p_category else category end,event_id=case when p_action='save' then p_event else event_id end,
 publication_consent_at=case when p_action='publish' then clock_timestamp() else null end,moderation='pending',moderation_revision=null,moderation_actor=null,moderated_at=null,updated_at=clock_timestamp()
 where id=a.id returning id,revision into new_id,new_revision;
 end if;
 insert into kx_palmares_private.audit(award_id,actor,operation,revision) values(new_id,u,p_action,new_revision);
 update kx_palmares_private.requests set award_id=new_id,result_revision=new_revision where id=p_request;
 return jsonb_build_object('id',new_id,'revision',new_revision);
end$$;
-- No moderation endpoint yet. Only a separate, independently reviewed authority workflow
-- may populate approval metadata; no actor can self-approve through mutate. No verified award field.
create function kx_palmares_private.public_rows(p_social uuid,p_year integer default null,p_limit integer default 2) returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(q.item order by q.earned_on desc,q.id),'[]'::jsonb) from (
 select a.id,a.earned_on,jsonb_build_object('id',a.id,'kind',a.kind,'title',a.title,'date',a.earned_on,'discipline',a.discipline,'category',a.category,'source','declared','entity_kind',a.entity_kind,'event_slug',e.slug) item
 from kx_palmares_private.awards a join kx_palmares_private.subject(p_social) s on s.kind=a.entity_kind and s.id=a.entity_id
 left join public.kombax_eventos_publicos e on e.id=a.event_id
 where a.social_id=p_social and a.state='published' and a.publication_consent_at is not null and a.moderation='approved' and a.moderation_revision=a.revision
 and exists(select 1 from kx_palmares_private.config where singleton and public_enabled) and (p_year is null or extract(year from a.earned_on)=p_year)
 and kx_palmares_private.actor(a.entity_kind,a.entity_id,a.actor_id) and kx_palmares_private.event_current(a.entity_kind,a.entity_id,a.event_id)
 order by a.earned_on desc,a.id limit least(50,greatest(1,coalesce(p_limit,2)))) q
$$;
revoke all on all functions in schema kx_palmares_private from public,anon,authenticated,service_role;
commit;

