-- REVIEW ONLY: 20247 exact live contract repair. No automatic application.
-- Preserve inquiry IDs, contents, publication/checkout flags. Global moderators and support-only grants are not seller participants.
BEGIN;
DO $guard$
BEGIN
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_inquiry_messages_r58(uuid,integer)') and md5(prosrc)='5d1d4f7bd35800a0ad49854d4549fc6a') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_inquiry_send_r58(uuid,text)') and md5(prosrc)='e9df614e31b1298f526635c38ba89474') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_provider_inquiries_r58(uuid,integer)') and md5(prosrc)='95ce421a0618f12f473448d34032237c') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_puede_gestionar_v045(uuid)') and md5(prosrc)='6c32c6ba956efd6ab67e66983f40f905') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_puede_gestionar_perfil_v070(uuid,text)') and md5(prosrc)='08d4f216e77503ca18616bae9c598324') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kx_showcase_history_r329(uuid,integer)') and md5(prosrc)='f155c8f719b2f1443c6dfdf4447f44c2') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_my_inquiries_r58(integer)') and md5(prosrc)='4b2c3f29157bd0ba2dd2cef0dc99cffc') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_inquiry_request_r58(uuid,text)') and md5(prosrc)='9d2f3c96ed02784dfde60d2c333df617') then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
  if exists(select 1 from pg_proc p where p.oid in (to_regprocedure('public.app_kombax_showcase_inquiry_request_r58(uuid,text)'),to_regprocedure('public.app_kombax_showcase_inquiry_messages_r58(uuid,integer)'),to_regprocedure('public.app_kombax_showcase_inquiry_send_r58(uuid,text)'),to_regprocedure('public.app_kombax_showcase_provider_inquiries_r58(uuid,integer)'),to_regprocedure('public.app_kombax_showcase_my_inquiries_r58(integer)'),to_regprocedure('public.app_kx_showcase_history_r329(uuid,integer)')) and (not has_function_privilege('authenticated',p.oid,'execute') or has_function_privilege('anon',p.oid,'execute') or has_function_privilege('service_role',p.oid,'execute'))) then raise exception 'SHOWCASE_PRIVATE_INQUIRY_ACL_DRIFT';end if;
  if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('kombax_showcase_inquiries_r58','kombax_showcase_inquiry_messages_r58') and c.relrowsecurity and not has_table_privilege('authenticated',c.oid,'select') and not has_table_privilege('authenticated',c.oid,'insert') and not has_table_privilege('anon',c.oid,'select') and not has_table_privilege('service_role',c.oid,'select'))<>2 then raise exception 'SHOWCASE_PRIVATE_INQUIRY_ACL_DRIFT';end if;
  if to_regnamespace('kx_showcase_inquiry_private') is not null then raise exception 'SHOWCASE_PRIVATE_INQUIRY_BASE_DRIFT';end if;
