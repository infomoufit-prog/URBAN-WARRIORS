// Local, deterministic navigation to existing protected forms. Never writes or grants authority.
import {PERMISSIONS} from './permissions.js';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const CREATE_FORMS=Object.freeze({
 class:{route:'sessions',button:'new-class',permission:'session'},
 student:{route:'members',button:'new-member',permission:'member'},
 event:{route:'my-events',button:'kx-my-events-create',permission:'eventManage'},
 notice:{route:'communications',button:'new-comm',permission:'communication'}
});
const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const newAction=/^\s*(nuev[oa]|new|neue[rs]?|nouvel(?:le)?|nuov[oa]|nov[oa])\s+/;
const action=/\b(crea\w*|crear\w*|cree\w*|alta|anad\w*|agreg\w*|registr\w*|program\w*|redact\w*|prepar\w*|publica(?:r|me|lo|la|mos|s|n)?|envi\w*|create|add|register|schedule|draft|publish|send|creer|ajout\w*|inscrire|planifi\w*|redig\w*|criar|adic\w*|cadastr\w*|crea\w*|registr\w*|programm\w*|erstell\w*|anleg\w*|hinzufug\w*|plan\w*|schreib\w*|gumawa|magdagdag|magrehistro|iskedyul|ipadala)\b|สร้าง|เพิ่ม|ลงทะเบียน|กำหนดเวลา|ร่าง|ส่ง/;
const disallowed=/\b(no|not|never|nein|nicht|nao|non|huwag|borra\w*|elimin\w*|cancel\w*|archiv\w*|pag\w*|cobr\w*|invit\w*|transfer\w*|delete|remove|cancel|archive|charge|pay|invite|transfer|supprim\w*|annul\w*|factur\w*|pag\w*|loesch\w*|zahl\w*|burahin|magbayad)\b|ไม่|ห้าม|ลบ|ยกเลิก|ชำระ/;
const targets=Object.freeze({
 class:/\b(clase\w*|sesion\w*|class(?:es)?|session\w*|cours|aula\w*|lezion\w*|unterricht|trainingseinheit\w*|klase\w*)\b|ชั้นเรียน|คลาส/,
 student:/\b(alumn\w*|estudiant\w*|socio\w*|student\w*|pupil\w*|eleve\w*|alliev\w*|alun\w*|schuler\w*|mag-aaral|estudyante)\b|นักเรียน/,
 event:/\b(evento\w*|events?|evenement\w*|veranstaltung\w*|kaganapan)\b|กิจกรรม/,
 notice:/\b(aviso\w*|comunicad\w*|anuncio\w*|publicacion\w*|notice\w*|announcement\w*|avis|annonce\w*|avvis\w*|comunicac\w*|mitteilung\w*|ankundigung\w*|abiso|anunsyo)\b|ประกาศ/
});
export function assistCreationIntent(message){
 const value=normalize(message);
 if(!action.test(value)&&!newAction.test(value))return null;
 if(/\b(que identidad|que permisos|cual es mi rol|which identity|what permissions|which role|welche identitat|quelle identite|quais permissoes)\b/.test(value))return null;
 if(/\b(lista|listado|resumen|informe|list|summary|report|liste|resume|rapport|elenco|lista|bericht|ubersicht)\s+(de|of|des|dei|dos|das|der|von)\b/.test(value))return null;
 // The object immediately after a creation verb is distinct from recipients
 // A notice addressed to students is one object. A conjunction with another object remains ambiguous.
 const possible=value.split(/\b(?:para|sobre|dirigido a|destinado a|for|to|about|pour|sur|fur|uber|per|para sa|tungkol sa)\b/,1)[0]||value;
 const matches=Object.entries(targets).filter(([,pattern])=>pattern.test(possible)).map(([kind])=>kind);
 if(!matches.length)return Object.values(targets).some(pattern=>pattern.test(value))?{kind:'',blocked:true}:null;
 // Multi-target, negated or potentially consequential intents remain local and blocked.
 return matches.length!==1||disallowed.test(value)||(value!==possible&&action.test(value.slice(possible.length)))?{kind:'',blocked:true}:{kind:matches[0],blocked:false};
}
export function creationScope(session,tenantRef,kind,workspace=null){
 const spec=CREATE_FORMS[kind];if(!spec||!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||session.scope==='platform-admin'||session.scope==='owner-support')return null;
 const id=String(session.club_id||'');const role=String(session.rol||'');
 if(id){
   if(!UUID.test(id)||tenantRef!==`club:${id}`||session.scope==='kombax'||(session.active_club_role&&session.active_club_role!==role)||!PERMISSIONS[spec.permission]?.includes(role))return null;
   // Events organizer lifecycle does not permit coach, student, family or economy roles.
   if(kind==='event'&&!['direccion','coordinacion','secretaria'].includes(role))return null;
   return {type:'club',id,actor:session.id,role,name:session.club?.nombre||'Club',tenantRef,kind};
 }
 if(kind!=='event'||session.scope!=='kombax'||!UUID.test(String(workspace?.profileId||''))||tenantRef!==`profile:${workspace.profileId}`||!workspace.modules?.includes('organizer_events'))return null;
 return {type:'perfil_directo',id:workspace.profileId,actor:session.id,role:workspace.type,name:workspace.name||'KOMBAX',tenantRef,kind};
}
export const sameCreationScope=(a,b)=>!!a&&!!b&&a.id===b.id&&a.actor===b.actor&&a.role===b.role&&a.type===b.type&&a.kind===b.kind&&a.tenantRef===b.tenantRef;
