-- Additive private lookup: a valid QR identifies the existing member, never grants rights.
-- Session, club, selected staff role, current credential, scope, and finance permissions are rechecked.
BEGIN;
DO $$BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.kx_club_card_verify_v1(uuid,text)')) IS DISTINCT FROM '90cced43f01373dc73cca0e2bbfceafe'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_club_card_private.card_current(kx_club_card_private.cards)')) IS DISTINCT FROM 'd33cb1d0fbbde124967c6ef0dd137bcd'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.monitor_puede_ver_socio_v057(uuid)')) IS DISTINCT FROM '55c9422e108c2117999a8dd6c9104d71'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('public.app_kombax_finance_level_socio_v057(uuid)')) IS DISTINCT FROM 'fd79f9749ffc4c9c1338f618d9900c46'
 THEN RAISE EXCEPTION 'CLUB_QR_MEMBER_SOURCE_DRIFT'; END IF;
END$$;
CREATE FUNCTION public.kx_club_card_scan_member_20234(p_club uuid,p_token text,p_role text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
 u uuid:=auth.uid(); c kx_club_card_private.cards; s public.socios;
 fail jsonb:='{"valid":false,"state":"unavailable"}'::jsonb;
 manager boolean:=false; coach boolean:=false; level text:='none'; amounts boolean:=false;
 d date:=kx_club_card_private.today(); debt jsonb:=null;
 overdue bigint:=0; future bigint:=0; reported bigint:=0; overdue_count bigint:=0; future_count bigint:=0;
BEGIN
 IF p_club IS NULL OR NOT kx_club_card_private.enabled() OR NOT kx_club_card_private.session_valid()
 OR NOT kx_club_card_private.adult_account(u) OR p_role IS NULL OR p_role NOT IN ('direccion','secretaria','coordinacion','monitor')
 OR NOT EXISTS(SELECT 1 FROM public.clubes WHERE id=p_club AND activo) THEN RETURN fail;END IF;
 -- A support workspace or invented role must not acquire private access.
 SELECT EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=u AND m.activo AND
 ((p_role IN ('direccion','secretaria') AND m.rol::text=p_role) OR (p_role='coordinacion' AND coalesce(m.coordinacion,false)))) INTO manager;
 SELECT p_role='monitor' AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=p_club AND m.perfil_id=u AND m.activo AND m.rol::text='monitor') INTO coach;
 IF NOT (manager OR coach) OR NOT kx_club_card_private.rate_allow(p_club,u) OR p_token IS NULL OR octet_length(p_token)<>64 OR p_token!~'^[0-9a-f]{64}$' THEN RETURN fail;END IF;
 SELECT * INTO c FROM kx_club_card_private.cards WHERE club_id=p_club AND token_digest=sha256(convert_to(p_token,'UTF8'));
 IF NOT FOUND OR NOT kx_club_card_private.card_current(c) THEN RETURN fail;END IF;
 SELECT * INTO s FROM public.socios WHERE id=c.socio_id AND club_id=p_club AND estado::text='activo';
 IF NOT FOUND OR (coach AND NOT public.monitor_puede_ver_socio_v057(s.id)) THEN RETURN fail;END IF;
 IF manager THEN level:='full'; ELSE level:=coalesce(public.app_kombax_finance_level_socio_v057(s.id),'none');END IF;
 amounts:=level IN ('full','portfolio','collect','receipts');
 IF level IN ('full','status','portfolio','collect','receipts') THEN
  -- Same balance rule as Finanzas Premium: only validated payments reduce debt.
  -- No future dues counted as overdue. Archived/void/exempt/paid charges excluded.
  WITH open_charges AS (
   SELECT round(greatest(q.importe-coalesce(pa.total,0),0)*100)::bigint AS amount_minor,q.vencimiento AS due,
     q.pago_comunicado_en IS NOT NULL AND EXISTS (SELECT 1 FROM public.pagos p WHERE p.club_id=q.club_id AND p.cuota_id=q.id AND p.estado_validacion NOT IN ('validado','rechazado')) AS reported
   FROM public.cuotas q
   LEFT JOIN LATERAL (SELECT sum(p.importe) AS total FROM public.pagos p WHERE p.club_id=q.club_id AND p.cuota_id=q.id AND p.estado_validacion='validado') pa ON true
   WHERE q.club_id=p_club AND q.socio_id=s.id AND q.estado::text NOT IN ('pagada','anulada','exenta')
    AND NOT EXISTS(SELECT 1 FROM public.finance_document_lifecycle_v155 l WHERE l.club_id=p_club AND l.entity_type='cuota' AND l.entity_id=q.id AND l.estado<>'active')
   UNION ALL
   SELECT o.amount_minor::bigint,o.due_on,o.state='reported'
   FROM kx_collection_private.operations o
   WHERE o.club_id=p_club AND o.member_id=s.id AND o.state IN ('pending','reported') AND o.provider_livemode IS DISTINCT FROM false
  )
  SELECT coalesce(sum(amount_minor) FILTER(WHERE due<d),0),coalesce(sum(amount_minor) FILTER(WHERE due>=d OR due IS NULL),0),
   count(*) FILTER(WHERE open_charges.reported AND amount_minor>0),count(*) FILTER(WHERE due<d AND amount_minor>0),count(*) FILTER(WHERE (due>=d OR due IS NULL) AND amount_minor>0)
  INTO overdue,future,reported,overdue_count,future_count FROM open_charges WHERE amount_minor>0;
  debt:=jsonb_build_object('status',CASE WHEN overdue_count>0 THEN 'overdue' WHEN future_count>0 THEN 'pending' ELSE 'clear' END,
   'as_of',d,'amounts_visible',amounts,'overdue_minor',CASE WHEN amounts THEN overdue ELSE NULL END,
   'pending_minor',CASE WHEN amounts THEN future ELSE NULL END,'overdue_count',CASE WHEN amounts THEN overdue_count ELSE NULL END,
   'pending_count',CASE WHEN amounts THEN future_count ELSE NULL END,'reported_count',CASE WHEN amounts THEN reported ELSE NULL END);
 END IF;
 -- Never include token, photo, contact, bank data, notes or documents; open the normal scoped record separately.
 PERFORM kx_club_card_private.record_event(p_club,s.id,u,'qr_member_lookup',c.revision);
 RETURN jsonb_build_object('valid',true,'state','active','club_id',p_club,'revision',c.revision,'expires_on',c.expires_on,
  'member_id',s.id,'member_name',left(trim(concat_ws(' ',s.nombre,s.apellidos)),150),'member_state',s.estado::text,
  'can_open_record',manager,'finance',debt);
END$$;
REVOKE ALL ON FUNCTION public.kx_club_card_scan_member_20234(uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_club_card_scan_member_20234(uuid,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
