-- HOLD review only: explicit native signed evidence source; no grant activation, no live changes.
BEGIN;
-- Preserve separate canary audit history. Revoke and restore original canary RPC bodies first.
DO $$ BEGIN IF to_regclass('kx_club_fighter_private.member_portrait_canary_20245') IS NOT NULL THEN
 EXECUTE 'LOCK TABLE kx_club_fighter_private.member_portrait_canary_20245 IN ACCESS EXCLUSIVE MODE';
 IF EXISTS (SELECT 1 FROM kx_club_fighter_private.member_portrait_canary_20245 WHERE revoked_at IS NULL) THEN RAISE EXCEPTION 'NATIVE_SCOPE_CANARY_REVOKE_FIRST'; END IF;
 IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('kx_member_sport_portrait_status_20241','kx_member_sport_portrait_attest_20241','kx_member_sport_portrait_save_20241') AND p.prosrc LIKE '%20245%') THEN RAISE EXCEPTION 'NATIVE_SCOPE_CANARY_ROLLBACK_FIRST'; END IF;
 END IF; END $$;
ALTER TABLE kx_club_fighter_private.publication_grants ADD COLUMN enrollment_record_id uuid REFERENCES kx_enrollment_sheet_private.records(id);
ALTER TABLE kx_club_fighter_private.publication_grants DROP CONSTRAINT publication_grants_source_check;
ALTER TABLE kx_club_fighter_private.publication_grants ADD CONSTRAINT publication_grants_source_check CHECK(source IN ('holder','invitation','document_attested','external_document_attested','enrollment_signed'));
ALTER TABLE kx_club_fighter_private.publication_grants ADD CONSTRAINT publication_grants_native_scope_check CHECK((source='enrollment_signed')=(enrollment_record_id IS NOT NULL));
ALTER TABLE kx_club_fighter_private.publication_grants ADD CONSTRAINT publication_grants_native_scope_unique UNIQUE(enrollment_record_id);
-- Keep legacy grant_actor constraint: enrollment_signed is evidence signed by the bound
-- account holder, not a manager attestation. Audit records actual manager who derives it.
ALTER TABLE kx_club_fighter_private.member_portraits_20241 ADD COLUMN enrollment_record_id uuid REFERENCES kx_enrollment_sheet_private.records(id);
ALTER TABLE kx_club_fighter_private.member_portraits_20241 DROP CONSTRAINT member_portraits_20241_check;
ALTER TABLE kx_club_fighter_private.member_portraits_20241 ADD CONSTRAINT member_portraits_20241_evidence_check CHECK(num_nonnulls(evidence_doc,evidence_ref,enrollment_record_id)=1);
ALTER TABLE kx_club_fighter_private.member_portraits_20241 ADD CONSTRAINT member_portraits_20241_native_evidence_unique UNIQUE(enrollment_record_id);
-- Newest exact authentic .3 negative choice or withdrawal remains binding, independently of rollout.
CREATE FUNCTION kx_enrollment_sheet_private.sport_native_negative_20247(c uuid,m uuid,a uuid,p_scope text) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE r kx_enrollment_sheet_private.records; b kx_enrollment_sheet_private.sport_bindings_20247;
BEGIN
 IF a IS NULL OR p_scope IS NULL OR p_scope NOT IN ('basic_public','private_portrait','public_portrait') THEN RETURN false;END IF;
 SELECT * INTO r FROM kx_enrollment_sheet_private.records WHERE club_id=c AND socio_id=m AND state='signed' AND snapshot->>'version'='ES-20235.3' ORDER BY signed_at DESC,id DESC LIMIT 1;
 IF NOT FOUND OR r.signer->>'method' IS DISTINCT FROM 'authenticated_holder_handover_simple' OR r.evidence_hash IS DISTINCT FROM kx_enrollment_sheet_private.hash(jsonb_build_object('id',r.id,'club_id',r.club_id,'socio_id',r.socio_id,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'signed_at',r.signed_at)) THEN RETURN false;END IF;
 SELECT * INTO b FROM kx_enrollment_sheet_private.sport_bindings_20247 WHERE record_id=r.id AND club_id=c AND socio_id=m AND account_id=a;
 IF NOT FOUND THEN RETURN false;END IF;
 RETURN CASE p_scope
 WHEN 'basic_public' THEN b.basic_withdrawn_at IS NOT NULL OR r.signer->'sport_fiche_public'='false'::jsonb
 WHEN 'private_portrait' THEN b.private_portrait_withdrawn_at IS NOT NULL OR r.signer->'sport_fiche_portrait_private'='false'::jsonb
 WHEN 'public_portrait' THEN b.private_portrait_withdrawn_at IS NOT NULL OR b.basic_withdrawn_at IS NOT NULL OR b.portrait_withdrawn_at IS NOT NULL OR r.signer->'sport_fiche_public'='false'::jsonb OR r.signer->'sport_fiche_portrait_private'='false'::jsonb OR r.signer->'sport_fiche_portrait_public'='false'::jsonb ELSE false END;
