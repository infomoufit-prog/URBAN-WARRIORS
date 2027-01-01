import A from 'node:assert/strict';
import {contextualRouteGuide as guide,contextualRouteAnswer as answer} from '../web/js/core/assist-context-route-guide.js';
import {contextRouteLocales,contextRouteKeys,contextRouteSourceCopy,contextRouteSourceKeys} from '../web/js/i18n/assist-context-route-copy.js';
import {timerGuideRequest as timer} from '../web/js/core/round-timer.js';
const u=n=>'73000000-0000-4000-8000-'+String(n).padStart(12,'0'),actor=u(1),club=u(2),profile=u(3);let checks=0;
const eq=(a,b)=>{A.deepEqual(a,b);checks++};const ok=a=>{A.ok(a);checks++};
const p=(type,modules=[],verified=true)=>({session:{id:actor,scope:'kombax',rol:'kombax'},workspace:{profileId:profile,type,verified,modules},tenantRef:'profile:'+profile});
const c=role=>({session:{id:actor,club_id:club,scope:'club',rol:role,active_club_role:role},tenantRef:'club:'+club});
const off={ready:()=>false,clubRoutes:['finance','my-events','nutrition']},on={...off,ready:()=>true};
const cases=[
 ['Dónde emito una licencia federativa',p('federacion',['licenses']),'federationLicense','federationLicense'],
 ['Dónde emito una licencia federativa',p('federacion',[]),'permission','permission'],
 ['Dónde emito una licencia federativa',p('federacion',['licenses'],false),'permission','permission'],
 ['Dónde reviso una tasa federativa',p('federacion',['licenses']),null,null],
 ['Dónde publico un producto Showcase',p('marca',['seller_center','showcase']),'sellerPublish','sellerPublish'],
 ['Dónde publico un producto Showcase',p('marca',['showcase']),'permission','permission'],
 ['Dónde veo pedidos y consultas de compradores',p('marca',['brand_orders','showcase']),'sellerOrders','sellerOrders'],
 ['Dónde veo mis compras',p('marca',['showcase']),null,null],
 ['Dónde veo mis pedidos como comprador',p('marca',['showcase','seller_center']),null,null],
 ['Dónde veo consultas como vendedor',p('marca',['showcase','seller_center']),'sellerOrders','sellerOrders'],
 ['Dónde registro una acreditación profesional de un participante',p('profesional',['events','organizer_events']),null,null],
 ['Dónde publico un vídeo',p('media',['content_center','social']),'mediaVideo','mediaVideo'],
 ['Dónde creo mi perfil público',p('media',['content_center']),'mediaProfile','mediaProfile'],
 ['Dónde publico un vídeo',p('media',['social']),'permission','permission'],
 ['Dónde registro una acreditación de un participante',p('profesional',['events','organizer_events']),'eventAccreditationOff','eventAccreditation'],
 ['Dónde registro una acreditación de un participante',p('profesional',['events']),'permission','permission'],
 ['Dónde registro una acreditación de un participante',c('direccion'),'eventAccreditationOff','eventAccreditation'],
 ['Dónde registro una acreditación de un participante',c('monitor'),'permission','permission'],
 ['Dónde verifico QR de la acreditación de un participante',p('profesional',['organizer_events']),null,null],
 ['Dónde firmo una inscripción de mis hijos',c('familia'),'familySign','familySign'],
 ['Dónde veo el carnet de cada hijo',c('familia'),'familyChildCardOff','familyChildCard'],
 ['Dónde veo el carnet de cada hijo',c('alumno'),null,null],
 ...['alumno','direccion','secretaria'].map(role=>['Cómo acreditar mayoría de edad para mi ficha deportiva',c(role),'sportAgeOff','sportAgeHolder']),
 ...['familia','monitor','coordinacion'].map(role=>['Cómo acreditar mayoría de edad para mi ficha deportiva',c(role),'permission','permission']),
 ['Cómo acreditar mayoría de edad para mi ficha deportiva',p('espectador',['events']),null,null],
 ['Cómo acreditar mayoría de edad para mi ficha deportiva',{...c('alumno'),tenantRef:'club:'+u(8)},null,null],
 ['Cómo acreditar mayoría de edad para mi ficha deportiva y luego publica',c('alumno'),null,null],
 ['Dónde creo un cargo puntual y concilio un pago',c('direccion'),'financeBoth','financeBoth'],
 ['Dónde creo un cargo puntual y concilio un pago',c('monitor'),'permission','permission'],
 ['Dónde creo un cargo puntual',c('direccion'),null,null],
 ['Dónde concilio un pago',c('direccion'),null,null],
 ['Dónde emito una factura del club',c('monitor'),'monitorFinance','monitorFinance'],
 ['Dónde está mi alimentación',p('competidor',['nutrition','preparation']),'nutritionOff','nutrition'],
 ['Dónde está mi alimentación y mi preparación',p('competidor',['nutrition','preparation']),'nutritionBothOff','nutritionBoth'],
 ['Dónde está mi preparación',p('competidor',['preparation']),'preparation','preparation'],
 ['Dónde anoto mi peso',c('alumno'),'nutritionOff','nutrition'],
 ['Dónde anoto mi peso',c('familia'),'permission','permission'],
 ['Dónde está mi alimentación',p('espectador',['nutrition']),'permission','permission'],
 ['Dónde está mi alimentación',c('monitor'),'permission','permission'],
 ['Dónde anoto mi peso',{...c('alumno'),session:{...c('alumno').session,birth_date_age:17}},'nutritionOff','nutritionOff'],
 ['Dónde está mi alimentación',p('competidor',['preparation']),'nutritionOff','nutritionOff'],
 ['Cómo publico mi ficha deportiva',p('competidor',['sport_card']),null,null],
 ['Cómo compro un producto Showcase',p('espectador',['showcase']),null,null],
 ['Publica un producto',p('marca',['showcase','seller_center']),null,null],
 ['Cómo publico un producto y luego registra un cobro',p('marca',['showcase','seller_center']),null,null],
 ['Dónde publico un producto y crea un cobro',p('marca',['showcase','seller_center']),null,null],
 ['Cómo analizo mi alimentación con IA',p('competidor',['nutrition']),null,null],
 ['Dónde creo un cargo puntual y concilio un pago con IA',c('direccion'),null,null],
 ['Dónde firmo una inscripción de mis hijos',{...c('familia'),tenantRef:'club:'+u(8)},null,null],
 ['Dónde firmo una inscripción de mis hijos',{...c('familia'),session:{id:'qa-invalid',club_id:club,scope:'club',rol:'familia'}},null,null]
];
for(const [q,ctx,a,b] of cases){eq(guide(q,ctx,off),a);eq(guide(q,ctx,on),b);eq(guide(q,ctx,{...on,fileSelected:true}),null)}
eq(guide('Dónde creo un cargo puntual y concilio un pago',c('direccion'),{...on,clubRoutes:[]}), 'permission');
eq(guide('Dónde anoto mi peso',c('alumno'),{...on,clubRoutes:[]}), 'nutritionOff');
eq(guide('Cómo acreditar mayoría de edad para mi ficha deportiva',c('alumno'),{...on,ready:k=>k==='memberSportDocumentAge20237'}),'sportAgeOff');
eq(guide('Cómo acreditar mayoría de edad para mi ficha deportiva',c('alumno'),{...on,ready:k=>['memberSportDocumentAge20237','clubFighterDelegationWithdrawals20220'].includes(k)}),'sportAgeHolder');
ok(answer('sportAgeHolder','es').includes('Si está disponible y tu identidad tiene permiso:')&&answer('sportAgeHolder','es').includes('La fecha anotada o la inscripción por sí solas no acreditan la edad.'));
ok(!answer('sportAgeOff','es').includes('Acreditación deportiva independiente'));ok(answer('nutrition','es').includes('Esta guía no verifica que tengas permiso'));ok(answer('nutritionBoth','es').includes('al abrirlo'));
for(const [locale,q] of [['es','Dónde publico un producto Showcase'],['en','Where do I publish a product Showcase'],['fr','Où publier un produit Showcase'],['de','Wo veröffentliche ich ein Produkt Showcase'],['it','Dove pubblico un prodotto Showcase'],['pt','Onde publico um produto Showcase'],['fil','Saan ilathala ang produkto Showcase'],['th','อย่างไรเผยแพร่สินค้า Showcase'],['ca','On publico un producte Showcase']]){eq(guide(q,p('marca',['showcase','seller_center']),on),'sellerPublish');ok(answer('sellerPublish',locale).length>40)}
for(const locale of ['es','en','fr','de','it','pt','fil','th']){ok(contextRouteLocales.includes(locale));for(const key of contextRouteKeys)ok(answer(key,locale).length>30);for(const source of contextRouteSourceKeys){const text=contextRouteSourceCopy(source,locale);ok(text.length>30);if(locale!=='es')ok(text!==source)}}
for(const q of ['Abre temporizador 5 asaltos de 3 minutos y descanso 1:30','Abre temporizador 5 asaltos de 3 minutos con descanso de 90 segundos','Temporizador 5 asaltos de 3 minutos y 1:30 de descanso','Abre temporizador 5×3/1:30','Abre temporizador 5 asaltos trabajo 3 min descanso 90 s','Abre temporizador 5 asaltos 3 minutos trabajo 90 segundos descanso','Abre timer 5 rounds work 3 minutes rest 90 seconds'])eq(timer(q).config,{rounds:5,work:180,rest:90});
for(const q of ['Temporizador 5 asaltos de 3 minutos 4 minutos trabajo y descanso 1:30','Abre temporizador 5 asaltos trabajo 3 min trabajo 4 min descanso 90 s','Temporizador 5 asaltos de 3 y descanso 1:30','Temporizador 5 asaltos de 3 minutos descanso 9999 segundos']){eq(timer(q).config,null);eq(timer(q).needsValues,true)}
for(const q of ['Crea una clase con temporizador 5x3/1:30','Abre temporizador y luego publica resultados','Abre temporizador y registra un cobro'])eq(timer(q),null);
for(const file of ['js/core/assist-context-route-guide.js','js/i18n/assist-context-route-copy.js','js/core/round-timer.js','js/ui/usage-help.js']){const fs=await import('node:fs');for(const prefix of ['dist','android/app/src/main/assets/www'])eq(fs.readFileSync(prefix+'/'+file,'utf8'),fs.readFileSync('web/'+file,'utf8'));}
console.log(`PASS ${checks} contextual navigation, exact scopes/gates, locale coverage and natural timer checks`);
