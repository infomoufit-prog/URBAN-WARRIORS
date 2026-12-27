// Navigation preparation only. Auth/authorization and any write remain in native forms.
import {accountContextKey} from './account-context.js';
export {assistPersonalCopy} from '../i18n/assist-personal-copy.js';
const uuid=/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;
const profileTypes=['competidor','profesional','familia','media','espectador','miembro','alumno','entrenador','arbitro'];
export function personalWorkflowContext({session,workspace,tenantRef}={}){
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope))return null;
 const cid=String(session.club_id||'');
 if(cid){const role=session.rol;if(!uuid.test(cid)||tenantRef!=='club:'+cid||session.scope==='kombax'||(session.active_club_role&&session.active_club_role!==role)||!['alumno','familia'].includes(role))return null;return {kind:'club',role,key:JSON.stringify([accountContextKey(session),tenantRef]),modules:[]};}
 if(session.scope!=='kombax')return null;
 if(workspace?.profileId){if(!uuid.test(workspace.profileId)||tenantRef!=='profile:'+workspace.profileId||!profileTypes.includes(workspace.type))return null;return {kind:'profile',role:workspace.type,key:JSON.stringify([accountContextKey(session),tenantRef,workspace.type]),modules:Array.isArray(workspace.modules)?workspace.modules:[]};}
 if(tenantRef&&tenantRef!=='account:'+session.id)return null;
 return {kind:'personal',role:'espectador',key:JSON.stringify([accountContextKey(session),'account:'+session.id]),modules:[]};
}
const build=(id,labelKey,contexts,roles,route,requiredModule=null)=>Object.freeze({
 id,labelKey,contexts:Object.freeze(contexts),roles:Object.freeze(roles),fields:Object.freeze([]),route,mode:'form',
 async prepare(input){
  const c=personalWorkflowContext(input);if(!c||!contexts.includes(c.kind)||!roles.includes(c.role)||requiredModule&&!c.modules.includes(requiredModule))throw Error('KX_ASSIST_SCOPE_DENIED');
  if(id==='personal.sportId'&&c.kind==='profile'&&c.role==='espectador')throw Error('KX_ASSIST_SCOPE_DENIED');
  if(input.fields&&Object.keys(input.fields).length)throw Error('KX_ASSIST_FIELDS_INVALID');
  return {summary:labelKey,preview:[{key:'assist.personal.nativeReview',value:'assist.personal.noWrite'}],normalized:{contextKey:c.key,route:c.kind==='profile'&&route==='profile'?'identity_profile':route},actionId:id};
 }
});
export const personalWorkflows=Object.freeze([
 build('personal.profile','assist.personal.profile',['personal','profile','club'],[...profileTypes,'alumno','familia'],'profile'),
 build('personal.sportId','assist.personal.sportId',['personal','profile'],profileTypes,'profile'),
 build('personal.sportDirectory','assist.personal.sportDirectory',['profile'],['competidor'],'sport_card','sport_card'),
 build('personal.clubCard','assist.personal.clubCard',['club'],['alumno','familia'],'profile'),
 build('personal.requests','assist.personal.requests',['club'],['alumno','familia'],'requests'),
 build('personal.payments','assist.personal.payments',['club'],['alumno','familia'],'finance'),
 build('personal.schedule','assist.personal.schedule',['club'],['alumno','familia'],'groups'),
 build('personal.history','assist.personal.history',['profile'],['competidor'],'preparation','preparation'),
 build('personal.licenses','assist.personal.licenses',['profile'],['competidor','profesional'],'my_licenses','my_licenses'),
 build('personal.authorizedLicenses','assist.personal.authorizedLicenses',['profile'],['profesional'],'authorized_licenses','authorized_licenses'),
]);
