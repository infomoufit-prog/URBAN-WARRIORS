import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db}=await openIsolatedPg({label:'kx-brand-showcase'});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [a,b,c,other,draft,duplicate,owner,editor,viewer,outside,providerA,providerB,providerD,providerD2]=[1,2,3,4,5,6,10,11,12,13,20,21,22,23].map(id);
let checks=0;const same=(x,y)=>{assert.deepEqual(x,y);checks++;};const denied=async(p,re)=>{await assert.rejects(p,re);checks++;};
const role=async(name)=>db.exec('SET ROLE '+name);const reset=()=>db.exec('RESET ROLE');
const actor=u=>db.query("select set_config('app.actor',$1,false)",[u]);
const call=p=>db.query('select public.app_kx_brand_showcase_provider_v1($1) r',[p]).then(x=>x.rows[0].r);
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema kombax_commercial;create schema kombax_payments;
 create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
 create table public.perfiles_kombax_directos(id uuid primary key,tipo text,estado text,workflow_estado text,moderacion_estado text,perfil_id uuid,verificacion_estado text default 'verificado');
 create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text,rol text);
 create table public.kombax_showcase_marcas(id uuid primary key,perfil_directo_id uuid,sujeto_tipo text,slug text,nombre text,descripcion text,logo_url text,banner_url text,web_url text,contacto_url text,verificada boolean,estado text);
 create table public.kombax_showcase_gestores(marca_id uuid,perfil_id uuid,activo boolean,rol text default 'responsable');
 create table public.kombax_showcase_elementos(id uuid primary key,marca_id uuid,estado text);
 create function public.app_kombax_puede_gestionar_perfil_v070(uuid,text) returns boolean language sql stable as $$select exists(select 1 from public.perfiles_kombax_directos p where p.id=$1 and (p.perfil_id=auth.uid() or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=p.id and g.perfil_id=auth.uid() and g.estado='activo' and ($2='read' or g.rol in('admin','editor','comunicacion')))))$$;
 create function public.app_kombax_showcase_puede_gestionar_v045(uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_showcase_marcas m where m.id=$1 and (public.app_kombax_puede_gestionar_perfil_v070(m.perfil_directo_id,'social') or exists(select 1 from public.kombax_showcase_gestores g where g.marca_id=m.id and g.perfil_id=auth.uid() and g.activo)))$$;
 create function kombax_commercial.provider_showcase_capacity_r72(uuid) returns jsonb language sql stable as $$select coalesce(nullif(current_setting('app.capacity',true),''),'{"total_limit":25,"unlimited":false}')::jsonb$$;
 create function kombax_payments.can_manage_provider(uuid,uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_showcase_gestores g where g.marca_id=$2 and g.perfil_id=$1 and g.activo) or exists(select 1 from public.kombax_showcase_marcas m join public.perfiles_kombax_directos p on p.id=m.perfil_directo_id where m.id=$2 and p.perfil_id=$1)$$;
 insert into auth.users(id,is_anonymous) values('${owner}',false),('${editor}',false),('${viewer}',false),('${outside}',false);
 insert into public.perfiles_kombax_directos(id,tipo,estado,workflow_estado,moderacion_estado,perfil_id) values('${a}','marca','activo','verified','normal','${owner}'),('${b}','marca','activo','verified','normal','${outside}'),('${c}','federacion','activo','verified','normal','${owner}'),('${other}','marca','suspendido','suspended','suspendido','${owner}'),('${draft}','marca','activo','verified','normal','${owner}'),('${duplicate}','marca','activo','verified','normal','${owner}');
 insert into public.kombax_perfil_gestores values('${a}','${editor}','activo','editor'),('${a}','${viewer}','activo','lectura');
 insert into public.kombax_showcase_marcas(id,perfil_directo_id,sujeto_tipo,nombre,estado,verificada) values('${providerA}','${a}','marca','DEMO A','publicada',true),('${providerB}','${b}','marca','DEMO B','publicada',true),('${providerD}','${duplicate}','marca','DEMO duplicado 1','publicada',true),('${providerD2}','${duplicate}','marca','DEMO duplicado 2','publicada',true);
 insert into public.kombax_showcase_elementos values('${id(100)}','${providerA}','publicado'),('${id(101)}','${providerA}','borrador'),('${id(102)}','${providerB}','publicado');`);
 await db.exec(await readFile(new URL('../supabase/deploy/core_2027_brand_showcase_provider_REVIEW.sql',import.meta.url),'utf8'));
 await actor(owner);await role('authenticated');let result=await call(a);same(result.id,providerA);same(result.perfil_directo_id,a);same(result.publicados,1);same(result.limite_visible,25);same(result.can_manage_commerce,true);same(result.catalog_unlimited,false);same(await call(draft),null);same(await call(duplicate),null);await denied(call(b),/KX_BRAND_SHOWCASE_DENIED/);await denied(call(c),/KX_BRAND_SHOWCASE_DENIED/);await denied(call(other),/KX_BRAND_SHOWCASE_DENIED/);await reset();
 await actor(editor);await role('authenticated');same((await call(a)).nombre,'DEMO A');same((await call(a)).can_manage_commerce,false);await denied(call(b),/KX_BRAND_SHOWCASE_DENIED/);await reset();
 await actor(viewer);await role('authenticated');await denied(call(a),/KX_BRAND_SHOWCASE_DENIED/);await reset();
 await db.exec(`insert into public.kombax_showcase_gestores values('${providerA}','${viewer}',true,'responsable')`);await actor(viewer);await role('authenticated');same((await call(a)).id,providerA);same((await call(a)).can_manage_commerce,true);await reset();
 await db.exec(`update public.kombax_showcase_gestores set activo=false where perfil_id='${viewer}'`);await role('authenticated');await denied(call(a),/KX_BRAND_SHOWCASE_DENIED/);await reset();
 // Zero, null, missing and unlimited capacity preserve the canonical contract.
 await actor(owner);await role('authenticated');
 for(const [fixture,expected,unlimited] of [[{total_limit:0,unlimited:false},0,false],[{},0,false],[{total_limit:null,unlimited:false},0,false],[{total_limit:null,unlimited:true},null,true],[{total_limit:100,unlimited:false},100,false]]){
  await db.query("select set_config('app.capacity',$1,false)",[JSON.stringify(fixture)]);const row=await call(a);same(row.limite_visible,expected);same(row.catalog_unlimited,unlimited);
 }await reset();
 for(const [column,value,restore] of [['estado','borrador','activo'],['estado','cerrado','activo'],['workflow_estado','draft','verified'],['moderacion_estado','limitado','normal'],['verificacion_estado','pendiente','verificado']]){
  await db.exec(`update public.perfiles_kombax_directos set ${column}='${value}' where id='${a}'`);await role('authenticated');await denied(call(a),/KX_BRAND_SHOWCASE_DENIED/);await reset();await db.exec(`update public.perfiles_kombax_directos set ${column}='${restore}' where id='${a}'`);
 }
 for(const value of ['borrador','suspendida','cerrada']){
  await db.exec(`update public.kombax_showcase_marcas set estado='${value}' where id='${providerA}'`);await role('authenticated');await denied(call(a),/KX_BRAND_SHOWCASE_DENIED/);await reset();
 }
 await db.exec(`update public.kombax_showcase_marcas set estado='publicada',verificada=false where id='${providerA}'`);await role('authenticated');await denied(call(a),/KX_BRAND_SHOWCASE_DENIED/);await reset();await db.exec(`update public.kombax_showcase_marcas set verificada=true where id='${providerA}'`);
 await db.exec(`update public.kombax_showcase_gestores set activo=true,rol='lectura' where perfil_id='${viewer}'`);await actor(viewer);await role('authenticated');await denied(call(a),/KX_BRAND_SHOWCASE_DENIED/);await reset();
 await db.exec(`update auth.users set banned_until=now()+ interval '1 minute' where id='${owner}'`);await actor(owner);await role('authenticated');await denied(call(a),/AUTH_REQUIRED/);await reset();
 await db.exec(`update auth.users set banned_until=null,is_anonymous=true where id='${owner}'`);await role('authenticated');await denied(call(a),/AUTH_REQUIRED/);await reset();
 await db.exec(`update auth.users set is_anonymous=false,deleted_at=now() where id='${owner}'`);await role('authenticated');await denied(call(a),/AUTH_REQUIRED/);await reset();
 await actor('');await role('authenticated');await denied(call(a),/AUTH_REQUIRED/);await reset();await role('anon');await denied(call(a),/permission denied/);await reset();
 same(Number((await db.query('select count(*) n from public.kombax_showcase_marcas')).rows[0].n),4);
 const meta=(await db.query("select prosecdef,provolatile,proconfig from pg_proc where oid='public.app_kx_brand_showcase_provider_v1(uuid)'::regprocedure")).rows[0];same(meta.prosecdef,true);same(meta.provolatile,'s');same(meta.proconfig,['search_path=""']);
 console.log('PASS',checks,'exact brand provider; role, revocation, deleted/banned/anonymous user, duplicate/missing provider, grants, no provisioning, immutable scope (isolated SQL fixture)');
}finally{await db.close();}
