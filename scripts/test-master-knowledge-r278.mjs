import assert from 'node:assert/strict';import {readFileSync,readdirSync} from 'node:fs';import {createHash} from 'node:crypto';
import {sourceFingerprint} from './source-fingerprint.mjs';
import master from '../supabase/functions/_shared/usage-help-master-r278.json' with {type:'json'};
import supplements from '../supabase/functions/_shared/usage-help-supplements-r278.json' with {type:'json'};
import catalog from '../supabase/functions/_shared/usage-help-catalog.json' with {type:'json'};
import {usageHelpContent} from '../supabase/functions/_shared/usage-help-guide.ts';import {helpAudienceAllowed,helpQuestionIntent} from '../web/js/core/usage-help-knowledge.js';
let n=0;const ok=(v,m)=>{assert.ok(v,m);n++};const ids=new Map(catalog.guides.map(g=>[g.id,g]));
ok(master.articles.length===70&&supplements.articles.length===119,'70 original core topics, 115 prior specialized cases and four exact event-visual cases');
ok(sourceFingerprint('const n=1;\r\n')===sourceFingerprint('const n=1;\n'),'Git checkout line endings do not invalidate reviewed sources');
ok(sourceFingerprint('const n=1;\n')!==sourceFingerprint('const n=2;\n'),'functional edits still invalidate reviewed sources');
ok(sourceFingerprint('const n=1;\n')!==sourceFingerprint('const n=1; \n'),'no trimming hides other source changes');
for(const a of [...master.articles,...supplements.articles]){
 ok(ids.has(a.guide_id),'existing permission parent '+a.title);ok(a.review_status==='source_reviewed','review flag '+a.title);
 for(const s of a.sources){const file=readFileSync(s.path);ok(sourceFingerprint(file)===s.sha256,'source freshness '+s.path);ok(s.line>0&&s.line<=file.toString().split('\n').length,'source line '+s.path);}
}
const contexts=[{}, {kind:'public',userId:'qa'}, {kind:'profile',type:'espectador',verified:false,paid:false,userId:'qa'}, {kind:'profile',type:'marca',verified:true,paid:true,premium:true,userId:'qa'}, {kind:'club',type:'club',role:'alumno',paid:false,userId:'qa'}, {kind:'club',type:'club',role:'direccion',paid:true,premium:true,userId:'qa'}];
for(const c of contexts)for(const a of supplements.articles){const text=usageHelpContent(a.title,{},'es',c,[])[0].text;const raw=text.split('Guías publicadas: ')[1].split('\nHilo reciente')[0];const sources=JSON.parse(raw);ok(raw.length<=7000,'bounded valid JSON');if(!helpAudienceAllowed(ids.get(a.guide_id),c))ok(!sources.some(s=>s.title===a.title),'no inherited permission bypass '+a.title);ok(!text.includes('Owner Operations')&&!text.includes('Pilot Intelligence'),'private Owner corpus absent');}
const club=contexts.at(-1);const text=usageHelpContent('Mi alumno hace karate y kickboxing en varios grupos',{},'es',club,[])[0].text;ok(text.includes('Varias disciplinas')||text.includes('Grupos de mañana'),'specific multi-activity question retrieves useful sources');
const inventory=JSON.parse(readFileSync('docs/AUDITORIA_MODULOS_R278.json','utf8'));assert.deepEqual(inventory.modules.map(m=>m.path).sort(),readdirSync('web/js/modules').filter(n=>n.endsWith('.js')).map(n=>'web/js/modules/'+n).sort(),'inventario cubre todos los modulos');ok(inventory.modules.every(m=>m.sha256&&m.exports&&m.repositories),'traceable inventory, not an end-to-end claim');
ok(inventory.navigation_sources?.length===11,'navigation source tracking configured');
for(const s of inventory.navigation_sources){ok(sourceFingerprint(readFileSync(s.path))===s.sha256,'review navigation and regenerate knowledge: '+s.path);}
const landing=master.articles.find(x=>x.guide_id==='explore-landing');
const shop=master.articles.find(x=>x.guide_id==='showcase-explore');
const migration=master.articles.find(x=>x.guide_id==='migrations-import');
ok(landing.steps.some(s=>s.includes('Kombax Social')&&s.includes('iniciar sesión'))&&landing.prerequisites.some(s=>s.includes('directorio público')),'landing guide keeps auth and public directory status distinct');
ok(shop.steps.some(s=>s.includes('sin iniciar sesión'))&&shop.steps.some(s=>s.includes('comprar')&&s.includes('inicia sesión')),'Showcase browse and purchase are distinct');
ok(migration.steps.some(s=>s.includes('¿Necesitas ayuda?')&&s.includes('Importar datos')),'published import instructions follow the unified entry point');
ok(landing.steps.some(s=>s.includes('Ayuda gratis')&&s.includes('debajo de la portada')&&s.includes('gratis sin cuenta')),'Assist stays below the cover and usage help remains free without login');
const publicMeta={};usageHelpContent('Cómo explorar Kombax desde la portada y dónde están los accesos directos',{},'es',{kind:'public'},[],[],[],publicMeta);
ok(publicMeta.guide_ids.includes('explore-landing'),'the agent retrieves the current landing guide');
ok(!helpAudienceAllowed(ids.get('migrations-import'),{kind:'public'}),'anonymous guide keeps migration permissions');
const federationGuideQA={};const federationHelp=usageHelpContent('Cómo consultar inscripciones recibidas de los clubes afiliados en mi federación',{},'es',{kind:'profile',type:'federacion',verified:true,paid:true,premium:true,userId:'qa'},[],[],[],federationGuideQA)[0].text;
ok(federationGuideQA.guide_ids.includes('profile-federation')&&federationHelp.includes('Inscripciones recibidas'),'authorized federation gets the actual transfer guidance');
const clubGuideQA={};const clubHelp=usageHelpContent('Quiero transmitir inscripciones deportivas a la federación desde eventos y club',{},'es',{kind:'club',type:'club',role:'direccion',paid:true,premium:true,userId:'qa'},[],[],[],clubGuideQA)[0].text;
ok(clubGuideQA.guide_ids.includes('events')&&clubGuideQA.guide_ids.includes('assist-data')&&clubHelp.includes('inscripciones existentes'),'authorized club gets migration, scope and Assist guidance');
const spectatorGuideQA={};const spectatorHelp=usageHelpContent('Cómo transmitir los datos de inscritos de clubes afiliados',{},'es',{kind:'profile',type:'espectador',verified:false,paid:false,userId:'qa'},[],[],[],spectatorGuideQA)[0].text;
ok(!spectatorGuideQA.guide_ids.includes('profile-federation')&&!spectatorGuideQA.guide_ids.includes('assist-data')&&!spectatorGuideQA.guide_ids.includes('migrations-import')&&!spectatorHelp.includes('Inscripciones recibidas'),'spectator does not get institution-private instructions');


