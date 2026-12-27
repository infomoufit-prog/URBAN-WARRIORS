import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const sql=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
await db.exec(`
create role anon; create role authenticated; create role service_role;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.role() returns text language sql stable as $$select current_setting('request.jwt.claim.role',true)$$;
grant usage on schema auth to anon,authenticated,service_role;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean default false);
create table public.perfiles(id uuid primary key,nombre text,apellidos text);
create table public.clubes(id uuid primary key,nombre text,activo boolean);
create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean);
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,nombre text,apellidos text,fecha_nacimiento date,estado text,kombax_acceso_estado text,kombax_acceso_modo text);
create table public.tutores_socios(socio_id uuid,club_id uuid,tutor_perfil_id uuid);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,estado text,moderacion_estado text,tipo text,nombre_publico text,verificacion_estado text,publico boolean);
create table public.kombax_social_perfiles(id uuid,perfil_directo_id uuid,sujeto_tipo text,visible boolean,estado text);
create table public.kx_sport_athletes_r280(id uuid,competitor_id uuid,account_id uuid,visible boolean);
create table public.kombax_platform_admins(perfil_id uuid,activo boolean,nivel text);
create function public.app_kombax_es_platform_admin_v055() returns boolean language sql stable as $$select exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo)$$;
`);
await db.exec(sql('supabase/deploy/sport_id_v1_REVIEW.sql'));
await db.exec(sql('supabase/deploy/sport_id_v2_eligible_club_REVIEW.sql'));
await db.exec(sql('supabase/deploy/sport_id_v3_account_eligibility_REVIEW.sql'));
await db.exec(sql('supabase/deploy/sport_id_v4_personal_roles_REVIEW.sql'));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const q=(s,p=[])=>db.query(s,p);
const x=(s,p=[])=>q(s,p).then(r=>r.rows[0]?.x);
const as=async(n,role='authenticated')=>{await db.exec('reset role');await q('select set_config(\'request.jwt.claim.sub\',$1,false)',[n?id(n):'']);await q('select set_config(\'request.jwt.claim.role\',$1,false)',[role]);await db.exec('set role '+role);};
const issue=async(c,s)=>x('select public.kx_sport_id_club_issue_v1($1,$2) x',[id(c),id(s)]);
const list=async(c)=>x('select public.kx_sport_id_club_eligible_v1($1) x',[id(c)]);
const req=async(profile=null,tier='sport')=>x("select public.kx_sport_id_request_v1($1,$2,$3,'','','',true,true) x",[profile,profile?'competitor':'member',tier]);
const verify=async(token)=>x('select public.kx_sport_id_verify_v1($1) x',[token]);

