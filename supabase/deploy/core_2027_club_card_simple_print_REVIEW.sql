BEGIN;
-- Optional enrollment and ordinary print without QR. No change to member, consent, or viewer gates.
DO $$ BEGIN IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.snapshot_data(uuid,uuid,uuid,integer)'::regprocedure) IS DISTINCT FROM 'cb995c86f62c160eee0f770e1313f3f2' THEN RAISE EXCEPTION 'CLUB_CARD_SIMPLE_SOURCE_DRIFT_snapshot_data'; END IF; END $$;
CREATE OR REPLACE FUNCTION kx_club_card_private.snapshot_data(p_club uuid, p_socio uuid, p_enrollment uuid, p_template_revision integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE enr jsonb; tpl jsonb; name_text text; club_name text; branding integer; logo text;
BEGIN
 IF NOT kx_club_card_private.member_valid(p_club,p_socio) THEN RETURN NULL;END IF;
 SELECT x INTO enr FROM jsonb_array_elements(kx_club_card_private.enrollments(p_club,p_socio)) x WHERE x->>'id'=p_enrollment::text;
 tpl:=kx_club_card_private.template_model(p_club,p_template_revision);
 IF (p_enrollment IS NOT NULL AND enr IS NULL) OR tpl IS NULL THEN RETURN NULL;END IF;
 SELECT left(btrim(concat_ws(' ',s.nombre,s.apellidos)),150),left(btrim(c.nombre),150),c.branding_version,
 CASE WHEN c.logo_url~'^/assets/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$'
 OR c.logo_url~('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/club-public-media/'||p_club::text||'/public-club-logo/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$')
 THEN c.logo_url END
 INTO name_text,club_name,branding,logo FROM public.socios s JOIN public.clubes c ON c.id=s.club_id WHERE s.club_id=p_club AND s.id=p_socio;
 IF name_text IS NULL OR name_text='' OR club_name IS NULL OR club_name='' THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('name',name_text,'club_name',club_name,'branding_version',branding,'logo_url',logo,'discipline',enr->>'discipline','group',enr->>'group','grade',enr->>'grade','template',tpl);
END$function$
;
DO $$ BEGIN IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='kx_club_card_private.issue_internal(uuid,uuid,uuid,integer,integer,uuid,boolean,text)'::regprocedure) IS DISTINCT FROM 'fde8f0aaa85ba129fdb4c996ee0492a7' THEN RAISE EXCEPTION 'CLUB_CARD_SIMPLE_SOURCE_DRIFT_issue_internal'; END IF; END $$;
CREATE OR REPLACE FUNCTION kx_club_card_private.issue_internal(p_club uuid, p_socio uuid, p_enrollment uuid, p_template_revision integer, p_expected_revision integer, p_request_id uuid, p_confirm_rotation boolean, p_operation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE u uuid:=auth.uid(); c kx_club_card_private.cards; old kx_club_card_private.cards; con kx_club_card_private.consents;
 prior kx_club_card_private.operations; payload_hash bytea; d jsonb; e jsonb; token text; expiry date;
BEGIN
 IF p_club IS NULL OR p_socio IS NULL OR p_request_id IS NULL OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 1000000000 OR p_confirm_rotation IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 IF p_operation='issue' OR (p_operation='print_rotate' AND kx_club_card_private.manager(p_club,u)) THEN
  PERFORM kx_club_card_private.lock_manager(p_club,u);
 ELSIF p_operation='print_rotate' THEN
  PERFORM kx_club_card_private.lock_participant(p_club,p_socio,u);
 END IF;
 IF p_operation='issue' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('club-card-template:'||p_club::text,0));
  IF p_enrollment IS NOT NULL THEN PERFORM kx_club_card_private.lock_enrollment(p_club,p_socio,p_enrollment);END IF;
 ELSIF p_operation='print_rotate' THEN
  old:=kx_club_card_private.latest_card(p_club,p_socio);
  IF old.id IS NOT NULL AND old.enrollment_id IS NOT NULL THEN PERFORM kx_club_card_private.lock_enrollment(p_club,p_socio,old.enrollment_id);END IF;
 END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF p_operation='issue' THEN
  IF NOT kx_club_card_private.manager(p_club,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 ELSIF p_operation='print_rotate' THEN
  IF NOT kx_club_card_private.viewer(p_club,p_socio,u) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 ELSE RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF NOT kx_club_card_private.consent_current(con) THEN RAISE EXCEPTION 'CLUB_CARD_CONSENT_REQUIRED';END IF;
 old:=kx_club_card_private.latest_card(p_club,p_socio);
 payload_hash:=sha256(convert_to(jsonb_build_array(p_operation,p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_confirm_rotation)::text,'UTF8'));
 -- Never return plaintext again on retry. If client lost it, explicitly rotate.
 SELECT * INTO prior FROM kx_club_card_private.operations WHERE request_id=p_request_id;
 IF FOUND THEN
  IF ROW(prior.club_id,prior.socio_id,prior.actor,prior.operation,prior.payload_digest) IS DISTINCT FROM ROW(p_club,p_socio,u,p_operation,payload_hash)
  OR prior.result_revision IS DISTINCT FROM old.revision OR NOT kx_club_card_private.card_current(old) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card',kx_club_card_private.card_model(old),'token',NULL,'replayed',true);
 END IF;
 IF p_expected_revision<>coalesce(old.revision,0) OR (old.id IS NOT NULL AND p_confirm_rotation IS DISTINCT FROM true) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 IF p_operation='print_rotate' THEN
  IF old.id IS NULL OR NOT con.print_copy OR NOT kx_club_card_private.card_current(old) OR p_confirm_rotation IS DISTINCT FROM true THEN RAISE EXCEPTION 'CLUB_CARD_PRINT_UNAVAILABLE';END IF;
  p_enrollment:=old.enrollment_id;p_template_revision:=old.template_revision;
 ELSE
  IF p_template_revision IS NULL OR p_template_revision<>coalesce((SELECT max(t.revision) FROM kx_club_card_private.templates t WHERE t.club_id=p_club),0) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 END IF;
 d:=kx_club_card_private.snapshot_data(p_club,p_socio,p_enrollment,p_template_revision);
 IF d IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_INVALID';END IF;
 SELECT x INTO e FROM jsonb_array_elements(kx_club_card_private.enrollments(p_club,p_socio)) x WHERE x->>'id'=p_enrollment::text;
 expiry:=least((kx_club_card_private.today()+interval '1 year')::date,con.expires_on,(e->>'expires_on')::date,(SELECT fecha_baja-1 FROM public.socios WHERE club_id=p_club AND id=p_socio));
 IF p_operation='print_rotate' THEN expiry:=least(expiry,old.expires_on);END IF;
 IF expiry<kx_club_card_private.today() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE';END IF;
 IF con.print_copy THEN token:=kx_club_card_private.new_token();END IF;
 PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,u,'credential_rotated');
 INSERT INTO kx_club_card_private.cards(club_id,socio_id,revision,enrollment_id,template_revision,consent_version,state,issued_by,expires_on,token_digest,fingerprint)
 VALUES(p_club,p_socio,p_expected_revision+1,p_enrollment,p_template_revision,con.version,'active',u,expiry,CASE WHEN token IS NOT NULL THEN sha256(convert_to(token,'UTF8')) END,sha256(convert_to(d::text,'UTF8'))) RETURNING * INTO c;
 INSERT INTO kx_club_card_private.operations(request_id,club_id,socio_id,actor,operation,payload_digest,result_revision) VALUES(p_request_id,p_club,p_socio,u,p_operation,payload_hash,c.revision) ON CONFLICT(request_id) DO NOTHING;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,p_operation,c.revision);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card',kx_club_card_private.card_model(c),'token',token,'replayed',false);
