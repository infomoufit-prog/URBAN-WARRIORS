import {interclubCopy as C} from '../i18n/interclub-copy-20249.js';
export function interclubGuideIntent(text,{fileSelected=false}={}){if(fileSelected||typeof text!=='string')return false;return /\binterclub\b|\bcarnet familiar\b|\bfamily club card\b/i.test(text);}
export function interclubGuideAnswer(text,{session,enabled=false,cameraEnabled=false,locale}={}){
 const answer=k=>C(k,locale);
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required||!enabled)return answer('guideUnavailable');
 if(/carnet familiar|family club card/i.test(text)&&!/\binterclub\b/i.test(text))return answer('linkPending');
 if(session.club_id&&['direccion','secretaria','coordinacion'].includes(session.rol)&&(!session.active_club_role||session.active_club_role===session.rol))return answer('guideManager')+' '+answer('explain')+' '+answer('noRealPayment')+' '+answer('guideCamera')+(cameraEnabled?'':' '+answer('manualOnly'));
 if(session.club_id&&session.rol==='monitor')return answer('guideReader')+' '+answer('guideCamera')+(cameraEnabled?'':' '+answer('manualOnly'));
 return answer('guideHolder')+' '+answer('explain');
}
