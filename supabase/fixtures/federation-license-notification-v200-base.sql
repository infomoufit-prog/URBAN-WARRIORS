CREATE OR REPLACE FUNCTION public.app_kombax_federation_mutate_fedonly_r263(p_operation text, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_payload jsonb:=coalesce(p_payload,'{}'::jsonb);v_existing public.app_mutation_requests;v_result jsonb:='{}'::jsonb;v_fed uuid;v_club uuid;v_id uuid;v_license public.kombax_federation_licenses_v200;v_status text;v_role text;v_email text;v_code text;v_doc uuid;v_recipient uuid;v_recipient_type text;v_socio public.socios;v_direct public.perfiles_kombax_directos;
begin
 if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
 if p_request_id is null then raise exception 'MUTATION_REQUEST_ID_REQUIRED';end if;
 select * into v_existing from public.app_mutation_requests where request_id=p_request_id;
 if v_existing.request_id is not null then
   if v_existing.user_id<>v_uid or v_existing.operation<>p_operation then raise exception 'MUTATION_REQUEST_ID_REUSED';end if;
   if v_existing.result is not null then return v_existing.result;end if;
 else insert into public.app_mutation_requests(request_id,user_id,club_id,operation) values(p_request_id,v_uid,null,p_operation);end if;

 if p_operation='federation.relationship.save' then
   v_fed=public.app_kombax_uuid_or_null_v070(v_payload->>'federation_profile_id');v_club=public.app_kombax_uuid_or_null_v070(v_payload->>'club_id');v_status=coalesce(nullif(lower(v_payload->>'status'),''),'active');
   if v_fed is null or v_club is null or not exists(select 1 from public.perfiles_kombax_directos d where d.id=v_fed and d.tipo='federacion') then raise exception 'KOMBAX_FEDERATION_RELATION_INVALID';end if;
   if not public.app_kombax_club_federation_staff_v200(v_club) and not public.app_kombax_federation_team_has_capability_v200(v_fed,'federation.clubs.manage') and not public.app_kombax_es_platform_admin_v055() then raise exception 'KOMBAX_FEDERATION_RELATION_ACCESS_DENIED';end if;
   insert into public.kombax_federation_club_relationships_v200(federation_profile_id,club_id,status,relationship_label,private_note,requested_by,approved_by)
   values(v_fed,v_club,v_status,left(coalesce(nullif(btrim(v_payload->>'relationship_label'),''),'afiliado'),80),left(coalesce(v_payload->>'private_note',''),2000),v_uid,case when v_status='active' then v_uid else null end)
   on conflict(federation_profile_id,club_id) do update set status=excluded.status,relationship_label=excluded.relationship_label,private_note=excluded.private_note,approved_by=case when excluded.status='active' then v_uid else public.kombax_federation_club_relationships_v200.approved_by end,updated_at=now() returning id into v_id;
   v_result=jsonb_build_object('id',v_id,'status',v_status);

 elsif p_operation='federation.license.save' then
   v_id=public.app_kombax_uuid_or_null_v070(v_payload->>'id');v_fed=public.app_kombax_uuid_or_null_v070(v_payload->>'federation_profile_id');v_club=public.app_kombax_uuid_or_null_v070(v_payload->>'club_id');
   if v_fed is null or not exists(select 1 from public.perfiles_kombax_directos d where d.id=v_fed and d.tipo='federacion') then raise exception 'KOMBAX_FEDERATION_REQUIRED';end if;
   if v_club is not null and not public.app_kombax_club_federation_staff_v200(v_club) and not public.app_kombax_federation_team_has_capability_v200(v_fed,'federation.licenses.review') and not public.app_kombax_es_platform_admin_v055() then raise exception 'KOMBAX_LICENSE_MANAGE_DENIED';end if;
   if v_club is null and not public.app_kombax_federation_team_has_capability_v200(v_fed,'federation.licenses.review') and not public.app_kombax_es_platform_admin_v055() then raise exception 'KOMBAX_LICENSE_MANAGE_DENIED';end if;
   if v_id is null then
     if public.app_kombax_uuid_or_null_v070(v_payload->>'holder_club_member_id') is not null then
       select * into v_socio from public.socios where id=public.app_kombax_uuid_or_null_v070(v_payload->>'holder_club_member_id');
       if v_socio.id is null or (v_club is not null and v_socio.club_id<>v_club) then raise exception 'KOMBAX_LICENSE_MEMBER_INVALID';end if;
     end if;
     if public.app_kombax_uuid_or_null_v070(v_payload->>'holder_direct_profile_id') is not null then
       select * into v_direct from public.perfiles_kombax_directos where id=public.app_kombax_uuid_or_null_v070(v_payload->>'holder_direct_profile_id');
       if v_direct.id is null then raise exception 'KOMBAX_LICENSE_DIRECT_PROFILE_INVALID';end if;
     end if;
     insert into public.kombax_federation_licenses_v200(federation_profile_id,club_id,holder_profile_id,holder_club_member_id,holder_direct_profile_id,holder_name,discipline,category,license_number,season,issue_date,valid_from,expires_at,status,verification_status,administrative_note,created_by)
     values(v_fed,v_club,public.app_kombax_uuid_or_null_v070(v_payload->>'holder_profile_id'),public.app_kombax_uuid_or_null_v070(v_payload->>'holder_club_member_id'),public.app_kombax_uuid_or_null_v070(v_payload->>'holder_direct_profile_id'),btrim(v_payload->>'holder_name'),btrim(v_payload->>'discipline'),left(coalesce(v_payload->>'category',''),120),nullif(left(btrim(coalesce(v_payload->>'license_number','')),120),''),btrim(v_payload->>'season'),nullif(v_payload->>'issue_date','')::date,nullif(v_payload->>'valid_from','')::date,nullif(v_payload->>'expires_at','')::date,coalesce(nullif(v_payload->>'status',''),'draft'),coalesce(nullif(v_payload->>'verification_status',''),'pending'),left(coalesce(v_payload->>'administrative_note',''),3000),v_uid) returning * into v_license;
     v_id=v_license.id;
   else
     select * into v_license from public.kombax_federation_licenses_v200 where id=v_id for update;
     if v_license.id is null then raise exception 'KOMBAX_LICENSE_NOT_FOUND';end if;
     if v_license.federation_profile_id<>v_fed then raise exception 'KOMBAX_CROSS_FEDERATION_DENIED';end if;
     update public.kombax_federation_licenses_v200 set discipline=btrim(v_payload->>'discipline'),category=left(coalesce(v_payload->>'category',''),120),license_number=nullif(left(btrim(coalesce(v_payload->>'license_number','')),120),''),season=btrim(v_payload->>'season'),issue_date=nullif(v_payload->>'issue_date','')::date,valid_from=nullif(v_payload->>'valid_from','')::date,expires_at=nullif(v_payload->>'expires_at','')::date,administrative_note=left(coalesce(v_payload->>'administrative_note',''),3000),updated_at=now() where id=v_id;
   end if;
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,detail) values(v_fed,v_id,v_uid,'license.save','license',v_id,jsonb_build_object('club_id',v_club));
   v_result=jsonb_build_object('id',v_id);

 elsif p_operation='federation.license.submit' then
   v_id=public.app_kombax_uuid_or_null_v070(v_payload->>'license_id');select * into v_license from public.kombax_federation_licenses_v200 where id=v_id for update;
   if v_license.id is null then raise exception 'KOMBAX_LICENSE_NOT_FOUND';end if;
   if not ((v_license.club_id is not null and public.app_kombax_club_federation_staff_v200(v_license.club_id)) or public.app_kombax_license_holder_owned_v200(v_id) or public.app_kombax_es_platform_admin_v055()) then raise exception 'KOMBAX_LICENSE_SUBMIT_DENIED';end if;
   update public.kombax_federation_licenses_v200 set status='submitted',submitted_at=now(),verification_status='pending',updated_at=now() where id=v_id;
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,previous_state,next_state) values(v_license.federation_profile_id,v_id,v_uid,'license.submitted','license',v_id,jsonb_build_object('status',v_license.status),jsonb_build_object('status','submitted'));
   insert into public.notificaciones(club_id,perfil_id,audiencia,clave,tipo,titulo,cuerpo,ruta,datos,creada_por,subject_type,subject_id)
   values(null,null,'perfil','federation.license.submitted','accion','Nueva solicitud de licencia','Se ha recibido un expediente federativo para revisión.','#profiles',jsonb_build_object('license_id',v_id),v_uid,'direct_profile',v_license.federation_profile_id);
   v_result=jsonb_build_object('id',v_id,'status','submitted');

 elsif p_operation='federation.license.review' then
   v_id=public.app_kombax_uuid_or_null_v070(v_payload->>'license_id');v_status=lower(btrim(v_payload->>'status'));select * into v_license from public.kombax_federation_licenses_v200 where id=v_id for update;
   if v_license.id is null then raise exception 'KOMBAX_LICENSE_NOT_FOUND';end if;
   if not public.app_kombax_federation_team_has_capability_v200(v_license.federation_profile_id,case when v_status in ('active','rejected','suspended','expired','cancelled') then 'federation.licenses.approve' else 'federation.licenses.review' end) then raise exception 'KOMBAX_LICENSE_REVIEW_DENIED';end if;
   if v_status not in ('under_review','needs_information','active','rejected','suspended','expired','cancelled') then raise exception 'KOMBAX_LICENSE_STATUS_INVALID';end if;
   update public.kombax_federation_licenses_v200 set status=v_status,verification_status=case when v_status='active' then 'verified' when v_status='rejected' then 'rejected' else verification_status end,reviewed_at=now(),reviewed_by=v_uid,issue_date=case when v_status='active' then coalesce(issue_date,current_date) else issue_date end,administrative_note=left(coalesce(v_payload->>'administrative_note',administrative_note),3000),updated_at=now() where id=v_id;
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,previous_state,next_state) values(v_license.federation_profile_id,v_id,v_uid,'license.review','license',v_id,jsonb_build_object('status',v_license.status),jsonb_build_object('status',v_status));
   if v_license.club_id is not null then insert into public.notificaciones(club_id,audiencia,clave,tipo,titulo,cuerpo,ruta,datos,creada_por) values(v_license.club_id,'equipo','federation.license.review','accion','Actualización de licencia','La Federación ha actualizado el estado de una licencia.','#licenses',jsonb_build_object('license_id',v_id,'status',v_status),v_uid);end if;
   v_result=jsonb_build_object('id',v_id,'status',v_status);

 elsif p_operation='federation.document.register' then
   v_id=public.app_kombax_uuid_or_null_v070(v_payload->>'license_id');select * into v_license from public.kombax_federation_licenses_v200 where id=v_id;
   if v_license.id is null or not public.app_kombax_license_can_read_v200(v_id) then raise exception 'KOMBAX_LICENSE_DOCUMENT_DENIED';end if;
   if split_part(coalesce(v_payload->>'storage_path',''),'/',1)<>v_uid::text then raise exception 'KOMBAX_DOCUMENT_PATH_INVALID';end if;
   insert into public.kombax_federation_license_documents_v200(license_id,storage_path,file_name,mime_type,size_bytes,document_type,uploaded_by)
   values(v_id,v_payload->>'storage_path',left(btrim(v_payload->>'file_name'),220),v_payload->>'mime_type',(v_payload->>'size_bytes')::bigint,left(coalesce(nullif(btrim(v_payload->>'document_type'),''),'administrative'),80),v_uid) returning id into v_doc;
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id) values(v_license.federation_profile_id,v_id,v_uid,'document.register','document',v_doc);
   v_result=jsonb_build_object('id',v_doc,'storage_path',v_payload->>'storage_path');

 elsif p_operation='federation.document.share' then
   v_doc=public.app_kombax_uuid_or_null_v070(v_payload->>'document_id');v_recipient=public.app_kombax_uuid_or_null_v070(v_payload->>'recipient_id');v_recipient_type=lower(btrim(v_payload->>'recipient_type'));
   select l.* into v_license from public.kombax_federation_license_documents_v200 d join public.kombax_federation_licenses_v200 l on l.id=d.license_id where d.id=v_doc;
   if v_license.id is null or not public.app_kombax_license_can_read_v200(v_license.id) then raise exception 'KOMBAX_DOCUMENT_SHARE_DENIED';end if;
   if v_recipient is null or v_recipient_type not in ('federation','club','profile','professional_profile') then raise exception 'KOMBAX_DOCUMENT_RECIPIENT_INVALID';end if;
   if v_recipient_type='federation' and v_recipient<>v_license.federation_profile_id then raise exception 'KOMBAX_CROSS_FEDERATION_DENIED';end if;
   insert into public.kombax_federation_license_document_shares_v200(document_id,recipient_type,recipient_id,purpose,granted_by) values(v_doc,v_recipient_type,v_recipient,left(coalesce(v_payload->>'purpose','administrative'),120),v_uid)
   on conflict(document_id,recipient_type,recipient_id) do update set revoked_at=null,purpose=excluded.purpose,granted_by=v_uid,granted_at=now();
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,detail) values(v_license.federation_profile_id,v_license.id,v_uid,'document.share','document',v_doc,jsonb_build_object('recipient_type',v_recipient_type,'recipient_id',v_recipient));
   v_result=jsonb_build_object('document_id',v_doc,'shared',true);

 elsif p_operation='federation.license.share' then
   v_id=public.app_kombax_uuid_or_null_v070(v_payload->>'license_id');v_recipient=public.app_kombax_uuid_or_null_v070(v_payload->>'recipient_id');v_recipient_type=lower(btrim(v_payload->>'recipient_type'));select * into v_license from public.kombax_federation_licenses_v200 where id=v_id;
   if v_license.id is null or not public.app_kombax_license_can_read_v200(v_id) then raise exception 'KOMBAX_LICENSE_SHARE_DENIED';end if;
   if v_recipient is null or v_recipient_type not in ('club','profile','professional_profile') then raise exception 'KOMBAX_LICENSE_RECIPIENT_INVALID';end if;
   insert into public.kombax_federation_license_shares_v200(license_id,recipient_type,recipient_id,purpose,granted_by) values(v_id,v_recipient_type,v_recipient,left(coalesce(v_payload->>'purpose','administrative'),120),v_uid)
   on conflict(license_id,recipient_type,recipient_id) do update set revoked_at=null,purpose=excluded.purpose,granted_by=v_uid,granted_at=now();
   insert into public.kombax_federation_license_audit_v200(federation_profile_id,license_id,actor_profile_id,action,entity_type,entity_id,detail) values(v_license.federation_profile_id,v_id,v_uid,'license.share','license',v_id,jsonb_build_object('recipient_type',v_recipient_type,'recipient_id',v_recipient));
   v_result=jsonb_build_object('license_id',v_id,'shared',true);

 elsif p_operation='federation.team.invite' then
   v_fed=public.app_kombax_uuid_or_null_v070(v_payload->>'federation_profile_id');v_email=lower(btrim(v_payload->>'email'));v_role=lower(btrim(v_payload->>'role'));
   if not public.app_kombax_federation_team_has_capability_v200(v_fed,'federation.team.manage') then raise exception 'KOMBAX_FEDERATION_TEAM_MANAGE_REQUIRED';end if;
   if v_email='' or position('@' in v_email)<2 or v_role not in ('presidencia','secretaria','tesoreria','coordinacion','junta_directiva','colaborador') then raise exception 'KOMBAX_FEDERATION_INVITATION_INVALID';end if;
   update public.kombax_federation_team_invitations_v200 set status='revoked',updated_at=now() where federation_profile_id=v_fed and lower(email)=v_email and status='pending';
   v_code=public.app_kombax_federation_invitation_code_v200();
   insert into public.kombax_federation_team_invitations_v200(federation_profile_id,email,nombre_destinatario,role_code,code,invited_by,expires_at) values(v_fed,v_email,nullif(left(btrim(coalesce(v_payload->>'name','')),160),''),v_role,v_code,v_uid,now()+interval '7 days') returning id into v_id;
   v_result=jsonb_build_object('id',v_id,'code',v_code,'email',v_email,'role',v_role,'status','pending');

 elsif p_operation='federation.team.respond' then
   v_id=public.app_kombax_uuid_or_null_v070(v_payload->>'invitation_id');v_status=lower(btrim(v_payload->>'status'));if v_status not in ('accepted','rejected') then raise exception 'KOMBAX_FEDERATION_INVITATION_RESPONSE_INVALID';end if;
   select federation_profile_id,email,role_code,code into v_fed,v_email,v_role,v_code from public.kombax_federation_team_invitations_v200 where id=v_id and status='pending' for update;
   if v_fed is null then raise exception 'KOMBAX_FEDERATION_INVITATION_NOT_PENDING';end if;
   if lower(v_email)<>lower(coalesce(auth.jwt()->>'email','')) then raise exception 'KOMBAX_FEDERATION_INVITATION_EMAIL_MISMATCH';end if;
   if exists(select 1 from public.kombax_federation_team_invitations_v200 where id=v_id and expires_at<=now()) then update public.kombax_federation_team_invitations_v200 set status='expired',updated_at=now() where id=v_id;raise exception 'KOMBAX_FEDERATION_INVITATION_EXPIRED';end if;
   update public.kombax_federation_team_invitations_v200 set status=v_status,accepted_by=case when v_status='accepted' then v_uid else null end,accepted_at=case when v_status='accepted' then now() else null end,updated_at=now() where id=v_id;
   if v_status='accepted' then
     insert into public.kombax_federation_team_v200(federation_profile_id,perfil_id,role_code,status,added_by,accepted_at) values(v_fed,v_uid,v_role,'active',v_uid,now())
     on conflict(federation_profile_id,perfil_id) do update set role_code=excluded.role_code,status='active',revoked_at=null,updated_at=now();
     insert into public.kombax_perfil_gestores(perfil_directo_id,perfil_id,rol,estado,concedido_por) values(v_fed,v_uid,'viewer','activo',v_uid)
     on conflict(perfil_directo_id,perfil_id) do update set rol='viewer',estado='activo',concedido_por=excluded.concedido_por,actualizado_en=now();
   end if;
   v_result=jsonb_build_object('id',v_id,'status',v_status,'federation_profile_id',v_fed,'role',v_role);

 elsif p_operation='federation.team.revoke' then
   v_fed=public.app_kombax_uuid_or_null_v070(v_payload->>'federation_profile_id');v_recipient=public.app_kombax_uuid_or_null_v070(v_payload->>'perfil_id');
   if not public.app_kombax_federation_team_has_capability_v200(v_fed,'federation.team.manage') then raise exception 'KOMBAX_FEDERATION_TEAM_MANAGE_REQUIRED';end if;
   update public.kombax_federation_team_v200 set status='revoked',revoked_at=now(),updated_at=now() where federation_profile_id=v_fed and perfil_id=v_recipient and status='active';
   update public.kombax_perfil_gestores set estado='revocado',actualizado_en=now() where perfil_directo_id=v_fed and perfil_id=v_recipient and rol='viewer';
   v_result=jsonb_build_object('perfil_id',v_recipient,'status','revoked');

 else raise exception 'KOMBAX_FEDERATION_OPERATION_NOT_ALLOWED';
 end if;

 v_result=jsonb_build_object('ok',true,'operation',p_operation,'request_id',p_request_id,'data',coalesce(v_result,'{}'::jsonb));
 update public.app_mutation_requests set result=v_result,completed_at=now() where request_id=p_request_id;
 return v_result;
