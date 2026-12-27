// Assist federation / Events workflows. No model-facing arbitrary RPC, no implicit writes.
// Callers supply trusted active context; UI selectors provide exact IDs, never inferred names.
const U=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const staff=['direccion','coordinacion','secretaria'];
const direct=['federacion','competidor','profesional','marca','media'];
const E=(key='ASSIST_SCOPE')=>{throw Error(key)};
const deepFreeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(deepFreeze);Object.freeze(x)}return x};
const text=(v,max=160,min=0)=>{if(typeof v!=='string')E('ASSIST_FIELDS');const t=v.trim();if(t.length>max||t.length<min)E('ASSIST_FIELDS');return t};
const uuid=v=>typeof v==='string'&&U.test(v)?v:E('ASSIST_FIELDS');
const object=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:E('ASSIST_FIELDS');
const exactKeys=(v,ks)=>{object(v);if(Object.keys(v).some(k=>!ks.includes(k)))E('ASSIST_FIELDS');return v};
export function federationEventScope({session:s,workspace:w,tenantRef}={}){
 if(!U.test(s?.id||'')||s.support_mode||s.platform_legal_required||s.birth_date_required||['platform-admin','owner-support'].includes(s.scope))return null;
 if(s.club_id){if(!U.test(s.club_id)||tenantRef!=='club:'+s.club_id||s.scope==='kombax'||(s.active_club_role&&s.active_club_role!==s.rol))return null;return {actor:s.id,id:s.club_id,type:'club',role:s.rol||'',tenantRef};}
 if(s.scope!=='kombax'||!direct.includes(w?.type)||!U.test(w?.profileId||'')||tenantRef!=='profile:'+w.profileId)return null;
 return {actor:s.id,id:w.profileId,type:w.type,role:w.type,tenantRef};
}
const same=(a,b)=>a&&b&&['actor','id','type','role','tenantRef'].every(k=>a[k]===b[k]);
const guard=(ctx,spec)=>{const s=federationEventScope(ctx);if(!s||!spec.contexts.includes(s.type)||!spec.roles.includes(s.role)||typeof ctx.isCurrent==='function'&&!ctx.isCurrent())E();return s};
const live=(ctx,s)=>{if(typeof ctx.isCurrent!=='function'||!ctx.isCurrent()||!same(s,federationEventScope(ctx)))E('ASSIST_CONTEXT_CHANGED')};
const field=(key,type='text',required=false,labelKey=key)=>({key,type,required,labelKey});
const spec=(id,labelKey,contexts,roles,route,mode='form',fields=[])=>({id,labelKey,contexts,roles,route,mode,fields});
const fm=(id,labelKey,route,fields=[])=>spec(id,labelKey,['federacion'],['federacion'],route,'form',fields);
const club=(id,labelKey,route,fields=[])=>spec(id,labelKey,['club'],staff,route,'form',fields);
const evt=(id,labelKey,route,fields=[])=>spec(id,labelKey,['club','federacion','competidor','profesional','marca','media'],[...staff,...direct],route,'form',fields);
const eventField=field('eventId','entity',true,'event');
const rows=[
 fm('federation.affiliations','affiliations','affiliated_clubs'),
 club('club.affiliations','affiliations','federation-admin'),
 fm('federation.licenses','licenses','licenses'),
 club('club.licenses','licenses','federation-admin'),
 spec('competitor.licenses','licenses',['competidor','profesional'],['competidor','profesional'],'my_licenses'),
 fm('federation.renewals','renewals','licenses'),
 fm('federation.coordination','coordination','affiliated_clubs'),
 club('club.coordination','coordination','federation-admin'),
 fm('federation.transfer','transfer','federation_admin'),
 club('club.transfer','transfer','federation-admin'),
 fm('federation.competitions','competitions','federation_admin'),
 fm('federation.reports','reports','federation_admin'),
 spec('federation.summary','summary',['federacion'],['federacion'],'federation_admin','draft'),
 spec('federation.competition.draft','competitionDraft',['federacion'],['federacion'],'federation_admin','draft',[eventField,field('draft','json',true,'details')]),
 club('club.registration','registration','my-events'),
 spec('competitor.registration','registration',['competidor'],['competidor'],'my_licenses'),
 evt('event.organizer','organizer','my-events'),
 evt('event.communications','communication','my-events',[field('title','text',true),field('body','text',true)]),
 evt('event.reports','eventReports','my-events'),
 evt('event.tickets','tickets','my-events'),
 evt('event.sportControl','sportControl','my-events'),
 evt('event.matchmaking','matchmaking','my-events'),
 evt('event.infoGroup','infoGroup','my-events'),
 spec('federation.import','importData',['federacion'],['federacion'],'migration_preparation'),
 club('club.import','importData','migrations')
];
const count=x=>{const n=typeof x==='string'&&/^\d+$/.test(x)?Number(x):x;return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0?n:null;};
const compArgs=(s,action='list',event_id=null,rev=null,key=null,payload=null)=>({p_federation_id:s.id,p_action:action,p_event_id:event_id,p_expected_revision:rev,p_request_key:key,p_payload:payload});
const readComp=async(ctx,s)=>{live(ctx,s);if(typeof ctx.readRpc!=='function'||ctx.releaseReady?.('federationCompetitions')!==true)E('ASSIST_UNAVAILABLE');const r=await ctx.readRpc('app_kx_fed_competitions_v1',compArgs(s));live(ctx,s);if(r?.federation_id!==s.id||!Array.isArray(r.events)||r.events.some(e=>!U.test(e.id||'')||typeof e.can_edit!=='boolean'||e.plan&&(!Number.isInteger(e.plan.revision)||e.plan.revision<1||typeof e.plan.archived!=='boolean')))E('ASSIST_SCOPE');return r};
const emptyPlan=()=>({format:'',categories:[],weigh_start:null,weigh_end:null,weigh_location:'',review_at:null,rings:null,official_slots:null,ranking_rule:''});
const num=(v,min,max,places=0)=>v===null||v===undefined?null:typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max&&Math.abs(v*10**places-Math.round(v*10**places))<1e-7?v:E('ASSIST_FIELDS');
const date=v=>v==null?null:typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?Z$/.test(v)&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():E('ASSIST_FIELDS');
export function normalizeFederationCompetitionPlan(value){
 const base=emptyPlan();exactKeys(value,Object.keys(base));
 const p={...base,...value};if(!['','bracket','round_robin','individual','custom'].includes(p.format)||!Array.isArray(p.categories)||p.categories.length>30)E('ASSIST_FIELDS');
 const labels=new Set();p.categories=p.categories.map(c=>{exactKeys(c,['label','min_kg','max_kg','capacity']);const label=text(c.label,64,1),k=label.toLowerCase(),min_kg=num(c.min_kg,.01,300,2),max_kg=num(c.max_kg,.01,300,2);if(labels.has(k)||(min_kg!==null&&max_kg!==null&&min_kg>max_kg))E('ASSIST_FIELDS');labels.add(k);return {label,min_kg,max_kg,capacity:num(c.capacity,1,5000)}});
 p.weigh_start=date(p.weigh_start);p.weigh_end=date(p.weigh_end);p.review_at=date(p.review_at);if(Boolean(p.weigh_start)!==Boolean(p.weigh_end)||p.weigh_start&&(Date.parse(p.weigh_end)<=Date.parse(p.weigh_start)||Date.parse(p.weigh_end)-Date.parse(p.weigh_start)>14*86400000))E('ASSIST_FIELDS');
 p.weigh_location=text(p.weigh_location,160);p.ranking_rule=text(p.ranking_rule,500);p.rings=num(p.rings,1,100);p.official_slots=num(p.official_slots,0,500);return p;
}
// For an existing draft require the entire plan, so a partial model answer cannot clear prior values.
function validatedPlan(fields,event){const d=object(fields.draft);if(event.plan&&Object.keys(emptyPlan()).some(k=>!(k in d)))E('ASSIST_FIELDS');const p=normalizeFederationCompetitionPlan(d);if(event.ends_at&&[p.weigh_end,p.review_at].some(x=>x&&Date.parse(x)>Date.parse(event.ends_at)))E('ASSIST_FIELDS');return p}
function planPreview(p){return {format:p.format,categories:p.categories,weigh_start:p.weigh_start,weigh_end:p.weigh_end,weigh_location:p.weigh_location,review_at:p.review_at,rings:p.rings,official_slots:p.official_slots,ranking_rule:p.ranking_rule}}
const formRoute=(s,spec)=>spec.route==='my_licenses'&&s.type==='competidor'&&spec.id==='competitor.registration'?'my_licenses':spec.route;
async function prepare(ctx,spec){
 const s=guard(ctx,spec),f=exactKeys(ctx.fields||{},spec.fields.map(x=>x.key));
 const labelKey=spec.labelKey;
 if(spec.id==='federation.summary'){
   live(ctx,s);if(typeof ctx.readRpc!=='function'||!ctx.repos?.federationLicenses?.federationContext)E('ASSIST_UNAVAILABLE');
   const keys=[['federation.federates.read','federates_active'],['federation.clubs.read','clubs_active'],['federation.licenses.read','licenses_pending'],['federation.licenses.read','licenses_expiring']];
   const outcomes=await Promise.all(keys.map(async([key,metric])=>[metric,(await ctx.readRpc('app_kombax_federation_team_has_capability_v200',{p_federation_profile_id:s.id,p_capability:key}))===true]));live(ctx,s);if(!outcomes.some(([,ok])=>ok))E();
   const data=await ctx.repos.federationLicenses.federationContext(s.id);live(ctx,s);if(data?.profile?.id!==s.id)E();
   const preview=Object.fromEntries(outcomes.filter(([,ok])=>ok).map(([k])=>[k,count(data.kpis?.[k])]));
   return deepFreeze({summary:labelKey,preview,normalized:{},actionId:null,readOnly:true,source:'federationContext'});
 }
 if(spec.id==='federation.competition.draft'){
   const id=uuid(f.eventId),r=await readComp(ctx,s),e=r.events.find(x=>x.id===id&&x.can_edit===true&&!['cancelado','finalizado'].includes(x.status));if(!e)E();
   const draft=validatedPlan(f,e),revision=e.plan?.revision||0;
   return deepFreeze({summary:labelKey,preview:{event:e.name||'',revision,draft:planPreview(draft)},normalized:{eventId:id,revision,draft},actionId:spec.id,scope:s});
 }
 if(spec.id==='event.communications'){
   // Draft text only, not saved, approved, simulated or transmitted. Audience selected in canonical UI.
   return deepFreeze({summary:labelKey,preview:{title:text(f.title,100,3),body:text(f.body,1600,5)},normalized:{route:formRoute(s,spec)},actionId:null,formOnly:true,scope:s});
 }
 return deepFreeze({summary:labelKey,preview:{route:formRoute(s,spec)},normalized:{route:formRoute(s,spec)},actionId:null,formOnly:true,scope:s});
}
export const federationEventWorkflows=deepFreeze(rows.map(x=>({...x,prepare:async ctx=>prepare(ctx,x)})));
// Root dispatcher must obtain explicit user confirmation bound to this exact preview and stored scope,
// NOT a model-generated token. This method consumes a single-use callback, then rechecks fresh RBAC
// and optimistic revision. No write other than a private competition plan can be invoked here.
export async function executeFederationCompetitionDraft({ctx,prepared,consumeConfirmation,requestId}={}){
 const workflow=federationEventWorkflows.find(x=>x.id==='federation.competition.draft'),s=guard(ctx,workflow);
 if(prepared?.actionId!==workflow.id||!same(s,prepared.scope)||typeof consumeConfirmation!=='function'||typeof ctx.writeRpc!=='function')E();
 const normalized=exactKeys(prepared.normalized,['eventId','revision','draft']),id=uuid(normalized.eventId);if(!Number.isInteger(normalized.revision)||normalized.revision<0)E('ASSIST_FIELDS');
 const r=await readComp(ctx,s),e=r.events.find(x=>x.id===id&&x.can_edit===true&&!['cancelado','finalizado'].includes(x.status));if(!e||(e.plan?.revision||0)!==normalized.revision)E('ASSIST_STALE');
 const draft=validatedPlan({draft:normalized.draft},e),key=uuid(requestId);
 // Capture the exact normalized operation and use a UI-only one-use proof.
 const binding=deepFreeze({actionId:workflow.id,scope:s,normalized:{eventId:id,revision:normalized.revision,draft},requestId:key});
 if(await consumeConfirmation(binding)!==true)E('ASSIST_CONFIRM_REQUIRED');live(ctx,s);
 const out=await ctx.writeRpc('app_kx_fed_competitions_v1',compArgs(s,'save',id,normalized.revision,key,draft));live(ctx,s);
 const confirmed=out?.federation_id===s.id&&out.request_id===key&&Array.isArray(out.events)&&out.events.find(x=>x.id===id&&x.plan?.revision===normalized.revision+1&&x.plan.archived===false);
 if(!confirmed)E('ASSIST_UNVERIFIED');
 const verified=await readComp(ctx,s);if(!verified.events.some(x=>x.id===id&&x.plan?.revision===normalized.revision+1&&x.plan.archived===false))E('ASSIST_UNVERIFIED');
 return {verified:true,actionId:workflow.id,eventId:id,revision:normalized.revision+1};
}

