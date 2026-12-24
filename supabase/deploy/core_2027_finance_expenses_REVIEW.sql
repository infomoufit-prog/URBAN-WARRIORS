-- Apply only after core entity document archive has been reviewed/applied.
begin;
create schema if not exists kx_finance_private;
revoke all on schema kx_finance_private from public, anon, authenticated;
create table if not exists kx_finance_private.expenses (
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubes(id) on delete restrict,
 date date not null, provider text not null check(length(provider) between 1 and 180),
 provider_tax_id text not null check(length(provider_tax_id) between 1 and 40),
 invoice_number text not null check(length(invoice_number) between 1 and 100),
 concept text not null check(length(concept) between 1 and 300),
 project text not null default '' check(length(project)<=100),
 base numeric(14,2) not null check(base>=0),
 vat numeric(14,2) not null check(vat>=0),
 total numeric(15,2) generated always as (base+vat) stored,
 paid_date date,
 document_id uuid not null references kx_entity_docs_private.documents(id) on delete restrict,
 payment_document_id uuid references kx_entity_docs_private.documents(id) on delete restrict,
 created_by uuid not null,
 created_at timestamptz not null default now(),
 check(base+vat>0),
 check(paid_date is null or paid_date>=date),
 check(payment_document_id is null or payment_document_id<>document_id),
 unique(club_id,document_id)
);
create unique index if not exists kx_expenses_invoice_unique on kx_finance_private.expenses(club_id,lower(provider_tax_id),lower(invoice_number));
create unique index if not exists kx_expenses_payment_document_unique on kx_finance_private.expenses(club_id,payment_document_id) where payment_document_id is not null;
create index if not exists kx_expenses_date on kx_finance_private.expenses(club_id,date);
create index if not exists kx_expenses_paid_date on kx_finance_private.expenses(club_id,paid_date);
create table if not exists kx_finance_private.fiscal (
 club_id uuid primary key references public.clubes(id) on delete restrict,
 legal_name text not null, tax_id text not null, fiscal_address text not null,
 representative text not null default '', iban text not null default '', vat_regime text not null default '',
 updated_at timestamptz not null default now(), updated_by uuid not null
);
create table if not exists kx_finance_private.budgets (
 club_id uuid not null references public.clubes(id) on delete restrict,
 year integer not null check(year between 2000 and 2200),
 project text not null check(length(project)<=100),
 amount numeric(14,2) not null check(amount>=0),
 updated_by uuid not null, updated_at timestamptz not null default now(), primary key(club_id,year,project)
);
create table if not exists kx_finance_private.audit (
 id uuid primary key default gen_random_uuid(), club_id uuid not null, actor uuid not null,
 action text not null, subject uuid, happened_at timestamptz not null default now()
);
alter table kx_finance_private.expenses enable row level security;
alter table kx_finance_private.fiscal enable row level security;
alter table kx_finance_private.budgets enable row level security;
alter table kx_finance_private.audit enable row level security;
revoke all on all tables in schema kx_finance_private from public,anon,authenticated;
create or replace function kx_finance_private.assert_manager(p_club_id uuid,p_direction boolean default false)
returns void language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not coalesce(u.is_anonymous,false))
 or not exists(select 1 from public.clubes c where c.id=p_club_id and c.activo)
 or not exists(select 1 from public.miembros_club m where m.club_id=p_club_id and m.perfil_id=auth.uid() and m.activo
 and (m.rol='direccion' or (not p_direction and m.rol='economia'))) then
 raise exception 'FINANCE_ENTITY_FORBIDDEN' using errcode='42501'; end if;
end;$$;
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
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'date',date,'provider',provider,'invoice_number',invoice_number,'concept',concept,'project',project,'base',base,'vat',vat,'total',total,'paid_date',paid_date,'document_id',document_id,'payment_document_id',payment_document_id) order by date desc,id),'[]'::jsonb) into rows
 from kx_finance_private.expenses where club_id=p_club_id and (date between p_from and p_to or paid_date between p_from and p_to);
 return jsonb_build_object('rows',rows,'summary',jsonb_build_object('income_received',income,'expense_recorded',recorded,'expense_paid',paid,'cash_balance',income-paid,'vat_received',vat_in),'from',p_from,'to',p_to,'as_of',current_timestamp);
