-- REVIEW 20209 incremental: replaces the existing 20208 club feed wrapper, adds exact context feed and inbox. No backfill. Preserve the deployed 20208 SQL file.
begin;
CREATE OR REPLACE FUNCTION private.kx_social_context_actor_v1(p_club_id uuid,p_social_id uuid)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE actor_type text;
BEGIN
  if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
  if not public.app_kombax_social_read_access_r117() then raise exception 'AUTH_REQUIRED';end if;
  -- The authenticated user may own several actors; the request must name exactly one.
  -- No UI selector can confer permission. Null/null in broad mode is neutral public browsing.
  if p_social_id is not null then
    select sp.sujeto_tipo into actor_type from public.kombax_social_perfiles sp
    where sp.id=p_social_id and sp.visible and sp.estado='activo'
      and coalesce(public.app_kombax_social_network_actor_allowed_v255(sp.id),false);
    if not found then raise exception 'CLUB_SOCIAL_SCOPE_FORBIDDEN' using errcode='42501';end if;
  end if;
  if p_club_id is not null then
    if p_social_id is null or actor_type not in ('club','miembro')
      or not coalesce(private.kombax_workspace_actor_allowed_v147(p_club_id,p_social_id),false)
      or not exists(select 1 from public.miembros_club mc where mc.club_id=p_club_id and mc.perfil_id=auth.uid() and mc.activo)
      or not exists(select 1 from public.clubes c where c.id=p_club_id and c.activo)
      or (actor_type='club' and (not exists(select 1 from public.kombax_social_perfiles sp where sp.id=p_social_id and sp.club_id=p_club_id)
          or not coalesce(public.app_kombax_club_permiso_v051(p_club_id,'social.act_as_club'),false)))
      or (actor_type='miembro' and not exists(select 1 from public.kombax_social_perfiles sp join public.identidades_sociales i on i.id=sp.identidad_social_id
          where sp.id=p_social_id and i.perfil_id=auth.uid() and i.club_origen_id=p_club_id and i.estado='activa')) then
      raise exception 'CLUB_SOCIAL_SCOPE_FORBIDDEN' using errcode='42501';
    end if;
  elsif p_social_id is not null then
    if actor_type NOT IN ('perfil_directo','espectador') OR NOT EXISTS(
      select 1 from public.kombax_social_perfiles sp join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id
      where sp.id=p_social_id and d.estado not in ('suspendido','cerrado')
        and d.moderacion_estado<>'suspendido' and d.workflow_estado<>'suspended'
        and (d.perfil_id=auth.uid() or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=auth.uid() and g.estado='activo'))
    ) THEN raise exception 'CLUB_SOCIAL_SCOPE_FORBIDDEN' using errcode='42501';end if;
  end if;
 RETURN actor_type;
END $$;
REVOKE ALL ON FUNCTION private.kx_social_context_actor_v1(uuid,uuid) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_social_context_feed_v1(p_club_id uuid, p_social_id uuid, p_cursor_score numeric DEFAULT NULL::numeric, p_cursor timestamp with time zone DEFAULT NULL::timestamp with time zone, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 20, p_only_club boolean DEFAULT false)
 RETURNS TABLE(id uuid, tipo text, texto text, likes_count integer, comentarios_count integer, creado_en timestamp with time zone, autor_id uuid, autor_nombre text, autor_tipo text, autor_slug text, autor_avatar_url text, autor_avatar_path text, autor_verificado boolean, autor_club_id uuid, autor_club_nombre text, autor_club_social_id uuid, autor_afiliacion_verificada boolean, liked_by_me boolean, saved_by_me boolean, contactable boolean, comentarios_estado text, media_id uuid, media_tipo text, media_path text, media_bucket text, media_mime text, media_duration numeric, audiencia text, audiencia_label text, interest_by_me smallint, relevance_score numeric)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor_type text;
