-- REVIEW only; read-only summary and pagination over the established R120 ledger.
-- No new payment, invoice, tax document, debt, Stripe or inventory operation.
BEGIN;
CREATE OR REPLACE FUNCTION public.app_kx_org_finance_v1(p_profile_id uuid,p_filters jsonb DEFAULT '{}'::jsonb,p_offset integer DEFAULT 0,p_limit integer DEFAULT 25)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE
 u uuid:=auth.uid(); a jsonb; d public.perfiles_kombax_directos%ROWTYPE;
 f jsonb:=coalesce(p_filters,'{}'::jsonb); start_date date; end_date date;
 k text; st text; cur text; cat text; q text; campaign uuid;
 out jsonb;
BEGIN
 IF u IS NULL OR NOT EXISTS(SELECT 1 FROM auth.users au WHERE au.id=u AND au.deleted_at IS NULL AND (au.banned_until IS NULL OR au.banned_until<=now()) AND NOT coalesce(au.is_anonymous,false)) THEN RAISE EXCEPTION 'AUTH_REQUIRED' USING ERRCODE='42501';END IF;
 SELECT * INTO d FROM public.perfiles_kombax_directos WHERE id=p_profile_id AND tipo IN ('marca','federacion') AND estado='activo';
 IF NOT FOUND OR NOT (d.perfil_id=u OR EXISTS(SELECT 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=d.id AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin'))) THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_DENIED' USING ERRCODE='42501';END IF;
 a:=public.app_kombax_profile_operations_access_r120(p_profile_id);
 IF NOT coalesce((a->>'read_finance')::boolean,false) OR (a->>'profile_id') IS DISTINCT FROM p_profile_id::text OR (a->>'type') IS DISTINCT FROM d.tipo THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_DENIED' USING ERRCODE='42501';END IF;
 IF jsonb_typeof(f)<>'object' OR EXISTS(SELECT 1 FROM jsonb_object_keys(f) x WHERE x NOT IN ('date_from','date_to','kind','state','currency','category','campaign_id','query')) THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_FILTER';END IF;
 start_date:=nullif(f->>'date_from','')::date;end_date:=nullif(f->>'date_to','')::date;
 IF start_date>end_date OR (start_date IS NOT NULL AND NOT isfinite(start_date)) OR (end_date IS NOT NULL AND NOT isfinite(end_date)) THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_FILTER';END IF;
 k:=nullif(f->>'kind','');st:=nullif(f->>'state','');cur:=nullif(f->>'currency','');cat:=nullif(f->>'category','');q:=nullif(trim(f->>'query'),'');campaign:=nullif(f->>'campaign_id','')::uuid;
 IF (k IS NOT NULL AND k NOT IN ('income','expense','refund')) OR (st IS NOT NULL AND st NOT IN ('done','cancelled')) OR (cur IS NOT NULL AND cur NOT IN ('EUR','USD','GBP')) OR length(cat)>80 OR length(q)>120 THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_FILTER';END IF;
 IF campaign IS NOT NULL AND (d.tipo<>'marca' OR NOT EXISTS(SELECT 1 FROM public.kombax_brand_campaigns_v223 c WHERE c.id=campaign AND c.brand_profile_id=p_profile_id)) THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_FILTER';END IF;
 IF p_offset IS NULL OR p_offset<0 OR p_offset>100000 OR p_limit IS NULL OR p_limit<1 OR p_limit>200 THEN RAISE EXCEPTION 'KX_BRAND_FINANCE_PAGE';END IF;
 WITH all_rows AS MATERIALIZED (
  SELECT o.id,o.profile_id,o.kind,o.title,o.category,o.amount_minor,o.currency,o.occurred_on,o.state,o.campaign_id,c.title AS campaign_title,o.created_at
  FROM public.kombax_profile_operations_r120 o
  LEFT JOIN public.kombax_brand_campaigns_v223 c ON d.tipo='marca' AND c.id=o.campaign_id AND c.brand_profile_id=o.profile_id
  WHERE o.profile_id=p_profile_id AND o.kind IN ('income','expense','refund')
 ), filtered AS MATERIALIZED (
  SELECT * FROM all_rows WHERE (start_date IS NULL OR occurred_on>=start_date) AND (end_date IS NULL OR occurred_on<=end_date)
   AND (k IS NULL OR kind=k) AND (st IS NULL OR state=st) AND (cur IS NULL OR currency=cur)
   AND (cat IS NULL OR category=cat) AND (campaign IS NULL OR campaign_id=campaign)
   AND (q IS NULL OR strpos(lower(title),lower(q))>0 OR strpos(lower(coalesce(campaign_title,'')),lower(q))>0)
 ), amounts AS (
  SELECT currency,count(*) FILTER(WHERE state='done') AS posted_count,count(*) FILTER(WHERE state='cancelled') AS cancelled_count,
   coalesce(sum(amount_minor) FILTER(WHERE kind='income' AND state='done'),0)::text AS income_minor,
   coalesce(sum(amount_minor) FILTER(WHERE kind='expense' AND state='done'),0)::text AS expense_minor,
   coalesce(sum(amount_minor) FILTER(WHERE kind='refund' AND state='done'),0)::text AS refund_minor
   FROM filtered GROUP BY currency
 ), month_range AS (
  SELECT currency,min(date_trunc('month',occurred_on)::date) first_month,max(date_trunc('month',occurred_on)::date) last_month
  FROM filtered WHERE state='done' GROUP BY currency
 ), month_grid AS (
  SELECT m.currency,g::date AS month
   FROM month_range m CROSS JOIN LATERAL generate_series(greatest(m.first_month,(m.last_month-interval '11 months')::date)::timestamp,m.last_month::timestamp,interval '1 month') g
 ), monthly AS (
  SELECT g.currency,to_char(g.month,'YYYY-MM') AS month,
   coalesce(sum(f.amount_minor) FILTER(WHERE f.kind='income'),0)::text AS income_minor,
   coalesce(sum(f.amount_minor) FILTER(WHERE f.kind='expense'),0)::text AS expense_minor,
   coalesce(sum(f.amount_minor) FILTER(WHERE f.kind='refund'),0)::text AS refund_minor
   FROM month_grid g LEFT JOIN filtered f ON f.currency=g.currency AND f.state='done' AND date_trunc('month',f.occurred_on)::date=g.month
   GROUP BY g.currency,g.month
 ), category_totals AS (
  SELECT currency,kind,category,sum(amount_minor) AS amount_minor
   FROM filtered WHERE state='done' AND amount_minor>0 GROUP BY currency,kind,category
 ), category_ranked AS (
  SELECT *,row_number() OVER(PARTITION BY currency,kind ORDER BY amount_minor DESC,category) AS rn FROM category_totals
 ), breakdown AS (
  SELECT currency,kind,CASE WHEN rn<=8 THEN category ELSE NULL END AS category,rn>8 AS other_group,sum(amount_minor)::text AS amount_minor
   FROM category_ranked GROUP BY currency,kind,CASE WHEN rn<=8 THEN category ELSE NULL END,rn>8
 ), page AS (
  SELECT id,profile_id,kind,title,category,amount_minor::text AS amount_minor,currency,occurred_on,state,campaign_id,campaign_title,created_at
   FROM filtered ORDER BY occurred_on DESC,created_at DESC,id DESC LIMIT p_limit OFFSET p_offset
 )
 SELECT jsonb_build_object('profile_id',p_profile_id,'profile_type',d.tipo,'name',d.nombre_publico,'can_write',coalesce((a->>'write_finance')::boolean,false),
  'source','manual_r120','total',(SELECT count(*) FROM filtered),'offset',p_offset,'limit',p_limit,
  'totals',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.currency) FROM amounts x),'[]'::jsonb),
  'rows',coalesce((SELECT jsonb_agg(to_jsonb(x)-'created_at' ORDER BY x.occurred_on DESC,x.created_at DESC,x.id DESC) FROM page x),'[]'::jsonb),
  'monthly',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.currency,x.month) FROM monthly x),'[]'::jsonb),
  'monthly_limited',coalesce((SELECT jsonb_agg(currency ORDER BY currency) FROM month_range WHERE first_month<(last_month-interval '11 months')::date),'[]'::jsonb),
  'breakdown',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.currency,x.kind,x.amount_minor::numeric DESC,x.category) FROM breakdown x),'[]'::jsonb),
  'categories',coalesce((SELECT jsonb_agg(x.category ORDER BY x.category) FROM (SELECT DISTINCT category FROM all_rows WHERE category<>'' ORDER BY category LIMIT 250) x),'[]'::jsonb),
  'campaigns',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.title,x.id) FROM (SELECT id,title FROM public.kombax_brand_campaigns_v223 WHERE d.tipo='marca' AND brand_profile_id=p_profile_id ORDER BY title,id LIMIT 250) x),'[]'::jsonb)
 ) INTO out;
 RETURN out;
END$$;
REVOKE ALL ON FUNCTION public.app_kx_org_finance_v1(uuid,jsonb,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.app_kx_org_finance_v1(uuid,jsonb,integer,integer) TO authenticated;
COMMIT;
