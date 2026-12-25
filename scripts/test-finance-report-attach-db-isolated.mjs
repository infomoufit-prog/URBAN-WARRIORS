import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-finance-report-attach'});
const source=readFileSync(new URL('../supabase/migration_archive/R306_no_ejecutar/145_kombax_finance_premium_reports_v2_20081.sql',import.meta.url),'utf8');
const start=source.indexOf('create or replace function public.app_finance_v2_report_file_attach_v145('),end=source.indexOf('grant execute on function public.app_finance_v2_report_file_attach_v145(uuid,text,bigint,text) to service_role;',start);
assert.ok(start>=0&&end>start);const sql=source.slice(start,end)+'grant execute on function public.app_finance_v2_report_file_attach_v145(uuid,text,bigint,text) to service_role;';
const club='10000000-0000-4000-8000-000000000001',report='10000000-0000-4000-8000-000000000002',user='10000000-0000-4000-8000-000000000003',pathA=club+'/2026/attempt-a/KX-QA.pdf',pathB=club+'/2026/attempt-b/KX-QA.pdf';
const hash=x=>createHash('sha256').update(x).digest('hex'),hA=hash('PDF fixture A'),hB=hash('PDF fixture B');
const query='select public.app_finance_v2_report_file_attach_v145($1,$2,$3,$4) v';
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create function auth.role() returns text language sql stable as $$select current_setting('app.role',true)$$;create table public.informes_financieros(id uuid primary key,club_id uuid not null,identificador text not null,generado_por uuid,archivo_path text,archivo_mime text,archivo_bytes bigint,archivo_sha256 text,archivo_generado_en timestamptz);create table public.auditoria(club_id uuid,usuario_id uuid,accion text,entidad text,registro_id text,datos_nuevos jsonb);insert into public.informes_financieros(id,club_id,identificador,generado_por) values('${report}','${club}','KX-QA','${user}');`);
 await db.exec(sql);
 await db.exec("set app.role='authenticated';set role authenticated");
 await assert.rejects(db.query(query,[report,pathA,13,hA]),/permission denied/);
 await db.exec("reset role;set app.role='service_role';set role service_role");
 await assert.rejects(db.query(query,[report,'wrong/2026/attempt-a/KX-QA.pdf',13,hA]),/FINANCE_REPORT_FILE_PATH_INVALID/);
 let a,b;
 if(secondConnection){
  await secondConnection.query("set app.role='service_role';set role service_role");
  await db.exec('begin');a=(await db.query(query,[report,pathA,13,hA])).rows[0].v;
  const waiting=secondConnection.query(query,[report,pathB,14,hB]);await db.exec('reset role');assert.equal(await waitForLock(db,secondConnection),true,'second write must wait for row lock');await db.exec('commit');b=(await waiting).rows[0].v;
 }else{
  a=(await db.query(query,[report,pathA,13,hA])).rows[0].v;b=(await db.query(query,[report,pathB,14,hB])).rows[0].v;
 }
 assert.equal(a.archivo_path,pathA);assert.equal(b.archivo_path,pathA);
 await db.exec('reset role');const final=(await db.query('select archivo_path,archivo_sha256,archivo_bytes from public.informes_financieros')).rows[0];
 assert.equal(final.archivo_path,pathA);assert.equal(final.archivo_sha256,hA);assert.equal(Number(final.archivo_bytes),13);
 assert.equal(Number((await db.query('select count(*) n from public.auditoria')).rows[0].n),1);
 console.log('PASS actual 145 attach SQL: service-role-only, path bounds, immutable winning bytes/hash, one audit'+(secondConnection?' and real row-lock contention':' (sequential fixture)'));
}finally{await db.close();}
