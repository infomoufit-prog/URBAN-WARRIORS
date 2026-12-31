-- REVIEW ONLY. Private card supplemental identification; no public/QR DTO changes.
BEGIN;
-- Fail closed if deployed helper bodies/owner changed since verified 20247 review.
DO $$ DECLARE r record;p record;BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('kx_club_card_private.card_current(kx_club_card_private.cards)','d33cb1d0fbbde124967c6ef0dd137bcd',true),
 ('kx_club_card_private.consent_current(kx_club_card_private.consents)','8e516f19ab7c181fca1329d1e801fe35',true),
 ('kx_club_card_private.current_consent(uuid,uuid)','cf01ab2308058d1c59894989049494d9',true),
 ('kx_club_card_private.latest_card(uuid,uuid)','8ade60c2b3bf9b700cdf97fa53aac00c',true),
 ('kx_club_card_private.lock_active_club(uuid)','927a3c15b3bca602427cf79731189a67',true),
 ('kx_club_card_private.lock_manager(uuid,uuid)','5e8de7f5b3f128cc636ca279d8eb7a49',true),
 ('kx_club_card_private.lock_subject(uuid,uuid)','83fbed3b024872fcc3a48b9cf84798f3',true),
 ('kx_club_card_private.manager(uuid,uuid)','f1f7a7cc4d16fd2d3dd67ac38be53db2',true),
 ('kx_club_card_private.record_event(uuid,uuid,uuid,text,integer)','d29289f4865cdc605a8881b81b34509f',true),
 ('kx_club_card_private.require_live(boolean)','702081301c1187002a29f40e528e96d6',true),
 ('kx_club_card_private.require_live_write(boolean)','698af4bbe7b51058544224c1f7f9ec14',true),
 ('kx_club_card_private.today()','eda07c67d8d35a5fb5f82f5a8302897e',false),
 ('kx_club_card_private.viewer(uuid,uuid,uuid)','a40ecee694398412f7ad5dae8b0b8ad8',true),
 ('public.kx_club_card_save_from_enrollment_v1(uuid,uuid,uuid,integer,integer,uuid,boolean,text,text)','044e746bb92fa7cceec6d595380d5bf3',true)
 ) AS x(sig,body_md5,definer) LOOP
 SELECT md5(prosrc) AS body_md5,prosecdef,pg_get_userbyid(proowner) AS owner,proconfig INTO p FROM pg_proc WHERE oid=to_regprocedure(r.sig);
 IF NOT FOUND OR p.body_md5 IS DISTINCT FROM r.body_md5 OR p.owner IS DISTINCT FROM 'postgres' OR p.prosecdef IS DISTINCT FROM r.definer OR p.proconfig IS DISTINCT FROM ARRAY['search_path=""']::text[] THEN RAISE EXCEPTION 'CLUB_CARD_IDENTIFICATION_SOURCE_DRIFT %',r.sig;END IF;
 END LOOP;
