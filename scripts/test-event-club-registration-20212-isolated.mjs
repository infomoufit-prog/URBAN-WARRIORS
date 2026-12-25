import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {transferIndex,transferState,transferReceipt} from '../web/js/core/federation-event-transfer-model.js';
const {db,secondConnection}=await openIsolatedPg({label:'kx-fed-club-reg-20212'});let checks=0;
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [C,C2,F,F2,CA,FA,OTHER,ATH,MIN,THIRD,E,E2,E3,IE,IE2,CON,S1,S2,S3,S4,IP1,IP2,IP3,IP4,CP,CP2,SP1,SP2,SP3,DP1,DP2,DP3,P1,P2,P3,P4,P5]=Array.from({length:37},(_,i)=>id(i+1));
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const deny=async p=>{await assert.rejects(p);checks++};
const actor=a=>db.query("select set_config('app.actor',$1,false),set_config('request.jwt.claim.session_id',$2,false)",[a||'',a||'']);
const aff=(side,act,payload={},scope=side==='club'?C:F)=>db.query('select public.app_kx_fed_aff_v1($1,$2,$3,$4::jsonb) r',[scope,side,act,JSON.stringify(payload)]).then(q=>q.rows[0].r);
let rel;
const coord=(side,act,payload={})=>db.query('select public.app_kx_fed_coord_v1($1,$2,$3,$4::jsonb) r',[rel,side,act,JSON.stringify(payload)]).then(q=>q.rows[0].r);
const versions=new Map();
const call=(side,act='state',payload={},r=rel,event=E)=>db.query('select public.app_kx_fed_event_transfer_v1($1,$2,$3,$4,$5::jsonb) r',[r,event,side,act,JSON.stringify(payload)]).then(q=>{const out=q.rows[0].r;const scope={side,subjectId:act==='index'?payload.subject_id:side==='club'?C:F,eventId:act==='index'?payload.event_id:event,relationshipId:act==='index'?null:r};const parsed=act==='index'?transferIndex(out,scope,{offset:payload.offset||0,limit:payload.limit||30}):transferState(out,scope);checks++;if(out.receipt){transferReceipt(parsed,payload.request_key,act,payload.proposal_id,payload.expected_revision);checks++;}if(side==='club')for(const c of out.candidates||[])versions.set(c.id,c.source_version);return out;});
const pick=(source,record)=>({source,id:record,source_version:versions.get(record)||'0'.repeat(64)});
const submit=(key,...selection)=>({request_key:key,selection});
const decision=(key,p,revision=p.revision)=>({request_key:key,proposal_id:p.id,expected_revision:revision});
const json=q=>JSON.stringify(q);
try{
await db.exec(`
create role anon;create role authenticated;create role service_role;create schema auth;
create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create table public.clubes(id uuid primary key,activo boolean not null,nombre text not null);
create table public.perfiles_club_publicos(club_id uuid primary key,slug text,nombre_publico text,visible boolean,moderacion_oculta boolean);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,workflow_estado text,nombre_publico text,slug text,moderacion_estado text DEFAULT 'normal');
create table public.kombax_federation_club_relationships_v200(id uuid primary key default gen_random_uuid(),federation_profile_id uuid not null,club_id uuid not null,status text,relationship_label text,private_note text not null,requested_by uuid,approved_by uuid,updated_at timestamptz not null default now(),unique(federation_profile_id,club_id));
create table public.test_permissions(actor uuid,scope uuid,cap text);
create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text,coordinacion boolean);
create function public.app_kombax_federation_team_has_capability_v200(uuid,text) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap=$2)$$;
create function public.app_kombax_club_federation_staff_v200(uuid) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap='club.staff')$$;
create function public.app_puede_gestionar_eventos_v033(uuid) returns boolean language sql stable as $$select exists(select 1 from public.test_permissions where actor=auth.uid() and scope=$1 and cap='club.events')$$;
create table public.kombax_entitlements(sujeto_tipo text,sujeto_id uuid,capacidad_clave text,activa boolean,inicia_en timestamptz,termina_en timestamptz);
create schema kombax_commercial;create table public.test_plans(subject uuid,plan text);
create function kombax_commercial.active_plan_r64(text,uuid) returns text language sql stable as $$select plan from public.test_plans where subject=$2$$;
create function kombax_commercial.unconsumed_event_publication_entitlement_r64(text,uuid) returns uuid language sql stable as $$select null::uuid$$;
create function public.app_kombax_eventos_sujeto_puede_organizar_v160(text,uuid) returns boolean language sql stable as $$select $1='perfil_directo' and exists(select 1 from public.perfiles_kombax_directos d join public.test_plans p on p.subject=d.id where d.id=$2 and d.perfil_id=auth.uid() and d.estado='activo' and d.verificacion_estado='verificado' and p.plan='federation')$$;
create table public.kombax_eventos_publicos(id uuid primary key,creador_tipo text,creador_perfil_directo_id uuid,tipo text,nombre text,estado text,visibilidad text,publicado_en timestamptz,fecha_inicio timestamptz,fecha_fin timestamptz,creador_club_id uuid);
create table public.kombax_event_visibility_v236(event_id uuid,mode text);
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_event_visibility_v236 where event_id=$1$$;
create schema kx_event_lifecycle_private;create table kx_event_lifecycle_private.actions(event_id uuid primary key);
create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_eventos_publicos e where e.id=$1 and public.app_kombax_eventos_sujeto_puede_organizar_v160(e.creador_tipo,e.creador_perfil_directo_id))$$;
create table public.eventos_competicion(id uuid primary key,club_id uuid,estado text,ciclo_estado text DEFAULT 'activo');
create table public.kombax_event_connections_v220(id uuid primary key,internal_event_id uuid,public_event_id uuid,owner_club_id uuid,status text,authorization_status text,authorized_by uuid,authorized_at timestamptz,updated_at timestamptz);
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,kombax_acceso_estado text,kombax_acceso_modo text,fecha_nacimiento date,actualizado_en timestamptz, email text, notas_internas text);
create table public.evento_participantes(id uuid primary key,evento_id uuid,club_id uuid,estado text,externo boolean,socio_id uuid,nombre text,apellidos text,actualizado_en timestamptz,peso numeric,observaciones text);
create table public.kombax_evento_entidades(evento_id uuid,social_profile_id uuid,estado text,puede_gestionar boolean);
create table public.kombax_social_perfiles(id uuid primary key,sujeto_tipo text,club_id uuid,perfil_directo_id uuid,estado text,visible boolean);
create function public.app_kombax_eventos_social_subject_v160(uuid) returns table(sujeto_tipo text,sujeto_id uuid,perfil_tipo text) language sql stable as $$select s.sujeto_tipo,coalesce(s.club_id,s.perfil_directo_id),'demo'::text from public.kombax_social_perfiles s where s.id=$1 and s.visible and s.estado='activo'$$;
create function public.app_kombax_eventos_puede_actuar_social_v160(uuid) returns boolean language sql stable as $$select false$$;
create table public.kombax_evento_participantes_publicos(id uuid primary key,evento_id uuid,origen text,competidor_social_profile_id uuid,presentado_por_social_profile_id uuid,club_social_profile_id uuid,nombre_publico text,disciplina text,categoria text,estado_inscripcion text,creado_por uuid,actualizado_en timestamptz,peso numeric,visible_publico boolean);
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
insert into auth.users select x,null,null,false from unnest(array['${CA}','${FA}','${OTHER}','${ATH}','${MIN}','${THIRD}']::uuid[]) x;
insert into public.clubes values('${C}',true,'Club DEMO'),('${C2}',true,'Privado ajeno');
insert into public.perfiles_club_publicos values('${C}','club-demo','Club DEMO',true,false),('${C2}','otro','Privado ajeno',true,false);
insert into public.perfiles_kombax_directos(id,perfil_id,tipo,estado,verificacion_estado,workflow_estado,nombre_publico,slug) values
('${F}','${FA}','federacion','activo','verificado','verified','Federación DEMO','fed-demo'),
('${F2}','${OTHER}','federacion','activo','verificado','verified','Federación ajena','fed-other'),
('${DP1}','${ATH}','competidor','activo','no_iniciada','limited','Atleta adulto DEMO','ath'),
('${DP2}','${MIN}','competidor','activo','no_iniciada','limited','Menor reservado','minor'),
('${DP3}','${THIRD}','competidor','activo','no_iniciada','limited','Tercero reservado','third');
insert into public.miembros_club values('${C}','${CA}',true,'direccion',false),('${C2}','${OTHER}',true,'direccion',false);
insert into public.test_permissions values('${CA}','${C}','club.staff'),('${CA}','${C}','club.events'),('${FA}','${F}','federation.clubs.manage'),('${FA}','${F}','federation.team.communications'),('${OTHER}','${C2}','club.staff'),('${OTHER}','${C2}','club.events'),('${OTHER}','${F2}','federation.clubs.manage');
insert into public.test_plans values('${F}','federation'),('${F2}','federation');
insert into public.kombax_eventos_publicos(id,creador_tipo,creador_perfil_directo_id,tipo,nombre,estado,visibilidad,publicado_en,fecha_inicio,fecha_fin) values
('${E}','perfil_directo','${F}','campeonato','Campeonato DEMO','inscripciones_abiertas','publico',now(),now()+interval '10 days',now()+interval '11 days'),
('${E2}','perfil_directo','${F2}','campeonato','Evento ajeno','inscripciones_abiertas','publico',now(),now()+interval '10 days',now()+interval '11 days'),
('${E3}','perfil_directo','${F}','campeonato','Evento privado reservado','borrador','privado',null,now()+interval '10 days',now()+interval '11 days');
insert into public.kombax_event_visibility_v236 values('${E}','public'),('${E2}','public'),('${E3}','private');
insert into public.eventos_competicion(id,club_id,estado) values('${IE}','${C}','abierto'),('${IE2}','${C2}','abierto');
insert into public.kombax_event_connections_v220 values('${CON}','${IE}','${E}','${C}','connected','approved','${FA}',now(),now());
insert into public.socios values
('${S1}','${C}','${ATH}','activo','activo','alumno','2000-01-01',now(),'SECRET_EMAIL','SECRET_NOTES'),
('${S2}','${C}','${MIN}','activo','activo','alumno',(current_date-interval '15 years')::date,now(),'MIN_EMAIL','MIN_NOTES'),
('${S3}','${C}','${THIRD}','activo','activo','alumno','2001-01-01',now(),'THIRD_EMAIL','THIRD_NOTES'),
('${S4}','${C2}','${ATH}','activo','activo','alumno','2000-01-01',now(),'FOREIGN_EMAIL','FOREIGN_NOTES');
insert into public.kombax_account_private_r117 values('${ATH}','2000-01-01'),('${MIN}',(current_date-interval '15 years')::date),('${THIRD}','2001-01-01');
insert into public.evento_participantes values
('${IP1}','${IE}','${C}','confirmado',false,'${S1}','Adulto duplicado interno','Demo',now(),80,'PRIVATE_MEDICAL'),
('${IP2}','${IE}','${C}','confirmado',false,'${S2}','Menor reservado','Demo',now(),50,'PRIVATE_HEALTH'),
('${IP3}','${IE}','${C}','solicitado',false,'${S3}','No confirmado','Demo',now(),60,'PRIVATE_NOTES'),
('${IP4}','${IE2}','${C2}','confirmado',false,'${S4}','OTRO CLUB','Demo',now(),70,'PRIVATE_OTHER');
insert into public.kombax_social_perfiles values('${CP}','club','${C}',null,'activo',true),('${CP2}','club','${C2}',null,'activo',true),('${SP1}','perfil_directo',null,'${DP1}','activo',true),('${SP2}','perfil_directo',null,'${DP2}','activo',true),('${SP3}','perfil_directo',null,'${DP3}','activo',true);
insert into public.kombax_evento_participantes_publicos values
('${P1}','${E}','kombax','${SP1}','${SP1}','${CP}','Atleta adulto DEMO','Boxeo','Amateur','aceptada','${ATH}',now(),70,true),
('${P2}','${E}','kombax','${SP2}','${SP2}','${CP}','Menor reservado','Boxeo','Junior','aceptada','${MIN}',now(),50,false),
('${P3}','${E}','kombax','${SP3}','${CP}','${CP}','Tercero reservado','Boxeo','Amateur','pendiente','${CA}',now(),60,false),
('${P4}','${E}','externa',null,'${CP}','${CP}','Externo reservado','Boxeo','Amateur','pendiente','${CA}',now(),60,false),
('${P5}','${E2}','kombax','${SP1}','${SP1}','${CP}','REGISTRO AJENO','Boxeo','Amateur','aceptada','${ATH}',now(),70,false);
`);
for(const f of ['core_2027_federation_affiliations_REVIEW.sql','core_2027_federation_coordination_REVIEW.sql','core_2027_federation_event_transfer_REVIEW.sql'])await db.exec(await readFile(new URL('../supabase/deploy/'+f,import.meta.url),'utf8'));
// Establish actual bilateral consent through existing production-equivalent RPCs.
await actor(FA);const affReq=await aff('federation','request',{target_id:C,request_key:id(100),duration_months:12,kind:'affiliation',relationship_label:'DEMO afiliación',shared_message:''});
await actor(CA);await aff('club','accept',{id:affReq.request_id});rel=(await db.query('select id from public.kombax_federation_club_relationships_v200')).rows[0].id;

await db.exec(`
alter table public.kombax_evento_entidades add column id uuid default gen_random_uuid() primary key,add column rol text,add column origen text,add column orden int,add column creado_por uuid,add column respondido_por uuid,add column respondido_en timestamptz,add column actualizado_en timestamptz;
alter table public.kombax_social_perfiles add column nombre_publico text;
insert into public.kombax_social_perfiles(id,sujeto_tipo,perfil_directo_id,estado,visible,nombre_publico) values ('${id(51)}','perfil_directo','${F2}','activo',true,'FED AVAL DEMO');
create table public.kombax_event_visibility_clubs_v236(event_id uuid,club_id uuid);
create schema kx_event_model_private;
create table kx_event_model_private.settings(event_id uuid primary key,organizer_type text,organizer_id uuid,event_class text,audience text,revision integer);
insert into kx_event_model_private.settings values('${E}','perfil_directo','${F}','federated','public',1),('${E3}','perfil_directo','${F}','open','public',1);
create table public.kombax_federation_licenses_v200(id uuid primary key,federation_profile_id uuid,club_id uuid,holder_profile_id uuid,holder_club_member_id uuid,holder_direct_profile_id uuid,discipline text,category text,status text,verification_status text,valid_from date,expires_at date,updated_at timestamptz);
insert into public.kombax_federation_licenses_v200 values('${id(60)}','${F2}','${C}','${ATH}','${S1}','${DP1}','Boxeo','Amateur','active','verified',current_date-1,current_date+60,now());
`);
for(const f of ['core_2027_event_federation_coordination_20211_REVIEW.sql','core_2027_event_federated_license_20211_REVIEW.sql'])await db.exec(await readFile(new URL('../supabase/deploy/'+f,import.meta.url),'utf8'));
const act=(subType,sub,action='state',payload={},event=E)=>db.query('select public.app_kx_event_federation_coord_v1($1,$2,$3,$4,$5::jsonb) r',[event,subType,sub,action,JSON.stringify(payload)]).then(q=>q.rows[0].r);
const lic=(action,version=null,registration=P1,license=id(60))=>db.query('select public.app_kx_event_license_consent_v1($1,$2,$3,$4,$5) r',[E,registration,license,action,version]).then(q=>q.rows[0].r);
const holderIndex=(prof=DP1,license=id(61),withdrawals=false)=>db.query('select public.app_kx_event_license_holder_index_v1($1,$2,$3) r',[prof,license,withdrawals]).then(q=>q.rows[0].r);
const valid=(registration=P1,sub=F)=>db.query('select public.app_kx_event_federated_license_valid_v1($1,$2,$3,$4) r',[E,registration,'perfil_directo',sub]).then(q=>q.rows[0].r);
await deny(db.exec(`update public.kombax_eventos_publicos set estado='publicado',visibilidad='publico' where id='${E3}'`));
await db.exec(`update public.kombax_event_visibility_v236 set mode='public' where event_id='${E3}';update public.kombax_eventos_publicos set estado='publicado',visibilidad='publico' where id='${E3}';update public.kombax_eventos_publicos set estado='borrador' where id='${E3}';update kx_event_model_private.settings set audience='selected_clubs',revision=2 where event_id='${E3}'`);
await deny(db.exec(`update public.kombax_eventos_publicos set estado='publicado',visibilidad='publico' where id='${E3}'`));
await db.exec(`update public.kombax_event_visibility_v236 set mode='selected_clubs' where event_id='${E3}'`);
await deny(db.exec(`update public.kombax_eventos_publicos set estado='publicado',visibilidad='invitacion' where id='${E3}'`));
await db.exec(`insert into public.kombax_event_visibility_clubs_v236 values('${E3}','${C}');update public.kombax_eventos_publicos set estado='publicado',visibilidad='invitacion' where id='${E3}'`);
await actor(FA);eq((await act('perfil_directo',F)).enabled,false);await deny(act('perfil_directo',F,'request_aval',{request_id:id(101),target_id:F2}));eq(await valid(),false);
await db.exec('update kx_event_fed_coord_private.config set enabled=true');
await deny(act('perfil_directo',F,'request_aval',{request_id:id(101),target_id:F}));
await deny(db.exec(`insert into public.kombax_evento_entidades(evento_id,social_profile_id,estado,puede_gestionar,rol,origen) values('${E}','${id(51)}','aceptada',false,'avala','kombax')`));
let a=await act('perfil_directo',F,'request_aval',{request_id:id(101),target_id:F2});let inv=a.invitations[0];eq(inv.status,'pending');eq(a.role,'organizer');eq(a.publication_ready,false);eq((await act('perfil_directo',F,'request_aval',{request_id:id(101),target_id:F2})).receipt,a.receipt);
await deny(act('perfil_directo',F,'accept',{request_id:id(102),invitation_id:inv.id,expected_revision:1}));
await actor(CA);await deny(act('club',C,'state'));await actor(OTHER);let inbox=await act('perfil_directo',F2);eq(inbox.role,'recipient');eq(inbox.invitations[0].can_accept,true);
a=await act('perfil_directo',F2,'accept',{request_id:id(102),invitation_id:inv.id,expected_revision:1});eq(a.invitations[0].status,'accepted');eq(a.invitations[0].responsible_confirmed,true);eq((await db.query('select estado,puede_gestionar from public.kombax_evento_entidades')).rows,[{estado:'aceptada',puede_gestionar:false}]);
await actor(FA);a=await act('perfil_directo',F,'invite_club',{request_id:id(103),target_id:C,capacity:8});let ci=a.invitations.find(x=>x.kind==='club_participation');eq(ci.capacity,8);await actor(CA);a=await act('club',C,'state');eq(a.invitations.length,1);eq(a.invitations[0].id,ci.id);a=await act('club',C,'accept',{request_id:id(104),invitation_id:ci.id,expected_revision:1});eq(a.invitations[0].status,'accepted');

await db.exec(`
alter table public.kombax_evento_participantes_publicos alter column id set default gen_random_uuid(),alter column actualizado_en set default now(),add column club_nombre text;
create unique index fixture_unique_reg on public.kombax_evento_participantes_publicos(evento_id,competidor_social_profile_id) where competidor_social_profile_id is not null and estado_inscripcion<>'retirada';
alter table auth.users add column email_confirmed_at timestamptz default now();
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);insert into auth.sessions select id,id,null from auth.users;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.session_id',true))$$;
create schema kx_event_sport_control_private;
create table public.kombax_evento_combates_publicos(id uuid default gen_random_uuid() primary key,evento_id uuid,estado text,participante_a_id uuid,participante_b_id uuid,visible_publico boolean default false,actualizado_en timestamptz default now());
create schema kx_event_match_private;create table kx_event_match_private.proposals(event_id uuid,fight_id uuid,anchor_id uuid,candidate_id uuid);
update public.kombax_social_perfiles set nombre_publico='DEMO Adulto' where id='${SP1}';
insert into public.kombax_federation_licenses_v200 values('${id(61)}','${F}','${C}','${ATH}','${S1}','${DP1}','Boxeo','Amateur','active','verified',current_date-1,current_date+60,now()),('${id(62)}','${F}','${C}','${MIN}','${S2}','${DP2}','Boxeo','Amateur','active','verified',current_date-1,current_date+60,now());
create schema kx_event_publication_private;
create table kx_event_publication_private.fixture_policy(event_id uuid primary key,version text,enabled boolean);
insert into kx_event_publication_private.fixture_policy values('${E}','policyfixture',true);
create function kx_event_publication_private.registration_policy(uuid,text,text) returns jsonb language sql stable as $$select jsonb_build_object('eligible',p.enabled and $2='Boxeo' and $3='Amateur','weight_min',60,'weight_max',80,'age_min',18,'age_max',40,'policy_version',p.version,'federation_id','${F}') from kx_event_publication_private.fixture_policy p where p.event_id=$1$$;
create function kx_event_publication_private.lock_registration_policy(uuid) returns void language plpgsql as $$begin perform 1 from kx_event_publication_private.fixture_policy where event_id=$1 for share;end$$;
`);
await actor(CA);await coord('club','enable');await actor(FA);await coord('federation','enable');
const controlSql=await readFile(new URL('../supabase/deploy/core_2027_event_sport_control_REVIEW.sql',import.meta.url),'utf8');await db.exec(controlSql.slice(controlSql.indexOf('create function kx_event_sport_control_private.auth_live()'),controlSql.indexOf('-- Bind the selected organizer')));
const sessionOverlay=await readFile(new URL('../supabase/deploy/core_2027_event_license_live_session_20212_REVIEW.sql',import.meta.url),'utf8');await db.exec(sessionOverlay);await db.exec(sessionOverlay);
// Original 20211 self-registration, session guard and independent withdrawal.
await actor(ATH);let legacy=await lic('preview',null,P1,id(61));eq(legacy.status,'review');eq((await holderIndex()).items[0].can_consent,true);
await db.query('delete from auth.sessions where user_id=$1',[ATH]);await deny(lic('preview',null,P1,id(61)));await deny(lic('consent',legacy.scope_version,P1,id(61)));await deny(holderIndex());
await db.query('insert into auth.sessions values($1,$1,null)',[ATH]);
await db.query("select set_config('request.jwt.claim.session_id',$1,false)",[CA]);await deny(holderIndex());await actor(ATH);
await db.query("update auth.users set email_confirmed_at=NULL where id=$1",[ATH]);await deny(lic('preview',null,P1,id(61)));await db.query("update auth.users set email_confirmed_at=now() where id=$1",[ATH]);
if(secondConnection){
 await secondConnection.query("select set_config('app.actor',$1,false),set_config('request.jwt.claim.session_id',$1,false)",[ATH]);
 await db.exec(`begin;delete from auth.sessions where user_id='${ATH}'`);
 const racing=secondConnection.query('select public.app_kx_event_license_consent_v1($1,$2,$3,$4,$5)',[E,P1,id(61),'consent',legacy.scope_version]).then(()=>false,()=>true);
 try{eq(await waitForLock(db,secondConnection),true);}finally{await db.exec('commit');}
 eq(await racing,true);await db.query('insert into auth.sessions values($1,$1,null)',[ATH]);
}
eq((await lic('consent',legacy.scope_version,P1,id(61))).status,'consented');eq((await holderIndex()).items[0].status,'consented');
await db.query("update auth.sessions set not_after=now()-interval '1 minute' where user_id=$1",[ATH]);await deny(lic('withdraw',null,P1,id(61)));await deny(holderIndex());
await db.query('update auth.sessions set not_after=NULL where user_id=$1',[ATH]);await db.exec('update kx_event_fed_coord_private.config set enabled=false');eq((await holderIndex()).withdrawals_only,true);eq((await lic('withdraw',null,P1,id(61))).status,'withdrawn');eq((await holderIndex()).items[0].status,'withdrawn');
await db.exec('update kx_event_fed_coord_private.config set enabled=true');await db.query('delete from public.kombax_evento_participantes_publicos where id=$1',[P1]);
eq((await db.query("select has_function_privilege('authenticated','public.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text)','execute') r")).rows[0].r,true);
eq((await db.query("select has_function_privilege('authenticated','kx_event_license_private.app_kx_event_license_consent_v1(uuid,uuid,uuid,text,text)','execute') r")).rows[0].r,false);
eq((await db.query("select has_function_privilege('authenticated','kx_event_license_private.app_kx_event_license_holder_index_v1(uuid,uuid,boolean)','execute') r")).rows[0].r,false);
eq((await db.query("select has_function_privilege('anon','public.app_kx_event_license_holder_index_v1(uuid,uuid,boolean)','execute') r")).rows[0].r,false);
const overlay=await readFile(new URL('../supabase/deploy/core_2027_event_club_registration_20212_REVIEW.sql',import.meta.url),'utf8');await db.exec(overlay);await db.exec(overlay);
const reg=(type,subject,action='state',payload={},event=E)=>db.query('select public.app_kx_event_club_registration_v1($1,$2,$3,$4,$5::jsonb) r',[event,type,subject,action,JSON.stringify(payload)]).then(q=>q.rows[0].r);
await actor(CA);eq((await reg('club',C,'index',{},null)).items,[]);await deny(reg('club',C,'propose',{request_id:id(201),license_id:id(61),declared_weight:73,source_version:'wrong'}));
await db.exec('update kx_event_club_reg_private.config set enabled=true');
await actor(OTHER);await deny(reg('club',C,'state'));await actor(CA);let st=await reg('club',C);eq(st.candidates.map(c=>c.license_id),[id(61)]);eq(st.items,[]);let cand=st.candidates[0];
await deny(reg('club',C,'propose',{request_id:id(201),license_id:id(61),declared_weight:81,source_version:cand.source_version}));
await deny(reg('club',C,'propose',{request_id:id(201),license_id:id(61),declared_weight:73,source_version:'wrong'}));
const payload={request_id:id(201),license_id:id(61),declared_weight:73,source_version:cand.source_version};
st=await reg('club',C,'propose',payload);let p=st.items[0];eq(p.status,'pending');eq(p.registration_id,null);eq(st.candidates,[]);eq((await reg('club',C,'propose',payload)).receipt,st.receipt);
await db.exec(`insert into public.kombax_federation_licenses_v200 values('${id(63)}','${F}','${C}','${THIRD}','${S3}','${DP3}','Boxeo','Amateur','active','verified',current_date-1,current_date+60,now());update kx_event_fed_coord_private.invitations set capacity=4 where event_id='${E}' and kind='club_participation' and target_id='${C}'`);
const thirdCandidate=(await reg('club',C)).candidates.find(x=>x.license_id===id(63));assert.ok(thirdCandidate);checks++;
await deny(reg('club',C,'propose',{request_id:id(211),license_id:id(63),source_version:thirdCandidate.source_version,declared_weight:73}));
await db.exec(`update kx_event_fed_coord_private.invitations set capacity=8 where event_id='${E}' and kind='club_participation' and target_id='${C}'`);

await deny(reg('club',C,'confirm',{request_id:id(202),proposal_id:p.id,expected_revision:1,scope_version:'wrong'}));
await db.exec(`update public.socios set estado='baja' where id='${S1}'`);let stale=(await reg('club',C)).items[0];eq(stale.name,'');eq(stale.declared_weight,null);eq(stale.license_id,undefined);eq(stale.can_cancel,true);await db.exec(`update public.socios set estado='activo' where id='${S1}'`);
await db.query("delete from auth.sessions where user_id=$1",[CA]);await deny(reg('club',C));await db.query("insert into auth.sessions values($1,$1,null)",[CA]);
await actor(MIN);await deny(reg('competidor',DP2,'state'));await actor(ATH);eq((await reg('competidor',DP1,'index',{},null)).items.map(x=>x.event_id),[E]);
st=await reg('competidor',DP1);p=st.items[0];eq(p.can_confirm,true);eq(p.declared_weight,73);
await deny(reg('competidor',DP1,'confirm',{request_id:id(202),proposal_id:p.id,expected_revision:1,scope_version:'wrong'}));
await deny(db.exec(`insert into public.kombax_evento_participantes_publicos(evento_id,origen,competidor_social_profile_id,presentado_por_social_profile_id,club_social_profile_id,nombre_publico,disciplina,categoria,peso,estado_inscripcion,visible_publico,creado_por) values('${E}','kombax','${SP1}','${SP1}','${CP}','DEMO Adulto','Boxeo','Amateur',73,'pendiente',false,'${ATH}')`));
const con={request_id:id(202),proposal_id:p.id,expected_revision:p.revision,scope_version:p.scope_version};
await db.exec("update kx_event_publication_private.fixture_policy set version='new-before-confirm'");await deny(reg('competidor',DP1,'confirm',con));await db.exec("update kx_event_publication_private.fixture_policy set version='policyfixture'");
if(secondConnection){
 await secondConnection.query("select set_config('app.actor',$1,false),set_config('request.jwt.claim.session_id',$1,false)",[ATH]);
 await db.exec(`begin;update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${CA}'`);
 let pending=secondConnection.query('select public.app_kx_event_club_registration_v1($1,$2,$3,$4,$5::jsonb) r',[E,'competidor',DP1,'confirm',JSON.stringify(con)]);
 const rejected=pending.then(()=>false,()=>true);
 try{eq(await waitForLock(db,secondConnection),true);}finally{await db.exec('commit');}
 eq(await rejected,true);
 await db.exec(`update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${CA}'`);
}
st=await reg('competidor',DP1,'confirm',con);p=st.items[0];eq(p.status,'registered');eq((await reg('competidor',DP1,'confirm',con)).receipt,st.receipt);
let canonical=(await db.query('select estado_inscripcion,visible_publico,creado_por,club_social_profile_id,peso from public.kombax_evento_participantes_publicos where id=$1',[p.registration_id])).rows[0];eq(canonical.estado_inscripcion,'pendiente');eq(canonical.visible_publico,false);eq(canonical.creado_por,ATH);eq(canonical.club_social_profile_id,CP);eq(Number(canonical.peso),73);
await actor(FA);eq(await valid(p.registration_id),true);
await deny(db.query("update public.kombax_evento_participantes_publicos set visible_publico=true where id=$1",[p.registration_id]));
await deny(db.query("update public.kombax_evento_participantes_publicos set peso=72 where id=$1",[p.registration_id]));
await actor(CA);await deny(db.query("update public.kombax_evento_participantes_publicos set estado_inscripcion='aceptada' where id=$1",[p.registration_id]));
await actor(FA);await db.exec("update kx_event_publication_private.fixture_policy set version='changed'");eq(await valid(p.registration_id),false);await deny(db.query("update public.kombax_evento_participantes_publicos set estado_inscripcion='aceptada' where id=$1",[p.registration_id]));await db.exec("update kx_event_publication_private.fixture_policy set version='policyfixture'");

await db.query("update public.kombax_evento_participantes_publicos set estado_inscripcion='aceptada' where id=$1",[p.registration_id]);eq(await valid(p.registration_id),true);
await actor(CA);eq((await reg('club',C)).items[0].name,'DEMO Adulto');
await db.exec(`update public.kombax_federation_licenses_v200 set status='expired' where id='${id(61)}'`);stale=(await reg('club',C)).items[0];eq(stale.name,'');eq(stale.declared_weight,null);eq(stale.registration_id,null);await db.exec(`update public.kombax_federation_licenses_v200 set status='active' where id='${id(61)}'`);
await actor(ATH);await lic('withdraw',null,p.registration_id,id(61));await actor(CA);stale=(await reg('club',C)).items[0];eq(stale.name,'');eq(stale.declared_weight,null);eq(stale.registration_id,null);await actor(ATH);const refreshed=await lic('preview',null,p.registration_id,id(61));await lic('consent',refreshed.scope_version,p.registration_id,id(61));await actor(CA);await deny(reg('club',C,'cancel',{request_id:id(203),proposal_id:p.id,expected_revision:p.revision}));
await db.exec('update kx_event_club_reg_private.config set enabled=false');await actor(ATH);st=await reg('competidor',DP1,'state',{withdrawals_only:true});eq(st.enabled,false);eq(st.items[0].name,'');eq(st.items[0].can_withdraw,true);eq(st.candidates,[]);
await db.query("insert into public.kombax_evento_combates_publicos(id,evento_id,estado,participante_a_id,participante_b_id,visible_publico) values($1,$2,'propuesto',$3,$4,false)",[id(250),E,p.registration_id,P2]);await db.query("insert into kx_event_match_private.proposals values($1,$2,$3,$4)",[E,id(250),p.registration_id,P2]);
await db.query("insert into public.kombax_evento_combates_publicos(id,evento_id,estado,participante_a_id,participante_b_id,visible_publico) values($1,$2,'confirmado',$3,$4,true)",[id(251),E,p.registration_id,P3]);
st=await reg('competidor',DP1,'withdraw',{request_id:id(203),proposal_id:p.id,expected_revision:p.revision,withdrawals_only:true});eq(st.items[0].status,'consent_withdrawn');eq((await db.query('select estado from public.kombax_evento_combates_publicos order by id')).rows,[{estado:'cancelado'},{estado:'confirmado'}]);eq((await db.query('select count(*)::int n from kx_event_match_private.proposals')).rows[0].n,1);
await actor(FA);eq(await valid(p.registration_id),false);eq((await db.query('select estado_inscripcion from public.kombax_evento_participantes_publicos where id=$1',[p.registration_id])).rows[0].estado_inscripcion,'aceptada');
await db.query("update public.kombax_evento_combates_publicos set estado='finalizado' where id=$1",[id(251)]);await actor(ATH);
st=await reg('competidor',DP1,'withdraw',{request_id:id(204),proposal_id:p.id,expected_revision:st.items[0].revision,withdrawals_only:true});eq(st.items[0].status,'withdrawn');await actor(FA);eq(await valid(p.registration_id),false);
eq((await db.query("select has_function_privilege('anon','public.app_kx_event_club_registration_v1(uuid,text,uuid,text,jsonb)','execute') r")).rows[0].r,false);
eq((await db.query("select has_table_privilege('authenticated','kx_event_club_reg_private.proposals','select') r")).rows[0].r,false);
eq((await db.query("select has_table_privilege('service_role','kx_event_club_reg_private.proposals','select') r")).rows[0].r,false);
console.log('PASS 20212 club registration '+checks+' assertions (fixture policy interface; no remote)');
}finally{await db.close();}
