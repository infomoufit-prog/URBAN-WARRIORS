-- Additive projection for authorized expense reporting; original role/club guard unchanged.
begin;
do $$begin
 if (select md5(trim(prosrc)) from pg_proc where oid='public.app_kx_finance_expenses_v1(uuid,date,date)'::regprocedure) is distinct from '2257d35422af726b399125a76e3c77cc' then raise exception 'FINANCE_REPORT_SCHEMA_DRIFT';end if;
end$$;
create or replace function public.app_kx_finance_expenses_v1(p_club_id uuid,p_from date,p_to date)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare income numeric; recorded numeric; paid numeric; vat_in numeric; rows jsonb;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if p_from is null or p_to is null or p_from>p_to or p_to-p_from>3660 then raise exception 'FINANCE_PERIOD_INVALID'; end if;
 select coalesce(sum(importe),0) into income from public.pagos where club_id=p_club_id and estado_validacion='validado' and fecha between p_from and p_to;
 select coalesce(sum(total) filter(where date between p_from and p_to),0),
 coalesce(sum(total) filter(where paid_date between p_from and p_to),0),
 coalesce(sum(vat) filter(where date between p_from and p_to),0)
 into recorded, paid, vat_in from kx_finance_private.expenses where club_id=p_club_id;
 if (select count(*) from kx_finance_private.expenses where club_id=p_club_id and (date between p_from and p_to or paid_date between p_from and p_to))>5000 then raise exception 'FINANCE_PERIOD_TOO_LARGE'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'date',date,'provider',provider,'provider_tax_id',provider_tax_id,'invoice_number',invoice_number,'concept',concept,'project',project,'base',base,'vat',vat,'total',total,'paid_date',paid_date,'document_id',document_id,'payment_document_id',payment_document_id) order by date desc,id),'[]'::jsonb) into rows
 from kx_finance_private.expenses where club_id=p_club_id and (date between p_from and p_to or paid_date between p_from and p_to);
 return jsonb_build_object('rows',rows,'summary',jsonb_build_object('income_received',income,'expense_recorded',recorded,'expense_paid',paid,'cash_balance',income-paid,'vat_received',vat_in),'from',p_from,'to',p_to,'as_of',current_timestamp);
end;$$;

commit;
