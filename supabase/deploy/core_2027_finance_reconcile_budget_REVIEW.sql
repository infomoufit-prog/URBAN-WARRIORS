-- 20209 candidate ONLY. Requires 20208 collection, counter-sales, and organization finance.
-- No data correction or bank/Stripe calls. Existing reports, project budgets and receipts retained.
BEGIN;
-- Prevent the same validated transfer from being counted through both manual sales paths.
-- Fail rather than silently reconcile any historical collisions. The registry retains claims.
CREATE TABLE kx_finance_private.manual_transfer_claims_v2(
 club_id uuid NOT NULL REFERENCES public.clubes(id) ON DELETE RESTRICT,
 reference_key text NOT NULL CHECK(length(reference_key) BETWEEN 3 AND 120),
 source text NOT NULL CHECK(source IN ('oneoff','counter')),
 source_id uuid NOT NULL,
 PRIMARY KEY(club_id,reference_key),
 UNIQUE(source,source_id)
);
ALTER TABLE kx_finance_private.manual_transfer_claims_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_finance_private.manual_transfer_claims_v2 FROM PUBLIC,anon,authenticated,service_role;
-- Protect backfill and trigger installation from concurrent manual confirmation.
LOCK TABLE kx_collection_private.operations,kombax_payments.club_counter_sales_r282 IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO kx_finance_private.manual_transfer_claims_v2
 SELECT club_id,lower(btrim(bank_reference)),'oneoff',id FROM kx_collection_private.operations
 WHERE method='bank_transfer' AND state='paid'
 UNION ALL
 SELECT club_id,lower(btrim(bank_reference)),'counter',id FROM kombax_payments.club_counter_sales_r282
 WHERE method='bank_transfer' AND status='paid';

CREATE FUNCTION kx_finance_private.claim_transfer_v2()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE new_paid boolean; old_paid boolean:=false; source_name text; key_text text;
BEGIN
 IF TG_TABLE_SCHEMA='kx_collection_private' AND TG_TABLE_NAME='operations' THEN
  source_name:='oneoff'; new_paid:=NEW.method='bank_transfer' AND NEW.state='paid';
  IF TG_OP='UPDATE' THEN old_paid:=OLD.method='bank_transfer' AND OLD.state='paid'; END IF;
 ELSIF TG_TABLE_SCHEMA='kombax_payments' AND TG_TABLE_NAME='club_counter_sales_r282' THEN
  source_name:='counter'; new_paid:=NEW.method='bank_transfer' AND NEW.status='paid';
  IF TG_OP='UPDATE' THEN old_paid:=OLD.method='bank_transfer' AND OLD.status='paid'; END IF;
 ELSE RAISE EXCEPTION 'FINANCE_TRANSFER_SOURCE_INVALID'; END IF;
 IF old_paid THEN
   IF NOT new_paid OR ROW(OLD.id,OLD.club_id,OLD.bank_reference) IS DISTINCT FROM ROW(NEW.id,NEW.club_id,NEW.bank_reference)
   THEN RAISE EXCEPTION 'FINANCE_TRANSFER_IMMUTABLE'; END IF;
   RETURN NEW;
 END IF;
 IF new_paid THEN
   key_text:=lower(btrim(NEW.bank_reference));
   IF key_text IS NULL OR length(key_text) NOT BETWEEN 3 AND 120 THEN RAISE EXCEPTION 'FINANCE_TRANSFER_REFERENCE_REQUIRED'; END IF;
   INSERT INTO kx_finance_private.manual_transfer_claims_v2 VALUES(NEW.club_id,key_text,source_name,NEW.id)
   ON CONFLICT(club_id,reference_key) DO NOTHING;
   IF NOT FOUND THEN RAISE EXCEPTION 'FINANCE_TRANSFER_REFERENCE_ALREADY_USED' USING ERRCODE='23505'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finance_claim_transfer_v2 BEFORE INSERT OR UPDATE ON kx_collection_private.operations
 FOR EACH ROW EXECUTE FUNCTION kx_finance_private.claim_transfer_v2();
CREATE TRIGGER finance_claim_transfer_v2 BEFORE INSERT OR UPDATE ON kombax_payments.club_counter_sales_r282
 FOR EACH ROW EXECUTE FUNCTION kx_finance_private.claim_transfer_v2();
