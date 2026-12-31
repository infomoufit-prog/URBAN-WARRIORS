-- REVIEW ONLY: private, disabled foundation for independently signed sporting profile scopes.
-- No public RPCs, no grant creation, no existing signed record mutation, no activation.
BEGIN;
CREATE TABLE kx_enrollment_sheet_private.sport_scope_gate_20245(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_enrollment_sheet_private.sport_scope_gate_20245 VALUES(true,false);
ALTER TABLE kx_enrollment_sheet_private.sport_scope_gate_20245 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_enrollment_sheet_private.sport_scope_gate_20245 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_enrollment_sheet_private.sport_portrait_notice_20245() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT 'Autorizo a este club a conservar, consultar, subir y sustituir mi retrato para mi ficha deportiva digital y mostrarlo en Descubrir, también sin registro. Puede ser visible y descargable por terceros. No autoriza otras fotos, vídeos, redes sociales, publicidad ni otros datos. Puedo retirar este permiso sin abandonar el club.'::text
$$;
-- Binding is private. Snapshot commits to its digest rather than disclosing account UUID to guest/PDF.
CREATE TABLE kx_enrollment_sheet_private.sport_bindings_20245(
 record_id uuid PRIMARY KEY REFERENCES kx_enrollment_sheet_private.records(id) ON DELETE CASCADE,
 account_id uuid NOT NULL, club_id uuid NOT NULL, socio_id uuid NOT NULL,
 binding_hash text NOT NULL CHECK(binding_hash~'^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 basic_withdrawn_at timestamptz,portrait_withdrawn_at timestamptz
);
ALTER TABLE kx_enrollment_sheet_private.sport_bindings_20245 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_enrollment_sheet_private.sport_bindings_20245 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_enrollment_sheet_private.sport_binding_hash_20245(r uuid,c uuid,m uuid,a uuid) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT kx_enrollment_sheet_private.hash(jsonb_build_object('record',r,'club',c,'member',m,'account',a,'version','ES-20235.3'))
$$;
CREATE FUNCTION kx_enrollment_sheet_private.sport_holder_20245(c uuid,m uuid,a uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(kx_club_fighter_private.active_holder(c,m,a),false) AND EXISTS(
 SELECT 1 FROM public.socios s JOIN public.kombax_account_private_r117 x ON x.perfil_id=s.perfil_id AND x.fecha_nacimiento=s.fecha_nacimiento
 WHERE s.club_id=c AND s.id=m AND s.perfil_id=a AND s.estado='activo'
 AND s.fecha_nacimiento BETWEEN (current_date-interval '120 years')::date AND (current_date-interval '18 years')::date
 AND (SELECT count(*) FROM public.socios y WHERE y.club_id=c AND y.perfil_id=a)=1)
$$;
-- Explicitly prepared private helper; no invocation from legacy prepare/draft or client.
-- Never upgrades an existing signed or pending sheet. Must be called by future new-capability API.
CREATE FUNCTION kx_enrollment_sheet_private.sport_snapshot_20245(c uuid,m uuid,r uuid,opts jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE s jsonb; a uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_scope_gate_20245 WHERE singleton AND enabled) OR kx_event_publication_private.session_live() IS NOT TRUE OR kx_enrollment_sheet_private.manager(c,auth.uid()) IS NOT TRUE OR r IS NULL THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_SCOPE_DISABLED'; END IF;
 SELECT perfil_id INTO a FROM public.socios WHERE club_id=c AND id=m;
 IF a IS NULL OR a=auth.uid() OR NOT kx_enrollment_sheet_private.sport_holder_20245(c,m,a) THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_HOLDER_REQUIRED'; END IF;
 s:=kx_enrollment_sheet_private.snapshot(c,m,opts);
 IF s->>'version' NOT IN ('ES-20235.1','ES-20235.2') OR s->>'minor' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_HOLDER_REQUIRED'; END IF;
 -- Explicitly record original private card policy so future .3 reuse cannot infer .2.
 RETURN s||jsonb_build_object('version','ES-20235.3','private_card_version',s->>'version','sport_fiche_notice',kx_club_fighter_private.publication_notice(),'sport_portrait_notice',kx_enrollment_sheet_private.sport_portrait_notice_20245(),'sport_destination','Descubrir (acceso sin registro)','sport_binding_hash',kx_enrollment_sheet_private.sport_binding_hash_20245(r,c,m,a));
END$$;
-- Validate exact frozen scope and current binding before seal; no client-supplied role/age.
CREATE FUNCTION kx_enrollment_sheet_private.sport_binding_current_20245(r kx_enrollment_sheet_private.records) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_scope_gate_20245 WHERE singleton AND enabled)
 AND r.snapshot->>'version'='ES-20235.3'
 AND r.snapshot->>'minor'='false'
 AND r.snapshot->>'sport_fiche_notice'=kx_club_fighter_private.publication_notice()
 AND r.snapshot->>'sport_portrait_notice'=kx_enrollment_sheet_private.sport_portrait_notice_20245()
 AND r.snapshot->>'sport_destination'='Descubrir (acceso sin registro)'
 AND r.snapshot_hash=kx_enrollment_sheet_private.hash(r.snapshot)
 AND EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_bindings_20245 b JOIN public.socios s ON s.id=b.socio_id AND s.club_id=b.club_id AND s.perfil_id=b.account_id
 WHERE b.record_id=r.id AND b.club_id=r.club_id AND b.socio_id=r.socio_id
 AND b.binding_hash=kx_enrollment_sheet_private.sport_binding_hash_20245(r.id,b.club_id,b.socio_id,b.account_id)
 AND r.snapshot->>'sport_binding_hash'=b.binding_hash
 AND s.fecha_nacimiento::text=r.snapshot->>'dob' AND concat_ws(' ',s.nombre,s.apellidos)=r.snapshot->>'member_name'
 AND kx_enrollment_sheet_private.sport_holder_20245(b.club_id,b.socio_id,b.account_id))
$$;
-- Private evidence predicate; never exposes signed records to an API. Requires independent age proof on current grant for reuse.
CREATE FUNCTION kx_enrollment_sheet_private.sport_evidence_20245(c uuid,m uuid,rid uuid,gid uuid,kind text,portrait boolean DEFAULT false) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records; b kx_enrollment_sheet_private.sport_bindings_20245;
BEGIN
 IF portrait IS NULL OR kind NOT IN ('sport_document','prior_verified_age') OR kx_event_publication_private.session_live() IS NOT TRUE OR kx_enrollment_sheet_private.manager(c,auth.uid()) IS NOT TRUE THEN RETURN false; END IF;
 SELECT * INTO r FROM kx_enrollment_sheet_private.records WHERE club_id=c AND socio_id=m AND state='signed' ORDER BY signed_at DESC,id DESC LIMIT 1;
 IF NOT FOUND OR r.id IS DISTINCT FROM rid OR kx_enrollment_sheet_private.sport_binding_current_20245(r) IS NOT TRUE OR r.signed_at IS NULL OR r.signed_at>now() OR r.signed_at+interval '1 year'<now()
 OR r.signed_at::date<(r.snapshot->>'dob')::date+interval '18 years'
 OR r.signer->>'relationship' IS DISTINCT FROM 'titular' OR lower(regexp_replace(r.signer->>'name','[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(r.snapshot->>'member_name','[[:space:]]+',' ','g'))
 OR r.signer->'sport_fiche_public' IS DISTINCT FROM 'true'::jsonb OR jsonb_typeof(r.signer->'sport_fiche_portrait_public') IS DISTINCT FROM 'boolean'
 OR r.signer->'terms_accepted' IS DISTINCT FROM 'true'::jsonb OR r.signer->'privacy_read' IS DISTINCT FROM 'true'::jsonb OR r.signer->'personal_signature' IS DISTINCT FROM 'true'::jsonb
 OR kx_enrollment_sheet_private.valid_strokes(r.strokes) IS NOT TRUE
 OR r.evidence_hash IS DISTINCT FROM kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at))
 OR r.pdf_bytes IS NULL OR r.pdf_hash IS DISTINCT FROM encode(sha256(r.pdf_bytes),'hex') THEN RETURN false; END IF;
 SELECT * INTO b FROM kx_enrollment_sheet_private.sport_bindings_20245 WHERE record_id=r.id;
 IF NOT FOUND OR b.account_id=auth.uid() OR b.basic_withdrawn_at IS NOT NULL OR (portrait AND (b.portrait_withdrawn_at IS NOT NULL OR r.signer->'sport_fiche_portrait_public' IS DISTINCT FROM 'true'::jsonb)) THEN RETURN false;END IF;
 RETURN EXISTS(SELECT 1 FROM kx_club_fighter_private.publication_grants g WHERE g.id=gid AND g.club_id=c AND g.socio_id=m AND g.account_id=b.account_id AND kx_club_fighter_private.grant_current(g.id) AND kx_club_fighter_private.member_transition_age_ok(b.account_id,g.id,kind));
END$$;
-- Old signing endpoint cannot seal .3 by omitting new fields. All create/sign paths remain blocked with gate OFF.
CREATE FUNCTION kx_enrollment_sheet_private.sport_record_guard_20245() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='UPDATE' AND OLD.snapshot->>'version'='ES-20235.3' AND OLD.state='signed' THEN
  IF NEW.snapshot IS DISTINCT FROM OLD.snapshot OR NEW.snapshot_hash IS DISTINCT FROM OLD.snapshot_hash OR NEW.signer IS DISTINCT FROM OLD.signer OR NEW.strokes IS DISTINCT FROM OLD.strokes OR NEW.signed_at IS DISTINCT FROM OLD.signed_at OR NEW.evidence_hash IS DISTINCT FROM OLD.evidence_hash OR NEW.state IS DISTINCT FROM OLD.state THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_SEALED'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.snapshot->>'version' IS DISTINCT FROM 'ES-20235.3' THEN RETURN NEW; END IF;
 IF NEW.state='cancelled' THEN RETURN NEW;END IF;
 IF NOT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_scope_gate_20245 WHERE singleton AND enabled) THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_SCOPE_DISABLED'; END IF;
 IF NEW.state='signed' AND (kx_enrollment_sheet_private.sport_binding_current_20245(NEW) IS NOT TRUE
 OR NEW.signer->>'relationship' IS DISTINCT FROM 'titular'
 OR jsonb_typeof(NEW.signer->'sport_fiche_public') IS DISTINCT FROM 'boolean'
 OR jsonb_typeof(NEW.signer->'sport_fiche_portrait_public') IS DISTINCT FROM 'boolean'
 OR (NEW.signer->'sport_fiche_portrait_public'='true'::jsonb AND NEW.signer->'sport_fiche_public' IS DISTINCT FROM 'true'::jsonb)) THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_CHOICE_REQUIRED'; END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_enrollment_sport_guard_20245 BEFORE INSERT OR UPDATE ON kx_enrollment_sheet_private.records FOR EACH ROW EXECUTE FUNCTION kx_enrollment_sheet_private.sport_record_guard_20245();
