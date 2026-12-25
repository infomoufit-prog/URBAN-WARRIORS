import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
import {transferIndex,transferState,transferReceipt} from '../web/js/core/federation-event-transfer-model.js';
const {db,secondConnection}=await openIsolatedPg({label:'kx-fed-20211'});let checks=0;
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
await actor(FA);eq(await valid(),false);await deny(db.exec(`update public.kombax_eventos_publicos set estado='publicado' where id='${E}'`));
// Organizer Federation is itself a verified issuer, no self-aval needed.
await db.exec(`insert into public.kombax_federation_licenses_v200 values('${id(61)}','${F}','${C}','${ATH}','${S1}','${DP1}','Boxeo','Amateur','active','verified',current_date-1,current_date+60,now())`);
await actor(CA);await coord('club','enable');await actor(FA);await coord('federation','enable');await actor(ATH);let hx=await holderIndex();eq(hx.profile_id,DP1);eq(hx.items.length,1);eq(hx.items[0].can_consent,true);eq((await holderIndex(DP1,id(61),true)).items,[]);await deny(holderIndex(DP2));let ownPreview=await lic('preview',null,P1,id(61));eq(ownPreview.status,'review');eq((await lic('consent',ownPreview.scope_version,P1,id(61))).status,'consented');eq((await holderIndex()).items[0].can_withdraw,true);
let restricted=await holderIndex(DP1,id(61),true);eq(restricted.withdrawals_only,true);eq(restricted.items[0].can_consent,false);eq(restricted.items[0].event_name,'');eq(restricted.items[0].federation_name,'');eq(restricted.items[0].can_withdraw,true);
await db.exec('update kx_event_fed_coord_private.config set enabled=false');restricted=await holderIndex();eq(restricted.withdrawals_only,true);eq(restricted.items[0].can_consent,false);eq(restricted.items[0].can_withdraw,true);await deny(lic('preview',null,P1,id(61)));await lic('withdraw',null,P1,id(61));eq((await holderIndex()).items[0].status,'withdrawn');await db.exec('update kx_event_fed_coord_private.config set enabled=true');ownPreview=await lic('preview',null,P1,id(61));await lic('consent',ownPreview.scope_version,P1,id(61));await actor(FA);eq(await valid(),true);await deny(holderIndex());await actor(ATH);await lic('withdraw',null,P1,id(61));eq((await holderIndex()).items[0].status,'withdrawn');
await actor(ATH);await deny(lic('preview')); // No affiliation with the endorsing federation yet
await db.exec(`insert into public.test_permissions values('${OTHER}','${F2}','federation.team.communications')`);await actor(OTHER);const ar=await aff('federation','request',{target_id:C,request_key:id(120),duration_months:12,kind:'affiliation',relationship_label:'DEMO aval',shared_message:''},F2);
await actor(CA);await aff('club','accept',{id:ar.request_id});rel=(await db.query('select id from public.kombax_federation_club_relationships_v200 where federation_profile_id=$1',[F2])).rows[0].id;
await coord('club','enable');await actor(OTHER);await coord('federation','enable');
await actor(ATH);let preview=await lic('preview');eq(preview.status,'review');await deny(lic('consent','wrong'));eq((await lic('consent',preview.scope_version)).status,'consented');
await actor(FA);eq(await valid(),true);eq(await valid(P2),false);eq(await valid(P1,F2),false);
await actor(CA);await deny(lic('preview'));await actor(ATH);eq((await lic('withdraw')).status,'withdrawn');await deny(lic('consent',preview.scope_version));await actor(FA);eq(await valid(),false);
await actor(ATH);preview=await lic('preview');await lic('consent',preview.scope_version);await db.exec(`update public.kombax_federation_licenses_v200 set status='expired' where id='${id(60)}'`);await actor(FA);eq(await valid(),false);
eq((await db.query("select has_function_privilege('anon','public.app_kx_event_federated_license_valid_v1(uuid,uuid,text,uuid)','execute') r")).rows[0].r,false);
eq((await db.query("select has_table_privilege('authenticated','kx_event_license_private.consents','select') r")).rows[0].r,false);
await db.exec(`update public.kombax_eventos_publicos set fecha_inicio=fecha_inicio+interval '2 days' where id='${E}'`);eq((await act('perfil_directo',F)).invitations.every(x=>x.status==='cancelled'),true);eq((await db.query('select estado from public.kombax_evento_entidades')).rows[0].estado,'retirada');
await db.exec(`update public.kombax_eventos_publicos set estado='cancelado' where id='${E}'`);
console.log('PASS 20211 institutional coordination/licence '+checks+' assertions (isolated fixtures)');
}finally{await db.close();}
