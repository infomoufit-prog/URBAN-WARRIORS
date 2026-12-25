import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(), u=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const c=u(1), other=u(2), manager=u(3), secretary=u(4), outsider=u(5), student=u(6), s=u(7);
const get=async(q,p=[]) => (await db.query(q,p)).rows[0].v;
try{
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
insert into auth.users select i,now(),null,false,null from unnest(array['${manager}'::uuid,'${secretary}','${outsider}','${student}']) i;
create table clubes(id uuid primary key,activo boolean);insert into clubes values('${c}',true),('${other}',true);
create table miembros_club(perfil_id uuid,club_id uuid,activo boolean,rol text);
insert into miembros_club values('${manager}','${c}',true,'direccion'),('${secretary}','${c}',true,'secretaria'),('${student}','${c}',true,'alumno'),('${outsider}','${other}',true,'direccion');
create table socios(id uuid primary key,club_id uuid,perfil_id uuid,kombax_acceso_estado text,kombax_acceso_email text,kombax_acceso_actualizado_en timestamptz);
insert into socios values('${s}','${c}',null,'invitacion_pendiente','fixture@example.invalid',now());
create table tutores_socios(club_id uuid,socio_id uuid);
create table preinscripciones(club_id uuid,estado text,kombax_activacion_estado text,kombax_invitacion_id uuid,target_socio_id_r120 uuid);
create table invitaciones_club(id uuid primary key,club_id uuid,email text,socio_id uuid,expira_en timestamptz,creado_en timestamptz default now(),email_enviado_en timestamptz,aceptado_en timestamptz,estado text,tipo_invitacion text,email_estado text,student_email_delivery_state text,codigo text default 'PRIVATE-FIXTURE');
create table kombax_actor_audit(actor_perfil_id uuid,club_id uuid,accion text,objeto_tipo text,objeto_id uuid,detalle jsonb);
-- Minimal pre-existing function fixtures; deployment guard hashes must match production.
create function app_kombax_student_invites_list_r280(p_club_id uuid) returns text language sql as $$select 'legacy'::text$$;
create function app_kombax_alumno_aceptar_r59(p_codigo text) returns boolean language sql as $$select exists(select 1 from invitaciones_club where codigo=p_codigo and estado='pendiente')$$;
create function app_kombax_invitacion_validar_v059(p_codigo text,p_email text) returns boolean language sql as $$select exists(select 1 from invitaciones_club where codigo=p_codigo and lower(email)=lower(p_email) and estado='pendiente' and expira_en>now())$$;
`);
const sql=readFileSync('supabase/deploy/core_2027_student_invitation_revoke_REVIEW.sql','utf8');
await assert.rejects(db.exec(sql),/STUDENT_INVITATION_REVOCATION_SOURCE_DRIFT/);await db.exec('rollback');
let fixtureSql=sql;
for(const [name,hash] of [['app_kombax_student_invites_list_r280','1f511206cef45b4a5e28af50349bd96e'],['app_kombax_alumno_aceptar_r59','ae6d9dd8ae07241b70f50e23160727ad'],['app_kombax_invitacion_validar_v059','b1863e14a2a629bd7354cc235da20783']]){
 const h=await get("select md5(prosrc) v from pg_proc where proname=$1",[name]);fixtureSql=fixtureSql.replace(hash,h);
}
await db.exec(fixtureSql);
const a=u(10),b=u(11),expired=u(12),accepted=u(13),foreign=u(14),team=u(15),d=u(16);
for(const [id,club,member,status,type,expiredFlag] of [[a,c,s,'pendiente','alumno',false],[b,c,null,'pendiente','alumno',false],[expired,c,null,'pendiente','alumno',true],[accepted,c,s,'aceptada','alumno',false],[foreign,other,null,'pendiente','alumno',false],[team,c,null,'pendiente','equipo',false],[d,c,null,'pendiente','alumno',false]]){
 await db.query("insert into invitaciones_club(id,club_id,socio_id,email,estado,tipo_invitacion,expira_en,codigo) values($1,$2,$3,'fixture@example.invalid',$4,$5,now()+case when $6 then interval '-1 day' else interval '1 day' end,$7)",[id,club,member,status,type,expiredFlag,id]);
}
await db.query("insert into preinscripciones values($1,'aprobada','invitacion_pendiente',$2,$3)",[c,a,s]);
await db.query("update invitaciones_club set student_email_delivery_state='sending' where id=$1",[b]);
const actor=async id=>await get("select set_config('request.jwt.claim.sub',$1,false) v",[id]);
const revoke=(id,club=c)=>get('select app_kombax_student_invite_revoke_r281($1,$2) v',[club,id]);
const list=async id=>(await db.query('select * from app_kombax_student_invites_list_r281($1)',[id])).rows;
assert.equal(await get("select has_function_privilege('anon','app_kombax_student_invite_revoke_r281(uuid,uuid)','execute') v"),false);
assert.equal(await get("select has_function_privilege('service_role','app_kombax_student_invite_revoke_r281(uuid,uuid)','execute') v"),false);
assert.equal(await get("select has_function_privilege('authenticated','app_kombax_student_invite_revoke_r281(uuid,uuid)','execute') v"),true);
for(const id of [student,outsider]){await actor(id);await db.exec('set role authenticated');await assert.rejects(revoke(a),/NOT_AUTHORIZED/);await assert.rejects(list(c),/NOT_AUTHORIZED/);await db.exec('reset role');}
await actor(manager);await db.exec('set role authenticated');
await assert.rejects(revoke(foreign),/UNAVAILABLE/);
await assert.rejects(revoke(team),/UNAVAILABLE/);
await assert.rejects(revoke(expired),/NOT_PENDING/);
await assert.rejects(revoke(accepted),/NOT_PENDING/);
assert.equal((await revoke(a)).reused,false);assert.equal((await revoke(a)).reused,true);
assert.equal((await list(c)).find(x=>x.id===a).status,'revoked');
assert.equal((await list(c)).find(x=>x.id===expired).status,'expired');
assert.equal((await list(c)).some(x=>x.id===foreign||x.id===team),false);
assert.equal(JSON.stringify(await list(c)).includes('codigo'),false);
await db.exec('reset role');
assert.equal(await get('select kombax_acceso_estado v from socios where id=$1',[s]),'sin_activar');
assert.equal(await get('select kombax_activacion_estado v from preinscripciones where kombax_invitacion_id=$1',[a]),'pendiente_alta');
assert.equal(await get('select estado v from preinscripciones where kombax_invitacion_id=$1',[a]),'aprobada');
assert.equal(await get('select count(*)::int v from kombax_actor_audit'),1);
assert.deepEqual(await get('select detalle v from kombax_actor_audit'),{status:'revoked'});
assert.equal(await get('select app_kombax_invitacion_validar_v059($1,$2) v',[a,'fixture@example.invalid']),false);
assert.equal(await get('select app_kombax_invitacion_validar_v059($1,$2) v',[b,'wrong@example.invalid']),false);
assert.equal(await get('select app_kombax_invitacion_validar_v059($1,$2) v',[b,'fixture@example.invalid']),true);
await actor(secretary);await db.exec('set role authenticated');assert.equal((await revoke(b)).status,'revoked');
assert.equal((await list(c)).find(x=>x.id===b).delivery_status,'unconfirmed');await db.exec('reset role');
assert.equal(await get('select count(*)::int v from kombax_actor_audit'),2);
await db.query("update socios set perfil_id=$1,kombax_acceso_estado='activo' where id=$2",[student,s]);
await db.query('update invitaciones_club set socio_id=$1 where id=$2',[s,d]);
await actor(manager);await db.exec('set role authenticated');await revoke(d);await db.exec('reset role');
assert.equal(await get('select perfil_id v from socios where id=$1',[s]),student);
assert.equal(await get('select kombax_acceso_estado v from socios where id=$1',[s]),'activo');
console.log('PASS invitation cancellation SQL: drift gate, exact authenticated club roles, revoke state, minimized history/audit, idempotency, delivery metadata, linked account not detached (isolated PGlite; production unchanged)');
}finally{await db.close();}