REVOKE ALL ON FUNCTION kx_finance_private.claim_transfer_v2() FROM PUBLIC,anon,authenticated,service_role;

-- Manager-only, paginated manual transfer queue. A declared reference is never settlement.
CREATE FUNCTION public.app_kx_manual_reconciliation_v1(p_club uuid,p_state text DEFAULT 'open',p_limit integer DEFAULT 100,p_offset integer DEFAULT 0)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 IF NOT kx_collection_private.actor_can_manage(p_club) THEN RAISE EXCEPTION 'NOT_AUTHORIZED' USING ERRCODE='42501'; END IF;
 IF p_state IS NULL OR p_state NOT IN ('open','paid','all') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 200 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000 THEN RAISE EXCEPTION 'FINANCE_RECONCILIATION_FILTER'; END IF;
 WITH all_transfers AS (
  SELECT 'oneoff'::text AS source,v.id,v.buyer_name,v.concept,v.amount_minor,v.created_at,v.due_on,v.available_on,v.settled_at AS paid_at,v.report_reference AS declared_reference,v.bank_reference AS confirmed_reference,v.state AS status
  FROM kx_collection_private.operations v WHERE v.club_id=p_club AND v.method='bank_transfer' AND v.state IN ('pending','reported','paid')
  UNION ALL
  SELECT 'counter',s.id,s.buyer_name,s.concept,s.amount_minor,s.created_at,null::date,null::date,s.paid_at,null::text,s.bank_reference,s.status
  FROM kombax_payments.club_counter_sales_r282 s WHERE s.club_id=p_club AND s.method='bank_transfer' AND s.status IN ('pending','paid')
 ), filtered AS (
  SELECT *,CASE WHEN status='paid' THEN 'paid' WHEN available_on>kx_collection_private.today() THEN 'scheduled' WHEN due_on<kx_collection_private.today() THEN 'overdue' ELSE 'pending' END AS due_status
  FROM all_transfers WHERE (p_state='all' OR (p_state='paid' AND status='paid') OR (p_state='open' AND status IN ('pending','reported')))
 ), page AS (SELECT * FROM filtered ORDER BY created_at DESC,source,id LIMIT p_limit OFFSET p_offset)
 SELECT jsonb_build_object('club_id',p_club,'basis','manual_transfer_reconciliation','state',p_state,'total',(SELECT count(*) FROM filtered),'rows',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY created_at DESC,source,id) FROM page p),'[]'::jsonb)) INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.app_kx_manual_reconciliation_v1(uuid,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_manual_reconciliation_v1(uuid,text,integer,integer) TO authenticated;

-- Annual cash forecast: independent of existing project/accrual expense budgets. No ledger writes.
CREATE TABLE kx_finance_private.annual_cash_plans_v1(
 scope text NOT NULL CHECK(scope IN ('club','federation')),
 subject_id uuid NOT NULL,
 club_id uuid REFERENCES public.clubes(id) ON DELETE RESTRICT,
 federation_id uuid REFERENCES public.perfiles_kombax_directos(id) ON DELETE RESTRICT,
 year integer NOT NULL CHECK(year BETWEEN 2000 AND 2200),
 currency text NOT NULL CHECK(currency IN ('EUR','USD','GBP')),
 income_minor bigint NOT NULL CHECK(income_minor BETWEEN 0 AND 100000000000),
 outflow_minor bigint NOT NULL CHECK(outflow_minor BETWEEN 0 AND 100000000000),
 revision integer NOT NULL CHECK(revision>0), updated_by uuid NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(scope,subject_id,year,currency),
 CHECK((scope='club' AND club_id IS NOT NULL AND club_id=subject_id AND federation_id IS NULL AND currency='EUR')
 OR (scope='federation' AND federation_id IS NOT NULL AND federation_id=subject_id AND club_id IS NULL))
);
CREATE TABLE kx_finance_private.annual_cash_plan_audit_v1(
 scope text NOT NULL,subject_id uuid NOT NULL,year integer NOT NULL,currency text NOT NULL,revision integer NOT NULL,
 income_minor bigint NOT NULL,outflow_minor bigint NOT NULL,actor uuid NOT NULL,happened_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(scope,subject_id,year,currency,revision)
);
ALTER TABLE kx_finance_private.annual_cash_plans_v1 ENABLE ROW LEVEL SECURITY;
ALTER TABLE kx_finance_private.annual_cash_plan_audit_v1 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_finance_private.annual_cash_plans_v1,kx_finance_private.annual_cash_plan_audit_v1 FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION kx_finance_private.assert_annual_budget_v1(p_scope text,p_subject uuid,p_write boolean)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE a jsonb; u uuid:=auth.uid();
BEGIN
 IF p_scope='club' THEN PERFORM kx_finance_private.assert_manager(p_subject,p_write); RETURN; END IF;
 IF p_scope IS DISTINCT FROM 'federation' OR NOT EXISTS(SELECT 1 FROM auth.users au WHERE au.id=u AND au.deleted_at IS NULL AND NOT coalesce(au.is_anonymous,false) AND (au.banned_until IS NULL OR au.banned_until<=now()))
 OR NOT EXISTS(SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=p_subject AND d.tipo='federacion' AND d.estado='activo' AND (d.perfil_id=u OR EXISTS(SELECT 1 FROM public.kombax_perfil_gestores g WHERE g.perfil_directo_id=d.id AND g.perfil_id=u AND g.estado='activo' AND g.rol IN ('owner','admin'))))
 THEN RAISE EXCEPTION 'FINANCE_BUDGET_FORBIDDEN' USING ERRCODE='42501'; END IF;
 a:=public.app_kombax_profile_operations_access_r120(p_subject);
 IF NOT coalesce((a->>'read_finance')::boolean,false) OR (a->>'profile_id') IS DISTINCT FROM p_subject::text OR (a->>'type') IS DISTINCT FROM 'federacion'
 OR (p_write AND NOT coalesce((a->>'write_finance')::boolean,false))
 THEN RAISE EXCEPTION 'FINANCE_BUDGET_FORBIDDEN' USING ERRCODE='42501'; END IF;
END $$;
CREATE FUNCTION public.app_kx_annual_cash_budget_v1(p_scope text,p_subject uuid,p_year integer,p_currency text DEFAULT 'EUR')
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE plan kx_finance_private.annual_cash_plans_v1; income numeric; expense numeric; refund numeric; actual_balance numeric; start_date date; end_date date; can_write boolean:=false;
BEGIN
 PERFORM kx_finance_private.assert_annual_budget_v1(p_scope,p_subject,false);
 BEGIN
   PERFORM kx_finance_private.assert_annual_budget_v1(p_scope,p_subject,true);can_write:=true;
 EXCEPTION WHEN insufficient_privilege THEN can_write:=false; END;
 IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2200 OR p_currency IS NULL OR p_currency NOT IN ('EUR','USD','GBP') OR (p_scope='club' AND p_currency<>'EUR')
 THEN RAISE EXCEPTION 'FINANCE_BUDGET_INVALID'; END IF;
 start_date:=make_date(p_year,1,1); end_date:=make_date(p_year+1,1,1);
 SELECT * INTO plan FROM kx_finance_private.annual_cash_plans_v1 WHERE scope=p_scope AND subject_id=p_subject AND year=p_year AND currency=p_currency;
 IF p_scope='club' THEN
   SELECT coalesce(sum(importe),0)*100 INTO income FROM public.pagos WHERE club_id=p_subject AND estado_validacion='validado' AND fecha>=start_date AND fecha<end_date;
   income:=income+coalesce((SELECT sum(amount_minor::numeric) FROM kx_collection_private.operations WHERE club_id=p_subject AND state='paid' AND NOT provider_review AND (method<>'card' OR provider_livemode=true) AND (settled_at AT TIME ZONE 'Europe/Madrid')::date>=start_date AND (settled_at AT TIME ZONE 'Europe/Madrid')::date<end_date),0)
   +coalesce((SELECT sum(amount_minor::numeric) FROM kombax_payments.club_counter_sales_r282 WHERE club_id=p_subject AND status='paid' AND (paid_at AT TIME ZONE 'Europe/Madrid')::date>=start_date AND (paid_at AT TIME ZONE 'Europe/Madrid')::date<end_date),0);
   SELECT coalesce(sum(total),0)*100 INTO expense FROM kx_finance_private.expenses WHERE club_id=p_subject AND paid_date>=start_date AND paid_date<end_date;
   refund:=0;
 ELSE
   SELECT coalesce(sum(amount_minor) FILTER(WHERE kind='income'),0),coalesce(sum(amount_minor) FILTER(WHERE kind='expense'),0),coalesce(sum(amount_minor) FILTER(WHERE kind='refund'),0)
   INTO income,expense,refund FROM public.kombax_profile_operations_r120 WHERE profile_id=p_subject AND currency=p_currency AND state='done' AND occurred_on>=start_date AND occurred_on<end_date;
 END IF;
 actual_balance:=income-expense-refund;
 RETURN jsonb_build_object('scope',p_scope,'subject_id',p_subject,'year',p_year,'currency',p_currency,'basis',CASE p_scope WHEN 'club' THEN 'validated_cash' ELSE 'manual_r120_done' END,
 'planned_income_minor',plan.income_minor::text,'planned_outflow_minor',plan.outflow_minor::text,'planned_balance_minor',(plan.income_minor-plan.outflow_minor)::text,
 'actual_income_minor',trunc(income)::text,'actual_expense_minor',trunc(expense)::text,'actual_refund_minor',trunc(refund)::text,'actual_outflow_minor',trunc(expense+refund)::text,'actual_balance_minor',trunc(actual_balance)::text,
 'income_deviation_minor',trunc(income-plan.income_minor)::text,'outflow_deviation_minor',trunc(expense+refund-plan.outflow_minor)::text,
 'balance_deviation_minor',trunc(actual_balance-plan.income_minor+plan.outflow_minor)::text,'revision',coalesce(plan.revision,0),'can_write',can_write);
END $$;
CREATE FUNCTION public.app_kx_annual_cash_budget_save_v1(p_scope text,p_subject uuid,p_year integer,p_currency text,p_income_minor bigint,p_outflow_minor bigint,p_expected_revision integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE new_revision integer;
BEGIN
 PERFORM kx_finance_private.assert_annual_budget_v1(p_scope,p_subject,true);
 IF p_year IS NULL OR p_year NOT BETWEEN 2000 AND 2200 OR p_currency IS NULL OR p_currency NOT IN ('EUR','USD','GBP') OR (p_scope='club' AND p_currency<>'EUR')
 OR p_income_minor IS NULL OR p_income_minor NOT BETWEEN 0 AND 100000000000 OR p_outflow_minor IS NULL OR p_outflow_minor NOT BETWEEN 0 AND 100000000000 OR p_expected_revision IS NULL OR p_expected_revision<0
 THEN RAISE EXCEPTION 'FINANCE_BUDGET_INVALID'; END IF;
 IF p_expected_revision=0 THEN
   INSERT INTO kx_finance_private.annual_cash_plans_v1(scope,subject_id,club_id,federation_id,year,currency,income_minor,outflow_minor,revision,updated_by)
   VALUES(p_scope,p_subject,CASE WHEN p_scope='club' THEN p_subject END,CASE WHEN p_scope='federation' THEN p_subject END,p_year,p_currency,p_income_minor,p_outflow_minor,1,auth.uid())
   ON CONFLICT DO NOTHING RETURNING revision INTO new_revision;
 ELSE
   UPDATE kx_finance_private.annual_cash_plans_v1 SET income_minor=p_income_minor,outflow_minor=p_outflow_minor,revision=revision+1,updated_by=auth.uid(),updated_at=now()
   WHERE scope=p_scope AND subject_id=p_subject AND year=p_year AND currency=p_currency AND revision=p_expected_revision RETURNING revision INTO new_revision;
 END IF;
 IF new_revision IS NULL THEN RAISE EXCEPTION 'FINANCE_BUDGET_STALE' USING ERRCODE='40001'; END IF;
 INSERT INTO kx_finance_private.annual_cash_plan_audit_v1 VALUES(p_scope,p_subject,p_year,p_currency,new_revision,p_income_minor,p_outflow_minor,auth.uid(),now());
 RETURN new_revision;
END $$;
REVOKE ALL ON FUNCTION kx_finance_private.assert_annual_budget_v1(text,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.app_kx_annual_cash_budget_v1(text,uuid,integer,text),public.app_kx_annual_cash_budget_save_v1(text,uuid,integer,text,bigint,bigint,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_annual_cash_budget_v1(text,uuid,integer,text),public.app_kx_annual_cash_budget_save_v1(text,uuid,integer,text,bigint,bigint,integer) TO authenticated;
COMMIT;
