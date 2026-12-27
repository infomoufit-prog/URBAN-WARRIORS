-- Private federation credential. The verified v200 license remains the authority.
-- No data is published: the anonymous QR endpoint returns a validity bit only.
BEGIN;
CREATE SCHEMA kx_fed_card_private;
REVOKE ALL ON SCHEMA kx_fed_card_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE kx_fed_card_private.cards (
 license_id uuid PRIMARY KEY REFERENCES public.kombax_federation_licenses_v200(id) ON DELETE CASCADE,
 federation_id uuid NOT NULL, token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
 revision integer NOT NULL CHECK(revision>0), status text NOT NULL CHECK(status IN ('active','revoked','source_changed')),
 source_digest bytea NOT NULL, expires_at date NOT NULL,
 primary_color text NOT NULL CHECK(primary_color~'^#[0-9a-f]{6}$'),
 secondary_color text NOT NULL CHECK(secondary_color~'^#[0-9a-f]{6}$'),
 guardian_request_id uuid, guardian_user uuid,
 issued_by uuid NOT NULL, issued_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((guardian_request_id IS NULL)=(guardian_user IS NULL))
);
CREATE TABLE kx_fed_card_private.guardian_permissions(
 license_id uuid PRIMARY KEY REFERENCES public.kombax_federation_licenses_v200(id) ON DELETE CASCADE,
 guardian_request_id uuid NOT NULL, guardian_user uuid NOT NULL,
 source_digest bytea NOT NULL, policy_version text NOT NULL CHECK(policy_version='federation-private-card-20226-v1'),
 granted_at timestamptz NOT NULL DEFAULT now(), withdrawn_at timestamptz
);
CREATE TABLE kx_fed_card_private.audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 federation_id uuid NOT NULL, license_id uuid NOT NULL,
 actor uuid, action text NOT NULL, revision integer NOT NULL,
 happened_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE kx_fed_card_private.cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_card_private.guardian_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_fed_card_private.audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA kx_fed_card_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA kx_fed_card_private FROM PUBLIC,anon,authenticated,service_role;
