import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();const c='00000000-0000-4000-8000-000000000001', other='00000000-0000-4000-8000-000000000002', s1='00000000-0000-4000-8000-000000000011',s2='00000000-0000-4000-8000-000000000012';
try{
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select '00000000-0000-4000-8000-000000000015'::uuid$$;
create table clubes(id uuid primary key,activo boolean);insert into clubes values('${c}',true),('${other}',true);
create function tiene_rol_club(uuid,variadic text[]) returns boolean language sql stable as $$select $1='${c}'::uuid and 'secretaria'=any($2)$$;
create table socios(id uuid primary key,club_id uuid,email text,estado text,perfil_id uuid);
insert into socios values('${s1}','${c}','tutor@example.invalid','activo',null),('${s2}','${c}','tutor@example.invalid','activo',null);
create table invitaciones_club(id uuid default gen_random_uuid(),club_id uuid,email text,socio_id uuid,expira_en timestamptz,creado_en timestamptz default now(),email_enviado_en timestamptz,aceptado_en timestamptz,estado text,tipo_invitacion text,email_estado text default 'pendiente',email_error text,codigo text default 'SECRET-TEST-CODE');
create unique index qa_pending on invitaciones_club(club_id,lower(email),tipo_invitacion) where estado='pendiente';
create function app_kombax_invitacion_crear_v059(uuid,text,text,text,text,integer) returns jsonb language plpgsql as $$declare v invitaciones_club;begin
insert into invitaciones_club(club_id,email,expira_en,estado,tipo_invitacion) values($1,$3,now()+make_interval(hours=>$6),'pendiente',$2) returning * into v;return to_jsonb(v);end$$;
create function app_kombax_alumno_invitar_r58(uuid,uuid,text) returns jsonb language plpgsql as $$declare v jsonb;begin
v:=app_kombax_invitacion_crear_v059($1,'alumno',$3,null,null,168);
update invitaciones_club set socio_id=$2 where id=(v->>'id')::uuid;return v||jsonb_build_object('socio_id',$2);end$$;`);
await db.exec(readFileSync('supabase/migration_archive/R306_no_ejecutar/20261217151000_kx_student_invite_sender.sql','utf8'));
const get=async (q,p=[]) => (await db.query(q,p)).rows[0].v;
const create=(email)=>get('select app_kombax_student_invite_get_or_create_r280($1,$2) v',[c,email]);
const bound=(s)=>get('select app_kombax_student_invite_get_or_create_bound_r280($1,$2) v',[c,s]);
const claim=(id,resend=false)=>get('select app_kombax_student_invite_claim_email_r280($1,$2) v',[id,resend]);
const finish=(id,attempt,outcome)=>get('select app_kombax_student_invite_finish_email_r280($1,$2,$3) v',[id,attempt,outcome]);
const list=async id=>(await db.query('select * from app_kombax_student_invites_list_r280($1)',[id])).rows;
await assert.rejects(list(other),/NOT_AUTHORIZED/);
assert.equal(await get("select has_function_privilege('authenticated','app_kombax_student_invite_finish_email_r280(uuid,uuid,text)','execute') v"),false);
assert.equal(await get("select has_function_privilege('service_role','app_kombax_student_invite_claim_email_r280(uuid,boolean)','execute') v"),true);
const a=await create(' QA@EXAMPLE.INVALID ');assert.equal(a.reused,false);assert.equal(a.id,(await create('qa@example.invalid')).id);assert.equal('codigo' in a,false);
const b=await bound(s1);assert.equal(b.socio_id,s1);assert.equal((await bound(s1)).id,b.id);await assert.rejects(bound(s2),/ACTIVE_CONFLICT/);assert.equal((await create('tutor@example.invalid')).id,b.id);
assert.equal((await list(c))[0].status,'pending');assert.equal(JSON.stringify(await list(c)).includes('SECRET'),false);
const x=await claim(a.id);assert.equal(x.status,'claimed');assert.equal((await claim(a.id,true)).status,'delivery_unconfirmed');
assert.equal(await finish(a.id,b.id,'accepted'),false);assert.equal(await finish(a.id,x.attempt_id,'accepted'),true);
assert.equal((await claim(a.id)).status,'already_sent');assert.equal((await claim(a.id,true)).status,'resend_too_soon');
await db.query("update invitaciones_club set student_email_attempt_at=now()-interval '3 minutes',email_enviado_en=now()-interval '3 minutes' where id=$1",[a.id]);
const r=await claim(a.id,true);assert.equal(r.status,'claimed');assert.notEqual(r.attempt_id,x.attempt_id);assert.equal(await finish(a.id,r.attempt_id,'rejected'),true);
const sent=(await list(c)).find(x=>x.id===a.id);assert.equal(sent.status,'sent');assert.equal(sent.delivery_status,'failed');
await db.query("update invitaciones_club set expira_en=now()-interval '1 hour' where id=$1",[b.id]);assert.equal((await claim(b.id,true)).status,'expired');
assert.equal((await list(c)).find(x=>x.id===b.id).status,'expired');
const b2=await bound(s2);assert.notEqual(b.id,b2.id);assert.equal(b2.socio_id,s2);
await db.query("update invitaciones_club set estado='aceptada',aceptado_en=now() where id=$1",[b2.id]);assert.equal((await list(c)).find(x=>x.id===b2.id).status,'accepted');
await assert.rejects(get("select app_kombax_invitacion_email_estado_v059($1,'enviado',null) v",[a.id]),/NOT_AUTHORIZED/);
console.log('PASS personal student sender SQL (role isolation, minimized history, expiry, same-email/ficha, durable claims, dedupe, controlled resend)');
}finally{await db.close();}
