-- REVIEW ONLY. New sheets clarify scope; never rewrite any signed or pending historical sheet.
BEGIN;
CREATE TABLE kx_enrollment_sheet_private.card_scope_gate_20236(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_enrollment_sheet_private.card_scope_gate_20236(singleton,enabled) VALUES(true,false);
ALTER TABLE kx_enrollment_sheet_private.card_scope_gate_20236 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_enrollment_sheet_private.card_scope_gate_20236 FROM PUBLIC,anon,authenticated,service_role;
DO $$ DECLARE d text;BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_enrollment_sheet_private.snapshot(uuid,uuid,jsonb)')) IS DISTINCT FROM '2c10091e19ab08f076993648ea048f12' THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_SOURCE_DRIFT';END IF;
 SELECT pg_get_functiondef('kx_enrollment_sheet_private.snapshot(uuid,uuid,jsonb)'::regprocedure) INTO d;
 d:=replace(d,'''ES-20235.1''','CASE WHEN EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton AND enabled) THEN ''ES-20235.2'' ELSE ''ES-20235.1'' END');
 d:=replace(d,'''terms'',terms,','''terms'',terms||CASE WHEN EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton AND enabled) THEN E''\n\nAutorizo la emisión y renovación del carnet privado del club, su copia imprimible y, para miembros vinculados elegibles, un QR opaco para consulta interna por personal autorizado. No se publica ni es obligatorio llevarlo. La fotografía es opcional, con elección separada. Puedo retirar este permiso sin abandonar el club.'' ELSE '''' END,');
 d:=replace(d,'''Fotografía para identificación interna y carnet privado del club; no implica publicación.''','CASE WHEN EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.card_scope_gate_20236 WHERE singleton AND enabled) THEN ''Autorizo conservar, consultar, subir y sustituir mi fotografía por gestores autorizados de este club exclusivamente para el carnet privado, así como imprimirla en dicho carnet. No permite publicación ni uso como perfil público. Puedo negar o retirar este permiso sin impedir la inscripción ni el carnet sin fotografía.'' ELSE ''Fotografía para identificación interna y carnet privado del club; no implica publicación.'' END');
 EXECUTE d;
END $$;
-- Latest signed record only. Exact immutable evidence, never a generic enrolment or a public-image choice.
CREATE FUNCTION kx_enrollment_sheet_private.card_evidence_20236(c uuid,m uuid) RETURNS kx_enrollment_sheet_private.records
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records;s public.socios;h uuid;g uuid;guardian_name text;
BEGIN
 IF NOT kx_club_card_private.manager(c,auth.uid()) OR NOT kx_club_card_private.session_valid() THEN RETURN NULL;END IF;
 SELECT * INTO s FROM public.socios WHERE club_id=c AND id=m AND estado='activo';
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT * INTO r FROM kx_enrollment_sheet_private.records WHERE club_id=c AND socio_id=m AND state='signed' ORDER BY signed_at DESC,id DESC LIMIT 1;
 IF NOT FOUND OR r.snapshot->>'version' IS DISTINCT FROM 'ES-20235.2' OR r.snapshot->>'private_image_notice' IS DISTINCT FROM 'Autorizo conservar, consultar, subir y sustituir mi fotografía por gestores autorizados de este club exclusivamente para el carnet privado, así como imprimirla en dicho carnet. No permite publicación ni uso como perfil público. Puedo negar o retirar este permiso sin impedir la inscripción ni el carnet sin fotografía.'
 OR strpos(r.snapshot->>'terms','Autorizo la emisión y renovación del carnet privado del club, su copia imprimible y, para miembros vinculados elegibles, un QR opaco para consulta interna por personal autorizado.')=0
 OR r.signed_at>now() OR r.signed_at::date+interval '1 year'<kx_club_card_private.today() OR s.fecha_nacimiento::text IS DISTINCT FROM r.snapshot->>'dob' OR concat_ws(' ',s.nombre,s.apellidos) IS DISTINCT FROM r.snapshot->>'member_name'
 OR r.snapshot_hash IS DISTINCT FROM kx_enrollment_sheet_private.hash(r.snapshot) OR r.evidence_hash IS DISTINCT FROM kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at))
 OR NOT kx_enrollment_sheet_private.valid_strokes(r.strokes) OR r.signer->>'terms_accepted' IS DISTINCT FROM 'true' OR r.signer->>'privacy_read' IS DISTINCT FROM 'true' OR r.signer->>'personal_signature' IS DISTINCT FROM 'true' OR jsonb_typeof(r.signer->'internal_image') IS DISTINCT FROM 'boolean'
 OR (r.pdf_bytes IS NOT NULL AND r.pdf_hash IS DISTINCT FROM encode(sha256(r.pdf_bytes),'hex')) THEN RETURN NULL;END IF;
 IF kx_club_card_private.is_minor(c,m) THEN
  IF NOT coalesce((r.snapshot->>'minor')::boolean,false) OR r.signer->>'relationship' NOT IN ('madre','padre','tutor_legal') OR lower(regexp_replace(r.signer->>'name','[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(r.snapshot->>'guardian_name','[[:space:]]+',' ','g')) THEN RETURN NULL;END IF;
 ELSE
  IF r.signer->>'relationship' IS DISTINCT FROM 'titular' OR r.signed_at::date<(s.fecha_nacimiento+interval '18 years')::date THEN RETURN NULL;END IF;
 END IF;
 -- Existing denials, withdrawals and prior consent histories are never overwritten.
 IF kx_club_card_private.roster_document_available(c,m,auth.uid()) THEN RETURN r;END IF;
 IF NOT kx_club_card_private.documentary_available(c,m,auth.uid()) THEN RETURN NULL;END IF;
 SELECT holder,guardian INTO h,g FROM kx_club_card_private.documentary_holder(c,m);
 IF g IS NOT NULL THEN
  SELECT concat_ws(' ',nombre,apellidos) INTO guardian_name FROM public.perfiles WHERE id=h;
  IF lower(regexp_replace(guardian_name,'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(r.signer->>'name','[[:space:]]+',' ','g')) THEN RETURN NULL;END IF;
 END IF;
 RETURN r;
END $$;
CREATE FUNCTION public.kx_club_card_enrollment_evidence_v1(p_club uuid,p_socio uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records; prior kx_enrollment_sheet_private.records; latest kx_enrollment_sheet_private.records; con kx_club_card_private.consents; choice text:='unknown';
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 r:=kx_enrollment_sheet_private.card_evidence_20236(p_club,p_socio);
 -- Read status only for an active credential derived from this exact sealed sheet.
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF kx_club_card_private.consent_current(con) AND con.source_kind IN ('club_document','club_document_roster') THEN
  SELECT * INTO prior FROM kx_enrollment_sheet_private.records WHERE id=con.document_ref AND club_id=p_club AND socio_id=p_socio AND state='signed' AND snapshot->>'version'='ES-20235.2';
  IF FOUND AND prior.snapshot_hash=kx_enrollment_sheet_private.hash(prior.snapshot) AND prior.evidence_hash=kx_enrollment_sheet_private.hash(jsonb_build_object('id',prior.id,'club_id',prior.club_id,'socio_id',prior.socio_id,'snapshot_hash',prior.snapshot_hash,'signer',prior.signer,'strokes',prior.strokes,'signed_at',prior.signed_at)) THEN
   SELECT * INTO latest FROM kx_enrollment_sheet_private.records WHERE club_id=p_club AND socio_id=p_socio AND state='signed' ORDER BY signed_at DESC,id DESC LIMIT 1;
   IF kx_club_card_private.portrait_permission_current_v2(con) OR kx_club_card_private.portrait_current(con) THEN choice:='approved';
   ELSIF latest.signer->>'internal_image'='false' AND latest.snapshot_hash=kx_enrollment_sheet_private.hash(latest.snapshot) AND latest.evidence_hash=kx_enrollment_sheet_private.hash(jsonb_build_object('id',latest.id,'club_id',latest.club_id,'socio_id',latest.socio_id,'snapshot_hash',latest.snapshot_hash,'signer',latest.signer,'strokes',latest.strokes,'signed_at',latest.signed_at)) THEN choice:='denied';
   ELSIF prior.signer->>'internal_image'='false' THEN choice:='denied';END IF;
  END IF;
 END IF;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'available',r.id IS NOT NULL,'photo',coalesce((r.signer->>'internal_image')::boolean,false),'photo_choice',choice,'legacy',r.id IS NULL AND EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.records old WHERE old.club_id=p_club AND old.socio_id=p_socio AND old.state='signed' AND old.snapshot->>'version'='ES-20235.1'));
END$$;
-- Existing authorization RPCs are the single source of role, age, representation and withdrawal guards.
CREATE FUNCTION public.kx_club_card_save_from_enrollment_v1(p_club uuid,p_socio uuid,p_enrollment uuid,p_template_revision integer,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean,p_primary_color text,p_secondary_color text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records;con kx_club_card_private.consents;out jsonb;qr jsonb;photo boolean;roster boolean;
BEGIN
 PERFORM kx_club_card_private.require_live_write();PERFORM kx_club_card_private.lock_active_club(p_club);PERFORM kx_club_card_private.lock_manager(p_club,auth.uid());
 -- Match issue_internal's template-before-subject order.
 PERFORM pg_advisory_xact_lock(hashtextextended('club-card-template:'||p_club::text,0));
 -- Lock member before evidence / subject to avoid racing a new signature or consent change.
 PERFORM 1 FROM public.socios WHERE club_id=p_club AND id=p_socio FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE';END IF;
 r:=kx_enrollment_sheet_private.card_evidence_20236(p_club,p_socio);
 IF r.id IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_EVIDENCE_REQUIRED';END IF;
 PERFORM 1 FROM kx_enrollment_sheet_private.records WHERE id=r.id AND club_id=p_club AND socio_id=p_socio FOR SHARE;
 photo:=(r.signer->>'internal_image')::boolean;roster:=kx_club_card_private.roster_document_available(p_club,p_socio,auth.uid());
 IF roster THEN
  PERFORM public.kx_club_card_roster_document_record_v1(p_club,p_socio,r.id,r.signed_at::date,kx_club_card_private.roster_document_policy(),true,true,kx_club_card_private.is_minor(p_club,p_socio),true);
 ELSE
  PERFORM public.kx_club_card_documentary_record_v1(p_club,p_socio,r.id,r.signed_at::date,kx_club_card_private.documentary_policy(),true,true,photo,true);
 END IF;
 -- Bound the derived permission to the signed date rather than restarting its validity when reused.
 UPDATE kx_club_card_private.consents SET expires_on=least(expires_on,(r.signed_at::date+interval '1 year')::date) WHERE club_id=p_club AND socio_id=p_socio AND document_ref=r.id;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF photo THEN
  IF roster AND kx_club_card_private.roster_portrait_can_record_v1(con,auth.uid()) THEN
   PERFORM public.kx_club_card_roster_portrait_record_v1(p_club,p_socio,con.version,'club-card-roster-portrait-20234-v1',r.id,r.signed_at::date,true,true);
  ELSIF NOT roster AND kx_club_card_private.portrait_can_record_v2(con,auth.uid()) THEN
   PERFORM public.kx_club_card_portrait_permission_record_v2(p_club,p_socio,con.version,'club-card-persistent-manager-v2',r.id,r.signed_at::date,true);
  END IF;
 END IF;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,auth.uid(),'signed_enrollment_reused',con.version);
 out:=public.kx_club_card_save_simple_v1(p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_request_id,p_confirm_rotation,p_primary_color,p_secondary_color);
 -- New linked card gets a stable QR as part of saving; never extend roster policy.
 IF NOT roster THEN
  qr:=public.kx_club_card_qr_copy_v1(p_club,p_socio,(out->'card'->>'card_id')::uuid,(out->'card'->>'revision')::integer,true,false);
  out:=jsonb_set(out,'{token}',to_jsonb(qr->>'token'));
 END IF;
 RETURN out;
END$$;
-- A newer signed refusal withdraws image permissions derived from prior enrolment,
-- not the private card. Affirmative replacements never reactivate revoked scopes.
CREATE FUNCTION kx_enrollment_sheet_private.enrollment_image_refusal_20236() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; earlier kx_enrollment_sheet_private.records;
BEGIN
 IF OLD.state<>'pending' OR NEW.state<>'signed' OR NEW.signer->>'internal_image' IS DISTINCT FROM 'false' THEN RETURN NEW;END IF;
 PERFORM kx_club_card_private.lock_subject(NEW.club_id,NEW.socio_id);
 con:=kx_club_card_private.current_consent(NEW.club_id,NEW.socio_id);
 IF con.source_kind NOT IN ('club_document','club_document_roster') THEN RETURN NEW;END IF;
 SELECT * INTO earlier FROM kx_enrollment_sheet_private.records WHERE id=con.document_ref AND club_id=NEW.club_id AND socio_id=NEW.socio_id AND state='signed' AND signed_at<NEW.signed_at;
 IF NOT FOUND OR earlier.signer->>'internal_image' IS DISTINCT FROM 'true' THEN RETURN NEW;END IF;
 UPDATE kx_club_card_private.roster_portrait_permissions_v1 SET state='revoked',revoked_at=now() WHERE club_id=NEW.club_id AND socio_id=NEW.socio_id AND consent_version=con.version AND document_ref=earlier.id AND state='approved';
 UPDATE kx_club_card_private.portrait_manager_permissions_v2 SET state='revoked',revoked_at=now() WHERE club_id=NEW.club_id AND socio_id=NEW.socio_id AND consent_version=con.version AND document_ref=earlier.id AND state='approved';
 UPDATE kx_club_card_private.consents SET portrait_local=false,portrait_policy_version=NULL,portrait_policy_digest=NULL WHERE club_id=NEW.club_id AND socio_id=NEW.socio_id AND version=con.version AND portrait_local;
 INSERT INTO kx_club_card_private.portrait_epochs_v1(club_id,socio_id) VALUES(NEW.club_id,NEW.socio_id) ON CONFLICT(club_id,socio_id) DO UPDATE SET epoch=gen_random_uuid();
 UPDATE kx_club_card_private.portraits_v1 SET state='purge',changed_at=now() WHERE club_id=NEW.club_id AND socio_id=NEW.socio_id AND consent_version=con.version AND state IN ('reserved','attached');
 PERFORM kx_club_card_private.record_event(NEW.club_id,NEW.socio_id,NEW.prepared_by,'portrait_persistent_permission_revoked',con.version);
 RETURN NEW;
END$$;
CREATE TRIGGER kx_enrollment_image_refusal_20236 AFTER UPDATE OF state ON kx_enrollment_sheet_private.records FOR EACH ROW EXECUTE FUNCTION kx_enrollment_sheet_private.enrollment_image_refusal_20236();
REVOKE ALL ON FUNCTION kx_enrollment_sheet_private.enrollment_image_refusal_20236() FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION kx_enrollment_sheet_private.card_evidence_20236(uuid,uuid),public.kx_club_card_enrollment_evidence_v1(uuid,uuid),public.kx_club_card_save_from_enrollment_v1(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_enrollment_evidence_v1(uuid,uuid),public.kx_club_card_save_from_enrollment_v1(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
