-- REVIEW ONLY: public fight DTO visibility must also honor both accepted participants. No production execution.
BEGIN;
SET LOCAL lock_timeout='3s';
SELECT pg_advisory_xact_lock(hashtextextended('kx-event-public-fight-visibility-20256',0));
do $guard$
declare r record; p record;
begin
 for r in select * from (values
 ('public.app_kombax_evento_combates_v161_20212_base(uuid)','776566cadb7130d627ddcb22bc50f4b5','{postgres=X/postgres}'),
 ('public.app_kombax_evento_bundle_v252(uuid,uuid)','80b724c291cb0c999b9245a9956ddb76','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
 ('public.app_kombax_evento_publico_detalle_v173_20212_base(uuid)','9ffcce5ae8b190a8f14b8f1ed31c5984','{postgres=X/postgres}'),
 ('public.app_kombax_eventos_publicos_page_v191(text,text,text,text,integer,text,uuid,integer)','a0e7f9898950d251438dbd5996e6b462','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
 ('public.app_kombax_eventos_publicos_v173_20212_base(text,text,text,integer)','e27f37e5fbc5a41d6c71420baaad60e8','{postgres=X/postgres}')
 ) x(signature,expected_hash,expected_acl) loop
   select oid,md5(pg_get_functiondef(oid)) as body_hash,proacl::text acl,pg_get_userbyid(proowner) owner,prosecdef into p from pg_proc where oid=to_regprocedure(r.signature);
   if not found or p.body_hash is distinct from r.expected_hash or p.acl is distinct from r.expected_acl or p.owner<>'postgres' or not p.prosecdef then raise exception 'EVENT_PUBLIC_FIGHT_SOURCE_DRIFT: %',r.signature;end if;
 end loop;
end $guard$;
CREATE OR REPLACE FUNCTION public.app_kombax_evento_combates_v161_20212_base(p_evento_id uuid)
 RETURNS TABLE(id uuid, evento_id uuid, participante_a_id uuid, participante_b_id uuid, a_nombre text, a_foto_url text, a_club text, b_nombre text, b_foto_url text, b_club text, disciplina text, categoria text, peso_texto text, tatami_ring text, orden integer, hora_programada timestamp with time zone, estado text, resultado text, metodo_resultado text, ganador_participante_id uuid, asalto smallint, tiempo_resultado text, destacado boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_manage boolean:=false;v_view boolean:=false;
begin
 if auth.uid() is not null then v_manage:=public.app_kombax_evento_puede_gestionar_v160(p_evento_id);end if;
 v_view:=public.app_kombax_event_can_view_v236(p_evento_id);
 if not v_manage and not v_view then return;end if;
 return query select f.id,f.evento_id,f.participante_a_id,f.participante_b_id,a.nombre_publico,
  case when a.origen='kombax' then public.app_kombax_social_avatar_url_v063(asp.id) else a.foto_url_externa end,coalesce(nullif(a.club_nombre,''),acl.nombre_publico,''),
  b.nombre_publico,case when b.origen='kombax' then public.app_kombax_social_avatar_url_v063(bsp.id) else b.foto_url_externa end,coalesce(nullif(b.club_nombre,''),bcl.nombre_publico,''),
  f.disciplina,f.categoria,f.peso_texto,f.tatami_ring,f.orden,f.hora_programada,f.estado,f.resultado,f.metodo_resultado,f.ganador_participante_id,f.asalto,f.tiempo_resultado,f.destacado
 from public.kombax_evento_combates_publicos f
 join public.kombax_evento_participantes_publicos a on a.id=f.participante_a_id and a.evento_id=f.evento_id
 join public.kombax_evento_participantes_publicos b on b.id=f.participante_b_id and b.evento_id=f.evento_id
 left join public.kombax_social_perfiles asp on asp.id=a.competidor_social_profile_id left join public.kombax_social_perfiles bsp on bsp.id=b.competidor_social_profile_id
 left join public.kombax_social_perfiles acl on acl.id=a.club_social_profile_id left join public.kombax_social_perfiles bcl on bcl.id=b.club_social_profile_id
 where f.evento_id=p_evento_id and (v_manage or (f.visible_publico and a.visible_publico is true and b.visible_publico is true and a.estado_inscripcion='aceptada' and b.estado_inscripcion='aceptada'))
 order by f.destacado desc,f.orden nulls last,f.hora_programada nulls last,f.creado_en,f.id;
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_evento_bundle_v252(p_evento_id uuid, p_workspace_club_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_base jsonb;
  v_event_extra jsonb;
  v_media jsonb;
  v_eng jsonb;
  v_fights jsonb;
  v_part_page jsonb;
  v_main jsonb;
  v_manage boolean:=false;
begin
  v_base:=public.app_kombax_evento_publico_detalle_v160(p_evento_id);
  if v_base is null then return null; end if;

  select jsonb_build_object(
    'inscripciones_estado',public.app_kombax_evento_inscripciones_estado_v173(e.id),
    'entradas_estado',public.app_kombax_evento_entradas_estado_v173(e.id),
    'fase_temporal',public.app_kombax_evento_estado_temporal_v164(e.id),
    'es_hoy',case when e.fecha_inicio is null then false else (e.fecha_inicio at time zone e.timezone)::date=(now() at time zone e.timezone)::date end,
    'cartel_focus_x',e.cartel_focus_x,'cartel_focus_y',e.cartel_focus_y,
    'banner_focus_x',e.banner_focus_x,'banner_focus_y',e.banner_focus_y
  ) into v_event_extra
  from public.kombax_eventos_publicos e where e.id=p_evento_id;

  select coalesce(jsonb_agg(to_jsonb(f) || jsonb_build_object('co_estelar',coalesce(raw.co_estelar,false))
    order by raw.destacado desc,raw.co_estelar desc,raw.orden nulls last,raw.hora_programada nulls last,raw.creado_en,raw.id),'[]'::jsonb)
  into v_fights
  from public.app_kombax_evento_combates_v161(p_evento_id) f
  join public.kombax_evento_combates_publicos raw on raw.id=f.id;

  select coalesce(jsonb_agg(to_jsonb(m) || jsonb_build_object('media_presentation',coalesce(em.media_presentation,'{}'::jsonb))
    order by m.orden,m.creado_en desc),'[]'::jsonb)
  into v_media
  from public.app_kombax_evento_media_v175(p_evento_id,p_workspace_club_id) m
  left join public.kombax_evento_media em on em.id=m.id;

  v_part_page:=public.app_kombax_evento_participantes_page_v252(p_evento_id,'',null,null,24);
  select to_jsonb(x) into v_eng from public.app_kombax_evento_engagement_v162(p_evento_id) x limit 1;

  select to_jsonb(x) into v_main from (
    select f.id as fight_id,a.nombre_publico as a_nombre,b.nombre_publico as b_nombre,
      case when a.origen='kombax' then public.app_kombax_social_avatar_url_v063(asp.id) else a.foto_url_externa end as a_foto_url,
      case when b.origen='kombax' then public.app_kombax_social_avatar_url_v063(bsp.id) else b.foto_url_externa end as b_foto_url,
      f.disciplina,f.categoria,f.peso_texto,f.estado,f.destacado,f.co_estelar
    from public.kombax_evento_combates_publicos f
    join public.kombax_evento_participantes_publicos a on a.id=f.participante_a_id and a.evento_id=f.evento_id
    join public.kombax_evento_participantes_publicos b on b.id=f.participante_b_id and b.evento_id=f.evento_id
    left join public.kombax_social_perfiles asp on asp.id=a.competidor_social_profile_id
    left join public.kombax_social_perfiles bsp on bsp.id=b.competidor_social_profile_id
    where f.evento_id=p_evento_id and f.visible_publico and a.visible_publico is true and b.visible_publico is true and f.estado<>'cancelado'
      and a.estado_inscripcion='aceptada' and b.estado_inscripcion='aceptada'
    order by f.destacado desc,f.co_estelar desc,f.orden nulls last,f.hora_programada nulls last,f.creado_en,f.id limit 1
  ) x;

  if auth.uid() is not null then
    if p_workspace_club_id is not null then
      select x.puede_gestionar into v_manage from public.app_kombax_evento_contexto_gestion_v171(p_evento_id,p_workspace_club_id) x;
    else v_manage:=public.app_kombax_evento_puede_gestionar_v160(p_evento_id); end if;
  end if;

  return jsonb_set(v_base,'{event}',coalesce(v_base->'event','{}'::jsonb)||coalesce(v_event_extra,'{}'::jsonb),true)
    || jsonb_build_object(
      'participants',coalesce(v_part_page->'items','[]'::jsonb),
      'participants_count',coalesce((v_part_page->>'total_count')::integer,0),
      'accepted_participants_count',coalesce((v_part_page->>'accepted_count')::integer,0),
      'participants_has_more',coalesce((v_part_page->>'has_more')::boolean,false),
      'fights',coalesce(v_fights,'[]'::jsonb),
      'media',coalesce(v_media,'[]'::jsonb),
      'engagement',coalesce(v_eng,'null'::jsonb),
      'main_event',coalesce(v_main,'null'::jsonb),
      'can_manage',coalesce(v_manage,false),
      'can_manage_fights',coalesce(v_manage,false)
    );
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_evento_publico_detalle_v173_20212_base(p_evento_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_base jsonb;v_event jsonb;v_main jsonb;
begin
  v_base:=public.app_kombax_evento_publico_detalle_v161(p_evento_id);
  if v_base is null then return null; end if;
  select jsonb_build_object(
    'direccion',e.direccion,'codigo_postal',e.codigo_postal,'mapa_url',e.mapa_url,'web_oficial_url',e.web_oficial_url,
    'inscripcion_url',e.inscripcion_url,'inscripciones_abren_en',e.inscripciones_abren_en,'inscripciones_cierran_en',e.inscripciones_cierran_en,'inscripcion_precio_desde',e.inscripcion_precio_desde,'inscripciones_info',e.inscripciones_info,'inscripciones_estado',public.app_kombax_evento_inscripciones_estado_v173(e.id),
    'tickets_url',e.tickets_url,'tickets_proveedor',e.tickets_proveedor,'tickets_abren_en',e.tickets_abren_en,'tickets_cierran_en',e.tickets_cierran_en,'ticket_precio_desde',e.ticket_precio_desde,'entradas_info',e.entradas_info,'entradas_estado',public.app_kombax_evento_entradas_estado_v173(e.id),
    'streaming_url',e.streaming_url,'aforo',e.aforo,'acceso_info',e.acceso_info,
    'fase_temporal',public.app_kombax_evento_estado_temporal_v164(e.id),
    'es_hoy',case when e.fecha_inicio is null then false else (e.fecha_inicio at time zone e.timezone)::date=(now() at time zone e.timezone)::date end
  ) into v_event from public.kombax_eventos_publicos e where e.id=p_evento_id;
  select to_jsonb(x) into v_main from (
    select f.id as fight_id,a.nombre_publico as a_nombre,b.nombre_publico as b_nombre,
      case when a.origen='kombax' then public.app_kombax_social_avatar_url_v063(asp.id) else a.foto_url_externa end as a_foto_url,
      case when b.origen='kombax' then public.app_kombax_social_avatar_url_v063(bsp.id) else b.foto_url_externa end as b_foto_url,
      f.disciplina,f.categoria,f.peso_texto,f.estado,f.destacado
    from public.kombax_evento_combates_publicos f
    join public.kombax_evento_participantes_publicos a on a.id=f.participante_a_id and a.evento_id=f.evento_id
    join public.kombax_evento_participantes_publicos b on b.id=f.participante_b_id and b.evento_id=f.evento_id
    left join public.kombax_social_perfiles asp on asp.id=a.competidor_social_profile_id
    left join public.kombax_social_perfiles bsp on bsp.id=b.competidor_social_profile_id
    where f.evento_id=p_evento_id and f.visible_publico and a.visible_publico is true and b.visible_publico is true and f.estado<>'cancelado' and a.estado_inscripcion='aceptada' and b.estado_inscripcion='aceptada'
    order by f.destacado desc,f.orden nulls last,f.hora_programada nulls last,f.creado_en,f.id limit 1
  ) x;
  return jsonb_set(v_base,'{event}',coalesce(v_base->'event','{}'::jsonb)||coalesce(v_event,'{}'::jsonb),true)
    || jsonb_build_object('main_event',coalesce(v_main,'null'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_eventos_publicos_page_v191(p_query text DEFAULT ''::text, p_tipo text DEFAULT NULL::text, p_estado text DEFAULT NULL::text, p_phase text DEFAULT NULL::text, p_cursor_bucket integer DEFAULT NULL::integer, p_cursor_fecha text DEFAULT NULL::text, p_cursor_id uuid DEFAULT NULL::uuid, p_limit integer DEFAULT 24)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with params as (
  select least(48,greatest(1,coalesce(p_limit,24)))::integer as lim
), base as materialized (
  select
    e.id,e.slug,e.tipo,e.nombre,e.resumen,e.descripcion,e.estado,
    case
      when e.estado='en_curso' then 'ahora'
      when e.estado='finalizado' then 'finalizado'
      when e.fecha_inicio is not null and e.fecha_inicio<=now() and coalesce(e.fecha_fin,e.fecha_inicio+interval '6 hours')>=now() then 'ahora'
      when e.fecha_inicio is not null and coalesce(e.fecha_fin,e.fecha_inicio)<now() then 'finalizado'
      else 'proximo'
    end as fase_temporal,
    case when e.fecha_inicio is null then false else (e.fecha_inicio at time zone e.timezone)::date=(now() at time zone e.timezone)::date end as es_hoy,
    e.fecha_inicio,e.fecha_fin,e.timezone,e.lugar_nombre,e.direccion,e.codigo_postal,e.municipio,e.provincia,e.pais,
    e.cartel_url,e.banner_url,e.cartel_focus_x,e.cartel_focus_y,e.banner_focus_x,e.banner_focus_y,e.tema_visual,e.creador_tipo,e.organizador_nombre,
    e.mapa_url,e.web_oficial_url,e.inscripcion_url,e.inscripciones_abren_en,e.inscripciones_cierran_en,e.inscripcion_precio_desde,e.inscripciones_info,
    public.app_kombax_evento_inscripciones_estado_v173(e.id) as inscripciones_estado,
    e.tickets_url,e.tickets_proveedor,e.tickets_abren_en,e.tickets_cierran_en,e.ticket_precio_desde,e.entradas_info,
    public.app_kombax_evento_entradas_estado_v173(e.id) as entradas_estado,
    e.streaming_url,e.aforo,e.acceso_info,
    mf.id as main_event_fight_id,mf.a_nombre as main_event_a_nombre,mf.b_nombre as main_event_b_nombre,
    mf.a_foto_url as main_event_a_foto_url,mf.b_foto_url as main_event_b_foto_url,mf.disciplina as main_event_disciplina,
    mf.peso_texto as main_event_peso_texto,mf.estado as main_event_estado,
    case
      when (e.estado='en_curso' or (e.fecha_inicio is not null and e.fecha_inicio<=now() and coalesce(e.fecha_fin,e.fecha_inicio+interval '6 hours')>=now())) then 0
      when e.fecha_inicio>=now() then 1
      else 2
    end as sort_bucket,
    coalesce(e.fecha_inicio,'infinity'::timestamptz) as sort_fecha
  from public.kombax_eventos_publicos e
  left join lateral (
    select f.id,a.nombre_publico as a_nombre,b.nombre_publico as b_nombre,
      case when a.origen='kombax' then public.app_kombax_social_avatar_url_v063(asp.id) else a.foto_url_externa end as a_foto_url,
      case when b.origen='kombax' then public.app_kombax_social_avatar_url_v063(bsp.id) else b.foto_url_externa end as b_foto_url,
      f.disciplina,f.peso_texto,f.estado
    from public.kombax_evento_combates_publicos f
    join public.kombax_evento_participantes_publicos a on a.id=f.participante_a_id and a.evento_id=f.evento_id and a.estado_inscripcion='aceptada'
    join public.kombax_evento_participantes_publicos b on b.id=f.participante_b_id and b.evento_id=f.evento_id and b.estado_inscripcion='aceptada'
    left join public.kombax_social_perfiles asp on asp.id=a.competidor_social_profile_id
    left join public.kombax_social_perfiles bsp on bsp.id=b.competidor_social_profile_id
    where f.evento_id=e.id and f.visible_publico and a.visible_publico is true and b.visible_publico is true and f.estado<>'cancelado'
    order by f.destacado desc,f.co_estelar desc,f.orden nulls last,f.hora_programada nulls last,f.creado_en,f.id
    limit 1
  ) mf on true
  where e.visibilidad='publico' and kx_event_publication_private.discoverable(e.id)
    and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
    and (p_tipo is null or p_tipo='' or e.tipo=p_tipo)
    and (p_estado is null or p_estado='' or e.estado=p_estado)
    and (coalesce(trim(p_query),'')='' or lower(concat_ws(' ',e.nombre,e.resumen,e.descripcion,e.organizador_nombre,e.lugar_nombre,e.direccion,e.municipio,e.provincia,e.pais,e.tickets_proveedor)) like '%'||lower(trim(p_query))||'%')
), eligible as (
  select b.* from base b
  where (p_phase is null or p_phase='' or b.fase_temporal=p_phase)
    and (
      p_cursor_bucket is null or p_cursor_id is null
      or (b.sort_bucket,b.sort_fecha,b.id) > (p_cursor_bucket,coalesce(nullif(p_cursor_fecha,''),'infinity')::timestamptz,p_cursor_id)
    )
  order by b.sort_bucket,b.sort_fecha,b.id
  limit (select lim+1 from params)
), visible as (
  select * from eligible
  order by sort_bucket,sort_fecha,id
  limit (select lim from params)
), payload as (
  select coalesce(jsonb_agg(to_jsonb(v)-'sort_bucket'-'sort_fecha' order by v.sort_bucket,v.sort_fecha,v.id),'[]'::jsonb) as items
  from visible v
), last_row as (
  select v.sort_bucket,v.sort_fecha,v.id
  from visible v order by v.sort_bucket desc,v.sort_fecha desc,v.id desc limit 1
)
select jsonb_build_object(
  'items',(select items from payload),
  'has_more',(select count(*)>(select lim from params) from eligible),
  'next_cursor',case when exists(select 1 from last_row) then (
    select jsonb_build_object('bucket',sort_bucket,'fecha',sort_fecha::text,'id',id) from last_row
  ) else null end
);
$function$;

CREATE OR REPLACE FUNCTION public.app_kombax_eventos_publicos_v173_20212_base(p_query text DEFAULT ''::text, p_tipo text DEFAULT NULL::text, p_estado text DEFAULT NULL::text, p_limit integer DEFAULT 60)
 RETURNS TABLE(id uuid, slug text, tipo text, nombre text, resumen text, descripcion text, estado text, fase_temporal text, es_hoy boolean, fecha_inicio timestamp with time zone, fecha_fin timestamp with time zone, timezone text, lugar_nombre text, direccion text, codigo_postal text, municipio text, provincia text, pais text, cartel_url text, banner_url text, tema_visual text, creador_tipo text, organizador_nombre text, mapa_url text, web_oficial_url text, inscripcion_url text, inscripciones_abren_en timestamp with time zone, inscripciones_cierran_en timestamp with time zone, inscripcion_precio_desde numeric, inscripciones_info text, inscripciones_estado text, tickets_url text, tickets_proveedor text, tickets_abren_en timestamp with time zone, tickets_cierran_en timestamp with time zone, ticket_precio_desde numeric, entradas_info text, entradas_estado text, streaming_url text, aforo integer, acceso_info text, main_event_fight_id uuid, main_event_a_nombre text, main_event_b_nombre text, main_event_a_foto_url text, main_event_b_foto_url text, main_event_disciplina text, main_event_peso_texto text, main_event_estado text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 select e.id,e.slug,e.tipo,e.nombre,e.resumen,e.descripcion,e.estado,public.app_kombax_evento_estado_temporal_v164(e.id),
   case when e.fecha_inicio is null then false else (e.fecha_inicio at time zone e.timezone)::date=(now() at time zone e.timezone)::date end,
   e.fecha_inicio,e.fecha_fin,e.timezone,e.lugar_nombre,e.direccion,e.codigo_postal,e.municipio,e.provincia,e.pais,
   e.cartel_url,e.banner_url,e.tema_visual,e.creador_tipo,e.organizador_nombre,
   e.mapa_url,e.web_oficial_url,e.inscripcion_url,e.inscripciones_abren_en,e.inscripciones_cierran_en,e.inscripcion_precio_desde,e.inscripciones_info,public.app_kombax_evento_inscripciones_estado_v173(e.id),
   e.tickets_url,e.tickets_proveedor,e.tickets_abren_en,e.tickets_cierran_en,e.ticket_precio_desde,e.entradas_info,public.app_kombax_evento_entradas_estado_v173(e.id),
   e.streaming_url,e.aforo,e.acceso_info,
   mf.id,mf.a_nombre,mf.b_nombre,mf.a_foto_url,mf.b_foto_url,mf.disciplina,mf.peso_texto,mf.estado
 from public.kombax_eventos_publicos e
 left join lateral (
   select f.id,a.nombre_publico as a_nombre,b.nombre_publico as b_nombre,
     case when a.origen='kombax' then public.app_kombax_social_avatar_url_v063(asp.id) else a.foto_url_externa end as a_foto_url,
     case when b.origen='kombax' then public.app_kombax_social_avatar_url_v063(bsp.id) else b.foto_url_externa end as b_foto_url,
     f.disciplina,f.peso_texto,f.estado
   from public.kombax_evento_combates_publicos f
   join public.kombax_evento_participantes_publicos a on a.id=f.participante_a_id and a.evento_id=f.evento_id and a.estado_inscripcion='aceptada'
   join public.kombax_evento_participantes_publicos b on b.id=f.participante_b_id and b.evento_id=f.evento_id and b.estado_inscripcion='aceptada'
   left join public.kombax_social_perfiles asp on asp.id=a.competidor_social_profile_id
   left join public.kombax_social_perfiles bsp on bsp.id=b.competidor_social_profile_id
   where f.evento_id=e.id and f.visible_publico and a.visible_publico is true and b.visible_publico is true and f.estado<>'cancelado'
   order by f.destacado desc,f.orden nulls last,f.hora_programada nulls last,f.creado_en,f.id
   limit 1
 ) mf on true
 where e.visibilidad='publico'
   and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')
   and (p_tipo is null or p_tipo='' or e.tipo=p_tipo)
   and (p_estado is null or p_estado='' or e.estado=p_estado)
   and (coalesce(trim(p_query),'')='' or lower(concat_ws(' ',e.nombre,e.resumen,e.descripcion,e.organizador_nombre,e.lugar_nombre,e.direccion,e.municipio,e.provincia,e.pais,e.tickets_proveedor)) like '%'||lower(trim(p_query))||'%')
 order by case when public.app_kombax_evento_estado_temporal_v164(e.id)='ahora' then 0 when e.fecha_inicio>=now() then 1 else 2 end,e.fecha_inicio asc nulls last,e.id
 limit least(100,greatest(1,coalesce(p_limit,60)));
$function$;
do $guard$
declare r record; p record;
begin
 for r in select * from (values
 ('public.app_kombax_evento_combates_v161_20212_base(uuid)','85a9521486927fef91f3d63c9313a722','{postgres=X/postgres}'),
 ('public.app_kombax_evento_bundle_v252(uuid,uuid)','d3d166a9aa47f6338811aeebeeccc9b5','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
 ('public.app_kombax_evento_publico_detalle_v173_20212_base(uuid)','ff10ac668b9a5ae1e4ca4cdab1df164f','{postgres=X/postgres}'),
 ('public.app_kombax_eventos_publicos_page_v191(text,text,text,text,integer,text,uuid,integer)','8a0b26a01df342cfa23dc7d421d054d7','{postgres=X/postgres,anon=X/postgres,authenticated=X/postgres}'),
 ('public.app_kombax_eventos_publicos_v173_20212_base(text,text,text,integer)','d163651951bdf63d37b0b27da3f1de25','{postgres=X/postgres}')
 ) x(signature,expected_hash,expected_acl) loop
   select oid,md5(pg_get_functiondef(oid)) as body_hash,proacl::text acl,pg_get_userbyid(proowner) owner,prosecdef into p from pg_proc where oid=to_regprocedure(r.signature);
   if not found or p.body_hash is distinct from r.expected_hash or p.acl is distinct from r.expected_acl or p.owner<>'postgres' or not p.prosecdef then raise exception 'EVENT_PUBLIC_FIGHT_SOURCE_DRIFT: %',r.signature;end if;
 end loop;
end $guard$;
ROLLBACK; -- deliberate operator replacement with COMMIT only after approval and preflight