-- Exact federation role only, no temporary support/global administrator bypass.
CREATE FUNCTION kx_fed_card_private.fed_cap(f uuid,u uuid,cap text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT kx_club_card_private.adult_account(u) AND EXISTS(
 SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=f AND d.tipo='federacion' AND d.estado='activo'
 AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal'
 AND (d.perfil_id=u OR EXISTS(SELECT 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=f AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin'))
 OR EXISTS(SELECT 1 FROM public.kombax_federation_team_v200 t JOIN public.kombax_federation_role_capabilities_v200 rc ON rc.role_code=t.role_code
 WHERE t.federation_profile_id=f AND t.perfil_id=u AND t.status='active' AND rc.capability_key=cap)))
$$;
CREATE FUNCTION kx_fed_card_private.source_digest(l public.kombax_federation_licenses_v200) RETURNS bytea
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT sha256(convert_to(jsonb_build_array(l.id,l.federation_profile_id,l.club_id,l.holder_profile_id,l.holder_club_member_id,l.holder_direct_profile_id,
 l.holder_name,l.discipline,l.category,l.license_number,l.season,l.valid_from,l.expires_at,l.status,l.verification_status)::text,'UTF8'))
$$;
-- Verify that all populated subject references point to one real holder, never a self-asserted name alone.
CREATE FUNCTION kx_fed_card_private.subject(l public.kombax_federation_licenses_v200) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE member public.socios; d public.perfiles_kombax_directos; holder uuid; dob date; member_dob date; child boolean:=false;
BEGIN
 IF l.id IS NULL THEN RETURN NULL;END IF;
 IF l.holder_club_member_id IS NOT NULL THEN
  SELECT * INTO member FROM public.socios WHERE id=l.holder_club_member_id AND club_id=l.club_id;
  IF member.id IS NULL OR NOT kx_club_card_private.member_valid(l.club_id,member.id) THEN RETURN NULL;END IF;
  holder:=member.perfil_id; member_dob:=member.fecha_nacimiento;
  child:=member_dob>(kx_club_card_private.today()-interval '18 years')::date;
  -- Child credentials are guardian-controlled, not an adult guardian's account mistakenly used as holder.
  IF child THEN
   IF l.holder_direct_profile_id IS NOT NULL OR (l.holder_profile_id IS NOT NULL AND l.holder_profile_id IS DISTINCT FROM holder) THEN RETURN NULL;END IF;
   RETURN jsonb_build_object('minor',true);
  END IF;
 ELSE
  IF l.club_id IS NOT NULL THEN RETURN NULL;END IF;
 END IF;
 IF l.holder_direct_profile_id IS NOT NULL THEN
  SELECT * INTO d FROM public.perfiles_kombax_directos WHERE id=l.holder_direct_profile_id AND tipo IN ('competidor','profesional') AND estado='activo' AND moderacion_estado='normal';
  IF d.id IS NULL OR d.perfil_id IS NULL OR (holder IS NOT NULL AND holder IS DISTINCT FROM d.perfil_id) THEN RETURN NULL;END IF;
  holder:=d.perfil_id;
 END IF;
 IF holder IS NULL THEN holder:=l.holder_profile_id;END IF;
 IF holder IS NULL OR (l.holder_profile_id IS NOT NULL AND l.holder_profile_id IS DISTINCT FROM holder)
 OR (member.id IS NOT NULL AND member.perfil_id IS DISTINCT FROM holder) OR NOT kx_club_card_private.adult_account(holder) THEN RETURN NULL;END IF;
 SELECT a.fecha_nacimiento INTO dob FROM public.kombax_account_private_r117 a WHERE a.perfil_id=holder;
 IF member_dob IS NOT NULL AND member_dob IS DISTINCT FROM dob THEN RETURN NULL;END IF;
 RETURN jsonb_build_object('minor',false,'holder',holder);
END$$;
CREATE FUNCTION kx_fed_card_private.eligible(l public.kombax_federation_licenses_v200) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(l.id IS NOT NULL AND l.federation_profile_id IS NOT NULL
 AND l.status='active' AND l.verification_status='verified' AND l.valid_from<=kx_club_card_private.today()
 AND l.expires_at>=kx_club_card_private.today() AND isfinite(l.valid_from) AND isfinite(l.expires_at)
 AND length(btrim(l.holder_name)) BETWEEN 1 AND 200 AND length(btrim(l.license_number)) BETWEEN 1 AND 100
 AND length(l.discipline)<=200 AND length(l.category)<=200 AND length(l.season)<=100
 AND EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=l.federation_profile_id AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal')
 AND (l.club_id IS NULL OR EXISTS(SELECT 1 FROM public.kombax_federation_club_relationships_v200 r JOIN public.clubes c ON c.id=r.club_id
 WHERE r.federation_profile_id=l.federation_profile_id AND r.club_id=l.club_id AND r.status='active' AND c.activo))
 AND kx_fed_card_private.subject(l) IS NOT NULL,false)
$$;
CREATE FUNCTION kx_fed_card_private.participant(l public.kombax_federation_licenses_v200,u uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((kx_fed_card_private.subject(l)->>'holder')::uuid=u OR
 (kx_fed_card_private.subject(l)->>'minor'='true' AND kx_club_card_private.guardian_id(l.club_id,l.holder_club_member_id,u) IS NOT NULL),false)
$$;
CREATE FUNCTION kx_fed_card_private.guardian_scope(l public.kombax_federation_licenses_v200) RETURNS bytea
LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT sha256(convert_to(jsonb_build_array(l.id,l.federation_profile_id,l.club_id,l.holder_profile_id,l.holder_club_member_id,l.holder_direct_profile_id)::text,'UTF8'))
$$;
CREATE FUNCTION kx_fed_card_private.guardian_allowed(l public.kombax_federation_licenses_v200,g kx_fed_card_private.guardian_permissions) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(g.license_id=l.id AND g.withdrawn_at IS NULL AND g.source_digest=kx_fed_card_private.guardian_scope(l)
 AND kx_club_card_private.guardian_current(g.guardian_request_id,l.club_id,l.holder_club_member_id,g.guardian_user),false)
$$;
CREATE FUNCTION kx_fed_card_private.valid(c kx_fed_card_private.cards,l public.kombax_federation_licenses_v200) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(c.status='active' AND c.license_id=l.id AND c.federation_id=l.federation_profile_id
 AND c.source_digest=kx_fed_card_private.source_digest(l) AND c.expires_at=l.expires_at AND kx_fed_card_private.eligible(l)
 AND CASE WHEN kx_fed_card_private.subject(l)->>'minor'='true' THEN EXISTS(
 SELECT 1 FROM kx_fed_card_private.guardian_permissions g WHERE g.license_id=l.id AND g.guardian_request_id=c.guardian_request_id
 AND g.guardian_user=c.guardian_user AND kx_fed_card_private.guardian_allowed(l,g))
 ELSE c.guardian_request_id IS NULL END,false)
$$;
CREATE FUNCTION kx_fed_card_private.log(f uuid,l uuid,u uuid,a text,r integer) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 INSERT INTO kx_fed_card_private.audit(federation_id,license_id,actor,action,revision) VALUES(f,l,u,a,r)
$$;
CREATE FUNCTION kx_fed_card_private.dto(l public.kombax_federation_licenses_v200,u uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_fed_card_private.cards;g kx_fed_card_private.guardian_permissions; f public.perfiles_kombax_directos; eligible boolean; minor boolean; manager boolean; participant boolean; valid boolean; logo text;
BEGIN
 SELECT * INTO c FROM kx_fed_card_private.cards WHERE license_id=l.id;
 SELECT * INTO g FROM kx_fed_card_private.guardian_permissions WHERE license_id=l.id;
 SELECT * INTO f FROM public.perfiles_kombax_directos WHERE id=l.federation_profile_id;
 eligible:=kx_fed_card_private.eligible(l);minor:=coalesce(kx_fed_card_private.subject(l)->>'minor'='true',false);
 manager:=kx_fed_card_private.fed_cap(l.federation_profile_id,u,'federation.licenses.read') AND kx_fed_card_private.fed_cap(l.federation_profile_id,u,'federation.licenses.approve');
 participant:=kx_fed_card_private.participant(l,u); valid:=kx_fed_card_private.valid(c,l);
 -- A canonical public organization logo only. Never copy a holder's image or arbitrary URL.
 IF f.avatar_path~('^[a-fA-F0-9-]{36}/'||f.id::text||'/[A-Za-z0-9_-]+[.](png|jpg|jpeg|webp)$') THEN logo:=f.avatar_path;END IF;
 RETURN jsonb_build_object('license_id',l.id,'federation_id',l.federation_profile_id,'revision',coalesce(c.revision,0),
 'state',CASE WHEN valid THEN 'active' WHEN c.status='revoked' THEN 'revoked' WHEN c.status='source_changed' THEN 'source_changed' WHEN c.license_id IS NOT NULL THEN 'unavailable' ELSE 'missing' END,
 'can_issue',manager AND eligible AND (NOT minor OR kx_fed_card_private.guardian_allowed(l,g)) AND c.license_id IS NULL,
 'can_renew',coalesce(manager AND eligible AND (NOT minor OR kx_fed_card_private.guardian_allowed(l,g)) AND c.status='source_changed',false),
 'can_design',manager AND valid,'can_revoke',manager AND c.license_id IS NOT NULL AND c.status<>'revoked',
 'can_guardian_allow',participant AND minor AND eligible AND g.license_id IS NULL,
 'can_guardian_withdraw',coalesce(participant AND minor AND g.guardian_user=u AND g.withdrawn_at IS NULL,false),
 'guardian_required',minor AND NOT kx_fed_card_private.guardian_allowed(l,g),
 'holder_name',left(l.holder_name,200),'federation_name',left(f.nombre_publico,200),'discipline',left(l.discipline,200),'category',left(l.category,200),
 'license_number',left(l.license_number,100),'season',left(l.season,100),'valid_from',l.valid_from,'expires_at',l.expires_at,
 'primary_color',coalesce(c.primary_color,'#1d4ed8'),'secondary_color',coalesce(c.secondary_color,'#ffffff'),
 'logo_path',logo,'token',CASE WHEN valid THEN c.token END);
END$$;
CREATE FUNCTION kx_fed_card_private.withdrawal_dto(l public.kombax_federation_licenses_v200,u uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('license_id',l.id,'federation_id',l.federation_profile_id,'revision',coalesce(c.revision,0),
 'state','unavailable','can_issue',false,'can_renew',false,'can_design',false,'can_revoke',false,'can_guardian_allow',false,
 'can_guardian_withdraw',coalesce(g.guardian_user=u AND g.withdrawn_at IS NULL,false),'guardian_required',false,
 'holder_name',null,'federation_name',null,'discipline',null,'category',null,'license_number',null,'season',null,
 'valid_from',null,'expires_at',null,'primary_color','#1d4ed8','secondary_color','#ffffff','logo_path',null,'token',null)
 FROM (SELECT l.id AS license_id) x LEFT JOIN kx_fed_card_private.cards c ON c.license_id=x.license_id
 LEFT JOIN kx_fed_card_private.guardian_permissions g ON g.license_id=x.license_id
$$;
CREATE FUNCTION public.kx_federation_card_v1(p_action text,p_federation uuid DEFAULT NULL,p_license uuid DEFAULT NULL,p_revision integer DEFAULT NULL,p_payload jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid();l public.kombax_federation_licenses_v200;c kx_fed_card_private.cards;g kx_fed_card_private.guardian_permissions;
 a text:=p_action;payload jsonb:=coalesce(p_payload,'{}');manager boolean;minor boolean;part boolean; primary_hex text;secondary_hex text; gr uuid; member_filter uuid; profile_filter uuid; club_filter uuid;
BEGIN
 PERFORM kx_club_card_private.require_live_write(false);
 IF jsonb_typeof(payload)<>'object' OR a IS NULL OR a NOT IN ('mine','get','issue','renew','design','revoke','guardian_allow','guardian_withdraw') THEN RAISE EXCEPTION 'FED_CARD_INVALID' USING ERRCODE='22023';END IF;
 IF a='mine' THEN
  member_filter:=nullif(payload->>'member_id','')::uuid;profile_filter:=nullif(payload->>'profile_id','')::uuid;club_filter:=nullif(payload->>'club_id','')::uuid;
  IF (member_filter IS NULL)<>(club_filter IS NULL) OR (member_filter IS NOT NULL AND profile_filter IS NOT NULL) THEN RAISE EXCEPTION 'FED_CARD_INVALID';END IF;
  RETURN jsonb_build_object('items',coalesce((SELECT jsonb_agg(CASE WHEN kx_fed_card_private.participant(x,u) THEN kx_fed_card_private.dto(x,u) ELSE kx_fed_card_private.withdrawal_dto(x,u) END) FROM(
   SELECT q.* FROM public.kombax_federation_licenses_v200 q WHERE q.federation_profile_id IS NOT NULL
   AND (member_filter IS NULL OR (q.holder_club_member_id=member_filter AND q.club_id=club_filter))
   AND (profile_filter IS NULL OR q.holder_direct_profile_id=profile_filter)
   AND (kx_fed_card_private.participant(q,u) OR EXISTS(SELECT 1 FROM kx_fed_card_private.guardian_permissions prior WHERE prior.license_id=q.id AND prior.guardian_user=u AND prior.withdrawn_at IS NULL)) ORDER BY q.expires_at DESC NULLS LAST,q.id LIMIT 100)x),'[]'::jsonb));
 END IF;
 IF p_federation IS NULL OR p_license IS NULL THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 -- Source locks precede card mutation; licenses cannot change across issuance.
 SELECT * INTO l FROM public.kombax_federation_licenses_v200 WHERE id=p_license AND federation_profile_id=p_federation FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.perfiles_kombax_directos WHERE id=p_federation FOR SHARE;
 IF l.club_id IS NOT NULL THEN
  PERFORM 1 FROM public.clubes WHERE id=l.club_id FOR SHARE;
  PERFORM 1 FROM public.kombax_federation_club_relationships_v200 WHERE federation_profile_id=p_federation AND club_id=l.club_id FOR SHARE;
 END IF;
 IF l.holder_club_member_id IS NOT NULL THEN PERFORM 1 FROM public.socios WHERE id=l.holder_club_member_id AND club_id=l.club_id FOR SHARE;END IF;
 IF l.holder_direct_profile_id IS NOT NULL THEN PERFORM 1 FROM public.perfiles_kombax_directos WHERE id=l.holder_direct_profile_id FOR SHARE;END IF;
 -- Lock memberships governing issuer rights. Re-check effective role after locks.
 PERFORM 1 FROM public.kombax_perfil_gestores WHERE perfil_directo_id=p_federation AND perfil_id=u FOR SHARE;
 PERFORM 1 FROM public.kombax_federation_team_v200 WHERE federation_profile_id=p_federation AND perfil_id=u FOR SHARE;
 manager:=kx_fed_card_private.fed_cap(p_federation,u,'federation.licenses.read') AND kx_fed_card_private.fed_cap(p_federation,u,'federation.licenses.approve');
 part:=kx_fed_card_private.participant(l,u);
 IF NOT (kx_fed_card_private.fed_cap(p_federation,u,'federation.licenses.read') OR part) THEN
  IF a NOT IN ('get','guardian_withdraw') OR NOT EXISTS(SELECT 1 FROM kx_fed_card_private.guardian_permissions prior WHERE prior.license_id=l.id AND prior.guardian_user=u AND prior.withdrawn_at IS NULL) THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  IF a='get' THEN RETURN kx_fed_card_private.withdrawal_dto(l,u);END IF;
 END IF;
 IF a='get' THEN RETURN kx_fed_card_private.dto(l,u);END IF;
 SELECT * INTO c FROM kx_fed_card_private.cards WHERE license_id=l.id FOR UPDATE;
 SELECT * INTO g FROM kx_fed_card_private.guardian_permissions WHERE license_id=l.id FOR UPDATE;
 IF p_revision IS DISTINCT FROM coalesce(c.revision,0) OR payload->'confirmed' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'FED_CARD_STALE' USING ERRCODE='22023';END IF;
 minor:=coalesce(kx_fed_card_private.subject(l)->>'minor'='true',false);
 IF a IN ('guardian_allow','guardian_withdraw') THEN
  IF a='guardian_allow' THEN
   IF NOT part OR NOT minor THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
   gr:=kx_club_card_private.guardian_id(l.club_id,l.holder_club_member_id,u);
   PERFORM 1 FROM kx_club_card_private.guardian_requests WHERE id=gr AND guardian_user=u FOR SHARE;
   IF gr IS NULL OR NOT kx_club_card_private.guardian_current(gr,l.club_id,l.holder_club_member_id,u) THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
   IF g.license_id IS NOT NULL OR NOT kx_fed_card_private.eligible(l) OR payload->>'policy' IS DISTINCT FROM 'federation-private-card-20226-v1' THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
   INSERT INTO kx_fed_card_private.guardian_permissions(license_id,guardian_request_id,guardian_user,source_digest,policy_version)
   VALUES(l.id,gr,u,kx_fed_card_private.guardian_scope(l),'federation-private-card-20226-v1');
  ELSE
   IF g.guardian_user IS DISTINCT FROM u OR g.withdrawn_at IS NOT NULL THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
   UPDATE kx_fed_card_private.guardian_permissions SET withdrawn_at=now() WHERE license_id=l.id;
   UPDATE kx_fed_card_private.cards SET status='revoked',revision=revision+1,updated_at=now() WHERE license_id=l.id AND status<>'revoked' RETURNING * INTO c;
  END IF;
  PERFORM kx_fed_card_private.log(p_federation,l.id,u,a,coalesce(c.revision,0));
  RETURN CASE WHEN part OR manager THEN kx_fed_card_private.dto(l,u) ELSE kx_fed_card_private.withdrawal_dto(l,u) END;
 END IF;
 IF NOT manager THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 IF a='revoke' THEN
  IF c.license_id IS NULL OR c.status='revoked' THEN RAISE EXCEPTION 'FED_CARD_STALE';END IF;
  UPDATE kx_fed_card_private.cards SET status='revoked',revision=revision+1,updated_at=now() WHERE license_id=l.id RETURNING * INTO c;
 ELSE
  IF NOT kx_fed_card_private.eligible(l) OR (minor AND NOT kx_fed_card_private.guardian_allowed(l,g)) THEN RAISE EXCEPTION 'FED_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
  primary_hex:=lower(payload->>'primary_color');secondary_hex:=lower(payload->>'secondary_color');
  IF primary_hex IS NULL OR primary_hex!~'^#[0-9a-f]{6}$' OR secondary_hex IS NULL OR secondary_hex!~'^#[0-9a-f]{6}$' THEN RAISE EXCEPTION 'FED_CARD_INVALID' USING ERRCODE='22023';END IF;
  IF a='issue' AND c.license_id IS NULL THEN
   INSERT INTO kx_fed_card_private.cards(license_id,federation_id,revision,status,source_digest,expires_at,primary_color,secondary_color,guardian_request_id,guardian_user,issued_by)
   VALUES(l.id,p_federation,1,'active',kx_fed_card_private.source_digest(l),l.expires_at,primary_hex,secondary_hex,CASE WHEN minor THEN g.guardian_request_id END,CASE WHEN minor THEN g.guardian_user END,u) RETURNING * INTO c;
  ELSIF a='renew' AND c.status='source_changed' THEN
   UPDATE kx_fed_card_private.cards SET status='active',token=gen_random_uuid(),revision=revision+1,source_digest=kx_fed_card_private.source_digest(l),expires_at=l.expires_at,
    primary_color=primary_hex,secondary_color=secondary_hex,guardian_request_id=CASE WHEN minor THEN g.guardian_request_id END,guardian_user=CASE WHEN minor THEN g.guardian_user END,
    issued_by=u,issued_at=now(),updated_at=now() WHERE license_id=l.id RETURNING * INTO c;
  ELSIF a='design' AND kx_fed_card_private.valid(c,l) THEN
   UPDATE kx_fed_card_private.cards SET primary_color=primary_hex,secondary_color=secondary_hex,revision=revision+1,updated_at=now() WHERE license_id=l.id RETURNING * INTO c;
  ELSE RAISE EXCEPTION 'FED_CARD_STALE' USING ERRCODE='22023';END IF;
 END IF;
 PERFORM kx_fed_card_private.log(p_federation,l.id,u,a,c.revision);
 RETURN kx_fed_card_private.dto(l,u);
END$$;
CREATE FUNCTION public.kx_federation_card_verify_v1(p_token uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('valid',coalesce((SELECT kx_fed_card_private.valid(c,l) FROM kx_fed_card_private.cards c
 JOIN public.kombax_federation_licenses_v200 l ON l.id=c.license_id WHERE c.token=p_token),false))
$$;
-- Source drift permanently retires the prior QR even if the license is subsequently restored.
CREATE FUNCTION kx_fed_card_private.on_license_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_fed_card_private.cards;
BEGIN
 IF kx_fed_card_private.source_digest(OLD) IS DISTINCT FROM kx_fed_card_private.source_digest(NEW) THEN
  UPDATE kx_fed_card_private.cards SET status='source_changed',revision=revision+1,updated_at=now() WHERE license_id=OLD.id AND status='active' RETURNING * INTO c;
  IF c.license_id IS NOT NULL THEN PERFORM kx_fed_card_private.log(c.federation_id,c.license_id,auth.uid(),'source_changed',c.revision);END IF;
 END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_federation_card_source_changed AFTER UPDATE ON public.kombax_federation_licenses_v200 FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.on_license_change();
CREATE FUNCTION kx_fed_card_private.retire_dependency() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE affected record; source_id uuid; scope_id uuid;
BEGIN
 IF TG_TABLE_NAME='perfiles_kombax_directos' THEN
  IF TG_OP='UPDATE' AND ROW(OLD.perfil_id,OLD.tipo,OLD.estado,OLD.verificacion_estado,OLD.moderacion_estado) IS NOT DISTINCT FROM ROW(NEW.perfil_id,NEW.tipo,NEW.estado,NEW.verificacion_estado,NEW.moderacion_estado) THEN RETURN NEW;END IF;
  source_id:=OLD.id;
 ELSIF TG_TABLE_NAME='clubes' THEN
  IF TG_OP='UPDATE' AND OLD.activo IS NOT DISTINCT FROM NEW.activo THEN RETURN NEW;END IF; source_id:=OLD.id;
 ELSIF TG_TABLE_NAME='socios' THEN
  IF TG_OP='UPDATE' AND ROW(OLD.club_id,OLD.perfil_id,OLD.estado,OLD.fecha_alta,OLD.fecha_baja,OLD.fecha_nacimiento,OLD.kombax_acceso_estado) IS NOT DISTINCT FROM ROW(NEW.club_id,NEW.perfil_id,NEW.estado,NEW.fecha_alta,NEW.fecha_baja,NEW.fecha_nacimiento,NEW.kombax_acceso_estado) THEN RETURN NEW;END IF;source_id:=OLD.id;
 ELSE
  IF TG_OP='UPDATE' AND ROW(OLD.federation_profile_id,OLD.club_id,OLD.status) IS NOT DISTINCT FROM ROW(NEW.federation_profile_id,NEW.club_id,NEW.status) THEN RETURN NEW;END IF;source_id:=OLD.club_id;scope_id:=OLD.federation_profile_id;
 END IF;
 FOR affected IN UPDATE kx_fed_card_private.cards c SET status='source_changed',revision=c.revision+1,updated_at=now()
 FROM public.kombax_federation_licenses_v200 l WHERE l.id=c.license_id AND c.status='active' AND
 CASE TG_TABLE_NAME WHEN 'perfiles_kombax_directos' THEN l.federation_profile_id=source_id OR l.holder_direct_profile_id=source_id
 WHEN 'clubes' THEN l.club_id=source_id WHEN 'socios' THEN l.holder_club_member_id=source_id
 ELSE l.club_id=source_id AND l.federation_profile_id=scope_id END
 RETURNING c.federation_id,c.license_id,c.revision LOOP
 PERFORM kx_fed_card_private.log(affected.federation_id,affected.license_id,auth.uid(),'dependency_changed',affected.revision);
 END LOOP;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END$$;
CREATE TRIGGER kx_federation_card_issuer_changed AFTER UPDATE OR DELETE ON public.perfiles_kombax_directos FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.retire_dependency();
CREATE TRIGGER kx_federation_card_club_changed AFTER UPDATE OR DELETE ON public.clubes FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.retire_dependency();
CREATE TRIGGER kx_federation_card_member_changed AFTER UPDATE OR DELETE ON public.socios FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.retire_dependency();
CREATE TRIGGER kx_federation_card_affiliation_changed AFTER UPDATE OR DELETE ON public.kombax_federation_club_relationships_v200 FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.retire_dependency();
CREATE FUNCTION kx_fed_card_private.on_guardian_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c record;
BEGIN
 IF TG_OP='UPDATE' AND NEW.state='verified' AND OLD.state='verified' AND ROW(OLD.guardian_user,OLD.club_id,OLD.socio_id) IS NOT DISTINCT FROM ROW(NEW.guardian_user,NEW.club_id,NEW.socio_id) THEN RETURN NEW;END IF;
 FOR c IN UPDATE kx_fed_card_private.cards SET status='revoked',revision=revision+1,updated_at=now()
 WHERE guardian_request_id=OLD.id AND status<>'revoked' RETURNING federation_id,license_id,revision LOOP
 PERFORM kx_fed_card_private.log(c.federation_id,c.license_id,auth.uid(),'guardian_revoked',c.revision);
 END LOOP;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END$$;
CREATE TRIGGER kx_federation_card_guardian_changed AFTER UPDATE OR DELETE ON kx_club_card_private.guardian_requests FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.on_guardian_change();
CREATE FUNCTION kx_fed_card_private.on_license_deleted() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE c kx_fed_card_private.cards;
BEGIN
 SELECT * INTO c FROM kx_fed_card_private.cards WHERE license_id=OLD.id;
 IF c.license_id IS NOT NULL THEN PERFORM kx_fed_card_private.log(c.federation_id,c.license_id,auth.uid(),'license_deleted',c.revision);END IF;
 RETURN OLD;
END$$;
CREATE TRIGGER kx_federation_card_deleted BEFORE DELETE ON public.kombax_federation_licenses_v200 FOR EACH ROW EXECUTE FUNCTION kx_fed_card_private.on_license_deleted();
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA kx_fed_card_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.kx_federation_card_v1(text,uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_federation_card_v1(text,uuid,uuid,integer,jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.kx_federation_card_verify_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_federation_card_verify_v1(uuid) TO anon,authenticated;
COMMIT;
