-- 20209 candidate ONLY. Read confirmed manual/non-member streams separately from member payments.
-- Must not add these amounts to a total that already includes oneoff_income and legacy_counter_income.
BEGIN;
CREATE FUNCTION public.app_kx_manual_finance_projection_v1(p_club uuid,p_from date,p_to date,p_limit integer DEFAULT 100,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM kx_finance_private.assert_manager(p_club);
 IF p_from IS NULL OR p_to IS NULL OR NOT isfinite(p_from) OR NOT isfinite(p_to) OR p_from>p_to OR p_to-p_from>3660
 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 200 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'FINANCE_PERIOD_INVALID'; END IF;
 WITH all_confirmed AS MATERIALIZED (
  SELECT 'oneoff'::text AS source,v.id,v.buyer_name,v.concept,v.amount_minor::bigint,v.method,v.settled_at AS paid_at,(v.settled_at AT TIME ZONE 'Europe/Madrid')::date AS paid_date,
  CASE WHEN v.receipt_no IS NOT NULL THEN 'CP-'||lpad(v.receipt_no::text,8,'0') END AS receipt_no
  FROM kx_collection_private.operations v WHERE v.club_id=p_club AND v.state='paid' AND NOT v.provider_review AND (v.method<>'card' OR v.provider_livemode=true)
  AND (v.settled_at AT TIME ZONE 'Europe/Madrid')::date BETWEEN p_from AND p_to
  UNION ALL
  SELECT 'counter',s.id,s.buyer_name,s.concept,s.amount_minor::bigint,s.method,s.paid_at,(s.paid_at AT TIME ZONE 'Europe/Madrid')::date,'VENTA-'||s.sale_number
  FROM kombax_payments.club_counter_sales_r282 s WHERE s.club_id=p_club AND s.status='paid'
  AND (s.paid_at AT TIME ZONE 'Europe/Madrid')::date BETWEEN p_from AND p_to
 ), monthly AS (
  SELECT to_char(paid_date,'YYYY-MM') AS month,coalesce(sum(amount_minor) FILTER(WHERE source='oneoff'),0)::text AS oneoff_minor,
  coalesce(sum(amount_minor) FILTER(WHERE source='counter'),0)::text AS counter_minor,sum(amount_minor)::text AS total_minor
  FROM all_confirmed GROUP BY to_char(paid_date,'YYYY-MM')
 ), page AS (
  SELECT source,id,buyer_name,concept,amount_minor::text AS amount_minor,method,paid_date,paid_at,receipt_no FROM all_confirmed
  ORDER BY paid_at DESC,source,id LIMIT p_limit OFFSET p_offset
 )
 SELECT jsonb_build_object('club_id',p_club,'from',p_from,'to',p_to,'currency','EUR','basis','validated_additional_income',
 'oneoff_minor',coalesce((SELECT sum(amount_minor) FROM all_confirmed WHERE source='oneoff'),0)::text,
 'counter_minor',coalesce((SELECT sum(amount_minor) FROM all_confirmed WHERE source='counter'),0)::text,
 'total_minor',coalesce((SELECT sum(amount_minor) FROM all_confirmed),0)::text,'count',(SELECT count(*) FROM all_confirmed),
 'rows',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY paid_at DESC,source,id) FROM page p),'[]'::jsonb),
 'monthly',coalesce((SELECT jsonb_agg(to_jsonb(m) ORDER BY month) FROM monthly m),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_manual_finance_projection_v1(uuid,date,date,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_manual_finance_projection_v1(uuid,date,date,integer,integer) TO authenticated;
COMMIT;
