-- Review only. Explicit federation decisions about one canonical Events bout.
begin;
create schema kx_fed_bout_private;
revoke all on schema kx_fed_bout_private from public,anon,authenticated,service_role;
create table kx_fed_bout_private.config(singleton boolean primary key check(singleton), enabled boolean not null default false);
insert into kx_fed_bout_private.config values(true,false);
create table kx_fed_bout_private.decisions(
 id uuid primary key default gen_random_uuid(), federation_id uuid not null, athlete_id uuid not null,
 declared_id uuid not null, fight_id uuid not null, digest text not null,
 actor_id uuid not null, version bigint not null check(version>0), status text not null check(status in ('verified','revoked','stale')),
 decided_at timestamptz not null default clock_timestamp(),unique(athlete_id,fight_id),unique(declared_id)
);
create table kx_fed_bout_private.audit(id bigint generated always as identity primary key,decision_id uuid not null references kx_fed_bout_private.decisions(id), actor_id uuid, version bigint not null, status text not null, digest text not null, at timestamptz not null default clock_timestamp(),unique(decision_id,version));
alter table kx_fed_bout_private.config enable row level security;
alter table kx_fed_bout_private.decisions enable row level security;
alter table kx_fed_bout_private.audit enable row level security;
revoke all on all tables in schema kx_fed_bout_private from public,anon,authenticated,service_role;
create function kx_fed_bout_private.enabled() returns boolean language sql stable set search_path='' as $$select exists(select 1 from kx_fed_bout_private.config where singleton and enabled) and kx_sport_record_private.enabled()$$;
create function kx_fed_bout_private.source(p_fed uuid,p_athlete uuid,p_declared uuid,p_fight uuid) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('event',e.id,'fight',m.id,'athlete',a.id,'declared',b.id,'participant',r.id,'opponent_registration',o.id,'winner',m.ganador_participante_id,'date',b.bout_date,'event_name',b.event_name,'discipline',b.discipline,'outcome',b.outcome,'opponent',b.opponent_athlete_id,'official_at',m.resultado_publicado_en,'result',m.resultado,'method',m.metodo_resultado)
 from public.kx_sport_bouts_r280 b join public.kx_sport_athletes_r280 a on a.id=b.athlete_id
 join public.kombax_evento_combates_publicos m on m.id=p_fight
 join public.kombax_eventos_publicos e on e.id=m.evento_id
 join public.kombax_evento_participantes_publicos r on r.evento_id=e.id and r.id in(m.participante_a_id,m.participante_b_id)
 join public.kombax_evento_participantes_publicos o on o.evento_id=e.id and o.id in(m.participante_a_id,m.participante_b_id) and o.id<>r.id
 join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id and sp.perfil_directo_id=a.competitor_id
 join public.perfiles_kombax_directos f on f.id=p_fed
 where b.id=p_declared and a.id=p_athlete and kx_sport_record_private.adult_card(a.id,a.account_id)
 and e.creador_tipo='perfil_directo' and e.creador_perfil_directo_id=p_fed and kx_fed_directory_private.authority(p_fed,f.perfil_id)
 and r.origen='kombax' and r.estado_inscripcion='aceptada' and o.estado_inscripcion='aceptada'
 and not exists(select 1 from public.kombax_social_perfiles so where so.id=o.competidor_social_profile_id and so.perfil_directo_id=a.competitor_id)
 and m.estado='finalizado' and m.resultado_estado='oficial' and m.resultado_publicado_en is not null
 and m.ganador_participante_id in (r.id,o.id)
 and b.outcome=case when m.ganador_participante_id=r.id then 'win' else 'loss' end
 and b.bout_date=(coalesce(m.hora_programada,e.fecha_inicio) at time zone 'Europe/Madrid')::date and b.event_name=e.nombre
 and b.discipline=m.disciplina and b.discipline=r.disciplina and b.discipline=o.disciplina
 and (b.opponent_athlete_id is not null or (select count(*) from public.kombax_evento_combates_publicos mx where mx.evento_id=e.id and r.id in(mx.participante_a_id,mx.participante_b_id) and mx.estado='finalizado' and mx.resultado_estado='oficial' and mx.ganador_participante_id is not null and mx.disciplina=m.disciplina and (coalesce(mx.hora_programada,e.fecha_inicio) at time zone 'Europe/Madrid')::date=b.bout_date and case when mx.ganador_participante_id=r.id then 'win' else 'loss' end=b.outcome)=1)
 and (b.opponent_athlete_id is null or exists(select 1 from public.kx_sport_athletes_r280 ao join public.kombax_social_perfiles so on so.perfil_directo_id=ao.competitor_id where ao.id=b.opponent_athlete_id and so.id=o.competidor_social_profile_id))
