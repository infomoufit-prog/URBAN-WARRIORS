import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const {db,secondConnection:db2}=await openIsolatedPg({label:'kx-family-card'});let n=0;const U=i=>'10000000-0000-4000-8000-'+String(i).padStart(12,'0'),C=U(1),D=U(2),M=U(3),F=U(4),X=U(5),S=U(6),S2=U(7),T=U(8),T2=U(9);
const exec=x=>db.exec(x), q=async(x)=>(await db.query(x)).rows[0].v,e=(a,b)=>{assert.deepEqual(a,b);n++},deny=async(x,re)=>{await assert.rejects(()=>db.exec(x),re);n++};
await exec(`create role anon;create role authenticated;create role service_role;create role supabase_auth_admin;create schema auth;create schema kx_club_card_private;
create function auth.uid() returns uuid language sql stable as $$
  select 
  coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
create function auth.jwt() returns jsonb language sql stable as $$
  select 
    coalesce(
        nullif(current_setting('request.jwt.claim', true), ''),
        nullif(current_setting('request.jwt.claims', true), '')
    )::jsonb
$$;
create table auth.users(id uuid primary key,deleted_at timestamptz,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table public.clubes(id uuid primary key,nombre text,activo boolean);
create table public.perfiles(id uuid primary key,nombre text,apellidos text);
create type public.rol_club as enum ('direccion','familia','secretaria','economia','comunicacion','monitor','alumno');create table public.miembros_club(id uuid primary key,club_id uuid,perfil_id uuid,rol public.rol_club,activo boolean,coordinacion boolean);
create table public.socios(id uuid primary key,club_id uuid,estado text,kombax_acceso_estado text,fecha_alta date,fecha_baja date,fecha_nacimiento date,nombre text);
create table public.tutores_socios(id uuid primary key,club_id uuid,socio_id uuid,tutor_perfil_id uuid);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table kx_club_card_private.config(singleton boolean primary key,enabled boolean);insert into kx_club_card_private.config values(true,false);
create table kx_club_card_private.rate_limits(actor uuid,club_id uuid,minute timestamptz,attempts int,primary key(actor,club_id));
insert into public.clubes values('${C}','DEMO Club',true),('${D}','Other club',true);
insert into public.perfiles values('${F}','Adulto','Demo'),('${M}','Gestor','Demo'),('${X}','Otro','Demo');
insert into auth.users select i,null,now(),false,null from unnest(array['${M}'::uuid,'${F}'::uuid,'${X}'::uuid]) i;
insert into auth.sessions select i,i,null from unnest(array['${M}'::uuid,'${F}'::uuid,'${X}'::uuid]) i;
insert into public.kombax_account_private_r117 select i,'1980-01-01' from unnest(array['${M}'::uuid,'${F}'::uuid,'${X}'::uuid]) i;
insert into public.miembros_club values(gen_random_uuid(),'${C}','${M}','direccion',true,false),(gen_random_uuid(),'${C}','${F}','familia',true,false),(gen_random_uuid(),'${D}','${X}','direccion',true,false);
insert into public.socios values('${S}','${C}','activo','activo','2020-01-01',null,'2010-01-01','HIJO SINTETICO'),('${S2}','${C}','activo','activo','2020-01-01',null,'2012-01-01','OTRO HIJO');
insert into public.tutores_socios values('${T}','${C}','${S}','${F}'),('${T2}','${C}','${S2}','${F}');
`);
const core=readFileSync(new URL('../supabase/deploy/core_2027_club_card_private_REVIEW.sql',import.meta.url),'utf8'),adversarial=readFileSync(new URL('../supabase/deploy/core_2027_club_card_adversarial_REVIEW.sql',import.meta.url),'utf8');
for(const name of ['today','enabled','account_valid','session_valid','require_live','require_live_write','adult_account','manager','lock_active_club','lock_manager','member_valid','new_token','rate_allow']){
 const source=name==='require_live_write'?adversarial:core,rx=new RegExp('CREATE (?:OR REPLACE )?FUNCTION kx_club_card_private\\.'+name+'\\([\\s\\S]*?\\$\\$;','i'),match=source.match(rx);assert.ok(match,name);await exec(match[0]);
}
// Definition hashes from reviewed production catalog; no private data or credentials.
const hashes={adult_account:'bb91911f260ff8cc0e0c2f862b0031ad6567d7d1e3da39d96e837e1a0e5de4a4',account_valid:'8864632b5abdd085c0806c5120bde049a95191e4c55bc4aee113f54eb01ca485',today:'910ca15574ad9084a2e10b89fdd92ea5c99731747e513131fa28caefaadffa0c',lock_active_club:'7050cbe937a4045429691be158441773d7c25bf08a8b4961da3a0e7ff526516b',lock_manager:'7992e458162bfbee2d01e9aa2369304cbd91e935559616d37bd304f100d6339f',manager:'1eac2e7b8bd7caea13cbcc335a4308af6c01cebcc7cb4112340a0ce5546e66d2',member_valid:'9e21912bcee9029d39fed58b7b2099469de239e6e81d74d793b19744ae60efa8',new_token:'2da0f86ea9c87bc6b294fc98a6b3ddcad4d4960ceab92892c6f5d5d845456dab',rate_allow:'36c84ba77a5a0d8c97984b6472422388812d43afdfb030bc5c61585852f4802c',require_live:'f88bdc1dec467d668e672a19f61d7c595de46ad39f8ff3be74a1c33bafb40e3e',require_live_write:'6f9f12ffcfb76f04029c217545ed6c7fc31ac7e0ea7c45c32af5526433b5d0f3',session_valid:'5421c5aaa2372f85a60cd4f86810f391419730ecfa5d628af41bb38210e8b621'};
for(const [name,sha] of Object.entries(hashes)){const actual=await q(`select encode(sha256(convert_to(pg_get_functiondef(p.oid),'UTF8')),'hex') v from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_club_card_private' and p.proname='${name}'`);assert.equal(actual,sha,name);n++;}console.log('12/12 deployed helper definition hashes match the review fixture exactly');
await exec(`alter function auth.uid() owner to supabase_auth_admin;alter function auth.jwt() owner to supabase_auth_admin;alter table auth.users owner to supabase_auth_admin;alter table auth.sessions owner to supabase_auth_admin;
alter table auth.users enable row level security;alter table auth.sessions enable row level security;
alter table public.tutores_socios enable row level security;alter table public.socios enable row level security;alter table public.miembros_club enable row level security;alter table public.clubes enable row level security;alter table public.kombax_account_private_r117 enable row level security;alter table public.perfiles enable row level security;alter table kx_club_card_private.rate_limits enable row level security;revoke all on schema kx_club_card_private from public,anon,authenticated,service_role;revoke all on all functions in schema kx_club_card_private from public,anon,authenticated,service_role;`);
await exec(readFileSync(new URL('../supabase/deploy/core_2027_family_card_20249_REVIEW.sql',import.meta.url),'utf8'));
const activation=readFileSync(new URL('../supabase/deploy/core_2027_family_card_20249_MANUAL_ACTIVATION_REVIEW.sql',import.meta.url),'utf8');
await exec(activation);e(await q('select enabled v from kx_family_card_private.config'),false);await exec('grant select on kx_family_card_private.cards to authenticated');await deny(activation,/PRIVATE_TABLE_MISMATCH/);await exec('rollback;revoke select on kx_family_card_private.cards from authenticated');await exec('alter table public.tutores_socios disable trigger kx_family_card_tutor_20249');await deny(activation,/TRIGGER_MISMATCH/);await exec('rollback;alter table public.tutores_socios enable trigger kx_family_card_tutor_20249');
const approved=activation.replace("SET LOCAL kx.family_card_manual_approval='dry-run';","SET LOCAL kx.family_card_manual_approval='approved-manual-private-20249-concurrency-pg17.12';");await exec(approved);e(await q('select enabled v from kx_family_card_private.config'),false);
await exec(approved.replace('ROLLBACK;','COMMIT;'));e(await q('select enabled v from kx_family_card_private.config'),true);await deny(activation,/FAMILY_GATE_NOT_INITIAL_OFF/);await exec('rollback;update kx_family_card_private.config set enabled=false');
console.log('manual activation: default rollback, marker rollback, explicit commit, already-on rejection PASS');