end;$$;
create or replace function public.app_kx_finance_expense_create_v1(p_club_id uuid,p_payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; doc uuid; proof uuid; d date; pd date; b numeric; v numeric;
begin
 perform kx_finance_private.assert_manager(p_club_id);
 doc:=(p_payload->>'document_id')::uuid; proof:=nullif(p_payload->>'payment_document_id','')::uuid;
 d:=(p_payload->>'date')::date; pd:=nullif(p_payload->>'paid_date','')::date;
 b:=(p_payload->>'base')::numeric;v:=(p_payload->>'vat')::numeric;
 if d is null or d>current_date or pd>current_date or b is null or v is null or b::text in ('NaN','Infinity','-Infinity') or v::text in ('NaN','Infinity','-Infinity') or b<>round(b,2) or v<>round(v,2) or (pd is not null and proof is null) or (proof is not null and pd is null) then raise exception 'FINANCE_EXPENSE_INVALID';end if;
 perform 1 from kx_entity_docs_private.documents where id=doc and club_id=p_club_id and estado='vigente' and category in ('facturas','gastos') for update;
 if not found then raise exception 'FINANCE_DOCUMENT_FORBIDDEN' using errcode='42501';end if;
 if exists(select 1 from kx_finance_private.expenses where club_id=p_club_id and payment_document_id=doc) then raise exception 'FINANCE_DOCUMENT_ALREADY_USED';end if;
 if proof is not null then
 perform 1 from kx_entity_docs_private.documents where id=proof and club_id=p_club_id and estado='vigente' and category in ('facturas','gastos') for update;
 if not found then raise exception 'FINANCE_DOCUMENT_FORBIDDEN' using errcode='42501';end if;
 if exists(select 1 from kx_finance_private.expenses where club_id=p_club_id and document_id=proof) then raise exception 'FINANCE_DOCUMENT_ALREADY_USED';end if;end if;
 insert into kx_finance_private.expenses(club_id,date,provider,provider_tax_id,invoice_number,concept,project,base,vat,paid_date,document_id,payment_document_id,created_by)
 values(p_club_id,d,btrim(p_payload->>'provider'),upper(btrim(p_payload->>'provider_tax_id')),btrim(p_payload->>'invoice_number'),btrim(p_payload->>'concept'),lower(btrim(coalesce(p_payload->>'project',''))),b,v,pd,doc,proof,auth.uid()) returning id into v_id;
 insert into kx_finance_private.audit(club_id,actor,action,subject) values(p_club_id,auth.uid(),'expense_created',v_id);return v_id;
end;$$;
create or replace function public.app_kx_finance_expense_paid_v1(p_club_id uuid,p_expense_id uuid,p_paid_date date,p_document_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if p_paid_date is null or p_paid_date>current_date then raise exception 'FINANCE_EXPENSE_INVALID';end if;
 perform 1 from kx_entity_docs_private.documents where id=p_document_id and club_id=p_club_id and estado='vigente' and category in ('facturas','gastos') for update;
 if not found then raise exception 'FINANCE_DOCUMENT_FORBIDDEN' using errcode='42501';end if;
 if exists(select 1 from kx_finance_private.expenses where club_id=p_club_id and document_id=p_document_id) then raise exception 'FINANCE_DOCUMENT_ALREADY_USED';end if;
 update kx_finance_private.expenses set paid_date=p_paid_date,payment_document_id=p_document_id where id=p_expense_id and club_id=p_club_id and paid_date is null and date<=p_paid_date;
 if not found then raise exception 'FINANCE_EXPENSE_NOT_PENDING';end if;
 insert into kx_finance_private.audit(club_id,actor,action,subject) values(p_club_id,auth.uid(),'expense_payment_recorded',p_expense_id);
end;$$;
create or replace function public.app_kx_finance_fiscal_v1(p_club_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform kx_finance_private.assert_manager(p_club_id,true);
 select to_jsonb(f)-'updated_by'-'club_id' into result from kx_finance_private.fiscal f where club_id=p_club_id;
 return coalesce(result,'{}'::jsonb);
end;$$;
create or replace function public.app_kx_finance_fiscal_save_v1(p_club_id uuid,p_payload jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare iban_clean text:=upper(regexp_replace(coalesce(p_payload->>'iban',''),'\s','','g'));
begin
 perform kx_finance_private.assert_manager(p_club_id,true);
 if length(coalesce(btrim(p_payload->>'legal_name'),'')) not between 1 and 180 or length(coalesce(btrim(p_payload->>'tax_id'),'')) not between 1 and 40 or length(coalesce(btrim(p_payload->>'fiscal_address'),'')) not between 1 and 300 or length(coalesce(p_payload->>'representative',''))>180 or length(coalesce(p_payload->>'vat_regime',''))>180 or (iban_clean<>'' and iban_clean!~'^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$') then raise exception 'FINANCE_FISCAL_INVALID';end if;
 insert into kx_finance_private.fiscal(club_id,legal_name,tax_id,fiscal_address,representative,iban,vat_regime,updated_by)
 values(p_club_id,btrim(p_payload->>'legal_name'),upper(btrim(p_payload->>'tax_id')),btrim(p_payload->>'fiscal_address'),coalesce(btrim(p_payload->>'representative'),''),iban_clean,coalesce(btrim(p_payload->>'vat_regime'),''),auth.uid())
 on conflict(club_id) do update set legal_name=excluded.legal_name,tax_id=excluded.tax_id,fiscal_address=excluded.fiscal_address,representative=excluded.representative,iban=excluded.iban,vat_regime=excluded.vat_regime,updated_by=excluded.updated_by,updated_at=now();
 insert into kx_finance_private.audit(club_id,actor,action,subject) values(p_club_id,auth.uid(),'fiscal_updated',p_club_id);
end;$$;
create or replace function public.app_kx_finance_budget_v1(p_club_id uuid,p_year integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 perform kx_finance_private.assert_manager(p_club_id);
 if p_year is null or p_year not between 2000 and 2200 then raise exception 'FINANCE_PERIOD_INVALID'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('project',project,'budget',amount,'executed',coalesce(executed,0),'remaining',case when amount is not null then amount-coalesce(executed,0) end) order by project)
 from (select coalesce(b.project,e.project) project,b.amount,e.executed from
 (select project,amount from kx_finance_private.budgets where club_id=p_club_id and year=p_year)b
 full join (select project,sum(total) executed from kx_finance_private.expenses where club_id=p_club_id and date>=make_date(p_year,1,1) and date<make_date(p_year+1,1,1) group by project)e on e.project=b.project)x),'[]'::jsonb);
end;$$;
create or replace function public.app_kx_finance_budget_save_v1(p_club_id uuid,p_year integer,p_project text,p_amount numeric)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform kx_finance_private.assert_manager(p_club_id,true);
 if p_amount is null or p_amount::text in ('NaN','Infinity','-Infinity') or p_amount<0 or p_amount<>round(p_amount,2) or p_year is null or p_year not between 2000 and 2200 then raise exception 'FINANCE_BUDGET_INVALID'; end if;
 insert into kx_finance_private.budgets(club_id,year,project,amount,updated_by) values(p_club_id,p_year,lower(btrim(coalesce(p_project,''))),p_amount,auth.uid())
 on conflict(club_id,year,project) do update set amount=excluded.amount,updated_by=excluded.updated_by,updated_at=now();
 insert into kx_finance_private.audit(club_id,actor,action,subject) values(p_club_id,auth.uid(),'budget_updated',p_club_id);
end;$$;
revoke all on function public.app_kx_finance_budget_v1(uuid,integer),public.app_kx_finance_budget_save_v1(uuid,integer,text,numeric) from public,anon;
grant execute on function public.app_kx_finance_budget_v1(uuid,integer),public.app_kx_finance_budget_save_v1(uuid,integer,text,numeric) to authenticated;
revoke all on function kx_finance_private.assert_manager(uuid,boolean) from public,anon,authenticated;
revoke all on function public.app_kx_finance_expenses_v1(uuid,date,date),public.app_kx_finance_expense_create_v1(uuid,jsonb),public.app_kx_finance_expense_paid_v1(uuid,uuid,date,uuid),public.app_kx_finance_fiscal_v1(uuid),public.app_kx_finance_fiscal_save_v1(uuid,jsonb) from public,anon;
grant execute on function public.app_kx_finance_expenses_v1(uuid,date,date),public.app_kx_finance_expense_create_v1(uuid,jsonb),public.app_kx_finance_expense_paid_v1(uuid,uuid,date,uuid),public.app_kx_finance_fiscal_v1(uuid),public.app_kx_finance_fiscal_save_v1(uuid,jsonb) to authenticated;
commit;
