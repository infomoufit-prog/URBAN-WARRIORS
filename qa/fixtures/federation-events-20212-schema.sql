-- Minimal disposable canonical prerequisites. REVIEW modules are loaded unmodified by the runner.
-- These adapters are never application code or production schema migrations.
create role anon;create role authenticated;create role service_role;
create schema auth;grant usage on schema auth to anon,authenticated,service_role;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.session_id',true),'aal',coalesce(current_setting('request.jwt.claim.aal',true),'aal1'))$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean default false);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.perfiles(id uuid primary key,nombre text,apellidos text);
create table public.clubes(id uuid primary key,activo boolean not null,nombre text not null);
create table public.perfiles_club_publicos(club_id uuid primary key,slug text,nombre_publico text,visible boolean,moderacion_oculta boolean);
create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,workflow_estado text,nombre_publico text,slug text,moderacion_estado text default 'normal',publico boolean default true,fecha_nacimiento_verificada date);
create table public.kombax_social_perfiles(id uuid primary key,sujeto_tipo text,club_id uuid,perfil_directo_id uuid,estado text,visible boolean,nombre_publico text);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,kombax_acceso_estado text,kombax_acceso_modo text,fecha_nacimiento date,actualizado_en timestamptz,email text,notas_internas text,nombre text,apellidos text);
create table public.kombax_federation_club_relationships_v200(id uuid primary key default gen_random_uuid(),federation_profile_id uuid not null,club_id uuid not null,status text,relationship_label text,private_note text not null,requested_by uuid,approved_by uuid,updated_at timestamptz not null default now(),unique(federation_profile_id,club_id));
create table public.kombax_federation_licenses_v200(id uuid primary key,federation_profile_id uuid,club_id uuid,holder_profile_id uuid,holder_club_member_id uuid,holder_direct_profile_id uuid,discipline text,category text,status text,verification_status text,valid_from date,expires_at date,updated_at timestamptz);
create table public.kombax_entitlements(sujeto_tipo text,sujeto_id uuid,capacidad_clave text,activa boolean,inicia_en timestamptz,termina_en timestamptz);
create schema kombax_commercial;create table public.test_plans(subject uuid,plan text);
create function kombax_commercial.active_plan_r64(text,uuid) returns text language sql stable as $$select plan from public.test_plans where subject=$2$$;
create function kombax_commercial.unconsumed_event_publication_entitlement_r64(text,uuid) returns uuid language sql stable as $$select null::uuid$$;
create table public.test_permissions(actor uuid,scope uuid,cap text);
create function public.app_kombax_federation_team_has_capability_v200(uuid,text) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap=$2)$$;
create function public.app_kombax_club_federation_staff_v200(uuid) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap='club.staff')$$;
create function public.app_puede_gestionar_eventos_v033(uuid) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap='club.events')$$;
create function public.app_kombax_eventos_sujeto_puede_organizar_v160(t text,s uuid) returns boolean language sql stable as $$select (t='perfil_directo' and exists(select 1 from public.perfiles_kombax_directos d join public.test_plans p on p.subject=d.id where d.id=s and d.perfil_id=auth.uid() and d.estado='activo' and d.verificacion_estado='verificado' and p.plan='federation')) or (t='club' and public.app_puede_gestionar_eventos_v033(s))$$;
create table public.kombax_eventos_publicos(id uuid primary key,creador_tipo text,creador_perfil_directo_id uuid,tipo text,nombre text,estado text,visibilidad text,publicado_en timestamptz,fecha_inicio timestamptz,fecha_fin timestamptz,creador_club_id uuid,inscripciones_abren_en timestamptz,inscripciones_cierran_en timestamptz);
create table public.kombax_event_visibility_v236(event_id uuid,mode text);
create table public.kombax_event_visibility_clubs_v236(event_id uuid,club_id uuid);
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_event_visibility_v236 where event_id=$1$$;
create schema kx_event_lifecycle_private;create table kx_event_lifecycle_private.actions(event_id uuid primary key,operation text default 'cancel',created_at timestamptz default now());
create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_eventos_publicos e where e.id=$1 and public.app_kombax_eventos_sujeto_puede_organizar_v160(e.creador_tipo,coalesce(e.creador_club_id,e.creador_perfil_directo_id)))$$;
create function kx_event_lifecycle_private.assert_save_actor(e uuid,t text,s uuid) returns void language plpgsql as $$begin if not exists(select 1 from public.kombax_eventos_publicos ev where ev.id=e and ev.creador_tipo=t and coalesce(ev.creador_club_id,ev.creador_perfil_directo_id)=s and public.app_kombax_eventos_sujeto_puede_organizar_v160(t,s)) then raise exception 'FIXTURE_SCOPE_DENIED';end if;end$$;
create table public.eventos_competicion(id uuid primary key,club_id uuid,estado text,ciclo_estado text default 'activo',peso_min numeric,peso_max numeric,autorizacion_requerida boolean,documentacion_requerida text);
create table public.kombax_event_connections_v220(id uuid primary key,internal_event_id uuid,public_event_id uuid,owner_club_id uuid,status text,authorization_status text,authorized_by uuid,authorized_at timestamptz,updated_at timestamptz);
create table public.evento_participantes(id uuid primary key,evento_id uuid,club_id uuid,estado text,externo boolean,socio_id uuid,nombre text,apellidos text,actualizado_en timestamptz,peso numeric,observaciones text,categoria_texto text);
create table public.kombax_evento_entidades(id uuid primary key default gen_random_uuid(),evento_id uuid,rol text,origen text,social_profile_id uuid,puede_gestionar boolean,estado text,orden integer,creado_por uuid,respondido_por uuid,respondido_en timestamptz,actualizado_en timestamptz);
create function public.app_kombax_eventos_social_subject_v160(uuid) returns table(sujeto_tipo text,sujeto_id uuid,perfil_tipo text) language sql stable as $$select s.sujeto_tipo,coalesce(s.club_id,s.perfil_directo_id),coalesce(d.tipo,'club') from public.kombax_social_perfiles s left join public.perfiles_kombax_directos d on d.id=s.perfil_directo_id where s.id=$1 and s.visible and s.estado='activo'$$;
create function public.app_kombax_eventos_puede_actuar_social_v160(uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_social_perfiles sp join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id where sp.id=$1 and d.perfil_id=auth.uid() and sp.estado='activo' and sp.visible) or exists(select 1 from public.kombax_social_perfiles sp where sp.id=$1 and sp.sujeto_tipo='club' and public.app_puede_gestionar_eventos_v033(sp.club_id))$$;
-- Registration canonical table is loaded from the repository's TEST schema separately.
create table public.kombax_evento_combates_publicos(id uuid primary key,evento_id uuid,participante_a_id uuid,participante_b_id uuid,estado text,visible_publico boolean,resultado_estado text default 'pendiente',actualizado_en timestamptz not null default now());
create table public.kombax_fighter_discovery_v221(competitor_profile_id uuid,social_profile_id uuid,discoverable bool,disciplines text[],competition_level text,fight_count_declared int);
create table public.kx_sport_athletes_r280(id uuid,competitor_id uuid,account_id uuid,visible bool);
create table public.kx_sport_licenses_r280(athlete_id uuid,issuer_id uuid,kind text,status text,verified_at timestamptz,valid_from date,valid_until date,discipline text,category text);
create table public.kombax_competition_preparations_v216(id uuid primary key,public_participant_id uuid,internal_participant_id uuid);
create table public.kombax_weight_measurements_v216(id uuid primary key default gen_random_uuid(),preparation_id uuid,weight_kg numeric,measured_at timestamptz,measurement_context text,note text,verification_kind text,recorded_by uuid,verified_by uuid,verified_at timestamptz);
create table public.kombax_event_official_weigh_ins_v218(id uuid primary key default gen_random_uuid(),event_source text,public_event_id uuid,public_participant_id uuid unique,internal_event_id uuid,internal_participant_id uuid unique,preparation_id uuid,measurement_id uuid,weight_kg numeric,weighed_at timestamptz,verified_by uuid,locked_at timestamptz not null default now());
create schema kx_sport_id_private;create table kx_sport_id_private.cards(id uuid,token uuid,account_id uuid,profile_id uuid,role text,state text,expires_at timestamptz);
create function kx_sport_id_private.verify(t uuid) returns jsonb language sql as $$select jsonb_build_object('valid',exists(select 1 from kx_sport_id_private.cards c where c.token=t and c.state='active' and c.expires_at>now()))$$;
create schema kx_club_card_private;create table kx_club_card_private.cards(id uuid,club_id uuid,socio_id uuid,token_digest bytea,active boolean,consent boolean);
create function public.kx_club_card_verify_v1(club uuid,token text) returns jsonb language sql as $$select jsonb_build_object('valid',exists(select 1 from kx_club_card_private.cards where club_id=club and token_digest=sha256(convert_to(token,'UTF8')) and active and consent))$$;
create table public.app_mutation_requests(request_id uuid primary key);
-- Legacy event.save/fight.save transport adapter, deterministic event ID only.
-- No participant insert or approval by the adapter. 20212 registration must write canonical rows itself.
create function public.app_kombax_eventos_mutate_v253(op text,p jsonb,r uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();i uuid;
begin
 if exists(select 1 from public.app_mutation_requests m where m.request_id=r) then raise exception 'FIXTURE_REQUEST_REUSED';end if;
 if op='event.save' then
 if not public.app_kombax_eventos_sujeto_puede_organizar_v160(p->>'sujeto_tipo',(p->>'sujeto_id')::uuid) then raise exception 'FIXTURE_DENIED';end if;
 if nullif(p->>'id','') is not null then
 i:=(p->>'id')::uuid;
 perform kx_event_lifecycle_private.assert_save_actor(i,p->>'sujeto_tipo',(p->>'sujeto_id')::uuid);
 update public.kombax_eventos_publicos set estado=p->>'estado',visibilidad=p->>'visibilidad',publicado_en=case when p->>'estado'='borrador' then null else coalesce(publicado_en,now()) end where id=i;
 if not found then raise exception 'FIXTURE_DENIED';end if;
 else
 if p->>'estado'<>'borrador' then raise exception 'FIXTURE_DENIED';end if;
 i:='00000000-2021-4000-8000-000000000017';
 insert into public.kombax_eventos_publicos(id,creador_tipo,creador_perfil_directo_id,creador_club_id,tipo,nombre,estado,visibilidad,fecha_inicio,fecha_fin,inscripciones_abren_en,inscripciones_cierran_en) values(i,p->>'sujeto_tipo',case when p->>'sujeto_tipo'='perfil_directo' then (p->>'sujeto_id')::uuid end,case when p->>'sujeto_tipo'='club' then (p->>'sujeto_id')::uuid end,p->>'tipo',p->>'nombre',p->>'estado',p->>'visibilidad',(p->>'fecha_inicio')::timestamptz,(p->>'fecha_fin')::timestamptz,(p->>'inscripciones_abren_en')::timestamptz,(p->>'inscripciones_cierran_en')::timestamptz);
 end if;
 elsif op='event.participant.status' then
 i:=(p->>'participant_id')::uuid;
 if not exists(select 1 from public.kombax_evento_participantes_publicos r where r.id=i and public.app_kombax_evento_puede_gestionar_v160(r.evento_id)) or p->>'estado' not in('aceptada','rechazada') then raise exception 'FIXTURE_SCOPE_DENIED';end if;
 update public.kombax_evento_participantes_publicos set estado_inscripcion=p->>'estado',actualizado_en=now() where id=i;
 elsif op='event.fight.save' then
 if not public.app_kombax_evento_puede_gestionar_v160((p->>'evento_id')::uuid) or p->>'estado'<>'propuesto' or (p->>'visible_publico')::boolean then raise exception 'FIXTURE_DENIED';end if;
 i:=gen_random_uuid();
 insert into public.kombax_evento_combates_publicos(id,evento_id,participante_a_id,participante_b_id,estado,visible_publico) values(i,(p->>'evento_id')::uuid,(p->>'participante_a_id')::uuid,(p->>'participante_b_id')::uuid,'propuesto',false);
 else raise exception 'FIXTURE_UNSUPPORTED_%',op;end if;
 insert into public.app_mutation_requests values(r);
 return jsonb_build_object('ok',true,'operation',op,'request_id',r,'data',jsonb_build_object('id',i));
end$$;
-- Existing Owner and professional credential authority fixtures; actual 20212 policy
-- approval still requires exact Owner RPC + separate aal2 session and official acceptance.
create table public.kombax_platform_admins(perfil_id uuid primary key,activo boolean,nivel text);
create function public.app_kombax_es_platform_admin_v055() returns boolean language sql stable as $$select exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner')$$;
create table public.kombax_professional_credentials_v198(id uuid primary key,professional_profile_id uuid,specialty_code text,estado text,verified_at timestamptz,verified_by uuid,expires_on date);
create function public.app_kombax_professional_has_specialty_v198(p uuid,k text) returns boolean language sql stable as $$select exists(select 1 from public.kombax_professional_credentials_v198 c where c.professional_profile_id=p and c.specialty_code=k and c.estado='verificada')$$;
create table public.kombax_professional_credential_acceptances_r118(credential_id uuid,professional_profile_id uuid);
create table public.kombax_professional_credential_evidence_r118(credential_id uuid,professional_profile_id uuid,storage_path text,estado text);
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean default false,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,updated_at timestamptz default now(),owner uuid,owner_id text,unique(bucket_id,name));
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
create function storage.foldername(n text) returns text[] language sql immutable as $$select (regexp_split_to_array(n,'/'))[1:cardinality(regexp_split_to_array(n,'/'))-1]$$;
-- Minimal legacy public reader adapters: final 20212 migration must actually
-- wrap these functions/insert the keyset filter; no manual filtering in test.
alter table public.kombax_eventos_publicos add column slug text not null default 'demo-campeonato-federativo-2027';
alter table public.kombax_event_visibility_v236 add column target_club_id uuid,add column target_federation_social_id uuid;
create function public.app_kombax_event_user_in_organizer_network_v236(uuid) returns boolean language sql stable as $$select false$$;
create function public.app_kombax_social_usuario_pertenece_club_v083(uuid) returns boolean language sql stable as $$select exists(select 1 from public.miembros_club where club_id=$1 and perfil_id=auth.uid() and activo)$$;
create function public.app_kombax_social_usuario_afiliado_federacion_v083(uuid,boolean) returns boolean language sql stable as $$select false$$;
create function public.app_kombax_event_user_invited_v236(uuid) returns boolean language sql stable as $$select false$$;
create function public.app_kombax_evento_bundle_v253(e uuid,v uuid) returns jsonb language sql stable security definer as $$select jsonb_build_object('id',id,'name',nombre,'state',estado) from public.kombax_eventos_publicos where id=e and (visibilidad='publico' or public.app_kombax_evento_puede_gestionar_v160(e))$$;
create function public.app_kombax_evento_slug_v253(s text) returns jsonb language sql stable security definer as $$select jsonb_build_object('id',id,'name',nombre) from public.kombax_eventos_publicos where slug=lower(btrim(s)) and visibilidad='publico'$$;
create function public.app_kombax_eventos_publicos_page_v191(text,text,text,text,integer,text,uuid,integer) returns jsonb language sql stable security definer as $$select jsonb_build_object('items',coalesce(jsonb_agg(x),'[]')) from (select e.id from public.kombax_eventos_publicos e where e.visibilidad='publico' and e.estado<>'borrador' order by e.id limit $8) x$$;
grant execute on function public.app_kombax_evento_bundle_v253(uuid,uuid),public.app_kombax_evento_slug_v253(text),public.app_kombax_eventos_publicos_page_v191(text,text,text,text,integer,text,uuid,integer) to anon,authenticated;
create table public.kombax_evento_media(evento_id uuid,storage_bucket text,storage_path text,media_presentation jsonb);
insert into storage.buckets values('kombax-events-media','kombax-events-media',false,null,null);
-- Historical signed-media policy double, restrictive guard from actual overlay adds
-- source validity checks. Test object names are synthetic and never real files.
create policy fixture_media_base_read on storage.objects for select to authenticated using(bucket_id='kombax-events-media');
