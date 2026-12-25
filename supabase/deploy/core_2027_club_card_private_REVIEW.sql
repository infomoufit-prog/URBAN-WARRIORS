-- 20209 isolated POC: PRIVATE club credentials. Not Sport ID, not public directory.
-- Do not apply remotely until source-schema and retention review. Closed feature by default.
BEGIN;
CREATE SCHEMA kx_club_card_private;
REVOKE ALL ON SCHEMA kx_club_card_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_club_card_private.config (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false
);
INSERT INTO kx_club_card_private.config(singleton) VALUES(true);
CREATE TABLE kx_club_card_private.guardian_requests (
 id uuid PRIMARY KEY,club_id uuid NOT NULL,socio_id uuid NOT NULL,guardian_user uuid NOT NULL,tutor_link_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','verified','rejected','revoked','expired')),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),requested_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by uuid,reviewed_at timestamptz,evidence_ref uuid,expires_on date,
 FOREIGN KEY(club_id,socio_id) REFERENCES public.socios(club_id,id) ON DELETE CASCADE,
 UNIQUE(id,club_id,socio_id,guardian_user),
 CHECK(state<>'verified' OR (reviewed_by IS NOT NULL AND reviewed_by<>guardian_user AND reviewed_at IS NOT NULL AND evidence_ref IS NOT NULL AND expires_on IS NOT NULL))
);
CREATE UNIQUE INDEX one_guardian_review_open_card ON kx_club_card_private.guardian_requests(club_id,socio_id,guardian_user) WHERE state IN ('pending','verified');
CREATE TABLE kx_club_card_private.consents (
 club_id uuid NOT NULL,socio_id uuid NOT NULL,version integer NOT NULL CHECK(version>0),actor uuid NOT NULL,
 guardian_request_id uuid,policy_version text NOT NULL,policy_digest bytea NOT NULL,
 state text NOT NULL CHECK(state IN ('approved','denied','superseded','revoked')),
 print_copy boolean NOT NULL DEFAULT false,decided_at timestamptz NOT NULL DEFAULT now(),revoked_at timestamptz,expires_on date NOT NULL,
 PRIMARY KEY(club_id,socio_id,version),
 FOREIGN KEY(club_id,socio_id) REFERENCES public.socios(club_id,id) ON DELETE CASCADE,
 FOREIGN KEY(guardian_request_id,club_id,socio_id,actor) REFERENCES kx_club_card_private.guardian_requests(id,club_id,socio_id,guardian_user) ON DELETE CASCADE,
 CHECK(state<>'denied' OR NOT print_copy)
);
CREATE UNIQUE INDEX one_club_card_approval ON kx_club_card_private.consents(club_id,socio_id) WHERE state='approved';
CREATE TABLE kx_club_card_private.templates (
 club_id uuid NOT NULL REFERENCES public.clubes(id) ON DELETE CASCADE,
 revision integer NOT NULL CHECK(revision>0),style text NOT NULL CHECK(style IN ('classic','diagonal','minimal')),
 primary_color text NOT NULL CHECK(primary_color~'^#[0-9A-Fa-f]{6}$'),secondary_color text NOT NULL CHECK(secondary_color~'^#[0-9A-Fa-f]{6}$'),
 rules text NOT NULL DEFAULT '' CHECK(length(rules)<=160 AND rules !~ '[<>[:cntrl:]]'),
 actor uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(club_id,revision)
);
CREATE TABLE kx_club_card_private.cards (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),club_id uuid NOT NULL,socio_id uuid NOT NULL,revision integer NOT NULL CHECK(revision>0),
 enrollment_id uuid NOT NULL,template_revision integer NOT NULL CHECK(template_revision>=0),consent_version integer NOT NULL,
 state text NOT NULL CHECK(state IN ('active','revoked')),issued_by uuid NOT NULL,issued_at timestamptz NOT NULL DEFAULT now(),expires_on date NOT NULL,
 token_digest bytea UNIQUE,fingerprint bytea NOT NULL,revoked_at timestamptz,
 UNIQUE(club_id,socio_id,revision),FOREIGN KEY(club_id,socio_id,consent_version) REFERENCES kx_club_card_private.consents(club_id,socio_id,version) ON DELETE CASCADE
);
CREATE UNIQUE INDEX only_one_active_club_credential ON kx_club_card_private.cards(club_id,socio_id) WHERE state='active';
CREATE TABLE kx_club_card_private.operations (
 request_id uuid PRIMARY KEY,club_id uuid NOT NULL,socio_id uuid NOT NULL,actor uuid NOT NULL,operation text NOT NULL CHECK(operation IN ('issue','print_rotate')),
 payload_digest bytea NOT NULL,result_revision integer NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(club_id,socio_id,result_revision) REFERENCES kx_club_card_private.cards(club_id,socio_id,revision) ON DELETE CASCADE
);
CREATE TABLE kx_club_card_private.audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,club_id uuid NOT NULL,socio_id uuid,actor uuid,action text NOT NULL,
 revision integer,created_at timestamptz NOT NULL DEFAULT now()
);
-- No tokens, names, photos, documents, personal contacts, or scan location stored in audit.
CREATE TABLE kx_club_card_private.rate_limits (
 actor uuid NOT NULL,club_id uuid NOT NULL,minute timestamptz NOT NULL,attempts integer NOT NULL CHECK(attempts BETWEEN 1 AND 60),PRIMARY KEY(actor,club_id)
);
DO $$DECLARE t text;BEGIN
 FOREACH t IN ARRAY ARRAY['config','guardian_requests','consents','templates','cards','operations','audit','rate_limits'] LOOP
  EXECUTE format('ALTER TABLE kx_club_card_private.%I ENABLE ROW LEVEL SECURITY',t);
 END LOOP;
END$$;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_club_card_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA kx_club_card_private FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION kx_club_card_private.today() RETURNS date LANGUAGE sql STABLE SET search_path='' AS $$SELECT (now() AT TIME ZONE 'Europe/Madrid')::date$$;
CREATE FUNCTION kx_club_card_private.enabled() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$SELECT coalesce((SELECT enabled FROM kx_club_card_private.config WHERE singleton),false)$$;
CREATE FUNCTION kx_club_card_private.account_valid(p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u WHERE u.id=p_actor AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL AND NOT coalesce(u.is_anonymous,false) AND (u.banned_until IS NULL OR u.banned_until<=now()))
$$;
-- Must have current authenticated session, not a stale JWT copied after logout; standard auth.sessions contract must be checked before activation.
CREATE FUNCTION kx_club_card_private.session_valid() RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE sid text:=auth.jwt()->>'session_id'; u uuid:=auth.uid();
BEGIN
 IF NOT kx_club_card_private.account_valid(u) OR sid IS NULL OR sid!~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' THEN RETURN false;END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=sid::uuid AND s.user_id=u AND (s.not_after IS NULL OR s.not_after>now()));
END$$;
CREATE FUNCTION kx_club_card_private.require_live(p_require_enabled boolean DEFAULT true) RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT kx_club_card_private.session_valid() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_require_enabled AND NOT kx_club_card_private.enabled() THEN RAISE EXCEPTION 'CLUB_CARD_DISABLED' USING ERRCODE='42501';END IF;
END$$;
CREATE FUNCTION kx_club_card_private.require_live_write(p_require_enabled boolean DEFAULT true) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); sid uuid;
BEGIN
 PERFORM kx_club_card_private.require_live(p_require_enabled);
 sid:=(auth.jwt()->>'session_id')::uuid;
 PERFORM 1 FROM auth.users WHERE id=u AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM auth.sessions WHERE id=sid AND user_id=u AND (not_after IS NULL OR not_after>now()) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
