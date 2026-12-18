import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]||'.');
const {PGlite}=await import(pathToFileURL(resolve(root,'qa/events-workspace-r323/offline-pglite/dist/index.js')));
const original=await readFile(resolve(root,'supabase/migration_archive/R306_no_ejecutar/249_kombax_identity_memberships_media_r58.sql'),'utf8');
const tables=original.slice(original.indexOf('create table if not exists public.kombax_showcase_inquiries_r58('),original.indexOf('create or replace function public.app_kombax_showcase_inquiry_request_r58('));
const buyer=original.slice(original.indexOf('create or replace function public.app_kombax_showcase_my_inquiries_r58('),original.indexOf('create or replace function public.app_kombax_showcase_provider_inquiries_r58('));
const getter=original.slice(original.indexOf('create or replace function public.app_kombax_showcase_inquiry_messages_r58('),original.indexOf('create or replace function public.app_kombax_showcase_inquiry_send_r58('));
assert.ok(tables && buyer && getter);
const history=await readFile(new URL('../supabase/deploy/STAGED_showcase_history_r329.sql',import.meta.url),'utf8');
const db=new PGlite(); const A='00000000-0000-0000-0000-000000000001', B='00000000-0000-0000-0000-000000000002', STAFF='00000000-0000-0000-0000-000000000003';
const M='00000000-0000-0000-0000-000000000011', P='00000000-0000-0000-0000-000000000021', IA='00000000-0000-0000-0000-000000000031', IB='00000000-0000-0000-0000-000000000032';
const saved=await readFile(new URL('../supabase/deploy/STAGED_showcase_buyer_unread_r329.sql',import.meta.url),'utf8');
const q=(sql,args)=>db.query(sql,args).then(r=>r.rows); const insert=(i,a,id,date)=>q('insert into public.kombax_showcase_inquiry_messages_r58(id,inquiry_id,autor_perfil_id,texto,creado_en) values($1,$2,$3,\'fixture\',$4)',[id,i,a,date]);
const mid=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const own=async(uid,role='authenticated')=>{await db.exec('reset role');await q('select set_config(\'request.jwt.claim.sub\',$1,false)',[uid??'']);await db.exec('set role '+role)};
const count=async()=>{const v=(await q('select public.app_kx_showcase_buyer_unread_r329() as n'))[0].n;return v==null?v:Number(v)};
const mark=async(i,ids)=>(await q('select public.app_kx_showcase_buyer_mark_read_r329($1,$2) n',[i,ids]))[0].n;
try{
 await db.exec([
 'create role anon; create role authenticated; create role service_role; create schema auth;',
 "create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;",
 'grant usage on schema auth to authenticated,anon;',
 'create table public.perfiles(id uuid primary key,nombre text,apellidos text);',
 'create table public.kombax_showcase_marcas(id uuid primary key,nombre text);',
 'create table public.kombax_showcase_elementos(id uuid primary key,nombre text,imagen_url text);',
 "create function public.app_kombax_showcase_puede_gestionar_v045(uuid) returns boolean language sql stable as $$ select auth.uid()='"+STAFF+"'::uuid $$;",
 tables,buyer,getter,history,saved].join('\n'));
 await q('insert into public.perfiles(id,nombre) values($1,\'buyer a\'),($2,\'buyer b\'),($3,\'seller\')',[A,B,STAFF]);
 await q('insert into public.kombax_showcase_marcas(id) values($1)',[M]);
 await q('insert into public.kombax_showcase_elementos(id) values($1)',[P]);
 await q('insert into public.kombax_showcase_inquiries_r58(id,marca_id,elemento_id,account_id) values($1,$2,$3,$4),($5,$2,$3,$6)',[IA,M,P,A,IB,B]);
 await insert(IA,STAFF,mid(100),'2026-01-30T00:00:00Z');
 await insert(IA,STAFF,mid(101),'2026-02-01T00:00:00Z');
 await insert(IA,A,mid(102),'2026-02-01T00:00:00Z');
 await insert(IB,STAFF,mid(103),'2026-02-01T00:00:00Z');
 await insert(IA,STAFF,mid(104),'2026-02-01T00:00:00Z');
 await own(A);
 assert.equal(await count(),null); assert.equal(await mark(IA,[mid(101)]),null);
 assert.equal((await q('select id from public.app_kombax_showcase_my_inquiries_r58()'))[0].id,IA);
 await assert.rejects(q('select count(*) from kx_showcase_unread_r329.receipts'),/permission denied/i);
 await db.exec("reset role; insert into kx_showcase_unread_r329.activation(enabled_since) values('2026-02-01T00:00:00Z');");
 await own(A); assert.equal(await count(),2);
 await assert.rejects(q('select id from public.app_kombax_showcase_inquiry_messages_r58($1,1)',[IA]),/ambiguous/); assert.equal((await q('select id from public.app_kx_showcase_history_r329($1,1)',[IA]))[0].id,mid(104)); await assert.rejects(q('select id from public.app_kx_showcase_history_r329($1,1)',[IB]),/SHOWCASE_INQUIRY_FORBIDDEN/);
 assert.equal(await mark(IA,[mid(100),mid(102)]),0);assert.equal(await count(),2);
 await assert.rejects(mark(IA,[mid(101),mid(103)]),/SHOWCASE_BUYER_READ_BATCH_INVALID/);assert.equal(await count(),2);
 await assert.rejects(mark(IA,[null]),/SHOWCASE_BUYER_READ_BATCH_INVALID/);
 await assert.rejects(mark(IA,Array(301).fill(mid(101))),/SHOWCASE_BUYER_READ_BATCH_INVALID/);
 await assert.rejects(mark(IB,[mid(103)]),/SHOWCASE_BUYER_REQUIRED/);
 assert.equal(await mark(IA,[mid(101),mid(101)]),1);assert.equal(await mark(IA,[mid(101)]),0);assert.equal(await count(),1);
 await db.exec('reset role;');
 await insert(IA,STAFF,mid(105),'2026-02-01T00:00:00Z');
 await own(A);assert.equal(await count(),2); assert.equal(await mark(IA,[mid(104)]),1);assert.equal(await count(),1);
 await own(B); assert.equal(await count(),1);
 await own(STAFF);assert.equal((await q('select id from public.app_kx_showcase_history_r329($1,1)',[IA])).length,1);
 assert.equal(await count(),0);await assert.rejects(mark(IA,[mid(105)]),/SHOWCASE_BUYER_REQUIRED/);
 await own(null,'anon');await assert.rejects(count(),/permission denied/i);
 await own(null);await assert.rejects(count(),/AUTH_REQUIRED/);
 await db.exec('reset role');
 await q("insert into public.kombax_showcase_inquiry_messages_r58 (id,inquiry_id,autor_perfil_id,texto,creado_en) select ('00000000-0000-0000-0000-'||lpad(g::text,12,'0'))::uuid,$1,$2,'synthetic',timestamptz '2026-03-01 00:00:00+00' from generate_series(1000,1300) g",[IA,STAFF]);
 await own(A);
 const capped=await q('select id from public.app_kx_showcase_history_r329($1,301)',[IA]);
 assert.equal(capped.length,300);
 assert.equal(capped[0].id,mid(1001));
 assert.equal(capped.at(-1).id,mid(1300));
 assert.equal(await count(),302);

 console.log('PASS Showcase buyer unread R329: R58 ownership, activation cutoff, own messages excluded, exact visible IDs only, cross-tenant batches atomic, stale arrivals and idempotence, anon denial.');
}finally{await db.close();}
