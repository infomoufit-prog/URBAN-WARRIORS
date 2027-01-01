-- REVIEW ONLY: exact public linked album association; no live execution.
-- No generic album/cover publication inferred from athlete status. Already issued
-- URLs remain valid until expiry and unrelated generic photos cannot be identified.
-- Revert only after verifying no subsequent contract change.
begin;
set local lock_timeout='3s';
select pg_advisory_xact_lock(hashtextextended('kx-event-public-linked-media-visibility-20256',0));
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
 from public.kombax_evento_media m where m.evento_id=p_evento_id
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
 from public.kombax_evento_media m where m.evento_id=p_evento_id and (coalesce(v_manage,false) or (m.estado='visible' and (m.expires_at is null or m.expires_at>now())))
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
 where m.id=p_media_id and m.estado='visible' and (m.expires_at is null or m.expires_at>now())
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
  where m.id=p_media_id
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
  where m.id=p_media_id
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
AS $function$ declare v_variant text:=lower(btrim(coalesce(p_variant,'asset')));begin if v_variant not in ('asset','cover','thumb') then return;end if;return query select case when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_bucket','') when v_variant='thumb' then nullif(m.media_presentation->>'thumb_storage_bucket','') else m.storage_bucket end,case when v_variant='cover' then nullif(m.media_presentation->>'cover_storage_path','') when v_variant='thumb' then nullif(m.media_presentation->>'thumb_storage_path','') else m.storage_path end,case when v_variant='asset' then m.external_url else null::text end,case when v_variant='cover' then coalesce(nullif(m.media_presentation->>'cover_mime_type',''),'image/webp') when v_variant='thumb' then coalesce(nullif(m.media_presentation->>'thumb_mime_type',''),'image/webp') else m.mime_type end,case when v_variant='cover' then 'cover'::text when v_variant='thumb' then 'thumb'::text else m.tipo end,case when v_variant='asset' then m.allow_download else false end from public.kombax_evento_media m join public.kombax_eventos_publicos e on e.id=m.evento_id where m.id=p_media_id and m.estado='visible' and (m.expires_at is null or m.expires_at>now()) and ((e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado') and public.app_kombax_event_can_view_v236(e.id)) or (auth.uid() is not null and public.app_kombax_evento_puede_gestionar_v160(e.id))) and (v_variant='asset' or (v_variant='cover' and nullif(m.media_presentation->>'cover_storage_path','') is not null and m.media_presentation->>'cover_storage_bucket'='kombax-events-media') or (v_variant='thumb' and nullif(m.media_presentation->>'thumb_storage_path','') is not null and m.media_presentation->>'thumb_storage_bucket'='kombax-events-media')) limit 1;end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_media_public_path_v165_20212_base(p_name text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select exists(
   select 1 from public.kombax_evento_media m
   join public.kombax_eventos_publicos e on e.id=m.evento_id
   where m.storage_bucket='kombax-events-media' and m.storage_path=p_name and m.estado='visible'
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
drop function kx_event_publication_private.media_row_paths_20256(text,text,jsonb,boolean);
drop function kx_event_publication_private.media_path_visible_20256(text,boolean);
drop function kx_event_publication_private.media_link_manager_20256(uuid);
drop function kx_event_publication_private.media_assoc_public_20256(uuid,uuid,uuid,text,uuid);
commit;
