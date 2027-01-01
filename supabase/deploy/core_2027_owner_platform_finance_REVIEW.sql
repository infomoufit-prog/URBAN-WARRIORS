-- REVIEW ONLY: aggregate KOMBAX platform billing operations, never club/member finance.
-- No activation, payment, invoice, customer IDs, balances, external calls or table writes.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd') then raise exception 'OWNER_FINANCE_AUTHORITY_SOURCE_DRIFT';end if;
 if to_regclass('kombax_billing.requests') is null or to_regclass('kombax_billing.subscriptions') is null or to_regclass('kombax_billing.plans') is null or to_regclass('public.kombax_suscripciones') is null or to_regclass('public.kombax_platform_entity_sessions') is null then raise exception 'OWNER_FINANCE_SOURCE_MISSING';end if;
end $guard$;
create function public.app_kx_owner_platform_finance_read_review()
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare ts timestamptz:=statement_timestamp(); out jsonb;
begin
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 -- Explicitly deny the same login while using delegated support representation.
 if exists(select 1 from public.kombax_platform_entity_sessions e
 where e.actor_perfil_id=auth.uid() and e.auth_session_id=auth.jwt()->>'session_id'
 and e.terminado_en is null and e.expira_en>ts) then raise exception 'OWNER_FINANCE_SUPPORT_DENIED' using errcode='42501';end if;
 select jsonb_build_object(
 'ok',true,'review_only',true,'as_of',ts,'request_window_days',30,
 'access_projection',(select jsonb_build_object(
 'subjects',count(distinct (s.sujeto_tipo,s.sujeto_id)),
 'stripe_rows',count(*) filter(where s.proveedor='stripe_billing_r118'),
 'manual_rows',count(*) filter(where s.proveedor='kombax_manual_admin'),
 'other_rows',count(*) filter(where s.proveedor is distinct from 'stripe_billing_r118' and s.proveedor is distinct from 'kombax_manual_admin'))
 from public.kombax_suscripciones s where s.sujeto_tipo in('club','perfil_directo') and s.estado in('prueba','activa') and (s.inicia_en is null or s.inicia_en<=ts) and (s.termina_en is null or s.termina_en>ts)),
 'provider_snapshot',(select jsonb_build_object('total',count(*),
 'active',count(*) filter(where s.status='active' and s.period_end>ts),
 'trialing',count(*) filter(where s.status='trialing' and s.period_end>ts and s.trial_end>ts),
 'attention',count(*) filter(where s.status in('past_due','incomplete','unpaid','paused')),
 'ended',count(*) filter(where s.status in('canceled','incomplete_expired')),
 'unknown_or_expired',count(*) filter(where (s.status in('active','trialing') and (s.period_end is null or s.period_end<=ts or (s.status='trialing' and (s.trial_end is null or s.trial_end<=ts)))) or s.status not in('active','trialing','past_due','incomplete','unpaid','paused','canceled','incomplete_expired')),
 'last_sync',max(s.sync_at) filter(where s.sync_at<=ts))
 from kombax_billing.subscriptions s),
 'requests',(select jsonb_build_object(
 'live',count(*) filter(where r.livemode is true),
 'test',count(*) filter(where r.livemode is false),
 'mode_unknown',count(*) filter(where r.livemode is null),
 'live_open',count(*) filter(where r.livemode is true and r.status='pending' and r.expires_at>ts),
 'live_completed',count(*) filter(where r.livemode is true and r.status='completed'),
 'test_open',count(*) filter(where r.livemode is false and r.status='pending' and r.expires_at>ts),
 'test_completed',count(*) filter(where r.livemode is false and r.status='completed'))
 from kombax_billing.requests r where r.created_at>ts-interval '30 days' and r.created_at<=ts),
 'configured_plans',(select jsonb_build_object(
 'live',count(*) filter(where p.livemode is true and p.published and p.tax_ready and p.stripe_price_id is not null and p.amount_minor>0),
 'test',count(*) filter(where p.livemode is false and p.published and p.tax_ready and p.stripe_price_id is not null and p.amount_minor>0))
 from kombax_billing.plans p),
 -- Status/consent snapshots record no settled amount, invoice ledger, refunds or tax evidence.
 'financial_actuals',jsonb_build_object('revenue_minor',null,'invoices_total',null,'collected_minor',null,'reconciled_minor',null,'available',false),
 'subscription_mode_resolved',false,'club_private_finance_included',false
 ) into out;
 if kx_event_publication_private.owner_live() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 return out;
end $f$;
revoke all on function public.app_kx_owner_platform_finance_read_review() from public,anon,authenticated,service_role;
grant execute on function public.app_kx_owner_platform_finance_read_review() to authenticated;
commit;