END$$;
REVOKE ALL ON FUNCTION kx_enrollment_sheet_private.sport_native_negative_20247(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
-- Reject legacy inserts whose asserted permission conflicts with latest bound-holder choice.
CREATE FUNCTION kx_enrollment_sheet_private.sport_grant_negative_guard_20247() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF kx_enrollment_sheet_private.sport_native_negative_20247(NEW.club_id,NEW.socio_id,NEW.account_id,'basic_public') THEN RAISE EXCEPTION 'NATIVE_ENROLLMENT_SCOPE_DENIED';END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_sport_grant_negative_guard_20247 BEFORE INSERT ON kx_club_fighter_private.publication_grants FOR EACH ROW EXECUTE FUNCTION kx_enrollment_sheet_private.sport_grant_negative_guard_20247();
CREATE FUNCTION kx_enrollment_sheet_private.sport_private_negative_guard_20247() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF kx_enrollment_sheet_private.sport_native_negative_20247(NEW.club_id,NEW.socio_id,NEW.account_id,'private_portrait') THEN RAISE EXCEPTION 'NATIVE_ENROLLMENT_SCOPE_DENIED';END IF;
 RETURN NEW;
END$$;
CREATE TRIGGER kx_sport_private_negative_guard_20247 BEFORE INSERT ON kx_club_fighter_private.member_portraits_20241 FOR EACH ROW EXECUTE FUNCTION kx_enrollment_sheet_private.sport_private_negative_guard_20247();
REVOKE ALL ON FUNCTION kx_enrollment_sheet_private.sport_grant_negative_guard_20247(),kx_enrollment_sheet_private.sport_private_negative_guard_20247() FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION kx_club_fighter_private.grant_current(p_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_id and g.revoked_at is null
 and kx_club_fighter_private.active_holder(g.club_id,g.socio_id,g.account_id)
 and not kx_enrollment_sheet_private.sport_native_negative_20247(g.club_id,g.socio_id,g.account_id,'basic_public')
 and (g.source<>'document_attested' or kx_club_fighter_private.valid_document(g.club_id,g.socio_id,g.document_id,g.document_date))
 and (g.source<>'external_document_attested' or g.evidence_valid_until>=current_date)
 and (g.source<>'enrollment_signed' or kx_enrollment_sheet_private.sport_native_proof_20247(g.club_id,g.socio_id,g.account_id,g.enrollment_record_id,'basic_public')))
$function$;
CREATE OR REPLACE FUNCTION kx_club_fighter_private.member_portrait_current_20241(p_club uuid, p_socio uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select 1 from kx_club_fighter_private.member_portraits_20241 w join public.socios s on s.id=w.socio_id and s.club_id=w.club_id and s.perfil_id is not distinct from w.account_id where w.club_id=p_club and w.socio_id=p_socio and w.revoked_at is null and exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and private_enabled) and kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) and not kx_enrollment_sheet_private.sport_native_negative_20247(w.club_id,w.socio_id,w.account_id,'private_portrait') and (w.enrollment_record_id is not null and kx_enrollment_sheet_private.sport_native_proof_20247(w.club_id,w.socio_id,w.account_id,w.enrollment_record_id,'private_portrait') or w.evidence_doc is not null and kx_club_fighter_private.valid_document(p_club,p_socio,w.evidence_doc,w.evidence_date) or w.evidence_ref is not null and w.evidence_until>=current_date))
$function$;
CREATE OR REPLACE FUNCTION public.kx_sport_fiche_portrait_cleanup_20241(p_limit integer DEFAULT 50)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n integer:=greatest(1,least(coalesce(p_limit,50),100));a integer;b integer;
begin
 with expired as (select r.grant_id from kx_club_fighter_private.portrait_20241 r where r.jpeg is not null and (r.revoked_at is not null or not kx_club_fighter_private.grant_current(r.grant_id)) order by r.created_at,r.grant_id limit n for update skip locked)
 update kx_club_fighter_private.portrait_20241 r set jpeg=null,revoked_at=coalesce(r.revoked_at,now()),revision=gen_random_uuid() from expired x where r.grant_id=x.grant_id;get diagnostics a=row_count;
 with expired as (select w.club_id,w.socio_id from kx_club_fighter_private.member_portraits_20241 w where w.jpeg is not null and (w.revoked_at is not null or not kx_club_fighter_private.member_portrait_subject_20241(w.club_id,w.socio_id) or not exists(select 1 from public.socios s where s.club_id=w.club_id and s.id=w.socio_id and s.perfil_id is not distinct from w.account_id) or (w.evidence_doc is not null and not kx_club_fighter_private.valid_document(w.club_id,w.socio_id,w.evidence_doc,w.evidence_date)) or (w.evidence_ref is not null and w.evidence_until<current_date) or kx_enrollment_sheet_private.sport_native_negative_20247(w.club_id,w.socio_id,w.account_id,'private_portrait') or (w.enrollment_record_id is not null and not kx_enrollment_sheet_private.sport_native_proof_20247(w.club_id,w.socio_id,w.account_id,w.enrollment_record_id,'private_portrait',false))) order by w.created_at,w.club_id,w.socio_id limit n for update skip locked)
 update kx_club_fighter_private.member_portraits_20241 w set jpeg=null,revoked_at=coalesce(w.revoked_at,now()),revision=gen_random_uuid() from expired x where w.club_id=x.club_id and w.socio_id=x.socio_id;get diagnostics b=row_count;
 return jsonb_build_object('club_purged',a,'member_purged',b);
