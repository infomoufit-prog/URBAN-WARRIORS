import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const {openIsolatedPg}=await import(process.env.KX_PG_HELPER||'./test-embedded-pg-helper.mjs');
const dir=process.env.KX_MEDIA_VIS_DIR?new URL('file://'+process.env.KX_MEDIA_VIS_DIR.replace(/\/$/,'')+'/'):new URL('../docs/review/',import.meta.url);
const read=n=>readFile(new URL('event-public-linked-media-visibility-20256_'+n+'.sql',dir),'utf8');
const [pre,review,rollback]=await Promise.all(['PREFLIGHT','REVIEW','ROLLBACK'].map(read));
const old=[...rollback.matchAll(/CREATE OR REPLACE FUNCTION [\s\S]*?\$function\$;/g)].map(x=>x[0]);assert.equal(old.length,8);
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),v=n=>"'"+id(n)+"'::uuid";
const {db}=await openIsolatedPg({label:'kx-event-linked-media-visibility'});const run=sql=>db.exec(sql),q=sql=>db.query(sql);let count=0;
const pass=(s)=>{count++;console.log('PASS '+s)};
try{
await run(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_event_model_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select coalesce(current_setting('fixture.live',true),'true')='true'$$;
create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql stable as $$select auth.uid()=${v(900)} and $1=${v(1)}$$;
create function public.app_kombax_evento_contexto_gestion_v171(uuid,uuid) returns table(puede_gestionar boolean) language sql stable as $$select public.app_kombax_evento_puede_gestionar_v160($1) and $2=${v(901)}$$;
create function public.app_kombax_event_can_view_v236(uuid) returns boolean language sql stable as $$select true$$;
create table kx_event_model_private.settings(event_id uuid,event_class text);
create table public.kombax_eventos_publicos(id uuid primary key,visibilidad text,estado text);
create table public.kombax_evento_participantes_publicos(id uuid primary key,evento_id uuid,competidor_social_profile_id uuid,estado_inscripcion text,visible_publico boolean);
create table public.kombax_evento_combates_publicos(id uuid primary key,evento_id uuid,participante_a_id uuid,participante_b_id uuid,visible_publico boolean,estado text);
create table public.kombax_evento_media(id uuid primary key,evento_id uuid,combate_id uuid,competidor_social_profile_id uuid,tipo text default 'foto',storage_bucket text default 'kombax-events-media',storage_path text,external_url text,mime_type text default 'image/jpeg',titulo text default '',descripcion text default '',estado text default 'visible',destacado boolean default false,allow_download boolean default false,orden smallint default 1,expires_at timestamptz,creado_en timestamptz default now(),momento text default 'evento',bytes bigint default 10,width integer default 10,height integer default 10,duration_seconds numeric,media_presentation jsonb default '{}',source_kind text,source_id uuid);
insert into public.kombax_eventos_publicos values(${v(1)},'publico','en_curso'),(${v(2)},'publico','en_curso');
insert into public.kombax_evento_participantes_publicos values(${v(11)},${v(1)},${v(31)},'aceptada',true),(${v(12)},${v(1)},${v(32)},'aceptada',true),(${v(13)},${v(1)},${v(33)},'aceptada',false),(${v(14)},${v(1)},${v(34)},'pendiente',true),(${v(21)},${v(2)},${v(33)},'aceptada',true),(${v(22)},${v(2)},${v(32)},'aceptada',true);
insert into public.kombax_evento_combates_publicos values(${v(41)},${v(1)},${v(11)},${v(12)},true,'finalizado'),(${v(42)},${v(1)},${v(11)},${v(13)},true,'finalizado'),(${v(43)},${v(1)},${v(11)},${v(14)},true,'finalizado'),(${v(44)},${v(1)},${v(11)},${v(12)},false,'finalizado'),(${v(45)},${v(1)},${v(11)},${v(12)},true,'cancelado'),(${v(46)},${v(2)},${v(21)},${v(22)},true,'finalizado');
insert into public.kombax_evento_media(id,evento_id,combate_id,competidor_social_profile_id,storage_path) values
(${v(101)},${v(1)},null,null,'generic'),(${v(102)},${v(1)},${v(41)},null,'public-bout'),(${v(103)},${v(1)},${v(42)},null,'hidden-bout'),(${v(104)},${v(1)},null,${v(33)},'hidden-profile'),(${v(105)},${v(1)},null,${v(31)},'public-profile'),(${v(106)},${v(1)},${v(46)},null,'cross-event'),(${v(107)},${v(1)},${v(43)},null,'pending'),(${v(108)},${v(1)},${v(44)},null,'private-fight'),(${v(109)},${v(1)},${v(45)},null,'cancelled'),(${v(110)},${v(1)},null,${v(99)},'unknown-profile'),(${v(111)},${v(1)},null,null,'shared-thumb'),(${v(112)},${v(1)},${v(41)},${v(31)},'exact-both');
insert into public.kombax_evento_media(id,evento_id,tipo,storage_path,external_url,source_kind,source_id) values
(${v(113)},${v(1)},'foto_referencia',null,'https://fixture.invalid/hidden.jpg','participant',${v(13)}),
(${v(114)},${v(1)},'foto_referencia',null,'https://fixture.invalid/visible.jpg','participant',${v(11)}),
(${v(115)},${v(1)},'foto_referencia',null,'https://fixture.invalid/cross-event.jpg','participant',${v(21)}),
(${v(116)},${v(1)},'foto_referencia',null,'https://fixture.invalid/poster.jpg','poster',${v(1)});
update public.kombax_evento_media set media_presentation='{"cover_storage_bucket":"kombax-events-media","cover_storage_path":"hidden-cover","thumb_storage_bucket":"kombax-events-media","thumb_storage_path":"hidden-thumb","thumbnail_storage_bucket":"kombax-events-media","thumbnail_storage_path":"shared-thumb"}' where id=${v(103)};
`);
for(const def of old)await run(def);
const sig=['app_kombax_evento_media_v165_20212_base(uuid)','app_kombax_evento_media_v175_20212_base(uuid,uuid)','app_kombax_evento_media_asset_v165_20212_base(uuid)','app_kombax_evento_media_asset_v251_20212_base(uuid,text)','app_kombax_evento_media_asset_v252(uuid,text)','app_kombax_evento_media_asset_v253_20212_base(uuid,text)','app_kombax_evento_media_public_path_v165_20212_base(text)','app_kx_event_fed_storage_guard_v1(text,boolean)'];
for(const name of sig)await run('revoke all on function public.'+name+' from public;');
for(const i of [2,3])await run('grant execute on function public.'+sig[i]+' to service_role;');
await run('grant execute on function public.'+sig[4]+' to anon,authenticated;grant execute on function public.'+sig[7]+' to authenticated;');
await run(pre);pass('exact prior body/owner/ACL preflight');await run(review);
const list=async(name)=>{const a=name===sig[0]?v(1):v(1)+',null';return (await q('select id from public.'+name.split('(')[0]+'('+a+') order by id')).rows.map(x=>x.id)};
const rowCount=async(name,args)=>Number((await q('select count(*) n from public.'+name.split('(')[0]+'('+args+')')).rows[0].n);
const bool=async(name,args)=>(await q('select public.'+name.split('(')[0]+'('+args+') b')).rows[0].b;
const viewer=async(n)=>run("select set_config('fixture.uid','"+(n?id(n):"")+"',false)");
await viewer(null);
for(const name of sig.slice(0,2)){assert.deepEqual(await list(name),[101,102,105,112,114,116].map(id));pass('ordinary list retains generic/unrelated/exact-visible and omits hidden associations '+name)}
for(let i=2;i<=5;i++){const name=sig[i],a=n=>v(n)+(i===2?'':",'asset'");assert.equal(await rowCount(name,a(101)),1);assert.equal(await rowCount(name,a(102)),1);assert.equal(await rowCount(name,a(114)),1);assert.equal(await rowCount(name,a(116)),1);for(const n of [103,104,106,107,108,109,110,111,113,115])assert.equal(await rowCount(name,a(n)),0);pass('asset resolver hides linked media and shared derivative alias '+name);}
for(const [i,variant] of [[3,'cover'],[4,'cover'],[4,'thumbnail'],[5,'cover'],[5,'thumb']]){assert.equal(await rowCount(sig[i],v(103)+",'" +variant+"'"),0);pass('hidden linked derivative denied '+i+'/'+variant)}
for(const path of ['hidden-bout','hidden-cover','hidden-thumb','shared-thumb'])assert.equal(await bool(sig[7],"'"+path+"',false"),false);
assert.equal(await bool(sig[7],"'generic',false"),true);assert.equal(await bool(sig[7],"'hidden-bout',true"),true);pass('storage restrictive guard prevents new read/signing of primary + all derivative naming, no write change');
assert.equal(await bool(sig[6],"'hidden-bout'"),false);assert.equal(await bool(sig[6],"'generic'"),true);pass('public path resolution not a bypass');
await viewer(900);
for(const name of sig.slice(0,2))assert.equal((await list(name)).length,16);
for(const i of [3,4,5])assert.equal(await rowCount(sig[i],v(103)+",'asset'"),1);
assert.equal(await bool(sig[7],"'hidden-cover',false"),true);pass('permitted management retains own album and uploads');
await run("select set_config('fixture.live','false',false)");for(const i of [3,4,5])assert.equal(await rowCount(sig[i],v(103)+",'asset'"),0);assert.equal(await bool(sig[7],"'hidden-cover',false"),false);pass('revoked manager session cannot newly resolve hidden associated image');
await viewer(null);await run("select set_config('fixture.live','true',false)");
await run("update public.kombax_evento_participantes_publicos set visible_publico=false where id="+v(11));assert.equal(await rowCount(sig[5],v(102)+",'asset'"),0);assert.equal(await rowCount(sig[5],v(105)+",'asset'"),0);assert.equal(await rowCount(sig[5],v(114)+",'asset'"),0);assert.deepEqual(await list(sig[1]),[101,116].map(id));pass('later visibility withdrawal denies next metadata/asset call without mutating album');
await run(rollback);await run(pre);assert.ok((await list(sig[1])).length>1);pass('rollback restores exact former definitions and ACL');
console.log(count+' checks PASS; synthetic catalog test, no live signing');
}finally{await db.close();}
