import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),q=(s,p=[])=>db.query(s,p);
const owner='11111111-1111-4111-8111-111111111111',delegate='22222222-2222-4222-8222-222222222222',club='33333333-3333-4333-8333-333333333333',brand='44444444-4444-4444-8444-444444444444',federation='55555555-5555-4555-8555-555555555555',other='66666666-6666-4666-8666-666666666666',draft='77777777-7777-4777-8777-777777777777',archived='88888888-8888-4888-8888-888888888888';
await db.exec(`create role anon;create role authenticated;create schema auth;create schema storage;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;
create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.clubes(id uuid primary key,activo boolean);
create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,workflow_estado text,moderacion_estado text);
create table public.kombax_profile_workspace_fix14(profile_id uuid,archived boolean);
-- Deliberately overbroad helper models delegated/admin support grants; exact owner still mandatory.
create function public.app_kombax_puede_gestionar_perfil_v070(uuid,text) returns boolean language sql stable as $$ select true $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,metadata jsonb);
alter table storage.objects enable row level security; grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects to authenticated,anon;
create policy unsafe_legacy_test on storage.objects for all to authenticated,anon using(true) with check(true);
create table public.documentos_socios(id uuid,club_id uuid,estado text,ciclo_estado text,reemplazado_por uuid,archivado_en timestamptz,archivado_por uuid,socio_id uuid,tipo text,mime_type text,tamano_bytes bigint,storage_path text,nombre text);
create table public.contenido_ciclo_auditoria(club_id uuid,recurso_tipo text,recurso_id uuid,accion text,estado_anterior text,estado_nuevo text,motivo text,realizado_por uuid);
insert into auth.users values('${owner}',null,false,null),('${delegate}',null,false,null);
insert into public.clubes values('${club}',true);
insert into public.miembros_club values('${club}','${owner}','direccion',true),('${club}','${delegate}','direccion',true);
insert into public.perfiles_kombax_directos values
('${brand}','${owner}','marca','activo','verificado','verified','normal'),
('${federation}','${owner}','federacion','activo','verificado','verified','normal'),
('${other}','${delegate}','marca','activo','verificado','verified','normal'),
('${draft}','${owner}','marca','borrador','no_iniciada','draft','normal'),
('${archived}','${owner}','federacion','activo','verificado','verified','normal');
insert into public.kombax_profile_workspace_fix14 values('${archived}',true);
`);
for(const f of ['core_2027_entity_documents_REVIEW.sql','core_2027_profile_documents_REVIEW.sql'])await db.exec(readFileSync('supabase/deploy/'+f,'utf8'));
await q("select set_config('app.uid',$1,false)",[owner]);
const call=async(name,args)=> (await q('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)).join(',')+') as data',args)).rows[0].data;
const migration=readFileSync('supabase/deploy/core_2027_assist_private_archive_20232_REVIEW.sql','utf8');
await db.exec(migration);await db.exec(migration);
const mimeX='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',mimeC='text/csv';
for(const [kind,id,mime,ext] of [['entity',club,mimeC,'csv'],['profile',brand,mimeX,'xlsx']]){
 const bucket=`kx-${kind}-documents`,prefix=`app_kx_${kind}_docs_`;
 const meta=(await q('select public,allowed_mime_types,file_size_limit from storage.buckets where id=$1',[bucket])).rows[0];assert.equal(meta.public,false);assert.equal(Number(meta.file_size_limit),10485760);assert.equal(meta.allowed_mime_types.length,6);assert.ok(meta.allowed_mime_types.includes(mime));
 assert.equal((await q("select has_function_privilege('anon',$1,'execute') as allowed",['public.'+prefix+'reserve(uuid,text,text,jsonb,text,text,bigint,uuid)'])).rows[0].allowed,false);
 const doc=await call(prefix+'reserve',[id,'Datos DEMO','otro','{}','datos.'+ext,mime,123,null]);assert.equal(doc.storage_path,`${id}/${doc.id}.${ext}`);
 await assert.rejects(call(prefix+'finalize',[id,doc.id]),/DOCUMENT_UPLOAD_NOT_VERIFIED/);
 await db.exec('set role authenticated');await q('insert into storage.objects values($1,$2,$3)',[bucket,doc.storage_path,JSON.stringify({mimetype:mime,size:123})]);await db.exec('reset role');
 assert.equal((await call(prefix+'finalize',[id,doc.id])).estado,'vigente');const list=await call(prefix+'list',[id,'Datos DEMO','vigente']);assert.ok(list.some(x=>x.id===doc.id&&x.mime_type===mime));
 assert.equal(await call(prefix+'storage_allowed',[doc.storage_path,'read']),false);await call(prefix+'access',[id,doc.id,'download']);assert.equal(await call(prefix+'storage_allowed',[doc.storage_path,'read']),true);
 await db.exec('set role anon');assert.equal((await q('select count(*)::int as n from storage.objects where bucket_id=$1',[bucket])).rows[0].n,0);await db.exec('reset role');
 await assert.rejects(call(prefix+'reserve',[id,'Bad','otro','{}','bad.html','text/html',123,null]),/documents_mime_type_check/);
 await q("select set_config('app.uid',$1,false)",[delegate]);if(kind==='profile'){await assert.rejects(call(prefix+'list',[id,'','vigente']),/DOCUMENT_ACCESS_DENIED/);assert.equal(await call(prefix+'storage_allowed',[doc.storage_path,'read']),false);}else{await assert.rejects(call(prefix+'list',[other,'','vigente']),/DOCUMENT_ACCESS_DENIED/);}
 await q("select set_config('app.uid',$1,false)",[owner]);
}
console.log('PASS private archive CSV/XLSX: exact migration idempotent, role and scope, storage reserve/upload/finalize/readback, no anon access, MIME deny, private limits');await db.close();
