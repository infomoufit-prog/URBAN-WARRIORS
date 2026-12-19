import {PGlite} from '@electric-sql/pglite';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
const db=new PGlite();const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
try{
await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('qa.uid',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('qa.jwt',true),'')::jsonb,'{}'::jsonb) $$;
 create schema kombax_moderation;create table kombax_moderation.content_state(channel text,content_id uuid,state text);
 create table public.kombax_showcase_marcas(id uuid primary key,nombre text,estado text,verificada boolean,sujeto_tipo text,club_id uuid,perfil_directo_id uuid);
 create table public.kombax_showcase_categorias(id uuid primary key,slug text,nombre text);
 create table public.kombax_showcase_elementos(id uuid primary key,slug text,nombre text,resumen text,descripcion text,imagen_url text,galeria jsonb,precio_orientativo numeric,moneda text,visitar_url text,donde_encontrar_url text,contacto_url text,marca_id uuid,categoria_id uuid,cta_tipo text,cta_label text,estado text,publicado_en timestamptz);
 create table public.kombax_showcase_guardados(perfil_id uuid,elemento_id uuid);
 create table public.kombax_social_perfiles(id uuid,sujeto_tipo text,club_id uuid,perfil_directo_id uuid,estado text);
 create function public.app_kombax_showcase_list_v054(text,text,timestamptz,uuid,integer) returns text language sql stable as $$ select 'legacy unchanged'::text $$;`);
const legacy=(await db.query("select pg_get_functiondef('public.app_kombax_showcase_list_v054(text,text,timestamptz,uuid,integer)'::regprocedure) def")).rows[0].def;
await db.exec(await fs.readFile(new URL('../supabase/deploy/r330_showcase_exact_detail_STAGED.sql',import.meta.url),'utf8'));
await db.query('insert into public.kombax_showcase_marcas values ($1,$2,$3,true,$4,$5,null),($6,$2,$7,false,$4,$5,null),($8,$2,$3,true,$9,null,$5)',[id(100),'Laboratorio','publicada','club',id(400),id(101),'borrador',id(102),'profesional']);
await db.query('insert into public.kombax_showcase_categorias values ($1,$2,$3),($4,$5,$6)',[id(200),'equipamiento','Equipo',id(201),'servicios','Servicios']);
const insert=async(n,{brand=id(100),category=id(200),status='publicado',slug='producto-'+n,name='Mismo nombre',summary='Descripción sintética',published='2025-01-01'}={})=>db.query("insert into public.kombax_showcase_elementos values($1,$2,$3,$4,'Detalle',null,'[]',12,'EUR','https://example.invalid/web','https://example.invalid/where','https://example.invalid/contact',$5,$6,'info','Consultar',$7,$8::timestamptz)",[id(n),slug,name,summary,brand,category,status,published]);
for(let n=1;n<=31;n++)await insert(n);await insert(32,{status:'borrador'});await insert(33,{brand:id(101)});await insert(34,{brand:id(102)});await insert(35,{category:id(201)});await insert(36,{published:'2099-01-01'});await insert(37,{slug:'test-demo'});await insert(38,{name:'[QA TEST] ejemplo'});await insert(39);await insert(40);await insert(41,{status:'retirado'});
await db.query("insert into kombax_moderation.content_state values ('showcase',$1,'hidden'),('showcase',$2,'deleted')",[id(39),id(40)]);
await db.query('insert into public.kombax_showcase_guardados values($1,$2)',[id(500),id(31)]);await db.query("insert into public.kombax_social_perfiles values($1,'club',$2,null,'activo')",[id(600),id(400)]);
const pub=n=>db.query('select * from public.app_kx_public_showcase_detail_r330($1)',[id(n)]);
const auth=n=>db.query('select * from public.app_kx_showcase_account_detail_r330($1)',[id(n)]);
await db.exec('set role anon');const row=(await pub(31)).rows[0];assert.equal(row.id,id(31));assert.equal(row.nombre,'Mismo nombre');assert.deepEqual(Object.keys(row).sort(),['id','nombre','resumen','descripcion','imagen_url','precio_orientativo','moneda','marca_nombre','categoria_nombre','categoria_slug'].sort());for(const n of [32,33,34,35,36,37,38,39,40,41,999])assert.equal((await pub(n)).rows.length,0);await assert.rejects(auth(31),/permission denied/i);await assert.rejects(db.query('select * from public.kombax_showcase_elementos'),/permission denied/i);
await db.exec("reset role;set role authenticated");assert.equal((await auth(31)).rows.length,0);
for(const [n,saved] of [[500,true],[501,false]]){await db.query("select set_config('qa.uid',$1,false),set_config('qa.jwt','{}',false)",[id(n)]);const row=(await auth(31)).rows[0];assert.equal(row.id,id(31));assert.equal(row.guardado,saved);assert.equal(row.proveedor_social_id,id(600));for(const x of [32,33,34,35,36,37,38,39,40,41,999])assert.equal((await auth(x)).rows.length,0);}
await db.query("select set_config('qa.jwt','{\"is_anonymous\":true}',false)");assert.equal((await auth(31)).rows.length,0);
await db.exec('reset role');await db.query("update public.kombax_showcase_elementos set estado='retirado' where id=$1",[id(31)]);await db.exec('set role anon');assert.equal((await pub(31)).rows.length,0);await db.exec('reset role');
assert.equal((await db.query("select pg_get_functiondef('public.app_kombax_showcase_list_v054(text,text,timestamptz,uuid,integer)'::regprocedure) def")).rows[0].def,legacy);
console.log('PASS exact UUID with 31 homonyms, public minimal projection, role ACL, own saves only, draft/withdrawn/future/hidden/deleted/demo/service exclusion, legacy unchanged');
}finally{await db.close();}
