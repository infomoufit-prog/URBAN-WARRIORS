-- REVIEW only; additive to core_2027_optional_billing_documents_REVIEW.sql.
-- No fiscal issuance, no payment/receipt mutation. Existing single-concept snapshots remain unchanged.
begin;
-- One-time migration: refuse to overwrite later production function edits.
do $$ begin
 if md5(replace((select prosrc from pg_proc where oid=to_regprocedure('kx_billing_docs_private.preview(uuid,uuid,text,jsonb)')),chr(13),'')) is distinct from '8c914d9345a3000edebf3be96c2765e3' then raise exception 'BILLING_DOC_LINES_SCHEMA_DRIFT';end if;
 if md5(replace((select prosrc from pg_proc where oid=to_regprocedure('public.app_kx_billing_doc_receipt_issue_v1(uuid,uuid,jsonb,boolean)')),chr(13),'')) is distinct from '2e313951df04ea7f71eb38c6b3f5c6b4' then raise exception 'BILLING_DOC_LINES_SCHEMA_DRIFT';end if;
end;$$;
create or replace function kx_billing_docs_private.preview(p_club uuid,p_cuota uuid,p_kind text,p_overrides jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q public.cuotas; p public.pagos; s public.socios; pol jsonb;t jsonb;d jsonb;f kx_finance_private.fiscal;paid numeric; methods text; payment_fingerprint text; rate numeric; b numeric;v numeric; existing uuid; missing jsonb:='[]'; hidden boolean;
 item jsonb; lines jsonb:='[]'; line_concept text; line_total numeric; line_rate numeric; line_base numeric; line_vat numeric; total_lines numeric:=0; common_rate numeric; mixed boolean:=false; has_lines boolean:=false;
begin
 if p_kind is null or p_kind not in ('receipt','invoice') then raise exception 'BILLING_DOC_KIND_INVALID';end if;
 select * into q from public.cuotas where club_id=p_club and id=p_cuota;
 if not found then raise exception 'BILLING_DOC_NOT_FOUND' using errcode='42501';end if;
 select * into s from public.socios where club_id=p_club and id=q.socio_id;
 select * into p from public.pagos where club_id=p_club and cuota_id=q.id and estado_validacion='validado' order by coalesce(validado_en,creado_en) desc,fecha desc,id desc limit 1;
 select coalesce(sum(importe),0),string_agg(distinct metodo,' + ' order by metodo),md5(coalesce(string_agg(jsonb_build_array(id,importe,fecha,metodo,validado_en)::text,'|' order by id),'')) into paid,methods,payment_fingerprint from public.pagos where club_id=p_club and cuota_id=q.id and estado_validacion='validado';
 select id into existing from public.recibos_cuota where club_id=p_club and cuota_id=q.id;
 select * into f from kx_finance_private.fiscal where club_id=p_club;
 pol:=kx_billing_docs_private.policy(p_club,kx_billing_docs_private.category(q.origen,q.categoria_financiera));
 has_lines:=coalesce(p_overrides ? 'lines',false);
 if has_lines then
  if p_kind<>'invoice' then raise exception 'BILLING_DOC_LINES_INVOICE_ONLY';end if;
  if jsonb_typeof(p_overrides) is distinct from 'object' or octet_length(p_overrides::text)>32768 then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
  if exists(select 1 from jsonb_object_keys(p_overrides) as k(key) where k.key<>all(array['name','cif','address','logo','concept','notes','recipient_name','recipient_nif','recipient_address','show_cif','vat_rate','_revision','lines'])) then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
  if jsonb_typeof(p_overrides->'lines') is distinct from 'array' then raise exception 'BILLING_DOC_LINES_INVALID';end if;
  if jsonb_array_length(p_overrides->'lines') not between 1 and 50 then raise exception 'BILLING_DOC_LINES_INVALID';end if;
  b:=0;v:=0;
  for item in select value from jsonb_array_elements(p_overrides->'lines') loop
   if jsonb_typeof(item) is distinct from 'object' then raise exception 'BILLING_DOC_LINES_INVALID';end if;
   if item- 'concept' - 'total' - 'vat_rate' <> '{}'::jsonb or jsonb_typeof(item->'concept') is distinct from 'string' or jsonb_typeof(item->'total') is distinct from 'number' or jsonb_typeof(item->'vat_rate') is distinct from 'number' then raise exception 'BILLING_DOC_LINES_INVALID';end if;
   line_concept:=btrim(item->>'concept');line_total:=(item->>'total')::numeric;line_rate:=(item->>'vat_rate')::numeric;
   if line_concept='' or length(line_concept)>300 or line_total<=0 or line_total>q.importe or line_total<>round(line_total,2) or line_rate<0 or line_rate>100 or line_rate<>round(line_rate,2) then raise exception 'BILLING_DOC_LINES_INVALID';end if;
   line_total:=round(line_total,2);line_rate:=round(line_rate,2);
   line_base:=round(line_total/(1+line_rate/100),2);line_vat:=line_total-line_base;
   total_lines:=total_lines+line_total;b:=b+line_base;v:=v+line_vat;
   if total_lines>q.importe then raise exception 'BILLING_DOC_LINES_TOTAL_MISMATCH';end if;
   if common_rate is null then common_rate:=line_rate;elsif common_rate<>line_rate then mixed:=true;end if;
   lines:=lines||jsonb_build_array(jsonb_build_object('concept',line_concept,'total',line_total,'vat_rate',line_rate,'base',line_base,'vat',line_vat));
  end loop;
  if total_lines is distinct from q.importe then raise exception 'BILLING_DOC_LINES_TOTAL_MISMATCH';end if;
  rate:=case when mixed then null else common_rate end;
 end if;
 t:=coalesce(pol->'template','{}')||kx_billing_docs_private.clean_template(coalesce(p_overrides,'{}')-'lines');
 hidden:=not coalesce((pol->'template'->>'show_cif')::boolean,false) or not coalesce((t->>'show_cif')::boolean,false);
 if not has_lines then
  rate:=(t->>'vat_rate')::numeric;
  if rate is not null then b:=round(q.importe/(1+rate/100),2);v:=q.importe-b;end if;
 end if;
 d:=jsonb_build_object('issuer_name',coalesce(nullif(t->>'name',''),f.legal_name,(select nombre from public.clubes where id=p_club)),
 'cif',case when p_kind='invoice' or not hidden then coalesce(nullif(t->>'cif',''),f.tax_id) else null end,
 'show_cif',p_kind='invoice' or not hidden,'address',coalesce(nullif(t->>'address',''),f.fiscal_address),'logo',t->>'logo',
 'concept',coalesce(nullif(t->>'concept',''),q.concepto),'notes',t->>'notes','recipient_name',case when p_kind='invoice' then coalesce(nullif(t->>'recipient_name',''),trim(concat_ws(' ',s.nombre,s.apellidos))) else trim(concat_ws(' ',s.nombre,s.apellidos)) end,
 'recipient_nif',case when p_kind='invoice' then t->>'recipient_nif' else null end,'recipient_address',case when p_kind='invoice' then t->>'recipient_address' else null end,
 'method',methods,'date',p.fecha,'total',q.importe,'base',b,'vat',v,'vat_rate',rate,'currency','EUR','series',pol->>'series','number',null);
 if has_lines then d:=d||jsonb_build_object('lines',lines);end if;
 if p_kind='invoice' then
  if coalesce(d->>'issuer_name','')='' then missing:=missing||jsonb_build_array('issuer_name');end if;
  if coalesce(d->>'cif','')='' then missing:=missing||jsonb_build_array('cif');end if;
  if coalesce(d->>'address','')='' then missing:=missing||jsonb_build_array('address');end if;
  if coalesce(d->>'recipient_name','')='' then missing:=missing||jsonb_build_array('recipient_name');end if;
  if coalesce(d->>'recipient_nif','')='' then missing:=missing||jsonb_build_array('recipient_nif');end if;
  if coalesce(d->>'recipient_address','')='' then missing:=missing||jsonb_build_array('recipient_address');end if;
  if not has_lines and coalesce(d->>'concept','')='' then missing:=missing||jsonb_build_array('concept');end if;
  if not has_lines and rate is null then missing:=missing||jsonb_build_array('vat_rate');end if;
 end if;
 return jsonb_build_object('kind',p_kind,'receipt_mode',pol->>'receipt_mode','invoice_enabled',pol->'invoice_enabled','existing_receipt_id',existing,'formal_available',false,'document',d,'total',q.importe,'base',b,'vat',v,'missing',missing,
 'can_issue',q.estado='pagada' and q.importe>0 and p.id is not null and paid>=q.importe and (case when p_kind='receipt' then pol->>'receipt_mode'<>'off' and existing is null else (pol->>'invoice_enabled')::boolean and jsonb_array_length(missing)=0 end),
 'revision',md5((pol||jsonb_build_object('document',d,'paid',paid,'payments',payment_fingerprint,'existing',existing,'state',q.estado))::text));
end;$$;
create or replace function public.app_kx_billing_doc_receipt_issue_v1(p_club_id uuid,p_cuota_id uuid,p_overrides jsonb,p_confirm boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.recibos_cuota; d jsonb;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if coalesce(p_overrides ? 'lines',false) then raise exception 'BILLING_DOC_LINES_INVOICE_ONLY';end if;
 if p_confirm is distinct from true then raise exception 'BILLING_DOC_CONFIRM_REQUIRED';end if;
 perform 1 from public.cuotas where club_id=p_club_id and id=p_cuota_id for update;
 if not found then raise exception 'BILLING_DOC_NOT_FOUND' using errcode='42501';end if;
 r:=kx_billing_docs_private.emitir(p_cuota_id,true,p_overrides);
 if r.id is null then raise exception 'BILLING_DOC_NOT_ISSUABLE';end if;
 select document into d from kx_billing_docs_private.snapshots where club_id=p_club_id and receipt_id=r.id;
 return jsonb_build_object('id',r.id,'numero',r.numero,'document',d);
end;$$;

revoke all on function kx_billing_docs_private.preview(uuid,uuid,text,jsonb) from public,anon,authenticated;
revoke all on function public.app_kx_billing_doc_receipt_issue_v1(uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_billing_doc_receipt_issue_v1(uuid,uuid,jsonb,boolean) to authenticated;
commit;