const roles=['member','athlete','competitor','coach','referee','trainer','manager','professional','media'];
const request=(r,tier='sport',profile=null,show=true)=>x("select public.kx_sport_id_request_v1($1,$2,$3,'Boxing','Declared club','Declared federation',$4,$4) x",[profile,r,tier,show]);
const mine=()=>x('select public.kx_sport_id_mine_v1() x');
let checks=0; const ok=(v)=>{assert.ok(v);checks++};
for(let n=1;n<=16;n++){
 await q('insert into public.perfiles values($1,$2,$3)',[id(n),'Fixture',''+n]);
 await q('insert into auth.users(id,email_confirmed_at,deleted_at) values($1,now(),null)',[id(n)]);
 await q("insert into public.kombax_account_private_r117 values($1,(current_date-make_interval(years=>$2))::date)",[id(n),n===2?15:n===3?16:n===4?17:25]);
}
await q("insert into public.clubes values($1,'Club A',true),($2,'Club B',true)",[id(100),id(101)]);
await q("insert into public.miembros_club values($1,$2,'direccion',true,false),($3,$4,'direccion',true,false)",[id(100),id(1),id(101),id(6)]);
await q("insert into public.socios values($1,$2,$3,'Fixture','5',(select fecha_nacimiento from public.kombax_account_private_r117 where perfil_id=$3),'activo','activo','alumno')",[id(205),id(100),id(5)]);
await q("insert into public.perfiles_kombax_directos values($1,$2,'activo','normal','competidor','Verified competitor','verificado',true),($3,$4,'activo','normal','marca','Organization','verificado',true)",[id(300),id(7),id(301),id(1)]);
await q("insert into public.kombax_platform_admins values($1,true,'owner')",[id(8)]);
await as(1);
let first=null;
for(const role of roles){
 const card=await request(role);ok(card.role===role&&card.tier==='sport'&&card.self_declared&&card.profile_id===null&&card.show_badge===false&&card.name==='Fixture 1');
 ok((await verify(card.token)).valid);ok((await verify(card.token)).role===role);
 if(first)ok(card.id===first.id);first=card;
 const same=await request(role);ok(same.token===card.token);
}
await assert.rejects(request('owner'),/PROFILE_REQUIRED/);checks++;
await assert.rejects(request('manager','advanced'),/PROFILE_REQUIRED/);checks++;
await assert.rejects(request('professional','pro'),/PROFILE_REQUIRED/);checks++;
await assert.rejects(request('manager','sport',id(301)),/PROFILE_REQUIRED/);checks++;
await assert.rejects(request('competitor','sport',id(300)),/PROFILE_REQUIRED/);checks++;
await as(2);await assert.rejects(request('athlete'),/ADULT_REQUIRED/);checks++;
for(const n of [3,4]){await as(n);const c=await request('manager');ok(c.share_name===false&&!c.show_badge);await as(0,'anon');const publicCard=await verify(c.token);ok(publicCard.valid&&publicCard.name===null&&!('club' in publicCard)&&!('federation' in publicCard)&&!('account_id' in publicCard));}
await as(0,'anon');await assert.rejects(request('member'),/permission denied/);checks++;
await as(1);const delegated=await issue(100,205);ok(delegated.self_declared===false);ok((await verify(delegated.token)).valid);
const print=card=>x('select public.kx_sport_id_club_print_check_v1($1,$2,$3,$4) x',[id(100),id(205),card.id,card.token]);
ok(await print(delegated));await as(6);await assert.rejects(issue(101,205),/STUDENT_INELIGIBLE/);checks++;
await db.exec('reset role');await q("update public.socios set estado='baja' where id=$1",[id(205)]);
await as(0,'anon');ok(!(await verify(delegated.token)).valid);
await as(5);const own=await request('athlete');ok(own.self_declared&&own.id===delegated.id&&own.token!==delegated.token);ok((await verify(own.token)).valid);ok(!(await verify(delegated.token)).valid);
await as(1);ok(!(await print(own)));ok(!(await print(delegated)));await assert.rejects(issue(100,205),/STUDENT_INELIGIBLE/);checks++;
await as(7);const higher=await request('competitor','pro',id(300));ok(higher.tier==='sport'&&higher.requested_tier==='pro'&&higher.self_declared===false);
await as(1);await assert.rejects(x("select public.kx_sport_id_owner_review_v1($1,$2,'approve','fixture review') x",[higher.id,higher.updated_at]),/PLATFORM_ADMIN_REQUIRED/);checks++;
await as(8);const approved=await x("select public.kx_sport_id_owner_review_v1($1,$2,'approve','fixture review') x",[higher.id,higher.updated_at]);ok(approved.tier==='pro');
await as(7);const higherCard=await mine();ok(higherCard.tier==='pro');ok((await verify(higherCard.token)).valid);
await db.exec('reset role');await q("update kx_sport_id_private.cards set profile_id=null where account_id=$1",[id(7)]);
await as(0,'anon');ok(!(await verify(higherCard.token)).valid);
await as(8);await x("select public.kx_sport_id_owner_review_v1($1,$2,'revoke','fixture review') x",[own.id,own.updated_at]);
await as(5);await assert.rejects(request('athlete'),/REVOKED/);checks++;
await as(0,'anon');ok(!(await verify(own.token)).valid);
await db.exec('reset role');await q("update auth.users set banned_until=now()+interval '1 day' where id=$1",[id(1)]);
await as(1);await assert.rejects(request('manager'),/AUTH_REQUIRED/);checks++;ok(!(await verify(first.token)).valid);
await as(9);ok(await mine()===null);await assert.rejects(q("select * from kx_sport_id_private.cards"),/permission denied/);checks++;
// Apply the exact personal-only migration after historical issuance tests.
// The migration must preserve existing valid credentials, not simply hide the club button.
await db.exec('reset role');
await q("insert into public.socios values($1,$2,$3,'Fixture','10',(select fecha_nacimiento from public.kombax_account_private_r117 where perfil_id=$3),'activo','activo','alumno')",[id(210),id(101),id(10)]);
await as(6);const historical=await issue(101,210);ok((await verify(historical.token)).valid);
await db.exec('reset role');
await db.exec(sql('supabase/deploy/sport_id_personal_only_REVIEW.sql'));
for(const role of ['anon','authenticated','service_role']){
 await as(6,role);
 await assert.rejects(issue(101,210),/permission denied/);checks++;
 await assert.rejects(list(101),/permission denied/);checks++;
 await assert.rejects(x('select public.kx_sport_id_club_print_check_v1($1,$2,$3,$4) x',[id(101),id(210),historical.id,historical.token]),/permission denied/);checks++;
}
await db.exec('reset role');
await assert.rejects(x('select kx_sport_id_private.club_issue($1,$2) x',[id(101),id(210)]),/SPORT_ID_PERSONAL_ONLY/);checks++;
await as(0,'anon');ok((await verify(historical.token)).valid);
await as(9);const personalOnly=await request('referee');ok(personalOnly.role==='referee'&&personalOnly.self_declared&&personalOnly.tier==='sport');ok((await verify(personalOnly.token)).valid);
await as(10);const converted=await request('athlete');ok(converted.id===historical.id&&converted.self_declared);ok((await verify(converted.token)).valid);
// New identity policy: spectators alone cannot issue; management and declared identities can.
await db.exec('reset role');
await db.exec('create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text,rol text)');
await q("insert into public.perfiles_kombax_directos values($1,$2,'activo','normal','espectador','Spectator','no_iniciada',false),($3,$4,'borrador','normal','media','Media draft','no_iniciada',false),($5,$6,'activo','normal','federacion','Federation','verificado',true),($7,$8,'borrador','normal','marca','Brand draft','no_iniciada',false)",[id(311),id(11),id(312),id(12),id(313),id(6),id(316),id(16)]);
await q("insert into public.kombax_perfil_gestores values($1,$2,'activo','gestor')",[id(313),id(13)]);
await q("insert into public.miembros_club values($1,$2,'direccion',false,false),($1,$3,'monitor',true,false)",[id(100),id(14),id(3)]);
await q('insert into public.tutores_socios values($1,$2,$3)',[id(210),id(101),id(15)]);
await db.exec(sql('supabase/deploy/core_2027_sport_id_identity_eligibility_REVIEW.sql'));
const eligibility=()=>x('select public.kx_sport_id_eligibility_v1() x');
await as(11);ok(!(await eligibility()).can_request&&(await eligibility()).reason==='identity');await assert.rejects(request('member'),/SPORT_ID_IDENTITY_REQUIRED/);checks++;
await as(9);ok(!(await eligibility()).can_request);ok(!(await verify(personalOnly.token)).valid);ok((await mine()).id===personalOnly.id);await assert.rejects(request('referee'),/SPORT_ID_IDENTITY_REQUIRED/);checks++;
await as(14);ok(!(await eligibility()).can_request);await assert.rejects(request('manager'),/SPORT_ID_IDENTITY_REQUIRED/);checks++;
for(const [n,role] of [[6,'manager'],[12,'media'],[13,'manager'],[15,'member'],[16,'manager']]){await as(n);const e=await eligibility();ok(e.can_request&&e.profiles.length===0);const card=await request(role);ok(card.tier==='sport'&&card.profile_id===null&&card.self_declared);ok((await verify(card.token)).valid);}
await as(3);ok((await eligibility()).can_request);const minor=await request('coach');ok(minor.share_name===false&&!minor.show_badge);await as(0,'anon');ok((await verify(minor.token)).valid&&(await verify(minor.token)).name===null);
await as(7);const e7=await eligibility();ok(e7.can_request&&e7.profiles.length===1&&e7.profiles[0].id===id(300));await assert.rejects(request('member','sport',id(311)),/PROFILE_REQUIRED/);checks++;
const newHigher=await request('competitor','advanced',id(300));ok(newHigher.tier==='sport'&&newHigher.requested_tier==='advanced');await as(6);await assert.rejects(x("select public.kx_sport_id_owner_review_v1($1,$2,'approve','fixture review') x",[newHigher.id,newHigher.updated_at]),/PLATFORM_ADMIN_REQUIRED/);checks++;await as(8);const newApproved=await x("select public.kx_sport_id_owner_review_v1($1,$2,'approve','fixture review') x",[newHigher.id,newHigher.updated_at]);ok(newApproved.tier==='advanced');
await as(0,'anon');await assert.rejects(eligibility(),/permission denied/);checks++;
await as(6);await assert.rejects(x('select kx_sport_id_private.has_sport_identity($1) x',[id(11)]),/permission denied/);checks++;
await db.close();console.log('PASS Sport ID v4 personal roles: '+checks+' assertions; adult/minor privacy, all roles, one card, historical delegated linkage, personal-only migration, owner, QR/revocation, denied cross-account and table access');
