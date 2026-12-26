-- REVIEW: only an additive manager-visible status; no personal dates or account ids returned.
-- No data writes, consent changes, permissions expansion or issuance policy changes.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_club_cards_list_v1(uuid,integer,integer)'::regprocedure) is distinct from 'c46dec66cad5c2f509e38631f083e28b' then
 raise exception 'CLUB_CARD_LIST_SOURCE_DRIFT'; end if;
end$$;
CREATE OR REPLACE FUNCTION public.kx_club_cards_list_v1(p_club uuid,p_limit integer DEFAULT 50,p_offset integer DEFAULT 0) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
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
 kx_club_card_private.consent_current(con) AND jsonb_array_length(kx_club_card_private.enrollments(p_club,s.id))>0 AS can_issue
 FROM page s CROSS JOIN LATERAL kx_club_card_private.latest_card(p_club,s.id)c CROSS JOIN LATERAL kx_club_card_private.current_consent(p_club,s.id)con
 )
 SELECT jsonb_build_object('club_id',p_club,'total',(SELECT count(*) FROM public.socios s WHERE s.club_id=p_club AND s.estado='activo'),'items',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY name,socio_id) FROM items x),'[]'::jsonb)));
END$$;
do $$begin
 if not has_function_privilege('authenticated','public.kx_club_cards_list_v1(uuid,integer,integer)','execute')
 or has_function_privilege('anon','public.kx_club_cards_list_v1(uuid,integer,integer)','execute')
 or has_function_privilege('service_role','public.kx_club_cards_list_v1(uuid,integer,integer)','execute')
 then raise exception 'CLUB_CARD_LIST_PERMISSION_DRIFT'; end if;
end$$;
notify pgrst,'reload schema';
commit;