END $guard$;
create schema kx_showcase_inquiry_private;
revoke all on schema kx_showcase_inquiry_private from public,anon,authenticated,service_role;
create function kx_showcase_inquiry_private.provider_manager_20247(p_provider_id uuid) returns boolean language sql stable security definer set search_path to '' as $function$
  select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true' and (exists(select 1 from public.kombax_showcase_marcas m where m.id=p_provider_id and m.perfil_directo_id is not null and exists(select 1 from public.perfiles_kombax_directos d where d.id=m.perfil_directo_id and (d.perfil_id=auth.uid() or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=auth.uid() and g.estado='activo' and g.rol in ('owner','admin','editor')))))
    or exists(select 1 from public.kombax_showcase_gestores g join public.kombax_showcase_marcas gm on gm.id=g.marca_id where g.marca_id=p_provider_id and g.perfil_id=auth.uid() and g.activo and (gm.sujeto_tipo<>'club' or (coalesce(kombax_commercial.active_plan_r64('club',gm.club_id),'') in('club','premium','enterprise','club_saas','club_pro') or exists(select 1 from public.kombax_solicitudes_alta a where a.club_id=gm.club_id and a.tipo='club' and a.estado='verified'))))
    or exists(select 1 from public.kombax_showcase_marcas m join public.perfiles_kombax_directos d on d.id=m.perfil_directo_id join public.kombax_entitlements e on e.sujeto_tipo='perfil_directo' and e.sujeto_id=d.id and e.capacidad_clave='showcase.publish' and e.activa and e.inicia_en<=now() and (e.termina_en is null or e.termina_en>now()) where m.id=p_provider_id and m.sujeto_tipo='marca' and d.perfil_id=auth.uid() and d.tipo='marca' and d.estado='activo' and d.verificacion_estado='verificado')
    or exists(select 1 from public.kombax_showcase_marcas m join public.miembros_club mc on mc.club_id=m.club_id where m.id=p_provider_id and m.sujeto_tipo='club' and mc.perfil_id=auth.uid() and mc.activo and (mc.rol in ('direccion','secretaria','comunicacion') or coalesce(mc.coordinacion,false)) and (coalesce(kombax_commercial.active_plan_r64('club',m.club_id),'') in('club','premium','enterprise','club_saas','club_pro') or exists(select 1 from public.kombax_solicitudes_alta a where a.club_id=m.club_id and a.tipo='club' and a.estado='verified'))));
