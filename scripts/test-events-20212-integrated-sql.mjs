import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const F=JSON.parse(read('qa/fixtures/federation-events-20211.json')),I=F.ids;
const id=n=>'00000000-2021-4000-8000-'+String(n).padStart(12,'0');
const owner=id(81),officialUser=id(82),officialProfile=id(83),officialCredential=id(84);
const S={fed:id(51),north:id(52),south:id(53),athlete_a:id(54),athlete_b:id(55),outside:id(56)};
const info={event:I.event_public,fixture:F.fixture,mode:'Real PostgreSQL 17 loopback; canonical prerequisite adapters; REVIEW SQL unmodified',steps:[],applied_sql:{},status:'BLOQUEADO'};
const {db,secondConnection:db2}=await openIsolatedPg({label:'kx-events-20212-combined'});
if(!db2&&!process.argv.includes('--allow-pglite')){await db.close();throw Error('Real PostgreSQL two connections required: KX_EMBEDDED_PG_MODULE');}
const q=(sql,p=[])=>db.query(sql,p),x=(sql,p=[])=>q(sql,p).then(r=>r.rows[0]?.x),exec=sql=>db.exec(sql);
const pass=(step,observed)=>{info.steps.push({step,status:'PASS',observed});console.log('PASS',step,observed);};
const blocked=(step,observed)=>{info.steps.push({step,status:'BLOQUEADO',observed});console.log('BLOQUEADO',step,observed);};
const as=async(u,aal='aal1',conn=db)=>{
 await conn.exec?.('reset role')||await conn.query('reset role');
 await conn.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.session_id',$2,false),set_config('request.jwt.claim.aal',$3,false)",[u||'',u?id(500+Number(u.slice(-4))):'',aal]);
 await conn.query('set role '+(u?'authenticated':'anon'));
};
const admin=()=>exec('reset role');
const call=(name,args,types)=>x('select public.'+name+'('+args.map((_,i)=>'$'+(i+1)+(types?.[i]?'::'+types[i]:'')).join(',')+') x',args);
const json=v=>JSON.stringify(v);
const model=(act,event,p={})=>call('app_kx_event_model_v1',[event,'perfil_directo',I.federation_profile,act,json(p)],['uuid','text','uuid','text','jsonb']);
const coord=(act,type,sub,p={})=>call('app_kx_event_federation_coord_v1',[I.event_public,type,sub,act,json(p)],['uuid','text','uuid','text','jsonb']);
const aff=(side,scope,act,p={})=>call('app_kx_fed_aff_v1',[scope,side,act,json(p)],['uuid','text','text','jsonb']);
const linked=(rel,side,act,p={})=>call('app_kx_fed_coord_v1',[rel,side,act,json(p)],['uuid','text','text','jsonb']);
let request=100;
const req=()=>id(request++);
const apply=async p=>{const sql=read('supabase/deploy/'+p);info.applied_sql[p]=createHash('sha256').update(sql).digest('hex');await exec(sql);};
const athletes=F.athletes.map(a=>({...a,profile:I[a.ref+'_profile'],account:I[a.ref+'_user'],member:I[a.ref+'_member'],club:a.ref==='athlete_a'?I.club_north:I.club_south,license:I[a.ref+'_license'],social:S[a.ref],sportAthlete:id(a.ref==='athlete_a'?61:62),card:id(a.ref==='athlete_a'?71:72)}));
try{
 await exec(read('qa/fixtures/federation-events-20212-schema.sql'));
 await apply('r323_test_event_registration_schema_ONLY.sql');
 for(const u of [I.federation_user,I.club_north_manager,I.club_south_manager,I.athlete_a_user,I.athlete_b_user,I.outsider_user,I.spectator_user,owner,officialUser]){
  await q('insert into auth.users values($1,now(),null,null,false)',[u]);
  await q('insert into auth.sessions values($1,$2,null)',[id(500+Number(u.slice(-4))),u]);
  await q("insert into public.perfiles values($1,'DEMO','QA')",[u]);
 }
 for(const [club,user,sp,name] of [[I.club_north,I.club_north_manager,S.north,'DEMO Norte'],[I.club_south,I.club_south_manager,S.south,'DEMO Sur'],[I.outsider_club,I.outsider_user,S.outside,'DEMO Ajeno']]){
  await q('insert into public.clubes values($1,true,$2)',[club,name]);await q('insert into public.perfiles_club_publicos values($1,$2,$2,true,false)',[club,name]);
  await q("insert into public.miembros_club values($1,$2,'direccion',true,false)",[club,user]);
  await q("insert into public.kombax_social_perfiles values($1,'club',$2,null,'activo',true,$3)",[sp,club,name]);
  await q("insert into public.test_permissions values($1,$2,'club.staff'),($1,$2,'club.events')",[user,club]);
 }
 await q("insert into public.perfiles_kombax_directos(id,perfil_id,tipo,estado,verificacion_estado,workflow_estado,nombre_publico,slug) values($1,$2,'federacion','activo','verificado','verified','DEMO Federación','demo-fed')",[I.federation_profile,I.federation_user]);
 await q("insert into public.kombax_social_perfiles values($1,'perfil_directo',null,$2,'activo',true,'DEMO Federación')",[S.fed,I.federation_profile]);
 await q("insert into public.test_plans values($1,'federation')",[I.federation_profile]);await q("insert into public.test_permissions values($1,$2,'federation.clubs.manage'),($1,$2,'federation.team.communications')",[I.federation_user,I.federation_profile]);
 await q("insert into public.kombax_entitlements values('perfil_directo',$1,'events.public.organize',true,now()-interval '1 day',null)",[I.federation_profile]);
 await q("insert into public.kombax_platform_admins values($1,true,'owner')",[owner]);
 await q("insert into public.perfiles_kombax_directos(id,perfil_id,tipo,estado,verificacion_estado,workflow_estado,nombre_publico,slug) values($1,$2,'profesional','activo','verificado','verified','DEMO Árbitro','demo-ref')",[officialProfile,officialUser]);
 await q("insert into public.kombax_professional_credentials_v198 values($1,$2,'arbitro_juez','verificada',now(),$3,current_date+60)",[officialCredential,officialProfile,owner]);
 await q("insert into public.kombax_professional_credential_acceptances_r118 values($1,$2)",[officialCredential,officialProfile]);
 await q("insert into public.kombax_professional_credential_evidence_r118 values($1,$2,'demo/credential.pdf','active')",[officialCredential,officialProfile]);
 await q("insert into storage.buckets values('kombax-verification-docs','kombax-verification-docs',false,null,null)");
 await q(`insert into storage.objects(bucket_id,name,metadata) values('kombax-verification-docs','demo/credential.pdf','{"mimetype":"application/pdf","size":123}'::jsonb)`);
 for(const a of athletes){
  await q("insert into public.perfiles_kombax_directos(id,perfil_id,tipo,estado,verificacion_estado,workflow_estado,nombre_publico,slug,fecha_nacimiento_verificada) values($1,$2,'competidor','activo','verificado','verified',$3,$3,(current_date-interval '25 years')::date)",[a.profile,a.account,a.name]);
  await q("insert into public.kombax_social_perfiles values($1,'perfil_directo',null,$2,'activo',true,$3)",[a.social,a.profile,a.name]);
  await q("insert into public.kombax_account_private_r117 values($1,(current_date-interval '25 years')::date)",[a.account]);
  await q("insert into public.socios(id,club_id,perfil_id,estado,kombax_acceso_estado,kombax_acceso_modo,fecha_nacimiento,actualizado_en,email,notas_internas,nombre,apellidos) values($1,$2,$3,'activo','activo','alumno',(current_date-interval '25 years')::date,now(),'QA_PRIVATE_EMAIL','QA_PRIVATE_NOTES',$4,'DEMO')",[a.member,a.club,a.account,a.name]);
  await q("insert into public.kombax_federation_licenses_v200 values($1,$2,$3,$4,$5,$6,$7,$8,'active','verified',current_date-1,current_date+60,now())",[a.license,I.federation_profile,a.club,a.account,a.member,a.profile,F.discipline,F.category]);
  await q("insert into public.kx_sport_athletes_r280 values($1,$2,$3,true)",[a.sportAthlete,a.profile,a.account]);
  await q("insert into public.kombax_fighter_discovery_v221 values($1,$2,true,array[$3],$4,$5)",[a.profile,a.social,F.discipline,a.level==='intermediate'?'amateur':a.level,a.fights]);
  await q("insert into kx_sport_id_private.cards values($1,$2,$3,$4,'competitor','active',now()+interval '1 year')",[req(),a.card,a.account,a.profile]);
 }
 // Actual historic review overlays, no stubbing their protected authority/affiliation helpers.
 for(const f of ['core_2027_federation_affiliations_REVIEW.sql','core_2027_federation_coordination_REVIEW.sql','core_2027_federation_event_transfer_REVIEW.sql','core_2027_event_model_20211_REVIEW.sql','core_2027_event_federation_coordination_20211_REVIEW.sql','core_2027_event_federated_license_20211_REVIEW.sql','core_2027_event_sport_control_REVIEW.sql','core_2027_event_matchmaking_REVIEW.sql','core_2027_event_communications_demo_REVIEW.sql'])await apply(f);
 // Establish actual mutual club/federation affiliation; no direct INSERT to private consent table.
 const links={};
 for(const [club,user] of [[I.club_north,I.club_north_manager],[I.club_south,I.club_south_manager]]){
  await as(I.federation_user);const r=await aff('federation',I.federation_profile,'request',{target_id:club,request_key:req(),duration_months:12,kind:'affiliation',relationship_label:'DEMO afiliación',shared_message:''});
  await as(user);await aff('club',club,'accept',{id:r.request_id});
  await admin();const rel=await x('select id x from public.kombax_federation_club_relationships_v200 where club_id=$1',[club]);links[club]=rel;
  await as(user);await linked(rel,'club','enable');await as(I.federation_user);await linked(rel,'federation','enable');
 }
 pass('Affiliation + bilateral coordination','Two independent clubs consented through actual REVIEW RPCs, no direct pre-approval.');
 // Flags must be default off until explicitly enabled in this disposable database.
 const times=(await q("select now()+interval '1 hour' as start, now()+interval '5 hours' as finish,now()-interval '1 hour' as opens,now()+interval '45 minutes' as closes")).rows[0];
 const payload={request_key:req(),event_class:'federated',audience:'public',details:{nombre:F.scenario,tipo:'federativo',fecha_inicio:new Date(times.start).toISOString(),fecha_fin:new Date(times.finish).toISOString(),inscripciones_abren_en:new Date(times.opens).toISOString(),inscripciones_cierran_en:new Date(times.closes).toISOString()}};
 await as(I.federation_user);await assert.rejects(model('create',null,payload),/EVENT_MODEL_NOT_ENABLED/);
 await admin();await exec('update kx_event_model_private.config set enabled=true;update kx_event_fed_coord_private.config set enabled=true');
 await as(I.federation_user);const draft=await model('create',null,payload);assert.equal(draft.event_id,I.event_public);assert.equal(draft.estado,'borrador');
 assert.equal((await model('create',null,payload)).event_id,I.event_public);
 const ci={};
 for(const [club,user] of [[I.club_north,I.club_north_manager],[I.club_south,I.club_south_manager]]){
  await as(I.federation_user);const r=await coord('invite_club','perfil_directo',I.federation_profile,{request_id:req(),target_id:club,capacity:10});
  const inv=r.invitations.find(v=>v.target_id===club);assert.equal(inv.kind,'club_participation');
  await as(I.outsider_user);await assert.rejects(coord('accept','club',I.outsider_club,{request_id:req(),invitation_id:inv.id,expected_revision:1}));
  await as(user);const accepted=await coord('accept','club',club,{request_id:req(),invitation_id:inv.id,expected_revision:1});ci[club]=accepted.invitations.find(v=>v.id===inv.id);assert.equal(ci[club].status,'accepted');
 }
 pass('Exact draft + two club participation acceptances','Same event ID; outsider denied; replay returned same draft.');
 await admin();await q("insert into public.kombax_event_visibility_v236(event_id,mode) values($1,'public')",[I.event_public]);
 // This base guard remains fail-closed until publication evidence workflow is installed and approved.
 await assert.rejects(q("update public.kombax_eventos_publicos set estado='publicado',visibilidad='publico' where id=$1",[I.event_public]),/KX_EVENT_FED_OFFICIAL_EVIDENCE_REQUIRED/);
 // Local-only activation of the actual next overlay. Test refuses missing modules rather than fabricating PASS.
 const pubFile='core_2027_federated_publication_20212_REVIEW.sql';
 await apply(pubFile);
 const pub=(act,type,sub,p={})=>call('app_kx_event_publication_v1',[I.event_public,type,sub,act,json(p)],['uuid','text','uuid','text','jsonb']);
 const pubFed=(act,p={})=>pub(act,'perfil_directo',I.federation_profile,p);
 const updateEvent=(state='inscripciones_abiertas')=>call('app_kombax_eventos_mutate_v253',['event.save',json({id:I.event_public,sujeto_tipo:'perfil_directo',sujeto_id:I.federation_profile,estado:state,visibilidad:'publico'}),req()],['text','jsonb','uuid']);
 await as(I.federation_user);await assert.rejects(pubFed('reserve',{request_id:req(),kind:'policy'}),/DISABLED/);
 await admin();await exec('update kx_event_publication_private.config set enabled=true,withdrawals=true');
 await as(I.federation_user);await assert.rejects(updateEvent());
 const documents={};
 for(const kind of ['policy','insurance']){
  const reservation=await pubFed('reserve',{request_id:req(),kind});
  const ev=reservation.receipt;assert.equal(ev.kind,kind);assert.ok(ev.path.startsWith(I.event_public+'/'));
  // Authenticated Storage row adapter (private bucket + actual RLS policy).
  // Synthetic PDF metadata only; no external file or real evidence.
  await as(I.outsider_user);await assert.rejects(q("insert into storage.objects(bucket_id,name,metadata,owner,owner_id) values('kx-event-publication-evidence',$1,$2::jsonb,$3,$4)",[ev.path,json({mimetype:'application/pdf',size:128}),I.outsider_user,I.outsider_user]),/row-level security|permission denied/i);
  await as(I.federation_user);await q("insert into storage.objects(bucket_id,name,metadata,owner,owner_id) values('kx-event-publication-evidence',$1,$2::jsonb,$3,$4)",[ev.path,json({mimetype:'application/pdf',size:128}),I.federation_user,I.federation_user]);
  await as(I.outsider_user);assert.equal((await q("select id from storage.objects where bucket_id='kx-event-publication-evidence' and name=$1",[ev.path])).rows.length,0);await as(I.federation_user);
  const reg=await pubFed('register',{request_id:req(),evidence_id:ev.evidence_id});assert.equal(reg.receipt.evidence_id,ev.evidence_id);documents[kind]=ev.evidence_id;
 }
 const policy={categories:[{discipline:F.discipline,category:F.category,weight_min:F.requirements.min_weight_kg,weight_max:F.requirements.max_weight_kg,age_min:F.requirements.min_age,age_max:60}],required_officials:1,insurance_required:true,valid_until:new Date(Date.now()+31*86400e3).toISOString().slice(0,10),rule_reference:'DEMO reglamento verificado de prueba',ranking_rule:'DEMO reglas de competición sin ranking real'};
 const submission=await pubFed('submit_policy',{request_id:req(),expected_revision:0,policy,policy_evidence_id:documents.policy,insurance_evidence_id:documents.insurance});assert.equal(submission.policy.status,'pending');
 await assert.rejects(pubFed('approve_policy',{request_id:req(),expected_revision:submission.policy.revision,reviewed_documents:true}));
 await as(owner,'aal1');await assert.rejects(pub('approve_policy','owner',owner,{request_id:req(),expected_revision:submission.policy.revision,reviewed_documents:true}));
 await as(owner,'aal2');assert.equal((await q("select id from storage.objects where bucket_id='kx-event-publication-evidence'")).rows.length,0);await assert.rejects(pub('approve_policy','owner',owner,{request_id:req(),expected_revision:submission.policy.revision,reviewed_documents:true}));
 for(const doc of Object.values(documents)){
  const accessed=await pub('access','owner',owner,{evidence_id:doc});assert.equal(accessed.receipt.evidence_id,doc);
  const object=await q("select id from storage.objects where bucket_id='kx-event-publication-evidence' and name=$1",[accessed.receipt.path]);assert.equal(object.rows.length,1);
 }
 const approved=await pub('approve_policy','owner',owner,{request_id:req(),expected_revision:submission.policy.revision,reviewed_documents:true});assert.equal(approved.policy.status,'approved');
 await as(I.federation_user);await assert.rejects(updateEvent());
 const assignment=await pubFed('invite_official',{request_id:req(),profile_id:officialProfile});assert.equal(assignment.receipt.status,'pending');
 await assert.rejects(pubFed('accept_official',{request_id:req(),assignment_id:assignment.receipt.assignment_id,expected_revision:assignment.receipt.revision}));
 await as(officialUser);const accepted=await pub('accept_official','perfil_directo',officialProfile,{request_id:req(),assignment_id:assignment.receipt.assignment_id,expected_revision:assignment.receipt.revision});assert.equal(accepted.receipt.status,'accepted');
 await as(I.federation_user);const ready=await pubFed('state');assert.equal(ready.publication_ready,true,JSON.stringify(ready.blockers));assert.equal((await coord('state','perfil_directo',I.federation_profile)).publication_ready,true,'coordination CTA uses same reviewed state');
 const published=await updateEvent();assert.equal(published.data.id,I.event_public);assert.equal((await model('state',I.event_public)).estado,'inscripciones_abiertas');
 pass('Reviewed publication','Private policy+insurance reservation/upload/register, outsider read/upload denied and Owner denied without explicit access, separate Owner AAL2 actual access and review, assigned official exact acceptance, legacy publication trigger allows only after evidence; no live data.')
 await admin();const mediaPath=I.event_public+'/demo-poster.png',legacyPath='legacy/demo-poster-original.png',thumbPath='historical/demo-poster-thumbnail.png',mediaPaths=[mediaPath,legacyPath,thumbPath];
 for(const path of mediaPaths)await q("insert into storage.objects(bucket_id,name,metadata) values('kombax-events-media',$1,$2::jsonb)",[path,json({mimetype:'image/png',size:99})]);
 await q('insert into public.kombax_evento_media values($1,$2,$3,$4::jsonb)',[I.event_public,'kombax-events-media',legacyPath,json({cover_storage_bucket:'kombax-events-media',cover_storage_path:mediaPath,thumb_storage_bucket:'kombax-events-media',thumb_storage_path:thumbPath})]);
 const detail=()=>call('app_kombax_evento_bundle_v253',[I.event_public,null],['uuid','uuid']);
 const slug=()=>call('app_kombax_evento_slug_v253',['demo-campeonato-federativo-2027'],['text']);
 const publicPage=()=>call('app_kombax_eventos_publicos_page_v191',['',null,null,null,null,null,null,1],['text','text','text','text','integer','text','uuid','integer']);
 await as(null);assert.equal((await detail()).id,I.event_public);assert.equal((await slug()).id,I.event_public);assert.equal((await publicPage()).items[0].id,I.event_public);
 await as(I.spectator_user);assert.equal((await q("select id from storage.objects where bucket_id='kombax-events-media' and name=any($1::text[])",[mediaPaths])).rows.length,3);
 await admin();await q("update auth.sessions set not_after=now()-interval '1 minute' where user_id=$1",[I.spectator_user]);
 await as(I.spectator_user);assert.equal(await detail(),null);assert.equal(await slug(),null);assert.deepEqual((await publicPage()).items,[]);assert.equal((await q("select id from storage.objects where bucket_id='kombax-events-media' and name=any($1::text[])",[mediaPaths])).rows.length,0);
 await admin();await q("update auth.sessions set not_after=null where user_id=$1",[I.spectator_user]);
 pass('Common event public DTO and Storage eligibility','Actual 20212-wrapped legacy detail/slug/keyset RPC returns same ID only after evidence; authorized synthetic spectator can read three media paths (canonical, historical source, derivative thumbnail). Expired authenticated session denied public projections and Storage while anonymous public is still allowed.');

 await admin();await apply('core_2027_event_license_live_session_20212_REVIEW.sql');await apply('core_2027_event_club_registration_20212_REVIEW.sql');
 const reg=(action,type,subject,p={},event=I.event_public)=>call('app_kx_event_club_registration_v1',[event,type,subject,action,json(p)],['uuid','text','uuid','text','jsonb']);
 await as(I.club_north_manager);const off=await reg('index','club',I.club_north,{},null);assert.equal(off.enabled,false);
 await admin();await exec('update kx_event_club_reg_private.config set enabled=true');
 const registrations={};
 for(const [a,manager] of athletes.map(a=>[a,a.club===I.club_north?I.club_north_manager:I.club_south_manager])){
  await as(manager);const state=await reg('state','club',a.club);const candidate=state.candidates.find(c=>c.license_id===a.license);assert.ok(candidate,'own candidate missing');assert.equal(state.candidates.length,1);const outsiderLicense=athletes.find(b=>b.account!==a.account).license;await assert.rejects(reg('propose','club',a.club,{request_id:req(),license_id:outsiderLicense,source_version:candidate.source_version,declared_weight:a.declared_weight_kg}));
  assert.ok(!JSON.stringify(state).includes('QA_PRIVATE_'));
  const pp={request_id:req(),license_id:a.license,source_version:candidate.source_version,declared_weight:a.declared_weight_kg};
  const proposed=await reg('propose','club',a.club,pp);const proposal=proposed.items.find(r=>r.id===proposed.receipt.proposal_id);assert.equal(proposal.status,'pending');assert.equal(proposal.registration_id,null);
  assert.equal((await reg('propose','club',a.club,pp)).receipt.proposal_id,proposal.id);
  await assert.rejects(reg('confirm','club',a.club,{request_id:req(),proposal_id:proposal.id,expected_revision:proposal.revision,scope_version:proposal.scope_version}));
  await as(I.outsider_user);await assert.rejects(reg('state','club',I.outsider_club));
  const other=athletes.find(b=>b.account!==a.account);await as(other.account);await assert.rejects(reg('confirm','competidor',other.profile,{request_id:req(),proposal_id:proposal.id,expected_revision:proposal.revision,scope_version:'wrong'}));
  await as(a.account);const holder=await reg('state','competidor',a.profile);const own=holder.items.find(r=>r.id===proposal.id);assert.ok(own.can_confirm);
  const cp={request_id:req(),proposal_id:proposal.id,expected_revision:own.revision,scope_version:own.scope_version};
  await assert.rejects(reg('confirm','competidor',a.profile,{...cp,request_id:req(),scope_version:'wrong'}));
  let confirmed;
  if(a.ref==='athlete_a'&&db2){
   await exec('begin');confirmed=await reg('confirm','competidor',a.profile,cp);
   await as(a.account,'aal1',db2);
   const otherPayload={...cp,request_id:req()};
   const race=db2.query('select public.app_kx_event_club_registration_v1($1,$2,$3,$4,$5::jsonb) x',[I.event_public,'competidor',a.profile,'confirm',json(otherPayload)]).then(()=>null,e=>e);
   await admin();try{assert.ok(await waitForLock(db,db2),'duplicate confirmation should serialize on event lock');}finally{await exec('commit');}
   const denied=await race;assert.ok(denied,'concurrent second confirm must fail');pass('Duplicate holder confirmation race','Two PostgreSQL connections; first commits, second denied after lock.');
   await as(a.account);
  }else confirmed=await reg('confirm','competidor',a.profile,cp);
  const done=confirmed.items.find(r=>r.id===proposal.id);assert.equal(done.status,'registered');assert.ok(done.registration_id);registrations[a.ref]=done.registration_id;
  assert.equal((await reg('confirm','competidor',a.profile,cp)).receipt.proposal_id,done.id);
  await admin();const raw=(await q('select estado_inscripcion,visible_publico,creado_por,peso from public.kombax_evento_participantes_publicos where id=$1',[done.registration_id])).rows[0];assert.equal(raw.estado_inscripcion,'pendiente');assert.equal(raw.visible_publico,false);assert.equal(raw.creado_por,a.account);assert.equal(Number(raw.peso),a.declared_weight_kg);
  // Canonical existing organizer command adapter; actual new registration trigger enforces
  // exact organizer and live consent. No direct update/auto approval is used by the runner.
  const acceptRequest=()=>call('app_kombax_eventos_mutate_v253',['event.participant.status',json({participant_id:done.registration_id,estado:'aceptada'}),req()],['text','jsonb','uuid']);
  await as(manager);await assert.rejects(acceptRequest());
  await as(I.federation_user);assert.equal(await call('app_kx_event_federated_license_valid_v1',[I.event_public,done.registration_id,'perfil_directo',I.federation_profile],['uuid','uuid','text','uuid']),true);
  await acceptRequest();
  await admin();assert.equal(await x('select estado_inscripcion x from public.kombax_evento_participantes_publicos where id=$1',[done.registration_id]),'aceptada');
 }
 await admin();assert.equal(await x('select count(*)::int x from public.kombax_evento_participantes_publicos where evento_id=$1',[I.event_public]),2);
 info.registrations=registrations;
 pass('Delegated registration through holder + organizer','Two clubs propose, exact adult holder confirms once, canonical pending invisible; separate organizer explicit acceptance. No concrete registrants are inserted by fixture.');
 // Sport card QR/weight/control uses exact actual registration IDs returned above.
 await exec('update kx_event_sport_control_private.config set enabled=true,withdrawals_enabled=true');
 const org=['kombax_event',I.event_public,'perfil_directo',I.federation_profile],orgTypes=['text','uuid','text','uuid'];
 const roster=()=>call('app_kx_event_sport_roster_v1',[...org,40,0],[...orgTypes,'integer','integer']);
 const sport=(rid,action,rev,p={})=>call('app_kx_event_sport_control_v1',[...org,rid,action,rev,req(),json(p)],[...orgTypes,'uuid','text','integer','uuid','jsonb']);
 const qr=(a,act='grant',rev=0)=>call('app_kx_event_sport_qr_consent_v1',[I.event_public,registrations[a.ref],a.profile,act,rev,act==='grant'?'event-sport-id-qr-v1':null],['uuid','uuid','uuid','text','integer','text']);
 await admin();
 await apply('core_2027_event_sport_apt_policy_20212_REVIEW.sql');
 const matchGuard='core_2027_event_matchmaking_control_20212_REVIEW.sql';await apply(matchGuard);
 await apply('core_2027_event_matchmaking_policy_20212_REVIEW.sql');
 await exec('update kx_event_match_private.release set enabled=true');
 const matchTypes=['uuid','text','uuid','uuid','jsonb'],matchBase=[I.event_public,'perfil_directo',I.federation_profile];
 const rules={federation_id:I.federation_profile,discipline:F.discipline,category:F.category,reference:'DEMO approved policy',min_age:F.requirements.min_age,max_age:60,max_age_gap:10,min_weight:F.requirements.min_weight_kg,max_weight:F.requirements.max_weight_kg,max_weight_gap:F.requirements.max_weight_difference_kg,min_fights:F.requirements.min_fights,max_weighin_hours:24,different_clubs:true,confirmed:true};
 const search=()=>call('app_kx_event_matchmaking_search_v1',[...matchBase,registrations.athlete_a,json(rules)],matchTypes);
 const propose=(key,confirmed=true)=>call('app_kx_event_matchmaking_propose_v1',[...matchBase,registrations.athlete_a,registrations.athlete_b,json(rules),key,confirmed],['uuid','text','uuid','uuid','uuid','jsonb','uuid','boolean']);
 await apply('core_2027_federated_competition_report_20212_REVIEW.sql');
 const report=detail=>call('app_kx_event_federated_competition_report_v1',[I.event_public,'perfil_directo',I.federation_profile,detail],['uuid','text','uuid','boolean']);
 await as(I.federation_user);await assert.rejects(report(true));await admin();await exec('update kx_event_comp_report_private.config set enabled=true');
 await as(I.outsider_user);await assert.rejects(roster());
 for(const a of athletes){
  const rid=registrations[a.ref];await as(I.federation_user);assert.equal((await sport(rid,'arrive',0,{method:'sport_id',token:a.card})).ok,false);
  await as(a.account);const grant=await qr(a);assert.equal(grant.granted,true);
  await as(I.federation_user);const other=athletes.find(b=>b.account!==a.account);assert.equal((await sport(rid,'arrive',0,{method:'sport_id',token:other.card})).ok,false);
  const arrived=await sport(rid,'arrive',0,{method:'sport_id',token:a.card});assert.equal(arrived.row.arrival_method,'sport_id');
  if(a.ref==='athlete_b'){
   // Separate reversible negative scenario: actual official measurement outside the approved
   // 68–71 kg policy with otherwise valid registered/consented athlete. Roll back the isolated
   // scenario (including its new weigh-in) before performing the legitimate canonical flow.
   await exec('begin');
   try{
    const outside=F.requirements.max_weight_kg+1;
    const bad=await sport(rid,'weigh',1,{weight_kg:outside});assert.equal(Number(bad.row.official_weight_kg),outside);assert.equal(bad.row.weight_outside,true);
    await exec('savepoint bad_review');await assert.rejects(sport(rid,'review',2,{license_review:'pass',weight_review:'pass',document_review:'pass',incident_code:'none'}),/SPORT_CONTROL_WEIGHT_NOT_APPROVED/);await exec('rollback to savepoint bad_review');
    await exec('savepoint bad_apt');await assert.rejects(sport(rid,'decision',2,{decision:'apt'}));await exec('rollback to savepoint bad_apt');
    const wide={...rules,max_weight:80,min_weight:60,max_weight_gap:10};
    const out=await call('app_kx_event_matchmaking_search_v1',[...matchBase,rid,json(wide)],matchTypes);assert.equal(out.anchor_eligible,false);assert.equal(out.candidates.length,0);
    const negReport=await report(true);assert.equal(negReport.sport_control.apt,0);assert.equal(negReport.matchmaking.current_private,0);
    pass('Approved category overrides widened organizer rules','Official 72kg vs approved 68–71: actual roster flags outside; pass-review/apt rejected, widened manual matching excludes, report current apt/private 0. Isolated negative transaction rolled back before legitimate measurement.');
   }finally{await exec('rollback');}
  }
  const weighing=await sport(rid,'weigh',1,{weight_kg:a.official_weight_kg});assert.equal(Number(weighing.row.official_weight_kg),a.official_weight_kg);
  await assert.rejects(sport(rid,'decision',2,{decision:'apt'}));
 }
 pass('Exact QR consent and official weighing','Actual QR SQL for both synthetic adult card tokens; absent/wrong credential refused, separate holder consent, canonical weight once, pre-review apt refused. Camera device not exercised here.');
 await as(I.federation_user);assert.equal((await search()).candidates.length,0);
 for(const a of athletes){const rid=registrations[a.ref];await sport(rid,'review',2,{license_review:'pass',weight_review:'pass',document_review:'pass',incident_code:'none'});const apt=await sport(rid,'decision',3,{decision:'apt'});assert.equal(apt.row.decision,'apt');}
 assert.equal((await roster()).rows.filter(r=>r.decision==='apt').length,2);
 const matchSearch=await search();assert.ok(matchSearch.anchor_eligible);assert.equal(matchSearch.candidates[0]?.registration_id,registrations.athlete_b);
 await assert.rejects(propose(req(),false));const matchKey=req(),proposal=await propose(matchKey);assert.equal(proposal.state,'propuesto');assert.equal(proposal.visible_publico,false);assert.equal((await propose(matchKey)).fight_id,proposal.fight_id);
 await admin();assert.equal(await x('select count(*)::int x from public.kombax_evento_combates_publicos where evento_id=$1',[I.event_public]),1);
 await assert.rejects(q("update public.kombax_evento_combates_publicos set visible_publico=true,estado='confirmado' where id=$1",[proposal.fight_id]));
 pass('Effective apt + guarded private matchmaking','No candidate before apt, 2 current apt, verified exact candidate, explicit confirmation, idempotent private proposal, direct public/confirm denied.');
 // Demo communications remain isolated and never create real recipients/outbox.
 await exec('update kx_event_comms_demo_private.config set enabled=true');
 await q("insert into kx_event_comms_demo_private.pilot values($1,'event',$2,'perfil_directo',$3)",[I.federation_user,I.event_public,I.federation_profile]);
 await as(I.federation_user);
 const com=(action,p={})=>call('app_kx_event_communications_demo_v1',['event',I.event_public,'perfil_directo',I.federation_profile,action,json(p)],['text','uuid','text','uuid','text','jsonb']);
 const mk=await com('create',{request_key:req(),confirmed:true,audience:'event_participants',template:'schedule',title:'DEMO Horarios',body:'DEMO Aviso exclusivamente simulado'});
 let message=mk.messages[0];for(const action of ['approve','simulate','simulate_read']){const res=await com(action,{request_key:req(),confirmed:true,message_id:message.id,expected_revision:message.revision});message=res.messages[0];}
 assert.equal(message.simulated_delivery_count,3);assert.equal(message.simulated_read_count,1);
 pass('Demo communications','Draft→approve→simulate→read, same event; no dispatch or real receivers.');
 // Read-only exact organizer report, no new financial data and no names/tokens.
 await admin();
 await as(I.outsider_user);await assert.rejects(report(true));
 await as(I.federation_user);const r=await report(true);assert.equal(r.event_id,I.event_public);assert.equal(r.privacy,'aggregate_only');assert.deepEqual(r.registrations,{total:2,accepted:2});assert.equal(r.licences.verified_consent,2);assert.equal(r.official_weighings.recorded,2);assert.equal(r.sport_control.apt,2);assert.equal(r.matchmaking.current_private,1);assert.equal(r.communications_demo.simulated_messages,1);
 const encoded=JSON.stringify(r);for(const a of athletes){assert.ok(!encoded.includes(a.name)&&!encoded.includes(a.card)&&!encoded.includes(a.account)&&!encoded.includes(registrations[a.ref]));}
 assert.ok(!encoded.includes('QA_PRIVATE_'));info.aggregate=r;
 pass('Consolidated aggregate report','Actual read-only same-event counts from canonical registrations, weigh-in, apt, matchmaking, comms; no identity or token leak.');
 // Post-publication revocation must fail closed even after match proposal exists.
 await as(owner,'aal2');const revoke=await pub('revoke_policy','owner',owner,{request_id:req(),expected_revision:approved.policy.revision});assert.equal(revoke.policy.status,'revoked');
 await as(I.federation_user);const revokedState=await pubFed('state');assert.equal(revokedState.publication_ready,false);
 const revokedReport=await report(true);assert.equal(revokedReport.licences.verified_consent,0);assert.equal(revokedReport.sport_control.apt,0);assert.equal(revokedReport.sport_control.recorded_apt,2);const revokedRoster=await roster();assert.ok(revokedRoster.rows.every(v=>v.decision==='pending'&&v.decision_recorded==='apt'));
 await as(null);assert.equal(await detail(),null);assert.equal(await slug(),null);assert.deepEqual((await publicPage()).items,[]);
 await as(I.spectator_user);assert.equal((await q("select id from storage.objects where bucket_id='kombax-events-media' and name=any($1::text[])",[mediaPaths])).rows.length,0);
 await as(I.federation_user);assert.equal((await detail()).id,I.event_public,'organizer keeps operational access after revocation');
 // Historical Owner review remains legitimate; its grant must be bound to a live exact session.
 await as(owner,'aal2');assert.equal((await q("select id from storage.objects where bucket_id='kx-event-publication-evidence'")).rows.length,2);
 await admin();await q("update auth.sessions set not_after=now()-interval '1 minute' where user_id=$1",[owner]);
 await as(owner,'aal2');assert.equal((await q("select id from storage.objects where bucket_id='kx-event-publication-evidence'")).rows.length,0,'expired Owner evidence access denied');
 await admin();await q("update auth.sessions set not_after=null where user_id=$1",[owner]);
 pass('Effective public revocation and evidence expiry','Anonymous detail/slug/keyset and spectator media denied (canonical, historic and derived paths) after policy revocation; organizer retains operational access, historical Owner evidence requires live exact session and fails after expiry.');
 await as(I.federation_user);

 await assert.rejects(propose(matchKey));await assert.rejects(propose(req()));
 pass('Policy revocation and stale match','Actual Owner revoke invalidates license/control projection, existing private match cannot replay; no new publication.');
 // The holder must still be able to withdraw consent despite rollout/policy revocation.
 // An expired session must never be treated as a valid holder; exact private proposal
 // may be logically cancelled, but no match/registration/audit history is deleted.
 await as(I.athlete_a_user);let holderState=await reg('state','competidor',I.athlete_a_profile);
 const ownRegistration=holderState.items.find(v=>v.registration_id===registrations.athlete_a);assert.ok(ownRegistration.can_withdraw);
 await admin();await q("update auth.sessions set not_after=now()-interval '1 minute' where user_id=$1",[I.athlete_a_user]);
 await as(I.athlete_a_user);await assert.rejects(call('app_kx_event_license_holder_index_v1',[I.athlete_a_profile,I.athlete_a_license,true],['uuid','uuid','boolean']));await assert.rejects(call('app_kx_event_license_consent_v1',[I.event_public,registrations.athlete_a,I.athlete_a_license,'withdraw',null],['uuid','uuid','uuid','text','text']));await assert.rejects(reg('withdraw','competidor',I.athlete_a_profile,{request_id:req(),proposal_id:ownRegistration.id,expected_revision:ownRegistration.revision}));
 await admin();await q("update auth.sessions set not_after=null where user_id=$1",[I.athlete_a_user]);
 await as(I.athlete_a_user);const withdrawn=await reg('withdraw','competidor',I.athlete_a_profile,{request_id:req(),proposal_id:ownRegistration.id,expected_revision:ownRegistration.revision,withdrawals_only:true});const withdrawnRow=withdrawn.items.find(v=>v.id===ownRegistration.id);assert.equal(withdrawnRow.status,'withdrawn');
 await admin();assert.equal(await x("select estado_inscripcion x from public.kombax_evento_participantes_publicos where id=$1",[registrations.athlete_a]),'retirada');
 assert.equal(await x("select estado x from public.kombax_evento_combates_publicos where id=$1",[proposal.fight_id]),'cancelado');
 assert.equal(await x('select count(*)::int x from kx_event_match_private.proposals where fight_id=$1',[proposal.fight_id]),1);
 await as(I.federation_user);const withdrawnReport=await report(true);assert.equal(withdrawnReport.registrations.total,2);assert.equal(withdrawnReport.registrations.accepted,1);assert.equal(withdrawnReport.matchmaking.current_private,0);assert.equal(withdrawnReport.matchmaking.recorded,1);assert.equal(withdrawnReport.sport_control.apt,0);
 pass('Holder withdrawal after private match and revoked session','Expired session denied; valid holder can withdraw despite revoked policy, private proposal cancelled logically, canonical row retained withdrawn, report no stale accepted/apt/private match.');
 info.status='PASS';blocked('Physical Android camera/PWA','Not tested on real handset; synthetic card QR SQL only and separate emulated camera browser test.');


} catch(e){info.steps.push({step:'Execution',status:'FALLO',observed:String(e.message)});info.status='FALLO';throw e;}
finally{if(process.env.KX_EVENTS_20212_SQL_REPORT)writeFileSync(process.env.KX_EVENTS_20212_SQL_REPORT,JSON.stringify(info,null,2)+'\n');await db.close();}
