-- REVIEW only; after event exact actor guards, before federation coord overlay.
begin;
create schema if not exists kx_event_model_private;
revoke all on schema kx_event_model_private from public,anon,authenticated;
create table if not exists kx_event_model_private.settings(
 event_id uuid primary key references public.kombax_eventos_publicos(id) on delete cascade,
 organizer_type text not null check(organizer_type in ('club','perfil_directo')),
 organizer_id uuid not null,
 event_class text not null check(event_class in ('open','federated')),
 audience text not null check(audience in ('public','selected_clubs')),
 revision int not null default 1 check(revision>0)
);
alter table kx_event_model_private.settings enable row level security;
revoke all on kx_event_model_private.settings from public,anon,authenticated;
create table if not exists kx_event_model_private.config(id boolean primary key default true check(id),enabled boolean not null default false);
alter table kx_event_model_private.config enable row level security;
revoke all on kx_event_model_private.config from public,anon,authenticated;
insert into kx_event_model_private.config(id,enabled) values(true,false) on conflict do nothing;
create table if not exists kx_event_model_private.requests(
 request_key uuid primary key, actor uuid not null, subject_type text not null, subject_id uuid not null,
 payload_digest text not null, event_id uuid not null -- opaque receipt survives a later authorized purge
);
alter table kx_event_model_private.requests enable row level security;
revoke all on kx_event_model_private.requests from public,anon,authenticated;
create or replace function kx_event_model_private.assert_actor(p_type text,p_subject uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now()) for share;
 if not found then raise exception 'EVENT_AUTH_INACTIVE';end if;
 if p_subject is null or p_type not in ('club','perfil_directo') then raise exception 'EVENTS_ORGANIZE_ENTITLEMENT_REQUIRED';end if;
 if p_type='club' then
   perform 1 from public.clubes c where c.id=p_subject and c.activo for share;
   if not found then raise exception 'EVENTS_ORGANIZE_ENTITLEMENT_REQUIRED';end if;
   perform 1 from public.miembros_club m where m.club_id=p_subject and m.perfil_id=auth.uid() and m.activo and (m.rol::text in ('direccion','secretaria','comunicacion') or coalesce(m.coordinacion,false)) for share;
   if not found then raise exception 'EVENTS_ORGANIZE_ENTITLEMENT_REQUIRED';end if;
 else
   perform 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.perfil_id=auth.uid() and d.estado='activo' and d.verificacion_estado='verificado' and d.moderacion_estado='normal' and d.workflow_estado in ('verified','limited') for share;
   if not found then raise exception 'EVENTS_ORGANIZE_ENTITLEMENT_REQUIRED';end if;
 end if;
 if not coalesce(public.app_kombax_eventos_sujeto_puede_organizar_v160(p_type,p_subject),false) then raise exception 'EVENTS_ORGANIZE_ENTITLEMENT_REQUIRED';end if;
end $$;
revoke all on function kx_event_model_private.assert_actor(text,uuid) from public,anon,authenticated;
-- Internal creation still uses app_mutate + app_puede_gestionar_eventos_v033.
-- A dormant/inactive club must not create even through the historical RPC.
create or replace function kx_event_model_private.internal_active_club()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.clubes c where c.id=NEW.club_id and c.activo for share;
 if not found then raise exception 'EVENT_CLUB_INACTIVE';end if;
 return NEW;
end $$;
revoke all on function kx_event_model_private.internal_active_club() from public,anon,authenticated;
drop trigger if exists kx_event_model_internal_active_club on public.eventos_competicion;
create trigger kx_event_model_internal_active_club before insert on public.eventos_competicion for each row execute function kx_event_model_private.internal_active_club();
create or replace function public.app_kx_event_model_v1(p_event_id uuid,p_subject_type text,p_subject_id uuid,p_action text,p_payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); ev public.kombax_eventos_publicos%rowtype;
 cfg kx_event_model_private.settings%rowtype; req kx_event_model_private.requests%rowtype;
 key_id uuid; cls text; audience_mode text; details jsonb; result jsonb;
