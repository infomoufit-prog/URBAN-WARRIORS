-- KOMBAX 20214 REVIEW ONLY: federation license notices must be per license and request.
-- Existing aggregate notification indexes remain unchanged. No data migration or permission grants.
begin;
do $migration$
declare
  target regprocedure := 'public.app_kombax_federation_mutate_fedonly_r263(text,jsonb,uuid)'::regprocedure;
  wrapper regprocedure := 'public.app_kombax_federation_mutate_v200(text,jsonb,uuid)'::regprocedure;
  old_body text;
  original_acl aclitem[];
  original_config text[];
  original_def text;
  old_submit text := $old_submit$   update public.kombax_federation_licenses_v200 set status='submitted',submitted_at=now(),verification_status='pending',updated_at=now() where id=v_id;
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,previous_state,next_state) values(v_license.federation_profile_id,v_id,v_uid,'license.submitted','license',v_id,jsonb_build_object('status',v_license.status),jsonb_build_object('status','submitted'));
   insert into public.notificaciones(club_id,perfil_id,audiencia,clave,tipo,titulo,cuerpo,ruta,datos,creada_por,subject_type,subject_id)
   values(null,null,'perfil','federation.license.submitted','accion','Nueva solicitud de licencia','Se ha recibido un expediente federativo para revisión.','#profiles',jsonb_build_object('license_id',v_id),v_uid,'direct_profile',v_license.federation_profile_id);
   v_result=jsonb_build_object('id',v_id,'status','submitted');$old_submit$;
  new_submit text := $new_submit$   if v_license.status='submitted' then
     -- A business retry with a new request ID is a no-op, not another notification.
     v_result=jsonb_build_object('id',v_id,'status','submitted');
   else
     if v_license.status is null or v_license.status not in ('draft','pending','needs_information') then raise exception 'KOMBAX_LICENSE_NOT_SUBMITTABLE';end if;
     update public.kombax_federation_licenses_v200 set status='submitted',submitted_at=now(),verification_status='pending',updated_at=now() where id=v_id;
     insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,previous_state,next_state) values(v_license.federation_profile_id,v_id,v_uid,'license.submitted','license',v_id,jsonb_build_object('status',v_license.status),jsonb_build_object('status','submitted'));
     insert into public.notificaciones(club_id,perfil_id,audiencia,clave,tipo,titulo,cuerpo,ruta,datos,creada_por,subject_type,subject_id)
     values(null,null,'perfil','federation.license.submitted:'||v_id::text||':'||p_request_id::text,'accion','Nueva solicitud de licencia','Se ha recibido un expediente federativo para revisión.','#profiles',jsonb_build_object('license_id',v_id),v_uid,'direct_profile',v_license.federation_profile_id);
     v_result=jsonb_build_object('id',v_id,'status','submitted');
   end if;$new_submit$;
  old_review text := $old_review$'equipo','federation.license.review','accion'$old_review$;
  new_review text := $new_review$'equipo','federation.license.review:'||v_id::text||':'||p_request_id::text,'accion'$new_review$;
  new_body text;
begin
  select p.prosrc,p.proacl,p.proconfig,pg_get_functiondef(p.oid)
  into strict old_body,original_acl,original_config,original_def
  from pg_catalog.pg_proc p where p.oid=target;
  if md5(old_body) <> '5b1a5b2c5c3f45880d51c8a3f2db7f67'
    or (select md5(prosrc) from pg_catalog.pg_proc where oid=wrapper) <> '5b8e21455dfd94b3d0fdeb63868abc2b'
    or (select not prosecdef from pg_catalog.pg_proc where oid=target)
    or has_function_privilege('authenticated',target,'EXECUTE')
    or has_function_privilege('anon',target,'EXECUTE') then
    raise exception 'KX_FED_LICENSE_REVIEW_SOURCE_DRIFT';
  end if;
  -- Patch exactly the reviewed clauses, retaining the rest of the live function unchanged.
  if (length(old_body)-length(replace(old_body,old_submit,'')))/length(old_submit)<>1
    or (length(old_body)-length(replace(old_body,old_review,'')))/length(old_review)<>1 then
    raise exception 'KX_FED_LICENSE_REVIEW_SOURCE_DRIFT';
  end if;
  new_body := replace(replace(old_body,old_submit,new_submit),old_review,new_review);
  execute replace(original_def,old_body,new_body);
  if (select prosrc from pg_catalog.pg_proc where oid=target) is distinct from new_body
    or (select proacl from pg_catalog.pg_proc where oid=target) is distinct from original_acl
    or (select proconfig from pg_catalog.pg_proc where oid=target) is distinct from original_config
    or has_function_privilege('authenticated',target,'EXECUTE')
    or has_function_privilege('anon',target,'EXECUTE') then
    raise exception 'KX_FED_LICENSE_REVIEW_VERIFY_FAILED';
  end if;
end $migration$;
commit;