// Canonical form launch descriptors. The root must supply app's existing navigate/open/back functions.
// A route is a handoff, not proof a user has permission to create/publish/pay; canonical form enforces it.
export async function openFederationEventWorkflowForm({ctx,workflowId,prepared,navigate,onBack,load=(p)=>import(p)}={}){
 const workflow=federationEventWorkflows.find(x=>x.id===workflowId);if(!workflow||workflow.mode!=='form'||!prepared?.formOnly)E();
 const s=guard(ctx,workflow);if(!same(s,prepared.scope))E();live(ctx,s);
 const current=()=>{try{live(ctx,s);return true}catch{return false}};
 const go=async(path,fn,args)=>{const m=await load(path);live(ctx,s);if(typeof m[fn]!=='function')E('ASSIST_UNAVAILABLE');return m[fn](...args)};
 const fed={profileId:s.id,isCurrent:current},side=s.type==='federacion'?'federation':'club',sub={side,subjectId:s.id,isCurrent:current};
 if(workflowId==='federation.affiliations'||workflowId==='club.affiliations')return go('../modules/federation-affiliations.js','openFederationAffiliations',[sub]);
 if(workflowId==='federation.renewals')return go('../modules/federation-renewals.js','openFederationRenewals',[fed]);
 if(workflowId==='federation.coordination'||workflowId==='club.coordination')return go('../modules/federation-coordination.js','openFederationCoordinationInbox',[sub]);
 if(workflowId==='federation.transfer'||workflowId==='club.transfer')return go('../modules/federation-event-transfer.js','openFederationEventTransfers',[sub]);
 if(workflowId==='federation.competitions')return go('../modules/federation-competitions.js','openFederationCompetitions',[fed]);
 if(workflowId==='federation.reports')return go('../modules/federation-statistics.js','openFederationStatistics',[fed]);
 if(workflowId==='federation.licenses')return go('../modules/federation-licenses.js','renderFederationAdmin',[s.id,{onBack,focus:'licenses'}]);
 if(workflowId==='club.registration'||workflowId==='competitor.registration')return go('../modules/event-club-registration.js','openEventClubRegistration',[{subjectType:s.type,subjectId:s.id,isCurrent:current}]);
 if(workflowId==='federation.import')return go('../modules/customer-operations.js','openMigrationPreparation',[{profileId:s.id,profileType:s.type,onBack}]);
 // For event-specific actions (ticketing, report, sports control, communications, matchmaking, group)
 // an event must be explicitly selected in the existing Events center. Do not select or send automatically.
 if(typeof navigate!=='function')E('ASSIST_UNAVAILABLE');return navigate(workflow.route);
}

