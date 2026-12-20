import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
const db=new PGlite();
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [club,otherClub,admin,tutor,teen,adult]=[1,2,3,4,5,6].map(id);
const query=(sql,args=[])=>db.query(sql,args),v=async(sql,args=[]) => (await query(sql,args)).rows[0]?.v;
const actor=async x=>v("select set_config('qa.uid',$1,false) v",[x||'']);
const q=async(sql,args=[])=>query(sql,args);
try{
 await db.exec(`
 create schema auth;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select '{}'::jsonb$$;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
 create table clubes(id uuid primary key,activo boolean);
 create table perfiles(id uuid primary key,nombre text,apellidos text);
 create table kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
 create table miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean,unique(club_id,perfil_id,rol));
 create function tiene_rol_club(uuid,variadic text[]) returns boolean language sql stable as $$select exists(select 1 from miembros_club m where m.club_id=$1 and m.perfil_id=auth.uid() and m.activo and m.rol=any($2))$$;
 create table disciplinas(id uuid primary key,club_id uuid,activa boolean);
 create table grupos(id uuid primary key,club_id uuid,disciplina_id uuid,activo boolean,plazas integer);
 create table tarifas(id uuid primary key,club_id uuid,activa boolean);
 create table socios(id uuid primary key default gen_random_uuid(),club_id uuid,perfil_id uuid,nombre text,apellidos text,fecha_nacimiento date,telefono text,email text,tutor_nombre text,tarifa_id uuid,estado text,kombax_acceso_estado text,kombax_acceso_email text,kombax_acceso_modo text,kombax_acceso_actualizado_en timestamptz,kombax_vinculado_en timestamptz,creado_en timestamptz default now(),actualizado_en timestamptz);
 create table socio_disciplinas(id uuid primary key default gen_random_uuid(),club_id uuid,socio_id uuid,disciplina_id uuid,grupo_id uuid,activa boolean,fecha_inicio date,fecha_fin date);
 create table tutores_socios(club_id uuid,tutor_perfil_id uuid,socio_id uuid,parentesco text,contacto_principal boolean,unique(club_id,tutor_perfil_id,socio_id));
 create table preinscripciones(id uuid primary key,club_id uuid,nombre text,apellidos text,fecha_nacimiento date,telefono text,email_acceso text,tutor_email text,tutor_nombre text,parentesco text,tipo_solicitud text,solicitante_perfil_id uuid,estado text,disciplina_id uuid,grupo_id uuid,tarifa_id uuid,observaciones text,revisada_por uuid,revisada_en timestamptz,kombax_activacion_estado text,kombax_invitacion_id uuid,target_socio_id_r120 uuid);
 create table notificaciones(club_id uuid,perfil_id uuid,clave text,tipo text,titulo text,cuerpo text,ruta text,datos jsonb,creada_por uuid);
 create unique index notice_key on notificaciones(club_id,perfil_id,clave) where clave is not null and perfil_id is not null;
 create table invitaciones_club(id uuid primary key default gen_random_uuid(),club_id uuid,socio_id uuid,codigo text,email text,tipo_invitacion text,estado text,expira_en timestamptz,aceptado_por uuid,aceptado_en timestamptz);
 -- Stub R280's verified contract: one live pending invite per email, no replacement of another child.
 create function app_kombax_student_invite_get_or_create_bound_r280(uuid,uuid,text) returns jsonb language plpgsql as $$declare i invitaciones_club;begin
 if exists(select 1 from invitaciones_club where club_id=$1 and lower(email)=lower($3) and estado='pendiente' and expira_en>now() and socio_id is distinct from $2) then raise exception 'STUDENT_INVITATION_ACTIVE_CONFLICT';end if;
 select * into i from invitaciones_club where club_id=$1 and socio_id=$2 and lower(email)=lower($3) and estado='pendiente' and expira_en>now();
 if i.id is null then insert into invitaciones_club(club_id,socio_id,codigo,email,tipo_invitacion,estado,expira_en) values($1,$2,'QA-'||gen_random_uuid(),$3,'alumno','pendiente',now()+interval '1 day') returning * into i;end if;
 return jsonb_build_object('id',i.id,'socio_id',i.socio_id);end$$;
 `);
 const sql=readFileSync('supabase/deploy/r333_club_enrollment_integrity_REVIEW.sql','utf8');
 // Production fingerprint guard is checked against hosted metadata, not fixtures.
 const offset=sql.indexOf('CREATE OR REPLACE FUNCTION public.app_aprobar_preinscripcion');
 assert(offset>0);await db.exec(sql.slice(offset));
 const capacity=readFileSync('supabase/deploy/r333_club_enrollment_capacity_REVIEW.sql','utf8');
 const capOffset=capacity.indexOf('CREATE OR REPLACE FUNCTION public.app_aprobar_preinscripcion');
 assert(capOffset>0);await db.exec(capacity.slice(capOffset));
 await q('insert into clubes values($1,true),($2,true)',[club,otherClub]);
 for(const [u,email,birth] of [[admin,'admin@example.invalid','1980-01-01'],[tutor,'family@example.invalid','1985-01-01'],[teen,'teen@example.invalid','2010-12-31'],[adult,'adult@example.invalid','1990-01-01']]){
  await q('insert into auth.users values($1,$2,now(),null)',[u,email]);
  await q('insert into perfiles values($1,$2,$2)',[u,'QA']);
  await q('insert into kombax_account_private_r117 values($1,$2)',[u,birth]);
 }
 await q("insert into miembros_club values($1,$2,'direccion',true,false)",[club,admin]);
 const submit=(n,{email='family@example.invalid',kind='menor',applicant=null,target=null,clubId=club,state='enviada',birth='2017-01-01'}={})=>q("insert into preinscripciones(id,club_id,nombre,apellidos,fecha_nacimiento,email_acceso,tipo_solicitud,solicitante_perfil_id,estado,kombax_activacion_estado,target_socio_id_r120) values($1,$2,$3,'QA',$4,$5,$6,$7,$8,'pendiente_alta',$9)",[id(n),clubId,'Student'+n,birth,email,kind,applicant,state,target]);
 const approve=n=>v('select app_kombax_preinscripcion_aprobar_r59($1) v',[id(n)]);
 const accept=code=>v('select app_kombax_alumno_aceptar_r59($1) v',[code]);
 const pre=n=>v('select to_jsonb(p) v from preinscripciones p where p.id=$1',[id(n)]);
 await actor(admin);await submit(10);const first=await approve(10);
 assert(first.ok&&first.socio_id&&first.invitation_id);assert.equal((await pre(10)).target_socio_id_r120,first.socio_id);
 const retry=await approve(10);assert.equal(retry.invitation_id,first.invitation_id);assert.equal(await v('select count(*)::int v from invitaciones_club'),1);
 await submit(11);const sibling=await approve(11);assert.notEqual(sibling.socio_id,first.socio_id);assert.equal(sibling.activation,'invitation_conflict');assert.equal(await v("select estado v from invitaciones_club where id=$1",[first.invitation_id]),'pendiente');
 await submit(12,{state:'aprobada'});await assert.rejects(approve(12),/KOMBAX_APPROVED_LINK_REVIEW_REQUIRED/);
 await submit(13,{applicant:teen});await assert.rejects(approve(13),/KOMBAX_AUTHORIZED_ADULT_TUTOR_REQUIRED/);
 await submit(14,{applicant:tutor});const linked=await approve(14);assert.equal(linked.activation,'family_linked');assert.equal((await pre(14)).target_socio_id_r120,linked.socio_id);
 await submit(15,{kind:'adulto',applicant:adult,email:'adult@example.invalid',birth:'1990-01-01'});const aa=await approve(15);assert.equal(aa.activation,'already_linked');assert.equal((await pre(15)).target_socio_id_r120,aa.socio_id);
 await submit(16,{clubId:otherClub});await assert.rejects(approve(16),/permiso/);
 await actor(tutor);const firstCode=await v('select codigo v from invitaciones_club where id=$1',[first.invitation_id]);const result=await accept(firstCode);assert.equal(result.socio_id,first.socio_id);
 assert.equal((await pre(10)).kombax_activacion_estado,'activa');
 assert.equal((await pre(11)).kombax_activacion_estado,'pendiente_alta');
 assert.equal((await pre(12)).kombax_activacion_estado,'pendiente_alta');
 assert.equal(await v('select count(*)::int v from tutores_socios where tutor_perfil_id=$1 and socio_id=$2',[tutor,first.socio_id]),1);
 await assert.rejects(accept(firstCode),/BOUND_STUDENT_INVITATION_REQUIRED/);
 await actor(admin);await submit(17,{email:'teen@example.invalid'});const denied=await approve(17);
 await actor(teen);const deniedCode=await v('select codigo v from invitaciones_club where id=$1',[denied.invitation_id]);await assert.rejects(accept(deniedCode),/KOMBAX_AUTHORIZED_ADULT_TUTOR_REQUIRED/);
 assert.equal((await pre(17)).kombax_activacion_estado,'invitacion_pendiente');
 assert.equal(await v("select estado v from invitaciones_club where id=$1",[denied.invitation_id]),'pendiente');
 // Capacity path: a real SQL approval must persist the waitlist without creating a member or invitation.
 await actor(admin);const discipline=id(70),group=id(71);
 await q('insert into disciplinas values($1,$2,true)',[discipline,club]);
 await q('insert into grupos values($1,$2,$3,true,1)',[group,club,discipline]);
 await submit(20,{email:'seat1@example.invalid',kind:'adulto',birth:'1990-01-01'});
 await q('update preinscripciones set disciplina_id=$1,grupo_id=$2 where id=$3',[discipline,group,id(20)]);
 const seat=await approve(20);assert(seat.socio_id);
 await submit(21,{email:'seat2@example.invalid',kind:'adulto',birth:'1990-01-01'});
 await q('update preinscripciones set disciplina_id=$1,grupo_id=$2 where id=$3',[discipline,group,id(21)]);
 const memberCount=await v('select count(*)::int v from socios'),inviteCount=await v('select count(*)::int v from invitaciones_club');
 const wait=await approve(21);assert.equal(wait.status,'lista_espera');assert.equal(wait.activation,'waitlisted');
 assert.equal((await pre(21)).estado,'lista_espera');assert.equal((await pre(21)).target_socio_id_r120,null);
 assert.equal(await v('select count(*)::int v from socios'),memberCount);assert.equal(await v('select count(*)::int v from invitaciones_club'),inviteCount);
 // Existing enrollment does not consume another place.
 await submit(22,{email:'seat1@example.invalid',kind:'adulto',birth:'1990-01-01',target:seat.socio_id});
 await q('update preinscripciones set disciplina_id=$1,grupo_id=$2 where id=$3',[discipline,group,id(22)]);
 const same=await approve(22);assert.equal(same.socio_id,seat.socio_id);
 assert.equal(await v('select count(*)::int v from socio_disciplinas where grupo_id=$1 and activa',[group]),1);
 await q('update grupos set plazas=2 where id=$1',[group]);const admitted=await approve(21);
 assert(admitted.socio_id);assert.equal((await pre(21)).estado,'aprobada');
 assert.equal(await v('select count(*)::int v from socio_disciplinas where grupo_id=$1 and activa',[group]),2);
 // Pilot onboarding: 10 initial approvals, then 5 more, with unique emails.
 // Isolated fixture; this exercises enrollment SQL with the existing invite stub, not SMTP or Stripe.
 const pilotGroup=id(72);
 await q('insert into grupos(id,club_id,disciplina_id,activo,plazas) values($1,$2,$3,true,15)',[pilotGroup,club,discipline]);
 const pilotMembers=new Set(),pilotInvites=new Set();
 const createPilot=async n=>{
  await submit(n,{email:'pilot-'+n+'@example.invalid',kind:'adulto',birth:'1990-01-01'});
  await q('update preinscripciones set disciplina_id=$1,grupo_id=$2 where id=$3',[discipline,pilotGroup,id(n)]);
  return approve(n);
 };
 for(let n=100;n<115;n++){
  const result=await createPilot(n);
  assert(result.socio_id&&result.invitation_id);
  pilotMembers.add(result.socio_id);pilotInvites.add(result.invitation_id);
  const retry=await approve(n);
  assert.equal(retry.socio_id,result.socio_id);assert.equal(retry.invitation_id,result.invitation_id);
  if(n===109)assert.equal(await v('select count(*)::int v from socio_disciplinas where grupo_id=$1 and activa',[pilotGroup]),10);
 }
 assert.equal(pilotMembers.size,15);assert.equal(pilotInvites.size,15);
 assert.equal(await v('select count(*)::int v from socio_disciplinas where grupo_id=$1 and activa',[pilotGroup]),15);
 const pilotOverflow=await createPilot(115);
 assert.equal(pilotOverflow.status,'lista_espera');
 assert.equal((await pre(115)).target_socio_id_r120,null);
 assert.equal(await v('select count(*)::int v from socio_disciplinas where grupo_id=$1 and activa',[pilotGroup]),15);
 console.log('PASS pilot enrollment: 10 + 5 unique members and invitation records, idempotent approval, 16th waitlisted.');
 console.log('PASS R333 full group persists waiting state, no extra member/invite, existing enrollment not counted twice, retry after capacity opens.');
 console.log('PASS R333 exact enrollment links, idempotency, sibling isolation, adult tutor gate, cross-club permissions, replay rejection and preserved requests.');
}finally{await db.close();}