REVOKE ALL ON FUNCTION kx_enrollment_sheet_private.sport_portrait_notice_20245(),kx_enrollment_sheet_private.sport_binding_hash_20245(uuid,uuid,uuid,uuid),kx_enrollment_sheet_private.sport_holder_20245(uuid,uuid,uuid),kx_enrollment_sheet_private.sport_snapshot_20245(uuid,uuid,uuid,jsonb),kx_enrollment_sheet_private.sport_binding_current_20245(kx_enrollment_sheet_private.records),kx_enrollment_sheet_private.sport_evidence_20245(uuid,uuid,uuid,uuid,text,boolean),kx_enrollment_sheet_private.sport_record_guard_20245() FROM PUBLIC,anon,authenticated,service_role;
-- Private versioned draft and signing entrypoints. Never granted to API roles in this foundation.
CREATE FUNCTION kx_enrollment_sheet_private.sport_draft_20245(p_club uuid,p_member uuid,p_id uuid,p_settings jsonb,p_replace uuid,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s jsonb; h text; r kx_enrollment_sheet_private.records; existing uuid;a uuid;
BEGIN
 IF p_confirm IS NOT TRUE THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_DENIED' USING ERRCODE='42501'; END IF;
 SELECT perfil_id INTO a FROM public.socios WHERE club_id=p_club AND id=p_member AND estado='activo' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_HOLDER_REQUIRED';END IF;
 s:=kx_enrollment_sheet_private.sport_snapshot_20245(p_club,p_member,p_id,p_settings);h:=kx_enrollment_sheet_private.hash(s);
 SELECT * INTO r FROM kx_enrollment_sheet_private.records WHERE id=p_id;
 IF FOUND THEN
  IF r.club_id<>p_club OR r.socio_id<>p_member OR r.prepared_by<>auth.uid() OR r.snapshot_hash<>h OR r.state<>'pending' OR kx_enrollment_sheet_private.sport_binding_current_20245(r) IS NOT TRUE THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_CONFLICT';END IF;
  RETURN kx_enrollment_sheet_private.projection(r,true);
 END IF;
 SELECT id INTO existing FROM kx_enrollment_sheet_private.records WHERE club_id=p_club AND socio_id=p_member AND state='pending' FOR UPDATE;
 IF existing IS DISTINCT FROM p_replace THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_CONFLICT';END IF;
 IF (SELECT count(*) FROM kx_enrollment_sheet_private.records WHERE club_id=p_club AND socio_id=p_member AND prepared_at>now()-interval '1 day')>=10 THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_LIMIT';END IF;
 IF existing IS NOT NULL THEN UPDATE kx_enrollment_sheet_private.records SET state='cancelled',token_hash=null WHERE id=existing;END IF;
 INSERT INTO kx_enrollment_sheet_private.records(id,club_id,socio_id,prepared_by,snapshot,snapshot_hash,token_hash,expires_at) VALUES(p_id,p_club,p_member,auth.uid(),s,h,null,now()) RETURNING * INTO r;
 INSERT INTO kx_enrollment_sheet_private.sport_bindings_20245(record_id,account_id,club_id,socio_id,binding_hash) VALUES(p_id,a,p_club,p_member,s->>'sport_binding_hash');
 RETURN kx_enrollment_sheet_private.projection(r,true);
END$$;
CREATE FUNCTION kx_enrollment_sheet_private.sport_sign_20245(p_token text,p_snapshot_hash text,p_signer_name text,p_relationship text,p_terms_accepted boolean,p_privacy_read boolean,p_internal_image boolean,p_public_image boolean,p_signature jsonb,p_personal_signature boolean,p_sport_public boolean,p_sport_portrait boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records; v jsonb; ts timestamptz:=now(); proof text; nm text:=btrim(coalesce(p_signer_name,''));rel text:=btrim(coalesce(p_relationship,'')); s public.socios;
BEGIN
 IF auth.uid() IS NOT NULL OR p_sport_public IS NULL OR p_sport_portrait IS NULL OR (p_sport_portrait AND NOT p_sport_public) THEN RAISE EXCEPTION 'ENROLLMENT_SPORT_CHOICE_REQUIRED';END IF;
 r:=kx_enrollment_sheet_private.guest_record(p_token);
 SELECT * INTO s FROM public.socios WHERE id=r.socio_id AND club_id=r.club_id AND estado='activo' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM kx_enrollment_sheet_private.records WHERE id=r.id AND state='pending' AND expires_at>now() AND token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') FOR UPDATE;
 IF NOT FOUND OR NOT kx_enrollment_sheet_private.manager(r.club_id,coalesce(r.handover_by,r.prepared_by)) OR NOT kx_fed_event_transfer_private.active_account(coalesce(r.handover_by,r.prepared_by)) OR kx_enrollment_sheet_private.sport_binding_current_20245(r) IS NOT TRUE THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF r.snapshot_hash IS DISTINCT FROM p_snapshot_hash OR p_terms_accepted IS NOT TRUE OR p_privacy_read IS NOT TRUE OR p_personal_signature IS NOT TRUE OR p_internal_image IS NULL OR p_public_image IS NULL OR length(nm) NOT BETWEEN 3 AND 160 OR NOT kx_enrollment_sheet_private.valid_strokes(p_signature) THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_INVALID';END IF;
 IF p_public_image AND length(coalesce(r.snapshot->>'public_channels',''))<3 THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_IMAGE_CHANNELS_REQUIRED';END IF;
 IF rel<>'titular' OR lower(regexp_replace(nm,'[[:space:]]+',' ','g')) IS DISTINCT FROM lower(regexp_replace(r.snapshot->>'member_name','[[:space:]]+',' ','g')) THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_SIGNER_MISMATCH';END IF;
 v:=jsonb_build_object('name',nm,'relationship',rel,'terms_accepted',true,'privacy_read',true,'internal_image',p_internal_image,'public_image',p_public_image,'personal_signature',true,'method','in_person_handover_simple','identity_check','declared_by_club','sport_fiche_public',p_sport_public,'sport_fiche_portrait_public',p_sport_portrait);
 proof:=kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',v,'strokes',p_signature,'signed_at',ts));
 UPDATE kx_enrollment_sheet_private.records SET state='signed',token_hash=null,signer=v,strokes=p_signature,signed_at=ts,evidence_hash=proof WHERE id=r.id RETURNING * INTO r;
 RETURN kx_enrollment_sheet_private.projection(r,true);
END$$;
REVOKE ALL ON FUNCTION kx_enrollment_sheet_private.sport_draft_20245(uuid,uuid,uuid,jsonb,uuid,boolean),kx_enrollment_sheet_private.sport_sign_20245(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