for(const [question,expected] of [
 ['No me deja cambiar la tarifa del alumno','tariff-change'],
 ['Tengo dos hijos y quiero inscribirlos','students'],
 ['Como registro un pago parcial de una cuota','payment-record'],
 ['Varios coordinadores en el mismo equipo','team'],
 ['El alumno entrena por la mañana y por la tarde en dos grupos','groups'],
 ['Quiero recuperar un documento archivado','documents'],
 ['Foto de perfil y banner en mi album','social-media'],
 ['No puedo crear una sesoin','sessions'],
 ['Que diferencia hay entre Assist y Migrations','assist-data']
]){const meta={};usageHelpContent(question,{},'es',{...club,verified:true},[],[],[],meta);ok(meta.guide_ids.includes(expected),'natural wording retrieves '+expected+': '+question);}
for(const q of ['No me deja guardar la cuota','No puedo publicar','No funciona el chat','No llega la invitación'])ok(helpQuestionIntent(q)==='troubleshooting','diagnose rather than prescribe '+q);
for(const [q,intent] of [['Hola, me puedes explicar qué es una cuota','definition'],['Quería saber cómo crear una sesión','procedure'],['Me gustaría saber para qué sirve Assist','purpose'],['Explícame qué son los grupos','definition'],['Hola, no me deja publicar','troubleshooting']])ok(helpQuestionIntent(q)===intent,'natural introductory wording: '+q);
const enriched=usageHelpContent('No puedo guardar una sesión',{},'es',club,[])[0].text;ok(enriched.includes('troubleshooting')&&enriched.includes('prerequisites'),'diagnosis receives source-backed prerequisites and checks');
const fin=master.articles.find(x=>x.guide_id==='finance'),validate=master.articles.find(x=>x.guide_id==='payment-validate'),auto=master.articles.find(x=>x.guide_id==='automation-prepare');
ok(fin.steps.some(x=>x.includes('+ Registrar')&&x.includes('Cobro puntual')&&x.includes('Cargo a socio')&&x.includes('Conciliar pagos')&&x.includes('Recibos y facturas')&&x.includes('Gastos y presupuesto')),'current finance access guidance');
ok(validate.steps.some(x=>x.includes('no se conecta al banco'))&&validate.steps.some(x=>x.includes('no está certificada en producción'))&&validate.sources.some(x=>x.path.endsWith('/manual-reconciliation.js')),'manual reconciliation conditional, reviewed source and no implied bank connection');
ok(auto.steps.some(x=>x.includes('Nueva cuota recurrente'))&&auto.steps.some(x=>x.includes('no ejecuta cobros')),'recurring charge guidance, never imply debit');
const finMeta={};usageHelpContent('Conciliar pagos y verificar referencia bancaria de transferencia',{},'es',club,[],[],[],finMeta);
ok(finMeta.guide_ids.includes('payment-validate'),'manual reconciliation retrieval');
// Each new specialized article must be retrievable as an actual source, not merely echoed as the query.
const newCases=supplements.articles.filter(a=>a.id.startsWith('supplement-20232-'));
ok(newCases.length===28,'28 new reviewed cases, preserving all 45 previous cases');
for(const a of newCases){
 const type=a.guide_id==='profile-federation'?'federacion':a.guide_id==='profile-brand'?'marca':a.guide_id==='profile-public'?'competidor':null;
 const cx=type?{kind:'profile',type,verified:true,paid:true,premium:true,userId:'qa'}:{...club,verified:true};
 const body=usageHelpContent(a.title,{},'es',cx,[],[],[])[0].text;
 const actual=JSON.parse(body.split('Guías publicadas: ')[1].split('\nHilo reciente')[0]);
 ok(actual.some(row=>row.title===a.title),'new case actual source: '+a.title);
}
const hqCases=supplements.articles.filter(a=>a.id.startsWith('hq-20233-'));
ok(hqCases.length===9,'nine reviewed HQ cases');
ok(new Set(supplements.articles.map(a=>a.id)).size===supplements.articles.length,'all specialized case IDs unique');
for(const a of hqCases){
 const text=usageHelpContent(a.title,{},'es',{...club,verified:true},[],[],[])[0].text;
 const actual=JSON.parse(text.split('Guías publicadas: ')[1].split('\nHilo reciente')[0]);
 if(helpAudienceAllowed(ids.get(a.guide_id),club))ok(actual.some(row=>row.title===a.title),'HQ case actual source: '+a.title);
}
for(const [query,id] of [['Cómo preparar hoja de inscripción y firmar con el móvil','final-20235-enrollment'],['Subir archivos de carnets federativos desde Mi Club y vincularlos a mis alumnos','final-20235-federation-files'],['Tengo ficha deportiva de alumno sin cuenta vinculada, cómo publicar en Descubrir','final-20235-fighter-draft']]){
 const expected=supplements.articles.find(x=>x.id===id);
 const t=usageHelpContent(query,{},'es',{...club,verified:true},[],[],[])[0].text;
 const items=JSON.parse(t.split('Guías publicadas: ')[1].split('\nHilo reciente')[0]);
 ok(items.some(x=>x.title===expected.title),'actual specialized source '+id);
}
const reviewCases=supplements.articles.filter(a=>a.id.startsWith('review-20236-'));
ok(reviewCases.length===4,'four new review topics');
for(const a of reviewCases){
 const cx=a.guide_id==='member-profile'?contexts[4]:a.guide_id==='profile-public'?{kind:'profile',type:'competidor',verified:true,userId:'qa'}:club;
 const t=usageHelpContent(a.title,{},'es',cx,[],[],[])[0].text;
 const items=JSON.parse(t.split('Guías publicadas: ')[1].split('\nHilo reciente')[0]);
 ok(items.some(x=>x.title===a.title),'actual reviewed 20236 source '+a.id);
}
for(const [query,history,title] of [['Cómo creo una sesión',[], 'Sesiones y recurrencia'],['Y después',[{role:'user',content:'Cómo creo una sesión'}], 'Sesiones y recurrencia'],['Y después',[{role:'user',content:'Crear una clase personalizada sin grupo'},{role:'user',content:'Otra pregunta: cómo creo una sesión'}], 'Sesiones y recurrencia'],['Cómo creo una clase personalizada sin grupo y ejercicios',[], 'Clase personalizada: ejercicios, duración y rondas'],['Y después',[{role:'user',content:'Crear una clase personalizada sin grupo'}], 'Clase personalizada: ejercicios, duración y rondas']]){
 const t=usageHelpContent(query,{},'es',club,history,[],[])[0].text;const items=JSON.parse(t.split('Guías publicadas: ')[1].split('\nHilo reciente')[0]);ok(items.some(x=>x.title===title),'session advice stays exact to intent: '+title);
}
// A buyer inquiry and an order are different: the seller's real inbox is independent of payment activation.
const providerInquiryResponse=usageHelpContent('Cómo atender consultas de productos en Mi Showcase sin activar ventas',{},'es',{kind:'profile',type:'marca',verified:true,paid:true,premium:true,userId:'qa'},[],[])[0].text;
const providerInquirySources=JSON.parse(providerInquiryResponse.split('Guías publicadas: ')[1].split('\nHilo reciente')[0]);
ok(providerInquirySources.some(x=>x.steps?.some(t=>t.includes('Consultas de productos')&&t.includes('No requiere activar ventas ni Stripe')&&t.includes('DEMO no abren conversaciones reales'))),'actual inquiry guide retrieves verified seller workflow without claiming sale or demo chat');
// Combined 20250 regressions: preserve actual legacy transfer and retrieve scoped new review-only facts within the unchanged provider budget. No metadata-only success.
const fedReview={kind:'profile',type:'federacion',verified:true,paid:true,premium:true,userId:'qa'},organizerReview={kind:'profile',type:'profesional',verified:true,paid:true,premium:true,userId:'qa'};
const review50Cases=[['review-20250-federation-portrait',fedReview,'autorización escrita específica'],['review-20250-federation-annual-awards',fedReview,'pendiente'],['review-20250-mesa-rings-club',{...club,verified:true},'nunca se incorpora automáticamente'],['review-20250-mesa-rings-organizer',organizerReview,'nunca se incorpora automáticamente']];
const review50Source=(query,ctx)=>{const t=usageHelpContent(query,{},'es',ctx,[])[0].text,raw=t.split('Guías publicadas: ')[1].split('\nHilo reciente')[0];ok(raw.length<=7000,'unchanged provider source budget');return JSON.parse(raw);};
for(const [id,ctx,fact] of review50Cases){const topic=supplements.articles.find(x=>x.id===id);ok(Boolean(topic),'exact new source '+id);const response=review50Source(topic.title,ctx);ok(response.some(x=>x.title===topic.title&&x.steps.some(step=>step.toLowerCase().includes(fact))),'actual specialized source with scope fact '+id);for(const denied of [{kind:'public'},{kind:'profile',type:'espectador',verified:false,paid:false,userId:'qa'},{kind:'club',role:'alumno',paid:false,userId:'qa'}])ok(!review50Source(topic.title,denied).some(x=>x.title===topic.title),'no unauthorized source '+id);}
const oldTransfer=review50Source('Cómo consultar inscripciones recibidas de los clubes afiliados en mi federación',fedReview);ok(oldTransfer.some(x=>x.steps?.some(t=>t.includes('Inscripciones recibidas'))),'legacy transfer route actually present after specialized additions');
// Real bounded text, not metadata-only: contextual 20251 UI routes under exact audience.
const privacyQ='Dónde consultar privacidad del carnet privado del club';
const holderText=usageHelpContent(privacyQ,{},'es',{kind:'club',type:'club',role:'alumno',userId:'qa'},[],[],[],{})[0].text;
ok(holderText.includes('junto a los carnets')&&holderText.includes('mediante confirmación explícita'),'holder privacy actual guide matches new placement');
const deskQ='Cómo abrir mesa del evento o cronómetro de asaltos';
for(const audience of [{kind:'club',type:'club',role:'direccion',paid:true,premium:true,userId:'qa'},{kind:'profile',type:'profesional',verified:true,paid:true,premium:true,userId:'qa'}]){
 const text=usageHelpContent(deskQ,{},'es',audience,[],[],[],{})[0].text;
 ok(text.includes('Cronómetro de asaltos para preparar un tiempo local')&&text.includes('solo si la Mesa profesional está habilitada y tienes permiso para ese evento')&&text.includes('no valida un historial deportivo'),'actual bounded guidance distinguishes local timer from contextual event desk');
 ok(text.includes('evento autorizado → combate → Abrir cronómetro')&&text.includes('doble campana')&&text.includes('no guarda el resultado oficial ni incluye series de entrenamiento'),'actual bounded competition-specific guidance, never official result or fitness controls');
}
for(const audience of [{kind:'profile',type:'espectador',userId:'qa'},{kind:'club',role:'monitor',userId:'qa'},{kind:'public'}]){
 const text=usageHelpContent(deskQ,{},'es',audience,[],[],[],{})[0].text;
 ok(!text.includes('solo si la Mesa profesional está habilitada y tienes permiso para ese evento'),'private desk context not offered to read-only/unauthorized audience');
 ok(!text.includes('evento autorizado → combate → Abrir cronómetro')&&!text.includes('doble campana'),'competition-specific management route withheld from unauthorized audience');
}
const stranger=usageHelpContent(privacyQ,{},'es',{kind:'profile',type:'espectador',userId:'qa'},[],[],[],{})[0].text;ok(!stranger.includes('el alumno titular abre Privacidad del carnet del club junto a los carnets')&&!stranger.includes('Mis carnets: privacidad del carnet privado del club y familiar seleccionado'),'member-private scoped route not retrieved for spectator; general conditional education may remain');
const familyRequestQ='Cómo añadir menor sin grupo ni disciplina';
const familyRequest=usageHelpContent(familyRequestQ,{},'es',{kind:'club',type:'club',role:'familia',userId:'qa'},[],[],[],{})[0].text;
ok(familyRequest.includes('Solicitudes → Añadir menor')&&familyRequest.includes('puedes dejar disciplina, grupo y tarifa pendientes de asignación')&&familyRequest.includes('no crea una ficha pública ni una inscripción activa automáticamente'),'actual family request guidance matches nullable contract, no implicit membership');
const familyOutsider=usageHelpContent(familyRequestQ,{},'es',{kind:'profile',type:'espectador',userId:'qa'},[],[],[],{})[0].text;
ok(!familyOutsider.includes('puedes dejar disciplina, grupo y tarifa pendientes de asignación'),'spectator does not receive private family request path');
const ageQ='Cómo acreditar mayoría de edad para mi ficha deportiva';
for(const audience of [{kind:'club',type:'club',role:'direccion',paid:true,premium:true,userId:'qa'},{kind:'club',type:'club',role:'alumno',userId:'qa'}]){const text=usageHelpContent(ageQ,{},'es',audience,[],[],[],{})[0].text;ok(text.includes('Autorizaciones deportivas y acreditación de edad')&&text.includes('La fecha anotada o la inscripción por sí solas no acreditan la edad')&&text.includes('Solo el alumno adulto titular vinculado'),'real bounded age path without duplicate signature or inference');}
const familyAge=usageHelpContent(ageQ,{},'es',{kind:'club',type:'club',role:'familia',userId:'qa'},[],[],[],{})[0].text;ok(!familyAge.includes('Autorizaciones deportivas y acreditación de edad')||familyAge.includes('no se realiza desde Familia'),'family gets conditional education, never own age evidence action');
for(const audience of [{kind:'club',type:'club',role:'monitor',userId:'qa'},{kind:'profile',type:'espectador',userId:'qa'},{kind:'public'}])ok(!usageHelpContent(ageQ,{},'es',audience,[],[],[],{})[0].text.includes('Autorizaciones deportivas y acreditación de edad'),'no holder route for unrelated audience');
const qaClub53={kind:'club',type:'club',role:'direccion',paid:true,premium:true,userId:'qa'},qaCompetitor53={kind:'profile',type:'competidor',verified:true,paid:true,premium:true,userId:'qa'};
for(const [q,a,need] of [['Mi alimentación y nutrición del Competidor adulto',qaCompetitor53,'se confirma la elegibilidad'],['Alta directa de alumno y preinscripción',qaClub53,'personal autorizado puede dejar el correo'],['Cargo a socio frente a cobro puntual externo',qaClub53,'importes contradictorios'],['Alumno comunica el pago y club confirma',qaClub53,'exentas, anuladas o canceladas'],['Dónde compro o pregunto producto Showcase',{kind:'public'},'ficha pública actual'],['Invitación de equipo y seguimiento de entrega',qaClub53,'Si ha caducado o no se puede comprobar la fecha, no se envía']])ok(usageHelpContent(q,{},'es',a,[],[],[],{})[0].text.includes(need),'actual bounded 20253 corrected guidance '+q);
for(const a of [{kind:'public'},{kind:'profile',type:'espectador',userId:'qa'},{kind:'club',type:'club',role:'monitor',userId:'qa'},{kind:'club',type:'club',role:'familia',userId:'qa'}]){ok(!usageHelpContent('Cargo a socio frente a cobro puntual externo',{},'es',a,[],[],[],{})[0].text.includes('El gestor selecciona la persona exacta del propio club'),'no management suggestion for other roles');ok(!usageHelpContent('Invitación de equipo y seguimiento de entrega',{},'es',a,[],[],[],{})[0].text.includes('El responsable autorizado revisa el estado y, si procede, prepara una nueva invitación'),'no invitation management for other roles');}
for(const [query,audience,expected] of [['Cómo comprobar invitación y cuenta vinculada',qaClub53,'falta el historial completo'],['Horarios, sesiones y check-in',{kind:'club',type:'club',role:'alumno',userId:'qa'},'grupos autorizados del alumno seleccionado'],['Sesiones, clases y recurrencia',qaClub53,'calendario horario de Madrid']]){const result=usageHelpContent(query,{},'es',audience,[],[],[],{})[0].text;ok(result.includes(expected),'actual 20253 V2 bounded route '+query);}
for(const audience of [{kind:'public'},{kind:'profile',type:'espectador',userId:'qa'}]){ok(!usageHelpContent('Cómo comprobar invitación y cuenta vinculada',{},'es',audience,[],[],[],{})[0].text.includes('falta el historial completo'),'private invitation state not returned to outside audience');ok(!usageHelpContent('Horarios, sesiones y check-in',{},'es',audience,[],[],[],{})[0].text.includes('grupos autorizados del alumno seleccionado'),'private pupil schedule not offered to outside audience');}
const elapsedGuide=usageHelpContent('Horarios, sesiones y check-in',{},'es',{kind:'club',type:'club',role:'alumno',userId:'qa'},[],[],[],{})[0].text;ok(elapsedGuide.includes('pendiente de cierre')&&elapsedGuide.split('Guías publicadas: ')[1].split('\nHilo reciente')[0].length<=7000,'elapsed is not completion, private scoped guidance remains bounded');
// The six additional Arena cases must be actually retrieved in their relevant
// contexts; merely listing guide IDs is not enough. Review-only instructions never
// confer access or label a win as a medal. The provider budget remains unchanged.
const arenaCases=[
 ['KOMBAX Arena · Resultados: cartelera y resultados públicos',{kind:'public'},/Realtime requiere activación del servicio/],
 ['Medallero privado del organizador',{kind:'profile',type:'profesional',verified:true,paid:true,userId:'qa'},/disponible solo con activación real/],
 ['Medallero privado del club',{kind:'club',type:'club',role:'direccion',verified:true,paid:true,userId:'qa'},/una victoria no es una medalla/],
 ['Medallero privado federativo y consulta afiliada',{kind:'profile',type:'federacion',verified:true,paid:true,userId:'qa'},/solo si el servidor lo activa/],
 ['Foto de participante en Arena privada del club',{kind:'club',type:'club',role:'direccion',paid:true,userId:'qa'},/Solo Dirección o Secretaría/],
 ['Autorizar o retirar mi foto en Arena privada',{kind:'club',type:'club',role:'alumno',userId:'qa'},/disponible solo si el servidor autoriza/]
];
for(const [query,audience,condition] of arenaCases){const entries=review50Source(query,audience);const exact=entries.find(x=>x.title===query);ok(exact&&condition.test(JSON.stringify(exact)),'actual scoped Arena review answer '+query);}
for(const [query] of arenaCases.slice(1))for(const audience of [{kind:'public'},{kind:'profile',type:'espectador',verified:false,paid:false,userId:'qa'}])ok(!review50Source(query,audience).some(x=>x.title===query),'private Arena topic not offered to visitor/spectator '+query);
ok(!review50Source(arenaCases[4][0],{kind:'club',type:'club',role:'alumno',paid:true,userId:'qa'}).some(x=>x.title===arenaCases[4][0]),'member receives own choice guide, not staff portrait guide');
const holderArena=review50Source(arenaCases[5][0],arenaCases[5][1]).find(x=>x.title===arenaCases[5][0]);ok(holderArena.steps.join(' ').includes('Pulsa Subir')&&holderArena.checks.join(' ').includes('no se copia de la ficha deportiva'),'Arena holder guide describes new independent upload, not prior photo reuse');
const staffArena=review50Source(arenaCases[4][0],arenaCases[4][1]).find(x=>x.title===arenaCases[4][0]);ok(staffArena.steps.join(' ').includes('foto temporal')&&staffArena.checks.join(' ').includes('No se reutiliza el origen deportivo'),'Arena staff guide explains independent source and private scope');
for(const [query,audience,condition] of [['Arena privada: proyección sin datos personales',{kind:'club',type:'club',role:'direccion',paid:true,userId:'qa'},/vista separada y anónima|proyección anónima/is],['Inscripción y publicación expresa de un participante en Events',{kind:'profile',type:'profesional',verified:true,paid:true,userId:'qa'},/no publica automáticamente|autorización expresa/is],['Portada y álbum oficial del evento',{kind:'profile',type:'profesional',verified:true,paid:true,userId:'qa'},/30 fotos|30 fotografías/is],['Portada y galería privadas del evento interno del club',{kind:'club',type:'club',role:'direccion',paid:true,userId:'qa'},/solo material|personas identificables/is]]){const exact=review50Source(query,audience).find(x=>x.title===query);ok(exact&&condition.test(JSON.stringify(exact)),'actual 20256 scoped guide '+query);}
for(const query of ['Arena privada: proyección sin datos personales','Portada y galería privadas del evento interno del club'])ok(!review50Source(query,{kind:'public'}).some(x=>x.title===query),'private guide not offered to visitor '+query);
console.log('PASS '+n+' master knowledge checks: sources, freshness, 189 topics, six audience layers, Owner isolation, retrieval and bounded context');

const timerMeta={};const timerGuide=usageHelpContent('Dónde abro cronómetro Tabata gratuito',{},'es',{kind:'public'},[],[],[],timerMeta)[0].text;ok(timerMeta.guide_ids.includes('training-timer-free')&&timerGuide.includes('Temporizador gratuito'),'public timer guide without login');
