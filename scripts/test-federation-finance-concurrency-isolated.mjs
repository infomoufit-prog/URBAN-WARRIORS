import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
// Default release suite uses PGlite. Optional PG17 loopback never accepts external database URLs.
const embeddedModule=process.env.KX_EMBEDDED_PG_MODULE;
let db,secondConnection;
if(embeddedModule){
 const [{default:EmbeddedPostgres},{mkdtemp,rm},{tmpdir},{join},{randomBytes},{createServer}]=await Promise.all([import(embeddedModule),import('node:fs/promises'),import('node:os'),import('node:path'),import('node:crypto'),import('node:net')]);
 const probe=createServer();await new Promise((resolve,reject)=>{probe.once('error',reject);probe.listen(0,'127.0.0.1',resolve)});const {port}=probe.address();await new Promise(resolve=>probe.close(resolve));
 const dir=await mkdtemp(join(tmpdir(),'kx-fcoord-pg-'));
 const pg=new EmbeddedPostgres({databaseDir:join(dir,'db'),user:'postgres',password:randomBytes(24).toString('hex'),port,persistent:false,autoRehydrateSymlinks:true,postgresFlags:['-c','listen_addresses=127.0.0.1','-c','unix_socket_directories='],onLog:()=>{},onError:e=>console.error(e)});
 let client;try{await pg.initialise();await pg.start();client=pg.getPgClient();await client.connect();secondConnection=pg.getPgClient();await secondConnection.connect();const version=(await client.query('show server_version_num')).rows[0].server_version_num;assert.ok(Number(version)>=170000&&Number(version)<180000);db={exec:sql=>client.query(sql),query:(sql,params)=>client.query(sql,params),close:async()=>{try{await Promise.allSettled([secondConnection.end(),client.end()]);}finally{await pg.stop();await rm(dir,{recursive:true,force:true});}}};console.log('Real PostgreSQL '+version+' loopback / two sessions');}catch(error){await Promise.allSettled([client?.end(),secondConnection?.end(),pg.stop()]);await rm(dir,{recursive:true,force:true});throw error;}
}else{console.log('SKIP optional actual PostgreSQL concurrency; set KX_EMBEDDED_PG_MODULE');process.exit(0);}

