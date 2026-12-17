import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.KX_TEST_PGLITE||'@electric-sql/pglite');
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const run=(s,p=[])=>db.query(s,p); const value=async(s,p=[]) => (await run(s,p)).rows[0]?.v;
const actor=async n=>run("select set_config('qa.uid',$1,false)",[n?id(n):'']);
let count=0;const ok=(b,msg)=>{assert.ok(b,msg);console.log('PASS '+(++count)+' '+msg);};
try{
await db.exec(`create role authenticated;create role anon;
create schema auth;create schema storage;grant usage on schema storage,auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;
create table public.perfiles_kombax_directos(id uuid primary key,nombre_publico text,tipo text,estado text,verificacion_estado text,perfil_id uuid);
create table public.kx_sport_athletes_r280(id uuid primary key,account_id uuid,competitor_id uuid,display_name text,visible boolean);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table public.kx_sport_audit_r280(actor uuid,athlete_id uuid,issuer_id uuid,operation text);
create table public.kx_sport_licenses_r280(issuer_id uuid,athlete_id uuid,kind text,status text,valid_from date,valid_until date,discipline text);
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
create table storage.objects(bucket_id text,name text,primary key(bucket_id,name));
alter table storage.objects enable row level security; grant select,insert,delete on storage.objects to authenticated;
create function public.kx_sport_issuer_authorized_r280(p_issuer uuid) returns boolean language sql stable as $$select exists(select 1 from public.perfiles_kombax_directos d where d.id=p_issuer and d.perfil_id=auth.uid() and d.tipo='federacion' and d.estado='activo' and d.verificacion_estado='verificado')$$;
create function public.kx_sport_discipline_key_r280(v text) returns text language sql immutable as $$select trim(lower(coalesce(v,'')))$$;
create function public.kx_sport_card_geo_r280(p_id uuid) returns jsonb language sql stable as $$select jsonb_build_object('id',a.id,'name',a.display_name) from public.kx_sport_athletes_r280 a join public.kombax_account_private_r117 p on p.perfil_id=a.account_id where auth.uid() is not null and a.id=p_id and a.visible and p.fecha_nacimiento<=(current_date-interval '18 years')::date$$;`);
for(const [n,type,verified] of [[1,'competidor','verificado'],[2,'competidor','verificado'],[3,'club','verificado'],[4,'federacion','verificado'],[5,'federacion','verificado'],[6,'club','pendiente']]) {
 await run("insert into public.perfiles_kombax_directos values($1,$2,$3,'activo',$4,$5)",[id(100+n),type+' '+n,type,verified,id(n)]);
 if(n<=2){await run('insert into public.kx_sport_athletes_r280 values($1,$2,$3,$4,true)',[id(n+200),id(n),id(n+100),'Fighter '+n]);await run("insert into public.kombax_account_private_r117 values($1,current_date-interval '25 years')",[id(n)]);}
}
await db.exec(await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20261215202100_kombax_carnet_links_r280.sql',import.meta.url),'utf8'));
const media=id(201)+'/'+id(801)+'.jpg',legacy=id(201)+'/'+id(802)+'.jpg',other=id(202)+'/'+id(801)+'.jpg';
const owns=(path,w)=>value('select public.kx_sport_portrait_allowed_r280($1,$2) v',[path,w]);
const portrait=(a,k)=>value('select kx_sport_portrait_set_r280($1,$2) v',[a,k]);
const card=a=>value('select kx_sport_card_extensions_r280($1) v',[a]);
const objects=()=>value("select count(*)::int v from storage.objects where bucket_id='kx-sport-carnet'");
await actor(1);ok(await owns(media,true)&&!await owns(other,true)&&!await owns(media.replace('.jpg','.svg'),true),'write path constrained to own carnet and JPEG');
await db.exec('set role authenticated');await run("insert into storage.objects values('kx-sport-carnet',$1)",[media]);await run("insert into storage.objects values('kx-sport-carnet',$1)",[legacy]);await assert.rejects(run("insert into storage.objects values('kx-sport-carnet',$1)",[other]),/row-level security/);await db.exec('reset role');ok(true,'storage policy rejects cross-carnet upload');
await assert.rejects(portrait(id(201),other),/INVALID_PORTRAIT/);
await portrait(id(201),media);await actor(2);ok(await owns(media,false)&&!await owns(legacy,false)&&!await owns(media,true),'visitors can sign only the active authorized photo');
await db.exec('set role authenticated');ok(await objects()===1,'private media listings only expose current visible image');await db.exec('reset role');
await run('update kx_sport_athletes_r280 set visible=false where id=$1',[id(201)]);ok(!await owns(media,false)&&await card(id(201))===null,'hidden carnet immediately blocks fresh signing and detail');
await actor(1);ok(await portrait(id(201),null)===media,'photo removal returns old file for cleanup');
await run('update kx_sport_athletes_r280 set visible=true where id=$1',[id(201)]);
const club=(a,c)=>value('select kx_sport_link_club_r280($1,$2) v',[a,c]);
await club(id(201),id(103));ok((await card(id(201))).linked_club.source==='declared_by_athlete','club association is declarative, not membership verification');
await assert.rejects(club(id(201),id(106)),/CLUB_NOT_AVAILABLE/);
await assert.rejects(club(id(202),id(103)),/NOT_AUTHORIZED/);ok(true,'club target and ownership validated');
const request=(a,f,d)=>value('select kx_sport_request_federation_r280($1,$2,$3) v',[a,f,d]);
const resolve=(r,s)=>value('select kx_sport_resolve_federation_r280($1,$2) v',[r,s]);
const req=await request(id(201),id(104),'Boxeo');ok(req===await request(id(201),id(104),'Boxeo'),'federation request idempotent');
await actor(5);await assert.rejects(resolve(req,'linked'),/NOT_AUTHORIZED/);
await actor(4);await assert.rejects(resolve(req,'linked'),/VERIFIED_LICENSE_REQUIRED/);
ok(true,'wrong issuer and unverified license cannot link');
await run("insert into public.kx_sport_licenses_r280 values($1,$2,'competitor','verified',current_date-10,current_date+10,'Boxeo')",[id(104),id(201)]);
ok(await resolve(req,'linked'),'issuer links only after its valid license exists');
await actor(2);const hidden=await value('select kx_sport_federation_requests_r280(null) v');ok(hidden.length===0,'another athlete cannot see requests');
await db.exec('set role authenticated');await assert.rejects(run('select * from public.kx_sport_link_requests_r280'),/permission denied/);await db.exec('reset role');ok(true,'direct request table access denied');
await actor(null);ok(!await owns(media,false),'anonymous storage access denied');
console.log('RESULT '+count+'/'+count+' PASS · storage and federation fixtures');
}finally{await db.close();}

