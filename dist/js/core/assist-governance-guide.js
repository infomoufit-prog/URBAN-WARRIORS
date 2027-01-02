import {governanceRegistry as R} from './owner-assist-governance-registry.js';
import {governanceCopy as C,governanceIdentity as ID,governanceDomain as D,governanceLocalizedQuestions,governanceLocalizedOwnerQuestions} from '../i18n/owner-assist-governance-copy.js';
// Exact self-permission orientation, read only. No management, RPC, AI/provider, token or entitlement.
const normalize=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const intents=new Set([
 ...governanceLocalizedQuestions,
 'que permisos tengo','que permisos tiene mi cuenta','que funciones tiene mi identidad','como funcionan mis permisos','que permisos tiene mi identidad',
 'what permissions do i have','what access do i have','what permissions does my account have','what permissions does my identity have','how do my permissions work',
 'quels sont mes droits','quelles sont mes autorisations','quels droits ai je','quelles autorisations ai je',
 'que permissoes tenho','quais sao as minhas permissoes','quais permissoes tenho',
 'quali permessi ho','quali sono i miei permessi','quali permessi ha il mio account',
 'welche berechtigungen habe ich','welche rechte habe ich','welche berechtigungen hat mein konto',
 'ฉันมีสิทธิอะไร','ฉันมีสิทธิอะไรบาง','สทธของฉนมอะไรบาง','บญชของฉนมสทธอะไร',
 'ano ang mga pahintulot ko','anong mga pahintulot ang mayroon ako','ano ang access ko'
].map(normalize));
export function governanceGuideIntent(text,{fileSelected=false}={}){return !fileSelected&&intents.has(normalize(text));}
export function governanceGuideAnswer(context,{locale='es',publicOnly=false}={}){
 const kind=context?.kind,role=context?.role;
 let id=!publicOnly&&!context?.initial&&context?.userId?(kind==='club'?(role==='familia'?'familia':role==='alumno'?'miembro':'club'):kind==='profile'?context.type:null):null;
 const valid=R.identities.find(x=>x.id===id);
 if(!valid)return {id:null,guideIds:['identity-choose','explore-landing','training-timer-free'],summary:C('accountNote',locale)+' '+C('userGuide',locale)};
 const note=id==='espectador'?C('spectatorNote',locale):['familia','miembro'].includes(id)?C('familyNote',locale):C('accountNote',locale);
 // Role-specific guidance references recognized guide IDs, never a list of claimed currently available tools.
 return {id,guideIds:[...valid.guides],summary:ID(id,locale)+': '+note+' '+C('userGuide',locale)};
}

// An Owner route is intentionally a navigation hint only. The caller must prove a still-live Owner view and actual target. No administrative action, no sensitive read.
const ownerIntents=Object.freeze({
 ownerWork:['centro de trabajo','donde esta el centro de trabajo','work center','where is the work center','centre de travail','centro de trabalho','centro di lavoro','arbeitszentrum','ศูนย์งาน','sentro ng trabaho'],
 ownerQA:['pruebas e incidencias','donde reviso incidencias','tests and issues','where do i review issues','tests et incidents','testes e incidentes','test e incidenti','tests und vorfalle','การทดสอบและปัญหา','mga pagsubok at insidente'],
 ownerRegistry:['registro de funciones y autorizaciones','functions and authorization register','registre des fonctions et autorisations','registo de funcoes e autorizacoes','registro funzioni e autorizzazioni','funktions und berechtigungsregister','ทะเบียนฟังก์ชันและสิทธิ์','talaan ng mga function at pahintulot'],
 ownerPhoto:['fotos carnets y documentos por club o cuenta','photos cards and documents by club or account','photos cartes et documents par club ou compte','fotos cartoes e documentos por clube ou conta','foto tessere e documenti per club o account','fotos karten und dokumente pro verein oder konto','ภาพ บัตร และเอกสารตามสโมสรหรือบัญชี','mga larawan card at dokumento kada club o account'],
 ownerAnalytics:['informes y analitica owner','owner reports and analytics','rapports et analyses owner','relatorios e analise owner','report e analisi owner','owner berichte und analysen','รายงานและการวิเคราะห์ owner','owner mga ulat at analytics'],
 ownerTeam:['equipo y autorizaciones owner','owner team authorizations','autorisations equipe owner','autorizacoes equipa owner','autorizzazioni team owner','owner team freigaben','สิทธิ์ทีม owner','owner team authorizations'],
 ownerDeletion:['solicitudes de eliminacion owner','owner deletion requests','demandes de suppression owner','pedidos de eliminacao owner','richieste di eliminazione owner','owner loschantrage','คำขอลบ owner','owner deletion requests'],
 ownerCourtesy:['cortesia de catalogo owner','owner showcase catalog courtesy','concession de catalogue showcase owner','cortesia de catalogo showcase owner','cortesia catalogo showcase owner','owner showcase katalogkulanz','สิทธิพิเศษแคตตาล็อก showcase owner','owner showcase catalog courtesy'],
 ownerTicketCourtesy:['cortesia ticketing owner','owner ticketing courtesy','concession billetterie owner','cortesia bilhetes owner','cortesia biglietti owner','owner ticketing kulanz','สิทธิพิเศษตั๋ว owner','owner ticketing courtesy'],
 ownerEventCourtesy:['cortesia publicacion evento owner','owner event publication courtesy','concession publication evenement owner','cortesia publicacao evento owner','cortesia pubblicazione evento owner','owner veranstaltung publikationskulanz','สิทธิพิเศษเผยแพร่กิจกรรม owner','owner event publication courtesy'],
 ownerMarketing:['marketing y crecimiento owner','owner marketing and growth','marketing et croissance owner','marketing e crescimento owner','marketing e crescita owner','owner marketing und wachstum','การตลาดและการเติบโต owner','owner marketing at paglago']
});
const ownerRoutes=Object.freeze({ownerWork:['owner-work-center'],ownerQA:['owner-qa-review'],ownerRegistry:['owner-contracts'],ownerPhoto:['owner-clubs','owner-accounts'],ownerAnalytics:['owner-analytics'],ownerMarketing:['owner-analytics'],ownerCourtesy:['owner-contracts'],ownerTicketCourtesy:['owner-contracts'],ownerEventCourtesy:['owner-contracts'],ownerTeam:['owner-team'],ownerDeletion:['owner-privacy']});
export function ownerGovernanceGuideIntent(text,{fileSelected=false}={}){if(fileSelected)return null;const normalized=normalize(text);return Object.keys(ownerIntents).find(k=>[...ownerIntents[k],...(governanceLocalizedOwnerQuestions[k]||[])].some(x=>normalize(x)===normalized))||null;}
export function ownerGovernanceGuideAnswer(intent,{locale='es',ownerScope=false}={}){const available=ownerScope&&Object.hasOwn(ownerRoutes,intent);return {summary:C(available?(intent==='ownerCourtesy'?'ownerCourtesyGuide':intent==='ownerTicketCourtesy'?'ownerTicketCourtesyGuide':intent==='ownerEventCourtesy'?'ownerEventCourtesyGuide':intent==='ownerTeam'?'ownerTeamGuide':intent==='ownerDeletion'?'ownerDeletionGuide':'ownerGuide'):'ownerGuideDenied',locale),targets:available?ownerRoutes[intent].map((id,i)=>({id,label:C(intent==='ownerPhoto'?(i===0?'ownerPhotoClub':'ownerPhotoAccount'):intent,locale)})):[]};}
