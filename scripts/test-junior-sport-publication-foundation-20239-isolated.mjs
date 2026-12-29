import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(), e=s=>db.exec(s), q=async s=>(await db.query(s)).rows[0].v;
const id=n=>'90000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),G=id(2),O=id(3),C=id(4),S=id(5),D=id(6),L=id(7),R=id(8),P=id(9),S2=id(10);
let tests=0; const eq=(x,y)=>{ assert.deepEqual(x,y);tests++ }, deny=async(s)=>{await assert.rejects(()=>db.exec(s));tests++};
try{
await e(`
create role anon;create role authenticated;create role service_role;
create schema kx_club_card_private;
create table public.perfiles(id uuid primary key);
create table public.clubes(id uuid primary key,activo boolean);
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,kombax_acceso_estado text,kombax_acceso_modo text,fecha_nacimiento date);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,fecha_nacimiento_verificada date,verificacion_estado text,estado text,moderacion_estado text);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date,actualizado_en timestamptz);
create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text);
create table guardian_fixture(id uuid,club uuid,socio uuid,actor uuid,link uuid,active boolean);
create function kx_club_card_private.today() returns date language sql stable as $$select current_date$$;
create function kx_club_card_private.account_valid(x uuid) returns boolean language sql stable as $$select exists(select 1 from public.perfiles where id=x)$$;
create function kx_club_card_private.member_valid(c uuid,s uuid) returns boolean language sql stable as $$select exists(select 1 from public.socios a join public.clubes b on a.club_id=b.id where a.id=s and a.club_id=c and a.estado='activo' and a.kombax_acceso_estado='activo' and b.activo)$$;
create function kx_club_card_private.guardian_current(r uuid,c uuid,s uuid,g uuid) returns boolean language sql stable as $$select exists(select 1 from public.guardian_fixture where id=r and club=c and socio=s and actor=g and active)$$;
create function kx_club_card_private.guardian_link(c uuid,s uuid,g uuid) returns uuid language sql stable as $$select link from public.guardian_fixture where club=c and socio=s and actor=g and active$$;
insert into public.perfiles values('${A}'),('${G}'),('${O}');
insert into public.clubes values('${C}',true);
insert into public.socios values('${S}','${C}','${A}','activo','activo','alumno',current_date-interval '16 years');
insert into public.perfiles_kombax_directos values('${D}','${A}',current_date-interval '16 years','verificado','activo','normal');
insert into public.kombax_account_private_r117 values('${A}',current_date-interval '16 years','2026-01-01');
insert into public.miembros_club values('${C}','${A}',true,'alumno');
insert into guardian_fixture values('${R}','${C}','${S}','${G}','${L}',true);
`);
await e(fs.readFileSync('supabase/deploy/core_2027_junior_sport_publication_foundation_REVIEW.sql','utf8'));
await e(`insert into kx_junior_sport_private.review(account_id,club_id,socio_id,revision,verified_dob,account_epoch,identity_source,guardian_id,guardian_link,guardian_request,guardian_authority_ref,guardian_authority_expires,owner_reviewed_by,owner_reviewed_at,expires_at,holder_assent_at,guardian_authorization_at,policy_version,discipline,age_category,registered_results,wins,losses,draws) values('${A}','${C}','${S}',1,current_date-interval '16 years','2026-01-01','${D}','${G}','${L}','${R}','${P}',now()+interval '2 months','${O}',now()-interval '2 days',now()+interval '1 month',now()-interval '1 day',now()-interval '1 day','junior-public-sport-20239-v1','boxeo','juvenil',3,2,1,0)`);
const current=()=>q(`select kx_junior_sport_private.current_review('${A}') v`), projection=()=>q(`select kx_junior_sport_private.minimal_projection('${A}') v`), valid=async(x)=>eq(await current(),x), dob=async(age)=>{await e(`update public.socios set fecha_nacimiento=current_date-interval '${age} years' where id='${S}';update public.perfiles_kombax_directos set fecha_nacimiento_verificada=current_date-interval '${age} years';update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '${age} years';update kx_junior_sport_private.review set verified_dob=current_date-interval '${age} years'`)};
await valid(false); eq(await projection(),null);
await e('update kx_junior_sport_private.config set enabled=true');
await valid(true); const p=await projection();eq(Object.keys(p).sort(),['alias','category','discipline','draws','losses','results','verified_competition','wins']);eq(p.verified_competition,false);eq(/^DEMO-[0-9A-F]{12}$/.test(p.alias),true);
await dob(15);await valid(false);await dob(16);await valid(true);await dob(17);await valid(true);await dob(18);await valid(false);await dob(16);await valid(true);
await e('update guardian_fixture set active=false');await valid(false);eq(await projection(),null);await e('update guardian_fixture set active=true');await valid(true);
await e('update kx_junior_sport_private.review set holder_assent_at=null');await valid(false);
await e("update kx_junior_sport_private.review set holder_assent_at=now()-interval '1 day',guardian_authorization_at=null");await valid(false);
await e("update kx_junior_sport_private.review set guardian_authorization_at=now()-interval '1 day',revoked_at=now()");await valid(false);
await e("update kx_junior_sport_private.review set revoked_at=null;update public.kombax_account_private_r117 set actualizado_en=now()");await valid(false);
await e("update public.kombax_account_private_r117 set actualizado_en='2026-01-01';update public.perfiles_kombax_directos set verificacion_estado='pendiente'");await valid(false);
await e("update public.perfiles_kombax_directos set verificacion_estado='verificado';");await valid(true);
await e(`insert into public.socios values('${S2}','${C}','${A}','activo','activo','alumno',current_date-interval '16 years')`);await valid(false);await e(`delete from public.socios where id='${S2}'`);await valid(true);
await deny('insert into kx_junior_sport_private.review select * from kx_junior_sport_private.review');
for(const role of ['anon','authenticated','service_role']){
 await e('set role '+role);
 await deny('select * from kx_junior_sport_private.review');
 await e('reset role');
 await e('set role '+role);
 await deny(`select kx_junior_sport_private.minimal_projection('${A}')`);
 await e('reset role');
}
await e('update kx_junior_sport_private.config set enabled=false');await valid(false);eq(await projection(),null);
console.log('PASS '+tests+' isolated juvenile foundation assertions; production/public access not tested or activated');
}finally{await db.close()}
