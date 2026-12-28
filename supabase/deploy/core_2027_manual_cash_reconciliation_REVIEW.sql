-- Versioned manual collection queue; v1 remains unchanged for old clients.
BEGIN;
CREATE FUNCTION public.app_kx_manual_reconciliation_v2(p_club uuid,p_state text DEFAULT 'open',p_limit integer DEFAULT 100,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT kx_collection_private.actor_can_manage(p_club) THEN RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE='42501'; END IF;
 IF p_state IS NULL OR p_state NOT IN ('open','paid','all') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 200 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'FINANCE_RECONCILIATION_FILTER'; END IF;
 WITH all_manual AS (
  SELECT 'oneoff'::text AS source,v.id,v.buyer_name,v.concept,v.amount_minor,v.created_at,v.due_on,v.available_on,v.settled_at AS paid_at,v.report_reference AS declared_reference,v.bank_reference AS confirmed_reference,v.state AS status,v.method
  FROM kx_collection_private.operations v WHERE v.club_id=p_club AND v.method IN ('cash','bank_transfer') AND v.state IN ('pending','reported','paid')
  UNION ALL
  SELECT 'counter',s.id,s.buyer_name,s.concept,s.amount_minor,s.created_at,null::date,null::date,s.paid_at,null::text,s.bank_reference,s.status,s.method
  FROM kombax_payments.club_counter_sales_r282 s WHERE s.club_id=p_club AND s.method='bank_transfer' AND s.status IN ('pending','paid')
 ), filtered AS (
  SELECT *,CASE WHEN status='paid' THEN 'paid' WHEN available_on>kx_collection_private.today() THEN 'scheduled' WHEN due_on<kx_collection_private.today() THEN 'overdue' ELSE 'pending' END AS due_status
  FROM all_manual WHERE (p_state='all' OR (p_state='paid' AND status='paid') OR (p_state='open' AND status IN ('pending','reported')))
 ), page AS (SELECT * FROM filtered ORDER BY created_at DESC,source,id LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('club_id',p_club,'basis','manual_collection_reconciliation','state',p_state,'total',(SELECT count(*) FROM filtered),'rows',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY created_at DESC,source,id) FROM page p),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_manual_reconciliation_v2(uuid,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_manual_reconciliation_v2(uuid,text,integer,integer) TO authenticated;

COMMIT;
