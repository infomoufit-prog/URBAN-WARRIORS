-- REVIEW ONLY: exact public linked album association; no live execution.
-- No generic album/cover publication inferred from athlete status. Already issued
-- URLs remain valid until expiry and unrelated generic photos cannot be identified.
begin;
set local lock_timeout='3s';
select pg_advisory_xact_lock(hashtextextended('kx-event-public-linked-media-visibility-20256',0));
do $guard$
declare r record;p record;
begin
 if to_regprocedure('kx_event_publication_private.media_assoc_public_20256(uuid,uuid,uuid,text,uuid)') is not null or to_regprocedure('kx_event_publication_private.media_link_manager_20256(uuid)') is not null or to_regprocedure('kx_event_publication_private.media_path_visible_20256(text,boolean)') is not null or to_regprocedure('kx_event_publication_private.media_row_paths_20256(text,text,jsonb,boolean)') is not null then raise exception 'EVENT_MEDIA_REVIEW_INSTALL_COLLISION';end if;
 if not exists(select 1 from pg_attribute where attrelid='public.kombax_evento_media'::regclass and attname='source_kind' and atttypid='text'::regtype and not attisdropped) or not exists(select 1 from pg_attribute where attrelid='public.kombax_evento_media'::regclass and attname='source_id' and atttypid='uuid'::regtype and not attisdropped) then raise exception 'EVENT_MEDIA_REFERENCE_COLUMNS_DRIFT';end if;
 for r in select * from (values
('public.app_kombax_evento_media_v165_20212_base(uuid)','73f19833f6477ea1613c28bbc288ba95','{postgres=X/postgres}'),
('public.app_kombax_evento_media_v175_20212_base(uuid,uuid)','049daa904d78c973e8f4b350c1cf41f4','{postgres=X/postgres}'),
('public.app_kombax_evento_media_asset_v165_20212_base(uuid)','d5115c9642d1d4e15d9126bd79b9db05','{postgres=X/postgres,service_role=X/postgres}'),
('public.app_kombax_evento_media_asset_v251_20212_base(uuid,text)','d9c8746ee4438615a29aa93c5f7621fc','{postgres=X/postgres,service_role=X/postgres}'),
('public.app_kombax_evento_media_asset_v252(uuid,text)','6ab75a1f4dcfdc1454e50f5211cbea1b','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
('public.app_kombax_evento_media_asset_v253_20212_base(uuid,text)','1b495723c43f716dc6437a1675269272','{postgres=X/postgres}'),
('public.app_kombax_evento_media_public_path_v165_20212_base(text)','22fd19c148a1a8ec4d0af5264014dd57','{postgres=X/postgres}'),
('public.app_kx_event_fed_storage_guard_v1(text,boolean)','d153ccba91135a1fd64bb9a073218062','{postgres=X/postgres,authenticated=X/postgres}')
 ) x(signature,expected_hash,expected_acl) loop
 select oid,md5(pg_get_functiondef(oid)) as body_hash,proacl::text acl,pg_get_userbyid(proowner) owner,prosecdef into p from pg_proc where oid=to_regprocedure(r.signature);
 if not found or p.body_hash is distinct from r.expected_hash or p.acl is distinct from r.expected_acl or p.owner<>'postgres' or not p.prosecdef then raise exception 'EVENT_MEDIA_LINK_VISIBILITY_SOURCE_DRIFT: %',r.signature;end if;
 end loop;
end $guard$;
-- Public association is exact to the event, never infer approval from another event.
-- Generic independently published album entries (no association) keep their old route.
create function kx_event_publication_private.media_assoc_public_20256(e uuid,f uuid,p uuid,k text,src uuid) returns boolean language sql stable set search_path='' as $f$
 select
 (f is null or exists(select 1 from public.kombax_evento_combates_publicos b
 join public.kombax_evento_participantes_publicos a on a.id=b.participante_a_id and a.evento_id=e
 join public.kombax_evento_participantes_publicos z on z.id=b.participante_b_id and z.evento_id=e
 where b.id=f and b.evento_id=e and b.visible_publico is true and b.estado<>'cancelado'
 and a.estado_inscripcion='aceptada' and a.visible_publico is true and z.estado_inscripcion='aceptada' and z.visible_publico is true
 and (p is null or p=a.competidor_social_profile_id or p=z.competidor_social_profile_id)))
 and (k is distinct from 'participant' or exists(select 1 from public.kombax_evento_participantes_publicos r where r.id=src and r.evento_id=e and r.estado_inscripcion='aceptada' and r.visible_publico is true))
 and (p is null or (
 exists(select 1 from public.kombax_evento_participantes_publicos r where r.evento_id=e and r.competidor_social_profile_id=p and r.estado_inscripcion='aceptada' and r.visible_publico is true)
 and not exists(select 1 from public.kombax_evento_participantes_publicos r where r.evento_id=e and r.competidor_social_profile_id=p and (r.estado_inscripcion is distinct from 'aceptada' or r.visible_publico is distinct from true))))
$f$;
create function kx_event_publication_private.media_link_manager_20256(e uuid) returns boolean language sql stable set search_path='' as $f$
 select coalesce(auth.uid() is not null and kx_event_publication_private.session_live() and public.app_kombax_evento_puede_gestionar_v160(e),false)
$f$;
-- A file with multiple references takes the stricter path; include both legacy
-- thumbnail naming and contemporary thumb fields. No content/face inference.
create function kx_event_publication_private.media_path_visible_20256(n text,allow_manage boolean) returns boolean language sql stable set search_path='' as $f$
 select not exists(select 1 from public.kombax_evento_media m where n is not null and n<>''
 and ((m.storage_bucket='kombax-events-media' and m.storage_path=n)
 or (m.media_presentation->>'cover_storage_bucket'='kombax-events-media' and m.media_presentation->>'cover_storage_path'=n)
 or (m.media_presentation->>'thumb_storage_bucket'='kombax-events-media' and m.media_presentation->>'thumb_storage_path'=n)
 or (m.media_presentation->>'thumbnail_storage_bucket'='kombax-events-media' and m.media_presentation->>'thumbnail_storage_path'=n))
 and not (kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id)
 or (allow_manage is true and kx_event_publication_private.media_link_manager_20256(m.evento_id))))
