-- Informational documents from administrative income records ONLY. No payment, tax invoice or delivery.
-- Exact owner and own source records only; ownership transfer does not transfer documents or templates.
-- Existing authorized physical deletion of source profile/operation cascades non-fiscal documents; normal cancellation preserves history.
begin;
create schema if not exists kx_profile_receipts_private;
revoke all on schema kx_profile_receipts_private from public,anon,authenticated;
create table if not exists kx_profile_receipts_private.policies(
 profile_id uuid references public.perfiles_kombax_directos(id) on delete cascade, category text not null check(length(category)<=80),
 enabled boolean not null, series text not null check(series ~ '^[A-Z0-9]{1,16}$'),
 issuer text not null check(length(issuer) between 1 and 180), cif text not null check(length(cif)<=50),
 show_cif boolean not null, address text not null check(length(address)<=500), notes text not null check(length(notes)<=1000),
 revision uuid not null default gen_random_uuid(), actor uuid not null, updated_at timestamptz not null default now(), primary key(profile_id,category)
);
create table if not exists kx_profile_receipts_private.receipts(
 id uuid primary key default gen_random_uuid(), profile_id uuid not null references public.perfiles_kombax_directos(id) on delete cascade,
 operation_id uuid not null unique references public.kombax_profile_operations_r120(id) on delete cascade,
 year integer not null, seq bigint not null check(seq>0), number text not null,
 document jsonb not null, actor uuid not null, issued_at timestamptz not null default now(),
 unique(profile_id,year,seq), unique(profile_id,number)
);
create table if not exists kx_profile_receipts_private.audit(
 id bigint generated always as identity primary key, profile_id uuid not null, actor uuid not null,
 operation text not null, detail jsonb not null, at timestamptz not null default clock_timestamp()
);
alter table kx_profile_receipts_private.audit enable row level security;
alter table kx_profile_receipts_private.policies enable row level security;
alter table kx_profile_receipts_private.receipts enable row level security;
revoke all on all tables in schema kx_profile_receipts_private from public,anon,authenticated;

