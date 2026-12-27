-- REVIEW 20232: distinguish optional informational receipt, formal invoice and accounting record.
-- No data deletion, no receipt or amount changes to existing rows. Internal expenses are
-- actual paid disbursements, not fiscal records or claims of tax deductibility.
begin;
-- Apply only to the independently inspected production definition. Never overwrite drift.
do $$
declare target regprocedure:='public.app_kx_collection_create_v1(uuid,uuid,uuid,text,text,integer,text,date,date,text,text,uuid)'::regprocedure;
 original_body text; original_def text; original_acl aclitem[]; original_config text[]; original_owner oid;
 old_check text:='p_receipt_mode not in(''auto'',''manual'')'; new_check text:='p_receipt_mode not in(''auto'',''manual'',''none'')'; next_body text;
begin
 select prosrc,pg_get_functiondef(oid),proacl,proconfig,proowner into strict original_body,original_def,original_acl,original_config,original_owner from pg_proc where oid=target;
 if md5(trim(original_body))<>'c603c1ad067cd021fae71cb2e4d05259' or
 (length(original_body)-length(replace(original_body,old_check,'')))/length(old_check)<>1 then raise exception 'COLLECTION_CREATE_SCHEMA_DRIFT';end if;
 next_body:=replace(original_body,old_check,new_check);
 execute replace(original_def,original_body,next_body);
 if (select prosrc from pg_proc where oid=target) is distinct from next_body or (select proacl from pg_proc where oid=target) is distinct from original_acl or (select proconfig from pg_proc where oid=target) is distinct from original_config or (select proowner from pg_proc where oid=target) is distinct from original_owner then raise exception 'COLLECTION_CREATE_VERIFY_FAILED';end if;
end $$;
alter table kx_collection_private.operations drop constraint operations_receipt_mode_check;
alter table kx_collection_private.operations add constraint operations_receipt_mode_check check(receipt_mode in('auto','manual','none'));
-- Existing settlement, provider and explicit-receipt flows remain unchanged. Only auto emits automatically.
alter table kx_finance_private.expenses add column document_kind text not null default 'invoice';
alter table kx_finance_private.expenses add column internal_reason text;
alter table kx_finance_private.expenses add column internal_request_id uuid;
alter table kx_finance_private.expenses alter column document_id drop not null;
alter table kx_finance_private.expenses alter column provider_tax_id drop not null;
alter table kx_finance_private.expenses alter column invoice_number drop not null;
alter table kx_finance_private.expenses add constraint expenses_document_kind_20232 check(
(document_kind='invoice' and document_id is not null and provider_tax_id is not null and invoice_number is not null and internal_reason is null and internal_request_id is null)
or (document_kind='internal' and document_id is null and provider_tax_id is null and invoice_number is null
and internal_reason is not null and length(trim(internal_reason)) between 10 and 500 and internal_request_id is not null
and vat=0 and paid_date is not null and paid_date=date));
create unique index kx_expenses_internal_request_20232 on kx_finance_private.expenses(club_id,internal_request_id);
create or replace function public.app_kx_finance_internal_expense_v1(p_club_id uuid,p_request_id uuid,p_payload jsonb,p_confirm boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare d date; a numeric; person text; concept text; project text; why text; doc uuid; e kx_finance_private.expenses; eid uuid;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if p_confirm is distinct from true or p_request_id is null or jsonb_typeof(p_payload) is distinct from 'object' or octet_length(p_payload::text)>8192
  or exists(select 1 from jsonb_object_keys(p_payload) k where k not in('date','amount','provider','concept','project','reason','payment_document_id')) then raise exception 'FINANCE_INTERNAL_INVALID';end if;
 d:=(p_payload->>'date')::date; a:=(p_payload->>'amount')::numeric;
 person:=trim(p_payload->>'provider');concept:=trim(p_payload->>'concept');project:=lower(trim(coalesce(p_payload->>'project','')));why:=trim(p_payload->>'reason');
 doc:=nullif(p_payload->>'payment_document_id','')::uuid;
 if d is null or not isfinite(d) or d>current_date or a is null or a::text in ('NaN','Infinity','-Infinity') or a<=0 or a>999999999999.99 or a<>round(a,2)
  or coalesce(length(person),0) not between 1 and 180 or coalesce(length(concept),0) not between 1 and 300 or length(project)>100 or coalesce(length(why),0) not between 10 and 500 then raise exception 'FINANCE_INTERNAL_INVALID';end if;
 -- Same request has one immutable result, including across simultaneous browser retries.
 perform pg_advisory_xact_lock(hashtextextended('internal-expense:'||p_club_id::text||':'||p_request_id::text,0));
 select * into e from kx_finance_private.expenses where club_id=p_club_id and internal_request_id=p_request_id;
 if found then
  if row(e.date,e.base,e.provider,e.concept,e.project,e.internal_reason,e.payment_document_id,e.created_by) is distinct from row(d,a,person,concept,project,why,doc,auth.uid()) then raise exception 'FINANCE_INTERNAL_REQUEST_CONFLICT';end if;
  return e.id;
 end if;
 if doc is not null then
  perform 1 from kx_entity_docs_private.documents where id=doc and club_id=p_club_id and estado='vigente' and category in ('gastos','facturas') for update;
  if not found then raise exception 'FINANCE_DOCUMENT_FORBIDDEN' using errcode='42501';end if;
  if exists(select 1 from kx_finance_private.expenses where club_id=p_club_id and (document_id=doc or payment_document_id=doc)) then raise exception 'FINANCE_DOCUMENT_ALREADY_USED';end if;
 end if;
 insert into kx_finance_private.expenses(club_id,date,provider,provider_tax_id,invoice_number,concept,project,base,vat,paid_date,document_id,payment_document_id,created_by,document_kind,internal_reason,internal_request_id)
 values(p_club_id,d,person,null,null,concept,project,a,0,d,null,doc,auth.uid(),'internal',why,p_request_id) returning id into eid;
 insert into kx_finance_private.audit(club_id,actor,action,subject) values(p_club_id,auth.uid(),'internal_expense_paid_recorded',eid);
 return eid;
end $$;
-- Preserve exact canonical expense/report totals and enrich only existing authorized rows.
create or replace function public.app_kx_finance_expenses_flex_v1(p_club_id uuid,p_from date,p_to date) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare raw jsonb; projected jsonb; n int; amt numeric;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 raw:=public.app_kx_finance_expenses_v1(p_club_id,p_from,p_to);
 select coalesce(jsonb_agg(r.value||jsonb_build_object('document_kind',e.document_kind,'internal_reason',e.internal_reason) order by r.ordinality),'[]'::jsonb) into projected
 from jsonb_array_elements(raw->'rows') with ordinality r(value,ordinality)
 join kx_finance_private.expenses e on e.id=(r.value->>'id')::uuid and e.club_id=p_club_id;
 select count(*),coalesce(sum(total),0) into n,amt from kx_finance_private.expenses where club_id=p_club_id and document_kind='internal' and paid_date between p_from and p_to;
 return raw||jsonb_build_object('rows',projected,'summary',(raw->'summary')||jsonb_build_object('internal_paid_count',n,'internal_paid_amount',amt));
end $$;
revoke all on function public.app_kx_finance_internal_expense_v1(uuid,uuid,jsonb,boolean),public.app_kx_finance_expenses_flex_v1(uuid,date,date) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_finance_internal_expense_v1(uuid,uuid,jsonb,boolean),public.app_kx_finance_expenses_flex_v1(uuid,date,date) to authenticated;
commit;