begin
  actor_type:=private.kx_social_context_actor_v1(p_club_id,p_social_id);
  IF coalesce(p_only_club,false) AND p_club_id IS NULL THEN RAISE EXCEPTION 'CLUB_SOCIAL_SCOPE_FORBIDDEN' USING ERRCODE='42501';END IF;
  return query
  with base as (
    select p.*,sp.id as sp_id,sp.nombre_publico,sp.slug,sp.verificado,
      public.app_kombax_social_tipo_v051(sp.id) as sp_tipo,
      public.app_kombax_social_avatar_url_v063(sp.id) as avatar_url,
      public.app_kombax_social_avatar_path_v058(sp.id) as avatar_path,
      public.app_kombax_social_contactable_v041(sp.id) as contactable,
      public.app_kombax_social_audiencia_label_v083(p.id) as audience_label,
      aff.j as aff_json,
      coalesce((select count(*) from public.kombax_social_guardados g2 where g2.publicacion_id=p.id),0)::integer as saved_count,
      coalesce((select count(*) from public.kombax_social_likes l2 join public.kombax_social_publicaciones p2 on p2.id=l2.publicacion_id where l2.perfil_id=auth.uid() and p2.autor_perfil_id=p.autor_perfil_id),0)::integer as author_like_count,
      coalesce((select count(*) from public.kombax_social_preferencias_usuario_v237 pref2 join public.kombax_social_publicaciones p2 on p2.id=pref2.publicacion_id where pref2.user_id=auth.uid() and pref2.valor=1 and p2.autor_perfil_id=p.autor_perfil_id),0)::integer as author_interest_count,
      coalesce((select count(*) from public.kombax_social_guardados g3 join public.kombax_social_publicaciones p3 on p3.id=g3.publicacion_id where g3.perfil_id=auth.uid() and p3.autor_perfil_id=p.autor_perfil_id),0)::integer as author_saved_count,
      coalesce((select count(*) from public.kombax_social_preferencias_usuario_v237 d join public.kombax_social_publicaciones p4 on p4.id=d.publicacion_id where d.user_id=auth.uid() and d.valor=-1 and p4.autor_perfil_id=p.autor_perfil_id),0)::integer as author_disinterest_count,
      coalesce((select pref.valor from public.kombax_social_preferencias_usuario_v237 pref where pref.user_id=auth.uid() and pref.publicacion_id=p.id),0)::smallint as my_interest,
      exists(select 1 from public.kombax_social_likes lx where lx.publicacion_id=p.id and lx.perfil_id=auth.uid()) as my_like,
      coalesce(sm.id,pm.id) as resolved_media_id,coalesce(sm.tipo,pm.tipo) as resolved_media_tipo,
      coalesce(sm.storage_path,pm.storage_path) as resolved_media_path,coalesce(sm.storage_bucket,'kombax-public-media') as resolved_media_bucket,
      coalesce(sm.mime_type,pm.mime_type) as resolved_media_mime,coalesce(sm.duration_seconds,pm.duration_seconds) as resolved_media_duration
    from public.kombax_social_publicaciones p
    join public.kombax_social_perfiles sp on sp.id=p.autor_perfil_id
    left join public.kombax_social_media sm on sm.id=p.social_media_id and sm.estado='active'
    left join public.kombax_perfil_media pm on pm.id=p.media_id and pm.estado='active'
    left join lateral(select public.app_kombax_social_afiliacion_v072(sp.id) j) aff on true
    where p.estado='activa' and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='social' and cms.content_id=p.id and cms.state in ('hidden','deleted')) and sp.visible and sp.estado='activo'
      and (not coalesce(p_only_club,false) or (sp.sujeto_tipo='club' and sp.club_id=p_club_id)
        or (aff.j->>'club_id'=p_club_id::text and coalesce((aff.j->>'verificada')::boolean,false)))
      -- Broad feed is still context-scoped. The account-level legacy visibility guard
      -- below is retained as a second check, never sufficient on its own.
      and (p.audiencia='publica'
        or (p_club_id is not null and p.audiencia='club' and p.audiencia_club_id=p_club_id)
        or (p_club_id is not null and p.audiencia='clubes_seleccionados' and exists(
          select 1 from public.kombax_social_post_visibility_clubs_v235 r
          where r.post_id=p.id and r.rule='include' and r.club_id=p_club_id))
        or p.audiencia='kombax_excepto'
        or (not coalesce(p_only_club,false) and p_social_id is not null and public.app_kombax_social_tipo_v051(p_social_id)<>'espectador' and (
          (p.audiencia='perfiles_seleccionados' and (p.autor_perfil_id=p_social_id or exists(select 1 from public.kombax_social_post_visibility_profiles_v237 r where r.post_id=p.id and r.social_id=p_social_id)))
          or (p.audiencia='tipos_perfil' and (p.autor_perfil_id=p_social_id or exists(select 1 from public.kombax_social_post_visibility_types_v237 r where r.post_id=p.id and r.profile_type=public.app_kombax_social_tipo_v051(p_social_id))))
          or (p.audiencia='red' and (p.autor_perfil_id=p_social_id or exists(select 1 from public.kombax_relaciones r where r.estado='confirmed' and ((r.origen_social_id=p_social_id and r.destino_social_id=p.autor_perfil_id) or (r.destino_social_id=p_social_id and r.origen_social_id=p.autor_perfil_id)))))
          or (p.audiencia in ('federacion','clubes_federacion') and (p.autor_perfil_id=p_social_id or (p_club_id is not null and public.app_kombax_social_club_afiliado_federacion_v083(p_club_id,p.audiencia_federacion_social_id) and (p.audiencia='federacion' or (actor_type='club' and public.app_kombax_social_usuario_gestiona_club_v083(p_club_id))))))
        )))
      and not exists(select 1 from public.kombax_social_post_visibility_clubs_v235 r
        where r.post_id=p.id and r.rule='exclude' and r.club_id=p_club_id)
      and public.app_kombax_social_puede_ver_publicacion_v083(p.id)
      and not exists(select 1 from public.kombax_social_bloqueos b where b.bloqueador_perfil_id=auth.uid() and b.bloqueado_social_id=sp.id)
  ), scored as (
    select b.*,
      round((
        greatest(0::numeric,6 - (extract(epoch from (date_trunc('hour',now())-b.creado_en))/3600)::numeric/28)
        + ln(1+greatest(coalesce(b.likes_count,0),0))::numeric * 1.05
        + ln(1+greatest(coalesce(b.comentarios_count,0),0))::numeric * 1.45
        + ln(1+greatest(coalesce(b.saved_count,0),0))::numeric * 1.85
        + least(3::numeric,greatest(-3::numeric,(coalesce(b.author_like_count,0)::numeric*.18)+(coalesce(b.author_interest_count,0)::numeric*.42)+(coalesce(b.author_saved_count,0)::numeric*.55)-(coalesce(b.author_disinterest_count,0)::numeric*.72)))
        + case when b.my_like then .40 else 0 end
        + case b.my_interest when 1 then 1.30 when -1 then -2.35 else 0 end
      )::numeric,6) as score
    from base b
  )
  select s.id,s.tipo,s.texto,s.likes_count,s.comentarios_count,s.creado_en,s.sp_id,s.nombre_publico,s.sp_tipo,s.slug,
    s.avatar_url,s.avatar_path,s.verificado,
    nullif(s.aff_json->>'club_id','')::uuid,s.aff_json->>'club_nombre',nullif(s.aff_json->>'club_social_id','')::uuid,coalesce((s.aff_json->>'verificada')::boolean,false),
    s.my_like,
    exists(select 1 from public.kombax_social_guardados g where g.publicacion_id=s.id and g.perfil_id=auth.uid()),s.contactable,s.comentarios_estado,
    s.resolved_media_id,s.resolved_media_tipo,s.resolved_media_path,s.resolved_media_bucket,s.resolved_media_mime,s.resolved_media_duration,
    s.audiencia,s.audience_label,s.my_interest,s.score
  from scored s
  where p_cursor_score is null or s.score<p_cursor_score or (s.score=p_cursor_score and (p_cursor is null or s.creado_en<p_cursor or (s.creado_en=p_cursor and s.id<p_cursor_id)))
  order by s.score desc,s.creado_en desc,s.id desc
  limit least(greatest(coalesce(p_limit,20),1),20);