create or replace function public.app_kx_profile_receipts_v1(p_profile_id uuid,p_action text,p_category text default '*',p_operation_id uuid default null,p_payload jsonb default '{}',p_confirm boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d public.perfiles_kombax_directos%rowtype; r public.kombax_profile_operations_r120%rowtype;
 pol kx_profile_receipts_private.policies%rowtype; issued kx_profile_receipts_private.receipts%rowtype;
 a jsonb; doc jsonb; rev text; cat text:=coalesce(p_category,'*'); v_year integer; v_seq bigint; v_number text;
begin
 if auth.uid() is null or not exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and (u.banned_until is null or u.banned_until<=now()) and not coalesce(u.is_anonymous,false)) then raise exception 'PROFILE_RECEIPT_ACCESS_DENIED' using errcode='42501';end if;
 -- Exact owner only; never relies on the support shortcut in profile permission helper.
 select * into d from public.perfiles_kombax_directos where id=p_profile_id and perfil_id=auth.uid() and tipo in ('marca','federacion') and estado='activo' and verificacion_estado='verificado' and workflow_estado='verified' and moderacion_estado='normal' for share;
 if not found or exists(select 1 from public.kombax_profile_workspace_fix14 w where w.profile_id=p_profile_id and w.archived) then raise exception 'PROFILE_RECEIPT_ACCESS_DENIED' using errcode='42501';end if;
 a:=public.app_kombax_profile_operations_access_r120(p_profile_id);
 if not coalesce((a->>'read_finance')::boolean,false) then raise exception 'PROFILE_RECEIPT_ACCESS_DENIED' using errcode='42501';end if;
 if p_action in ('save','issue') then
  if p_confirm is not true or not coalesce((a->>'write_finance')::boolean,false) then raise exception 'PROFILE_RECEIPT_CONFIRM_ACTIVE_SERVICE_REQUIRED';end if;
  perform pg_advisory_xact_lock(hashtextextended('profile_receipt:'||p_profile_id::text,0));
 end if;
 if p_action in ('preview','issue') then
  select * into r from public.kombax_profile_operations_r120 where id=p_operation_id and profile_id=p_profile_id and created_by=auth.uid() for update;
  if not found or r.kind<>'income' then raise exception 'PROFILE_INCOME_REQUIRED';end if;
  cat:=r.category;
  select * into issued from kx_profile_receipts_private.receipts where operation_id=r.id and profile_id=p_profile_id;
  if found then if issued.actor<>auth.uid() then raise exception 'PROFILE_RECEIPT_ACCESS_DENIED' using errcode='42501';end if;return jsonb_build_object('id',issued.id,'document',issued.document,'record_state',r.state,'existing',true);end if;
  if r.state<>'done' or r.amount_minor<=0 then raise exception 'PROFILE_INCOME_NOT_ACTIVE';end if;
 end if;
 if length(cat)>80 then raise exception 'PROFILE_RECEIPT_CATEGORY_INVALID';end if;
 select * into pol from kx_profile_receipts_private.policies where profile_id=p_profile_id and category in (cat,'*') order by (category=cat) desc limit 1;
 if pol.profile_id is not null and pol.actor<>auth.uid() then raise exception 'PROFILE_RECEIPT_ACCESS_DENIED' using errcode='42501';end if;
 if p_action='save' then
  if jsonb_typeof(p_payload)<>'object' or p_payload->>'revision' is distinct from coalesce(pol.revision::text,'none') then raise exception 'PROFILE_RECEIPT_POLICY_STALE';end if;
  insert into kx_profile_receipts_private.policies(profile_id,category,enabled,series,issuer,cif,show_cif,address,notes,actor)
   values(p_profile_id,cat,(p_payload->>'enabled')::boolean,upper(btrim(p_payload->>'series')),btrim(p_payload->>'issuer'),coalesce(btrim(p_payload->>'cif'),''),coalesce((p_payload->>'show_cif')::boolean,false),coalesce(p_payload->>'address',''),coalesce(p_payload->>'notes',''),auth.uid())
   on conflict(profile_id,category) do update set enabled=excluded.enabled,series=excluded.series,issuer=excluded.issuer,cif=excluded.cif,show_cif=excluded.show_cif,address=excluded.address,notes=excluded.notes,actor=auth.uid(),revision=gen_random_uuid(),updated_at=clock_timestamp() returning * into pol;
  insert into kx_profile_receipts_private.audit(profile_id,actor,operation,detail) values(p_profile_id,auth.uid(),'operation.receipt.policy',jsonb_build_object('category',cat,'revision',pol.revision));
 end if;
 if p_action in ('policy','save') then
  return jsonb_build_object('profile_id',p_profile_id,'enabled',coalesce(pol.enabled,false),'series',coalesce(pol.series,'RC'),'issuer',coalesce(pol.issuer,d.nombre_publico),'cif',coalesce(pol.cif,''),'show_cif',coalesce(pol.show_cif,false),'address',coalesce(pol.address,''),'notes',coalesce(pol.notes,''),'revision',coalesce(pol.revision::text,'none'),'category',cat,'can_write',coalesce((a->>'write_finance')::boolean,false),'formal_available',false);
 end if;
 if p_action not in ('preview','issue') or p_action is null then raise exception 'PROFILE_RECEIPT_ACTION_INVALID';end if;
 if not coalesce(pol.enabled,false) then raise exception 'PROFILE_RECEIPT_DISABLED';end if;
 doc:=jsonb_build_object('kind','informational_income_record','issuer',pol.issuer,'cif',case when pol.show_cif then pol.cif else '' end,'address',pol.address,'notes',pol.notes,'concept',r.title,'amount_minor',r.amount_minor,'currency',r.currency,'occurred_on',r.occurred_on,'series',pol.series,'source','administrative_record','formal_available',false);
 rev:=md5(jsonb_build_array(r.id,r.updated_at,pol.revision,doc)::text);
 if p_action='preview' then return jsonb_build_object('document',doc,'revision',rev,'existing',false,'record_state',r.state);end if;
 if p_payload->>'revision' is distinct from rev then raise exception 'PROFILE_RECEIPT_PREVIEW_STALE';end if;
 v_year:=extract(year from current_date)::integer;
 select coalesce(max(seq),0)+1 into v_seq from kx_profile_receipts_private.receipts where profile_id=p_profile_id and year=v_year;
 v_number:=pol.series||'-'||v_year||'-'||lpad(v_seq::text,greatest(6,length(v_seq::text)),'0');
 doc:=doc||jsonb_build_object('number',v_number,'issued_on',current_date);
 insert into kx_profile_receipts_private.receipts(profile_id,operation_id,year,seq,number,document,actor) values(p_profile_id,r.id,v_year,v_seq,v_number,doc,auth.uid()) returning * into issued;
 insert into kx_profile_receipts_private.audit(profile_id,actor,operation,detail) values(p_profile_id,auth.uid(),'operation.receipt.issue',jsonb_build_object('operation_id',r.id,'receipt_id',issued.id));
 return jsonb_build_object('id',issued.id,'document',issued.document,'record_state',r.state,'existing',true);
end $$;
revoke all on function public.app_kx_profile_receipts_v1(uuid,text,text,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.app_kx_profile_receipts_v1(uuid,text,text,uuid,jsonb,boolean) to authenticated;
commit;
