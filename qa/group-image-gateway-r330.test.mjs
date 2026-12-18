import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const qfile=async s=>readFile(new URL('../supabase/'+s,import.meta.url),'utf8');
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [club,dir,member,outsider,room,req]=[101,1,2,3,200,201].map(uuid);
test('R330 no implicit activation, service-only upload, idempotency, row visibility and soft-delete revocation',async()=>{
 const db=new PGlite();
 const q=async(s,p=[])=>db.query(s,p);
 const role=async name=>{await db.exec('reset role');if(name)await db.exec('set role '+name);};
 const params={requestId:req,digest:'a'.repeat(64),sizeBytes:12,width:3,height:4};
 const call=async(a,op,p={},kind='base')=>(await q('select public.app_kx_group_image_r313($1,$2,$3,$4,$5,$6) as result',[a,club,kind,room,op,JSON.stringify(p)])).rows[0].result;
 const denied=action=>assert.rejects(action,e=>e.code==='42501');
 try{
  await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;create table public.clubes(id uuid primary key,activo boolean default true);create table public.perfiles(id uuid primary key,nombre text,apellidos text);create table public.miembros_club (club_id uuid,perfil_id uuid,rol text,activo boolean);create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id integer primary key,bucket_id text not null,name text);alter table storage.objects enable row level security;");
  await db.exec(await qfile('migration_archive/R306_no_ejecutar/20261217185000_kx_groups_staged_r299.sql'));
  await db.exec(await qfile('deploy/r330_group_image_bucket_REVIEW.sql'));
  await db.exec(await qfile('deploy/r330_base_group_image_gateway_REVIEW.sql'));
  await q('insert into public.clubes(id) values($1)',[club]);
  for(const a of [dir,member,outsider]){await q('insert into auth.users(id) values($1)',[a]);await q("insert into public.perfiles values($1,'Persona','QA')",[a]);await q("insert into public.kombax_account_private_r117 values($1,'1990-01-01')",[a]);}
  await q("insert into public.miembros_club values ($1,$2,'direccion',true),($1,$3,'alumno',true)",[club,dir,member]);
  await q("insert into kx_groups_r299.scopes values ('club',$1,true)",[club]);
  await q("insert into kx_groups_r299.rooms(id,scope_kind,scope_id,kind,audience,name,created_by) values ($1,'club',$2,'group','scope','QA',$3)",[room,club,dir]);
  await role('service_role'); await denied(()=>call(dir,'mayPost')); await role();
  await q('insert into kx_group_images_r330.pilot values($1,true)',[club]); // fixture only
  for(const r of ['anon','authenticated']){await role(r);await denied(()=>call(dir,'mayPost'));}
  await role('service_role'); await denied(()=>call(outsider,'mayPost'));await denied(()=>call(dir,'mayPost',{},'private'));
  assert.equal(await call(dir,'mayPost'),true);
  const a=await call(dir,'reserve',params);
  assert.equal((await call(dir,'reserve',params)).id,a.id);
  assert.equal(await call(member,'visible',{id:a.id}),null);
  const sent=await call(dir,'finalize',{id:a.id,digest:params.digest,sizeBytes:params.sizeBytes});
  assert.equal((await call(dir,'finalize',{id:a.id,digest:params.digest,sizeBytes:params.sizeBytes})).messageId,sent.messageId);
  assert.equal((await call(member,'visible',{id:a.id})).id,a.id);
  assert.deepEqual(await call(member,'list',{messageIds:[sent.messageId]}),[{id:a.id,messageId:sent.messageId}]);
  await role();await q('update auth.users set deleted_at=now() where id=$1',[dir]);
  await role('service_role');await denied(()=>call(dir,'mayPost'));assert.equal(await call(member,'visible',{id:a.id}),null);
  await role();await q('update public.miembros_club set activo=false where perfil_id=$1',[member]);
  await role('service_role');await denied(()=>call(member,'list',{messageIds:[sent.messageId]}));
 }finally{await db.close();}
});

