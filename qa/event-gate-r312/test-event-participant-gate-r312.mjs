import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';
const {PGlite}=await import(pathToFileURL(path.resolve(process.env.KX_QA_DEPS,'node_modules/@electric-sql/pglite/dist/index.js')));
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
await test('exact accepted adult participant; revocation and no inheritance by organizer, presenter or public alias',async()=>{
 const db=new PGlite(),q=(s,a=[])=>db.query(s,a);
 const ev=id(50),ev2=id(51),adult=id(1),organizer=id(2),homonym=id(3),minor=id(4),pending=id(5),nodob=id(6),sameAlias=id(7);
 const act=async(uid,role='authenticated')=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role '+role);};
 const available=async target=>(await q('select public.app_kx_event_participant_available_r312($1) as value',[target])).rows[0].value;
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.kombax_eventos_publicos(id uuid primary key,estado text,creado_por uuid);
 create table public.kombax_evento_participantes_publicos(id uuid primary key,evento_id uuid,origen text,competidor_social_profile_id uuid,estado_inscripcion text,nombre_publico text,creado_por uuid);
 create table public.kombax_social_perfiles(id uuid primary key,perfil_directo_id uuid,sujeto_tipo text,estado text,visible boolean);
 create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text);
 create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);`);
 await q("insert into public.kombax_eventos_publicos values($1,'proximo',$3),($2,'proximo',$3)",[ev,ev2,organizer]);
 await db.exec(await fs.readFile(new URL('./STAGED_event_participant_gate_r312.sql',import.meta.url),'utf8'));
 await act(adult);assert.equal(await available(ev),false);
 await db.exec('reset role');await q('insert into kx_event_participant_gate_r312.enabled_events values($1,true),($2,true)',[ev,ev2]);
 for(const [offset,actor,state,which,who,type,dob] of [
  [10,adult,'aceptada',ev,organizer,'competidor','1980-01-01'],
  [11,minor,'aceptada',ev,organizer,'competidor','2020-01-01'],
  [12,pending,'pendiente',ev,organizer,'competidor','1980-01-01'],
  [13,nodob,'aceptada',ev,organizer,'competidor',null],
  [14,sameAlias,'aceptada',ev2,organizer,'competidor','1980-01-01'],
  [15,homonym,'aceptada',ev,organizer,'profesional','1980-01-01']
 ]){
 await q("insert into public.perfiles_kombax_directos values($1,$2,$3,'activo')",[id(offset),actor,type]);
 await q("insert into public.kombax_social_perfiles values($1,$2,'perfil_directo','activo',false)",[id(offset+20),id(offset)]);
 if(dob)await q('insert into public.kombax_account_private_r117 values($1,$2)',[actor,dob]);
 await q("insert into public.kombax_evento_participantes_publicos values($1,$2,'kombax',$3,$4,'Nombre ficticio repetido',$5)",[id(offset+80),which,id(offset+20),state,who]);
 }
 await q("insert into public.kombax_evento_participantes_publicos values($1,$2,'externa',null,'aceptada','Nombre ficticio repetido',$3)",[id(99),ev,homonym]);
 await act(adult);assert.equal(await available(ev),true);assert.equal(await available(ev2),false);
 for(const who of [organizer,homonym,minor,pending,nodob,sameAlias]){await act(who);assert.equal(await available(ev),false);}
 await act(adult,'anon');await assert.rejects(()=>available(ev),e=>e.code==='42501');
 await act(adult);await assert.rejects(()=>q('select * from kx_event_participant_gate_r312.enabled_events'),e=>e.code==='42501');
 await db.exec('reset role');await q("update public.kombax_evento_participantes_publicos set estado_inscripcion='retirada' where id=$1",[id(90)]);
 await act(adult);assert.equal(await available(ev),false);
 await db.exec('reset role');await q("update public.kombax_evento_participantes_publicos set estado_inscripcion='aceptada' where id=$1",[id(90)]);
 await q("update public.kombax_eventos_publicos set estado='cancelado' where id=$1",[ev]);
 await act(adult);assert.equal(await available(ev),false);
 } finally{await db.close();}
});
