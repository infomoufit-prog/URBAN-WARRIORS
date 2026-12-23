-- Exact production 20200 definitions (read-only metadata acquisition, 23 Dec 2026).
-- Reference/rollback only; DO NOT apply blindly, especially old comment reader if account comments exist.
-- public.app_kombax_commercial_purchase_eligibility_r63; pre-migration EXECUTE authenticated=true, anon=false, service_role=false
CREATE OR REPLACE FUNCTION public.app_kombax_commercial_purchase_eligibility_r63()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=(select auth.uid());v_age jsonb;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  v_age:=kombax_compliance.commercial_age_status_r63(v_uid);
  return jsonb_build_object('eligible',not coalesce((v_age->>'minor')::boolean,false),'age_status',v_age,'rule','KOMBAX_PURCHASE_18_PLUS_R63');
end $function$;

-- public.app_kombax_social_comentarios_v053; pre-migration EXECUTE authenticated=false, anon=false, service_role=true
CREATE OR REPLACE FUNCTION public.app_kombax_social_comentarios_v053(p_publicacion_id uuid, p_limit integer DEFAULT 100)
 RETURNS TABLE(id uuid, parent_id uuid, texto text, estado text, creado_en timestamp with time zone, autor_id uuid, autor_nombre text, autor_slug text, autor_avatar_url text, autor_avatar_path text, autor_verificado boolean, propio boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if not public.app_kombax_social_read_access_r117() then raise exception 'AUTH_REQUIRED';end if;
  if not exists(select 1 from public.kombax_social_publicaciones p where p.id=p_publicacion_id and p.estado='activa') then raise exception 'KOMBAX_POST_NOT_AVAILABLE';end if;
  return query select c.id,c.parent_id,c.texto,c.estado,c.creado_en,sp.id,sp.nombre_publico,sp.slug,
    public.app_kombax_social_avatar_url_v063(sp.id),public.app_kombax_social_avatar_path_v058(sp.id),sp.verificado,public.app_kombax_social_puede_actuar_v051(sp.id)
  from public.kombax_social_comentarios c join public.kombax_social_perfiles sp on sp.id=c.autor_social_id
  where c.publicacion_id=p_publicacion_id and c.estado='active' and sp.estado='activo' and sp.visible
    and not exists(select 1 from public.kombax_social_bloqueos b where b.bloqueador_perfil_id=auth.uid() and b.bloqueado_social_id=sp.id)
  order by coalesce(c.parent_id,c.id),case when c.parent_id is null then 0 else 1 end,c.creado_en,c.id limit least(greatest(coalesce(p_limit,100),1),200);
end $function$;

-- kombax_marketplace.checkout_adult_status_r629; pre-migration EXECUTE authenticated=false, anon=false, service_role=true
CREATE OR REPLACE FUNCTION kombax_marketplace.checkout_adult_status_r629(p_user_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_exists boolean:=false;
  v_count integer:=0;
  v_distinct integer:=0;
  v_minor boolean:=false;
  v_future boolean:=false;
  v_dob date;
  v_age integer;
begin
  if p_user_id is null then return jsonb_build_object('eligible',false,'status','auth_required','reason','KOMBAX_AUTH_REQUIRED'); end if;
  select exists(select 1 from public.perfiles p where p.id=p_user_id) into v_exists;
  if not v_exists then return jsonb_build_object('eligible',false,'status','profile_required','reason','KOMBAX_PROFILE_REQUIRED'); end if;
  with dates as (
    select s.fecha_nacimiento dob from public.socios s where s.perfil_id=p_user_id and s.fecha_nacimiento is not null
    union all
    select d.fecha_nacimiento_verificada dob from public.perfiles_kombax_directos d where d.perfil_id=p_user_id and d.fecha_nacimiento_verificada is not null
  )
  select count(*),count(distinct dob),bool_or(dob>current_date),bool_or(dob>(current_date-interval '18 years')::date),max(dob)
  into v_count,v_distinct,v_future,v_minor,v_dob from dates;
  if v_count=0 then
    return jsonb_build_object('eligible',false,'status','age_unverified','reason','KOMBAX_PURCHASE_AGE_VERIFICATION_REQUIRED','minimum_age',18);
  end if;
  if v_future or v_distinct>1 then
    return jsonb_build_object('eligible',false,'status','age_conflict','reason','KOMBAX_PURCHASE_AGE_DATA_CONFLICT','minimum_age',18);
  end if;
  v_age:=extract(year from age(current_date,v_dob))::integer;
  if v_minor then
    return jsonb_build_object('eligible',false,'status','minor','reason','KOMBAX_PURCHASE_ADULT_REQUIRED','minimum_age',18,'age',v_age);
  end if;
  return jsonb_build_object('eligible',true,'status','adult','reason',null,'minimum_age',18,'age',v_age);
end;
$function$;

