import {csvStudentReview} from '../web/js/core/assist-attachments.js';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(),club='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222',uid='33333333-3333-3333-3333-333333333333',otherActor='44444444-4444-4444-4444-444444444444';
try{
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kombax_customer_ops;create schema kombax_ai_ops;create schema kombax_commercial;create function kombax_commercial.trial_safe_r97(text) returns boolean language sql stable as $$ select false $$;
create table auth.users(id uuid,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
create table public.clubes(id uuid,activo boolean);
create table public.socios(club_id uuid,nombre text,apellidos text,email text,fecha_nacimiento date);
create table public.stub_roles(club_id uuid,actor uuid,role text);
create function public.tiene_rol_club(p_club uuid,variadic p_roles text[]) returns boolean language sql stable as $$select exists(select 1 from public.stub_roles where club_id=p_club and actor=auth.uid() and role=any(p_roles))$$;
create function kombax_ai_ops.migration_access_allowed(uuid,text) returns boolean language sql stable as $$ select true $$;
create table kombax_customer_ops.tickets(ticket_id text,user_ref uuid,category text,tenant_ref text,status text default 'OPEN');
create table kombax_customer_ops.migration_file_analysis(ticket_id text,user_ref uuid,structured_preview jsonb);
create table kombax_customer_ops.migration_imported_records_v271(ticket_id text,source_ref text,user_ref uuid);
create table public.stub_imports(id text);
create function public.app_kombax_migration_import_v271(p_ticket text,p_id uuid,p_records jsonb) returns jsonb language plpgsql as $$begin insert into public.stub_imports values(p_ticket);return jsonb_build_object('ok',true);end$$;
insert into auth.users values ('${uid}',null,false,null),('${otherActor}',null,false,null);
insert into public.clubes values ('${club}',true),('${other}',true);
insert into public.stub_roles values ('${club}','${uid}','direccion'),('${other}','${otherActor}','direccion');
insert into kombax_customer_ops.tickets(ticket_id,user_ref,category,tenant_ref) values ('test','${uid}','MIGRATION','club:${club}');
insert into kombax_customer_ops.migration_file_analysis values ('test','${uid}','{"records":[{"source_ref":"one","kind":"student"},{"source_ref":"two","kind":"student"}]}');
insert into public.socios values ('${club}','Actual','Alumno','test@example.invalid','2000-01-01'),('${other}','New','Alumno','new@example.invalid','2000-01-01');
`);

await db.exec(readFileSync('supabase/deploy/core_2027_assist_local_csv_duplicate_preview_REVIEW.sql','utf8'));
await db.exec(`select set_config('app.actor','${uid}',false)`);
const rows=csvStudentReview('nombre;apellidos;correo\nActual;Alumno;test@example.invalid\nNew;Alumno;new@example.invalid\nActual;Alumno;test@example.invalid');
assert.equal(rows.length,3);assert.equal(rows[2].duplicate,true);
assert.equal(csvStudentReview('nombre;apellidos;correo\nA;B;not-an-email'),null);
assert.equal(csvStudentReview('name;name;surname\nA;B;C'),null);
assert.equal(csvStudentReview('name;surname\n'+Array.from({length:201},()=> 'A;B').join('\n')),null);
const records=rows.map(({name,surname,email})=>({name,surname,email}));
const check=async (input=records)=>(await db.query('select public.app_kx_local_csv_duplicate_preview_v1($1,$2::jsonb) v',['test',JSON.stringify(input)])).rows[0].v;
assert.deepEqual(await check(),{ok:true,conflict_rows:[1,3]});
await assert.rejects(check([{...records[0],source_ref:'one'}]),/CSV_PREVIEW_INVALID/);
assert.equal((await db.query('select count(*)::int n from public.stub_imports')).rows[0].n,0);
await db.exec(`select set_config('app.actor','${otherActor}',false)`);await assert.rejects(check(),/MIGRATION_ACCESS_DENIED/);
await db.exec(`select set_config('app.actor','${uid}',false); update public.stub_roles set role='economia' where actor='${uid}'`);await assert.rejects(check(),/MIGRATION_ACCESS_DENIED/);
await db.exec(`update public.stub_roles set role='direccion' where actor='${uid}';update public.clubes set activo=false where id='${club}'`);await assert.rejects(check(),/MIGRATION_ACCESS_DENIED/);
assert.equal((await db.query("select has_function_privilege('anon','public.app_kx_local_csv_duplicate_preview_v1(text,jsonb)','execute') a")).rows[0].a,false);
console.log('PASS local CSV extraction, same-club only duplicate indexes, wrong role, foreign actor, inactive club, no import');
}finally{await db.close();}