END $$;
CREATE TABLE kx_club_card_private.identification_config_20248(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false);
INSERT INTO kx_club_card_private.identification_config_20248(singleton) VALUES(true);
CREATE TABLE kx_club_card_private.identification_20248(
 club_id uuid NOT NULL,socio_id uuid NOT NULL,consent_version integer NOT NULL,
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 1000000000),
 discipline text CHECK(discipline IS NULL OR (length(discipline) BETWEEN 1 AND 64 AND discipline=btrim(discipline) AND discipline!~'[<>[:cntrl:]]')),
 age_mode text NOT NULL CHECK(age_mode IN ('none','range','exact')),
 age_scope_ref text CHECK(age_scope_ref IS NULL OR (length(age_scope_ref) BETWEEN 3 AND 80 AND age_scope_ref=btrim(age_scope_ref) AND age_scope_ref!~'[<>[:cntrl:]]')),
 institutional_phone text CHECK(institutional_phone IS NULL OR (length(institutional_phone) BETWEEN 6 AND 24 AND institutional_phone~'^\+?[0-9][0-9 ()-]*[0-9]$' AND length(regexp_replace(institutional_phone,'[^0-9]','','g'))>=6)),
 updated_by uuid NOT NULL,updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(club_id,socio_id),
 FOREIGN KEY(club_id,socio_id,consent_version) REFERENCES kx_club_card_private.consents(club_id,socio_id,version) ON DELETE CASCADE,
 CHECK((age_mode='none')=(age_scope_ref IS NULL))
);
ALTER TABLE kx_club_card_private.identification_config_20248 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_club_card_private.identification_20248 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.identification_config_20248,kx_club_card_private.identification_20248 FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_card_private.identification_enabled_20248() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$ SELECT coalesce((SELECT enabled FROM kx_club_card_private.identification_config_20248 WHERE singleton),false) $$;
CREATE FUNCTION public.kx_club_card_identification_status_20248(p_club uuid,p_socio uuid,p_card uuid,p_revision integer) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE manager boolean;c kx_club_card_private.cards;co kx_club_card_private.consents;r kx_club_card_private.identification_20248;years integer;phone text;active boolean;
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.identification_enabled_20248() OR NOT kx_club_card_private.viewer(p_club,p_socio,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 manager:=kx_club_card_private.manager(p_club,auth.uid());co:=kx_club_card_private.current_consent(p_club,p_socio);c:=kx_club_card_private.latest_card(p_club,p_socio);
 IF NOT kx_club_card_private.consent_current(co) OR p_revision IS DISTINCT FROM coalesce(c.revision,0) THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 active:=coalesce(kx_club_card_private.card_current(c),false);
 IF active THEN IF p_card IS DISTINCT FROM c.id THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 ELSIF NOT manager OR p_card IS NOT NULL THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 SELECT * INTO r FROM kx_club_card_private.identification_20248 WHERE club_id=p_club AND socio_id=p_socio AND consent_version=co.version;
 IF co.print_copy AND (r.age_mode IN ('exact','range') OR manager) THEN SELECT extract(year from age(kx_club_card_private.today(),s.fecha_nacimiento))::integer INTO years FROM public.socios s WHERE s.club_id=p_club AND s.id=p_socio;END IF;
 IF manager THEN SELECT CASE WHEN length(btrim(cl.telefono)) BETWEEN 6 AND 24 AND btrim(cl.telefono)~'^\+?[0-9][0-9 ()-]*[0-9]$' AND length(regexp_replace(cl.telefono,'[^0-9]','','g'))>=6 THEN btrim(cl.telefono) END INTO phone FROM public.clubes cl WHERE cl.id=p_club;END IF;
 RETURN jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card_id',CASE WHEN active THEN c.id END,'card_revision',p_revision,'consent_version',co.version,'revision',coalesce(r.revision,0),'can_edit',manager,'discipline',r.discipline,'age_mode',coalesce(r.age_mode,'none'),'age',CASE WHEN r.age_mode='exact' AND years BETWEEN 0 AND 120 THEN to_jsonb(years) WHEN r.age_mode='range' AND years BETWEEN 0 AND 120 THEN to_jsonb(CASE WHEN years<18 THEN 'under18' ELSE 'adult' END) ELSE NULL END,'institutional_phone',r.institutional_phone)||CASE WHEN manager THEN jsonb_build_object('age_available',coalesce(years BETWEEN 0 AND 120,false),'age_scope_ref',r.age_scope_ref,'phone_suggestion',phone) ELSE '{}'::jsonb END;
END$$;
CREATE FUNCTION public.kx_club_card_identification_save_20248(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_expected integer,p_consent_version integer,p_discipline text,p_age_mode text,p_age_scope_ref text,p_age_written_scope boolean,p_phone text,p_institutional_phone_confirmed boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old jsonb;d text:=nullif(btrim(p_discipline),'');a text:=nullif(btrim(p_age_scope_ref),'');ph text:=nullif(btrim(p_phone),'');
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 IF NOT kx_club_card_private.identification_enabled_20248() THEN RAISE EXCEPTION 'CLUB_CARD_DISABLED';END IF;
 PERFORM kx_club_card_private.lock_active_club(p_club);PERFORM kx_club_card_private.lock_manager(p_club,auth.uid());
 PERFORM 1 FROM public.socios WHERE club_id=p_club AND id=p_socio FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 PERFORM kx_club_card_private.lock_subject(p_club,p_socio);
 old:=public.kx_club_card_identification_status_20248(p_club,p_socio,p_card,p_revision);
 IF old->>'can_edit' IS DISTINCT FROM 'true' OR p_expected IS DISTINCT FROM (old->>'revision')::integer OR p_expected NOT BETWEEN 0 AND 999999999 OR p_consent_version IS DISTINCT FROM (old->>'consent_version')::integer THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 IF d IS NOT NULL AND (length(d)>64 OR d~'[<>[:cntrl:]]') OR p_age_mode IS NULL OR p_age_mode NOT IN ('none','range','exact') OR ph IS NOT NULL AND (length(ph) NOT BETWEEN 6 AND 24 OR ph!~'^\+?[0-9][0-9 ()-]*[0-9]$' OR length(regexp_replace(ph,'[^0-9]','','g'))<6) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 IF p_age_mode='none' THEN a:=NULL;
 ELSIF old->>'age_available' IS DISTINCT FROM 'true' OR a IS NULL OR length(a) NOT BETWEEN 3 AND 80 OR a~'[<>[:cntrl:]]' OR (p_age_written_scope IS DISTINCT FROM true AND (old->>'age_mode' IS DISTINCT FROM p_age_mode OR old->>'age_scope_ref' IS DISTINCT FROM a)) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 IF ph IS NOT NULL AND ph IS DISTINCT FROM old->>'institutional_phone' AND p_institutional_phone_confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 INSERT INTO kx_club_card_private.identification_20248(club_id,socio_id,consent_version,revision,discipline,age_mode,age_scope_ref,institutional_phone,updated_by)
 VALUES(p_club,p_socio,p_consent_version,p_expected+1,d,p_age_mode,a,ph,auth.uid())
 ON CONFLICT(club_id,socio_id) DO UPDATE SET consent_version=excluded.consent_version,revision=excluded.revision,discipline=excluded.discipline,age_mode=excluded.age_mode,age_scope_ref=excluded.age_scope_ref,institutional_phone=excluded.institutional_phone,updated_by=excluded.updated_by,updated_at=now();
 PERFORM kx_club_card_private.record_event(p_club,p_socio,auth.uid(),'identification_edited',p_revision);
 RETURN public.kx_club_card_identification_status_20248(p_club,p_socio,p_card,p_revision);
END$$;
CREATE FUNCTION public.kx_club_card_issue_identification_from_enrollment_20248(p_club uuid,p_socio uuid,p_template_revision integer,p_expected_revision integer,p_request_id uuid,p_confirm_rotation boolean,p_primary_color text,p_secondary_color text,p_discipline text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE out jsonb;meta jsonb;d text:=nullif(btrim(p_discipline),'');card uuid;rev integer;
BEGIN
 IF NOT kx_club_card_private.identification_enabled_20248() OR d IS NULL OR length(d)>64 OR d~'[<>[:cntrl:]]' THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 out:=public.kx_club_card_save_from_enrollment_v1(p_club,p_socio,NULL,p_template_revision,p_expected_revision,p_request_id,p_confirm_rotation,p_primary_color,p_secondary_color);
 card:=(out->'card'->>'card_id')::uuid;rev:=(out->'card'->>'revision')::integer;
 meta:=public.kx_club_card_identification_status_20248(p_club,p_socio,card,rev);
 IF (out->>'replayed')::boolean THEN IF meta->>'discipline' IS DISTINCT FROM d THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 ELSIF (meta->>'revision')::integer>0 THEN
  -- Only the requested discipline may change on the same live consent; preserve prior optional scope/contact.
  -- The signed issue already holds active-club/manager/member/subject locks; status revalidates the resulting card.
  IF meta->>'can_edit' IS DISTINCT FROM 'true' OR (meta->>'revision')::integer NOT BETWEEN 1 AND 999999999 THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  UPDATE kx_club_card_private.identification_20248 SET discipline=d,revision=revision+1,updated_by=auth.uid(),updated_at=now()
   WHERE club_id=p_club AND socio_id=p_socio AND consent_version=(meta->>'consent_version')::integer AND revision=(meta->>'revision')::integer;
  IF NOT FOUND THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
  PERFORM kx_club_card_private.record_event(p_club,p_socio,auth.uid(),'identification_edited',rev);
 ELSE PERFORM public.kx_club_card_identification_save_20248(p_club,p_socio,card,rev,0,(meta->>'consent_version')::integer,d,'none',NULL,false,NULL,false);END IF;
 RETURN out;
END$$;
REVOKE ALL ON FUNCTION kx_club_card_private.identification_enabled_20248(),public.kx_club_card_identification_status_20248(uuid,uuid,uuid,integer),public.kx_club_card_identification_save_20248(uuid,uuid,uuid,integer,integer,integer,text,text,text,boolean,text,boolean),public.kx_club_card_issue_identification_from_enrollment_20248(uuid,uuid,integer,integer,uuid,boolean,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_identification_status_20248(uuid,uuid,uuid,integer),public.kx_club_card_identification_save_20248(uuid,uuid,uuid,integer,integer,integer,text,text,text,boolean,text,boolean),public.kx_club_card_issue_identification_from_enrollment_20248(uuid,uuid,integer,integer,uuid,boolean,text,text,text) TO authenticated;
COMMIT;