end$function$;
-- Private manager-scoped status; exposes only selected native record reference and permission booleans.
CREATE FUNCTION public.kx_member_sport_native_scope_status_20247(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; rid uuid;
BEGIN
 IF kx_event_publication_private.session_live() IS NOT TRUE OR kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE THEN RAISE EXCEPTION 'NOT_AUTHORIZED'; END IF;
 SELECT perfil_id INTO a FROM public.socios WHERE club_id=p_club AND id=p_socio AND estado='activo';
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 SELECT id INTO rid FROM kx_enrollment_sheet_private.records WHERE club_id=p_club AND socio_id=p_socio AND state='signed' AND snapshot->>'version'='ES-20235.3' ORDER BY signed_at DESC,id DESC LIMIT 1;
 RETURN jsonb_build_object('record',rid,'basic_denied',kx_enrollment_sheet_private.sport_native_negative_20247(p_club,p_socio,a,'basic_public'),'private_denied',kx_enrollment_sheet_private.sport_native_negative_20247(p_club,p_socio,a,'private_portrait'),'public_portrait_denied',kx_enrollment_sheet_private.sport_native_negative_20247(p_club,p_socio,a,'public_portrait'),'basic_public',kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,rid,'basic_public'),'private_portrait',kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,rid,'private_portrait'),'public_portrait',kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,rid,'public_portrait'));
