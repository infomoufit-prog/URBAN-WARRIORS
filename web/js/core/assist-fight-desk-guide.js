import {timerCopy as C} from '../i18n/round-timer-copy.js';
import {releaseReady} from './release-readiness.js';
export function fightDeskGuideIntent(text,{fileSelected=false}={}){
 const q=String(text||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim();
 return !fileSelected&&/\b(?:mesa de combate|mesa del evento|fight desk)\b/.test(q)&&!/\b(?:temporizador|cronometro|tabata|timer|stopwatch|interclub|y luego|despues|tambien|deuda|cargo|no quiero|no hagas)\b/.test(q);
}
export function fightDeskGuideAnswer({session,ready=releaseReady,locale}={}){
 const copy=key=>C(key,locale);
 if(!ready('eventFightDesk'))return copy('deskOff');
 if(!session?.id||session.support_mode||session.platform_legal_required||session.birth_date_required)return copy('deskGuest');
 const role=session.active_club_role||session.rol;
 const internal=session.club_id&&role===session.rol&&(['direccion','secretaria'].includes(role)||session.coordinacion===true);
 return copy('deskAccount')+(internal?' '+copy('deskClub'):'');
}