$$;
create function kx_fed_bout_private.hash(p_source jsonb) returns text language sql immutable set search_path='' as $$select encode(sha256(convert_to(p_source::text,'UTF8')),'hex')$$;
create function kx_fed_bout_private.current(p_id uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_fed_bout_private.decisions d where d.id=p_id and d.status='verified' and kx_fed_bout_private.enabled() and d.digest=kx_fed_bout_private.hash(kx_fed_bout_private.source(d.federation_id,d.athlete_id,d.declared_id,d.fight_id)))
$$;
-- Call only on actual backend source mutation. Retain revision/history, never reanimate a stale decision.
create function kx_fed_bout_private.invalidate() returns trigger language plpgsql security definer set search_path='' as $$
begin
 with changed as(update kx_fed_bout_private.decisions d set status='stale', version=version+1 where d.status='verified' and d.digest is distinct from kx_fed_bout_private.hash(kx_fed_bout_private.source(d.federation_id,d.athlete_id,d.declared_id,d.fight_id)) returning d.*)
 insert into kx_fed_bout_private.audit(decision_id,actor_id,version,status,digest) select id,auth.uid(),version,status,digest from changed;
 return null;
end$$;
create trigger federation_verify_declared_change after update or delete on public.kx_sport_bouts_r280 for each statement execute function kx_fed_bout_private.invalidate();
create trigger federation_verify_fight_change after update or delete on public.kombax_evento_combates_publicos for each statement execute function kx_fed_bout_private.invalidate();
create trigger federation_verify_event_change after update or delete on public.kombax_eventos_publicos for each statement execute function kx_fed_bout_private.invalidate();
create trigger federation_verify_registration_change after update or delete on public.kombax_evento_participantes_publicos for each statement execute function kx_fed_bout_private.invalidate();
create trigger federation_verify_athlete_change after update or delete on public.kx_sport_athletes_r280 for each statement execute function kx_fed_bout_private.invalidate();
create trigger federation_verify_identity_change after update or delete on public.perfiles_kombax_directos for each statement execute function kx_fed_bout_private.invalidate();
create trigger federation_verify_social_change after update or delete on public.kombax_social_perfiles for each statement execute function kx_fed_bout_private.invalidate();
create function public.kx_federation_bout_decide_20239(p_fed uuid,p_athlete uuid,p_declared uuid,p_fight uuid,p_expected bigint,p_action text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; d kx_fed_bout_private.decisions; h text;
begin
 if not kx_fed_bout_private.enabled() or not kx_event_publication_private.session_live() or not kx_fed_directory_private.authority(p_fed,auth.uid()) or p_confirm is distinct from true or p_action is null or p_action not in('verify','revoke') or p_expected is null or p_expected<0 then raise exception 'FED_BOUT_SCOPE_REQUIRED';end if;
 -- Lock canonical rows in the same transaction. A later source edit invalidates the decision.
 perform 1 from public.kx_sport_bouts_r280 where id=p_declared for share;
 perform 1 from public.kombax_evento_combates_publicos where id=p_fight for share;
 select * into d from kx_fed_bout_private.decisions where athlete_id=p_athlete and fight_id=p_fight for update;
 if found and (d.federation_id<>p_fed or d.declared_id<>p_declared or d.version<>p_expected) then raise exception 'FED_BOUT_REVISION_REQUIRED';end if;
 if not found and p_expected<>0 then raise exception 'FED_BOUT_REVISION_REQUIRED';end if;
 if p_action='verify' then
 if not exists(select 1 from public.kombax_evento_combates_publicos m where m.id=p_fight and public.app_kombax_evento_puede_gestionar_v160(m.evento_id)) then raise exception 'FED_BOUT_SCOPE_REQUIRED';end if;
 perform 1 from public.kombax_eventos_publicos e join public.kombax_evento_combates_publicos m on m.evento_id=e.id where m.id=p_fight for share of e;
 perform 1 from public.kombax_evento_participantes_publicos r join public.kombax_evento_combates_publicos m on r.id in(m.participante_a_id,m.participante_b_id) where m.id=p_fight order by r.id for share of r;
 perform 1 from public.kombax_social_perfiles sp join public.kombax_evento_participantes_publicos r on r.competidor_social_profile_id=sp.id join public.kombax_evento_combates_publicos m on r.id in(m.participante_a_id,m.participante_b_id) where m.id=p_fight order by sp.id for share of sp;
 perform 1 from public.kx_sport_athletes_r280 where id=p_athlete for share;
 perform 1 from public.perfiles_kombax_directos where id=p_fed for share;
 if not kx_fed_directory_private.authority(p_fed,auth.uid()) then raise exception 'FED_BOUT_SCOPE_REQUIRED';end if;
 s:=kx_fed_bout_private.source(p_fed,p_athlete,p_declared,p_fight); if s is null then raise exception 'FED_BOUT_SOURCE_MISMATCH';end if; h:=kx_fed_bout_private.hash(s);
 if d.id is null then insert into kx_fed_bout_private.decisions(federation_id,athlete_id,declared_id,fight_id,digest,actor_id,version,status) values(p_fed,p_athlete,p_declared,p_fight,h,auth.uid(),1,'verified') returning * into d;
 else update kx_fed_bout_private.decisions set digest=h,actor_id=auth.uid(),version=version+1,status='verified',decided_at=clock_timestamp() where id=d.id returning * into d; end if;
 else
 if d.id is null or d.status='revoked' then raise exception 'FED_BOUT_REVISION_REQUIRED';end if;
 update kx_fed_bout_private.decisions set actor_id=auth.uid(),version=version+1,status='revoked',decided_at=clock_timestamp() where id=d.id returning * into d;
 end if;
 insert into kx_fed_bout_private.audit(decision_id,actor_id,version,status,digest) values(d.id,auth.uid(),d.version,d.status,d.digest);
 return jsonb_build_object('id',d.id,'version',d.version,'status',d.status);
end$$;
create function public.kx_federation_bout_candidates_20239(p_fed uuid,p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_fed_bout_private.enabled() or not kx_event_publication_private.session_live() or not kx_fed_directory_private.authority(p_fed,auth.uid()) then raise exception 'FED_BOUT_SCOPE_REQUIRED';end if;
 return coalesce((select jsonb_agg(q) from (select d.id as decision,coalesce(d.version,0) as version,coalesce(d.status,'declared') as status, b.id as declared, m.id as fight,b.athlete_id as athlete,b.bout_date as date,b.discipline,b.outcome from public.kombax_evento_combates_publicos m join public.kombax_eventos_publicos e on e.id=m.evento_id and e.creador_perfil_directo_id=p_fed and e.creador_tipo='perfil_directo' join public.kombax_evento_participantes_publicos r on r.id in(m.participante_a_id,m.participante_b_id) and r.evento_id=e.id join public.kombax_social_perfiles sp on sp.id=r.competidor_social_profile_id join public.kx_sport_athletes_r280 a on a.competitor_id=sp.perfil_directo_id join public.kx_sport_bouts_r280 b on b.athlete_id=a.id left join kx_fed_bout_private.decisions d on d.declared_id=b.id and d.fight_id=m.id
 where e.id=p_event and public.app_kombax_evento_puede_gestionar_v160(e.id) and kx_fed_bout_private.source(p_fed,a.id,b.id,m.id) is not null order by b.bout_date,m.id,b.id limit 100) q),'[]'::jsonb);
end$$;
create function public.kx_sport_verified_bouts_20239(p_athlete uuid,p_kind text,p_context uuid,p_scope uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_fed_bout_private.enabled() or not kx_sport_record_private.allowed(p_athlete,p_kind,p_context,p_scope) then raise exception 'FED_BOUT_SCOPE_REQUIRED';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('declared',d.declared_id,'issuer',f.nombre_publico,'status','verified','at',d.decided_at) order by d.decided_at desc) from kx_fed_bout_private.decisions d join public.perfiles_kombax_directos f on f.id=d.federation_id where d.athlete_id=p_athlete and kx_fed_bout_private.current(d.id)),'[]'::jsonb);
end$$;
revoke all on all functions in schema kx_fed_bout_private from public,anon,authenticated,service_role;
revoke all on function public.kx_federation_bout_decide_20239(uuid,uuid,uuid,uuid,bigint,text,boolean),public.kx_federation_bout_candidates_20239(uuid,uuid),public.kx_sport_verified_bouts_20239(uuid,text,uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_federation_bout_decide_20239(uuid,uuid,uuid,uuid,bigint,text,boolean),public.kx_federation_bout_candidates_20239(uuid,uuid),public.kx_sport_verified_bouts_20239(uuid,text,uuid,uuid) to authenticated;
-- Only augment exact rows already disclosed by the canonical anonymous projection.
create function public.kx_directory_verified_history_20239(p_slug text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare card jsonb; aid uuid; result jsonb;
begin
 if not kx_fed_bout_private.enabled() or p_slug is null or length(p_slug)<>35 or p_slug !~ '^kx-[a-f0-9]{32}$' then return '[]'::jsonb;end if;
 card:=public.kx_directory_profile_v2(p_slug)->'full_card';
 if card->>'history_visible' is distinct from 'true' or jsonb_typeof(card->'history') is distinct from 'array' or card->>'fights' is null then return '[]'::jsonb;end if;
 select case when count(*)=1 then min(a.id::text)::uuid end into aid from kx_directory.self_publication_v1 l join public.kx_sport_athletes_r280 a on a.account_id=l.account_id and a.competitor_id=l.competitor_id where l.slug=p_slug and kx_sport_record_private.adult_card(a.id,a.account_id);
 if aid is null then return '[]'::jsonb;end if;
 select coalesce(jsonb_agg(jsonb_build_object('date',b.bout_date,'event',b.event_name,'discipline',b.discipline,'outcome',b.outcome,'issuer',f.nombre_publico,'source','federation_verified')),'[]'::jsonb) into result
 from public.kx_sport_bouts_r280 b join kx_fed_bout_private.decisions d on d.declared_id=b.id and d.athlete_id=b.athlete_id join public.perfiles_kombax_directos f on f.id=d.federation_id
 where b.athlete_id=aid and kx_fed_bout_private.current(d.id)
 and (select count(*) from jsonb_array_elements(card->'history') x where x->>'date'=b.bout_date::text and x->>'event'=b.event_name and x->>'discipline'=b.discipline and x->>'outcome'=b.outcome)=1
 and (select count(*) from public.kx_sport_bouts_r280 b2 where b2.athlete_id=aid and b2.bout_date=b.bout_date and b2.event_name=b.event_name and b2.discipline=b.discipline and b2.outcome=b.outcome)=1;
 return result;
end$$;
revoke all on function public.kx_directory_verified_history_20239(text) from public,anon,authenticated,service_role;
grant execute on function public.kx_directory_verified_history_20239(text) to anon,authenticated;
-- In-app viewer: stronger intersection of the existing authenticated card
-- and canonical publicly authorized history. Does not expose a private slug.
create function public.kx_sport_card_verified_history_20239(p_athlete uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare card jsonb; slug_value text; marks jsonb;
begin
 if not kx_fed_bout_private.enabled() or not kx_event_publication_private.session_live() then return '[]'::jsonb;end if;
 card:=public.kx_sport_card_extensions_r280(p_athlete);
 if card->>'id' is distinct from p_athlete::text or card->>'history_visible' is distinct from 'true' or jsonb_typeof(card->'history') is distinct from 'array' or card->>'fights' is null then return '[]'::jsonb;end if;
 select case when count(*)=1 then min(l.slug) end into slug_value from kx_directory.self_publication_v1 l join public.kx_sport_athletes_r280 a on a.account_id=l.account_id and a.competitor_id=l.competitor_id where a.id=p_athlete and kx_sport_record_private.adult_card(a.id,a.account_id);
 if slug_value is null then return '[]'::jsonb;end if;
 marks:=public.kx_directory_verified_history_20239(slug_value);
 return coalesce((select jsonb_agg(m) from jsonb_array_elements(marks) m where (select count(*) from jsonb_array_elements(card->'history') h where h->>'date'=m->>'date' and h->>'event'=m->>'event' and h->>'discipline'=m->>'discipline' and h->>'outcome'=m->>'outcome')=1),'[]'::jsonb);
end$$;
revoke all on function public.kx_sport_card_verified_history_20239(uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_sport_card_verified_history_20239(uuid) to authenticated;
commit;
