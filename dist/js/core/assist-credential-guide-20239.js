import {familyCardCopy} from '../i18n/family-card-copy.js';
import {assistCredentialScope} from './assist-credential-workflows.js';
import {releaseReady} from './release-readiness.js';
import {credentialGuideCopy} from '../i18n/assist-credential-guide-20239-copy.js';
const norm=text=>String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const matches=(q,re)=>re.test(q);
const clubStaff=['direccion','coordinacion','secretaria'];
const clubManagers=['direccion','coordinacion'];
const clubPortal=['alumno','familia'];
const hasModule=(s,m)=>s.modules.includes(m);
const flagSets={
 familyCard:['familyCard20249'],enrollment:[],sign:[],pending:['enrollmentPending20236'],
 photo:['privateClubCards','privateClubCardWithdrawals','privateClubCardPersistentPortrait','privateClubCardPhotoFlow20238'],
 clubSeal:['privateClubCards','privateClubCardWithdrawals','privateClubCardFederationSeal20238'],
 issuerSeal:['privateClubCardFederationSeal20238'],
 memberPrivate:['memberSportRecord20237'],
 memberPublic:['memberSportRecord20237','memberSportPublication20237'],
 personalCards:['memberSportRecordHolder20238'],
 personalSport:['memberSportRecordHolder20238'],
 eventVerify:['eventSportControl','eventFederationCredential20239'],
 eventManual:['eventFederationCredentialManual20239'],
 eventSeal:['privateClubCardFederationSeal20238','eventFederationCredential20239'],
 bout:['federationCompetitions','federationBoutValidation20239']
};
export function assistCredentialGuideIntent(text,ctx,{ready=releaseReady,fileSelected=false}={}){
 const q=norm(text),s=assistCredentialScope(ctx);
 if(!s||!q||q.length>1500||/\b(?:y luego|despues|tambien|and then|as well|do not|no quiero|no hagas|no publiques|no apruebes|nunca)\b/.test(q))return null;
 const club=s.type==='club',r=s.role,fed=s.type==='federacion'&&ctx.workspace?.verified===true&&hasModule(s,'licenses'),portal=club&&clubPortal.includes(r),manager=club&&clubManagers.includes(r),staff=club&&clubStaff.includes(r),memberManager=club&&['direccion','secretaria'].includes(r),self=!club||portal;
 // Preserve the existing authorized, conversational sheet-preparation adapter.
 if(/^(?:prepara\w*|crea\w*|genera\w*|prepare|create)\b/.test(q)&&/\b(?:hoja de inscripcion|enrollment sheet|registration sheet)\b/.test(q))return null;
 const card=/\b(?:carnet\w*|carne\w*|card\w*|credencial\w*|acreditacion\w*)\b/.test(q),federation=/\bfederativ\w*|federac\w*|federad\w*|federation|federal\b/.test(q),event=/\bevento\w*|competicion\w*|event\w*\b/.test(q),seal=/\bsello\w*|convalid\w*|seal\w*|recognition\b/.test(q),record=/\bficha\s+deportiva\b|\bfichas\s+deportivas\b|\bfitxa\s+esportiva\b|\bsports?\s+record\b/.test(q);
 const registration=/\binscripci\w*|matricul\w*|enrollment\b/.test(q);
 let id,allowed;
 if((federation||fed)&&/\b(?:combate\w*|resultado\w*|bout\w*|result\w*)\b/.test(q)&&/\b(?:valid\w*|convalid\w*|oficial\w*|official)\b/.test(q)){id='bout';allowed=fed;}
 else if(event&&federation&&seal&&/\breconoc\w*|convalid\w*|approve|aproba\w*|aprueb\w*|retira\w*|revoke\b/.test(q)){id='eventSeal';allowed=fed;}
 else if(event&&(federation||seal||/\blicencia\w*|license\w*|acreditacion\w*|credential\w*\b/.test(q))&&(/\bqr\b|verific\w*|forgot|olvid\w*|checkin|check-in\b/.test(q))){
 const direct=!club&&ctx.workspace?.verified===true&&['federacion','competidor','profesional'].includes(s.type)&&hasModule(s,'events');
 const manualRole=club&&clubStaff.includes(r)||direct;
 const explicitManual=/\bmanual\w*|codigo|code\b/.test(q),explicitQr=/\bqr\b|camara|camera|checkin|check-in/.test(q);
 const legacyReady=flagSets.eventVerify.every(ready);
 id=explicitManual||(!explicitQr&&!legacyReady)||(!legacyReady&&manualRole&&ready('eventFederationCredentialManual20239'))?'eventManual':'eventVerify';
 allowed=id==='eventManual'?manualRole:club&&['direccion','coordinacion','secretaria','monitor'].includes(r)||direct;
 }
 else if(/\b(?:carnet familiar|carne familiar|family card|carnet de familiar)\b/.test(q)){id='familyCard';allowed=club&&(manager||r==='familia');}
 else if(seal&&(federation||card)){id=club?'clubSeal':'issuerSeal';allowed=club?manager:fed;}
 else if(card&&(/\bfoto\w*|retrato\w*|portrait\w*|photo\w*\b/.test(q))&&(/\bclub\b|privad\w*/.test(q)||fileSelected&&manager&&!federation&&!/sport\s*id/.test(q))){id='photo';allowed=manager;}
 else if(record&&/\b(?:public\w*|descubrir|discover)\b/.test(q)&&/\balumn\w*|miembr\w*|member\w*|sin perfil\b/.test(q)){id='memberPublic';allowed=memberManager;}
 else if(record&&/\b(?:mi ficha|mis fichas|my sports record|my sport record)\b/.test(q)&&self){id='personalSport';allowed=self;}
 else if(record&&/\b(?:alumn\w*|miembr\w*|amateur|interna\w*|member\w*)\b|sin perfil/.test(q)){id='memberPrivate';allowed=memberManager;}
 else if(/\b(?:mis carnets|mis acreditaciones|my cards|my credentials|els meus carnets)\b/.test(q)){id='personalCards';allowed=self;}
 else if(registration&&/\b(?:pendiente de firma|sin firma|pending signature)\b/.test(q)){id='pending';allowed=staff;}
 else if(registration&&/\b(?:firmar|firma manuscrita|firma digital|signing|sign)\b/.test(q)){id='sign';allowed=staff||portal;}
 else if((registration&&/\b(?:filtro\w*|buscar|busca|nombre|grupo|apellidos|existente|duplicate|filter|search)\b/.test(q))||(/\b(?:alumn\w*|student\w*)\b/.test(q)&&/\b(?:buscar|busca|filtra\w*|filter|search)\b/.test(q)&&/\b(?:grupo|nombre|apellidos|group|name)\b/.test(q))){id='enrollment';allowed=staff;}
 else return null;
 const available=allowed===true&&flagSets[id].every(ready);
 return Object.freeze({id,available,permission:allowed===true,routeVariant:portal?'portal':club?'club':'account',spectator:s.type==='espectador',fileSelected:!!fileSelected,legacyAvailable:flagSets.eventVerify.every(ready),camera:available&&id==='eventVerify'&&ready('eventSportControlWithdrawals')&&ready('eventSportCamera20212')});
}
export function assistCredentialGuideAnswer(plan,locale='es'){
 if(!plan)return '';
 const copy=credentialGuideCopy(locale);let text;
 if(!plan.permission)text=copy.permission;
 else if(!plan.available)text=plan.id==='personalCards'?copy.cardsFallback:copy.off;
 else if(plan.id==='familyCard')text=familyCardCopy(plan.routeVariant==='portal'?'holderRoute':'managerRoute',locale);
 else if(plan.id==='personalCards')text=plan.routeVariant==='portal'?copy.personalCards:copy.accountCards;
 else if(plan.id==='personalSport')text=plan.routeVariant==='portal'?copy.personalSport:copy.accountSport;
 else text=copy[plan.id];
 if(plan.available&&plan.id==='eventVerify')text+=' '+(plan.camera?copy.camera:copy.manual);
 if(plan.available&&plan.id==='eventManual'&&!plan.legacyAvailable)text+=' '+copy.manualLegacyOff;
 if(plan.fileSelected)text+=' '+copy.file;
 return text+' '+copy.noWrite;
}