END$$;
CREATE FUNCTION kx_club_card_private.adult_account(p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.account_valid(p_actor) AND EXISTS(SELECT 1 FROM public.kombax_account_private_r117 a WHERE a.perfil_id=p_actor AND a.fecha_nacimiento<= (kx_club_card_private.today()-interval '18 years')::date AND a.fecha_nacimiento>=(kx_club_card_private.today()-interval '120 years')::date)
$$;
CREATE FUNCTION kx_club_card_private.manager(p_club uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.adult_account(p_actor) AND EXISTS(SELECT 1 FROM public.clubes c JOIN public.miembros_club m ON m.club_id=c.id WHERE c.id=p_club AND c.activo AND m.perfil_id=p_actor AND m.activo AND (m.rol::text='direccion' OR (coalesce(m.coordinacion,false) AND m.rol::text IN ('direccion','secretaria','economia','comunicacion','monitor'))))
$$;
-- Acquire source row locks BEFORE the subject advisory lock: source triggers acquire
-- the advisory lock after their UPDATE. This order prevents stale issuance and avoids
-- lock inversion. Concurrent revocation either precedes authorization or permanently
-- invalidates the previously valid grant/credential.
CREATE FUNCTION kx_club_card_private.lock_active_club(p_club uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.clubes WHERE id=p_club AND activo FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
END$$;
CREATE FUNCTION kx_club_card_private.lock_manager(p_club uuid,p_actor uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.kombax_account_private_r117 WHERE perfil_id=p_actor FOR SHARE;
 IF NOT FOUND OR NOT kx_club_card_private.manager(p_club,p_actor) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=p_actor AND m.activo AND
 (m.rol::text='direccion' OR (coalesce(m.coordinacion,false) AND m.rol::text IN ('direccion','secretaria','economia','comunicacion','monitor'))) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
END$$;
CREATE FUNCTION kx_club_card_private.owner_actor() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.adult_account(auth.uid()) AND coalesce(public.app_kombax_es_platform_admin_v055(),false) AND EXISTS(SELECT 1 FROM public.kombax_platform_admins a WHERE a.perfil_id=auth.uid() AND a.activo AND a.nivel::text='owner')
$$;
CREATE FUNCTION kx_club_card_private.member_valid(p_club uuid,p_socio uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.socios s JOIN public.clubes c ON c.id=s.club_id WHERE s.club_id=p_club AND s.id=p_socio AND c.activo AND s.estado='activo' AND s.fecha_alta<=kx_club_card_private.today() AND (s.fecha_baja IS NULL OR s.fecha_baja>kx_club_card_private.today())
 AND s.fecha_nacimiento BETWEEN (kx_club_card_private.today()-interval '120 years')::date AND kx_club_card_private.today() AND s.kombax_acceso_estado='activo')
$$;
CREATE FUNCTION kx_club_card_private.is_minor(p_club uuid,p_socio uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.socios s WHERE s.club_id=p_club AND s.id=p_socio AND s.fecha_nacimiento>(kx_club_card_private.today()-interval '18 years')::date)
$$;
CREATE FUNCTION kx_club_card_private.adult_holder(p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.member_valid(p_club,p_socio) AND kx_club_card_private.adult_account(p_actor)
 AND EXISTS(SELECT 1 FROM public.socios s JOIN public.kombax_account_private_r117 a ON a.perfil_id=s.perfil_id AND a.fecha_nacimiento=s.fecha_nacimiento WHERE s.club_id=p_club AND s.id=p_socio AND s.perfil_id=p_actor AND s.kombax_acceso_modo='alumno')
 AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=p_actor AND m.rol::text='alumno' AND m.activo)
$$;
CREATE FUNCTION kx_club_card_private.guardian_link(p_club uuid,p_socio uuid,p_actor uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT t.id FROM public.tutores_socios t WHERE t.club_id=p_club AND t.socio_id=p_socio AND t.tutor_perfil_id=p_actor
 AND kx_club_card_private.member_valid(p_club,p_socio) AND kx_club_card_private.is_minor(p_club,p_socio) AND kx_club_card_private.adult_account(p_actor)
 AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=p_actor AND m.rol::text='familia' AND m.activo)
$$;
CREATE FUNCTION kx_club_card_private.lock_participant(p_club uuid,p_socio uuid,p_actor uuid,p_only_guardian boolean DEFAULT false) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE link uuid;
BEGIN
 PERFORM 1 FROM public.kombax_account_private_r117 WHERE perfil_id=p_actor FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF NOT p_only_guardian AND kx_club_card_private.adult_holder(p_club,p_socio,p_actor) THEN
  PERFORM 1 FROM public.miembros_club WHERE club_id=p_club AND perfil_id=p_actor AND rol::text='alumno' AND activo FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 ELSE
  link:=kx_club_card_private.guardian_link(p_club,p_socio,p_actor);
  IF link IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM public.miembros_club WHERE club_id=p_club AND perfil_id=p_actor AND rol::text='familia' AND activo FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM public.tutores_socios WHERE id=link AND club_id=p_club AND socio_id=p_socio AND tutor_perfil_id=p_actor FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 END IF;
END$$;
CREATE FUNCTION kx_club_card_private.guardian_current(p_id uuid,p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM kx_club_card_private.guardian_requests r WHERE r.id=p_id AND r.club_id=p_club AND r.socio_id=p_socio AND r.guardian_user=p_actor AND r.state='verified' AND r.expires_on>=kx_club_card_private.today() AND r.tutor_link_id=kx_club_card_private.guardian_link(p_club,p_socio,p_actor))
$$;
CREATE FUNCTION kx_club_card_private.guardian_id(p_club uuid,p_socio uuid,p_actor uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT r.id FROM kx_club_card_private.guardian_requests r WHERE kx_club_card_private.guardian_current(r.id,p_club,p_socio,p_actor) ORDER BY r.reviewed_at DESC LIMIT 1
$$;
CREATE FUNCTION kx_club_card_private.lock_subject(p_club uuid,p_socio uuid) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT pg_advisory_xact_lock(hashtextextended('club-card:'||p_club::text||':'||p_socio::text,0))
$$;
CREATE FUNCTION kx_club_card_private.record_event(p_club uuid,p_socio uuid,p_actor uuid,p_action text,p_revision integer) RETURNS void LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO kx_club_card_private.audit(club_id,socio_id,actor,action,revision) VALUES(p_club,p_socio,p_actor,p_action,p_revision)
$$;
CREATE FUNCTION kx_club_card_private.policy_version() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'club-card-private-20209-v1'::text$$;
CREATE FUNCTION kx_club_card_private.policy_text() RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$SELECT 'Autorizo una credencial privada para identificar al socio exclusivamente dentro de su club. El personal gestor autorizado del club puede acceder a su nombre y matrícula deportiva, sin publicación pública ni cesión a otros clubes. Podré retirar la autorización; la credencial vence como máximo en 12 meses. No se guarda fotografía. La impresión y descarga local son opcionales y una copia ya impresa no puede retirarse a distancia; su QR se invalida al retirar la autorización o reemitir.'::text$$;
CREATE FUNCTION kx_club_card_private.consent_current(p_c kx_club_card_private.consents) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(p_c.state='approved' AND p_c.expires_on>=kx_club_card_private.today()
 AND p_c.policy_version=kx_club_card_private.policy_version() AND p_c.policy_digest=sha256(convert_to(kx_club_card_private.policy_text(),'UTF8'))
 AND CASE WHEN p_c.guardian_request_id IS NULL THEN kx_club_card_private.adult_holder(p_c.club_id,p_c.socio_id,p_c.actor)
 ELSE kx_club_card_private.guardian_current(p_c.guardian_request_id,p_c.club_id,p_c.socio_id,p_c.actor) END,false)
$$;
CREATE FUNCTION kx_club_card_private.current_consent(p_club uuid,p_socio uuid) RETURNS kx_club_card_private.consents LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT c FROM kx_club_card_private.consents c WHERE c.club_id=p_club AND c.socio_id=p_socio ORDER BY version DESC LIMIT 1
$$;
CREATE FUNCTION kx_club_card_private.viewer(p_club uuid,p_socio uuid,p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.member_valid(p_club,p_socio) AND (kx_club_card_private.manager(p_club,p_actor) OR kx_club_card_private.adult_holder(p_club,p_socio,p_actor) OR kx_club_card_private.guardian_id(p_club,p_socio,p_actor) IS NOT NULL)
$$;
CREATE FUNCTION kx_club_card_private.invalidate_cards(p_club uuid,p_socio uuid,p_actor uuid,p_reason text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE c record;
BEGIN
 FOR c IN UPDATE kx_club_card_private.cards SET state='revoked',revoked_at=now() WHERE club_id=p_club AND socio_id=p_socio AND state='active' RETURNING revision LOOP
  PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,p_reason,c.revision);
 END LOOP;
END$$;
CREATE FUNCTION kx_club_card_private.invalidate_consent(p_club uuid,p_socio uuid,p_actor uuid,p_reason text,p_grantor uuid DEFAULT NULL) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE c record;
BEGIN
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 FOR c IN UPDATE kx_club_card_private.consents SET state='revoked',revoked_at=now() WHERE club_id=p_club AND socio_id=p_socio AND state='approved' AND (p_grantor IS NULL OR actor=p_grantor) RETURNING version LOOP
  PERFORM kx_club_card_private.record_event(p_club,p_socio,p_actor,p_reason,c.version);
  PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,p_actor,p_reason);
 END LOOP;
END$$;

-- Reference verified independently by the responsible Owner, not a self-asserted family link.
CREATE FUNCTION public.kx_club_card_guardian_request_v1(p_club uuid,p_socio uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); link uuid; r kx_club_card_private.guardian_requests;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_club IS NULL OR p_socio IS NULL OR p_request_id IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_participant(p_club,p_socio,u,true);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 link:=kx_club_card_private.guardian_link(p_club,p_socio,u);
 IF link IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM kx_club_card_private.guardian_requests WHERE id=p_request_id;
 IF FOUND THEN
  IF ROW(r.club_id,r.socio_id,r.guardian_user,r.tutor_link_id) IS DISTINCT FROM ROW(p_club,p_socio,u,link) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  RETURN jsonb_build_object('request_id',r.id,'state',r.state,'revision',r.revision);
 END IF;
 UPDATE kx_club_card_private.guardian_requests SET state='expired',revision=revision+1 WHERE club_id=p_club AND socio_id=p_socio AND guardian_user=u AND state='verified' AND expires_on<kx_club_card_private.today();
 IF EXISTS(SELECT 1 FROM kx_club_card_private.guardian_requests WHERE club_id=p_club AND socio_id=p_socio AND guardian_user=u AND state IN ('pending','verified')) THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_EXISTS';END IF;
 INSERT INTO kx_club_card_private.guardian_requests(id,club_id,socio_id,guardian_user,tutor_link_id) VALUES(p_request_id,p_club,p_socio,u,link) ON CONFLICT(id) DO NOTHING RETURNING * INTO r;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,'guardian_requested',r.revision);
 RETURN jsonb_build_object('request_id',r.id,'state',r.state,'revision',r.revision);
END$$;
CREATE FUNCTION public.kx_club_card_guardian_status_v1(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_club_card_private.guardian_requests;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF kx_club_card_private.guardian_link(p_club,p_socio,auth.uid()) IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM kx_club_card_private.guardian_requests WHERE club_id=p_club AND socio_id=p_socio AND guardian_user=auth.uid() ORDER BY requested_at DESC,id DESC LIMIT 1;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'request_id',r.id,'state',CASE WHEN r.id IS NULL THEN 'missing' WHEN r.state='verified' AND r.expires_on<kx_club_card_private.today() THEN 'expired' WHEN r.state='verified' AND NOT kx_club_card_private.guardian_current(r.id,p_club,p_socio,auth.uid()) THEN 'unavailable' ELSE r.state END,'revision',coalesce(r.revision,0));
END$$;
CREATE FUNCTION public.kx_club_card_guardian_queue_v1(p_limit integer DEFAULT 50,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.owner_actor() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (SELECT jsonb_build_object('total',(SELECT count(*) FROM kx_club_card_private.guardian_requests WHERE state IN ('pending','verified')),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY requested_at DESC,request_id) FROM (SELECT id AS request_id,club_id,socio_id,state,revision,requested_at FROM kx_club_card_private.guardian_requests WHERE state IN ('pending','verified') ORDER BY requested_at DESC,id LIMIT p_limit OFFSET p_offset)x),'[]'::jsonb)));
END$$;
CREATE FUNCTION public.kx_club_card_guardian_review_v1(p_request_id uuid,p_expected_revision integer,p_decision text,p_evidence_ref uuid,p_expires_on date,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_club_card_private.guardian_requests; u uuid:=auth.uid();
BEGIN
 PERFORM kx_club_card_private.require_live_write(p_decision='approve');
 IF NOT kx_club_card_private.owner_actor() THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.kombax_platform_admins WHERE perfil_id=u AND activo AND nivel::text='owner' FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('approve','reject','revoke') OR p_confirm IS DISTINCT FROM true OR p_expected_revision IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 SELECT * INTO r FROM kx_club_card_private.guardian_requests WHERE id=p_request_id;
 IF NOT FOUND OR r.guardian_user=u THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_decision='approve' THEN
  PERFORM kx_club_card_private.lock_active_club(r.club_id);
  PERFORM 1 FROM auth.users WHERE id=r.guardian_user AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL AND NOT coalesce(is_anonymous,false) AND (banned_until IS NULL OR banned_until<=now()) FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED';END IF;
  PERFORM kx_club_card_private.lock_participant(r.club_id,r.socio_id,r.guardian_user,true);
 END IF;
 PERFORM kx_club_card_private.lock_subject(r.club_id,r.socio_id);
 SELECT * INTO r FROM kx_club_card_private.guardian_requests WHERE id=p_request_id FOR UPDATE;
 IF r.revision IS DISTINCT FROM p_expected_revision OR (p_decision IN ('approve','reject') AND r.state<>'pending') OR (p_decision='revoke' AND r.state<>'verified') THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 IF p_decision='approve' THEN
  IF p_evidence_ref IS NULL OR p_expires_on IS NULL OR NOT isfinite(p_expires_on) OR p_expires_on<kx_club_card_private.today() OR p_expires_on>(kx_club_card_private.today()+interval '1 year')::date
  OR kx_club_card_private.guardian_link(r.club_id,r.socio_id,r.guardian_user) IS DISTINCT FROM r.tutor_link_id THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_EVIDENCE_REQUIRED';END IF;
  UPDATE kx_club_card_private.guardian_requests SET state='verified',revision=revision+1,reviewed_by=u,reviewed_at=now(),evidence_ref=p_evidence_ref,expires_on=p_expires_on WHERE id=r.id RETURNING * INTO r;
 ELSE
  UPDATE kx_club_card_private.guardian_requests SET state=CASE WHEN p_decision='reject' THEN 'rejected' ELSE 'revoked' END,revision=revision+1,reviewed_by=u,reviewed_at=now() WHERE id=r.id RETURNING * INTO r;
  IF p_decision='revoke' THEN PERFORM kx_club_card_private.invalidate_consent(r.club_id,r.socio_id,u,'guardian_revoked',r.guardian_user);END IF;
 END IF;
 PERFORM kx_club_card_private.record_event(r.club_id,r.socio_id,u,'guardian_'||p_decision,r.revision);
 RETURN jsonb_build_object('request_id',r.id,'state',r.state,'revision',r.revision);
END$$;

-- Only valid club enrollment data is permitted on the printed credential; no DOB/contact or account IDs.
CREATE FUNCTION kx_club_card_private.enrollments(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',e.id,'discipline',d.nombre,'group',g.nombre,'grade',r.nombre,
 'expires_on',least(e.fecha_fin,g.temporada_fin)) ORDER BY d.nombre,e.id),'[]'::jsonb)
 FROM public.socio_disciplinas e JOIN public.disciplinas d ON d.id=e.disciplina_id AND d.club_id=e.club_id AND d.activa
 LEFT JOIN public.grupos g ON g.id=e.grupo_id AND g.club_id=e.club_id AND g.disciplina_id=e.disciplina_id AND g.activo
 LEFT JOIN public.grados r ON r.id=e.grado_id AND r.club_id=e.club_id AND r.disciplina_id=e.disciplina_id AND r.activo
 WHERE e.club_id=p_club AND e.socio_id=p_socio AND e.activa AND e.fecha_inicio<=kx_club_card_private.today() AND (e.fecha_fin IS NULL OR e.fecha_fin>=kx_club_card_private.today())
 AND (e.grupo_id IS NULL OR (g.id IS NOT NULL AND (g.temporada_inicio IS NULL OR g.temporada_inicio<=kx_club_card_private.today()) AND (g.temporada_fin IS NULL OR g.temporada_fin>=kx_club_card_private.today())))
 AND (e.grado_id IS NULL OR r.id IS NOT NULL)
$$;
CREATE FUNCTION kx_club_card_private.lock_enrollment(p_club uuid,p_socio uuid,p_enrollment uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.socio_disciplinas;
BEGIN
 SELECT * INTO r FROM public.socio_disciplinas WHERE id=p_enrollment AND club_id=p_club AND socio_id=p_socio FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_INVALID';END IF;
 PERFORM 1 FROM public.disciplinas WHERE id=r.disciplina_id AND club_id=p_club FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_INVALID';END IF;
 IF r.grupo_id IS NOT NULL THEN PERFORM 1 FROM public.grupos WHERE id=r.grupo_id AND club_id=p_club FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_INVALID';END IF;END IF;
 IF r.grado_id IS NOT NULL THEN PERFORM 1 FROM public.grados WHERE id=r.grado_id AND club_id=p_club FOR SHARE;IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_ENROLLMENT_INVALID';END IF;END IF;
END$$;
CREATE FUNCTION kx_club_card_private.consent_model(p_club uuid,p_socio uuid,p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.consents:=kx_club_card_private.current_consent(p_club,p_socio); permitted boolean:=kx_club_card_private.viewer(p_club,p_socio,p_actor); can_consent boolean; valid boolean:=kx_club_card_private.consent_current(c);
BEGIN
 IF NOT permitted THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 can_consent:=kx_club_card_private.adult_holder(p_club,p_socio,p_actor) OR kx_club_card_private.guardian_id(p_club,p_socio,p_actor) IS NOT NULL;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'can_consent',can_consent,'can_manage',kx_club_card_private.manager(p_club,p_actor),
 'state',CASE WHEN c.version IS NULL THEN 'missing' WHEN c.state='approved' AND c.expires_on<kx_club_card_private.today() THEN 'expired' WHEN c.state='approved' AND NOT valid THEN 'unavailable' ELSE c.state END,
 'version',coalesce(c.version,0),'expires_on',c.expires_on,'print_copy',coalesce(valid AND c.print_copy,false),'policy_version',kx_club_card_private.policy_version(),'policy_text',kx_club_card_private.policy_text(),'portrait_persistent',false,
 'enrollments',kx_club_card_private.enrollments(p_club,p_socio));
END$$;
CREATE FUNCTION public.kx_club_card_consent_v1(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live();
 RETURN kx_club_card_private.consent_model(p_club,p_socio,auth.uid());
END$$;
CREATE FUNCTION public.kx_club_card_consent_decide_v1(p_club uuid,p_socio uuid,p_expected_version integer,p_policy_version text,p_approved boolean,p_print_copy boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); g uuid; c kx_club_card_private.consents; expiry date:=(kx_club_card_private.today()+interval '1 year')::date;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF p_club IS NULL OR p_socio IS NULL OR p_expected_version IS NULL OR p_expected_version NOT BETWEEN 0 AND 1000000000
 OR p_policy_version IS DISTINCT FROM kx_club_card_private.policy_version() OR p_approved IS NULL OR p_print_copy IS NULL OR (NOT p_approved AND p_print_copy) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_participant(p_club,p_socio,u);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 IF NOT kx_club_card_private.adult_holder(p_club,p_socio,u) THEN
  g:=kx_club_card_private.guardian_id(p_club,p_socio,u);
  IF g IS NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  SELECT least(expiry,r.expires_on,(s.fecha_nacimiento+interval '18 years')::date-1) INTO expiry FROM kx_club_card_private.guardian_requests r JOIN public.socios s ON s.club_id=r.club_id AND s.id=r.socio_id WHERE r.id=g;
 END IF;
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF coalesce(c.version,0)<>p_expected_version THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 -- A different guardian cannot override a previous objection/withdrawal using
 -- evidence reviewed before the objection. Require a fresh Owner verification.
 IF p_approved AND g IS NOT NULL AND c.guardian_request_id IS NOT NULL AND c.actor IS DISTINCT FROM u AND c.state IN ('denied','revoked')
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.guardian_requests r WHERE r.id=g AND r.reviewed_at>coalesce(c.revoked_at,c.decided_at))
 THEN RAISE EXCEPTION 'CLUB_CARD_GUARDIAN_REVIEW_REQUIRED';END IF;
 -- A grant is a new revision, never a resurrection of an earlier consent or QR.
 UPDATE kx_club_card_private.consents SET state='superseded' WHERE club_id=p_club AND socio_id=p_socio AND state='approved';
 PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,u,'consent_changed');
 INSERT INTO kx_club_card_private.consents(club_id,socio_id,version,actor,guardian_request_id,policy_version,policy_digest,state,print_copy,expires_on)
 VALUES(p_club,p_socio,p_expected_version+1,u,g,kx_club_card_private.policy_version(),sha256(convert_to(kx_club_card_private.policy_text(),'UTF8')),CASE WHEN p_approved THEN 'approved' ELSE 'denied' END,p_print_copy,expiry);
 PERFORM kx_club_card_private.record_event(p_club,p_socio,u,CASE WHEN p_approved THEN 'consent_approved' ELSE 'consent_denied' END,p_expected_version+1);
 RETURN kx_club_card_private.consent_model(p_club,p_socio,u);
END$$;
CREATE FUNCTION public.kx_club_card_consent_withdraw_v1(p_club uuid,p_socio uuid,p_expected_version integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.consents;
BEGIN
 -- Retraction allowed even after loss of membership or product feature suspension; no data read to former actor.
 PERFORM kx_club_card_private.require_live_write(false);
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 c:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.version IS NULL OR c.actor IS DISTINCT FROM auth.uid() OR p_expected_version IS DISTINCT FROM c.version THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF c.state NOT IN ('approved','revoked') THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.invalidate_consent(p_club,p_socio,auth.uid(),'consent_withdrawn',auth.uid());
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'state','revoked','version',c.version);
END$$;

-- Account-level withdrawal recourse even after loss of club/tutorship; only own latest grants.
-- Do not return names, dates of birth, guardians, membership status or card.
CREATE FUNCTION public.kx_club_card_my_withdrawals_v1(p_limit integer DEFAULT 50,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live(false);
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH own AS (
 SELECT c.club_id,c.socio_id,c.version,c.state,c.expires_on FROM kx_club_card_private.consents c WHERE c.actor=auth.uid() AND c.state IN ('approved','revoked')
 AND NOT EXISTS(SELECT 1 FROM kx_club_card_private.consents n WHERE n.club_id=c.club_id AND n.socio_id=c.socio_id AND n.version>c.version)
 ), page AS (SELECT * FROM own ORDER BY club_id,socio_id LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('total',(SELECT count(*) FROM own),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY club_id,socio_id) FROM page x),'[]'::jsonb)));
