import {governanceRegistry as R} from './owner-assist-governance-registry.js';
import {governanceCopy as C,governanceIdentity as ID,governanceDomain as D} from '../i18n/owner-assist-governance-copy.js';
// Exact self-permission orientation, read only. No management, RPC, AI/provider, token or entitlement.
const normalize=t=>String(t||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
const intents=new Set([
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
