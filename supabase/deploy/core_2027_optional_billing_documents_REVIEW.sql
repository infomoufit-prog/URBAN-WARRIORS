-- REVIEW only; depends on core_2027_finance_expenses_REVIEW. No backfill or change to payments.
-- Snapshots immutable to clients, but cascade only through existing authorized physical deletion
-- of their source receipt. Decisions and NON-FISCAL invoice drafts also follow physical fee deletion;
-- ordinary archiving or policy changes never delete issued documents.
begin;
create schema if not exists kx_billing_docs_private;
revoke all on schema kx_billing_docs_private from public,anon,authenticated;
create table if not exists kx_billing_docs_private.policies(
 club_id uuid not null references public.clubes(id) on delete cascade, category text not null,
 receipt_mode text not null check(receipt_mode in ('automatic','manual','off')),
 invoice_enabled boolean not null, delivery_mode text not null check(delivery_mode in ('automatic','manual')),
 series text not null check(series ~ '^[A-Za-z0-9]{1,16}$'), template jsonb not null,
 updated_at timestamptz not null default now(), updated_by uuid not null,
 primary key(club_id,category)
);
create table if not exists kx_billing_docs_private.snapshots(
 receipt_id uuid primary key references public.recibos_cuota(id) on delete cascade,
 club_id uuid not null references public.clubes(id) on delete cascade, document jsonb not null,
 created_at timestamptz not null default now()
);
create table if not exists kx_billing_docs_private.invoice_drafts(
 id uuid primary key default gen_random_uuid(), club_id uuid not null references public.clubes(id) on delete cascade,
 cuota_id uuid not null, document jsonb not null, revision text not null, created_by uuid not null,
 created_at timestamptz not null default now(), unique(club_id,cuota_id,revision),
 foreign key(club_id,cuota_id) references public.cuotas(club_id,id) on delete cascade
);
create table if not exists kx_billing_docs_private.receipt_decisions(
 cuota_id uuid primary key, club_id uuid not null references public.clubes(id) on delete cascade,
 mode text not null check(mode in ('automatic','manual','off')),
 captured_at timestamptz not null default now(),
 foreign key(club_id,cuota_id) references public.cuotas(club_id,id) on delete cascade
);
alter table kx_billing_docs_private.receipt_decisions enable row level security;
create or replace function kx_billing_docs_private.receipt_expected(p_cuota_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select coalesce((select mode='automatic' from kx_billing_docs_private.receipt_decisions where cuota_id=p_cuota_id),true)
$$;
alter table kx_billing_docs_private.policies enable row level security;
alter table kx_billing_docs_private.snapshots enable row level security;
alter table kx_billing_docs_private.invoice_drafts enable row level security;
revoke all on all tables in schema kx_billing_docs_private from public,anon,authenticated;
create or replace function kx_billing_docs_private.category(p_origin text,p_category text) returns text
language sql immutable set search_path='' as $$select coalesce(nullif(p_category,''),case when p_origin in ('material','cuota') then p_origin else 'otro' end)$$;
create or replace function kx_billing_docs_private.policy(p_club uuid,p_category text) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('club_id',p_club,'category',coalesce(p_category,'*'),'receipt_mode',coalesce(p.receipt_mode,'automatic'),'invoice_enabled',coalesce(p.invoice_enabled,false),'delivery_mode',coalesce(p.delivery_mode,'automatic'),'series',coalesce(p.series,'UW'),'template',coalesce(p.template,'{}'::jsonb),'configured',p.club_id is not null,'invoice_formal_available',false)
 from (select 1) dummy left join lateral (select * from kx_billing_docs_private.policies where club_id=p_club and category in (coalesce(p_category,'*'),'*') order by (category=coalesce(p_category,'*')) desc limit 1) p on true
$$;
create or replace function kx_billing_docs_private.clean_template(p jsonb) returns jsonb
language plpgsql immutable set search_path='' as $$
declare k text; v text; n numeric; out jsonb:='{}';
begin
 if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>8192 then raise exception 'BILLING_DOC_FIELDS_INVALID'; end if;
 foreach k in array array['name','cif','address','logo','concept','notes','recipient_name','recipient_nif','recipient_address'] loop
  if p ? k then
   if jsonb_typeof(p->k)<>'string' then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
   v:=btrim(p->>k);if length(v)>(case when k='notes' then 1000 else 300 end) then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
   -- No external tracking images. Existing same-origin static paths only.
   if k='logo' and v<>'' and v !~ '^/assets/[A-Za-z0-9/_.-]+$' then raise exception 'BILLING_DOC_LOGO_INVALID';end if;
   if k='logo' and position('..' in v)>0 then raise exception 'BILLING_DOC_LOGO_INVALID';end if;
   out:=out||jsonb_build_object(k,v);
  end if;
 end loop;
 if p ? 'show_cif' then
  if jsonb_typeof(p->'show_cif')<>'boolean' then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
  out:=out||jsonb_build_object('show_cif',(p->>'show_cif')::boolean);
 end if;
 if p ? 'vat_rate' then
  if jsonb_typeof(p->'vat_rate')<>'number' then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
  n:=(p->>'vat_rate')::numeric;if n<0 or n>100 or n<>round(n,2) then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
  out:=out||jsonb_build_object('vat_rate',n);
 end if;
 return out;
end;$$;
create or replace function public.app_kx_billing_doc_policy_v1(p_club_id uuid,p_category text default '*') returns jsonb
language plpgsql stable security definer set search_path='' as $$begin perform kx_finance_private.assert_manager(p_club_id);return kx_billing_docs_private.policy(p_club_id,p_category);end;$$;
create or replace function public.app_kx_billing_doc_policy_save_v1(p_club_id uuid,p_category text,p_policy jsonb,p_confirm boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare t jsonb; s text; r text; d text; i boolean;
begin
 perform kx_finance_private.assert_manager(p_club_id,true);
 if p_confirm is distinct from true or p_category is null or p_category !~ '^(\*|[A-Za-z0-9_-]{1,64})$' or jsonb_typeof(p_policy) is distinct from 'object' then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
 perform pg_advisory_xact_lock(hashtextextended('billing-doc:'||p_club_id::text,0));
 r:=p_policy->>'receipt_mode';d:=p_policy->>'delivery_mode';s:=upper(btrim(p_policy->>'series'));
 if r is null or r not in ('automatic','manual','off') or d is null or d not in ('automatic','manual') or s is null or s !~ '^[A-Z0-9]{1,16}$' or jsonb_typeof(p_policy->'invoice_enabled') is distinct from 'boolean' then raise exception 'BILLING_DOC_FIELDS_INVALID';end if;
 i:=(p_policy->>'invoice_enabled')::boolean;t:=kx_billing_docs_private.clean_template(coalesce(p_policy->'template','{}'));
 -- Do not persist recipient personal data in reusable policy.
 t:=t-'recipient_name'-'recipient_nif'-'recipient_address';
 insert into kx_billing_docs_private.policies(club_id,category,receipt_mode,invoice_enabled,delivery_mode,series,template,updated_by)
 values(p_club_id,p_category,r,i,d,s,t,auth.uid())
 on conflict(club_id,category) do update set receipt_mode=excluded.receipt_mode,invoice_enabled=excluded.invoice_enabled,delivery_mode=excluded.delivery_mode,series=excluded.series,template=excluded.template,updated_at=clock_timestamp(),updated_by=excluded.updated_by;
 insert into kx_finance_private.audit(club_id,actor,action) values(p_club_id,auth.uid(),'billing_document_policy');
 return kx_billing_docs_private.policy(p_club_id,p_category);
end;$$;
create or replace function kx_billing_docs_private.preview(p_club uuid,p_cuota uuid,p_kind text,p_overrides jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare q public.cuotas; p public.pagos; s public.socios; pol jsonb;t jsonb;d jsonb;f kx_finance_private.fiscal;paid numeric; methods text; payment_fingerprint text; rate numeric; b numeric;v numeric; existing uuid; missing jsonb:='[]'; hidden boolean;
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
 t:=coalesce(pol->'template','{}')||kx_billing_docs_private.clean_template(coalesce(p_overrides,'{}'));
 hidden:=not coalesce((pol->'template'->>'show_cif')::boolean,false) or not coalesce((t->>'show_cif')::boolean,false);
 rate:=(t->>'vat_rate')::numeric;
 if rate is not null then b:=round(q.importe/(1+rate/100),2);v:=q.importe-b;end if;
 d:=jsonb_build_object('issuer_name',coalesce(nullif(t->>'name',''),f.legal_name,(select nombre from public.clubes where id=p_club)),
 'cif',case when p_kind='invoice' or not hidden then coalesce(nullif(t->>'cif',''),f.tax_id) else null end,
 'show_cif',p_kind='invoice' or not hidden,'address',coalesce(nullif(t->>'address',''),f.fiscal_address),'logo',t->>'logo',
 'concept',coalesce(nullif(t->>'concept',''),q.concepto),'notes',t->>'notes','recipient_name',case when p_kind='invoice' then coalesce(nullif(t->>'recipient_name',''),trim(concat_ws(' ',s.nombre,s.apellidos))) else trim(concat_ws(' ',s.nombre,s.apellidos)) end,
 'recipient_nif',case when p_kind='invoice' then t->>'recipient_nif' else null end,'recipient_address',case when p_kind='invoice' then t->>'recipient_address' else null end,
 'method',methods,'date',p.fecha,'total',q.importe,'base',b,'vat',v,'vat_rate',rate,'currency','EUR','series',pol->>'series','number',null);
 if p_kind='invoice' then
  if coalesce(d->>'issuer_name','')='' then missing:=missing||jsonb_build_array('issuer_name');end if;
  if coalesce(d->>'cif','')='' then missing:=missing||jsonb_build_array('cif');end if;
  if coalesce(d->>'address','')='' then missing:=missing||jsonb_build_array('address');end if;
  if coalesce(d->>'recipient_name','')='' then missing:=missing||jsonb_build_array('recipient_name');end if;
  if coalesce(d->>'recipient_nif','')='' then missing:=missing||jsonb_build_array('recipient_nif');end if;
  if coalesce(d->>'recipient_address','')='' then missing:=missing||jsonb_build_array('recipient_address');end if;
  if coalesce(d->>'concept','')='' then missing:=missing||jsonb_build_array('concept');end if;
  if rate is null then missing:=missing||jsonb_build_array('vat_rate');end if;
 end if;
 return jsonb_build_object('kind',p_kind,'receipt_mode',pol->>'receipt_mode','invoice_enabled',pol->'invoice_enabled','existing_receipt_id',existing,'formal_available',false,'document',d,'total',q.importe,'base',b,'vat',v,'missing',missing,
 'can_issue',q.estado='pagada' and q.importe>0 and p.id is not null and paid>=q.importe and (case when p_kind='receipt' then pol->>'receipt_mode'<>'off' and existing is null else (pol->>'invoice_enabled')::boolean and jsonb_array_length(missing)=0 end),
 'revision',md5((pol||jsonb_build_object('document',d,'paid',paid,'payments',payment_fingerprint,'existing',existing,'state',q.estado))::text));
end;$$;
create or replace function public.app_kx_billing_doc_preview_v1(p_club_id uuid,p_cuota_id uuid,p_kind text,p_overrides jsonb default '{}') returns jsonb
language plpgsql stable security definer set search_path='' as $$begin perform kx_finance_private.assert_manager(p_club_id);return kx_billing_docs_private.preview(p_club_id,p_cuota_id,p_kind,p_overrides);end;$$;
create or replace function kx_billing_docs_private.emitir(p_cuota_id uuid,p_manual boolean,p_overrides jsonb)
returns public.recibos_cuota
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fee public.cuotas;
  v_payment public.pagos;
  v_member public.socios;
  v_receipt public.recibos_cuota;
  v_year integer;
  v_seq integer;
  v_number text;
  v_activity text;
  v_payer text;
  v_tutor text;
  v_staff boolean;
  v_destinatario uuid;
  pol jsonb; prv jsonb; doc jsonb;
begin
  select * into v_fee from public.cuotas where id=p_cuota_id for update;
  if v_fee.id is null then raise exception 'RECIBO_CUOTA_NO_ENCONTRADA'; end if;
  if v_fee.estado <> 'pagada' then raise exception 'RECIBO_CUOTA_NO_PAGADA'; end if;

  select * into v_receipt from public.recibos_cuota where club_id=v_fee.club_id and cuota_id=v_fee.id;
  if v_receipt.id is not null then return v_receipt; end if;

  select * into v_member from public.socios where club_id=v_fee.club_id and id=v_fee.socio_id;
  if v_member.id is null then raise exception 'RECIBO_SOCIO_NO_ENCONTRADO'; end if;

  select p.* into v_payment
  from public.pagos p
  where p.club_id=v_fee.club_id and p.cuota_id=v_fee.id and p.estado_validacion='validado'
  order by coalesce(p.validado_en,p.creado_en) desc, p.fecha desc, p.id desc
  limit 1;

  perform pg_advisory_xact_lock(hashtextextended('billing-doc:'||v_fee.club_id::text,0));
  pol:=kx_billing_docs_private.policy(v_fee.club_id,kx_billing_docs_private.category(v_fee.origen,v_fee.categoria_financiera));
  if not p_manual then
    insert into kx_billing_docs_private.receipt_decisions(cuota_id,club_id,mode) values(v_fee.id,v_fee.club_id,pol->>'receipt_mode') on conflict(cuota_id) do nothing;
    if not kx_billing_docs_private.receipt_expected(v_fee.id) then return null;end if;
  end if;
  if pol->>'receipt_mode'='off' or (not p_manual and pol->>'receipt_mode'<>'automatic') then return null;end if;
  if (pol->>'configured')::boolean or p_manual then
    prv:=kx_billing_docs_private.preview(v_fee.club_id,v_fee.id,'receipt',p_overrides);
    if not coalesce((prv->>'can_issue')::boolean,false) then
      if p_manual then raise exception 'BILLING_DOC_NOT_ISSUABLE';else return null;end if;
    end if;
    if p_manual and (p_overrides->>'_revision') is distinct from prv->>'revision' then raise exception 'BILLING_DOC_PREVIEW_STALE';end if;
    doc:=prv->'document';
  end if;

  -- Actividad: disciplina de la tarifa cuando existe; si no, resumen de matrículas activas.
  select d.nombre into v_activity
  from public.tarifas t
  join public.disciplinas d on d.club_id=t.club_id and d.id=t.disciplina_id
  where t.club_id=v_fee.club_id and t.id=v_fee.tarifa_id
  limit 1;

  if coalesce(v_activity,'')='' then
    select string_agg(x.nombre, ' + ' order by x.nombre) into v_activity
    from (
      select distinct d.nombre
      from public.socio_disciplinas sd
      join public.disciplinas d on d.club_id=sd.club_id and d.id=sd.disciplina_id
      where sd.club_id=v_fee.club_id and sd.socio_id=v_fee.socio_id and sd.activa
    ) x;
  end if;
  v_activity := coalesce(nullif(v_activity,''), nullif(v_fee.concepto,''), 'Cuota de socio');

  -- Pagador: si quien comunicó el pago es el propio socio/tutor, usar su nombre.
  -- Si lo registró personal del club, usar tutor principal cuando exista; en adulto, el socio.
  v_payer := null;
  if v_payment.comunicado_por is not null then
    select exists(
      select 1 from public.miembros_club mc
      where mc.club_id=v_fee.club_id and mc.perfil_id=v_payment.comunicado_por and mc.activo
        and mc.rol in ('direccion','economia','secretaria','monitor','comunicacion')
    ) into v_staff;
    if not coalesce(v_staff,false) then
      select trim(concat_ws(' ',p.nombre,p.apellidos)) into v_payer
      from public.perfiles p where p.id=v_payment.comunicado_por;
    end if;
  end if;

  select trim(concat_ws(' ',p.nombre,p.apellidos)) into v_tutor
  from public.tutores_socios ts
  join public.perfiles p on p.id=ts.tutor_perfil_id
  where ts.club_id=v_fee.club_id and ts.socio_id=v_fee.socio_id
  order by ts.contacto_principal desc, ts.id
  limit 1;

  v_payer := coalesce(nullif(v_payer,''), nullif(v_tutor,''), trim(concat_ws(' ',v_member.nombre,v_member.apellidos)));
  v_year := extract(year from coalesce(v_payment.fecha,current_date))::integer;

  insert into public.recibos_contadores(club_id,anio,ultimo)
  values(v_fee.club_id,v_year,1)
  on conflict(club_id,anio) do update
    set ultimo=public.recibos_contadores.ultimo+1, actualizado_en=now()
  returning ultimo into v_seq;

  v_number := (pol->>'series')||'-'||v_year::text||'-'||lpad(v_seq::text,6,'0');

  insert into public.recibos_cuota(
    club_id,cuota_id,socio_id,pago_id,anio,secuencia,numero,socio_nombre,pagado_por,
    actividad,periodo,importe,fecha_pago,metodo,creado_por
  ) values (
    v_fee.club_id,v_fee.id,v_fee.socio_id,v_payment.id,v_year,v_seq,v_number,
    trim(concat_ws(' ',v_member.nombre,v_member.apellidos)),v_payer,v_activity,v_fee.periodo,
    v_fee.importe,coalesce(v_payment.fecha,current_date),v_payment.metodo,v_payment.validado_por
  ) returning * into v_receipt;

  if doc is not null then
    insert into kx_billing_docs_private.snapshots(receipt_id,club_id,document)
      values(v_receipt.id,v_fee.club_id,doc||jsonb_build_object('number',v_number));
  end if;
  select coalesce(v_member.perfil_id,ts.tutor_perfil_id) into v_destinatario
  from public.socios s
  left join lateral (
    select t.tutor_perfil_id from public.tutores_socios t
    where t.club_id=s.club_id and t.socio_id=s.id
    order by t.contacto_principal desc,t.id limit 1
  ) ts on true
  where s.club_id=v_fee.club_id and s.id=v_fee.socio_id;

  if v_destinatario is not null and pol->>'delivery_mode'='automatic' then
    insert into public.notificaciones(club_id,perfil_id,clave,tipo,titulo,cuerpo,ruta,datos)
    values(
      v_fee.club_id,v_destinatario,'recibo-'||v_fee.id::text,'cuota','Pago validado · recibo disponible',
      v_receipt.socio_nombre||': '||v_receipt.numero||' ya está disponible.','fees',
      jsonb_build_object('recibo_id',v_receipt.id,'cuota_id',v_fee.id,'numero',v_receipt.numero)
    )
    on conflict (club_id,perfil_id,clave) where clave is not null and perfil_id is not null do nothing;
  end if;

  return v_receipt;
end;
$$;

create or replace function public.emitir_recibo_cuota(p_cuota_id uuid) returns public.recibos_cuota
language sql security definer set search_path='' as $$select kx_billing_docs_private.emitir(p_cuota_id,false,'{}')$$;
revoke all on function public.emitir_recibo_cuota(uuid) from public,anon,authenticated;
create or replace function public.app_kx_billing_doc_receipt_issue_v1(p_club_id uuid,p_cuota_id uuid,p_overrides jsonb,p_confirm boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r public.recibos_cuota; d jsonb;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if p_confirm is distinct from true then raise exception 'BILLING_DOC_CONFIRM_REQUIRED';end if;
 perform 1 from public.cuotas where club_id=p_club_id and id=p_cuota_id for update;
 if not found then raise exception 'BILLING_DOC_NOT_FOUND' using errcode='42501';end if;
 r:=kx_billing_docs_private.emitir(p_cuota_id,true,p_overrides);
 if r.id is null then raise exception 'BILLING_DOC_NOT_ISSUABLE';end if;
 select document into d from kx_billing_docs_private.snapshots where club_id=p_club_id and receipt_id=r.id;
 return jsonb_build_object('id',r.id,'numero',r.numero,'document',d);
end;$$;
create or replace function public.app_kx_billing_doc_invoice_draft_v1(p_club_id uuid,p_cuota_id uuid,p_overrides jsonb,p_confirm boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare prv jsonb; v_id uuid; d jsonb;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if p_confirm is distinct from true then raise exception 'BILLING_DOC_CONFIRM_REQUIRED';end if;
 perform 1 from public.cuotas where club_id=p_club_id and id=p_cuota_id for update;
 if not found then raise exception 'BILLING_DOC_NOT_FOUND' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('billing-doc:'||p_club_id::text,0));
 prv:=kx_billing_docs_private.preview(p_club_id,p_cuota_id,'invoice',p_overrides);
 if not coalesce((prv->>'can_issue')::boolean,false) then raise exception 'BILLING_DOC_NOT_ISSUABLE';end if;
 if (p_overrides->>'_revision') is distinct from prv->>'revision' then raise exception 'BILLING_DOC_PREVIEW_STALE';end if;
 d:=(prv->'document')||jsonb_build_object('formal_available',false,'status','draft');
 insert into kx_billing_docs_private.invoice_drafts(club_id,cuota_id,document,revision,created_by) values(p_club_id,p_cuota_id,d,prv->>'revision',auth.uid()) on conflict(club_id,cuota_id,revision) do nothing returning id into v_id;
 if v_id is null then select id into v_id from kx_billing_docs_private.invoice_drafts where club_id=p_club_id and cuota_id=p_cuota_id and revision=prv->>'revision';end if;
 return jsonb_build_object('id',v_id,'document',d,'status','draft');
end;$$;
create or replace function public.app_kx_billing_doc_receipt_snapshot_v1(p_club_id uuid,p_receipt_id uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.recibos_cuota; d jsonb;
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not coalesce(u.is_anonymous,false)) then raise exception 'BILLING_DOC_FORBIDDEN' using errcode='42501';end if;
 select * into r from public.recibos_cuota where club_id=p_club_id and id=p_receipt_id;
 if not found or not (
    exists(select 1 from public.miembros_club m where m.club_id=p_club_id and m.perfil_id=auth.uid() and m.activo and m.rol in ('direccion','economia','secretaria'))
    or exists(select 1 from public.socios s where s.club_id=p_club_id and s.id=r.socio_id and (s.perfil_id=auth.uid() or exists(select 1 from public.tutores_socios t where t.club_id=s.club_id and t.socio_id=s.id and t.tutor_perfil_id=auth.uid())))
 ) then raise exception 'BILLING_DOC_FORBIDDEN' using errcode='42501';end if;
 select document into d from kx_billing_docs_private.snapshots where club_id=p_club_id and receipt_id=p_receipt_id;
 return d;
end;$$;
revoke all on all functions in schema kx_billing_docs_private from public,anon,authenticated;
revoke all on function public.app_kx_billing_doc_policy_v1(uuid,text),public.app_kx_billing_doc_policy_save_v1(uuid,text,jsonb,boolean),public.app_kx_billing_doc_preview_v1(uuid,uuid,text,jsonb),public.app_kx_billing_doc_receipt_issue_v1(uuid,uuid,jsonb,boolean),public.app_kx_billing_doc_invoice_draft_v1(uuid,uuid,jsonb,boolean),public.app_kx_billing_doc_receipt_snapshot_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_billing_doc_policy_v1(uuid,text),public.app_kx_billing_doc_policy_save_v1(uuid,text,jsonb,boolean),public.app_kx_billing_doc_preview_v1(uuid,uuid,text,jsonb),public.app_kx_billing_doc_receipt_issue_v1(uuid,uuid,jsonb,boolean),public.app_kx_billing_doc_invoice_draft_v1(uuid,uuid,jsonb,boolean),public.app_kx_billing_doc_receipt_snapshot_v1(uuid,uuid) to authenticated;
commit;