END$$;
-- Manager may derive a grant directly from an immutable, authenticated holder signature.
-- Preserve all existing single active grant, federation, revoked choice and reauthorization restrictions.
CREATE FUNCTION public.kx_member_sport_enrollment_reuse_20247(p_club uuid,p_socio uuid,p_record uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.socios; g kx_club_fighter_private.publication_grants; u uuid:=auth.uid(); result uuid;
BEGIN
 PERFORM 1 FROM kx_club_fighter_private.publication_config WHERE singleton AND enabled FOR SHARE; IF NOT FOUND THEN RAISE EXCEPTION 'DIRECTORY_DELEGATION_DISABLED';END IF;
 IF kx_event_publication_private.session_live() IS NOT TRUE OR kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 SELECT * INTO s FROM public.socios WHERE id=p_socio AND club_id=p_club FOR UPDATE;
 IF NOT FOUND OR s.perfil_id=u OR NOT kx_club_fighter_private.active_holder(p_club,p_socio,s.perfil_id) THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(s.perfil_id::text,702));
 PERFORM 1 FROM public.miembros_club WHERE club_id=p_club AND perfil_id=u AND activo AND rol IN ('direccion','secretaria') FOR SHARE;
 IF NOT FOUND OR NOT kx_club_fighter_private.manager(p_club,u) THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 PERFORM 1 FROM kx_enrollment_sheet_private.sport_bindings_20247 WHERE record_id=p_record AND account_id=s.perfil_id AND club_id=p_club AND socio_id=p_socio FOR SHARE;
 IF NOT FOUND OR kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,s.perfil_id,p_record,'basic_public') IS NOT TRUE THEN RAISE EXCEPTION 'NATIVE_ENROLLMENT_SCOPE_REQUIRED';END IF;
 IF EXISTS(SELECT 1 FROM kx_fed_directory_private.grants WHERE account_id=s.perfil_id AND revoked_at IS NULL) THEN RAISE EXCEPTION 'DIRECTORY_ALREADY_DELEGATED';END IF;
 IF EXISTS(SELECT 1 FROM kx_club_fighter_private.publication_choices WHERE account_id=s.perfil_id AND club_id=p_club AND socio_id=p_socio AND allowed=false)
 OR EXISTS(SELECT 1 FROM kx_club_fighter_private.publication_grants WHERE account_id=s.perfil_id AND revoked_at IS NOT NULL)
 OR EXISTS(SELECT 1 FROM kx_directory.self_publication_v1 l JOIN kx_directory.profiles p ON p.slug=l.slug WHERE l.account_id=s.perfil_id AND p.revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'DIRECTORY_HOLDER_REAUTHORIZE';END IF;
 SELECT * INTO g FROM kx_club_fighter_private.publication_grants WHERE account_id=s.perfil_id AND revoked_at IS NULL FOR UPDATE;
 IF FOUND THEN
  IF g.enrollment_record_id=p_record AND g.club_id=p_club AND g.socio_id=p_socio AND kx_club_fighter_private.grant_current(g.id) THEN RETURN g.id;END IF;
  RAISE EXCEPTION 'DIRECTORY_ALREADY_DELEGATED';
 END IF;
 INSERT INTO kx_club_fighter_private.publication_grants(club_id,socio_id,account_id,source,grant_actor,version,notice_digest,enrollment_record_id)
 VALUES(p_club,p_socio,s.perfil_id,'enrollment_signed',s.perfil_id,'club-directory-delegation-v1-20261226',sha256(convert_to(kx_club_fighter_private.publication_notice(),'UTF8')),p_record) RETURNING id INTO result;
 INSERT INTO kx_club_fighter_private.publication_audit(grant_id,actor,operation) VALUES(result,u,'grant.enrollment_signed');
 RETURN result;
END$$;
-- Existing private photo saver/preflight calls member_portrait_current_20241; no second declaration.
CREATE FUNCTION public.kx_member_sport_enrollment_reuse_photo_20247(p_club uuid,p_socio uuid,p_record uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE s public.socios; w kx_club_fighter_private.member_portraits_20241; day date;
BEGIN
 IF kx_event_publication_private.session_live() IS NOT TRUE OR kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE
 OR NOT EXISTS(SELECT 1 FROM kx_club_fighter_private.member_portrait_config_20241 WHERE singleton AND private_enabled) THEN RAISE EXCEPTION 'MEMBER_PORTRAIT_FORBIDDEN';END IF;
 -- Preserve portrait lock order (portrait save/attestation first take advisory lock 742).
 PERFORM pg_advisory_xact_lock(hashtextextended(p_socio::text,742));
 SELECT * INTO s FROM public.socios WHERE club_id=p_club AND id=p_socio FOR SHARE;
 IF NOT FOUND OR s.perfil_id IS NULL OR s.perfil_id=auth.uid() OR NOT kx_club_fighter_private.member_portrait_subject_20241(p_club,p_socio) THEN RAISE EXCEPTION 'MEMBER_PORTRAIT_FORBIDDEN';END IF;
 PERFORM 1 FROM kx_enrollment_sheet_private.sport_bindings_20247 WHERE record_id=p_record AND account_id=s.perfil_id AND club_id=p_club AND socio_id=p_socio FOR SHARE;
 IF NOT FOUND OR kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,s.perfil_id,p_record,'private_portrait') IS NOT TRUE THEN RAISE EXCEPTION 'NATIVE_ENROLLMENT_SCOPE_REQUIRED';END IF;
 SELECT * INTO w FROM kx_club_fighter_private.member_portraits_20241 WHERE club_id=p_club AND socio_id=p_socio FOR UPDATE;
 IF FOUND THEN
  IF w.enrollment_record_id=p_record AND kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio) THEN RETURN true;END IF;
  RAISE EXCEPTION 'MEMBER_PORTRAIT_FORBIDDEN';
 END IF;
 SELECT signed_at::date INTO day FROM kx_enrollment_sheet_private.records WHERE id=p_record;
 INSERT INTO kx_club_fighter_private.member_portraits_20241(club_id,socio_id,account_id,evidence_date,actor,enrollment_record_id) VALUES(p_club,p_socio,s.perfil_id,day,auth.uid(),p_record);
 RETURN true;
