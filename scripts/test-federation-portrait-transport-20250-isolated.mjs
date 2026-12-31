import jpeg from 'jpeg-js';import {createWebPortraitTransport} from '../supabase/functions/directory-web-portrait-v1/transport.mjs';
import fs from 'node:fs'; import assert from 'node:assert/strict'; import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-fed-portrait'});const exec=s=>db.exec(s), q=async(s)=>(await db.query(s)).rows[0]; let count=0;
const id=n=>"'00000000-0000-0000-0000-"+String(n).padStart(12,'0')+"'"; const role=n=>exec("select set_config('request.jwt.claim.sub',"+id(n)+",false),set_config('request.jwt.claim.session_id',"+id(60+n)+",false)");
const D=fs.readFileSync(new URL('../supabase/deploy/core_2027_federation_fighter_delegation_REVIEW.sql',import.meta.url),'utf8');
await exec(`create role anon;create role authenticated;create role service_role;create schema auth;create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('session_id',current_setting('request.jwt.claim.session_id',true)) $$;
create table auth.users(id uuid primary key,deleted_at timestamptz,email_confirmed_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,publico boolean,moderacion_estado text,verificacion_estado text,fecha_nacimiento_verificada date);
create table public.kombax_federation_team_v200(federation_profile_id uuid,perfil_id uuid,status text,accepted_at timestamptz,revoked_at timestamptz,role_code text);
create table public.kombax_federation_role_capabilities_v200(role_code text,capability_key text);
create table public.kx_sport_athletes_r280(id uuid primary key,competitor_id uuid,account_id uuid,visible boolean,withdrawn_at timestamptz,competition_level text);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table public.kx_sport_licenses_r280(id uuid primary key,athlete_id uuid,issuer_id uuid,kind text,status text,valid_from date,valid_until date,discipline text);
create schema kx_fed_directory_private;
create table kx_fed_directory_private.grants(id uuid primary key,federation_id uuid,competitor_id uuid,athlete_id uuid,account_id uuid,licence_id uuid,licence_discipline text,actor_id uuid,evidence_ref uuid,signed_on date,valid_until date,revoked_at timestamptz,published_at timestamptz,revision integer);
create schema kx_club_fighter_private;
create table kx_club_fighter_private.publication_grants(external_reference uuid,document_id uuid);
create table kx_club_fighter_private.member_portraits_20241(evidence_ref uuid,evidence_doc uuid);`);
for (const name of ['active_account','authority','eligible','lock_scope','current_grant']) {const match=D.match(new RegExp('create function kx_fed_directory_private\\.'+name+'\\([\\s\\S]*?\\$\\$;'));assert(match,name);await exec(match[0]);}
await exec(fs.readFileSync(new URL('../supabase/deploy/core_2027_federation_portrait_scope_20249_REVIEW.sql',import.meta.url),'utf8'));
await exec(`create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);create schema kx_directory;create table kx_directory.profiles(slug text primary key,revoked_at timestamptz,representation_source text,public_opt_in_at timestamptz);create table kx_directory.self_publication_v1(slug text primary key,federation_delegation_id uuid,account_id uuid,competitor_id uuid,consent_at timestamptz);create function public.kx_directory_profile_v2(p_slug text) returns jsonb language sql stable as $$ select jsonb_build_object('slug',slug) from kx_directory.profiles where slug=p_slug and revoked_at is null $$;create schema kx_event_publication_private;create schema kx_fed_event_transfer_private;create table kx_fed_directory_private.audit(grant_id uuid,actor uuid,operation text);alter table kx_directory.profiles add column google_opt_in_at timestamptz,add column matching_opt_in_at timestamptz,add column matching_regions text[];`);
const F=fs.readFileSync(new URL('../supabase/deploy/core_2027_federation_event_transfer_REVIEW.sql',import.meta.url),'utf8');await exec(F.match(/CREATE OR REPLACE FUNCTION kx_fed_event_transfer_private\.active_account\([\s\S]*?\$s\$;/)[0]);const E=fs.readFileSync(new URL('../supabase/deploy/core_2027_federated_publication_20212_REVIEW.sql',import.meta.url),'utf8');await exec(E.match(/create or replace function kx_event_publication_private\.session_live\([\s\S]*?\$\$;/)[0]);for(const name of ['revoke','source_changed'])await exec(D.match(new RegExp('create function kx_fed_directory_private\\.'+name+'\\([\\s\\S]*?\\$\\$;'))[0]);
const W=fs.readFileSync(new URL('../supabase/deploy/directory_web_portrait_v1_REVIEW.sql',import.meta.url),'utf8');await exec(W.match(/create function kx_directory\.web_portrait_session_v1\([\s\S]*?\$\$;/)[0]);
await exec(fs.readFileSync(new URL('../supabase/deploy/core_2027_federation_portrait_transport_20250_REVIEW.sql',import.meta.url),'utf8'));
await exec(`insert into auth.users select i,null,now(),false,null from unnest(array[${[1,2,3,4,5].map(id).join(',')}]::uuid[]) i;
insert into auth.sessions values(${id(61)},${id(1)},null),(${id(62)},${id(2)},null),(${id(63)},${id(3)},null);
insert into public.perfiles_kombax_directos values(${id(11)},${id(1)},'federacion','activo',true,'normal','verificado',null),(${id(12)},${id(2)},'competidor','activo',true,'normal','verificado',current_date-interval '25 years'),(${id(13)},${id(3)},'federacion','activo',true,'normal','verificado',null);
insert into public.kombax_account_private_r117 values(${id(2)},current_date-interval '25 years');
insert into public.kx_sport_athletes_r280 values(${id(21)},${id(12)},${id(2)},true,null,'amateur');
insert into public.kx_sport_licenses_r280 values(${id(31)},${id(21)},${id(11)},'competitor','verified',current_date-1,current_date+90,'Boxeo');
insert into kx_fed_directory_private.grants values(${id(41)},${id(11)},${id(12)},${id(21)},${id(2)},${id(31)},'Boxeo',${id(1)},${id(51)},current_date,current_date+90,null,null,1);
insert into kx_club_fighter_private.publication_grants values(${id(52)},null);insert into kx_club_fighter_private.member_portraits_20241 values(${id(53)},null);`);
const attest=(fed=11,ref=54,version='federation-portrait-document-v1',confirm='true',signed='current_date',until='current_date+30')=>"select kx_fed_portrait_private.attest("+id(fed)+","+id(41)+","+id(ref)+","+signed+","+until+",'"+version+"',"+confirm+") as id";
const reject=async(s,error)=>{await assert.rejects(db.query(s),e=>String(e.message).includes(error));count++};
const check=async(s,val)=>{assert.equal((await q(s)).v,val);count++};
await role(1);await reject(attest(),'FED_PORTRAIT_DISABLED');
if(secondConnection){
 // Actual source-trigger/ACL operator preflight: safely rolled back by default.
 const triggerRe=/create trigger kx_fed_directory_(?:licence|athlete|identity|age|account|team|capability)_changed[\s\S]*?;/g;const sourceTriggers=[...D.matchAll(triggerRe)].map(x=>x[0]);assert.equal(sourceTriggers.length,7);for(const t of sourceTriggers)await exec(t);
 const activation=fs.readFileSync(new URL('../docs/review/federation-portrait-activation-20250_REVIEW.sql',import.meta.url),'utf8'),disable=fs.readFileSync(new URL('../docs/review/federation-portrait-disable-20250_REVIEW.sql',import.meta.url),'utf8');const gates="select attestation_enabled::text||transport_enabled::text||public_enabled::text as v from kx_fed_portrait_private.config where singleton";await check(gates,'falsefalsefalse');
 const opDeny=async(sql,err)=>{await assert.rejects(exec(sql),e=>String(e.message).includes(err));await exec('rollback');count++};
 await opDeny(activation,'FED_PORTRAIT_NOT_APPROVED');await exec("select set_config('kx.fed_portrait.review_approval','approved-private-exact-scope-and-native-proof',false),set_config('kx.fed_portrait.review_stage','public',false)");await opDeny(activation,'FED_PORTRAIT_PUBLIC_HELD');await exec("select set_config('kx.fed_portrait.review_stage','attestation',false)");await opDeny(activation,'FED_PORTRAIT_DIRECTORY_SOURCE_DRIFT');await exec("select set_config('kx.fed_portrait.directory_profile_source_md5',(select md5(prosrc) from pg_proc where oid='public.kx_directory_profile_v2(text)'::regprocedure),false)");
 await exec('grant select on kx_fed_portrait_private.images to anon');await opDeny(activation,'FED_PORTRAIT_PRIVATE_ACL_DRIFT');await exec('revoke select on kx_fed_portrait_private.images from anon');
 await exec('alter table kx_fed_portrait_private.images disable row level security');await opDeny(activation,'FED_PORTRAIT_RLS_DRIFT');await exec('alter table kx_fed_portrait_private.images enable row level security');
 await exec('alter table kx_fed_portrait_private.grants disable trigger kx_fed_portrait_erase_on_revoke');await opDeny(activation,'FED_PORTRAIT_TRIGGER_DRIFT');await exec('alter table kx_fed_portrait_private.grants enable trigger kx_fed_portrait_erase_on_revoke');
 await secondConnection.query('begin;lock table kx_fed_portrait_private.config in exclusive mode');await opDeny(activation,'lock timeout');await secondConnection.query('rollback');
 await exec(activation);await check(gates,'falsefalsefalse');
 await exec(activation.replace(/ROLLBACK;\s*$/,'COMMIT;'));await check(gates,'truefalsefalse');
 await exec("select set_config('kx.fed_portrait.review_stage','transport',false)");await exec(activation);await check(gates,'truefalsefalse');await exec(activation.replace(/ROLLBACK;\s*$/,'COMMIT;'));await check(gates,'truetruefalse');
 await exec("select set_config('kx.fed_portrait.review_approval','approved-private-disable-retain-evidence',false)");await exec(disable);await check(gates,'truetruefalse');await exec(disable.replace(/ROLLBACK;\s*$/,'COMMIT;'));await check(gates,'falsefalsefalse');
 // Remove local fixture triggers only for explicit transient-invalidity tests below; the inherited real trigger is tested separately under transaction rollback.
 for(const t of sourceTriggers){const m=t.match(/create trigger (\w+)[\s\S]*? on ([\w.]+) for each row/i);await exec('drop trigger '+m[1]+' on '+m[2]);}
}

await check("select count(*)=0 as v from kx_fed_portrait_private.grants",true);
for(const r of ['anon','authenticated','service_role']) {await check("select has_schema_privilege('"+r+"','kx_fed_portrait_private','USAGE') as v",false);await check("select has_table_privilege('"+r+"','kx_fed_portrait_private.grants','SELECT') as v",false);await check("select has_function_privilege('"+r+"','kx_fed_portrait_private.attest(uuid,uuid,uuid,date,date,text,boolean)','EXECUTE') as v",false);}
await reject("update kx_fed_portrait_private.config set transport_enabled=true",'check constraint');await reject("update kx_fed_portrait_private.config set public_enabled=true",'check constraint');
await exec('update kx_fed_portrait_private.config set attestation_enabled=true');
await role(3);await reject(attest(13),'FED_PORTRAIT_DELEGATION_REQUIRED');await reject(attest(),'NOT_AUTHORIZED');
await role(2);await reject(attest(),'NOT_AUTHORIZED');
await exec("insert into public.kombax_federation_team_v200 values("+id(11)+","+id(4)+",'active',now(),null,'secretaria');insert into public.kombax_federation_role_capabilities_v200 values('secretaria','federation.licenses.approve')");await role(4);await reject(attest(),'FED_PORTRAIT_DELEGATION_REQUIRED');
await role(1);await reject(attest(11,51),'FED_PORTRAIT_DOCUMENT_SCOPE_REQUIRED');await reject(attest(11,52),'FED_PORTRAIT_DOCUMENT_SCOPE_REQUIRED');await reject(attest(11,53),'FED_PORTRAIT_DOCUMENT_SCOPE_REQUIRED');await reject(attest(11,54,'federation-directory-document-v1'),'FED_PORTRAIT_NOTICE_REQUIRED');await reject(attest(11,54,'federation-portrait-document-v1','false'),'FED_PORTRAIT_NOTICE_REQUIRED');await reject(attest(11,54,'federation-portrait-document-v1','true','current_date+1'),'FED_PORTRAIT_DOCUMENT_REQUIRED');await reject(attest(11,54,'federation-portrait-document-v1','true','current_date','current_date+91'),'FED_PORTRAIT_DOCUMENT_REQUIRED');
await exec("update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '17 years'");await reject(attest(),'FED_PORTRAIT_DELEGATION_REQUIRED');await exec("update public.kombax_account_private_r117 set fecha_nacimiento=current_date-interval '25 years'");
const p=(await q(attest())).id; count++;assert.equal((await q(attest())).id,p);count++;
const current="select kx_fed_portrait_private.current_scope('"+p+"') as v";await check(current,true);
await exec("update public.kx_sport_licenses_r280 set status='expired'");await check(current,false);await exec("update public.kx_sport_licenses_r280 set status='verified'");
const slug='kx-'+'1'.repeat(32), ps="'"+p+"'", publicRead="select public.kx_federation_portrait_public_20250('"+slug+"') as v";
const save=(rev='null',jpeg='/9j/2Q==',actor=1,session=61)=>"select public.kx_federation_portrait_save_20250("+[id(actor),id(session),id(11),id(41),ps,rev,"'"+jpeg+"'"].join(',')+") as v";
const status=()=>q("select public.kx_federation_portrait_status_20250("+id(11)+","+id(41)+") as v");
const publish=(rev,confirm='true')=>"select public.kx_federation_portrait_publish_20250("+[id(11),id(41),ps,"'"+rev+"'",confirm].join(',')+") as v";
await check(publicRead,null);await reject(save(),'FED_PORTRAIT_DISABLED');await exec('update kx_fed_portrait_private.config set transport_enabled=true');
await reject(save('null','/9j/2Q==',1,62),'NOT_AUTHORIZED');await reject(save('null','bad'),'FED_PORTRAIT_INVALID');await check(save(),true);
let st=(await status()).v;assert.equal(st.present,true);assert.equal(st.photo,'/9j/2Q==');assert.equal(st.published,false);count+=3;let rev=st.revision;await reject(save(),'FED_PORTRAIT_REVISION');await check(publicRead,null);
await reject(publish(rev),'FED_PORTRAIT_DISABLED');await exec('update kx_fed_portrait_private.config set public_enabled=true');await reject(publish(rev),'FED_PORTRAIT_PUBLICATION_REQUIRED');
await exec("update kx_fed_directory_private.grants set published_at=now(),revision=2 where id="+id(41)+";insert into kx_directory.profiles(slug,revoked_at,representation_source,public_opt_in_at) select '"+slug+"',null,'federation_confirmed',published_at from kx_fed_directory_private.grants where id="+id(41)+";insert into kx_directory.self_publication_v1 select '"+slug+"',id,account_id,competitor_id,published_at from kx_fed_directory_private.grants where id="+id(41));
await reject(publish(rev,'false'),'NOT_AUTHORIZED');await check(publish(rev),true);await check(publicRead,'/9j/2Q==');
await check(save("'"+rev+"'",'/9j/Af/Z'),true);await check(publicRead,null);st=(await status()).v;assert.notEqual(st.revision,rev);assert.equal(st.photo,'/9j/Af/Z');count+=2;await reject(publish(rev),'FED_PORTRAIT_REVISION');rev=st.revision;await check(publish(rev),true);await check(publicRead,'/9j/Af/Z');
await exec("update public.kx_sport_licenses_r280 set status='expired'");await check(publicRead,null);await exec("update public.kx_sport_licenses_r280 set status='verified'");
await exec("update kx_fed_directory_private.grants set revision=3 where id="+id(41));await check(publicRead,null);await check(publish(rev),true);await check(publicRead,'/9j/Af/Z');
// Actual Edge sanitizer and SQL transport connected, synthetic image only.
const raw=jpeg.encode({width:360,height:460,data:Buffer.alloc(360*460*4,120)},80).data,mark=Buffer.from('FIXTURE_METADATA'),seg=Buffer.concat([Buffer.from([255,254,0,mark.length+2]),mark]),photo=Buffer.concat([raw.subarray(0,2),seg,raw.subarray(2)]).toString('base64');
const actor={id:id(1).slice(1,-1),session:id(61).slice(1,-1)};let calls=0;
const handler=createWebPortraitTransport({enabled:()=>true,origins:new Set(['https://kombax.es']),authenticate:async()=>actor,preflight:async()=> (await status()).v,rpc:async(name,a)=>{assert.equal(name,'kx_federation_portrait_save_20250');calls++;return (await db.query('select public.kx_federation_portrait_save_20250($1,$2,$3,$4,$5,$6,$7) as v',[a.p_actor,a.p_session,a.p_fed,a.p_directory,a.p_grant,a.p_expected_revision,a.p_jpeg])).rows[0].v;},codec:jpeg});
const payload={federation:id(11).slice(1,-1),directory:id(41).slice(1,-1),grant:p,expectedRevision:rev,consentVersion:'federation-portrait-document-v1',jpeg:photo};const req=x=>handler(new Request('https://fixture.invalid',{method:'POST',headers:{origin:'https://kombax.es','Content-Type':'application/json'},body:JSON.stringify(x)}));
assert.equal((await req({...payload,club:id(11).slice(1,-1)})).status,400);assert.equal((await req({...payload,grant:id(99).slice(1,-1)})).status,409);assert.equal((await req({...payload,jpeg:'/9j/2Q=='})).status,422);assert.equal(calls,0);count+=4;
assert.equal((await req(payload)).status,200);assert.equal(calls,1);count+=2;await check(publicRead,null);st=(await status()).v;rev=st.revision;const actual=Buffer.from(st.photo,'base64');assert.equal(actual.includes(mark),false);assert.equal(jpeg.decode(actual).width,360);count+=2;
await check(publish(rev),true);await check(publicRead,st.photo);
// Local transactional cleanup proof; rollback only the synthetic setup to continue holder withdrawal test.
await exec('begin');await exec("update public.kx_sport_licenses_r280 set status='expired'");await check(publicRead,null);await check('select public.kx_federation_portrait_cleanup_20250(1) as v',1);await check('select jpeg is null as v from kx_fed_portrait_private.images where grant_id='+ps,true);await check("select count(*)=1 as v from kx_fed_portrait_private.audit where grant_id="+ps+" and operation='scope.cleanup'",true);await exec('rollback');await check(publicRead,st.photo);
// Exact inherited licence change trigger + revoke function, not a simulator.
await exec('begin');await exec('create trigger fixture_licence_changed after update of status on public.kx_sport_licenses_r280 for each row execute function kx_fed_directory_private.source_changed()');await exec("update public.kx_sport_licenses_r280 set status='expired'");await check("select revoked_at is not null as v from kx_fed_directory_private.grants where id="+id(41),true);await check("select revoked_at is not null as v from kx_fed_portrait_private.grants where id="+ps,true);await check("select jpeg is null as v from kx_fed_portrait_private.images where grant_id="+ps,true);await check(publicRead,null);await exec('rollback');await check(publicRead,st.photo);
await exec("select set_config('request.jwt.claim.session_id',"+id(62)+",false)");await reject("select public.kx_federation_portrait_status_20250("+id(11)+","+id(41)+")",'NOT_AUTHORIZED');await role(1);
for(const r of ['anon','authenticated']){await check("select has_function_privilege('"+r+"','public.kx_federation_portrait_save_20250(uuid,uuid,uuid,uuid,uuid,uuid,text)','EXECUTE') as v",false);await check("select has_function_privilege('"+r+"','public.kx_federation_portrait_cleanup_20250(integer)','EXECUTE') as v",false);}await check("select has_function_privilege('anon','public.kx_federation_portrait_attest_20250(uuid,uuid,uuid,date,date,text,boolean)','EXECUTE') as v",false);await check("select has_function_privilege('anon','public.kx_federation_portrait_public_20250(text)','EXECUTE') as v",true);
if(secondConnection){
 // Actual two-session optimistic-revision race: replacement holds subject/grant lock,
 // stale publish must wait and then fail; anonymous public projection is absent.
 await secondConnection.query("select set_config('request.jwt.claim.sub',"+id(1)+",false),set_config('request.jwt.claim.session_id',"+id(61)+",false)");
 await exec('begin');await check(save("'"+rev+"'",'/9j/Af/Z'),true);const old=rev;
 const stale=secondConnection.query(publish(old)).then(()=>null,e=>e);assert(await waitForLock(db,secondConnection));count++;
 await check(publicRead,null);await exec('commit');const staleErr=await stale;assert.match(staleErr?.message||'',/FED_PORTRAIT_REVISION/);count++;await check(publicRead,null);
 st=(await status()).v;rev=st.revision;await check(publish(rev),true);await check(publicRead,st.photo);
 // Anonymous real DB role cannot read private tables and sees only exact current public JPEG.
 await exec('set role anon');await check(publicRead,st.photo);await reject('select jpeg from kx_fed_portrait_private.images','permission denied');await exec('reset role');
 // Holder withdrawal wins against concurrent service save. The latter waits for
 // the same subject lock, rechecks revoked grant and cannot resurrect any pixels.
 await role(2);await exec('begin');await check("select public.kx_federation_portrait_revoke_20250("+ps+") as v",true);
 const blocked=secondConnection.query(save("'"+rev+"'",'/9j/2Q==')).then(()=>null,e=>e);assert(await waitForLock(db,secondConnection));count++;
 await check(publicRead,null);await exec('commit');const blockedErr=await blocked;assert.match(blockedErr?.message||'',/NOT_AUTHORIZED/);count++;await check(publicRead,null);await check("select jpeg is null as v from kx_fed_portrait_private.images where grant_id="+ps,true);await check("select revoked_at is null as v from kx_fed_directory_private.grants where id="+id(41),true);
 await exec('set role anon');await check(publicRead,null);await exec('reset role');
 await role(1);await reject(attest(11,55),'FED_PORTRAIT_HOLDER_REVIEW_REQUIRED');
 await db.close();console.log('PASS '+count+' federation portrait transport SQL + real two-session concurrency assertions');
}else{
await role(3);await reject("select public.kx_federation_portrait_status_20250("+id(11)+","+id(41)+")",'NOT_AUTHORIZED');await reject("select public.kx_federation_portrait_revoke_20250("+ps+")",'NOT_AUTHORIZED');
await role(2);await check("select public.kx_federation_portrait_revoke_20250("+ps+") as v",true);await check(publicRead,null);await check("select jpeg is null as v from kx_fed_portrait_private.images where grant_id="+ps,true);await check("select revoked_at is null as v from kx_fed_directory_private.grants where id="+id(41),true);
await role(1);await reject(attest(11,55),'FED_PORTRAIT_HOLDER_REVIEW_REQUIRED');await reject(save("'"+rev+"'"),'NOT_AUTHORIZED');
await db.close();console.log('PASS '+count+' federation portrait transport SQL synthetic assertions');
}