end $function$;
revoke all on function public.app_kx_social_context_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_social_context_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer,boolean) to authenticated;
-- Keep the existing club-only contract and avoid duplicating ranking.
CREATE OR REPLACE FUNCTION public.app_kx_social_club_feed_v1(p_club_id uuid,p_social_id uuid,p_cursor_score numeric DEFAULT NULL,p_cursor timestamptz DEFAULT NULL,p_cursor_id uuid DEFAULT NULL,p_limit integer DEFAULT 20)
RETURNS TABLE(id uuid, tipo text, texto text, likes_count integer, comentarios_count integer, creado_en timestamp with time zone, autor_id uuid, autor_nombre text, autor_tipo text, autor_slug text, autor_avatar_url text, autor_avatar_path text, autor_verificado boolean, autor_club_id uuid, autor_club_nombre text, autor_club_social_id uuid, autor_afiliacion_verificada boolean, liked_by_me boolean, saved_by_me boolean, contactable boolean, comentarios_estado text, media_id uuid, media_tipo text, media_path text, media_bucket text, media_mime text, media_duration numeric, audiencia text, audiencia_label text, interest_by_me smallint, relevance_score numeric)
language sql stable security definer set search_path='' as $$
 select * from public.app_kx_social_context_feed_v1(p_club_id,p_social_id,p_cursor_score,p_cursor,p_cursor_id,p_limit,true);