END$$;
REVOKE ALL ON FUNCTION public.kx_member_sport_native_scope_status_20247(uuid,uuid),public.kx_member_sport_enrollment_reuse_20247(uuid,uuid,uuid),public.kx_member_sport_enrollment_reuse_photo_20247(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_member_sport_native_scope_status_20247(uuid,uuid),public.kx_member_sport_enrollment_reuse_20247(uuid,uuid,uuid),public.kx_member_sport_enrollment_reuse_photo_20247(uuid,uuid,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.kx_member_sport_public_extras_20241(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select jsonb_build_object('photo',case when x.photo_revision=w.revision and w.jpeg is not null and not kx_enrollment_sheet_private.sport_native_negative_20247(w.club_id,w.socio_id,w.account_id,'public_portrait') then replace(encode(w.jpeg,'base64'),chr(10),'') end,'totals',case when x.totals then jsonb_build_object('fights',r.fights,'wins',r.wins,'losses',r.losses,'draws',r.draws,'no_contests',r.no_contests,'source','club_declared') end)
 from kx_directory.member_sports_only_20237 d join kx_club_fighter_private.member_directory_publications p on p.slug=d.slug join kx_club_fighter_private.member_public_extras_20241 x on x.candidate_id=p.candidate_id and x.publication_revision=p.revision and x.revoked_at is null join kx_club_fighter_private.member_sport_transition_candidates c on c.id=x.candidate_id and c.grant_id=x.grant_id and c.source_revision=x.record_revision join kx_club_fighter_private.member_sport_records r on r.club_id=c.club_id and r.socio_id=c.socio_id and r.revision=x.record_revision join kx_club_fighter_private.member_portraits_20241 w on w.club_id=r.club_id and w.socio_id=r.socio_id
 where d.slug=p_slug and p_slug~'^km-[a-f0-9]{32}$' and exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and public_enabled) and kx_club_fighter_private.member_portrait_current_20241(w.club_id,w.socio_id) and x.proof_epoch=kx_club_fighter_private.member_extras_proof_epoch_20241(c.id)
 and (x.totals or not kx_enrollment_sheet_private.sport_native_negative_20247(w.club_id,w.socio_id,w.account_id,'public_portrait'))
 and (not exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=c.grant_id and g.source='enrollment_signed') and w.enrollment_record_id is null or exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=c.grant_id and g.source='enrollment_signed' and g.enrollment_record_id=w.enrollment_record_id and not x.totals and kx_enrollment_sheet_private.sport_native_proof_20247(w.club_id,w.socio_id,w.account_id,w.enrollment_record_id,'public_portrait')))
