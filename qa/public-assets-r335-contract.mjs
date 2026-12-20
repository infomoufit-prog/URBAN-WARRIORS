import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const db=new PGlite(),id=i=>'10000000-0000-4000-8000-'+String(i).padStart(12,'0');
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema kx_public_explorer_r316;create table kx_public_explorer_r316.modes(kind text primary key,enabled boolean);
 create schema kombax_moderation;create table kombax_moderation.content_state(channel text,content_id uuid,state text);
 create table public.kombax_eventos_publicos(id uuid primary key,nombre text,tipo text,municipio text,fecha_inicio timestamptz,fecha_fin timestamptz,estado text,resumen text,visibilidad text,publicado_en timestamptz,cartel_url text,banner_url text,descripcion text,lugar_nombre text);
 create table public.kombax_showcase_marcas(id uuid primary key,nombre text,estado text,sujeto_tipo text);
 create table public.kombax_showcase_categorias(id uuid primary key,nombre text,slug text);
 create table public.kombax_showcase_elementos(id uuid primary key,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,marca_id uuid,categoria_id uuid,estado text,publicado_en timestamptz,commerce_enabled boolean,safety_status text);
 create function public.app_kx_public_showcase_detail_r330(p_id uuid) returns table(id uuid) language sql stable as $$ select e.id from public.kombax_showcase_elementos e where e.id=p_id and e.resumen is not null $$;
 create function public.app_kx_public_events_explorer_r316(p_id uuid,p_query text,p_type text,p_limit integer,p_offset integer) returns table(id uuid,name text,kind text,city text,start_at timestamptz,end_at timestamptz,status text,summary text) language sql stable as $$ select e.id,e.nombre,e.tipo,e.municipio,e.fecha_inicio,e.fecha_fin,e.estado,e.resumen from public.kombax_eventos_publicos e where e.visibilidad='publico' and e.estado='publicado' and e.publicado_en<=now() and (p_id is null or e.id=p_id) $$;
 `);
 await db.exec(readFileSync('supabase/deploy/r335_public_assets_catalog.sql','utf8'));
 const q=(s,a=[])=>db.query(s,a);
 const poster='./assets/demo-events/noche-impacto-barcelona/poster.webp',banner='./assets/demo-events/noche-impacto-barcelona/banner.webp';
 for(const [n,v,status,post] of [[1,'publico','publicado',poster],[2,'privado','publicado',poster],[3,'publico','borrador',poster],[4,'publico','publicado','https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/sign/private/a.webp?token=secret']])await q("insert into public.kombax_eventos_publicos values($1,'Event','open','QA',now(),now(),$2,'Summary',$3,now(),$4,$5,'Description','Venue')",[id(n),status,v,post,banner]);
 await q("insert into public.kombax_showcase_marcas values($1,'Normal','publicada','club'),($2,'Club DEMO','publicada','club'),($3,'Draft','borrador','club'),($4,'Professional','publicada','profesional')",[id(100),id(101),id(102),id(103)]);
 await q("insert into public.kombax_showcase_categorias values($1,'Equipment','equipamiento'),($2,'Services','servicios')",[id(200),id(201)]);
 const add=(n,{brand=id(100),category=id(200),slug='item-'+n,name='Product '+n,summary='Summary',status='publicado',sale=false,safety='allowed',date='2026-01-01'}={})=>q("insert into public.kombax_showcase_elementos values($1,$2,$3,$4,null,'https://example.invalid/a.webp',10,'EUR',$5,$6,$7,$8,$9,$10)",[id(n),slug,name,summary,brand,category,status,date,sale,safety]);
 await add(10);await add(11,{brand:id(101)});await add(12,{brand:id(101),summary:null});await add(13,{brand:id(101),sale:true});await add(14,{name:'[QA TEST] item'});await add(15,{status:'borrador'});await add(16,{brand:id(102)});await add(17,{category:id(201)});await add(18,{safety:'blocked'});await add(19,{date:'2099-01-01'});await add(20,{brand:id(103)});await add(21);await q("insert into kombax_moderation.content_state values('showcase',$1,'hidden')",[id(21)]);
 await db.exec('set role anon');
 const events=(await q('select * from public.app_kx_public_event_visuals_r335()')).rows;
 assert.equal(events.length,2);assert.equal(events.find(x=>x.id===id(1)).poster_url,poster);assert.equal(events.find(x=>x.id===id(4)).poster_url,null);
 assert.equal((await q('select * from public.app_kx_public_event_visuals_r335($1)',[id(2)])).rows.length,0);
 const rows=(await q('select * from public.app_kx_public_showcase_browse_r335()')).rows;
 assert.deepEqual(rows.map(x=>x.id),[id(12),id(11),id(10)]);
 assert.equal(rows[0].demo,true);assert.equal(rows[0].can_continue,false);assert.equal(rows[1].can_continue,false);assert.equal(rows[2].can_continue,true);
 assert.equal((await q('select * from public.app_kx_public_showcase_browse_r335(p_cursor=>$1,p_cursor_id=>$2,p_limit=>1)',[rows[0].publicado_en,rows[0].id])).rows[0].id,id(11));
 for(const n of [13,14,15,16,17,18,19,20,21])assert.equal((await q('select * from public.app_kx_public_showcase_browse_r335($1)',[id(n)])).rows.length,0);
 assert(!Object.keys(rows[0]).some(k=>/contact|visitar|stock|supplier|manufacturer/.test(k)));
 await assert.rejects(q('select * from public.kombax_showcase_elementos'),/permission denied/i);
 console.log('PASS R335 public event assets, private/signed denied, published demo labels, no commercial continuation, pagination and moderation');
}finally{await db.close();}
