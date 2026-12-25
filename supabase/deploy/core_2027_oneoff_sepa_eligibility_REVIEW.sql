-- No debit RPC. Existing R80 mandates do not prove specific one-off scope.
-- Payer-only eligibility diagnostic; never exposes mandate/provider IDs; no bank/payment action.
begin;
create function public.app_kx_collection_sepa_status_v1(p_club_id uuid,p_id uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare v kx_collection_private.operations;c kombax_payments.connected_accounts;begin
 select * into v from kx_collection_private.operations x where x.id=p_id and x.club_id=p_club_id and kx_collection_private.actor_is_member(x);
 if not found then return jsonb_build_object('eligible',false,'reason','MEMBER_ACCOUNT_REQUIRED');end if;
 if v.state<>'pending' or v.provider_review then return jsonb_build_object('eligible',false,'reason','OPERATION_NOT_PAYABLE');end if;
 select * into c from kombax_payments.connected_accounts where subject_type='club' and subject_id=p_club_id and club_id=p_club_id and status='active' and details_submitted and charges_enabled and payouts_enabled and configuration_compatible;
 if not found then return jsonb_build_object('eligible',false,'reason','CONNECTED_ACCOUNT_NOT_READY');end if;
 if not exists(select 1 from kombax_payments.payment_method_preferences_r80 where subject_type='club' and subject_id=p_club_id and sepa_enabled) or coalesce(c.sepa_debit_payments_status,'inactive')<>'active' then return jsonb_build_object('eligible',false,'reason','SEPA_DISABLED');end if;
 if not exists(select 1 from kombax_payments.sepa_mandates_r80 m join kombax_payments.connected_customers_r80 cu on cu.connected_account_id=m.connected_account_id and cu.payer_user_id=m.payer_user_id and cu.stripe_customer_id=m.stripe_customer_id where m.subject_type='club' and m.subject_id=p_club_id and m.connected_account_id=c.id and m.club_id=p_club_id and m.socio_id=v.member_id and m.payer_user_id=auth.uid() and m.status='active' and m.consented_at is not null and m.revoked_at is null and m.stripe_mandate_id~'^mandate_' and m.stripe_payment_method_id~'^pm_') then return jsonb_build_object('eligible',false,'reason','ACTIVE_PAYER_MANDATE_REQUIRED');end if;
 return jsonb_build_object('eligible',false,'reason','ONEOFF_CONSENT_AND_PROVIDER_VERIFICATION_REQUIRED');
end$$;
revoke all on function public.app_kx_collection_sepa_status_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_collection_sepa_status_v1(uuid,uuid) to authenticated;
commit;
