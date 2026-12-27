import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();const uid=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;let count=0;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kombax_marketplace;create schema kombax_moderation;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}')$$;
 create table public.kombax_showcase_marcas(id uuid primary key,nombre text,estado text,sujeto_tipo text,ready boolean);
 create table public.kombax_showcase_categorias(id uuid primary key,nombre text,slug text);
 create table public.kombax_showcase_elementos(id uuid primary key,marca_id uuid,categoria_id uuid,estado text,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,publicado_en timestamptz,demo boolean,safety_status text,commerce_enabled boolean,precio_venta numeric,stock integer);
 create table kombax_moderation.content_state(channel text,content_id uuid,state text);
 create table public.perfiles(id uuid primary key,nombre text,apellidos text);
 create table public.kombax_showcase_inquiries_r58(id uuid primary key default gen_random_uuid(),elemento_id uuid,marca_id uuid,account_id uuid,estado text default 'abierta',actualizada_en timestamptz,unique(elemento_id,account_id));
 create table public.kombax_showcase_inquiry_messages_r58(id uuid primary key default gen_random_uuid(),inquiry_id uuid,autor_perfil_id uuid,texto text);
 create function kombax_marketplace.seller_ready_r627(p_provider uuid) returns boolean language sql stable as $$select ready from public.kombax_showcase_marcas where id=p_provider$$;
 create function public.app_kx_public_showcase_detail_r330(p_id uuid) returns table(id uuid) language sql stable as $$select e.id from public.kombax_showcase_elementos e where e.id=p_id and e.estado='publicado'$$;`);
 for(const name of ['app_kombax_showcase_inquiry_request_r58','app_kx_public_showcase_browse_r335'])await db.exec(await readFile(`scripts/fixtures/showcase-buyer/${name}.sql`,'utf8'));
 const check=(v,m)=>{assert.ok(v,m);count++};
 const query=(sql,params=[])=>db.query(sql,params).then(x=>x.rows);
 const migration=await readFile('supabase/deploy/core_2027_showcase_buyer_catalog_mode_REVIEW.sql','utf8');await db.exec(migration);
 const [a,b,d,service]=[80,81,82,83].map(uid);const category=uid(90);
 await db.exec(`insert into public.kombax_showcase_categorias values('${category}','Equipamiento','equipamiento');insert into public.kombax_showcase_marcas values('${a}','Marca A','publicada','club',false),('${b}','Marca B','publicada','marca',true),('${d}','Marca DEMO','publicada','club',false),('${service}','Profesional A','publicada','profesional',false);`);
 async function item(n,provider,commerce,extra={}){await db.query(`insert into public.kombax_showcase_elementos values($1,$2,$3,$4,$5,$6,$7,$8,null,10,'EUR',$9,false,$10,$11,20,$12)`,[uid(n),provider,category,extra.status||'publicado',extra.slug||`item-${n}`,`Producto ${n}`,'Descripción válida','Ficha completa',extra.future?'2099-01-01':'2026-01-01',extra.safety||'allowed',commerce,extra.stock??10]);}
 await item(1,a,false);await item(2,a,true);await item(3,b,true);await item(4,d,false);await item(5,b,true,{stock:0});await item(6,a,false,{future:true});await item(7,a,false,{safety:'blocked'});await item(8,a,false,{status:'borrador'});await item(9,a,false);await item(10,service,false);await db.exec(`insert into kombax_moderation.content_state values('showcase','${uid(9)}','hidden');`);
 await db.exec('set role anon');const modes=await query(`select id,commercial_mode,can_continue from public.app_kx_public_showcase_browse_v2()`);check(modes.length===5,'public authority');const map=Object.fromEntries(modes.map(x=>[x.id,x]));for(const [n,mode] of [[1,'showcase'],[2,'sale_pending'],[3,'sale'],[4,'demo'],[5,'sale_pending']])check(map[uid(n)]?.commercial_mode===mode,mode);check(map[uid(4)].can_continue===false,'demo remains read only');
 await assert.rejects(query('select public.app_kombax_showcase_inquiry_request_r58($1,$2)',[uid(1),'Una consulta válida']),/permission denied/);count++;await db.exec('reset role');
 await db.query(`select set_config('fixture.uid',$1,false)`,[uid(50)]);await db.exec('set role authenticated');
 const request=n=>query('select public.app_kombax_showcase_inquiry_request_r58($1,$2) result',[uid(n),'Una consulta válida']);
 for(const n of [1,2,3,5,10])check((await request(n))[0].result.ok===true,`allowed inquiry ${n}`);
 for(const n of [4,6,7,8,9,99]){await assert.rejects(request(n),/SHOWCASE_ITEM_NOT_PUBLIC/);count++;}
 await db.query(`select set_config('fixture.jwt','{"is_anonymous":true}',false)`);await assert.rejects(request(1),/AUTH_REQUIRED/);count++;await db.exec('reset role');
 check((await query('select count(*)::int n from public.kombax_showcase_inquiry_messages_r58'))[0].n===5,'only five valid writes');await assert.rejects(db.exec(migration),/SHOWCASE_BUYER_BASE_DRIFT/);count++;
 console.log(`PASS ${count}: exact migration hash guard, public mode classifications, sale-disabled consultation, anonymous/DEMO/hidden/future/unsafe/draft denied; service allowed; history unchanged.`);
}finally{await db.close()}
