import {clubCardUuid} from './club-card-model.js';
// Navigation never grants backend authority: a ticket reader still requires
// the exact event's access grant and club lookups retain their own RPC checks.
const eligibleSession=s=>Boolean(s?.id&&!s.support_mode&&!['platform-admin','owner-support'].includes(s.scope));
export const clubCardLookupAllowed=s=>Boolean(eligibleSession(s)&&(!s.scope||s.scope==='club')&&clubCardUuid(s.club_id)&&['direccion','coordinacion','secretaria','monitor'].includes(s.rol)&&(!s.active_club_role||s.active_club_role===s.rol));
const verifiedDirect=(s,w)=>Boolean(s.scope==='kombax'&&s.rol==='kombax'&&!s.club_id&&w?.verified===true&&clubCardUuid(w.profileId)&&['federacion','profesional'].includes(w.type));
export const qrReaderAvailable=(s,w=null)=>Boolean(eligibleSession(s)&&(clubCardLookupAllowed(s)||verifiedDirect(s,w)));
export function qrReaderModes(session,clubEnabled,directContext=null){return qrReaderAvailable(session,directContext)?['sport_id',...(clubEnabled&&clubCardLookupAllowed(session)?['club_card']:[]),'event_ticket']:[];}
export function qrReaderEventSlug(input){
 if(typeof input!=='string'||input.length>512)return null;
 try{const u=new URL(input.trim());if(u.origin!=='https://kombax.es'||u.username||u.password||!['/','/index.html'].includes(u.pathname)||u.hash)return null;
 const slug=u.searchParams.get('event');return u.searchParams.getAll('event').length===1&&slug&&/^[a-z0-9][a-z0-9-]{0,179}$/.test(slug)?slug:null;
 }catch{return null;}
}