$function$;
revoke all on function kx_showcase_inquiry_private.provider_manager_20247(uuid) from public,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.app_kombax_showcase_inquiry_messages_r58(p_inquiry_id uuid, p_limit integer DEFAULT 150)
 RETURNS TABLE(id uuid, autor_perfil_id uuid, autor_nombre text, texto text, creado_en timestamp with time zone, propio boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_i public.kombax_showcase_inquiries_r58;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
  select i.* into v_i from public.kombax_showcase_inquiries_r58 i where i.id=p_inquiry_id;
  if v_i.id is null then raise exception 'SHOWCASE_INQUIRY_NOT_FOUND';end if;
  if v_i.account_id<>auth.uid() and not coalesce(kx_showcase_inquiry_private.provider_manager_20247(v_i.marca_id),false) then raise exception 'SHOWCASE_INQUIRY_FORBIDDEN';end if;
  return query select x.id,x.autor_perfil_id,concat_ws(' ',p.nombre,p.apellidos),x.texto,x.creado_en,x.autor_perfil_id=auth.uid()
  from public.kombax_showcase_inquiry_messages_r58 x join public.perfiles p on p.id=x.autor_perfil_id
  where x.inquiry_id=p_inquiry_id order by x.creado_en,x.id limit least(greatest(coalesce(p_limit,150),1),300);
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_showcase_inquiry_send_r58(p_inquiry_id uuid, p_mensaje text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_text text:=btrim(coalesce(p_mensaje,''));v_i public.kombax_showcase_inquiries_r58;v_id uuid;
begin
  if v_uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
  if char_length(v_text)<2 or char_length(v_text)>1000 then raise exception 'KOMBAX_SHOWCASE_INQUIRY_TEXT_INVALID';end if;
  select i.* into v_i from public.kombax_showcase_inquiries_r58 i where i.id=p_inquiry_id for update;
  if v_i.id is null then raise exception 'SHOWCASE_INQUIRY_NOT_FOUND';end if;
  if v_i.account_id<>v_uid and not coalesce(kx_showcase_inquiry_private.provider_manager_20247(v_i.marca_id),false) then raise exception 'SHOWCASE_INQUIRY_FORBIDDEN';end if;
  insert into public.kombax_showcase_inquiry_messages_r58(inquiry_id,autor_perfil_id,texto) values(v_i.id,v_uid,v_text) returning id into v_id;
  update public.kombax_showcase_inquiries_r58 set estado=case when v_uid=account_id then 'abierta' else 'respondida' end,actualizada_en=now() where id=v_i.id;
  return jsonb_build_object('ok',true,'id',v_id,'inquiry_id',v_i.id,'channel','showcase');
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_showcase_provider_inquiries_r58(p_marca_id uuid, p_limit integer DEFAULT 80)
 RETURNS TABLE(id uuid, elemento_id uuid, producto_nombre text, account_id uuid, account_nombre text, estado text, actualizada_en timestamp with time zone, mensajes bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if not coalesce(kx_showcase_inquiry_private.provider_manager_20247(p_marca_id),false) then raise exception 'SHOWCASE_MANAGEMENT_REQUIRED';end if;
  return query select i.id,i.elemento_id,e.nombre,i.account_id,concat_ws(' ',p.nombre,p.apellidos),i.estado,i.actualizada_en,
    (select count(*) from public.kombax_showcase_inquiry_messages_r58 x where x.inquiry_id=i.id)
  from public.kombax_showcase_inquiries_r58 i
  join public.kombax_showcase_elementos e on e.id=i.elemento_id
  join public.perfiles p on p.id=i.account_id
  where i.marca_id=p_marca_id order by i.actualizada_en desc limit least(greatest(coalesce(p_limit,80),1),150);
end $function$;
revoke all on function public.app_kombax_showcase_inquiry_messages_r58(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_showcase_inquiry_messages_r58(uuid,integer) to authenticated;
revoke all on function public.app_kombax_showcase_inquiry_send_r58(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_showcase_inquiry_send_r58(uuid,text) to authenticated;
revoke all on function public.app_kombax_showcase_provider_inquiries_r58(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_showcase_provider_inquiries_r58(uuid,integer) to authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_showcase_history_r329(p_inquiry_id uuid, p_limit integer DEFAULT 150)
 RETURNS TABLE(id uuid, autor_perfil_id uuid, autor_nombre text, texto text, creado_en timestamp with time zone, propio boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_uid uuid:=auth.uid();
BEGIN
 IF v_uid IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false')='true' OR NOT EXISTS (
   SELECT 1 FROM public.kombax_showcase_inquiries_r58 i
   WHERE i.id=p_inquiry_id AND (i.account_id=v_uid OR coalesce(kx_showcase_inquiry_private.provider_manager_20247(i.marca_id),false))
 ) THEN RAISE EXCEPTION 'SHOWCASE_INQUIRY_FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT recent.id,recent.autor_perfil_id,recent.autor_nombre,recent.texto,recent.creado_en,recent.propio
 FROM (
   SELECT m.id,m.autor_perfil_id,concat_ws(' ',p.nombre,p.apellidos) autor_nombre,
          m.texto,m.creado_en,m.autor_perfil_id=v_uid propio
   FROM public.kombax_showcase_inquiry_messages_r58 m
   JOIN public.perfiles p ON p.id=m.autor_perfil_id
   WHERE m.inquiry_id=p_inquiry_id
   ORDER BY m.creado_en DESC,m.id DESC
   LIMIT least(greatest(coalesce(p_limit,150),1),300)
 ) recent ORDER BY recent.creado_en,recent.id;
END $function$;
revoke all on function public.app_kx_showcase_history_r329(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_history_r329(uuid,integer) to authenticated;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_my_inquiries_r58(p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, elemento_id uuid, marca_id uuid, producto_nombre text, marca_nombre text, imagen_url text, estado text, actualizada_en timestamp with time zone, mensajes bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select i.id,i.elemento_id,i.marca_id,e.nombre,m.nombre,e.imagen_url,i.estado,i.actualizada_en,
    (select count(*) from public.kombax_showcase_inquiry_messages_r58 x where x.inquiry_id=i.id)
  from public.kombax_showcase_inquiries_r58 i
  join public.kombax_showcase_elementos e on e.id=i.elemento_id
  join public.kombax_showcase_marcas m on m.id=i.marca_id
  where i.account_id=auth.uid() and auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
  order by i.actualizada_en desc limit least(greatest(coalesce(p_limit,50),1),100);
$function$;
revoke all on function public.app_kombax_showcase_my_inquiries_r58(integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_showcase_my_inquiries_r58(integer) to authenticated;
COMMIT;