END$$;
-- Versioned templates, no arbitrary HTML, SVG, remote URL or person-specific assets.
CREATE FUNCTION kx_club_card_private.template_model(p_club uuid,p_revision integer) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE WHEN p_revision=0 THEN jsonb_build_object('club_id',c.id,'revision',0,'style','diagonal',
 'primary_color',CASE WHEN c.color_primario~'^#[0-9A-Fa-f]{6}$' THEN c.color_primario ELSE '#FF493F' END,
 'secondary_color',CASE WHEN c.color_secundario~'^#[0-9A-Fa-f]{6}$' THEN c.color_secundario ELSE '#10151C' END,'rules','')
 ELSE (SELECT jsonb_build_object('club_id',t.club_id,'revision',t.revision,'style',t.style,'primary_color',t.primary_color,'secondary_color',t.secondary_color,'rules',t.rules) FROM kx_club_card_private.templates t WHERE t.club_id=p_club AND t.revision=p_revision) END
 FROM public.clubes c WHERE c.id=p_club AND c.activo
$$;
CREATE FUNCTION public.kx_club_card_template_v1(p_club uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN kx_club_card_private.template_model(p_club,coalesce((SELECT max(revision) FROM kx_club_card_private.templates WHERE club_id=p_club),0));
END$$;
CREATE FUNCTION public.kx_club_card_template_save_v1(p_club uuid,p_expected_revision integer,p_style text,p_primary_color text,p_secondary_color text,p_rules text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE version integer;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_manager(p_club,auth.uid());
 IF p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 1000000000 OR p_style IS NULL OR p_style NOT IN ('classic','diagonal','minimal')
 OR p_primary_color IS NULL OR p_secondary_color IS NULL OR p_primary_color!~'^#[0-9A-Fa-f]{6}$' OR p_secondary_color!~'^#[0-9A-Fa-f]{6}$'
 OR p_rules IS NULL OR length(p_rules)>160 OR p_rules~'[<>[:cntrl:]]' THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('club-card-template:'||p_club::text,0));
 SELECT coalesce(max(revision),0) INTO version FROM kx_club_card_private.templates WHERE club_id=p_club;
 IF version<>p_expected_revision THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 INSERT INTO kx_club_card_private.templates VALUES(p_club,version+1,p_style,p_primary_color,p_secondary_color,btrim(p_rules),auth.uid(),now());
 PERFORM kx_club_card_private.record_event(p_club,NULL,auth.uid(),'template_saved',version+1);
 RETURN kx_club_card_private.template_model(p_club,version+1);
END$$;

CREATE FUNCTION kx_club_card_private.latest_card(p_club uuid,p_socio uuid) RETURNS kx_club_card_private.cards LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT c FROM kx_club_card_private.cards c WHERE c.club_id=p_club AND c.socio_id=p_socio ORDER BY revision DESC LIMIT 1
$$;
CREATE FUNCTION kx_club_card_private.snapshot_data(p_club uuid,p_socio uuid,p_enrollment uuid,p_template_revision integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE enr jsonb; tpl jsonb; name_text text; club_name text; branding integer; logo text;
BEGIN
 IF NOT kx_club_card_private.member_valid(p_club,p_socio) THEN RETURN NULL;END IF;
 SELECT x INTO enr FROM jsonb_array_elements(kx_club_card_private.enrollments(p_club,p_socio)) x WHERE x->>'id'=p_enrollment::text;
 tpl:=kx_club_card_private.template_model(p_club,p_template_revision);
 IF enr IS NULL OR tpl IS NULL THEN RETURN NULL;END IF;
 SELECT left(btrim(concat_ws(' ',s.nombre,s.apellidos)),150),left(btrim(c.nombre),150),c.branding_version,
 CASE WHEN c.logo_url~'^/assets/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$'
 OR c.logo_url~('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/club-public-media/'||p_club::text||'/public-club-logo/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$')
 THEN c.logo_url END
 INTO name_text,club_name,branding,logo FROM public.socios s JOIN public.clubes c ON c.id=s.club_id WHERE s.club_id=p_club AND s.id=p_socio;
 IF name_text IS NULL OR name_text='' OR club_name IS NULL OR club_name='' THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('name',name_text,'club_name',club_name,'branding_version',branding,'logo_url',logo,'discipline',enr->>'discipline','group',enr->>'group','grade',enr->>'grade','template',tpl);
END$$;
CREATE FUNCTION kx_club_card_private.card_current(p_c kx_club_card_private.cards) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; d jsonb;
BEGIN
 IF p_c.id IS NULL OR p_c.state<>'active' OR p_c.expires_on<kx_club_card_private.today() THEN RETURN false;END IF;
 con:=kx_club_card_private.current_consent(p_c.club_id,p_c.socio_id);
 IF con.version IS DISTINCT FROM p_c.consent_version OR NOT kx_club_card_private.consent_current(con) THEN RETURN false;END IF;
 d:=kx_club_card_private.snapshot_data(p_c.club_id,p_c.socio_id,p_c.enrollment_id,p_c.template_revision);
 RETURN coalesce(p_c.fingerprint=sha256(convert_to(d::text,'UTF8')),false);
END$$;
CREATE FUNCTION kx_club_card_private.card_model(p_c kx_club_card_private.cards) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; d jsonb;
BEGIN
 IF NOT kx_club_card_private.card_current(p_c) THEN RETURN NULL;END IF;
 con:=kx_club_card_private.current_consent(p_c.club_id,p_c.socio_id);
 d:=kx_club_card_private.snapshot_data(p_c.club_id,p_c.socio_id,p_c.enrollment_id,p_c.template_revision);
 RETURN d||jsonb_build_object('card_id',p_c.id,'revision',p_c.revision,'state','active','expires_on',p_c.expires_on,'print_copy',con.print_copy,'portrait_persistent',false);
END$$;
-- UUID v4 has secure randomness but two fixed nibbles (version/variant). Strip these
-- from each of three independent UUIDs; take 64 hex nibbles = 256 random bits.
CREATE FUNCTION kx_club_card_private.new_token() RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE raw text; result text:=''; i integer;
BEGIN
 FOR i IN 1..3 LOOP
  raw:=replace(gen_random_uuid()::text,'-','');
  result:=result||substr(raw,1,12)||substr(raw,14,3)||substr(raw,18,15);
 END LOOP;
 RETURN left(result,64);
END$$;
CREATE FUNCTION kx_club_card_private.issue_internal(p_club uuid,p_socio uuid,p_enrollment uuid,p_template_revision integer,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean,p_operation text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
  PERFORM kx_club_card_private.lock_enrollment(p_club,p_socio,p_enrollment);
 ELSIF p_operation='print_rotate' THEN
  old:=kx_club_card_private.latest_card(p_club,p_socio);
  IF old.id IS NOT NULL THEN PERFORM kx_club_card_private.lock_enrollment(p_club,p_socio,old.enrollment_id);END IF;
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
  IF p_enrollment IS NULL OR p_template_revision IS NULL OR p_template_revision<>coalesce((SELECT max(t.revision) FROM kx_club_card_private.templates t WHERE t.club_id=p_club),0) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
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
END$$;
CREATE FUNCTION public.kx_club_card_issue_v1(p_club uuid,p_socio uuid,p_enrollment uuid,p_template_revision integer,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN PERFORM kx_club_card_private.require_live_write();RETURN kx_club_card_private.issue_internal(p_club,p_socio,p_enrollment,p_template_revision,p_expected_revision,p_request_id,p_confirm_rotation,'issue');END$$;
CREATE FUNCTION public.kx_club_card_print_rotate_v1(p_club uuid,p_socio uuid,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN PERFORM kx_club_card_private.require_live_write();RETURN kx_club_card_private.issue_internal(p_club,p_socio,NULL,NULL,p_expected_revision,p_request_id,p_confirm_rotation,'print_rotate');END$$;
CREATE FUNCTION public.kx_club_card_mine_v1(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; d jsonb;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 c:=kx_club_card_private.latest_card(p_club,p_socio);d:=kx_club_card_private.card_model(c);
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'revision',coalesce(c.revision,0),'state',CASE WHEN c.id IS NULL THEN 'missing' WHEN c.state='revoked' THEN 'revoked' WHEN d IS NULL THEN 'unavailable' ELSE 'active' END,'card',d);
END$$;
CREATE FUNCTION public.kx_club_card_revoke_v1(p_club uuid,p_socio uuid,p_expected_revision integer,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 IF p_confirm IS DISTINCT FROM true OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF c.id IS NULL OR p_expected_revision IS DISTINCT FROM c.revision THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 PERFORM kx_club_card_private.invalidate_cards(p_club,p_socio,auth.uid(),'credential_revoked');
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'state','revoked','revision',c.revision);
END$$;
CREATE FUNCTION public.kx_club_cards_list_v1(p_club uuid,p_limit integer DEFAULT 50,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 RETURN (WITH page AS (
 SELECT s.id,s.nombre,s.apellidos FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo' ORDER BY s.nombre,s.apellidos,s.id LIMIT p_limit OFFSET p_offset
 ), items AS (
 SELECT s.id AS socio_id,left(btrim(concat_ws(' ',s.nombre,s.apellidos)),150) AS name,
 CASE WHEN c.id IS NULL THEN 'missing' WHEN c.state='revoked' THEN 'revoked' WHEN kx_club_card_private.card_current(c) THEN 'active' ELSE 'unavailable' END AS state,
 coalesce(c.revision,0) AS revision,
 CASE WHEN con.version IS NULL THEN 'missing' WHEN con.state='approved' AND con.expires_on<kx_club_card_private.today() THEN 'expired' WHEN con.state='approved' AND NOT kx_club_card_private.consent_current(con) THEN 'unavailable' ELSE con.state END AS consent_state,
 kx_club_card_private.consent_current(con) AND jsonb_array_length(kx_club_card_private.enrollments(p_club,s.id))>0 AS can_issue
 FROM page s CROSS JOIN LATERAL kx_club_card_private.latest_card(p_club,s.id)c CROSS JOIN LATERAL kx_club_card_private.current_consent(p_club,s.id)con
 )
 SELECT jsonb_build_object('club_id',p_club,'total',(SELECT count(*) FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo'),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY name,socio_id) FROM items x),'[]'::jsonb)));
END$$;
CREATE FUNCTION kx_club_card_private.rate_allow(p_club uuid,p_actor uuid) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE n integer; t timestamptz:=date_trunc('minute',clock_timestamp());
BEGIN
 INSERT INTO kx_club_card_private.rate_limits(actor,club_id,minute,attempts) VALUES(p_actor,p_club,t,1)
 ON CONFLICT(actor,club_id) DO UPDATE SET minute=excluded.minute,attempts=CASE WHEN kx_club_card_private.rate_limits.minute=excluded.minute THEN kx_club_card_private.rate_limits.attempts+1 ELSE 1 END
 WHERE kx_club_card_private.rate_limits.minute<>excluded.minute OR kx_club_card_private.rate_limits.attempts<60 RETURNING attempts INTO n;
 RETURN n IS NOT NULL;
END$$;
CREATE FUNCTION public.kx_club_card_verify_v1(p_club uuid,p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; fail jsonb:='{"valid":false,"state":"unavailable"}'::jsonb;
BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RETURN fail;END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,auth.uid()) OR p_token IS NULL OR p_token!~'^[0-9a-f]{64}$' THEN RETURN fail;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND token_digest=sha256(convert_to(p_token,'UTF8'));
 IF NOT FOUND OR NOT kx_club_card_private.card_current(c) THEN RETURN fail;END IF;
 RETURN jsonb_build_object('valid',true,'state','active','club_id',p_club,'revision',c.revision,'expires_on',c.expires_on);
END$$;
CREATE FUNCTION public.kx_club_card_print_check_v1(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_token text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_club_card_private.cards; con kx_club_card_private.consents;
BEGIN
 IF NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RETURN '{"valid":false}'::jsonb;END IF;
 IF NOT kx_club_card_private.rate_allow(p_club,auth.uid()) OR p_token IS NULL OR p_token!~'^[0-9a-f]{64}$' THEN RETURN '{"valid":false}'::jsonb;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND socio_id=p_socio AND id=p_card AND revision=p_revision AND token_digest=sha256(convert_to(p_token,'UTF8'));
 con:=kx_club_card_private.current_consent(p_club,p_socio);
 IF c.id IS NULL OR NOT kx_club_card_private.card_current(c) OR con.print_copy IS DISTINCT FROM true THEN RETURN '{"valid":false}'::jsonb;END IF;
 RETURN jsonb_build_object('valid',true,'club_id',p_club,'socio_id',p_socio,'revision',p_revision);
END$$;

-- Source permission loss permanently invalidates the prior grant/card, even if the
-- relationship is later restored. Read guards above also deny before any cleanup.
-- Advisory lock used by both issuance and source invalidation; new data is never read across a scope.
CREATE FUNCTION kx_club_card_private.invalidate_guardian(p_club uuid,p_socio uuid,p_guardian uuid,p_reason text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r record;
BEGIN
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 FOR r IN UPDATE kx_club_card_private.guardian_requests SET state='revoked',revision=revision+1 WHERE club_id=p_club AND socio_id=p_socio AND guardian_user=p_guardian AND state IN ('pending','verified') RETURNING revision LOOP
  PERFORM kx_club_card_private.record_event(p_club,p_socio,NULL,p_reason,r.revision);
 END LOOP;
 PERFORM kx_club_card_private.invalidate_consent(p_club,p_socio,NULL,p_reason,p_guardian);
END$$;
CREATE FUNCTION kx_club_card_private.on_member_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g record;
BEGIN
 IF TG_OP='DELETE' THEN
  -- Scoped business records are FK cascaded. Remove pseudonymous per-member audit on lawful deletion.
  DELETE FROM kx_club_card_private.audit WHERE club_id=OLD.club_id AND socio_id=OLD.id;
  RETURN OLD;
 END IF;
 IF ROW(OLD.id,OLD.club_id,OLD.perfil_id,OLD.fecha_nacimiento,OLD.estado,OLD.fecha_alta,OLD.fecha_baja,OLD.kombax_acceso_estado,OLD.kombax_acceso_modo)
 IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.perfil_id,NEW.fecha_nacimiento,NEW.estado,NEW.fecha_alta,NEW.fecha_baja,NEW.kombax_acceso_estado,NEW.kombax_acceso_modo) THEN
  PERFORM kx_club_card_private.invalidate_consent(OLD.club_id,OLD.id,NULL,'member_scope_changed');
  -- Revalidate representation on changes to member data or eligibility (specific guardian scope).
  FOR g IN SELECT DISTINCT guardian_user FROM kx_club_card_private.guardian_requests WHERE club_id=OLD.club_id AND socio_id=OLD.id AND state IN ('pending','verified') ORDER BY guardian_user LOOP
   PERFORM kx_club_card_private.invalidate_guardian(OLD.club_id,OLD.id,g.guardian_user,'member_scope_changed');
  END LOOP;
 ELSIF ROW(OLD.nombre,OLD.apellidos) IS DISTINCT FROM ROW(NEW.nombre,NEW.apellidos) THEN
  PERFORM kx_club_card_private.lock_subject(OLD.club_id,OLD.id);
  PERFORM kx_club_card_private.invalidate_cards(OLD.club_id,OLD.id,NULL,'member_card_data_changed');
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_club_card_member_change AFTER UPDATE OF club_id,id,perfil_id,fecha_nacimiento,estado,fecha_alta,fecha_baja,kombax_acceso_estado,kombax_acceso_modo,nombre,apellidos OR DELETE ON public.socios FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_member_change();
CREATE FUNCTION kx_club_card_private.on_tutor_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='DELETE' THEN
  PERFORM kx_club_card_private.invalidate_guardian(OLD.club_id,OLD.socio_id,OLD.tutor_perfil_id,'guardian_link_removed');
  RETURN OLD;
 END IF;
 IF ROW(OLD.id,OLD.club_id,OLD.socio_id,OLD.tutor_perfil_id,OLD.parentesco) IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.socio_id,NEW.tutor_perfil_id,NEW.parentesco) THEN
  PERFORM kx_club_card_private.invalidate_guardian(OLD.club_id,OLD.socio_id,OLD.tutor_perfil_id,'guardian_link_changed');
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_club_card_tutor_change AFTER UPDATE OF id,club_id,socio_id,tutor_perfil_id,parentesco OR DELETE ON public.tutores_socios FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_tutor_change();
CREATE FUNCTION kx_club_card_private.on_role_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE g record; lost boolean:=false;
BEGIN
 IF OLD.activo AND OLD.rol::text IN ('familia','alumno') THEN
  IF TG_OP='DELETE' THEN lost:=true;ELSE lost:=ROW(OLD.activo,OLD.rol,OLD.club_id,OLD.perfil_id) IS DISTINCT FROM ROW(NEW.activo,NEW.rol,NEW.club_id,NEW.perfil_id);END IF;
 END IF;
 IF lost AND NOT EXISTS(SELECT 1 FROM public.miembros_club WHERE club_id=OLD.club_id AND perfil_id=OLD.perfil_id AND rol=OLD.rol AND activo) THEN
  IF OLD.rol::text='familia' THEN
   FOR g IN SELECT DISTINCT socio_id FROM kx_club_card_private.guardian_requests WHERE club_id=OLD.club_id AND guardian_user=OLD.perfil_id AND state IN ('pending','verified') ORDER BY socio_id LOOP
    PERFORM kx_club_card_private.invalidate_guardian(OLD.club_id,g.socio_id,OLD.perfil_id,'guardian_role_removed');
   END LOOP;
  ELSE
   FOR g IN SELECT DISTINCT socio_id FROM kx_club_card_private.consents WHERE club_id=OLD.club_id AND actor=OLD.perfil_id AND guardian_request_id IS NULL AND state='approved' ORDER BY socio_id LOOP
    PERFORM kx_club_card_private.invalidate_consent(OLD.club_id,g.socio_id,NULL,'holder_role_removed',OLD.perfil_id);
   END LOOP;
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
END$$;
CREATE TRIGGER kx_club_card_role_change AFTER UPDATE OF activo,rol,club_id,perfil_id OR DELETE ON public.miembros_club FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_role_change();
CREATE FUNCTION kx_club_card_private.on_club_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; g record;
BEGIN
 IF TG_OP='DELETE' THEN
  DELETE FROM kx_club_card_private.audit WHERE club_id=OLD.id;
  DELETE FROM kx_club_card_private.rate_limits WHERE club_id=OLD.id;
  RETURN OLD;
 END IF;
 IF OLD.activo AND NOT NEW.activo THEN
  FOR s IN SELECT DISTINCT socio_id FROM kx_club_card_private.consents WHERE club_id=OLD.id AND state='approved' ORDER BY socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(OLD.id,s.socio_id,NULL,'club_inactive');
  END LOOP;
  FOR g IN SELECT DISTINCT socio_id,guardian_user FROM kx_club_card_private.guardian_requests WHERE club_id=OLD.id AND state IN ('pending','verified') ORDER BY socio_id,guardian_user LOOP
   PERFORM kx_club_card_private.invalidate_guardian(OLD.id,g.socio_id,g.guardian_user,'club_inactive');
  END LOOP;
 ELSIF ROW(OLD.nombre,OLD.color_primario,OLD.color_secundario,OLD.logo_url,OLD.branding_version) IS DISTINCT FROM ROW(NEW.nombre,NEW.color_primario,NEW.color_secundario,NEW.logo_url,NEW.branding_version) THEN
  FOR s IN SELECT DISTINCT socio_id FROM kx_club_card_private.cards WHERE club_id=OLD.id AND state='active' ORDER BY socio_id LOOP
   PERFORM kx_club_card_private.lock_subject(OLD.id,s.socio_id);
   PERFORM kx_club_card_private.invalidate_cards(OLD.id,s.socio_id,NULL,'club_card_data_changed');
  END LOOP;
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_club_card_club_change AFTER UPDATE OF activo,nombre,color_primario,color_secundario,logo_url,branding_version OR DELETE ON public.clubes FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_club_change();
CREATE FUNCTION kx_club_card_private.on_enrollment_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE changed boolean:=false;
BEGIN
 IF TG_OP='DELETE' THEN changed:=true;
 ELSE changed:=ROW(OLD.id,OLD.club_id,OLD.socio_id,OLD.disciplina_id,OLD.grupo_id,OLD.grado_id,OLD.fecha_inicio,OLD.fecha_fin,OLD.activa) IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.socio_id,NEW.disciplina_id,NEW.grupo_id,NEW.grado_id,NEW.fecha_inicio,NEW.fecha_fin,NEW.activa);END IF;
 IF changed THEN
  PERFORM kx_club_card_private.lock_subject(OLD.club_id,OLD.socio_id);
  IF EXISTS(SELECT 1 FROM kx_club_card_private.cards WHERE club_id=OLD.club_id AND socio_id=OLD.socio_id AND enrollment_id=OLD.id AND state='active') THEN
   PERFORM kx_club_card_private.invalidate_cards(OLD.club_id,OLD.socio_id,NULL,'enrollment_changed');
  END IF;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW;END IF;
END$$;
CREATE TRIGGER kx_club_card_enrollment_change AFTER UPDATE OF id,club_id,socio_id,disciplina_id,grupo_id,grado_id,fecha_inicio,fecha_fin,activa OR DELETE ON public.socio_disciplinas FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_enrollment_change();

-- Current account/birthdate guards rechecked every time; account-private DOB changes
-- also permanently invalidate affected grants and proofs.
CREATE FUNCTION kx_club_card_private.on_account_birth_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; changed boolean:=false;
BEGIN
 IF TG_OP='DELETE' THEN changed:=true;
 ELSE changed:=ROW(OLD.perfil_id,OLD.fecha_nacimiento) IS DISTINCT FROM ROW(NEW.perfil_id,NEW.fecha_nacimiento);END IF;
 IF changed THEN
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.guardian_requests WHERE guardian_user=OLD.perfil_id AND state IN ('pending','verified') ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_guardian(s.club_id,s.socio_id,OLD.perfil_id,'guardian_age_changed');
  END LOOP;
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.consents WHERE actor=OLD.perfil_id AND state='approved' ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(s.club_id,s.socio_id,NULL,'account_age_changed',OLD.perfil_id);
  END LOOP;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW;END IF;
END$$;
CREATE TRIGGER kx_club_card_account_birth_change AFTER UPDATE OF perfil_id,fecha_nacimiento OR DELETE ON public.kombax_account_private_r117 FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_account_birth_change();

-- A ban/deletion/invalidation after approval must not become a reusable grant after reinstatement.
-- No service credentials, auth metadata, or new public identity fields. POC trigger requires
-- explicit Auth-schema review before installation.
CREATE FUNCTION kx_club_card_private.on_auth_eligibility_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record;
BEGIN
 IF OLD.deleted_at IS NULL AND OLD.email_confirmed_at IS NOT NULL AND NOT coalesce(OLD.is_anonymous,false) AND (OLD.banned_until IS NULL OR OLD.banned_until<=now())
 AND (NEW.deleted_at IS NOT NULL OR NEW.email_confirmed_at IS NULL OR coalesce(NEW.is_anonymous,false) OR NEW.banned_until>now()) THEN
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.guardian_requests WHERE guardian_user=OLD.id AND state IN ('pending','verified') ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_guardian(s.club_id,s.socio_id,OLD.id,'guardian_account_invalid');
  END LOOP;
  FOR s IN SELECT DISTINCT club_id,socio_id FROM kx_club_card_private.consents WHERE actor=OLD.id AND state='approved' ORDER BY club_id,socio_id LOOP
   PERFORM kx_club_card_private.invalidate_consent(s.club_id,s.socio_id,NULL,'account_invalid',OLD.id);
  END LOOP;
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_club_card_auth_eligibility_change AFTER UPDATE OF deleted_at,email_confirmed_at,is_anonymous,banned_until ON auth.users FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_auth_eligibility_change();

CREATE FUNCTION kx_club_card_private.on_catalog_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s record; changed boolean;
BEGIN
 IF TG_OP='DELETE' THEN changed:=true;
 ELSIF TG_TABLE_NAME='disciplinas' THEN changed:=ROW(OLD.id,OLD.club_id,OLD.nombre,OLD.activa) IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.nombre,NEW.activa);
 ELSIF TG_TABLE_NAME='grupos' THEN changed:=ROW(OLD.id,OLD.club_id,OLD.nombre,OLD.activo,OLD.disciplina_id,OLD.temporada_inicio,OLD.temporada_fin) IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.nombre,NEW.activo,NEW.disciplina_id,NEW.temporada_inicio,NEW.temporada_fin);
 ELSIF TG_TABLE_NAME='grados' THEN changed:=ROW(OLD.id,OLD.club_id,OLD.nombre,OLD.activo,OLD.disciplina_id) IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.nombre,NEW.activo,NEW.disciplina_id);
 ELSE changed:=false;END IF;
 IF changed THEN
  FOR s IN SELECT DISTINCT c.club_id,c.socio_id FROM kx_club_card_private.cards c JOIN public.socio_disciplinas e ON e.id=c.enrollment_id AND e.club_id=c.club_id AND e.socio_id=c.socio_id WHERE c.state='active' AND e.club_id=OLD.club_id
   AND CASE TG_TABLE_NAME WHEN 'disciplinas' THEN e.disciplina_id=OLD.id WHEN 'grupos' THEN e.grupo_id=OLD.id WHEN 'grados' THEN e.grado_id=OLD.id ELSE false END ORDER BY c.club_id,c.socio_id LOOP
   PERFORM kx_club_card_private.lock_subject(s.club_id,s.socio_id);
   PERFORM kx_club_card_private.invalidate_cards(s.club_id,s.socio_id,NULL,'catalog_changed');
  END LOOP;
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD;ELSE RETURN NEW;END IF;
END$$;
CREATE TRIGGER kx_club_card_discipline_change AFTER UPDATE OF id,club_id,nombre,activa OR DELETE ON public.disciplinas FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_catalog_change();
CREATE TRIGGER kx_club_card_group_change AFTER UPDATE OF id,club_id,nombre,activo,disciplina_id,temporada_inicio,temporada_fin OR DELETE ON public.grupos FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_catalog_change();
CREATE TRIGGER kx_club_card_grade_change AFTER UPDATE OF id,club_id,nombre,activo,disciplina_id OR DELETE ON public.grados FOR EACH ROW EXECUTE FUNCTION kx_club_card_private.on_catalog_change();

REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_club_card_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION
 public.kx_club_card_guardian_request_v1(uuid,uuid,uuid),public.kx_club_card_guardian_status_v1(uuid,uuid),public.kx_club_card_guardian_queue_v1(integer,integer),public.kx_club_card_guardian_review_v1(uuid,integer,text,uuid,date,boolean),
 public.kx_club_card_consent_v1(uuid,uuid),public.kx_club_card_consent_decide_v1(uuid,uuid,integer,text,boolean,boolean),public.kx_club_card_consent_withdraw_v1(uuid,uuid,integer),public.kx_club_card_my_withdrawals_v1(integer,integer),
 public.kx_club_card_template_v1(uuid),public.kx_club_card_template_save_v1(uuid,integer,text,text,text,text),
 public.kx_club_card_issue_v1(uuid,uuid,uuid,integer,integer,uuid,boolean),public.kx_club_card_print_rotate_v1(uuid,uuid,integer,uuid,boolean),
 public.kx_club_card_mine_v1(uuid,uuid),public.kx_club_card_revoke_v1(uuid,uuid,integer,boolean),public.kx_club_cards_list_v1(uuid,integer,integer),
 public.kx_club_card_verify_v1(uuid,text),public.kx_club_card_print_check_v1(uuid,uuid,uuid,integer,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION
 public.kx_club_card_guardian_request_v1(uuid,uuid,uuid),public.kx_club_card_guardian_status_v1(uuid,uuid),public.kx_club_card_guardian_queue_v1(integer,integer),public.kx_club_card_guardian_review_v1(uuid,integer,text,uuid,date,boolean),
 public.kx_club_card_consent_v1(uuid,uuid),public.kx_club_card_consent_decide_v1(uuid,uuid,integer,text,boolean,boolean),public.kx_club_card_consent_withdraw_v1(uuid,uuid,integer),public.kx_club_card_my_withdrawals_v1(integer,integer),
 public.kx_club_card_template_v1(uuid),public.kx_club_card_template_save_v1(uuid,integer,text,text,text,text),
 public.kx_club_card_issue_v1(uuid,uuid,uuid,integer,integer,uuid,boolean),public.kx_club_card_print_rotate_v1(uuid,uuid,integer,uuid,boolean),
 public.kx_club_card_mine_v1(uuid,uuid),public.kx_club_card_revoke_v1(uuid,uuid,integer,boolean),public.kx_club_cards_list_v1(uuid,integer,integer),
 public.kx_club_card_verify_v1(uuid,text),public.kx_club_card_print_check_v1(uuid,uuid,uuid,integer,text)
 TO authenticated;
COMMIT;
