BEGIN;
-- Fail closed if production differs from the reviewed accumulated release.
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_template_v1(uuid)')) IS DISTINCT FROM 'a769221c862879e92a2da777376ad1e3'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.card_model(kx_club_card_private.cards)')) IS DISTINCT FROM 'a6e202fd4b832659200b036e75b349ef' THEN RAISE EXCEPTION 'CLUB_CARD_CREST_BASE_DRIFT'; END IF;
END $$;
-- Organization artwork is independent of holder portrait, identity fingerprint and QR.
CREATE TABLE kx_club_card_private.crest_designs(club_id uuid PRIMARY KEY REFERENCES public.clubes(id) ON DELETE CASCADE, revision integer NOT NULL CHECK(revision>0), urls text[] NOT NULL CHECK(cardinality(urls)<=3), updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE kx_club_card_private.crest_designs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_club_card_private.crest_designs FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION kx_club_card_private.crest_urls(p_club uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT to_jsonb(d.urls) FROM kx_club_card_private.crest_designs d WHERE d.club_id=p_club),'[]'::jsonb)
$$;
REVOKE ALL ON FUNCTION kx_club_card_private.crest_urls(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.kx_club_card_template_v1(p_club uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN kx_club_card_private.template_model(p_club,coalesce((SELECT max(revision) FROM kx_club_card_private.templates WHERE club_id=p_club),0))||jsonb_build_object('crest_urls',kx_club_card_private.crest_urls(p_club),'logo_url',(SELECT CASE WHEN c.logo_url~'^/assets/([A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$' OR c.logo_url~('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/club-public-media/'||p_club::text||'/public-club-logo/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$') THEN c.logo_url END FROM public.clubes c WHERE c.id=p_club),'crest_revision',coalesce((SELECT revision FROM kx_club_card_private.crest_designs WHERE club_id=p_club),0));
END$$;
-- Only an existing authorized card manager may add new institutional assets
-- into the dedicated folder; does not grant writes to profile logos or portraits.
CREATE FUNCTION public.kx_club_card_crest_upload_allowed_v1(p_bucket text,p_name text) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid;
BEGIN
 IF p_bucket IS DISTINCT FROM 'club-public-media' OR p_name IS NULL OR p_name!~'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/public-club-card-crest/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png)$' THEN RETURN false;END IF;
 c:=split_part(p_name,'/',1)::uuid;
 PERFORM kx_club_card_private.require_live();
 RETURN kx_club_card_private.manager(c,auth.uid());
EXCEPTION WHEN OTHERS THEN RETURN false;
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_crest_upload_allowed_v1(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_crest_upload_allowed_v1(text,text) TO authenticated;
CREATE POLICY kx_club_card_crest_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(public.kx_club_card_crest_upload_allowed_v1(bucket_id,name));
CREATE POLICY kx_club_card_crest_insert_guard ON storage.objects AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK(bucket_id<>'club-public-media' OR split_part(name,'/',2)<>'public-club-card-crest' OR public.kx_club_card_crest_upload_allowed_v1(bucket_id,name));
-- Dedicated crest assets are immutable; removal is a separate Storage API
-- action after the URL is unlinked. Both reference writes and deletion share
-- the club advisory lock. VOLATILE read-committed queries recheck after waiting.
CREATE POLICY kx_club_card_crest_update_guard ON storage.objects AS RESTRICTIVE FOR UPDATE TO authenticated USING(bucket_id<>'club-public-media' OR split_part(name,'/',2)<>'public-club-card-crest') WITH CHECK(bucket_id<>'club-public-media' OR split_part(name,'/',2)<>'public-club-card-crest');
CREATE FUNCTION kx_club_card_private.crest_unreferenced(p_club uuid,p_name text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT NOT EXISTS(SELECT 1 FROM kx_club_card_private.crest_designs d WHERE d.club_id=p_club AND ('https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/'||p_name)=ANY(d.urls))
 AND NOT EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=p_club AND c.logo_url='https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/'||p_name)
 AND NOT EXISTS(SELECT 1 FROM public.clubes c WHERE c.id=p_club AND to_jsonb(c)->>'portada_url'='https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/'||p_name)
 AND NOT EXISTS(SELECT 1 FROM public.club_branding_history h WHERE h.club_id=p_club AND strpos(h.snapshot::text,'https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/'||p_name)>0)
$$;
REVOKE ALL ON FUNCTION kx_club_card_private.crest_unreferenced(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.kx_club_card_crest_delete_allowed_v1(p_bucket text,p_name text) RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE c uuid;
BEGIN
 IF current_setting('transaction_isolation')<>'read committed' OR NOT public.kx_club_card_crest_upload_allowed_v1(p_bucket,p_name) THEN RETURN false;END IF;
 c:=split_part(p_name,'/',1)::uuid;
 PERFORM kx_club_card_private.require_live_write();
 PERFORM kx_club_card_private.lock_active_club(c);
 PERFORM kx_club_card_private.lock_manager(c,auth.uid());
 PERFORM pg_advisory_xact_lock(hashtextextended('club-card-crests:'||c::text,0));
 RETURN kx_club_card_private.crest_unreferenced(c,p_name);
EXCEPTION WHEN OTHERS THEN RETURN false;
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_crest_delete_allowed_v1(text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_crest_delete_allowed_v1(text,text) TO authenticated;
CREATE POLICY kx_club_card_crest_select ON storage.objects FOR SELECT TO authenticated USING(public.kx_club_card_crest_upload_allowed_v1(bucket_id,name));
CREATE POLICY kx_club_card_crest_delete ON storage.objects FOR DELETE TO authenticated USING(public.kx_club_card_crest_delete_allowed_v1(bucket_id,name));
CREATE POLICY kx_club_card_crest_delete_guard ON storage.objects AS RESTRICTIVE FOR DELETE TO authenticated USING(CASE WHEN bucket_id='club-public-media' AND split_part(name,'/',2)='public-club-card-crest' THEN public.kx_club_card_crest_delete_allowed_v1(bucket_id,name) ELSE true END);
-- Manager-only list of up to 30 unreferenced dedicated assets, no holder data.
CREATE FUNCTION public.kx_club_card_crest_orphans_v1(p_club uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM kx_club_card_private.require_live();
 IF NOT kx_club_card_private.manager(p_club,auth.uid()) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('club_id',p_club,'urls',coalesce((SELECT jsonb_agg('https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/club-public-media/'||o.name ORDER BY o.name) FROM (SELECT o.name FROM storage.objects o WHERE o.bucket_id='club-public-media' AND o.name~('^'||p_club::text||'/public-club-card-crest/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png)$') AND kx_club_card_private.crest_unreferenced(p_club,o.name) ORDER BY o.name LIMIT 30) o),'[]'::jsonb));
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_crest_orphans_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_crest_orphans_v1(uuid) TO authenticated;
-- Readback after the Storage API request; a missing metadata row is required
-- before the manager UI reports removal. Never reveals arbitrary object existence.
CREATE FUNCTION public.kx_club_card_crest_exists_v1(p_club uuid,p_url text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE path text;
BEGIN
 IF p_url IS NULL OR p_url!~('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/club-public-media/'||p_club::text||'/public-club-card-crest/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png)$') THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 path:=split_part(p_url,'/club-public-media/',2);
 IF NOT public.kx_club_card_crest_upload_allowed_v1('club-public-media',path) THEN RAISE EXCEPTION 'CLUB_CARD_UNAVAILABLE' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('club_id',p_club,'url',p_url,'exists',EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='club-public-media' AND o.name=path));
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_crest_exists_v1(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_crest_exists_v1(uuid,text) TO authenticated;
CREATE FUNCTION public.kx_club_card_crests_save_v1(p_club uuid,p_expected_revision integer,p_urls text[]) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v integer; url text; path text;
BEGIN
 PERFORM kx_club_card_private.require_live_write();
 PERFORM kx_club_card_private.lock_active_club(p_club);
 PERFORM kx_club_card_private.lock_manager(p_club,auth.uid());
 IF current_setting('transaction_isolation')<>'read committed' THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 IF p_urls IS NULL OR cardinality(p_urls)>3 OR coalesce(array_ndims(p_urls),1)<>1 OR p_expected_revision IS NULL OR p_expected_revision NOT BETWEEN 0 AND 999999999 THEN RAISE EXCEPTION 'CLUB_CARD_INVALID'; END IF;
 IF cardinality(p_urls)<>(SELECT count(DISTINCT x) FROM unnest(p_urls) x) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('club-card-crests:'||p_club::text,0));
 SELECT coalesce((SELECT revision FROM kx_club_card_private.crest_designs WHERE club_id=p_club),0) INTO v;
 IF v<>p_expected_revision THEN RAISE EXCEPTION 'CLUB_CARD_STALE';END IF;
 FOREACH url IN ARRAY p_urls LOOP
  IF url IS NULL OR url!~('^https://poggsobhtutbuagjiydc[.]supabase[.]co/storage/v1/object/public/club-public-media/'||p_club::text||'/(public-club-logo|public-club-card-crest)/[A-Za-z0-9_-]+[.](jpg|jpeg|png|webp)$') THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
  path:=split_part(url,'/club-public-media/',2);
  IF NOT EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='club-public-media' AND o.name=path AND o.metadata->>'mimetype' IN ('image/png','image/jpeg','image/webp')) THEN RAISE EXCEPTION 'CLUB_CARD_INVALID';END IF;
 END LOOP;
 INSERT INTO kx_club_card_private.crest_designs(club_id,revision,urls,updated_by) VALUES(p_club,v+1,p_urls,auth.uid()) ON CONFLICT(club_id) DO UPDATE SET revision=excluded.revision,urls=excluded.urls,updated_by=excluded.updated_by,updated_at=now();
 PERFORM kx_club_card_private.record_event(p_club,NULL,auth.uid(),'crest_design_saved',v+1);
 RETURN public.kx_club_card_template_v1(p_club);
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_crests_save_v1(uuid,integer,text[]) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_crests_save_v1(uuid,integer,text[]) TO authenticated;
CREATE OR REPLACE FUNCTION kx_club_card_private.card_model(p_c kx_club_card_private.cards) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE con kx_club_card_private.consents; d jsonb;
BEGIN
 IF NOT kx_club_card_private.card_current(p_c) THEN RETURN NULL;END IF;
 con:=kx_club_card_private.current_consent(p_c.club_id,p_c.socio_id);
 d:=kx_club_card_private.snapshot_data(p_c.club_id,p_c.socio_id,p_c.enrollment_id,p_c.template_revision);
 IF p_c.appearance_primary IS NOT NULL THEN d:=jsonb_set(d,'{template}',(d->'template')||jsonb_build_object('primary_color',p_c.appearance_primary,'secondary_color',p_c.appearance_secondary));END IF;
 d:=d||jsonb_build_object('crest_urls',kx_club_card_private.crest_urls(p_c.club_id));
 RETURN d||jsonb_build_object('card_id',p_c.id,'revision',p_c.revision,'state','active','expires_on',p_c.expires_on,'print_copy',con.print_copy,'portrait_persistent',false,'portrait_local_allowed',kx_club_card_private.portrait_current(con),'appearance_revision',p_c.appearance_revision);
END$$;
-- Explicit privilege perimeter for replaced and new entry points.
REVOKE ALL ON FUNCTION public.kx_club_card_template_v1(uuid),kx_club_card_private.card_model(kx_club_card_private.cards) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_template_v1(uuid) TO authenticated;
COMMIT;
