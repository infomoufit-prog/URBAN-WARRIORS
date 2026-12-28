import fs from 'node:fs';import assert from 'node:assert/strict';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),club=id(1),other=id(2),actor=id(10),student=id(11),member=id(15),homonym=id(16),otherMember=id(17);
const exec=s=>db.exec(s),q=(s,p=[])=>db.query(s,p),val=async(s,p=[])=> (await q(s,p)).rows[0].v,read=n=>fs.readFileSync(new URL('../supabase/deploy/'+n,import.meta.url),'utf8');
const as=async a=>exec(`reset role;set app.actor='${a}';set role authenticated`);
try{
 await exec(`set time zone 'Europe/Madrid';create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
 create table public.clubes(id uuid primary key,nombre text,logo_url text,activo boolean);create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,nombre text,apellidos text,estado text);create table public.notificaciones(club_id uuid,perfil_id uuid,clave text,tipo text,titulo text,cuerpo text,ruta text,datos jsonb,unique(club_id,perfil_id,clave));
 create table public.cuotas(id uuid primary key,club_id uuid,socio_id uuid,concepto text,concepto_publico text,importe numeric(10,2),estado text,creado_en timestamptz);create table public.finance_document_lifecycle_v155(club_id uuid,entity_type text,entity_id uuid,estado text);
 insert into public.clubes values('${club}','CLUB FIXTURE',null,true),('${other}','OTHER FIXTURE',null,true);
 insert into auth.users values('${actor}',null,false,null),('${student}',null,false,null);
 insert into public.miembros_club values('${club}','${actor}','direccion',true),('${club}','${student}','alumno',true);
 insert into public.socios values('${member}','${club}','${student}','Test','Student','activo'),('${homonym}','${club}',null,'Same','Name','activo'),('${id(18)}','${club}',null,'Same','Name','activo'),('${otherMember}','${other}',null,'Other','Student','activo');
 insert into public.cuotas values('${id(31)}','${club}','${member}','oldest quota','Oldest',1,'pendiente','2025-01-01T10:00:00Z'),('${id(32)}','${club}','${member}','newest quota','Newest',9,'pagada','2026-02-01T10:00:00Z'),('${id(33)}','${club}','${member}','trashed','Trashed',9,'pagada','2024-02-01T10:00:00Z'),('${id(34)}','${other}','${otherMember}','other','Other',200,'pagada','2023-02-01T10:00:00Z');
 insert into public.finance_document_lifecycle_v155 values('${club}','cuota','${id(33)}','trash');
 `);
 await exec(read('core_2027_oneoff_collection_REVIEW.sql'));await exec(read('core_2027_assist_charge_read_20232_REVIEW.sql'));
 await as(actor);let oneoff=await val(`select app_kx_collection_create_v1('${club}','${id(100)}','${member}',null,'Fixture material',100,'cash',(now() at time zone 'Europe/Madrid')::date,(now() at time zone 'Europe/Madrid')::date,'manual',null) v`);
 await exec('reset role');await exec(`update kx_collection_private.operations set created_at='2025-12-31T23:30:00Z' where id='${oneoff.id}'`);await as(actor);
 const get=([c=club,m=null,n=null,r=null,k='all',o='latest',y=null,l=10]=[])=>val('select app_kx_assist_charge_read_v1($1,$2,$3,$4,$5,$6,$7,$8) v',[c,m,n,r,k,o,y,l]);
 let a=await get();assert.equal(a.total,3);assert.equal(a.rows[0].id,id(32));assert.equal(a.rows[1].id,oneoff.id);assert.equal(a.rows[1].amount_minor,100);assert.equal(a.rows[1].state,'pending');assert.deepEqual(Object.keys(a.rows[1]).sort(),['id','kind','created_at','concept','amount_minor','state','reference','demo'].sort());
 a=await get([club,member,null,null,'all','oldest',null,1]);assert.equal(a.total,3);assert.equal(a.rows[0].id,id(31));
 a=await get([club,null,'Test Student',null,'all','latest',2026,20]);assert.equal(a.total,2);assert.equal(a.rows[1].id,oneoff.id); // Madrid year boundary
 assert.equal((await get([club,null,'Same Name'])).status,'member_ambiguous');assert.equal((await get([club,null,'Missing'])).status,'member_not_found');assert.equal((await get([club,otherMember])).status,'member_not_found');
 assert.equal((await get([club,null,null,oneoff.reference])).total,1);assert.equal((await get([club,null,null,id(32)])).rows[0].id,id(32));assert.equal((await get([club,null,null,id(34)])).total,0);
 assert.equal((await get([club,null,null,null,'quota'])).total,2);assert.equal((await get([club,null,null,null,'oneoff'])).total,1);
 assert.equal((await get([club,homonym])).total,0);await assert.rejects(get([club,null,null,'x']),/INVALID_QUERY/);await assert.rejects(get([club,null,null,null,'all','latest',null,21]),/INVALID_QUERY/);
 await assert.rejects(get([other]),/NOT_AUTHORIZED/);await as(student);await assert.rejects(get(),/NOT_AUTHORIZED/);
 await exec('reset role;set role anon');await assert.rejects(get(),/permission denied/);await exec('reset role;set role service_role');await assert.rejects(get(),/permission denied/);
 await exec('reset role');await exec(`update public.clubes set activo=false where id='${club}'`);await as(actor);await assert.rejects(get(),/NOT_AUTHORIZED/);
 console.log('PASS isolated charge read: cross-source ordering and Madrid year boundary, exact member and reference, homonym/zero, trash exclusion, fixed field list, bounded results and anonymous/role/cross-club/inactive denials');
}finally{await db.close();}