$function$;
CREATE OR REPLACE FUNCTION public.kx_member_sport_public_extras_attest_20241(p_club uuid, p_socio uuid, p_photo boolean, p_totals boolean, p_confirm boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c kx_club_fighter_private.member_sport_transition_candidates;p kx_club_fighter_private.member_directory_publications;w kx_club_fighter_private.member_portraits_20241;
begin
 if not kx_club_fighter_private.member_record_actor(p_club) or p_confirm is distinct from true or p_photo is null or p_totals is null or not(p_photo or p_totals) or not exists(select 1 from kx_club_fighter_private.member_portrait_config_20241 where singleton and public_enabled) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_socio::text,742));
 select * into c from kx_club_fighter_private.member_sport_transition_candidates where club_id=p_club and socio_id=p_socio for share;if not found then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 select * into p from kx_club_fighter_private.member_directory_publications where candidate_id=c.id for share;if not found or not exists(select 1 from kx_directory.member_sports_only_20237 d where d.slug=p.slug) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 select * into w from kx_club_fighter_private.member_portraits_20241 where club_id=p_club and socio_id=p_socio for share;if not found or not kx_club_fighter_private.member_portrait_current_20241(p_club,p_socio) or (p_photo and w.jpeg is null) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 if p_photo and kx_enrollment_sheet_private.sport_native_negative_20247(w.club_id,w.socio_id,w.account_id,'public_portrait') THEN RAISE EXCEPTION 'NATIVE_ENROLLMENT_SCOPE_REQUIRED';end if;
 if (w.enrollment_record_id is not null or exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=c.grant_id and g.source='enrollment_signed')) and (p_totals OR NOT p_photo OR NOT exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=c.grant_id and g.source='enrollment_signed' and g.enrollment_record_id=w.enrollment_record_id and kx_enrollment_sheet_private.sport_native_proof_20247(w.club_id,w.socio_id,w.account_id,w.enrollment_record_id,'public_portrait'))) THEN raise exception 'NATIVE_ENROLLMENT_SCOPE_REQUIRED';end if;
 if exists(select 1 from kx_club_fighter_private.member_public_extras_20241 where candidate_id=c.id and revoked_at is not null) then raise exception 'MEMBER_PUBLIC_EXTRAS_FORBIDDEN';end if;
 insert into kx_club_fighter_private.member_public_extras_20241(candidate_id,publication_revision,record_revision,proof_epoch,grant_id,photo_revision,totals,actor) values(c.id,p.revision,c.source_revision,kx_club_fighter_private.member_extras_proof_epoch_20241(c.id),c.grant_id,case when p_photo then w.revision end,p_totals,auth.uid()) on conflict(candidate_id) do update set publication_revision=excluded.publication_revision,record_revision=excluded.record_revision,proof_epoch=excluded.proof_epoch,grant_id=excluded.grant_id,photo_revision=excluded.photo_revision,totals=excluded.totals,actor=excluded.actor where kx_club_fighter_private.member_public_extras_20241.revoked_at is null;
 return true;
end$function$;
-- No repeated legal attestation: manager deliberately requests publishing the already authorized portrait,
-- while existing publication/age/revision and gate controls still apply. Totals remain excluded.
CREATE FUNCTION public.kx_member_sport_enrollment_reuse_public_photo_20247(p_club uuid,p_socio uuid,p_record uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 IF kx_event_publication_private.session_live() IS NOT TRUE OR kx_club_fighter_private.member_record_actor(p_club) IS NOT TRUE THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 SELECT perfil_id INTO a FROM public.socios WHERE club_id=p_club AND id=p_socio AND estado='activo';
 IF NOT FOUND OR a IS NULL OR kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,p_record,'public_portrait') IS NOT TRUE THEN RAISE EXCEPTION 'NATIVE_ENROLLMENT_SCOPE_REQUIRED';END IF;
 RETURN public.kx_member_sport_public_extras_attest_20241(p_club,p_socio,true,false,true);
