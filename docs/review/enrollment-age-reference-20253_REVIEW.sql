-- REVIEW ONLY. Disabled, private source-integrity foundation for a separate age-review proposal.
-- This does not certify age, change existing grants, expose new API, approve a case or publish any record.
-- Do not apply to production or set enabled=true without separate approved policy, review workflow and regression.
BEGIN;
CREATE TABLE kx_club_fighter_private.enrollment_age_reference_gate_20253(
 singleton boolean PRIMARY KEY CHECK(singleton), enabled boolean NOT NULL DEFAULT false, activation_epoch uuid NOT NULL DEFAULT gen_random_uuid()
);
INSERT INTO kx_club_fighter_private.enrollment_age_reference_gate_20253(singleton,enabled) VALUES(true,false);
CREATE FUNCTION kx_club_fighter_private.enrollment_age_gate_epoch_reset_20253() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN IF OLD.enabled AND NOT NEW.enabled THEN NEW.activation_epoch:=gen_random_uuid();END IF;RETURN NEW;END$$;
CREATE TRIGGER enrollment_age_reference_gate_epoch_20253 BEFORE UPDATE OF enabled ON kx_club_fighter_private.enrollment_age_reference_gate_20253 FOR EACH ROW EXECUTE FUNCTION kx_club_fighter_private.enrollment_age_gate_epoch_reset_20253();
REVOKE ALL ON FUNCTION kx_club_fighter_private.enrollment_age_gate_epoch_reset_20253() FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE kx_club_fighter_private.enrollment_age_reference_gate_20253 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_fighter_private.enrollment_age_reference_gate_20253 FROM PUBLIC,anon,authenticated,service_role;
-- Only referenced records have a generation; do not copy signed source bytes.
-- The trigger rotates it even if altered content/metadata is later restored.
CREATE TABLE kx_club_fighter_private.enrollment_age_source_epochs_20253(record_id uuid PRIMARY KEY,epoch uuid NOT NULL DEFAULT gen_random_uuid());
ALTER TABLE kx_club_fighter_private.enrollment_age_source_epochs_20253 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_fighter_private.enrollment_age_source_epochs_20253 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_source_epoch_rotate_20253() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 UPDATE kx_club_fighter_private.enrollment_age_source_epochs_20253 SET epoch=gen_random_uuid() WHERE record_id=OLD.id;
 RETURN NULL;
END$$;
REVOKE ALL ON FUNCTION kx_club_fighter_private.enrollment_age_source_epoch_rotate_20253() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER enrollment_age_source_epoch_20253 AFTER UPDATE OR DELETE ON kx_enrollment_sheet_private.records FOR EACH ROW EXECUTE FUNCTION kx_club_fighter_private.enrollment_age_source_epoch_rotate_20253();


-- A reference can be considered for review, never treated as proof of age. Caller permission,
-- a legitimate documented review purpose, independent original review and expiry are separate
-- future requirements. No signed document content, birth date, name or signature is returned.
CREATE FUNCTION kx_club_fighter_private.enrollment_age_reference_fingerprint_impl_20253(
 p_club uuid,p_socio uuid,p_account uuid,p_record uuid,p_grant uuid,p_full boolean
) RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records; s public.socios; account_dob date; epoch timestamptz;
 version text; marker bytea; source_epoch uuid;