begin
 perform kx_event_model_private.assert_actor(p_subject_type,p_subject_id);
 if p_action='create' then
   if not exists(select 1 from kx_event_model_private.config c where c.id and c.enabled) then raise exception 'EVENT_MODEL_NOT_ENABLED';end if;
   if p_event_id is not null or jsonb_typeof(p_payload)<>'object' then raise exception 'EVENT_MODEL_INVALID';end if;
   key_id:=(p_payload->>'request_key')::uuid; cls:=p_payload->>'event_class'; audience_mode:=p_payload->>'audience'; details:=p_payload->'details';
   if key_id is null or cls is null or cls not in ('open','federated') or audience_mode is null or audience_mode not in ('public','selected_clubs') or jsonb_typeof(details) is distinct from 'object' or octet_length(details::text)>40000 then raise exception 'EVENT_MODEL_INVALID';end if;
   if exists(select 1 from jsonb_object_keys(details) k where k not in ('nombre','tipo','resumen','descripcion','fecha_inicio','fecha_fin','lugar_nombre','direccion','codigo_postal','municipio','provincia','pais','mapa_url','acceso_info','aforo','inscripciones_abren_en','inscripciones_cierran_en','inscripcion_precio_desde','inscripcion_url','inscripciones_info','tickets_abren_en','tickets_cierran_en','ticket_precio_desde','tickets_proveedor','tickets_url','entradas_info','streaming_url','web_oficial_url','tema_visual','cartel_url','banner_url','cartel_focus_x','cartel_focus_y','banner_focus_x','banner_focus_y')) then raise exception 'EVENT_MODEL_INVALID';end if;
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(key_id::text,0));
   perform kx_event_model_private.assert_actor(p_subject_type,p_subject_id);
   select * into req from kx_event_model_private.requests r where r.request_key=key_id;
   if found then
      if req.actor<>uid or req.subject_type<>p_subject_type or req.subject_id<>p_subject_id or req.payload_digest<>encode(sha256(convert_to(p_payload::text,'UTF8')),'hex') then raise exception 'EVENT_MODEL_REQUEST_REUSED';end if;
      p_event_id:=req.event_id;
   else
      if exists(select 1 from public.app_mutation_requests m where m.request_id=key_id) then raise exception 'EVENT_MODEL_REQUEST_REUSED';end if;
      -- Existing event.save canonical insertion and permission checks, no duplicate record.
      result:=public.app_kombax_eventos_mutate_v253('event.save',details||jsonb_build_object('id',null,'sujeto_tipo',p_subject_type,'sujeto_id',p_subject_id,'workspace_club_id',case when p_subject_type='club' then p_subject_id end,'estado','borrador','visibilidad','invitacion'),key_id);
      if result->>'ok' is distinct from 'true' or result->>'operation' is distinct from 'event.save' or result->>'request_id' is distinct from key_id::text then raise exception 'EVENT_MODEL_SAVE_UNVERIFIED';end if;
      p_event_id:=(result#>>'{data,id}')::uuid;
      select * into ev from public.kombax_eventos_publicos e where e.id=p_event_id for update;
      if not found or ev.creador_tipo<>p_subject_type or (case when p_subject_type='club' then ev.creador_club_id else ev.creador_perfil_directo_id end) is distinct from p_subject_id or ev.estado<>'borrador' or ev.visibilidad<>'invitacion' or ev.publicado_en is not null then raise exception 'EVENT_MODEL_SAVE_UNVERIFIED';end if;
      insert into kx_event_model_private.settings(event_id,organizer_type,organizer_id,event_class,audience) values(p_event_id,p_subject_type,p_subject_id,cls,audience_mode);
      insert into kx_event_model_private.requests(request_key,actor,subject_type,subject_id,payload_digest,event_id) values(key_id,uid,p_subject_type,p_subject_id,encode(sha256(convert_to(p_payload::text,'UTF8')),'hex'),p_event_id);
   end if;
 elsif p_action is distinct from 'state' or p_event_id is null then raise exception 'EVENT_MODEL_INVALID';end if;
 select * into ev from public.kombax_eventos_publicos e where e.id=p_event_id;
 if not found or ev.creador_tipo<>p_subject_type or (case when p_subject_type='club' then ev.creador_club_id else ev.creador_perfil_directo_id end) is distinct from p_subject_id or not public.app_kombax_evento_puede_gestionar_v160(p_event_id) then raise exception 'EVENT_WORKSPACE_SUBJECT_MISMATCH';end if;
 select * into cfg from kx_event_model_private.settings s where s.event_id=p_event_id and s.organizer_type=p_subject_type and s.organizer_id=p_subject_id;
 return jsonb_build_object('event_id',p_event_id,'organizer_type',p_subject_type,'organizer_id',p_subject_id,'event_class',cfg.event_class,'audience',cfg.audience,'revision',cfg.revision,'estado',ev.estado,'visibilidad',ev.visibilidad,'request_key',key_id);
end $$;
revoke all on function public.app_kx_event_model_v1(uuid,text,uuid,text,jsonb) from public,anon;
grant execute on function public.app_kx_event_model_v1(uuid,text,uuid,text,jsonb) to authenticated;
-- A selected-clubs draft may be narrowed further (invitation), but cannot
-- be widened to a public/global audience through a legacy editor/API.
create or replace function kx_event_model_private.guard_open_audience()
returns trigger language plpgsql security definer set search_path='' as $$
declare m kx_event_model_private.settings%rowtype; actual_mode text;
begin
 if NEW.estado in ('borrador','cancelado') then return NEW;end if;
 select * into m from kx_event_model_private.settings where event_id=NEW.id;
 if m.event_class='open' and m.audience='selected_clubs' then
   select v.mode into actual_mode from public.kombax_event_visibility_v236 v where v.event_id=NEW.id;
   if NEW.visibilidad<>'invitacion' or coalesce(actual_mode,'invitation') not in ('selected_clubs','invitation') then raise exception 'EVENT_MODEL_AUDIENCE_REQUIRED';end if;
   if OLD.estado='borrador' and (actual_mode is distinct from 'selected_clubs' or not exists(select 1 from public.kombax_event_visibility_clubs_v236 c where c.event_id=NEW.id)) then raise exception 'EVENT_MODEL_AUDIENCE_REQUIRED';end if;
 end if;
 return NEW;
end $$;
revoke all on function kx_event_model_private.guard_open_audience() from public,anon,authenticated;
drop trigger if exists kx_event_model_open_audience on public.kombax_eventos_publicos;
create trigger kx_event_model_open_audience before update of estado,visibilidad on public.kombax_eventos_publicos for each row execute function kx_event_model_private.guard_open_audience();
commit;
