import assert from 'node:assert/strict';import fs from 'node:fs';import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db}=await openIsolatedPg({label:'kx-finance-exempt-20253'});const e=sql=>db.exec(sql),q=async(sql,args=[])=>(await db.query(sql,args)).rows;
const fixtures=JSON.parse(fs.readFileSync('scripts/fixtures/finance-exempt-projection-20253-viewdefs.json','utf8')),install=fs.readFileSync('supabase/deploy/core_2027_finance_exempt_projection_20253_REVIEW.sql','utf8'),rollback=fs.readFileSync('supabase/rollbacks/core_2027_finance_exempt_projection_20253_rollback_REVIEW.sql','utf8');
const preflightSql=fs.readFileSync('supabase/deploy/core_2027_finance_exempt_projection_20253_PREFLIGHT_READONLY.sql','utf8');const preflight=async()=>(await q(preflightSql))[0];
const uuid=n=>'20000000-0000-4000-8000-'+String(n).padStart(12,'0'),A=uuid(1),B=uuid(2),MA=uuid(3),MA2=uuid(4),MB=uuid(5);
let checks=0;const same=(a,b)=>{assert.deepEqual(a,b);checks++},ok=(a,m)=>{assert.ok(a,m);checks++},deny=async(sql,re)=>{await assert.rejects(()=>db.exec(sql),re);await e('rollback');checks++};
const originals=Object.fromEntries(fixtures.map(x=>[x.name,x.md5])),targets={...originals,v_estado_cuenta_socio:'ea9a4c5c3771e208dff0537b0f832864',v_finanzas_detalle:'35436d72596986ad626dba326e60c68f'};
const viewMeta=async()=>q("select relname,oid::text,relowner::text,relacl::text,reloptions,md5(pg_get_viewdef(oid,false)) hash from pg_class where relnamespace='public'::regnamespace and relname in ('v_estado_cuenta_socio','v_finanzas_detalle','v_finanzas_metricas_mensuales','v_finanzas_metricas_anuales') order by relname");
const hashMap=async()=>Object.fromEntries((await viewMeta()).map(x=>[x.relname,x.hash]));
const setActor=(club,member='*')=>e(`reset role;set app.club='${club}';set app.member='${member}';set role authenticated`);
try{
 await e(`
 create role authenticated nologin; create role anon nologin; create role service_role nologin;
 create type estado_cuota as enum('pendiente','parcialmente_pagada','pagada','vencida','anulada','cancelada','exenta');
 create table socios(id uuid primary key,club_id uuid not null,nombre text,apellidos text);
 create table cuotas(id uuid primary key,club_id uuid not null,socio_id uuid,periodo date,concepto text,concepto_publico text,origen text,origen_id uuid,importe numeric(10,2),vencimiento date,estado estado_cuota,creado_en timestamptz);
 create table pagos(id uuid primary key,club_id uuid,cuota_id uuid,socio_id uuid,importe numeric(10,2),fecha date,metodo text,estado_validacion text,creado_en timestamptz);
 create table recibos_cuota(id uuid primary key,club_id uuid,cuota_id uuid,socio_id uuid,numero text,anulado_en timestamptz);
 grant select on socios,cuotas,pagos,recibos_cuota to authenticated,service_role;
 alter table socios enable row level security;alter table cuotas enable row level security;alter table pagos enable row level security;alter table recibos_cuota enable row level security;
 create policy scoped_socios on socios for select to authenticated using (club_id::text=current_setting('app.club',true) and (current_setting('app.member',true)='*' or id::text=current_setting('app.member',true)));
 create policy scoped_fees on cuotas for select to authenticated using (club_id::text=current_setting('app.club',true) and (current_setting('app.member',true)='*' or socio_id::text=current_setting('app.member',true)));
 create policy scoped_payments on pagos for select to authenticated using (club_id::text=current_setting('app.club',true) and (current_setting('app.member',true)='*' or socio_id::text=current_setting('app.member',true)));
 create policy scoped_receipts on recibos_cuota for select to authenticated using (club_id::text=current_setting('app.club',true) and (current_setting('app.member',true)='*' or socio_id::text=current_setting('app.member',true)));
 set search_path=public,pg_catalog;
 `);
 const order=['v_estado_cuenta_socio','v_finanzas_detalle','v_finanzas_metricas_anuales','v_finanzas_metricas_mensuales'];
 for(const n of order){const f=fixtures.find(x=>x.name===n);await e(`create view public.${n} with(security_invoker=true) as ${f.definition}; revoke all on public.${n} from public,anon;grant all on public.${n} to authenticated,service_role;`)}
 same(await hashMap(),originals);
 const beforeMeta=await viewMeta();
 await e(`insert into socios values('${MA}','${A}','Alumno','A'),('${MA2}','${A}','Alumno','A2'),('${MB}','${B}','Alumno','B');
 insert into cuotas values
 ('${uuid(11)}','${A}','${MA}','2026-12-01','Reject only','', 'cuota',null,20,'2026-12-01','pendiente',now()),
 ('${uuid(12)}','${A}','${MA}','2026-12-01','Validated paid','','cuota',null,30,'2026-12-01','pagada',now()),
 ('${uuid(13)}','${A}','${MA}','2026-12-01','Void','','cuota',null,90,'2026-12-01','anulada',now()),
 ('${uuid(14)}','${A}','${MA}','2026-12-01','Cancelled','','cuota',null,70,'2026-12-01','cancelada',now()),
 ('${uuid(15)}','${A}','${MA}','2026-12-01','Exempt','','cuota',null,45,'2026-12-01','exenta',now()),
 ('${uuid(16)}','${A}','${MA2}','2026-12-01','Another member','','cuota',null,10,'2026-12-01','vencida',now()),
 ('${uuid(17)}','${B}','${MB}','2026-12-01','Foreign club','','cuota',null,999,'2026-12-01','vencida',now());
 insert into pagos values
 ('${uuid(31)}','${A}','${uuid(11)}','${MA}',20,'2026-12-01','efectivo','rechazado',now()),
 ('${uuid(32)}','${A}','${uuid(12)}','${MA}',30,'2026-12-01','efectivo','validado',now()),
 ('${uuid(34)}','${A}','${uuid(15)}','${MA}',45,'2026-12-01','transferencia','rechazado',now());
 insert into recibos_cuota values ('${uuid(33)}','${A}','${uuid(12)}','${MA}','REC-DEMO',null);`);
 const annual=async()=>q("select total_generado::text,total_cobrado::text,total_pendiente::text,total_vencido::text,alumnos_con_deuda::int from v_finanzas_metricas_anuales order by club_id");
 const fee=async(view,id)=>q(`select importe::text,saldo::text,pagado_validado::text,estado::text from ${view} where cuota_id=$1`,[id]);
 await setActor(A);same(await fee('v_estado_cuenta_socio',uuid(15)),[{importe:'45.00',saldo:'45.00',pagado_validado:'0.00',estado:'exenta'}]);same(await annual(),[{total_generado:'105.00',total_cobrado:'30.00',total_pendiente:'75.00',total_vencido:'10.00',alumnos_con_deuda:2}]);await e('reset role');
 // A contradictory historical validated payment or active receipt blocks migration atomically.
 await e(`insert into pagos values ('${uuid(35)}','${A}','${uuid(15)}','${MA}',1,'2026-12-01','efectivo','validado',now())`);await deny(install,/FINANCE_EXEMPT_VALIDATED_HISTORY_REVIEW_REQUIRED/);same(await hashMap(),originals);await e(`delete from pagos where id='${uuid(35)}'`);
 await e(`insert into recibos_cuota values ('${uuid(36)}','${A}','${uuid(15)}','${MA}','CONTRADICTORY',null)`);await deny(install,/FINANCE_EXEMPT_VALIDATED_HISTORY_REVIEW_REQUIRED/);same(await hashMap(),originals);await e(`delete from recibos_cuota where id='${uuid(36)}'`);
 // Drift in one view must abort both; do not broaden permissions.
 await e('alter view public.v_estado_cuenta_socio set (security_invoker=false)');await deny(install,/FINANCE_EXEMPT_ACL_DRIFT/);same(await hashMap(),originals);await e('alter view public.v_estado_cuenta_socio set (security_invoker=true)');
 const accountDef=fixtures.find(x=>x.name==='v_estado_cuenta_socio').definition;
 await e('create or replace view public.v_estado_cuenta_socio with(security_invoker=true) as '+accountDef.replace(/;$/,' where true;'));
 await deny(install,/FINANCE_EXEMPT_SOURCE_DRIFT/);same((await hashMap()).v_finanzas_detalle,originals.v_finanzas_detalle);
 await e('create or replace view public.v_estado_cuenta_socio with(security_invoker=true) as '+accountDef.replaceAll("'cancelada'::estado_cuota]","'cancelada'::estado_cuota, 'exenta'::estado_cuota]"));
 same((await hashMap()).v_estado_cuenta_socio,targets.v_estado_cuenta_socio);
 await deny(install,/FINANCE_EXEMPT_PARTIAL_DRIFT/);same((await hashMap()).v_finanzas_detalle,originals.v_finanzas_detalle);
 await e('create or replace view public.v_estado_cuenta_socio with(security_invoker=true) as '+accountDef);
 same(await hashMap(),originals);
const initialReport=await preflight();same(initialReport.views.map(x=>x.state),['before','before','unchanged','unchanged']);same(initialReport.history.conflicting_history,0);same(Number(initialReport.balance_check.exempt_nonzero),1);
 await e(install);same(await hashMap(),targets);same((await viewMeta()).map(({hash,...x})=>x),beforeMeta.map(({hash,...x})=>x));
const finalReport=await preflight();same(finalReport.views.map(x=>x.state),['after','after','unchanged','unchanged']);same(Number(finalReport.balance_check.exempt_nonzero),0);same(Number(finalReport.balance_check.void_nonzero),0);same(finalReport.views.map(x=>x.oid),initialReport.views.map(x=>x.oid));
 await e(install);same(await hashMap(),targets);
 for(const role of ['authenticated','anon']){const result=await q("select has_table_privilege($1,'public.v_estado_cuenta_socio','select') account,has_table_privilege($1,'public.v_finanzas_detalle','select') detail",[role]);same(result,[{account:role==='authenticated',detail:role==='authenticated'}]);}
 await setActor(A);
 for(const view of ['v_estado_cuenta_socio','v_finanzas_detalle']){
   same(await fee(view,uuid(11)),[{importe:'20.00',saldo:'20.00',pagado_validado:'0.00',estado:'pendiente'}]);
   same(await fee(view,uuid(12)),[{importe:'30.00',saldo:'0.00',pagado_validado:'30.00',estado:'pagada'}]);
   for(const [n,status] of [[13,'anulada'],[14,'cancelada'],[15,'exenta']])same(await fee(view,uuid(n)),[{importe:'0.00',saldo:'0.00',pagado_validado:'0.00',estado:status}]);
   same(await fee(view,uuid(17)),[]);
 }
 same(await annual(),[{total_generado:'60.00',total_cobrado:'30.00',total_pendiente:'30.00',total_vencido:'10.00',alumnos_con_deuda:2}]);
 same(await q("select total_generado::text,total_cobrado::text,total_pendiente::text from v_finanzas_metricas_mensuales"),[{total_generado:'60.00',total_cobrado:'30.00',total_pendiente:'30.00'}]);
 same(await q("select recibo_numero from v_estado_cuenta_socio where cuota_id=$1",[uuid(12)]),[{recibo_numero:'REC-DEMO'}]);
 await setActor(A,MA);same(await fee('v_estado_cuenta_socio',uuid(16)),[]);same(await fee('v_finanzas_detalle',uuid(17)),[]);
 same(await annual(),[{total_generado:'50.00',total_cobrado:'30.00',total_pendiente:'20.00',total_vencido:'0.00',alumnos_con_deuda:1}]);
 await setActor(B,MB);same(await annual(),[{total_generado:'999.00',total_cobrado:'0.00',total_pendiente:'999.00',total_vencido:'999.00',alumnos_con_deuda:1}]);
 await e('reset role;set role anon');await deny('select * from public.v_estado_cuenta_socio',/permission denied/i);await e('reset role');
 same(await q('select count(*)::int fees from cuotas'),[{fees:7}]);same(await q('select sum(importe)::text paid from pagos where estado_validacion=\'validado\''),[{paid:'30.00'}]);same(await q('select count(*)::int receipts from recibos_cuota'),[{receipts:1}]);
 await e(rollback);same(await hashMap(),originals);same((await viewMeta()).map(({hash,...x})=>x),beforeMeta.map(({hash,...x})=>x));await e(rollback);same(await hashMap(),originals);
 console.log('PASS '+checks+' assertions: exact production view hashes, idempotent install/rollback, ACL/columns/dependents, denied conflicting history, tenant and member isolation, rejected debt retained, paid receipt and all closed states');
}finally{await db.close()}