BEGIN
 IF p_full IS NULL OR p_club IS NULL OR p_socio IS NULL OR p_account IS NULL OR p_record IS NULL OR p_grant IS NULL
 OR NOT EXISTS(SELECT 1 FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton AND enabled)
 OR kx_club_fighter_private.active_holder(p_club,p_socio,p_account) IS NOT TRUE
 OR NOT EXISTS(SELECT 1 FROM kx_club_fighter_private.publication_grants g WHERE g.id=p_grant AND g.club_id=p_club AND g.socio_id=p_socio AND g.account_id=p_account)
 OR kx_club_fighter_private.grant_current(p_grant) IS NOT TRUE THEN RETURN NULL;END IF;
 SELECT * INTO s FROM public.socios WHERE id=p_socio AND club_id=p_club AND perfil_id=p_account AND estado='activo';
 IF NOT FOUND OR s.fecha_nacimiento IS NULL OR s.fecha_nacimiento NOT BETWEEN (current_date-interval '120 years')::date AND (current_date-interval '18 years')::date
 OR (SELECT count(*) FROM public.socios y WHERE y.club_id=p_club AND y.perfil_id=p_account AND y.estado='activo')<>1 THEN RETURN NULL;END IF;
 SELECT a.fecha_nacimiento INTO account_dob FROM public.kombax_account_private_r117 a WHERE a.perfil_id=p_account;
 epoch:=kx_club_fighter_private.sport_doc_age_account_epoch(p_account);
 IF account_dob IS DISTINCT FROM s.fecha_nacimiento OR epoch IS NULL THEN RETURN NULL;END IF;
 -- Any later signed sheet supersedes this source for age review; never fall back to an older sheet.
 SELECT e.epoch INTO source_epoch FROM kx_club_fighter_private.enrollment_age_source_epochs_20253 e WHERE e.record_id=p_record;
 IF NOT p_full AND source_epoch IS NULL THEN RETURN NULL;END IF;
 SELECT * INTO r FROM kx_enrollment_sheet_private.records WHERE club_id=p_club AND socio_id=p_socio AND state='signed' ORDER BY signed_at DESC,id DESC LIMIT 1;
 IF NOT FOUND OR r.id IS DISTINCT FROM p_record OR r.signed_at IS NULL OR r.signed_at>now() OR r.signed_at::date<s.fecha_nacimiento+interval '18 years'
 OR r.signed_at+interval '1 year'<=now() OR r.snapshot->>'minor' IS DISTINCT FROM 'false' OR r.snapshot->>'dob' IS DISTINCT FROM s.fecha_nacimiento::text
 OR r.snapshot->>'member_name' IS DISTINCT FROM concat_ws(' ',s.nombre,s.apellidos)
 OR r.signer->>'relationship' IS DISTINCT FROM 'titular'
 OR lower(regexp_replace(r.signer->>'name','[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(r.snapshot->>'member_name','[[:space:]]+',' ','g'))
 OR r.signer->'terms_accepted' IS DISTINCT FROM 'true'::jsonb OR r.signer->'privacy_read' IS DISTINCT FROM 'true'::jsonb OR r.signer->'personal_signature' IS DISTINCT FROM 'true'::jsonb
 OR r.snapshot_hash IS NULL OR r.evidence_hash IS NULL OR r.pdf_hash IS NULL OR r.pdf_archived_at IS NULL OR r.pdf_bytes IS NULL THEN RETURN NULL;END IF;
 -- Heavy content validation is mandatory at proposal and independent approval.
 -- Anonymous query-time uses only metadata + exact record epoch; any update/delete
 -- rotates that epoch transactionally. This avoids reading private PDFs per search.
 IF p_full THEN
  IF kx_enrollment_sheet_private.valid_strokes(r.strokes) IS NOT TRUE
  OR r.snapshot_hash IS DISTINCT FROM kx_enrollment_sheet_private.hash(r.snapshot)
  OR r.evidence_hash IS DISTINCT FROM kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at))
  OR r.pdf_hash IS DISTINCT FROM encode(sha256(r.pdf_bytes),'hex') THEN RETURN NULL;END IF;
  marker:=convert_to(E'\n%KOMBAX-EVIDENCE:'||r.evidence_hash||E'\n','UTF8');
  IF octet_length(r.pdf_bytes) NOT BETWEEN 100 AND 1500000 OR substring(r.pdf_bytes FROM 1 FOR 5)<>convert_to('%PDF-','UTF8')
  OR substring(r.pdf_bytes FROM greatest(1,octet_length(r.pdf_bytes)-octet_length(marker)+1))<>marker THEN RETURN NULL;END IF;
 END IF;
 version:=r.snapshot->>'version';
 IF version IN ('ES-20235.1','ES-20235.2') THEN
   IF r.signer->>'method' IS DISTINCT FROM 'in_person_handover_simple' OR r.signer->>'identity_check' IS DISTINCT FROM 'declared_by_club' THEN RETURN NULL;END IF;
 ELSIF version='ES-20235.3' THEN
   IF r.signer->>'method' IS DISTINCT FROM 'authenticated_holder_handover_simple' OR r.signer->>'identity_check' IS DISTINCT FROM 'authenticated_bound_holder'
   OR kx_enrollment_sheet_private.sport_binding_integrity_20247(r) IS NOT TRUE
   OR NOT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_bindings_20247 b WHERE b.record_id=r.id AND b.account_id=p_account AND b.club_id=p_club AND b.socio_id=p_socio AND b.basic_withdrawn_at IS NULL) THEN RETURN NULL;END IF;
 ELSE RETURN NULL;END IF;
 -- Revalidation holds no duplicate DOB, names, document content or signature. Not a current age attestation.
 RETURN kx_enrollment_sheet_private.hash(jsonb_build_object('purpose','enrollment-age-reference-20253-v1','record',r.id,'club',p_club,'member',p_socio,'account',p_account,'grant',p_grant,'version',version,'snapshot',r.snapshot_hash,'signature',r.evidence_hash,'pdf',r.pdf_hash,'signed_at',r.signed_at,'account_epoch',epoch,'source_epoch',source_epoch,'activation_epoch',(SELECT activation_epoch FROM kx_club_fighter_private.enrollment_age_reference_gate_20253 WHERE singleton)));
END$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_reference_fingerprint_20253(p_club uuid,p_socio uuid,p_account uuid,p_record uuid,p_grant uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_fighter_private.enrollment_age_reference_fingerprint_impl_20253(p_club,p_socio,p_account,p_record,p_grant,true)$$;
CREATE FUNCTION kx_club_fighter_private.enrollment_age_reference_current_fingerprint_20253(p_club uuid,p_socio uuid,p_account uuid,p_record uuid,p_grant uuid)
 RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_fighter_private.enrollment_age_reference_fingerprint_impl_20253(p_club,p_socio,p_account,p_record,p_grant,false)$$;
REVOKE ALL ON FUNCTION kx_club_fighter_private.enrollment_age_reference_fingerprint_impl_20253(uuid,uuid,uuid,uuid,uuid,boolean),kx_club_fighter_private.enrollment_age_reference_fingerprint_20253(uuid,uuid,uuid,uuid,uuid),kx_club_fighter_private.enrollment_age_reference_current_fingerprint_20253(uuid,uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
