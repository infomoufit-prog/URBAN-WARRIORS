-- REVIEW ONLY. Add a document-specific optional fiscal identification number.
-- No global club update; no historic record, consent, version, auth or RLS changes.
BEGIN;
DO $$
DECLARE d text; next_d text;
 needle text:=$n$'club_cif',cl.cif$n$;
 replacement text:=$n$'club_cif',CASE WHEN opts ? 'club_cif' THEN nullif(btrim(opts->>'club_cif'),'') ELSE cl.cif END,'document_fields_revision','20246'$n$;
 validate_needle text:=$n$ title:=btrim(coalesce(opts->>'title',''));$n$;
 validate_replacement text:=$n$ IF opts ? 'club_cif' AND (jsonb_typeof(opts->'club_cif') IS DISTINCT FROM 'string' OR length(btrim(opts->>'club_cif'))>40 OR opts->>'club_cif' ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_INVALID'; END IF;
 title:=btrim(coalesce(opts->>'title',''));$n$;
BEGIN
 SELECT pg_get_functiondef('kx_enrollment_sheet_private.snapshot(uuid,uuid,jsonb)'::regprocedure) INTO d;
 IF d IS NULL OR (length(d)-length(replace(d,needle,'')))/length(needle)<>1 OR (length(d)-length(replace(d,validate_needle,'')))/length(validate_needle)<>1 OR strpos(d,'document_fields_revision')<>0 THEN RAISE EXCEPTION 'ENROLLMENT_DOCUMENT_FIELDS_SOURCE_DRIFT'; END IF;
 next_d:=replace(replace(d,needle,replacement),validate_needle,validate_replacement);
 EXECUTE next_d;
END $$;
-- Explicit new field has a separate compatibility boundary: old API cannot
-- accept an override and silently cancel the old pending version.
CREATE FUNCTION public.app_kx_enrollment_sheet_draft_fields_20246(p_club uuid,p_member uuid,p_id uuid,p_settings jsonb,p_replace uuid,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF jsonb_typeof(p_settings) IS DISTINCT FROM 'object' OR NOT (p_settings ? 'club_cif') THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_INVALID'; END IF;
 r:=public.app_kx_enrollment_sheet_draft_20236(p_club,p_member,p_id,p_settings,p_replace,p_confirm);
 IF r->'snapshot'->>'document_fields_revision' IS DISTINCT FROM '20246' THEN RAISE EXCEPTION 'ENROLLMENT_DOCUMENT_FIELDS_SOURCE_DRIFT'; END IF;
 RETURN r;
END $$;
CREATE FUNCTION public.app_kx_enrollment_sheet_prepare_fields_20246(p_club uuid,p_member uuid,p_id uuid,p_token_hash text,p_settings jsonb,p_identity_checked boolean,p_confirm boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 IF jsonb_typeof(p_settings) IS DISTINCT FROM 'object' OR NOT (p_settings ? 'club_cif') THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_INVALID'; END IF;
 r:=public.app_kx_enrollment_sheet_prepare_20235(p_club,p_member,p_id,p_token_hash,p_settings,p_identity_checked,p_confirm);
 IF r->'snapshot'->>'document_fields_revision' IS DISTINCT FROM '20246' THEN RAISE EXCEPTION 'ENROLLMENT_DOCUMENT_FIELDS_SOURCE_DRIFT'; END IF;
 RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_enrollment_sheet_draft_fields_20246(uuid,uuid,uuid,jsonb,uuid,boolean),public.app_kx_enrollment_sheet_prepare_fields_20246(uuid,uuid,uuid,text,jsonb,boolean,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_enrollment_sheet_draft_fields_20246(uuid,uuid,uuid,jsonb,uuid,boolean),public.app_kx_enrollment_sheet_prepare_fields_20246(uuid,uuid,uuid,text,jsonb,boolean,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
