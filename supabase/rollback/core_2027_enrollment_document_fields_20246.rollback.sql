-- REVIEW ONLY. Revert future snapshot formatting/input; never touch existing documents.
BEGIN;
DROP FUNCTION public.app_kx_enrollment_sheet_draft_fields_20246(uuid,uuid,uuid,jsonb,uuid,boolean),public.app_kx_enrollment_sheet_prepare_fields_20246(uuid,uuid,uuid,text,jsonb,boolean,boolean);
DO $$
DECLARE d text;
 needle text:=$n$'club_cif',CASE WHEN opts ? 'club_cif' THEN nullif(btrim(opts->>'club_cif'),'') ELSE cl.cif END,'document_fields_revision','20246'$n$;
 replacement text:=$n$'club_cif',cl.cif$n$;
 validate_needle text:=$n$ IF opts ? 'club_cif' AND (jsonb_typeof(opts->'club_cif') IS DISTINCT FROM 'string' OR length(btrim(opts->>'club_cif'))>40 OR opts->>'club_cif' ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'ENROLLMENT_SHEET_INVALID'; END IF;
 title:=btrim(coalesce(opts->>'title',''));$n$;
 validate_replacement text:=$n$ title:=btrim(coalesce(opts->>'title',''));$n$;
BEGIN
 SELECT pg_get_functiondef('kx_enrollment_sheet_private.snapshot(uuid,uuid,jsonb)'::regprocedure) INTO d;
 IF d IS NULL OR (length(d)-length(replace(d,needle,'')))/length(needle)<>1 OR (length(d)-length(replace(d,validate_needle,'')))/length(validate_needle)<>1 THEN RAISE EXCEPTION 'ENROLLMENT_DOCUMENT_FIELDS_SOURCE_DRIFT'; END IF;
 EXECUTE replace(replace(d,needle,replacement),validate_needle,validate_replacement);
END $$;
NOTIFY pgrst,'reload schema';
COMMIT;