$f$;
create function kx_event_publication_private.media_row_paths_20256(b text,n text,j jsonb,allow_manage boolean) returns boolean language sql stable set search_path='' as $f$
 select kx_event_publication_private.media_path_visible_20256(case when b='kombax-events-media' then n end,allow_manage)
 and kx_event_publication_private.media_path_visible_20256(case when j->>'cover_storage_bucket'='kombax-events-media' then j->>'cover_storage_path' end,allow_manage)
 and kx_event_publication_private.media_path_visible_20256(case when j->>'thumb_storage_bucket'='kombax-events-media' then j->>'thumb_storage_path' end,allow_manage)
 and kx_event_publication_private.media_path_visible_20256(case when j->>'thumbnail_storage_bucket'='kombax-events-media' then j->>'thumbnail_storage_path' end,allow_manage)
$f$;
revoke all on function kx_event_publication_private.media_assoc_public_20256(uuid,uuid,uuid,text,uuid),kx_event_publication_private.media_link_manager_20256(uuid),kx_event_publication_private.media_path_visible_20256(text,boolean),kx_event_publication_private.media_row_paths_20256(text,text,jsonb,boolean) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_v165_20212_base(p_evento_id uuid)
 RETURNS TABLE(id uuid, evento_id uuid, combate_id uuid, competidor_social_profile_id uuid, tipo text, storage_bucket text, storage_path text, external_url text, mime_type text, titulo text, descripcion text, estado text, destacado boolean, allow_download boolean, orden smallint, expires_at timestamp with time zone, creado_en timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_manage boolean:=false;v_public boolean:=false;
begin
 if auth.uid() is not null then v_manage:=public.app_kombax_evento_puede_gestionar_v160(p_evento_id); end if;
 select exists(select 1 from public.kombax_eventos_publicos e where e.id=p_evento_id and e.visibilidad='publico' and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')) into v_public;
 if not v_manage and not v_public then return; end if;
 return query select m.id,m.evento_id,m.combate_id,m.competidor_social_profile_id,m.tipo,m.storage_bucket,m.storage_path,m.external_url,m.mime_type,m.titulo,m.descripcion,m.estado,m.destacado,m.allow_download,m.orden,m.expires_at,m.creado_en
 from public.kombax_evento_media m where m.evento_id=p_evento_id and ((coalesce(v_manage,false) and kx_event_publication_private.media_link_manager_20256(m.evento_id)) or kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id)) and kx_event_publication_private.media_row_paths_20256(m.storage_bucket,m.storage_path,m.media_presentation,true)
   and (v_manage or (m.estado='visible' and (m.expires_at is null or m.expires_at>now())))
 order by m.destacado desc,m.orden,m.creado_en desc,m.id;
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_v175_20212_base(p_evento_id uuid, p_workspace_club_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, evento_id uuid, combate_id uuid, competidor_social_profile_id uuid, tipo text, storage_bucket text, storage_path text, external_url text, mime_type text, titulo text, descripcion text, estado text, destacado boolean, allow_download boolean, orden smallint, expires_at timestamp with time zone, creado_en timestamp with time zone, momento text, bytes bigint, width integer, height integer, duration_seconds numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_manage boolean:=false;v_view boolean:=false;
begin
 if auth.uid() is not null then
   if p_workspace_club_id is not null then select x.puede_gestionar into v_manage from public.app_kombax_evento_contexto_gestion_v171(p_evento_id,p_workspace_club_id) x;
   else v_manage:=public.app_kombax_evento_puede_gestionar_v160(p_evento_id);end if;
 end if;
 v_view:=public.app_kombax_event_can_view_v236(p_evento_id);
 if not coalesce(v_manage,false) and not v_view then return;end if;
 return query select m.id,m.evento_id,m.combate_id,m.competidor_social_profile_id,m.tipo,m.storage_bucket,m.storage_path,m.external_url,m.mime_type,m.titulo,m.descripcion,m.estado,m.destacado,m.allow_download,m.orden,m.expires_at,m.creado_en,m.momento,m.bytes,m.width,m.height,m.duration_seconds
 from public.kombax_evento_media m where m.evento_id=p_evento_id and ((coalesce(v_manage,false) and kx_event_publication_private.media_link_manager_20256(m.evento_id)) or kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id)) and kx_event_publication_private.media_row_paths_20256(m.storage_bucket,m.storage_path,m.media_presentation,true) and (coalesce(v_manage,false) or (m.estado='visible' and (m.expires_at is null or m.expires_at>now())))
 order by case m.momento when 'previo' then 1 when 'evento' then 2 else 3 end,m.destacado desc,m.orden,m.creado_en desc,m.id;
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_asset_v165_20212_base(p_media_id uuid)
 RETURNS TABLE(storage_bucket text, storage_path text, external_url text, mime_type text, tipo text, allow_download boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select m.storage_bucket,m.storage_path,m.external_url,m.mime_type,m.tipo,m.allow_download
 from public.kombax_evento_media m join public.kombax_eventos_publicos e on e.id=m.evento_id
 where m.id=p_media_id and (kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id)) and kx_event_publication_private.media_row_paths_20256(m.storage_bucket,m.storage_path,m.media_presentation,false) and m.estado='visible' and (m.expires_at is null or m.expires_at>now())
   and e.visibilidad='publico' and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
 limit 1;
$function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_asset_v251_20212_base(p_media_id uuid, p_variant text DEFAULT 'asset'::text)
 RETURNS TABLE(storage_bucket text, storage_path text, external_url text, mime_type text, tipo text, allow_download boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_variant text:=lower(btrim(coalesce(p_variant,'asset')));
begin
  if v_variant not in ('asset','cover') then return; end if;
  return query
  select
    case when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_bucket','') else m.storage_bucket end,
    case when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_path','') else m.storage_path end,
    case when v_variant='cover' then null::text else m.external_url end,
    case when v_variant='cover' then coalesce(nullif(m.media_presentation->>'cover_mime_type',''),'image/webp') else m.mime_type end,
    case when v_variant='cover' then 'cover'::text else m.tipo end,
    case when v_variant='cover' then false else m.allow_download end
  from public.kombax_evento_media m
  join public.kombax_eventos_publicos e on e.id=m.evento_id
  where m.id=p_media_id and (kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id) or kx_event_publication_private.media_link_manager_20256(m.evento_id)) and kx_event_publication_private.media_row_paths_20256(m.storage_bucket,m.storage_path,m.media_presentation,true)
    and m.estado='visible'
    and (m.expires_at is null or m.expires_at>now())
    and (
      (e.visibilidad='publico' and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado'))
      or (auth.uid() is not null and public.app_kombax_evento_puede_gestionar_v160(e.id))
    )
    and (v_variant<>'cover' or (
      nullif(m.media_presentation->>'cover_storage_path','') is not null
      and m.media_presentation->>'cover_storage_bucket'='kombax-events-media'
    ))
  limit 1;
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_asset_v252(p_media_id uuid, p_variant text DEFAULT 'asset'::text)
 RETURNS TABLE(storage_bucket text, storage_path text, external_url text, mime_type text, tipo text, allow_download boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_variant text:=lower(btrim(coalesce(p_variant,'asset')));
begin
  if v_variant not in ('asset','cover','thumbnail') then return; end if;

  return query
  select
    case
      when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_bucket','')
      when v_variant='thumbnail' then coalesce(
        nullif(m.media_presentation->>'thumbnail_storage_bucket',''),
        nullif(m.media_presentation->>'cover_storage_bucket',''),
        case when m.mime_type like 'image/%' then m.storage_bucket end
      )
      else m.storage_bucket
    end,
    case
      when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_path','')
      when v_variant='thumbnail' then coalesce(
        nullif(m.media_presentation->>'thumbnail_storage_path',''),
        nullif(m.media_presentation->>'cover_storage_path',''),
        case when m.mime_type like 'image/%' then m.storage_path end
      )
      else m.storage_path
    end,
    case when v_variant='asset' then m.external_url else null::text end,
    case
      when v_variant='cover' then coalesce(nullif(m.media_presentation->>'cover_mime_type',''),'image/webp')
      when v_variant='thumbnail' then coalesce(
        nullif(m.media_presentation->>'thumbnail_mime_type',''),
        nullif(m.media_presentation->>'cover_mime_type',''),
        case when m.mime_type like 'image/%' then m.mime_type end,
        'image/webp'
      )
      else m.mime_type
    end,
    case when v_variant='thumbnail' then 'thumbnail'::text when v_variant='cover' then 'cover'::text else m.tipo end,
    case when v_variant='asset' then m.allow_download else false end
  from public.kombax_evento_media m
  join public.kombax_eventos_publicos e on e.id=m.evento_id
  where m.id=p_media_id and (kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id) or kx_event_publication_private.media_link_manager_20256(m.evento_id)) and kx_event_publication_private.media_row_paths_20256(m.storage_bucket,m.storage_path,m.media_presentation,true)
    and m.estado='visible'
    and (m.expires_at is null or m.expires_at>now())
    and public.app_kombax_event_can_view_v236(e.id)
    and (
      v_variant='asset'
      or (v_variant='cover'
          and nullif(m.media_presentation->>'cover_storage_path','') is not null
          and m.media_presentation->>'cover_storage_bucket'='kombax-events-media')
      or (v_variant='thumbnail' and (
          (nullif(m.media_presentation->>'thumbnail_storage_path','') is not null
            and m.media_presentation->>'thumbnail_storage_bucket'='kombax-events-media')
          or (nullif(m.media_presentation->>'cover_storage_path','') is not null
            and m.media_presentation->>'cover_storage_bucket'='kombax-events-media')
          or (m.mime_type like 'image/%' and m.storage_bucket='kombax-events-media' and m.storage_path is not null)
      ))
    )
  limit 1;
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_asset_v253_20212_base(p_media_id uuid, p_variant text DEFAULT 'asset'::text)
 RETURNS TABLE(storage_bucket text, storage_path text, external_url text, mime_type text, tipo text, allow_download boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ declare v_variant text:=lower(btrim(coalesce(p_variant,'asset')));begin if v_variant not in ('asset','cover','thumb') then return;end if;return query select case when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_bucket','') when v_variant='thumb' then nullif(m.media_presentation->>'thumb_storage_bucket','') else m.storage_bucket end,case when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_path','') when v_variant='thumb' then nullif(m.media_presentation->>'thumb_storage_path','') else m.storage_path end,case when v_variant='asset' then m.external_url else null::text end,case when v_variant='cover' then coalesce(nullif(m.media_presentation->>'cover_mime_type',''),'image/webp') when v_variant='thumb' then coalesce(nullif(m.media_presentation->>'thumb_mime_type',''),'image/webp') else m.mime_type end,case when v_variant='cover' then 'cover'::text when v_variant='thumb' then 'thumb'::text else m.tipo end,case when v_variant='asset' then m.allow_download else false end from public.kombax_evento_media m join public.kombax_eventos_publicos e on e.id=m.evento_id where m.id=p_media_id and (kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id) or kx_event_publication_private.media_link_manager_20256(m.evento_id)) and kx_event_publication_private.media_row_paths_20256(m.storage_bucket,m.storage_path,m.media_presentation,true) and m.estado='visible' and (m.expires_at is null or m.expires_at>now()) and ((e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado') and public.app_kombax_event_can_view_v236(e.id)) or (auth.uid() is not null and public.app_kombax_evento_puede_gestionar_v160(e.id))) and (v_variant='asset' or (v_variant='cover' and nullif(m.media_presentation->>'cover_storage_path','') is not null and m.media_presentation->>'cover_storage_bucket'='kombax-events-media') or (v_variant='thumb' and nullif(m.media_presentation->>'thumb_storage_path','') is not null and m.media_presentation->>'thumb_storage_bucket'='kombax-events-media')) limit 1;end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_public_path_v165_20212_base(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select exists(
   select 1 from public.kombax_evento_media m
   join public.kombax_eventos_publicos e on e.id=m.evento_id
   where kx_event_publication_private.media_assoc_public_20256(m.evento_id,m.combate_id,m.competidor_social_profile_id,m.source_kind,m.source_id) and kx_event_publication_private.media_path_visible_20256(p_name,false) and m.storage_bucket='kombax-events-media' and m.storage_path=p_name and m.estado='visible'
     and (m.expires_at is null or m.expires_at>now())
     and e.visibilidad='publico' and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
 );
$function$;
CREATE OR REPLACE FUNCTION public.app_kx_event_fed_storage_guard_v1(p_name text, p_write boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_id uuid;v_path_event uuid;v_name text:=split_part(coalesce(p_name,''),'/',1);
begin
 if p_write is false and not kx_event_publication_private.media_path_visible_20256(p_name,true) then return false;end if;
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
end $function$;
commit;
