// Deterministic read-only navigation guidance. It neither grants capabilities nor invokes a route, provider or mutation.
import {assistCredentialScope} from './assist-credential-workflows.js';
import {releaseReady} from './release-readiness.js';
import {contextRouteCopy} from '../i18n/assist-context-route-copy.js';
const normalize=v=>String(v||'').normalize('NFD').replace(/([a-z])\p{M}+/giu,'$1').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s:]/gu,' ').replace(/\s+/g,' ').trim();
const has=(q,re)=>re.test(q);
const location=/^(?:(?:donde|en que (?:pantalla|apartado)|como|on|com|where|how|ou|comment|wo|wie|dove|come|onde|saan|paano)\b|ที่ไหน|อย่างไร|ฉันจะ)/u;
const excluded=/\b(?:y luego|despues|tambien|and then|as well|no quiero|no hagas|no publiques|no apruebes|nunca|con ia|with ai|do not|never|y (?:crea|registra|envia|anula|borra|elimina|compra)\b)\b/u;
const mutationObject=/\b(?:analiz\w*|interpret\w*|resum\w*|calcula\w*|compara\w*|analy[sz]\w*|summari[sz]\w*)\b/u;
const publish=/\b(?:public\w*|publish\w*|post\w*|publier|veroffentlich\w*|pubblic\w*|vendre|vender|ilathala|maglathala)\b|เผยแพร่/u;
const card=/\b(?:carnet\w*|carne\w*|card\w*|carte\w*|ausweis\w*|tessera\w*|cartao|kard)\b|บัตร/u;
const child=/\b(?:hij\w*|fill\w*|child\w*|enfant\w*|kind\w*|figli\w*|filh\w*|menor\w*|anak)\b|บุตร/u;
const registration=/\b(?:inscripci\w*|matricul\w*|inscripcio|enrollment|registration|inscription|anmeldung|iscrizione|inscricao|rehistro|pagpaparehistro)\b|การสมัคร/u;
const sign=/\b(?:firm\w*|sign\w*|unterschreib\w*|assina\w*|pumirma|lagda)\b|ลงนาม/u;
const food=/\b(?:alimentaci\w*|alimentacio|nutrici\w*|nutricio|nutrition|ernahrung|alimentazione|nutrizione|alimentacao|nutricao|pagkain|nutrisyon)\b|โภชนาการ/u;
const weight=/\b(?:peso|pes|weight|poids|gewicht|peso corporal|timbang)\b|น้ำหนัก/u;
const preparation=/\b(?:preparaci\w*|preparacio|preparation|vorbereitung|preparazione|preparacao|paghahanda)\b|การเตรียมตัว/u;
const accreditation=/\b(?:acreditaci\w*|acreditacio|accredit\w*|credential\w*|akkredit\w*|berechtigung\w*|accreditamento|credencial\w*|akreditasyon)\b|การรับรอง/u;
const event=/\b(?:evento\w*|event\w*|evenement\w*|veranstaltung\w*|competici\w*|participant\w*|partecipant\w*|teilnehmer\w*|kalahok)\b|ผู้เข้าร่วม|กิจกรรม/u;
const product=/\b(?:producto\w*|product\w*|produit\w*|produkt\w*|prodotto\w*|produto\w*|showcase|produkto)\b|สินค้า/u;
const license=/\b(?:licenci\w*|licens\w*|licence\w*|lizenz\w*|lisensya)\b|ใบอนุญาต/u;
const issuer=/\b(?:emit\w*|exped\w*|aproba\w*|revis\w*|issue\w*|approv\w*|delivr\w*|ausstell\w*|rilasci\w*|mag isyu|pag isyu)\b|ออกใบ/u;
const fees=/\b(?:tasa\w*|cuota\w*|pago\w*|fee\w*|payment\w*|cotisation\w*|gebuhr\w*)\b/u;
const buyer=/\b(?:comprador\w*|cliente\w*|buyer\w*|customer\w*|acheteur\w*|kunde\w*|acquirent\w*|mamimili)\b|ผู้ซื้อ/u;
const orders=/\b(?:pedido\w*|comanda\w*|order\w*|commande\w*|bestellung\w*|ordine|ordini|consulta\w*|inquir\w*|demande\w*|anfragen|order|tanong)\b|คำสั่งซื้อ|สอบถาม/u;
const buyerSelf=/\b(?:como comprador\w*|as (?:a )?buyer|en tant qu acheteur|als kaufer|come acquirente|como cliente|aking mga binili)\b/u;
const sellerRelation=/\b(?:de (?:los |las )?(?:comprador\w*|cliente\w*)|from (?:buyers?|customers?)|des? (?:acheteurs?|clients?)|von (?:kaufern?|kunden)|dei (?:clienti|acquirenti)|dos (?:compradores|clientes)|ng mamimili|como vendedor|as (?:a )?seller|pedido\w* recibido\w*|incoming orders)\b|คำสั่งซื้อที่ได้รับ|จากผู้ซื้อ/u;
const video=/\b(?:video\w*|clip\w*|multimedia|content|contenido|contingut|contenu|inhalt|nilalaman)\b|วิดีโอ/u;
const profile=/\b(?:perfil public\w*|public profile|profil public|offentlich\w* profil|profilo pubblico|perfil publico|pampublikong profile)\b|โปรไฟล์สาธารณะ/u;
const charge=/\b(?:cargo puntual|cobr\w* puntual|one off charge|one time charge|factur\w* ponctuel\w*|einmalig\w* gebuhr|addebito singolo|cobranca pontual)\b/u;
const reconcile=/\b(?:concili\w*|reconcil\w*|rapproch\w*|abgleich\w*|abstimm\w*)\b/u;
const financeRoles=new Set(['direccion','coordinacion','secretaria','economia']);
const portalRoles=new Set(['alumno','familia']);
export function contextualRouteGuide(text,ctx,{ready=releaseReady,fileSelected=false,clubRoutes=[]}={}){
 const q=normalize(text);if(!q||q.length>1500||fileSelected||!has(q,location)||has(q,excluded)||has(q,mutationObject))return null;
 const s=assistCredentialScope(ctx);if(!s)return null;
 const club=s.type==='club',r=s.role,modules=new Set(s.modules||[]),verified=ctx.workspace?.verified===true,route=id=>Array.isArray(clubRoutes)&&clubRoutes.includes(id),allow=(ok,key)=>ok?key:'permission';
 if(!club&&s.type==='federacion'&&has(q,license)&&has(q,issuer)&&!has(q,fees))return allow(verified&&modules.has('licenses'),'federationLicense');
 if(!club&&s.type==='marca'&&has(q,product)&&has(q,publish)&&!has(q,profile))return allow(verified&&(modules.has('brand_catalog')||modules.has('seller_center'))&&modules.has('showcase'),'sellerPublish');
 if(!club&&s.type==='marca'&&has(q,orders)&&(has(q,buyer)||has(q,sellerRelation))&&has(q,sellerRelation)&&!has(q,buyerSelf))return allow(verified&&(modules.has('brand_orders')||modules.has('seller_center'))&&modules.has('showcase'),'sellerOrders');
 if(!club&&s.type==='media'&&has(q,video)&&has(q,publish))return allow(verified&&modules.has('content_center')&&modules.has('social'),'mediaVideo');
 if(!club&&s.type==='media'&&has(q,profile))return allow(modules.has('content_center')||modules.has('social'),'mediaProfile');
 if(has(q,accreditation)&&has(q,event)&&!has(q,/\b(?:acreditacion profesional|professional credential)\b/)&&!has(q,/\b(?:qr|camara|camera|ticket\w*|entrada\w*|seal|sello)\b/)){
  const organizer=club?['direccion','coordinacion','secretaria'].includes(r)&&route('my-events'):verified&&modules.has('organizer_events');
  return !organizer?'permission':ready('eventFederationCredentialManual20239')?'eventAccreditation':'eventAccreditationOff';
 }
 // Independent adult-age evidence is guidance only; the actual account grant and document are verified by the existing holder flow.
 const sportAge=/\b(?:mayoria de edad|acreditar (?:la )?edad|acreditacion de edad|adult age|proof of age|age evidence|majorite|preuve d age|volljahrigkeit|altersnachweis|maggiore eta|prova dell eta|maioridade|comprovacao de idade|patunay ng edad)\b|อายุบรรลุนิติภาวะ|หลักฐานอายุ/u;
 const sportsRecord=/\b(?:ficha deportiva|registro deportivo|sports record|sport record|sports profile|fiche sportive|sportprofil|sportakte|scheda sportiva|ficha desportiva|talaang pampalakasan)\b|ประวัติกีฬา/u;
 if(club&&has(q,sportAge)&&has(q,sportsRecord)){
  const ageReady=ready('clubFighterDelegationWithdrawals20220')&&(ready('memberSportAgeEvidence20237')||ready('memberSportDocumentAge20237'));
  if(r==='alumno')return ageReady?'sportAgeHolder':'sportAgeOff';
  if(['direccion','secretaria'].includes(r))return ageReady&&ready('memberSportRecord20237')&&ready('memberSportPublication20237')?'sportAgeHolder':'sportAgeOff';
  return 'permission';
 }
 if(club&&r==='familia'&&has(q,registration)&&has(q,sign))return 'familySign';
 if(club&&r==='familia'&&has(q,card)&&has(q,child))return ready('privateClubCards')?'familyChildCard':'familyChildCardOff';
 if(club&&has(q,charge)&&has(q,reconcile))return allow(financeRoles.has(r)&&route('finance'),'financeBoth');
 if(club&&r==='monitor'&&has(q,/\b(?:factura\w*|invoice\w*|rechnung\w*|facture\w*|fattura\w*)\b/)&&has(q,issuer))return 'monitorFinance';
 const personalNutrition=club&&r==='alumno'||!club&&s.type==='competidor';
 if(personalNutrition&&(has(q,food)||has(q,weight))){const age=ctx.session?.birth_date_age;const eligibleAge=!Number.isInteger(age)||age>=18;const active=eligibleAge&&ready('nutrition20236')&&(club?route('nutrition'):modules.has('nutrition'));return has(q,preparation)&&!club&&modules.has('preparation')?(active?'nutritionBoth':'nutritionBothOff'):active?'nutrition':'nutritionOff';}
 // A personal diary is not a family/staff/brand/spectator capability. Do not
 // obstruct separately scoped coach-report questions or claim account eligibility.
 const ownNutrition=/\b(?:mi|mis|meu|minha|my|mon|ma|mein\w*|mio|mia|aking)\b|ของฉัน/u;
 if(!personalNutrition&&(has(q,food)||has(q,weight))&&has(q,ownNutrition))return 'permission';
 if(!club&&s.type==='competidor'&&has(q,preparation))return allow(modules.has('preparation'),'preparation');
 return null;
}
export function contextualRouteAnswer(key,locale='es'){return key?contextRouteCopy(key,locale):'';}
