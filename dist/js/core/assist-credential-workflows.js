import {accountContextKey} from './account-context.js';
import {INTERNAL_LICENSE_FEDERATION_ID} from './internal-club-license.js';
const U=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const staff=['direccion','coordinacion','secretaria'];
const managers=['direccion','coordinacion'];
const portal=['alumno','familia'];
const personalTypes=['competidor','profesional','media','miembro','alumno','familia','entrenador','arbitro'];
const F=(id,kind,mode,label,route=null,entry=null)=>Object.freeze({id,kind,mode,label,route,entry});
export const credentialWorkflows=Object.freeze([
 F('personal.sportId','self-sport-id','native','sportId'),
 F('club.privateCard.manage','club-card-manager','native','clubCard'),
 F('personal.clubCard','club-card-holder','native','myClubCard','profile'),
 F('personal.sportDirectory','sport-directory','handoff','sportDirectory','sport_card'),
 F('club.sportDirectory.prepare','club-sport-directory','native','sportDirectory'),
 F('federation.sportDirectory.prepare','federation-sport-directory','native','sportDirectory'),
 F('club.documents','club-documents','handoff','documents','documents','new-document'),
 F('personal.documents','holder-documents','handoff','documents','profile'),
 F('profile.documents','profile-documents','handoff','documents','profile_archive'),
 F('club.license.internalDraft','internal-license','draft','internalLicense','federation-admin','kx-club-new-internal-license'),
 F('club.license.federationDraft','federation-license','handoff','federationLicense','federation-admin','kx-club-new-license'),
 F('club.licenses','club-licenses','handoff','licenses','federation-admin'),
 F('federation.licenses','federation-licenses','handoff','licenses','licenses'),
 F('federation.licenses.review','federation-license-review','handoff','reviewLicense','licenses'),
 F('federation.card.manage','federation-card','native','federationCard'),
 F('personal.federationCard','holder-fed-card','native','myFederationCard'),
 F('personal.licenses','holder-licenses','handoff','licenses','my_licenses'),
 F('personal.authorizedLicenses','professional-licenses','handoff','authorizedLicenses','authorized_licenses'),
 F('club.affiliations','club-affiliations','handoff','affiliations','federation-admin'),
 F('federation.affiliations','federation-affiliations','handoff','affiliations','affiliated_clubs')
]);
const norm=value=>String(value||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
const badScope=s=>!s||!U.test(s.id||'')||s.support_mode||s.platform_legal_required||s.birth_date_required||['platform-admin','owner-support'].includes(s.scope);
export function assistCredentialScope({session:s,workspace:w,tenantRef}={}){
 if(badScope(s))return null;
 const actor=s.id,key=accountContextKey(s);
 if(s.club_id){
  if(!U.test(s.club_id)||tenantRef!=='club:'+s.club_id||w?.profileId||s.scope==='kombax'||s.active_club_role&&s.active_club_role!==s.rol)return null;
  return {actor,key,type:'club',club:s.club_id,role:s.rol,tenantRef,modules:[],name:String(s.club?.nombre||'Club')};
 }
 if(s.scope!=='kombax')return null;
 if(w?.profileId){
  if(!U.test(w.profileId)||tenantRef!=='profile:'+w.profileId||typeof w.type!=='string')return null;
  return {actor,key,type:w.type,profile:w.profileId,role:w.type,tenantRef,modules:Array.isArray(w.modules)?[...w.modules]:[],name:String(w.name||'KOMBAX')};
 }
 if(tenantRef&&tenantRef!=='account:'+actor)return null;
 return {actor,key,type:'account',role:'account',tenantRef:tenantRef||'account:'+actor,modules:[],name:'KOMBAX'};
}
export const sameCredentialScope=(a,b)=>Boolean(a&&b&&['actor','key','type','club','profile','role','tenantRef'].every(k=>a[k]===b[k]));
export function credentialWorkflowAvailable(id,scope){
 if(!scope)return false;
 const w=credentialWorkflows.find(x=>x.id===id);if(!w)return false;
 const club=scope.type==='club',r=scope.role,type=scope.type,hasModule=m=>scope.modules.includes(m);
 switch(w.kind){
 case 'self-sport-id':return club?[...staff,'economia','monitor','comunicacion',...portal].includes(r):type!=='espectador'&&[...personalTypes,'marca','federacion','organizacion'].includes(type);
 case 'club-card-manager':return club&&managers.includes(r);
 case 'club-card-holder':case 'holder-documents':return club&&portal.includes(r);
 case 'sport-directory':return type==='competidor'&&hasModule('sport_card');
 case 'club-sport-directory':return club&&['direccion','secretaria'].includes(r);
 case 'federation-sport-directory':case 'federation-license-review':case 'federation-card':case 'federation-licenses':return type==='federacion'&&hasModule('licenses');
 case 'internal-license':return club&&['direccion','secretaria'].includes(r);
 case 'club-documents':case 'federation-license':case 'club-licenses':case 'club-affiliations':return club&&staff.includes(r);
 case 'profile-documents':return !club&&Boolean(scope.profile)&&['marca','federacion','profesional','competidor'].includes(type)&&hasModule('profile_archive');
 case 'federation-affiliations':return type==='federacion'&&hasModule('affiliated_clubs');
 case 'holder-fed-card':return club?portal.includes(r):['competidor','profesional'].includes(type);
 case 'holder-licenses':return ['competidor','profesional'].includes(type)&&hasModule('my_licenses');
 case 'professional-licenses':return type==='profesional'&&hasModule('authorized_licenses');
 default:return false;
 }
}
export function credentialIntent(text,ctx){
 const q=norm(text),scope=assistCredentialScope(ctx);
 if(!q||q.length>1200||/\b(?:no|nunca|solo explica|how does|que es|como funciona|como se|donde|para que sirve|where is|what is|do not|not)\b/.test(q))return null;
 // Only one intent at a time; don't interpret a request to publish, send,
 // approve, revoke, delete or collect money as permission to alter data.
 if(/\b(?:y luego|despues|tambien|and then|publica|publicar|enviar|envia|aprueba|aprobar|revoca|revocar|borra|elimina|cancelar|cobrar|pagar|send|publish|approve|delete|pay)\b/.test(q))return null;
 const ids=[];const add=x=>{if(credentialWorkflowAvailable(x,scope)&&!ids.includes(x))ids.push(x);};
 if(/\bsport\s*id\b|\bkombax\s+sport\b/.test(q))add('personal.sportId');
 else if(/\b(?:carnet|carnets|carne|card)\b/.test(q)){
  if(/\b(?:privad\w*|club)\b/.test(q)){add('club.privateCard.manage');add('personal.clubCard');}
  else if(/\bfederativ\w*|federation card/.test(q)){add('federation.card.manage');add('personal.federationCard');}
  else if(/\b(?:deportiv\w*|peleador\w*|fighter|sports profile)\b/.test(q)){add('personal.sportDirectory');add('club.sportDirectory.prepare');add('federation.sportDirectory.prepare');}
  else{add('personal.sportId');add('club.privateCard.manage');add('personal.clubCard');add('personal.sportDirectory');add('club.sportDirectory.prepare');add('federation.card.manage');add('personal.federationCard');}
 }else if(/\b(?:ficha deportiva|fichas deportivas|sports profile)\b/.test(q)){add('personal.sportDirectory');add('club.sportDirectory.prepare');add('federation.sportDirectory.prepare');}
 else if(/\b(?:licencia\w*|license\w*)\b/.test(q)){
  if(/\b(?:interna|interno|internal)\b/.test(q))add('club.license.internalDraft');
  else if(/\b(?:crea\w*|registra\w*|solicita\w*|create|register|prepare)\b/.test(q)){add('club.license.federationDraft');add('federation.licenses');}
  else if(/\b(?:revisa\w*|renueva\w*|review|renew)\b/.test(q)){add('federation.licenses.review');add('club.licenses');}
  else{add('club.licenses');add('federation.licenses');add('personal.licenses');add('personal.authorizedLicenses');}
 }else if(/\b(?:documento\w*|expediente\w*|archivo documental|documents?)\b/.test(q)){add('club.documents');add('personal.documents');add('profile.documents');}
 else if(/\b(?:afiliar\w*|afiliacion\w*|afiliad\w*|affiliation\w*)\b/.test(q)){add('club.affiliations');add('federation.affiliations');}
 return ids.length===1?{kind:'workflow',id:ids[0]}:ids.length>1?{kind:'clarify',options:ids}:null;
}
const E=(key='scope')=>{throw Error(key)};
const str=(v,max,min=0)=>{if(typeof v!=='string')E('invalid');const t=v.trim();if(t.length<min||t.length>max||/[\x00-\x1f\x7f]/.test(t))E('invalid');return t};
const date=v=>{if(v===undefined||v===null||v==='')return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)E('invalid');return v;};
export function exactCredentialMembers(rows,scope){
 if(!Array.isArray(rows)||rows.length>=201||rows.some(r=>!U.test(r?.id||'')||r.club_id!==scope.club||!['activo','prealta'].includes(r.estado)||typeof r.nombre!=='string'||typeof r.apellidos!=='string'||r.perfil_id!=null&&!U.test(r.perfil_id)))E('unavailable');
 if(new Set(rows.map(r=>r.id)).size!==rows.length)E('unavailable');
 return rows.map(r=>({id:r.id,club_id:r.club_id,profile_id:r.perfil_id||null,name:str((r.nombre+' '+r.apellidos).trim(),180,1),estado:r.estado}));
}
export function prepareInternalLicense({scope,member,values,authorized}={}){
 if(!scope||scope.type!=='club'||!staff.includes(scope.role)||!U.test(scope.club)||authorized!==true||!member||!U.test(member.id)||member.club_id!==scope.club||!['activo','prealta'].includes(member.estado))E('permission');
 if(!values||Object.keys(values).some(k=>!['discipline','category','season','license_number','valid_from','expires_at'].includes(k)))E('invalid');
 const p={federation_profile_id:INTERNAL_LICENSE_FEDERATION_ID,club_id:scope.club,holder_club_member_id:member.id,holder_profile_id:member.profile_id||null,holder_name:str(member.name,180,1),discipline:str(values.discipline,120,2),category:str(values.category||'',120),season:str(values.season,40,2),license_number:str(values.license_number||'',120),valid_from:date(values.valid_from),expires_at:date(values.expires_at),status:'draft',verification_status:'pending'};
 if(p.valid_from&&p.expires_at&&p.expires_at<p.valid_from)E('invalid');
 return Object.freeze({scope:Object.freeze({...scope}),payload:Object.freeze(p)});
}
export function internalLicenseDuplicate(rows,draft){
 if(!Array.isArray(rows)||rows.some(r=>!U.test(r?.id||'')||r.club_id!==draft.scope.club||!U.test(r.holder_club_member_id||'')))E('unavailable');
 const p=draft.payload;
 return rows.some(r=>r.holder_club_member_id===p.holder_club_member_id&&r.federation_profile_id==null&&norm(r.discipline)===norm(p.discipline)&&norm(r.category||'')===norm(p.category)&&norm(r.season)===norm(p.season));
}
export function verifyInternalLicense(draft,response,rows,requestId){
 if(response?.ok!==true||response.operation!=='federation.license.save'||response.request_id!==requestId||!U.test(response.data?.id||'')||response.data?.internal!==true||response.data?.federation_profile_id!==null||response.data?.status!=='Registrada por el club'||!Array.isArray(rows))E('unverified');
 const candidates=rows.filter(r=>r.id===response.data.id);
 if(candidates.length!==1)E('unverified');
 const r=candidates[0],p=draft.payload;
 if(r.club_id!==p.club_id||r.holder_club_member_id!==p.holder_club_member_id||r.federation_profile_id!==null||r.status!=='Registrada por el club'||r.verification_status!=='pending'||r.discipline!==p.discipline||(r.category||'')!==p.category||r.season!==p.season||(r.license_number||'')!==p.license_number||(r.valid_from||null)!==p.valid_from||(r.expires_at||null)!==p.expires_at)E('unverified');
 return {verified:true,kind:'internal-license',id:r.id};
}
// Stable idempotency key for the same private record in this chat, even across
// actors. Existing native RPC request uniqueness prevents simultaneous exact
// duplicates via this adapter; an older external form may use its own key.
export async function internalLicenseRequestId(draft){
 const p=draft.payload,raw=JSON.stringify(['kx-assist-internal-license-v1',p.club_id,p.holder_club_member_id,norm(p.discipline),norm(p.season),norm(p.category)]);
 const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))).slice(0,16);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const h=[...bytes].map(x=>x.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20);
}
