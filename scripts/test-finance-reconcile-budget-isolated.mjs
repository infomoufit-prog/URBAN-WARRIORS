import fs from 'node:fs';import assert from 'node:assert/strict';import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-finance-budget'});let checks=0;
const e=sql=>db.exec(sql),q=async sql=>(await db.query(sql)).rows[0].v,eq=(a,b)=>{assert.deepEqual(a,b);checks++},deny=async(sql,pattern)=>{await assert.rejects(()=>db.query(sql),pattern);checks++};
const C='10000000-0000-0000-0000-000000000001',D='10000000-0000-0000-0000-000000000002',U='20000000-0000-0000-0000-000000000001',V='20000000-0000-0000-0000-000000000002',F='30000000-0000-0000-0000-000000000001',F2='30000000-0000-0000-0000-000000000002',M='40000000-0000-0000-0000-000000000001';
const as=async(id,role='authenticated')=>e(`reset role;set app.actor='${id}';set role ${role}`);
const read=p=>fs.readFileSync(new URL('../supabase/'+p,import.meta.url),'utf8');
const uuid=n=>'50000000-0000-0000-0000-'+String(n).padStart(12,'0');
try{
await e(`set time zone 'Europe/Madrid';create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
create table public.clubes(id uuid primary key,nombre text,logo_url text,activo boolean);create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,nombre text,apellidos text,estado text);create table public.notificaciones(club_id uuid,perfil_id uuid,clave text,tipo text,titulo text,cuerpo text,ruta text,datos jsonb,unique(club_id,perfil_id,clave));
create schema kombax_payments;create schema kx_finance_private;create function public.tiene_rol_club(p uuid,variadic roles text[]) returns boolean language sql stable security definer as $$select exists(select 1 from public.miembros_club where club_id=p and perfil_id=auth.uid() and activo and rol=any(roles))$$;

create table public.pagos(club_id uuid,importe numeric,estado_validacion text,fecha date);create table kx_finance_private.expenses(club_id uuid,total numeric,paid_date date);
create table public.perfiles_kombax_directos(id uuid primary key,tipo text,estado text,perfil_id uuid);create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text,rol text);create table public.kombax_profile_operations_r120(profile_id uuid,amount_minor bigint,currency text,kind text,state text,occurred_on date);
create function public.app_kombax_profile_operations_access_r120(p uuid) returns jsonb language sql stable as $$select jsonb_build_object('profile_id',p,'type','federacion','read_finance',true,'write_finance',p<>'${F2}'::uuid)$$;
insert into auth.users values('${U}',null,false,null),('${V}',null,false,null);insert into public.clubes values('${C}','DEMO Club',null,true),('${D}','DEMO Other',null,true);
insert into public.miembros_club values('${C}','${U}','direccion',true),('${D}','${V}','direccion',true),('${C}','${V}','alumno',true);
insert into public.socios values('${M}','${C}','${V}','DEMO','Socio','activo');
insert into public.perfiles_kombax_directos values('${F}','federacion','activo','${U}'),('${F2}','federacion','activo','${U}');
insert into public.pagos values('${C}',10,'validado',current_date),('${C}',900,'pendiente',current_date),('${D}',1000,'validado',current_date);
insert into kx_finance_private.expenses values('${C}',3,current_date),('${C}',900,null);
insert into public.kombax_profile_operations_r120 values('${F}',2000,'EUR','income','done',current_date),('${F}',500,'EUR','expense','done',current_date),('${F}',100,'EUR','refund','done',current_date),('${F}',900,'USD','income','done',current_date),('${F}',700,'EUR','income','cancelled',current_date),('${F2}',9999,'EUR','income','done',current_date);`);
const finSource=read('deploy/core_2027_finance_expenses_REVIEW.sql');await e(finSource.slice(finSource.indexOf('create or replace function kx_finance_private.assert_manager'),finSource.indexOf('create or replace function public.app_kx_finance_expenses_v1')));await e(read('deploy/core_2027_oneoff_collection_REVIEW.sql'));await e(read('migration_archive/R306_no_ejecutar/20261217162100_kombax_ventas_efectivo_transferencia_r282.sql'));
await e(read('deploy/core_2027_finance_reconcile_budget_REVIEW.sql'));await e(read('deploy/core_2027_manual_cash_reconciliation_REVIEW.sql'));await e(read('deploy/core_2027_finance_manual_projection_REVIEW.sql'));
await as(U);await deny('select * from kx_finance_private.annual_cash_plans_v1',/permission denied/);await deny('select * from kx_finance_private.manual_transfer_claims_v2',/permission denied/);const acc=await q(`select app_kx_collection_transfer_account_save_v1('${C}','Demo bank','Demo beneficiary','GB82 WEST 1234 5698 7654 32',true) v`);
const ref=n=>`select app_kx_collection_create_v1('${C}','${uuid(n)}','${M}',null,'DEMO transfer',1234,'bank_transfer',(now() at time zone 'Europe/Madrid')::date,(now() at time zone 'Europe/Madrid')::date,'auto',null,'${acc.id}') v`;
const counter=n=>`select app_kx_counter_sale_create_r282('${C}','${uuid(n)}','${M}',null,'DEMO sale',600,'bank_transfer',false) v`;
const confirm=(id,r)=>`select app_kx_collection_action_v1('${C}','${id}','confirm',true,'${r}') v`;
const verify=(id,r)=>`select app_kx_counter_transfer_verify_r282('${C}','${id}','${r}') v`;
const one=await q(ref(1));const sale=await q(counter(2));await as(V);eq((await q(`select app_kx_collection_report_mine_v1('${C}','${one.id}',' Bank Ref ' ) v`)).state,'reported');await deny(confirm(one.id,'Bank Ref'),/NOT_AUTHORIZED/);
await as(U);eq((await q(confirm(one.id,'Bank Ref'))).state,'paid');await deny(verify(sale.id,'bank ref'),/FINANCE_TRANSFER_REFERENCE_ALREADY_USED/);
eq((await q(`select app_kx_counter_sales_list_r282('${C}') v`))[0].status,'pending');
eq((await q(verify(sale.id,'different ref'))).status,'paid');const another=await q(ref(3));await deny(confirm(another.id,'DIFFERENT REF'),/FINANCE_TRANSFER_REFERENCE_ALREADY_USED/);
eq((await q(`select app_kx_collection_list_v1('${C}') v`)).find(x=>x.id===another.id).state,'pending');
eq((await q(confirm(one.id,'Bank Ref'))).state,'paid');
const recon=(state='all',limit=100,offset=0)=>`select app_kx_manual_reconciliation_v1('${C}','${state}',${limit},${offset}) v`;
let r=await q(recon());eq(r.club_id,C);eq(r.basis,'manual_transfer_reconciliation');eq(r.state,'all');eq(r.total,3);eq(r.rows.find(x=>x.id===one.id).declared_reference,'Bank Ref');eq(r.rows.find(x=>x.id===one.id).confirmed_reference,'Bank Ref');const openRecon=await q(recon('open'));eq(openRecon.club_id,C);eq(openRecon.basis,'manual_transfer_reconciliation');eq(openRecon.state,'open');eq(openRecon.total,1);const paidRecon=await q(recon('paid',1));eq(paidRecon.club_id,C);eq(paidRecon.basis,'manual_transfer_reconciliation');eq(paidRecon.state,'paid');eq(paidRecon.rows.length,1);eq((await q(recon('paid',1,1))).rows.length,1);await deny(recon('invalid'),/FINANCE_RECONCILIATION_FILTER/);
await as(V);await deny(recon(),/NOT_AUTHORIZED/);const otherSale=await q(`select app_kx_counter_sale_create_r282('${D}','${uuid(4)}',null,'DEMO Other','DEMO counter',600,'bank_transfer',false) v`);
eq((await q(`select app_kx_counter_transfer_verify_r282('${D}','${otherSale.id}','bank ref') v`)).status,'paid');
// Provider fixtures intentionally inserted by isolated admin: they model historical states,
 // not evidence of a Stripe transaction. Projection must fail closed for DEMO/unverified/review.
await e(`reset role;insert into kx_collection_private.operations(club_id,request_id,created_by,member_id,buyer_name,concept,amount_minor,method,available_on,due_on,state,receipt_mode,provider_livemode,provider_review,settled_by,settled_at) values
('${C}','${uuid(21)}','${U}','${M}','DEMO member','DEMO card',5000,'card',current_date,current_date,'paid','manual',false,false,'${U}',now()),
('${C}','${uuid(22)}','${U}','${M}','DEMO member','Review card',6000,'card',current_date,current_date,'paid','manual',true,true,'${U}',now()),
('${C}','${uuid(23)}','${U}','${M}','DEMO member','Unverified card',7000,'card',current_date,current_date,'paid','manual',null,false,'${U}',now());`);
await as(U);
const projection=(club=C,limit=100,offset=0)=>`select app_kx_manual_finance_projection_v1('${club}',current_date-2,current_date+2,${limit},${offset}) v`;
let pr=await q(projection());eq(pr.oneoff_minor,'1234');eq(pr.counter_minor,'600');eq(pr.total_minor,'1834');eq(pr.monthly[0].total_minor,'1834');eq(pr.count,2);eq((await q(projection(C,1,1))).rows.length,1);eq((await q(projection(C,1,2))).rows.length,0);await deny(projection(D),/FINANCE_ENTITY_FORBIDDEN/);
await as(V);await deny(projection(C),/FINANCE_ENTITY_FORBIDDEN/);await as(U);
// All fixture transactions follow the database's Madrid civil day, not the runner's UTC year.
const boundary="timestamptz '2026-12-31 23:30:00+00'";
eq(await q(`select extract(year from (${boundary} at time zone 'UTC'))::int v`),2026);
eq(await q(`select extract(year from (${boundary} at time zone 'Europe/Madrid'))::int v`),2027);
const year=await q('select extract(year from current_date)::int v'),budget=(scope,id,curr='EUR')=>`select app_kx_annual_cash_budget_v1('${scope}','${id}',${year},'${curr}') v`,save=(scope,id,rev,curr='EUR')=>`select app_kx_annual_cash_budget_save_v1('${scope}','${id}',${year},'${curr}',4000,500,${rev}) v`;
let b=await q(budget('club',C));eq(b.actual_income_minor,'2834');eq(b.actual_outflow_minor,'300');eq(b.planned_income_minor,null);eq(b.balance_deviation_minor,null);eq(b.revision,0);eq(b.can_write,true);
eq(await q(save('club',C,0)),1);b=await q(budget('club',C));eq(b.actual_balance_minor,'2534');eq(b.planned_balance_minor,'3500');eq(b.balance_deviation_minor,'-966');eq(b.outflow_deviation_minor,'-200');await deny(save('club',C,0),/FINANCE_BUDGET_STALE/);eq(await q(save('club',C,1)),2);
await deny(budget('club',D),/FINANCE_ENTITY_FORBIDDEN/);await deny(save('club',C,2,'USD'),/FINANCE_BUDGET_INVALID/);
b=await q(budget('federation',F));eq(b.actual_income_minor,'2000');eq(b.actual_refund_minor,'100');eq(b.actual_balance_minor,'1400');eq((await q(budget('federation',F,'USD'))).actual_income_minor,'900');eq(await q(save('federation',F,0)),1);eq((await q(budget('federation',F2))).can_write,false);await deny(save('federation',F2,0),/FINANCE_BUDGET_FORBIDDEN/);
await as(V);await deny(budget('club',C),/FINANCE_ENTITY_FORBIDDEN/);await deny(budget('federation',F),/FINANCE_BUDGET_FORBIDDEN/);await deny(save('federation',F,1),/FINANCE_BUDGET_FORBIDDEN/);
await as('', 'anon');await deny(budget('club',C),/permission denied/);await deny('select * from kx_finance_private.manual_transfer_claims_v2',/permission denied/);
await e(`reset role;update public.miembros_club set rol='economia' where club_id='${C}' and perfil_id='${V}'`);await as(V);eq((await q(budget('club',C))).can_write,false);await deny(save('club',C,2),/FINANCE_ENTITY_FORBIDDEN/);await e(`reset role;update auth.users set banned_until=now()+interval '1 day' where id='${V}'`);await as(V);await deny(budget('club',C),/FINANCE_ENTITY_FORBIDDEN/);await deny(recon(),/NOT_AUTHORIZED/);await e('reset role');eq(await q('select count(*)::int v from kx_finance_private.manual_transfer_claims_v2'),3);eq(await q('select count(*)::int v from kx_finance_private.annual_cash_plan_audit_v1'),3);eq(await q(`select count(*)::int v from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_finance_private' and c.relname in ('manual_transfer_claims_v2','annual_cash_plans_v1','annual_cash_plan_audit_v1') and c.relrowsecurity`),3);
if(secondConnection){
 await as(U);const first=await q(ref(11)),second=await q(counter(12));await secondConnection.query(`set time zone 'Europe/Madrid';set app.actor='${U}';set role authenticated`);
 await e('begin');await q(confirm(first.id,'concurrent transfer'));
 const rival=secondConnection.query(verify(second.id,'CONCURRENT TRANSFER')).then(()=>({ok:true}),error=>({ok:false,error}));
 await e('reset role');const locked=await waitForLock(db,secondConnection);await e('commit');await as(U);
 eq(locked,true);const outcome=await rival;eq(outcome.ok,false);assert.match(outcome.error.message,/FINANCE_TRANSFER_REFERENCE_ALREADY_USED/);checks++;
 eq((await q(recon('open'))).rows.find(x=>x.id===second.id).status,'pending');
}
await as(U);
const cash=await q(`select app_kx_collection_create_v1('${C}','${uuid(999)}','${M}',null,'DEMO cash',3500,'cash',(now() at time zone 'Europe/Madrid')::date,(now() at time zone 'Europe/Madrid')::date,'auto',null,null) v`);
const manual2=()=>q(`select app_kx_manual_reconciliation_v2('${C}','all',200,0) v`);
let manual=await manual2();eq(manual.basis,'manual_collection_reconciliation');eq(manual.rows.find(x=>x.id===cash.id).method,'cash');eq(manual.rows.find(x=>x.id===cash.id).status,'pending');
await as(V);await deny(`select app_kx_manual_reconciliation_v2('${C}','all',200,0)`,/NOT_AUTHORIZED/);await as(U);
const beforeCash=await q(projection());
let settled=await q(`select app_kx_collection_action_v1('${C}','${cash.id}','confirm',true,null) v`);eq(settled.state,'paid');eq((await manual2()).rows.find(x=>x.id===cash.id).status,'paid');
const afterCash=await q(projection());eq(BigInt(afterCash.total_minor)-BigInt(beforeCash.total_minor),3500n);
const receiptBefore=settled.receipt_no;assert.ok(receiptBefore);checks++;
const retryCash=await q(`select app_kx_collection_action_v1('${C}','${cash.id}','confirm',true,null) v`);
eq(retryCash.receipt_no,receiptBefore);eq((await q(projection())).total_minor,afterCash.total_minor);
await as('', 'anon');await deny(`select app_kx_manual_reconciliation_v2('${C}','all',200,0)`,/permission denied/);
console.log(`${checks} isolated SQL assertions PASS: cross-path reference, repeat, rollback, annual forecasts, currencies, roles`);
}finally{await db.close()}