const labelKeys=['affiliations','licenses','renewals','coordination','transfer','competitions','reports','summary','competitionDraft','registration','organizer','communication','eventReports','tickets','sportControl','matchmaking','infoGroup','importData','event','details','title','body'];
const translations={
 es:['Afiliaciones','Licencias','Renovaciones','Coordinación','Transferencia de inscritos','Competiciones','Estadísticas e informes','Resumen federativo','Borrador de planificación privada','Inscripciones','Organizar evento o solicitar servicio','Preparar comunicación sin enviar','Informes del evento','Entradas y control de acceso','Control deportivo y pesaje','Emparejamiento','Grupo de consultas del evento','Preparación e importación de datos','Evento','Detalles','Título','Mensaje'],
 en:['Affiliations','Licences','Renewals','Coordination','Registration transfer','Competitions','Statistics and reports','Federation summary','Private planning draft','Registrations','Organize an event or request service','Draft a message without sending','Event reports','Tickets and admission','Sport control and weigh-in','Matchmaking','Event questions group','Data preparation and import','Event','Details','Title','Message'],
 fr:['Affiliations','Licences','Renouvellements','Coordination','Transfert des inscriptions','Compétitions','Statistiques et rapports','Résumé fédéral','Brouillon de planification privée','Inscriptions','Organiser un événement ou demander le service','Préparer un message sans l’envoyer','Rapports de l’événement','Billets et contrôle d’accès','Contrôle sportif et pesée','Appariement','Groupe de questions de l’événement','Préparation et importation des données','Événement','Détails','Titre','Message'],
 pt:['Afiliações','Licenças','Renovações','Coordenação','Transferência de inscrições','Competições','Estatísticas e relatórios','Resumo federativo','Rascunho de planeamento privado','Inscrições','Organizar evento ou solicitar serviço','Preparar mensagem sem enviar','Relatórios do evento','Bilhetes e controlo de acesso','Controlo desportivo e pesagem','Emparelhamento','Grupo de perguntas do evento','Preparação e importação de dados','Evento','Detalhes','Título','Mensagem'],
 it:['Affiliazioni','Licenze','Rinnovi','Coordinamento','Trasferimento iscrizioni','Competizioni','Statistiche e rapporti','Riepilogo federale','Bozza di pianificazione privata','Iscrizioni','Organizzare evento o richiedere servizio','Preparare messaggio senza inviarlo','Rapporti evento','Biglietti e controllo accessi','Controllo sportivo e pesatura','Abbinamenti','Gruppo domande evento','Preparazione e importazione dati','Evento','Dettagli','Titolo','Messaggio'],
 de:['Mitgliedschaften','Lizenzen','Verlängerungen','Koordination','Übertragung der Anmeldungen','Wettkämpfe','Statistiken und Berichte','Verbandsübersicht','Privater Planungsentwurf','Anmeldungen','Veranstaltung organisieren oder Dienst beantragen','Nachricht vorbereiten ohne Versand','Veranstaltungsberichte','Tickets und Einlass','Sportkontrolle und Wiegen','Paarungen','Fragengruppe zur Veranstaltung','Datenaufbereitung und Import','Veranstaltung','Details','Titel','Nachricht'],
 th:['การเป็นสมาชิก','ใบอนุญาต','การต่ออายุ','การประสานงาน','การโอนการสมัคร','การแข่งขัน','สถิติและรายงาน','สรุปสหพันธ์','ฉบับร่างแผนส่วนตัว','การลงทะเบียน','จัดกิจกรรมหรือขอบริการ','ร่างข้อความโดยไม่ส่ง','รายงานกิจกรรม','ตั๋วและการเข้างาน','การควบคุมกีฬาและชั่งน้ำหนัก','การจับคู่','กลุ่มคำถามกิจกรรม','เตรียมและนำเข้าข้อมูล','กิจกรรม','รายละเอียด','หัวข้อ','ข้อความ'],
 fil:['Mga kasapian','Mga lisensya','Pag-renew','Koordinasyon','Paglipat ng rehistrasyon','Mga kompetisyon','Istatistika at ulat','Buod ng pederasyon','Pribadong draft ng plano','Mga rehistrasyon','Mag-organisa ng event o humiling ng serbisyo','Maghanda ng mensahe nang hindi nagpapadala','Mga ulat ng event','Tiket at pagpasok','Kontrol sa palakasan at pagtimbang','Pagtutugma','Grupo ng tanong tungkol sa event','Paghahanda at pag-import ng datos','Event','Detalye','Pamagat','Mensahe']
};
export const federationEventWorkflowCopy=(key,locale='es')=>translations[locale]?.[labelKeys.indexOf(key)]||translations.en[labelKeys.indexOf(key)]||key;

// Trusted UI picker: no model-supplied ID or name guessing. Do not send this list to external models.
export async function federationCompetitionOptions(ctx){const workflow=federationEventWorkflows.find(x=>x.id==='federation.competition.draft'),s=guard(ctx,workflow);const r=await readComp(ctx,s);return r.events.filter(e=>e.can_edit===true&&!['cancelado','finalizado'].includes(e.status)).map(e=>({id:e.id,label:String(e.name||''),revision:e.plan?.revision||0}));}
