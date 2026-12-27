import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();const uid=n=>`10000000-0000-4000-8000-${String(n).padStart(12,'0')}`;let count=0;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kombax_marketplace;create schema kombax_moderation;create schema kombax_payments;create schema kombax_commercial;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('fixture.jwt',true),'')::jsonb,'{}')$$;
 create table public.kombax_showcase_marcas(id uuid primary key,nombre text,estado text,sujeto_tipo text,ready boolean);
 create table public.kombax_showcase_categorias(id uuid primary key,nombre text,slug text);
 create table public.kombax_showcase_elementos(id uuid primary key,marca_id uuid,categoria_id uuid,estado text,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,publicado_en timestamptz,demo boolean,safety_status text,commerce_enabled boolean,precio_venta numeric,stock integer);
 create table kombax_payments.connected_accounts(subject_type text,subject_id uuid,status text,charges_enabled boolean,payouts_enabled boolean,configuration_compatible boolean,charge_model text,card_payments_status text);
 create table kombax_payments.payment_method_preferences_r80(subject_type text,subject_id uuid,card_enabled boolean);
 create table kombax_payments.showcase_stock_holds_v1(id uuid,state text,provider_started_at timestamptz,expires_at timestamptz);
 create table kombax_payments.showcase_stock_hold_items_v1(hold_id uuid,product_id uuid,variant_key jsonb,quantity int);
 create function kombax_commercial.provider_commerce_allowed_r64(p_provider uuid) returns boolean language sql stable as $$select p_provider is not null$$;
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
 await db.exec(`alter table public.kombax_showcase_elementos add column fulfillment text default 'physical', add column variantes jsonb default '[]';
 insert into kombax_payments.connected_accounts values('showcase_provider','${b}','active',true,true,true,'direct','active');
 insert into kombax_payments.payment_method_preferences_r80 values('showcase_provider','${b}',true);`);
 for(const n of [11,12,13,14,15,16])await item2(n);
 async function item2(n){await db.query(`insert into public.kombax_showcase_elementos (id,marca_id,categoria_id,estado,slug,nombre,resumen,moneda,publicado_en,safety_status,commerce_enabled,precio_venta,stock) values($1,$2,$3,'publicado',$4,'Producto válido','Resumen válido','EUR','2026-01-01','allowed',true,20,10)`,[uid(n),b,category,'item-'+n]);}
 await db.exec(`update public.kombax_showcase_elementos set precio_venta=0 where id='${uid(11)}';update public.kombax_showcase_elementos set moneda='USD' where id='${uid(12)}';update public.kombax_showcase_elementos set variantes='[{"size":"M","stock":0}]' where id='${uid(13)}';update public.kombax_showcase_elementos set stock=null,fulfillment='digital',variantes='{}' where id='${uid(14)}';update public.kombax_showcase_elementos set stock=null,variantes='{}' where id='${uid(15)}';
 insert into kombax_payments.showcase_stock_holds_v1 values('${uid(100)}','held',null,'2099-01-01');insert into kombax_payments.showcase_stock_hold_items_v1 values('${uid(100)}','${uid(16)}',null,10);`);
 const sql=await readFile('supabase/deploy/core_2027_showcase_sale_readiness_v3_REVIEW.sql','utf8');await db.exec(sql);
 await db.exec('set role anon');
 const modes=await query('select id,commercial_mode,commercial_pending_reason,can_continue from public.app_kx_public_showcase_browse_v3()');const map=Object.fromEntries(modes.map(x=>[x.id,x]));
 for(const [n,mode,reason] of [[1,'showcase',null],[2,'sale_pending','salePendingPayment'],[3,'sale',null],[4,'demo',null],[5,'sale_pending','salePendingStock'],[11,'sale_pending','salePendingPrice'],[12,'sale_pending','salePendingPrice'],[13,'sale_pending','salePendingStock'],[14,'sale',null],[15,'sale_pending','salePendingStock'],[16,'sale_pending','salePendingStock']]){check(map[uid(n)]?.commercial_mode===mode,`mode ${n}`);check(map[uid(n)]?.commercial_pending_reason===reason,`reason ${n}`);}
 await db.exec('reset role');await db.exec('update kombax_payments.payment_method_preferences_r80 set card_enabled=false');check((await query('select commercial_pending_reason from public.app_kx_public_showcase_browse_v3($1)',[uid(3)]))[0].commercial_pending_reason==='salePendingPayment','card preference');
 await db.exec('update kombax_payments.payment_method_preferences_r80 set card_enabled=true;update kombax_payments.connected_accounts set configuration_compatible=false');check((await query('select commercial_pending_reason from public.app_kx_public_showcase_browse_v3($1)',[uid(3)]))[0].commercial_pending_reason==='salePendingPayment','configuration');
 await db.exec('create or replace function kombax_commercial.provider_commerce_allowed_r64(p_provider uuid) returns boolean language sql stable as $$select false$$');check((await query('select commercial_pending_reason from public.app_kx_public_showcase_browse_v3($1)',[uid(3)]))[0].commercial_pending_reason==='salePendingPlan','plan');
 check((await query("select has_function_privilege($1,$2,'EXECUTE') allowed",['anon','public.app_kx_public_showcase_browse_v3(uuid,text,text,timestamptz,uuid,integer)']))[0].allowed,'public read grant');
 console.log(`PASS ${count}: v3 price, stock/holds, variant, plan, payment preferences/config, demo and storefront isolation.`);
}finally{await db.close()}