END$function$
;
DO $$ BEGIN IF (SELECT md5(prosrc) FROM pg_proc WHERE oid='public.kx_club_cards_list_v1(uuid,integer,integer)'::regprocedure) IS DISTINCT FROM 'aa41deba9010c29cecbb87cc5685bfc5' THEN RAISE EXCEPTION 'CLUB_CARD_SIMPLE_SOURCE_DRIFT_kx_club_cards_list_v1'; END IF; END $$;
CREATE OR REPLACE FUNCTION public.kx_club_cards_list_v1(p_club uuid, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH page AS (
 SELECT s.id,s.nombre,s.apellidos,s.fecha_nacimiento,s.fecha_alta,s.fecha_baja,s.kombax_acceso_estado FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo' ORDER BY s.nombre,s.apellidos,s.id LIMIT p_limit OFFSET p_offset
 ), items AS (
 SELECT s.id AS socio_id,left(btrim(concat_ws(' ',s.nombre,s.apellidos)),150) AS name,
 CASE WHEN c.id IS NULL THEN 'missing' WHEN c.state='revoked' THEN 'revoked' WHEN kx_club_card_private.card_current(c) THEN 'active' ELSE 'unavailable' END AS state,
 coalesce(c.revision,0) AS revision,
 CASE WHEN kx_club_card_private.member_valid(p_club,s.id) THEN 'ready'
      WHEN s.kombax_acceso_estado IS DISTINCT FROM 'activo' THEN 'access_required'
      WHEN s.fecha_nacimiento IS NULL OR s.fecha_nacimiento NOT BETWEEN (kx_club_card_private.today()-interval '120 years')::date AND kx_club_card_private.today() THEN 'birth_required'
      WHEN s.fecha_alta IS NULL OR s.fecha_alta>kx_club_card_private.today() OR (s.fecha_baja IS NOT NULL AND s.fecha_baja<=kx_club_card_private.today()) THEN 'membership_required'
      ELSE 'unavailable' END AS eligibility,
 CASE WHEN con.version IS NULL THEN 'missing' WHEN con.state='approved' AND con.expires_on<kx_club_card_private.today() THEN 'expired' WHEN con.state='approved' AND NOT kx_club_card_private.consent_current(con) THEN 'unavailable' ELSE con.state END AS consent_state,
 kx_club_card_private.consent_current(con) AND kx_club_card_private.member_valid(p_club,s.id) AS can_issue
 FROM page s CROSS JOIN LATERAL kx_club_card_private.latest_card(p_club,s.id)c CROSS JOIN LATERAL kx_club_card_private.current_consent(p_club,s.id)con
 )
 SELECT jsonb_build_object('club_id',p_club,'total',(SELECT count(*) FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo'),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY name,socio_id) FROM items x),'[]'::jsonb)));
END$function$
;
ALTER TABLE kx_club_card_private.cards ALTER COLUMN enrollment_id DROP NOT NULL;
CREATE FUNCTION public.kx_club_card_print_plain_v1(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_appearance_revision integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; con kx_club_card_private.consents; denial jsonb:='{"valid":false,"portrait_local_allowed":false}'::jsonb;
BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN denial;END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,auth.uid()) THEN RETURN denial;END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN denial;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND id=p_card AND revision=p_revision AND appearance_revision=p_appearance_revision;
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.id IS NULL OR NOT kx_club_card_private.card_current(c) OR con.print_copy IS DISTINCT FROM true THEN RETURN denial;END IF;
 RETURN jsonb_build_object('valid',true,'club_id',p_club,'socio_id',p_socio,'revision',p_revision,'appearance_revision',p_appearance_revision,'portrait_local_allowed',kx_club_card_private.portrait_current(con));
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_print_plain_v1(uuid,uuid,uuid,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_print_plain_v1(uuid,uuid,uuid,integer,integer) TO authenticated;
-- Save an ordinary private card with no verification secret. The existing issue
-- transaction retains all scope/consent/revision checks. A QR is a separate action.
CREATE FUNCTION public.kx_club_card_save_simple_v1(p_club uuid,p_socio uuid,p_enrollment uuid,p_template_revision integer,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean,p_primary_color text,p_secondary_color text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r jsonb; c kx_club_card_private.cards;
BEGIN
 r:=public.kx_club_card_issue_v2(p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_request_id,p_confirm_rotation,p_primary_color,p_secondary_color);
 IF (r->>'replayed')::boolean THEN
  SELECT * INTO STRICT c FROM kx_club_card_private.cards WHERE id=(r->'card'->>'card_id')::uuid AND club_id=p_club AND socio_id=p_socio;
  IF c.token_digest IS NOT NULL THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 ELSE
  UPDATE kx_club_card_private.cards SET token_digest=NULL WHERE id=(r->'card'->>'card_id')::uuid AND club_id=p_club AND socio_id=p_socio RETURNING * INTO STRICT c;
 END IF;
 RETURN jsonb_set(r,'{token}','null'::jsonb);
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_save_simple_v1(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_save_simple_v1(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;