const claims=(id,role='authenticated',live=true)=>`reset role;set request.jwt.claims='${JSON.stringify({sub:id,session_id:live?id:U(99)})}';set role ${role}`;const act=(...args)=>exec(claims(...args));
const issue=(rev=0,confirm=true)=>`select public.kx_family_card_issue_20249('${C}','${F}',${rev},${confirm},true) v`,list=(c=C)=>`select public.kx_family_card_list_20249('${c}') v`,own=`select public.kx_family_card_own_20249('${C}') v`,present=`select public.kx_family_card_present_20249('${C}') v`,verify=(token,c=C)=>`select public.kx_family_card_verify_20249('${c}','${token}') v`;
await act(M);await deny(issue(),/FAMILY_CARD_UNAVAILABLE/);await exec('reset role;update kx_family_card_private.config set enabled=true');await act(F);
e((await q(own)).state,'pending');await deny(issue(),/CLUB_CARD_UNAVAILABLE/);await deny(list(),/FAMILY_CARD_UNAVAILABLE/);
await act(X);await deny(list(),/FAMILY_CARD_UNAVAILABLE/);await deny(own,/FAMILY_CARD_UNAVAILABLE/);
await act(M,'anon');await deny(issue(),/permission denied/);await act(M,'service_role');await deny(issue(),/permission denied/);await act(M,'authenticated',false);await deny(issue(),/FAMILY_CARD_UNAVAILABLE/);
await act(M);await deny(issue(0,false),/FAMILY_CARD_CONFIRM/);let r=await q(issue());e(r.card.state,'active');e(r.card.holder_name,'Adulto Demo');e(r.card.revision,1);e(Object.hasOwn(r.card,'anchor_id'),false);e(Object.hasOwn(r.card,'socio_id'),false);e(JSON.stringify(r).includes('HIJO'),false);let token=r.token;e(/^KX-FAMILY-[0-9a-f]{64}$/.test(token),true);e((await q(verify(token))).valid,true);e((await q(verify(token,D))).valid,false);e((await q(list())).length,1);await deny(issue(),/FAMILY_CARD_CONFLICT/);e((await q(issue(1))).token,null);
await act(F);e((await q(own)).card_id,r.card.card_id);e((await q(verify(token))).valid,false);const p=await q(present);e(p.card.revision,1);const p2=await q(present);await act(M);e((await q(verify(p.token))).valid,false);e((await q(verify(p2.token))).valid,true);e((await q(verify(token))).valid,true);
await exec('reset role');await exec(`update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${F}'`);await act(M);e((await q(verify(token))).valid,true);await exec('reset role');e(await q('select count(*)::int v from kx_family_card_private.cards'),1);e(await q(`select count(*)::int v from kx_family_card_private.cards where print_digest=sha256(convert_to(substr('${token}',11),'UTF8'))`),1);
await exec(`delete from public.tutores_socios where id='${T}'`);await act(M);e((await q(verify(token))).valid,false);e((await q(verify(p2.token))).valid,false);await act(F);e((await q(own)).state,'revoked');await deny(present,/FAMILY_CARD_UNAVAILABLE/);
await act(M);let fresh=await q(issue(1));e(fresh.card.revision,2);e(fresh.card.card_id,r.card.card_id);e((await q(verify(token))).valid,false);e((await q(verify(fresh.token))).valid,true);
await exec('reset role');await exec(`update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${F}'`);await act(F);await deny(own,/FAMILY_CARD_UNAVAILABLE/);await exec('reset role');await exec(`update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${F}'`);await act(M);e((await q(verify(fresh.token))).valid,false);e((await q(issue(2))).card.revision,3);
await exec('reset role');await exec(`update public.kombax_account_private_r117 set fecha_nacimiento=current_date where perfil_id='${F}'`);await act(M);await deny(issue(3),/FAMILY_CARD_UNAVAILABLE/);e((await q(list())).length,0);
await exec('reset role');await exec(`update public.kombax_account_private_r117 set fecha_nacimiento='1980-01-01' where perfil_id='${F}'`);await act(M);let final=await q(issue(3));e(final.card.revision,4);e((await q(`select public.kx_family_card_revoke_20249('${C}','${F}',4,true) v`)).card.state,'revoked');e((await q(verify(final.token))).valid,false);
await exec('reset role;update kx_family_card_private.config set enabled=false');await act(M);await deny(issue(4),/FAMILY_CARD_UNAVAILABLE/);await deny(list(),/FAMILY_CARD_UNAVAILABLE/);await deny(`select public.kx_family_card_revoke_20249('${C}','${F}',4,true) v`,/FAMILY_CARD_UNAVAILABLE/);e((await q(verify(final.token))).valid,false);await act(F);await deny(own,/FAMILY_CARD_UNAVAILABLE/);await deny(present,/FAMILY_CARD_UNAVAILABLE/);await deny('select kx_family_card_private.lock_enabled()',/permission denied/);await exec('reset role;update kx_family_card_private.config set enabled=true');
await exec('reset role');e(await q("select count(*)::int v from kx_family_card_private.audit where operation='issued'"),4);e(await q("select count(*)::int v from kx_family_card_private.audit where operation='revoked'"),4);await act(F);await deny('select * from kx_family_card_private.cards',/permission denied/);await deny('select * from kx_family_card_private.audit',/permission denied/);console.log(n+' family card synthetic assertions PASS (real helper bodies, synthetic claims/session rows)');
try{if(db2){
 // Duplicate issue: first transaction holds row and advisory locks; second must wait then conflict.
 await act(M);await db2.query(claims(M));await exec('begin');const issued=await q(issue(4));let other=db2.query(issue(4)).then(()=>null,e=>e);await exec('reset role');assert.equal(await waitForLock(db,db2),true);await exec('commit');assert.match((await other).message,/FAMILY_CARD_CONFLICT/);e(issued.card.revision,5);
 // Revoke racing a holder display: new display first, manager's revoke waits and invalidates it.
 await act(F);await db2.query(claims(M));await exec('begin');const shown=await q(present);other=db2.query(`select public.kx_family_card_revoke_20249('${C}','${F}',5,true) v`).then(r=>r.rows[0].v,e=>e);await exec('reset role');assert.equal(await waitForLock(db,db2),true);await exec('commit');assert.equal((await other).card.state,'revoked');await act(M);e((await q(verify(shown.token))).valid,false);e((await q(verify(issued.token))).valid,false);
 // Emergency disable waits for issuance, then denies future operations incl verification.
 await act(M);await db2.query('reset role');await exec('begin');const newest=await q(issue(5));other=db2.query('update kx_family_card_private.config set enabled=false').then(()=>true,e=>e);await exec('reset role');assert.equal(await waitForLock(db,db2),true);await exec('commit');assert.equal(await other,true);await act(M);await deny(issue(6),/FAMILY_CARD_UNAVAILABLE/);e((await q(verify(newest.token))).valid,false);await act(F);await deny(present,/FAMILY_CARD_UNAVAILABLE/);await exec('reset role');e(await q('select count(*)::int v from kx_family_card_private.cards'),1);console.log('Real PostgreSQL: duplicate issue, display/revoke, issue/disable lock races PASS');
}else console.log('SKIP real PostgreSQL concurrency: KX_EMBEDDED_PG_MODULE not supplied');}finally{await db.close();}