exception when others then
 delete from public.app_mutation_requests where request_id=p_request_id and result is null;
 raise;
end $function$
;
REVOKE ALL ON FUNCTION public.app_kombax_federation_mutate_fedonly_r263(text,jsonb,uuid) FROM public,authenticated,anon;
CREATE OR REPLACE FUNCTION public.app_kombax_federation_mutate_v200(p_operation text, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_payload jsonb := coalesce(p_payload,'{}'::jsonb);
  v_sentinel constant uuid := '00000000-0000-4000-8000-000000000263';
  v_fed uuid;
  v_club uuid;
  v_member uuid;
  v_id uuid;
  v_doc uuid;
  v_license public.kombax_federation_licenses_v200%ROWTYPE;
  v_socio public.socios%ROWTYPE;
  v_previous jsonb;
  v_result jsonb;
  v_old public.app_mutation_requests%ROWTYPE;
  v_discipline text;
  v_season text;
  v_category text;
  v_license_number text;
  v_valid_from date;
  v_expires_at date;
  v_storage text;
  v_file text;
  v_mime text;
  v_bytes bigint;
  v_doc_type text;
BEGIN
  -- Federation-native actions remain handled by the original implementation.
  IF p_operation='federation.license.save' THEN
    v_fed := public.app_kombax_uuid_or_null_v070(v_payload->>'federation_profile_id');
    IF v_fed IS DISTINCT FROM v_sentinel THEN
      RETURN public.app_kombax_federation_mutate_fedonly_r263(p_operation,p_payload,p_request_id);
    END IF;
  ELSIF p_operation IN (
    'federation.license.submit','federation.license.review',
    'federation.license.share','federation.document.register',
    'federation.document.share'
  ) THEN
    v_id := public.app_kombax_uuid_or_null_v070(
      CASE
        WHEN p_operation IN ('federation.license.submit','federation.license.review','federation.license.share')
          THEN v_payload->>'license_id'
        ELSE NULL
      END
    );
    IF p_operation='federation.document.register' THEN
      v_id:=public.app_kombax_uuid_or_null_v070(v_payload->>'license_id');
    ELSIF p_operation='federation.document.share' THEN
      SELECT d.license_id INTO v_id FROM public.kombax_federation_license_documents_v200 d
      WHERE d.id=public.app_kombax_uuid_or_null_v070(v_payload->>'document_id');
    END IF;

    SELECT * INTO v_license FROM public.kombax_federation_licenses_v200 WHERE id=v_id;
    IF v_license.id IS NULL OR v_license.federation_profile_id IS NOT NULL THEN
      RETURN public.app_kombax_federation_mutate_fedonly_r263(p_operation,p_payload,p_request_id);
    END IF;

    IF p_operation='federation.document.share' THEN
      RAISE EXCEPTION 'REGISTRO_INTERNO_SIN_FEDERACION: no se puede compartir con federación. Desmarca la opción de compartir.';
    END IF;

    IF p_operation <> 'federation.document.register' THEN
      RAISE EXCEPTION 'REGISTRO_INTERNO_SIN_FEDERACION: no se puede enviar, revisar ni compartir como licencia federativa.';
    END IF;
    -- Document registration is handled below, ensuring it remains private.
  ELSE
    RETURN public.app_kombax_federation_mutate_fedonly_r263(p_operation,p_payload,p_request_id);
  END IF;

  IF v_uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;
  IF p_request_id IS NULL THEN RAISE EXCEPTION 'MUTATION_REQUEST_ID_REQUIRED'; END IF;

  SELECT * INTO v_old FROM public.app_mutation_requests WHERE request_id=p_request_id FOR UPDATE;
  IF FOUND THEN
    IF v_old.user_id<>v_uid OR v_old.operation<>p_operation THEN
      RAISE EXCEPTION 'MUTATION_REQUEST_ID_REUSED';
    END IF;
    IF v_old.result IS NOT NULL THEN RETURN v_old.result; END IF;
  ELSE
    INSERT INTO public.app_mutation_requests(request_id,user_id,club_id,operation)
    VALUES(p_request_id,v_uid,NULL,p_operation);
  END IF;

  IF p_operation='federation.license.save' THEN
    v_club:=public.app_kombax_uuid_or_null_v070(v_payload->>'club_id');
    v_member:=public.app_kombax_uuid_or_null_v070(v_payload->>'holder_club_member_id');
    v_id:=public.app_kombax_uuid_or_null_v070(v_payload->>'id');
    IF v_club IS NULL OR v_member IS NULL THEN
      RAISE EXCEPTION 'CLUB_AND_MEMBER_REQUIRED';
    END IF;
    IF NOT (public.app_kombax_club_federation_staff_v200(v_club)
      OR public.app_kombax_es_platform_admin_v055()) THEN
      RAISE EXCEPTION 'CLUB_LICENSE_MANAGE_DENIED';
    END IF;
    SELECT * INTO v_socio FROM public.socios WHERE id=v_member AND club_id=v_club;
    IF NOT FOUND OR v_socio.estado NOT IN ('activo','prealta') THEN
      RAISE EXCEPTION 'CLUB_LICENSE_MEMBER_INVALID';
    END IF;
    v_discipline:=btrim(coalesce(v_payload->>'discipline',''));
    v_category:=btrim(coalesce(v_payload->>'category',''));
    v_season:=btrim(coalesce(v_payload->>'season',''));
    v_license_number:=nullif(btrim(coalesce(v_payload->>'license_number','')),'');
    IF length(v_discipline) NOT BETWEEN 2 AND 120 OR length(v_season) NOT BETWEEN 2 AND 40
      OR length(v_category)>120 OR length(coalesce(v_license_number,''))>120 THEN
      RAISE EXCEPTION 'CLUB_LICENSE_FIELD_INVALID';
    END IF;
    v_valid_from:=nullif(v_payload->>'valid_from','')::date;
    v_expires_at:=nullif(v_payload->>'expires_at','')::date;
    IF v_valid_from IS NOT NULL AND v_expires_at IS NOT NULL
      AND v_expires_at<v_valid_from THEN
      RAISE EXCEPTION 'CLUB_LICENSE_DATE_RANGE_INVALID';
    END IF;

    IF v_id IS NULL THEN
      INSERT INTO public.kombax_federation_licenses_v200(
        federation_profile_id,club_id,holder_profile_id,holder_club_member_id,
        holder_name,discipline,category,license_number,season,
        valid_from,expires_at,status,verification_status,created_by
      ) VALUES(
        NULL,v_club,v_socio.perfil_id,v_socio.id,
        left(btrim(concat_ws(' ',v_socio.nombre,v_socio.apellidos)),180),
        v_discipline,v_category,v_license_number,v_season,
        v_valid_from,v_expires_at,'Registrada por el club','pending',v_uid
      ) RETURNING * INTO v_license;
    ELSE
      SELECT * INTO v_license FROM public.kombax_federation_licenses_v200
      WHERE id=v_id FOR UPDATE;
      IF NOT FOUND OR v_license.club_id<>v_club OR v_license.federation_profile_id IS NOT NULL
        OR v_license.holder_club_member_id<>v_member THEN
        RAISE EXCEPTION 'CLUB_LICENSE_UPDATE_DENIED';
      END IF;
      v_previous:=to_jsonb(v_license);
      UPDATE public.kombax_federation_licenses_v200
      SET discipline=v_discipline,category=v_category,
        license_number=v_license_number,season=v_season,
        valid_from=v_valid_from,expires_at=v_expires_at,updated_at=now()
      WHERE id=v_id RETURNING * INTO v_license;
    END IF;

    INSERT INTO public.auditoria(
      club_id,usuario_id,accion,entidad,registro_id,datos_anteriores,datos_nuevos
    ) VALUES(
      v_club,v_uid,'CLUB_LICENSE_SAVE_INTERNAL','kombax_federation_licenses_v200',
      v_license.id::text,v_previous,to_jsonb(v_license)
    );
    v_result:=jsonb_build_object('id',v_license.id,'status',v_license.status,
      'federation_profile_id',NULL,'internal',true);

  ELSIF p_operation='federation.document.register' THEN
    IF NOT (public.app_kombax_club_federation_staff_v200(v_license.club_id)
      OR public.app_kombax_es_platform_admin_v055()) THEN
      RAISE EXCEPTION 'CLUB_LICENSE_DOCUMENT_ACCESS_DENIED';
    END IF;
    v_storage:=btrim(coalesce(v_payload->>'storage_path',''));
    v_file:=btrim(coalesce(v_payload->>'file_name',''));
    v_mime:=btrim(coalesce(v_payload->>'mime_type',''));
    v_bytes:=nullif(v_payload->>'size_bytes','')::bigint;
    v_doc_type:=coalesce(nullif(btrim(v_payload->>'document_type'),''),'license_document');
    IF split_part(v_storage,'/',1)<>v_uid::text
       OR v_mime NOT IN ('application/pdf','image/jpeg','image/png')
       OR v_bytes IS NULL OR v_bytes<=0 OR v_bytes>10485760
       OR length(v_file) NOT BETWEEN 1 AND 220
       OR length(v_doc_type)>80 THEN
      RAISE EXCEPTION 'CLUB_LICENSE_DOCUMENT_INVALID';
    END IF;
    INSERT INTO public.kombax_federation_license_documents_v200(
      license_id,storage_path,file_name,mime_type,size_bytes,document_type,uploaded_by
    ) VALUES(v_license.id,v_storage,v_file,v_mime,v_bytes,v_doc_type,v_uid)
    RETURNING id INTO v_doc;
    INSERT INTO public.auditoria(
      club_id,usuario_id,accion,entidad,registro_id,datos_nuevos
    ) VALUES(v_license.club_id,v_uid,'CLUB_LICENSE_DOCUMENT_REGISTER',
      'kombax_federation_license_documents_v200',v_doc::text,
      jsonb_build_object('license_id',v_license.id,'private',true,'document_type',v_doc_type)
    );
    v_result:=jsonb_build_object('id',v_doc,'storage_path',v_storage,'private',true);
  ELSE
    RAISE EXCEPTION 'CLUB_LICENSE_OPERATION_UNSUPPORTED';
  END IF;

  v_result:=jsonb_build_object(
    'ok',true,'operation',p_operation,'request_id',p_request_id,'data',v_result
  );
  UPDATE public.app_mutation_requests
    SET result=v_result, completed_at=now() WHERE request_id=p_request_id;
  RETURN v_result;
END $function$
;
REVOKE ALL ON FUNCTION public.app_kombax_federation_mutate_v200(text,jsonb,uuid) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.app_kombax_federation_mutate_v200(text,jsonb,uuid) TO authenticated;
