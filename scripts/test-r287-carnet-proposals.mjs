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
await db.exec(`create table public.perfiles(id uuid primary key);
create table public.clubes(id uuid primary key,nombre text,activo boolean);
create table public.socios(club_id uuid,perfil_id uuid,estado text,kombax_acceso_estado text,kombax_acceso_modo text);
create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text);
alter table public.kx_sport_athletes_r280 alter column id set default gen_random_uuid(), alter column visible set default false, add unique(account_id);
insert into public.perfiles select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,8) n;`);
for(const [n,type] of [[1,'competidor'],[2,'competidor'],[4,'federacion']]) {
 await run("insert into public.perfiles_kombax_directos values($1,$2,$3,'activo','verificado',$4)",[id(100+n),type+' '+n,type,id(n)]);
 if(n<3)await run("insert into public.kombax_account_private_r117 values($1,current_date-make_interval(years=>$2))",[id(n),n===1?25:17]);
}
for(const n of [3,5]){
 await run("insert into public.clubes values($1,$2,true)",[id(n),'Club QA '+n]);
 await run("insert into public.miembros_club values($1,$1,true,'direccion')",[id(n)]);
 for(const a of [1,2]) await run("insert into public.socios values($1,$2,'activo','activo','alumno')",[id(n),id(a)]);
}
await db.exec(await fs.readFile('supabase/migration_archive/R306_no_ejecutar/20261215202100_kombax_carnet_links_r280.sql','utf8'));
await db.exec(await fs.readFile('supabase/migration_archive/R306_no_ejecutar/20261217192500_kx_sport_card_proposals_r287.sql','utf8'));
const roster=(n,k='club')=>value('select kx_sport_card_roster_r287($1,$2) v',[id(n),k]);
const propose=(n,a=1,k='club')=>value('select kx_sport_card_propose_r287($1,$2,$3,$4) v',[id(n),k,id(100+a),'Nombre QA']);
const decide=(p,a)=>value('select kx_sport_card_decide_r287($1,$2) v',[p,a]);
const visibility=(p,show)=>value('select kx_sport_card_visibility_r287($1,$2) v',[p,show]);
const meta=(a)=>value('select kx_sport_card_collaboration_r287($1) v',[a]);
await db.exec('set role authenticated');
await actor(6);ok((await roster(3)).length===0,'unauthorized roster empty');await assert.rejects(propose(3),/NOT_AUTHORIZED/);
await actor(3);ok((await roster(3)).length===1,'roster only adult linked');await assert.rejects(propose(3,2),/NOT_AUTHORIZED/);
const p=await propose(3);ok(p===await propose(3),'idempotent proposal');
await assert.rejects(decide(p,'accepted'),/NOT_AUTHORIZED/);
await actor(1);const card=await decide(p,'accepted');ok(!!card,'athlete creates private card by approval');
await actor(6);ok(await meta(card)===null,'unpublished metadata hidden');
await actor(1);ok((await meta(card)).collaborating_clubs.length===0,'accepted starts private');await visibility(p,true);
await actor(5);const other=await propose(5);
await actor(1);ok((await meta(card)).collaborating_clubs.length===1,'no pending affiliations exposed');
ok(await decide(other,'accepted')===card,'same card across clubs');
await visibility(other,true);ok((await meta(card)).collaborating_clubs.length===2,'multiple athlete-approved collaborators');
ok((await meta(card)).creation_origin.id===id(3),'first origin immutable');
await actor(4);await assert.rejects(propose(104,1,'federacion'),/NOT_AUTHORIZED/);
await db.exec('reset role');await run("insert into public.kx_sport_licenses_r280 values($1,$2,'competitor','verified',current_date-10,current_date+10,'Boxeo')",[id(104),card]);
await db.exec('set role authenticated');await actor(4);ok((await roster(104,'federacion')).length===1,'verified federation roster via existing license');
const fed=await propose(104,1,'federacion');
await actor(1);ok(await decide(fed,'accepted')===card,'federation proposal does not issue or overwrite card');
await decide(p,'withdrawn');ok((await meta(card)).creation_origin===null&&(await meta(card)).collaborating_clubs.length===1,'withdrawal hides origin and relationship');
console.log('RESULT '+count+'/'+count+' PASS');
}finally{await db.close();}
