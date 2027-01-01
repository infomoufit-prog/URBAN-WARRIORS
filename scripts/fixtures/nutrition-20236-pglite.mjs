import {readFileSync as read} from 'node:fs';
const {PGlite}=await import(process.env.KX_PGLITE_PATH||'@electric-sql/pglite');
export async function makeNutritionFixture({forceCivilMismatch=false}={}){const db=new PGlite();
const civil="(statement_timestamp() at time zone 'Europe/Madrid')::date";
const A='10000000-0000-4000-8000-000000000001',B='10000000-0000-4000-8000-000000000002',MIN='10000000-0000-4000-8000-000000000003',COACH='10000000-0000-4000-8000-000000000004',UNASSIGNED='10000000-0000-4000-8000-000000000005',DIRECTOR='10000000-0000-4000-8000-000000000006',COMP='10000000-0000-4000-8000-000000000007',PRO='10000000-0000-4000-8000-000000000008';
const C='20000000-0000-4000-8000-000000000001',D='20000000-0000-4000-8000-000000000002',M='30000000-0000-4000-8000-000000000001',OM='30000000-0000-4000-8000-000000000002',YM='30000000-0000-4000-8000-000000000003',CP='40000000-0000-4000-8000-000000000001',PP='40000000-0000-4000-8000-000000000002',G='50000000-0000-4000-8000-000000000001',W='50000000-0000-4000-8000-000000000002',EVENT='60000000-0000-4000-8000-000000000001',PART='60000000-0000-4000-8000-000000000002',PREP='60000000-0000-4000-8000-000000000003',EV2='60000000-0000-4000-8000-000000000004',PART2='60000000-0000-4000-8000-000000000005',PREP2='60000000-0000-4000-8000-000000000006',PUB='60000000-0000-4000-8000-000000000007',PUBPART='60000000-0000-4000-8000-000000000008',PUBPREP='60000000-0000-4000-8000-000000000009',SP='60000000-0000-4000-8000-000000000010',BAD='60000000-0000-4000-8000-000000000011';
let seq=0;const id=()=>`70000000-0000-4000-8000-${String(++seq).padStart(12,'0')}`;
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_fed_event_transfer_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select auth.uid() is not null and current_setting('app.live',true)='yes'$$;
create function kx_fed_event_transfer_private.active_account(a uuid) returns boolean language sql stable as $$select a is not null$$;
create table perfiles(id uuid primary key,nombre text,apellidos text);
create table clubes(id uuid primary key,nombre text,activo boolean);
create table kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
create table socios(id uuid primary key,club_id uuid,perfil_id uuid,nombre text,apellidos text,fecha_nacimiento date,estado text,kombax_acceso_estado text,kombax_acceso_modo text);
create table miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);
create table perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,nombre_publico text,fecha_nacimiento_verificada date);
create table kombax_competition_preparations_v216(id uuid primary key,competitor_profile_id uuid,socio_id uuid,club_id uuid,event_id uuid,title text,status text,event_source text,public_participant_id uuid,internal_event_id uuid,internal_participant_id uuid,updated_at timestamptz);
create table evento_participantes(id uuid,club_id uuid,evento_id uuid,socio_id uuid,externo boolean);
create table eventos_competicion(id uuid,club_id uuid,ciclo_estado text);
create table kombax_evento_participantes_publicos(id uuid,evento_id uuid,origen text,competidor_social_profile_id uuid);
create table kombax_social_perfiles(id uuid,sujeto_tipo text,perfil_directo_id uuid,identidad_social_id uuid);
create table identidades_sociales(id uuid,socio_origen_id uuid,perfil_id uuid);
create table kombax_preparation_access_v216(preparation_id uuid,perfil_id uuid,status text,role_code text,permissions text[]);
create table kombax_weight_measurements_v216(id uuid,preparation_id uuid,measured_at timestamptz,weight_kg numeric,verification_kind text,note text,evidence_path text);
create table club_ambito_socios(ambito_id uuid,club_id uuid,socio_id uuid,activo boolean);
create table club_ambitos_trabajo(id uuid,club_id uuid,activo boolean);
create table club_ambito_equipo(ambito_id uuid,club_id uuid,perfil_id uuid,activo boolean,gestionar_seguimiento boolean);
create table club_ambito_grupos(ambito_id uuid,club_id uuid,grupo_id uuid,activo boolean);
create table socio_disciplinas(club_id uuid,socio_id uuid,grupo_id uuid,activa boolean);
create table grupos(id uuid,club_id uuid,activo boolean,monitor_principal_id uuid,nombre text);
create table sesiones_entrenamiento(id uuid,club_id uuid,ciclo_estado text,grupo_id uuid,fecha date,hora_inicio time,hora_fin time);
create table asistencias(club_id uuid,sesion_id uuid,socio_id uuid,ciclo_estado text,estado text);
insert into perfiles values('${A}','Demo','Alumno'),('${B}','Otro','Alumno'),('${MIN}','Menor','Demo'),('${COACH}','Monitor','Demo'),('${UNASSIGNED}','Sin','Ámbito'),('${DIRECTOR}','Director','Demo'),('${COMP}','Competidor','Demo'),('${PRO}','Profesional','Demo');
insert into kombax_account_private_r117 select id,case when id='${MIN}' then current_date-interval '15 years' else current_date-interval '25 years' end from perfiles;
insert into clubes values('${C}','Club Demo',true),('${D}','Otro Club',true);
insert into socios values('${M}','${C}','${A}','Demo','Alumno',null,'activo','activo','alumno'),('${OM}','${D}','${B}','Otro','Alumno',null,'activo','activo','alumno'),('${YM}','${C}','${MIN}','Menor','Demo',null,'activo','activo','alumno');
insert into miembros_club values('${C}','${A}','alumno',true),('${D}','${B}','alumno',true),('${C}','${MIN}','alumno',true),('${C}','${COACH}','monitor',true),('${C}','${UNASSIGNED}','monitor',true),('${C}','${DIRECTOR}','direccion',true);
insert into perfiles_kombax_directos values('${CP}','${COMP}','competidor','activo','Competidor Demo',null),('${PP}','${PRO}','profesional','activo','Profesional Demo',null);
insert into grupos values('${G}','${C}',true,'${COACH}','Kickboxing'),('${W}','${D}',true,'${UNASSIGNED}','Otro');
insert into socio_disciplinas values('${C}','${M}','${G}',true),('${D}','${OM}','${W}',true);
insert into eventos_competicion values('${EVENT}','${C}','activo'),('${EV2}','${C}','activo');
insert into evento_participantes values('${PART}','${C}','${EVENT}','${M}',false),('${PART2}','${C}','${EV2}','${M}',false);
insert into kombax_competition_preparations_v216 values('${PREP}',null,'${M}','${C}',null,'Evento A','active','club_event',null,'${EVENT}','${PART}',now()),('${PREP2}',null,'${M}','${C}',null,'Evento B','active','club_event',null,'${EV2}','${PART2}',now()),('${BAD}',null,'${M}','${C}',null,'Evento incorrecto','active','club_event',null,'${EVENT}','${PART2}',now()),('${PUBPREP}','${CP}',null,null,'${PUB}','Competencia externa','active','kombax_event','${PUBPART}',null,null,now());
insert into kombax_social_perfiles values('${SP}','perfil_directo','${CP}',null);
insert into kombax_evento_participantes_publicos values('${PUBPART}','${PUB}','perfil','${SP}');
insert into kombax_preparation_access_v216 values('${PREP}','${COACH}','active','trainer',array['read']),('${PUBPREP}','${PRO}','active','trainer',array['read']);
insert into kombax_weight_measurements_v216 values(gen_random_uuid(),'${PREP}',now()-interval '3 days',70.25,'self','private note','private.jpg'),(gen_random_uuid(),'${PREP2}',now()-interval '2 days',65,'self','other event','other.jpg'),(gen_random_uuid(),'${PUBPREP}',now()-interval '1 day',81,'team','hidden',null);
insert into sesiones_entrenamiento values('${PART}','${C}','activo','${G}',${civil}-2,'17:00','18:00'),('${PART2}','${D}','activo','${W}',${civil}-1,'17:00','18:00');
insert into asistencias values('${C}','${PART}','${M}','activo','presente'),('${D}','${PART2}','${OM}','activo','presente');
`);
await db.exec(read('supabase/deploy/core_2027_private_nutrition_diary_20236_REVIEW.sql','utf8'));
// Force the legacy session's calendar to differ from the Madrid civil day.
// Earlier session dates reproduce NUTRITION_RANGE; later ones admit tomorrow.
if(forceCivilMismatch){
 await db.exec("set time zone 'Pacific/Pago_Pago'");
 if(!(await db.query("select current_date<>"+civil+" as mismatch")).rows[0].mismatch)await db.exec("set time zone 'Pacific/Kiritimati'");
 const old=(await db.query("select current_date<>"+civil+" as mismatch, kx_nutrition_private.valid_range("+civil+","+civil+") as today_ok,kx_nutrition_private.valid_range("+civil+"+1,"+civil+"+1) as tomorrow_ok")).rows[0];
 if(!old.mismatch||old.today_ok&&!old.tomorrow_ok)throw Error('Legacy civil-date mismatch did not reproduce');
}
await db.exec(read('supabase/deploy/core_2027_private_nutrition_civil_day_20237_REVIEW.sql','utf8'));
await db.exec(read('docs/review/nutrition-competitor-eligibility-20253_REVIEW.sql','utf8'));
const act=(a='',role='authenticated',live='yes')=>db.exec(`reset role;set app.actor='${a}';set app.live='${live}';set role ${role}`);
const q=async(sql,params=[])=> (await db.query('select '+sql+' v',params)).rows[0].v;
return {db,act,q,id,A,B,MIN,COACH,UNASSIGNED,DIRECTOR,COMP,PRO,C,D,M,OM,YM,CP,PP,G,W,EVENT,PART,PREP,EV2,PART2,PREP2,PUB,PUBPART,PUBPREP,SP,BAD};
}