const id=x=>`00000000-0000-4000-8000-${String(x).padStart(12,'0')}`;
const [F,C,C2,F2,R,R2,A,B,OUT,K,K2,K3,K4,K5]=[1,2,3,4,5,6,10,11,12,20,21,22,23,24].map(id);
let n=0;const same=(a,b)=>{assert.deepEqual(a,b);n++};
const call=async(client, subject,side,action,payload={})=>(await client.query('select public.app_kx_fed_finance_v1($1,$2,$3,$4::jsonb) as r',[subject,side,action,JSON.stringify(payload)])).rows[0].r;
const actor=(client,a)=>client.query("select set_config('app.actor',$1,false)",[a]);
const waitLock=async()=>{for(let i=0;i<80;i++){await db.query('select pg_stat_clear_snapshot()');if((await db.query('select wait_event_type from pg_stat_activity where pid=$1',[secondConnection.processID])).rows[0]?.wait_event_type==='Lock')return true; await new Promise(r=>setTimeout(r,15));}return false;};
const rejects=async(p)=>{try{await p;return false;}catch(e){if(!/KX_FED_FIN|permission denied/i.test(e.message))throw e;return true}};
try {
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;create table public.clubes(id uuid primary key,activo boolean,nombre text);create table public.perfiles_kombax_directos(id uuid primary key,tipo text,estado text,verificacion_estado text,nombre_publico text,perfil_id uuid,moderacion_estado text not null default 'normal',workflow_estado text not null default 'verified');create table public.kombax_federation_club_relationships_v200(id uuid primary key,federation_profile_id uuid not null,club_id uuid not null,status text,updated_at timestamptz not null default now());create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text);create table public.kombax_federation_team_v200(federation_profile_id uuid,perfil_id uuid,role_code text,status text,accepted_at timestamptz,revoked_at timestamptz);create table public.kombax_federation_role_capabilities_v200(role_code text,capability_key text);create table public.test_permissions(actor uuid,scope uuid,cap text);create function public.app_kombax_federation_team_has_capability_v200(uuid,text) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap=$2)$$;insert into auth.users values('${A}',null,null,false),('${B}',null,null,false),('${OUT}',null,null,false);insert into public.clubes values('${C}',true,'Club QA'),('${C2}',true,'Otro club QA');insert into public.perfiles_kombax_directos(id,tipo,estado,verificacion_estado,nombre_publico) values('${F}','federacion','activo','verificado','Federación QA'),('${F2}','federacion','activo','verificado','Otra federación QA');insert into public.kombax_federation_club_relationships_v200(id,federation_profile_id,club_id,status) values('${R}','${F}','${C}','active'),('${R2}','${F2}','${C2}','active');update public.perfiles_kombax_directos set perfil_id='${A}' where id='${F}';insert into public.test_permissions values('${A}','${F}','federation.team.finance');insert into public.kombax_federation_role_capabilities_v200 values('treasurer','federation.team.finance');insert into public.miembros_club values('${C}','${B}',true,'economia'),('${C}','${OUT}',true,'alumno');`);
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_federation_finance_offers_REVIEW.sql',import.meta.url),'utf8'));
await actor(db,A);await actor(secondConnection,A);
const tariff={request_key:K,kind:'license',label:'Licencia QA',season:'2027',discipline:'Boxeo',category:'Amateur',amount_minor:1234};
await db.exec('begin');const t=(await call(db,F,'federation','tariff_create',tariff)).changed_id;
const duplicate=call(secondConnection,F,'federation','tariff_create',tariff);
same(await waitLock(),true);await db.exec('commit');same((await duplicate).changed_id,t);
const offer={request_key:K2,tariff_id:t,relationship_id:R,quantity:10,due_on:'2099-12-31'};
await db.exec('begin');const offerId=(await call(db,F,'federation','offer',offer)).changed_id;
const duplicateOffer=call(secondConnection,F,'federation','offer',offer);
same(await waitLock(),true);await db.exec('commit');same((await duplicateOffer).changed_id,offerId);
same((await db.query("select count(*)::int v from kx_fed_fin_private.audit where action='offer'")).rows[0].v,1);
await actor(secondConnection,B);
// A concurrent club-role revocation must be observed before acceptance resumes.
await db.exec('begin');await db.query('update public.miembros_club set activo=false where club_id=$1 and perfil_id=$2',[C,B]);
await db.query('select * from kx_fed_fin_private.offers where id=$1 for update',[offerId]);
const revoked=rejects(call(secondConnection,C,'club','accept',{id:offerId}));same(await waitLock(),true);await db.exec('commit');
same(await revoked,true);
same((await db.query('select status from kx_fed_fin_private.offers where id=$1',[offerId])).rows[0].status,'offered');
await db.query('update public.miembros_club set activo=true where club_id=$1 and perfil_id=$2',[C,B]);
await db.exec('begin');await db.query("update auth.users set banned_until=now()+interval '1 day' where id=$1",[B]);
await db.query('select * from kx_fed_fin_private.offers where id=$1 for update',[offerId]);
const banned=rejects(call(secondConnection,C,'club','accept',{id:offerId}));same(await waitLock(),true);await db.exec('commit');same(await banned,true);
await db.query('update auth.users set banned_until=null where id=$1',[B]);
await db.query("update public.kombax_federation_club_relationships_v200 set status='paused' where id=$1",[R]);
await db.query("update public.kombax_federation_club_relationships_v200 set status='active' where id=$1",[R]);
same(await rejects(call(secondConnection,C,'club','accept',{id:offerId})),true);
const freshOffer=(await call(db,F,'federation','offer',{...offer,request_key:K3})).changed_id;
await db.query("update public.perfiles_kombax_directos set moderacion_estado='bloqueado' where id=$1",[F]);
same(await rejects(call(secondConnection,C,'club','accept',{id:freshOffer})),true);
same(await rejects(call(db,F,'federation','list')),true);
await db.query("update public.perfiles_kombax_directos set moderacion_estado='normal' where id=$1",[F]);
// Relationship update precedes competing acceptance; no deadlock and no stale offer.
await db.exec('begin');await db.query("update public.kombax_federation_club_relationships_v200 set status='paused' where id=$1",[R]);
const invalidated=rejects(call(secondConnection,C,'club','accept',{id:freshOffer}));same(await waitLock(),true);await db.exec('commit');same(await invalidated,true);
same((await db.query('select status,cancelled_by from kx_fed_fin_private.offers where id=$1',[freshOffer])).rows[0],{status:'cancelled',cancelled_by:null});
same((await db.query("select count(*)::int v from kx_fed_fin_private.audit where action='relationship_invalidated'")).rows[0].v,2);
await db.query("update public.kombax_federation_club_relationships_v200 set status='active' where id=$1",[R]);
// Actual team, not legacy platform/support helper: active assignment plus capability.
await actor(secondConnection,OUT);
await db.query("insert into public.test_permissions values($1,$2,'federation.team.finance')",[OUT,F]);
same(await rejects(call(secondConnection,F,'federation','list')),true);
await db.query("insert into public.kombax_federation_team_v200 values($1,$2,'treasurer','active',now(),null)",[F,OUT]);
same((await call(secondConnection,F,'federation','list')).payment_executed,false);
const teamTariff={...tariff,request_key:K4};
await db.exec('begin');await db.query("update public.kombax_federation_team_v200 set revoked_at=now() where federation_profile_id=$1 and perfil_id=$2",[F,OUT]);
const teamRevoked=rejects(call(secondConnection,F,'federation','tariff_create',teamTariff));same(await waitLock(),true);await db.exec('commit');same(await teamRevoked,true);
await db.query("update public.kombax_federation_team_v200 set revoked_at=null where federation_profile_id=$1 and perfil_id=$2",[F,OUT]);
await db.exec('begin');await db.query("delete from public.kombax_federation_role_capabilities_v200 where role_code='treasurer'");
const capabilityRevoked=rejects(call(secondConnection,F,'federation','tariff_create',teamTariff));same(await waitLock(),true);await db.exec('commit');same(await capabilityRevoked,true);
same((await db.query('select count(*)::int v from kx_fed_fin_private.tariffs')).rows[0].v,1);
await actor(secondConnection,B);
const acceptedOffer=(await call(db,F,'federation','offer',{...offer,request_key:K5})).changed_id;
same((await call(secondConnection,C,'club','accept',{id:acceptedOffer})).payment_executed,false);
await db.query("update public.kombax_federation_club_relationships_v200 set status='paused' where id=$1",[R]);
same((await db.query('select status,cancelled_by from kx_fed_fin_private.offers where id=$1',[acceptedOffer])).rows[0],{status:'accepted',cancelled_by:null});
console.log(`PASS ${n} actual PG finance concurrency, revocation, exact relation epochs and moderation`);
} finally { await db.close(); }