$$;
revoke all on function public.app_kx_social_club_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer) from public,anon,authenticated;
grant execute on function public.app_kx_social_club_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer) to authenticated;
-- Reuse the production profile-contact list only after fresh exact actor validation.
CREATE OR REPLACE FUNCTION public.app_kx_social_profile_contacts_v1(p_club_id uuid,p_social_id uuid,p_limit integer DEFAULT 50)
RETURNS TABLE(id uuid, remitente_id uuid, remitente_nombre text, destinatario_id uuid, destinatario_nombre text, motivo text, estado text, creado_en timestamptz, respondido_en timestamptz, cerrado_en timestamptz, direccion text, gestionable boolean, ultimo_mensaje text, ultimo_mensaje_en timestamptz, no_leidos integer, puede_chat boolean, puede_cerrar boolean, canal text, showcase_elemento_id uuid, showcase_producto_nombre text, showcase_producto_imagen_url text, showcase_marca_nombre text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_social_id IS NULL OR private.kx_social_context_actor_v1(p_club_id,p_social_id) IS NULL THEN RAISE EXCEPTION 'CLUB_SOCIAL_SCOPE_FORBIDDEN' USING ERRCODE='42501';END IF;
 RETURN QUERY SELECT x.id,x.remitente_id,x.remitente_nombre,x.destinatario_id,x.destinatario_nombre,x.motivo,x.estado,x.creado_en,x.respondido_en,x.cerrado_en,
  CASE WHEN x.destinatario_id=p_social_id THEN 'recibida'::text ELSE 'enviada'::text END,
  x.gestionable AND x.destinatario_id=p_social_id,x.ultimo_mensaje,x.ultimo_mensaje_en,
  (SELECT count(*)::integer FROM public.kombax_social_contacto_mensajes m WHERE m.contacto_id=x.id AND m.leido_en IS NULL AND m.autor_social_id<>p_social_id),
  x.puede_chat,x.puede_cerrar,x.canal,x.showcase_elemento_id,x.showcase_producto_nombre,x.showcase_producto_imagen_url,x.showcase_marca_nombre
 FROM public.app_kombax_profile_contacts_fix18(p_social_id,least(greatest(coalesce(p_limit,50),1),200)) x
 WHERE p_social_id IN (x.remitente_id,x.destinatario_id);
END $$;
REVOKE ALL ON FUNCTION public.app_kx_social_profile_contacts_v1(uuid,uuid,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.app_kx_social_profile_contacts_v1(uuid,uuid,integer) TO authenticated;
commit;
