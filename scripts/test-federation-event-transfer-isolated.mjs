import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {transferIndex,transferState,transferReceipt} from '../web/js/core/federation-event-transfer-model.js';
const {db,secondConnection}=await openIsolatedPg({label:'kx-fed-event-transfer'});let checks=0;
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [C,C2,F,F2,CA,FA,OTHER,ATH,MIN,THIRD,E,E2,E3,IE,IE2,CON,S1,S2,S3,S4,IP1,IP2,IP3,IP4,CP,CP2,SP1,SP2,SP3,DP1,DP2,DP3,P1,P2,P3,P4,P5]=Array.from({length:37},(_,i)=>id(i+1));
const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const deny=async p=>{await assert.rejects(p);checks++};
const actor=a=>db.query("select set_config('app.actor',$1,false)",[a||'']);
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
create role anon;create role authenticated;create schema auth;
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
const index=()=>call('club','index',{subject_id:C,limit:10},null,null);
eq((await index()).items,[]);eq((await call('club')).enabled,false);await deny(call('club','submit',submit(id(101),pick('club_registration',IP2))));await db.exec('update kx_fed_event_transfer_private.config set enabled=true');
eq((await index()).items.map(x=>[x.event_id,x.enabled]),[[E,false]]);eq((await call('club')).candidates,[]);await deny(call('club','submit',submit(id(101),pick('club_registration',IP2))));
await coord('club','enable');eq((await call('club')).enabled,false);await actor(FA);await coord('federation','enable');await actor(CA);
const state=await call('club');eq(state.enabled,true);eq(state.candidates.map(x=>[x.source,x.id]),[['event_registration',P1],['club_registration',IP2]]);eq(state.registered_participants,[]);eq(state.can_submit,true);eq(state.can_review,false);eq((await index()).items.map(x=>[x.event_id,x.enabled]),[[E,true]]);
// Private self-registration must not reveal presence or suppress an internal
// candidate. The existing federation principal still reads its own registration.
await db.exec(`update public.kombax_evento_participantes_publicos set visible_publico=false,actualizado_en=clock_timestamp() where id='${P1}'`);
const privateState=await call('club');eq(privateState.candidates.map(c=>c.id),[IP1,IP2]);eq(json(privateState).includes(P1),false);await deny(call('club','submit',submit(id(117),pick('event_registration',P1))));
await actor(FA);eq((await call('federation')).registered_participants.map(p=>p.id),[P1]);await actor(CA);
await db.exec(`update public.kombax_evento_participantes_publicos set visible_publico=true,actualizado_en=clock_timestamp() where id='${P1}'`);eq((await call('club')).candidates.map(c=>c.id),[P1,IP2]);
// A changed candidate is not the preview previously reviewed, even if it is
// still eligible. The old opaque version cannot silently select the new row.
const oldEpoch=submit(id(116),pick('club_registration',IP2));
await coord('club','disable');await coord('club','enable');await actor(FA);await coord('federation','enable');await actor(CA);
await assert.rejects(call('club','submit',oldEpoch),/KX_FED_TRANSFER_SOURCE_CHANGED/);checks++;eq((await call('club')).candidates.map(c=>c.id),[P1,IP2]);
const oldSelection=submit(id(118),pick('club_registration',IP2));await db.exec(`update public.evento_participantes set actualizado_en=clock_timestamp(),nombre='Menor actualizado' where id='${IP2}'`);
await assert.rejects(call('club','submit',oldSelection),/KX_FED_TRANSFER_SOURCE_CHANGED/);checks++;eq((await call('club')).candidates.find(c=>c.id===IP2).name,'Menor actualizado Demo');
eq((await call('club','index',{subject_id:C,event_id:E2},null,null)).items,[]);await deny(call('club','index',{subject_id:C2},null,null));await deny(call('club','state',{},rel,E2));
await actor(OTHER);await deny(call('club'));await deny(call('federation'));await actor(ATH);await deny(call('club'));await actor('');await deny(call('club'));await actor(CA);
for(const [i,payload] of [
 [1,submit(id(102),pick('club_registration',IP1))],[2,submit(id(103),pick('club_registration',IP3))],[3,submit(id(104),pick('club_registration',IP4))],
 [4,submit(id(105),pick('event_registration',P2))],[5,submit(id(106),pick('event_registration',P3))],[6,submit(id(107),pick('event_registration',P4))],
 [7,submit(id(108),pick('event_registration',P5))],[8,submit(id(109),pick('event_registration',P1),pick('event_registration',P1))],
 [9,{...submit(id(110),pick('club_registration',IP2)),name:'sensitive'}],[10,submit(id(111),{...pick('club_registration',IP2),name:'sensitive'})]
])await deny(call('club','submit',payload));
const selection=submit(id(120),pick('event_registration',P1),pick('club_registration',IP2));
const first=await call('club','submit',selection);const p=first.proposals[0];eq(first.receipt.proposal_id,p.id);eq(first.receipt.operation,'submit');eq(p.status,'pending');eq(p.selected_count,2);eq(p.available_count,2);eq(p.source_counts,{club_registration:1,event_registration:1});eq(p.can_withdraw,true);eq(first.candidates,[]);
eq((await call('club','submit',{...selection,selection:selection.selection.toReversed()})).receipt,first.receipt);
await deny(call('club','submit',submit(id(120),pick('event_registration',P1))));await deny(call('club','submit',submit(id(121),pick('event_registration',P1))));
await deny(call('club','approve',decision(id(122),p)));await actor(FA);
const fed=await call('federation');eq(fed.candidates,[]);eq(fed.proposals[0].can_approve,true);eq(fed.proposals[0].can_withdraw,false);eq(fed.registered_participants,[{id:P1,name:'Atleta adulto DEMO',discipline:'Boxeo',category:'Amateur',status:'aceptada'}]);
for(const secret of ['Menor reservado','Tercero reservado','Externo reservado','PRIVATE_',S1,S2,IP2,'SECRET_',P2,P3,P4,P5])eq(json(fed).includes(secret),false);
await deny(call('federation','submit',selection));await deny(call('federation','withdraw',decision(id(123),p)));
const approved=await call('federation','approve',decision(id(124),p));eq(approved.proposals[0].status,'approved');eq(approved.proposals[0].revision,2);eq((await call('federation','approve',decision(id(124),p))).receipt,approved.receipt);
await deny(call('federation','approve',decision(id(125),p)));
await db.exec('update kx_fed_event_transfer_private.config set enabled=false');const cleanup=await call('federation');eq(cleanup.enabled,false);eq(cleanup.withdrawals_only,true);eq(cleanup.registered_participants,[]);eq(cleanup.proposals[0].withheld,true);eq(cleanup.proposals[0].selected_count,0);eq(cleanup.proposals[0].can_cancel,true);eq(cleanup.proposals[0].can_approve,false);
await actor(CA);eq((await index()).items.map(x=>[x.event_id,x.enabled]),[[E,false]]);eq((await call('club')).candidates,[]);await deny(call('club','submit',submit(id(119),pick('club_registration',IP2))));const withdrawn=await call('club','withdraw',decision(id(126),approved.proposals[0]));eq(withdrawn.receipt.operation,'withdraw');eq(withdrawn.proposals,[]);await db.exec('update kx_fed_event_transfer_private.config set enabled=true');eq((await call('club')).candidates.length,2);
// A canonical withdrawal freezes the proposal and immediately removes the named existing registration.
const second=await call('club','submit',submit(id(127),pick('event_registration',P1),pick('club_registration',IP2)));const pp=second.proposals.find(x=>x.id===second.receipt.proposal_id);
await db.exec(`update public.kombax_evento_participantes_publicos set estado_inscripcion='retirada',actualizado_en=clock_timestamp() where id='${P1}'`);
await actor(FA);const stale=await call('federation');eq(stale.registered_participants,[]);const staleProposal=stale.proposals.find(x=>x.id===pp.id);eq(staleProposal.status,'stale');eq(staleProposal.available_count,1);eq(staleProposal.can_approve,false);await deny(call('federation','approve',decision(id(128),pp)));eq((await call('federation','reject',decision(id(129),pp))).receipt.operation,'reject');
// Institutional revocation/epoch renewal must hide old proposals and reject retries.
await coord('federation','disable');eq((await call('federation')).enabled,false);eq((await call('federation')).proposals,[]);await deny(call('federation','approve',decision(id(124),p)));await coord('federation','enable');await actor(CA);await coord('club','enable');eq((await call('club')).proposals.every(p=>p.withheld===true&&!p.can_approve&&p.selected_count===0),true);
await db.exec(`update public.eventos_competicion set ciclo_estado='archivado' where id='${IE}'`);eq((await call('club')).candidates,[]);await deny(call('club','submit',submit(id(135),pick('club_registration',IP2))));await db.exec(`update public.eventos_competicion set ciclo_estado='activo' where id='${IE}'`);
const cleanupProposal=await call('club','submit',submit(id(136),pick('club_registration',IP2)));const cleanupId=cleanupProposal.proposals.find(p=>p.id===cleanupProposal.receipt.proposal_id);
await coord('club','disable');let cleanupState=await call('club','state',{withdrawals_only:true});eq(cleanupState.proposals[0].id,cleanupId.id);eq(cleanupState.proposals[0].withheld,true);eq(cleanupState.candidates,[]);
await actor(FA);cleanupState=await call('federation','state',{withdrawals_only:true});eq(cleanupState.registered_participants,[]);eq(cleanupState.proposals[0].can_approve,false);eq(cleanupState.proposals[0].can_reject,true);await deny(call('federation','approve',decision(id(137),cleanupId)));const cleanupReceipt=await call('federation','cancel',decision(id(138),cleanupId));eq(cleanupReceipt.receipt.operation,'cancel');eq(cleanupReceipt.proposals,[]);await coord('federation','enable');await actor(CA);await coord('club','enable');
await db.exec(`update public.kombax_event_connections_v220 set authorization_status='revoked',updated_at=clock_timestamp() where id='${CON}'`);
eq((await call('club')).candidates,[]);await deny(call('club','submit',submit(id(130),pick('club_registration',IP2))));
await db.exec(`update public.kombax_event_connections_v220 set authorization_status='approved',updated_at=clock_timestamp() where id='${CON}';update public.kombax_evento_participantes_publicos set estado_inscripcion='aceptada',actualizado_en=clock_timestamp() where id='${P1}'`);
await actor(FA);eq((await call('federation')).registered_participants.length,1);
await db.exec(`update public.kombax_account_private_r117 set fecha_nacimiento='1999-01-01' where perfil_id='${ATH}'`);eq((await call('federation')).registered_participants,[]);await db.exec(`update public.kombax_account_private_r117 set fecha_nacimiento='2000-01-01' where perfil_id='${ATH}'`);
await actor(CA);await call('club');const commercialCleanup=await call('club','submit',submit(id(139),pick('club_registration',IP2)));const commercialProposal=commercialCleanup.proposals.find(p=>p.id===commercialCleanup.receipt.proposal_id);
await db.exec(`update public.test_plans set plan='expired' where subject='${F}'`);await actor(FA);const expiredClean=await call('federation');eq(expiredClean.withdrawals_only,true);eq(expiredClean.proposals.find(p=>p.id===commercialProposal.id).withheld,true);await deny(call('federation','approve',decision(id(143),commercialProposal)));eq((await call('federation','cancel',{...decision(id(144),commercialProposal),withdrawals_only:true})).receipt.operation,'cancel');await db.exec(`update public.test_plans set plan='federation' where subject='${F}'`);
await db.exec(`update public.perfiles_kombax_directos set moderacion_estado='suspendido' where id='${F}'`);await deny(call('federation'));await actor(CA);eq((await call('club')).enabled,false);await db.exec(`update public.perfiles_kombax_directos set moderacion_estado='normal' where id='${F}'`);await actor(FA);
await db.exec(`update public.test_plans set plan='expired' where subject='${F}'`);eq((await call('federation')).withdrawals_only,true);eq((await call('federation')).registered_participants,[]);await actor(CA);eq((await call('club')).enabled,false);await db.exec(`update public.test_plans set plan='federation' where subject='${F}'`);
await db.exec(`update public.kombax_eventos_publicos set estado='cancelado' where id='${E}'`);eq((await call('club')).enabled,false);await deny(call('club','submit',submit(id(131),pick('club_registration',IP2))));await actor(FA);eq((await call('federation')).registered_participants,[]);
await db.exec(`update public.kombax_eventos_publicos set estado='inscripciones_abiertas' where id='${E}';update public.kombax_event_visibility_v236 set mode='private' where event_id='${E}'`);eq((await call('federation')).enabled,false);await db.exec(`update public.kombax_event_visibility_v236 set mode='public' where event_id='${E}'`);
await db.exec(`update kx_fed_aff_private.terms set valid_until=current_date-1,valid_from=current_date-365 where relationship_id='${rel}' and ended_at is null`);eq((await call('federation')).enabled,false);await db.exec(`update kx_fed_aff_private.terms set valid_until=current_date+365 where relationship_id='${rel}' and ended_at is null`);
await db.exec(`delete from public.test_permissions where actor='${CA}' and scope='${C}' and cap='club.events'`);await actor(CA);await deny(call('club'));await db.exec(`insert into public.test_permissions values('${CA}','${C}','club.events')`);
await db.exec('set role authenticated');eq((await call('club')).enabled,true);await deny(db.query('select * from kx_fed_event_transfer_private.items'));await db.exec('reset role');await db.exec('set role anon');await deny(call('club'));await db.exec('reset role');
eq((await db.query("select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_fed_event_transfer_private' and c.relkind='r' and c.relrowsecurity")).rows[0].n,4);
eq((await db.query('select count(*)::int n from public.evento_participantes')).rows[0].n,4);eq((await db.query('select count(*)::int n from public.kombax_evento_participantes_publicos')).rows[0].n,5);
eq((await db.query('select count(*)::int n from kx_fed_event_transfer_private.requests')).rows[0].n,9);
// Reproduce exact archival/live R261 read body against isolated fixture,
// then install a fingerprint-gated guard. Malformed cross-club share rows
// deliberately exist only in this test to prove the new read rejects them.
await db.exec(`
alter table public.evento_participantes add column club_origen text,add column disciplina_texto text,add column categoria_texto text,add column grado_texto text,add column edad integer;
create table public.kombax_federation_licenses_v200(id uuid primary key,club_id uuid,holder_club_member_id uuid,license_number text,discipline text,category text,season text,status text,verification_status text,valid_from date,expires_at date);
create table public.kombax_event_connection_participant_shares_v261(connection_id uuid,internal_participant_id uuid,license_id uuid,shared_at timestamptz,updated_at timestamptz);
create function public.app_kombax_event_connection_can_v220(uuid,text) returns boolean language sql stable as $$select false$$;
insert into public.kombax_federation_licenses_v200 values('${id(150)}','${C2}','${S4}','SECRET_FOREIGN_LICENSE','Boxeo','Junior','2027','active','verified',current_date,current_date+365);
update public.evento_participantes set edad=15,disciplina_texto='Boxeo',categoria_texto='Junior' where id='${IP2}';
insert into public.kombax_event_connection_participant_shares_v261 values('${CON}','${IP2}','${id(150)}',now(),now()),('${CON}','${IP4}',null,now(),now());
`);
const historicalSql=await readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/261_kombax_events_multiclub_authorized_connections.sql',import.meta.url),'utf8');
const historicalRead=historicalSql.slice(historicalSql.indexOf('create or replace function public.app_kombax_event_connection_participants_v261('),historicalSql.indexOf('revoke all on function public.app_kombax_event_connection_participants_v261'));
await db.exec(historicalRead);
const legacy=()=>db.query('select public.app_kombax_event_connection_participants_v261($1) r',[CON]).then(x=>x.rows[0].r);
await actor(FA);await db.exec(`update public.kombax_event_connections_v220 set authorization_status='revoked' where id='${CON}'`);
const prev=await legacy();eq(prev.participants.length,2);eq(json(prev).includes('SECRET_FOREIGN_LICENSE'),true);eq(json(prev).includes('Menor actualizado'),true);
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_federation_event_legacy_read_guard_REVIEW.sql',import.meta.url),'utf8'));
let safeLegacy=await legacy();eq(safeLegacy.total,0);eq(safeLegacy.participants,[]);eq(safeLegacy.withheld,true);
await db.exec(`update public.kombax_event_connections_v220 set authorization_status='approved' where id='${CON}'`);safeLegacy=await legacy();eq(safeLegacy.visibility,'aggregate');eq(safeLegacy.total,1);eq(safeLegacy.participants,[]);eq(safeLegacy.withheld,true);eq(json(safeLegacy).includes('SECRET_FOREIGN_LICENSE'),false);
await actor(CA);safeLegacy=await legacy();eq(safeLegacy.visibility,'own');eq(safeLegacy.total,1);eq(safeLegacy.participants[0].id,undefined);eq(safeLegacy.participants[0].internal_participant_id,IP2);eq(safeLegacy.participants[0].license,undefined);
const scoped=(side,type,subject,event=E)=>db.query('select public.app_kx_event_connection_participants_scoped_v1($1,$2,$3,$4,$5) r',[CON,event,side,type,subject]).then(x=>x.rows[0].r);
await actor(FA);await db.exec(`insert into public.miembros_club values('${C}','${FA}',true,'direccion',false);insert into public.test_permissions values('${FA}','${C}','club.events'),('${FA}','${C}','club.staff')`);
const dual=await scoped('organizer','perfil_directo',F);eq(dual.visibility,'aggregate');eq(dual.total,1);eq(dual.participants,[]);eq(json(dual).includes('Menor actualizado'),false);
eq((await legacy()).visibility,'aggregate');eq((await scoped('club','club',C)).participants[0].internal_participant_id,IP2);
await deny(scoped('organizer','perfil_directo',F2));await deny(scoped('organizer','perfil_directo',F,E2));await deny(scoped('club','club',C2));
await db.exec(`delete from public.miembros_club where perfil_id='${FA}' and club_id='${C}';delete from public.test_permissions where actor='${FA}' and scope='${C}'`);
await actor(OTHER);await deny(legacy());await deny(scoped('club','club',C));await actor(FA);
await coord('federation','disable');eq((await legacy()).total,0);eq((await legacy()).participants,[]);await coord('federation','enable');await actor(CA);await coord('club','enable');eq((await legacy()).total,1);
await db.exec(`update public.kombax_event_connections_v220 set status='paused' where id='${CON}'`);eq((await legacy()).total,0);eq((await legacy()).participants,[]);await db.exec(`update public.kombax_event_connections_v220 set status='connected' where id='${CON}'`);
if(secondConnection){
 await actor(CA);await call('club');await secondConnection.query("select set_config('app.actor',$1,false)",[CA]);
 const body=submit(id(140),pick('club_registration',IP2));
 const secondCall=async()=> (await secondConnection.query('select public.app_kx_fed_event_transfer_v1($1,$2,$3,$4,$5::jsonb) r',[rel,E,'club','submit',JSON.stringify(body)])).rows[0].r;
 await db.exec('begin');const a=await call('club','submit',body);const b=secondCall();eq(await waitForLock(db,secondConnection),true);await db.exec('commit');eq((await b).receipt,a.receipt);
 await db.exec('begin');await db.exec(`update public.miembros_club set activo=false where club_id='${C}' and perfil_id='${CA}'`);
 const lostRole=secondConnection.query('select public.app_kx_fed_event_transfer_v1($1,$2,$3,$4,$5::jsonb) r',[rel,E,'club','submit',JSON.stringify(submit(id(145),pick('club_registration',IP2)))]).then(()=>false,()=>true);eq(await waitForLock(db,secondConnection),true);await db.exec('commit');eq(await lostRole,true);
 await db.exec(`update public.miembros_club set activo=true where club_id='${C}' and perfil_id='${CA}'`);
 await db.exec('begin');await db.exec(`update public.kombax_event_connections_v220 set authorization_status='revoked' where id='${CON}'`);const revocation=secondConnection.query('select public.app_kx_fed_event_transfer_v1($1,$2,$3,$4,$5::jsonb) r',[rel,E,'club','submit',JSON.stringify(submit(id(141),pick('club_registration',IP2)))]).then(()=>false,()=>true);eq(await waitForLock(db,secondConnection),true);await db.exec('commit');eq(await revocation,true);
}
console.log(`PASS ${checks} federation event transfer: explicit bilateral consent, canonical event/internal registration references, adult exact self-registration only, aggregate proposals, ACL/idempotency and revocation${secondConnection?' + PostgreSQL locking':''}`);
}finally{await db.close();}