END$$;
-- Holder may independently withdraw without manager or active gate.
-- Read-time predicates hide both directory and portrait immediately; maintenance purges only invalid private bytes.
CREATE FUNCTION public.kx_member_sport_enrollment_withdraw_20247(p_record uuid,p_scope text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b kx_enrollment_sheet_private.sport_bindings_20247; gid uuid;
BEGIN
 IF auth.uid() IS NULL OR kx_event_publication_private.session_live() IS NOT TRUE OR p_scope IS NULL OR p_scope NOT IN ('basic_public','private_portrait','public_portrait') THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 SELECT * INTO b FROM kx_enrollment_sheet_private.sport_bindings_20247 WHERE record_id=p_record AND account_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(b.socio_id::text,742));
 SELECT * INTO b FROM kx_enrollment_sheet_private.sport_bindings_20247 WHERE record_id=p_record AND account_id=auth.uid() FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.records r WHERE r.id=b.record_id AND r.state='signed' AND r.snapshot->>'version'='ES-20235.3') THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 UPDATE kx_enrollment_sheet_private.sport_bindings_20247 SET
 basic_withdrawn_at=CASE WHEN p_scope='basic_public' THEN coalesce(basic_withdrawn_at,now()) ELSE basic_withdrawn_at END,
 private_portrait_withdrawn_at=CASE WHEN p_scope='private_portrait' THEN coalesce(private_portrait_withdrawn_at,now()) ELSE private_portrait_withdrawn_at END,
 portrait_withdrawn_at=CASE WHEN p_scope IN ('basic_public','private_portrait','public_portrait') THEN coalesce(portrait_withdrawn_at,now()) ELSE portrait_withdrawn_at END
 WHERE record_id=p_record;
 IF p_scope='basic_public' THEN
  SELECT id INTO gid FROM kx_club_fighter_private.publication_grants WHERE enrollment_record_id=p_record AND source='enrollment_signed' AND revoked_at IS NULL;
  IF gid IS NOT NULL THEN PERFORM kx_club_fighter_private.revoke_grant(gid,auth.uid(),'grant.holder_withdrawal');END IF;
 END IF;
 RETURN true;
END$$;
REVOKE ALL ON FUNCTION public.kx_member_sport_enrollment_reuse_public_photo_20247(uuid,uuid,uuid),public.kx_member_sport_enrollment_withdraw_20247(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_member_sport_enrollment_reuse_public_photo_20247(uuid,uuid,uuid),public.kx_member_sport_enrollment_withdraw_20247(uuid,text) TO authenticated;

-- Own linked holder status, no record content or token; withdrawal remains reachable if gate is OFF.
CREATE FUNCTION public.kx_member_sport_enrollment_holder_status_20247(p_club uuid,p_socio uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=auth.uid(); rid uuid; b kx_enrollment_sheet_private.sport_bindings_20247; allow_sign boolean;
BEGIN
 IF a IS NULL OR kx_event_publication_private.session_live() IS NOT TRUE OR NOT EXISTS(SELECT 1 FROM public.socios WHERE id=p_socio AND club_id=p_club AND perfil_id=a) THEN RAISE EXCEPTION 'NOT_AUTHORIZED';END IF;
 SELECT r.id INTO rid FROM kx_enrollment_sheet_private.records r JOIN kx_enrollment_sheet_private.sport_bindings_20247 bind ON bind.record_id=r.id AND bind.account_id=a WHERE r.club_id=p_club AND r.socio_id=p_socio AND r.state='signed' AND r.snapshot->>'version'='ES-20235.3' ORDER BY r.signed_at DESC,r.id DESC LIMIT 1;
 SELECT * INTO b FROM kx_enrollment_sheet_private.sport_bindings_20247 WHERE record_id=rid;
 allow_sign:=EXISTS(SELECT 1 FROM kx_enrollment_sheet_private.sport_scope_gate_20247 WHERE singleton AND enabled) AND kx_enrollment_sheet_private.sport_holder_20247(p_club,p_socio,a);
 RETURN jsonb_build_object('record',rid,'can_sign',allow_sign,'basic_public',kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,rid,'basic_public',false),'private_portrait',kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,rid,'private_portrait',false),'public_portrait',kx_enrollment_sheet_private.sport_native_proof_20247(p_club,p_socio,a,rid,'public_portrait',false));
END$$;
REVOKE ALL ON FUNCTION public.kx_member_sport_enrollment_holder_status_20247(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_member_sport_enrollment_holder_status_20247(uuid,uuid) TO authenticated;

COMMIT;
