import {clubCardManager} from './club-card-model.js';
export const qrReaderAvailable=session=>Boolean(session?.id&&!session.support_mode&&session.scope!=='platform-admin'&&session.scope!=='owner-support');
export function qrReaderModes(session,clubEnabled){return qrReaderAvailable(session)?['sport_id',...(clubEnabled&&session.scope!=='kombax'&&clubCardManager(session)?['club_card']:[]),'event_ticket']:[];}
export function qrReaderEventSlug(input){
 if(typeof input!=='string'||input.length>512)return null;
 try{const u=new URL(input.trim());if(u.origin!=='https://kombax.es'||u.username||u.password||!['/','/index.html'].includes(u.pathname)||u.hash)return null;
 const slug=u.searchParams.get('event');return u.searchParams.getAll('event').length===1&&slug&&/^[a-z0-9][a-z0-9-]{0,179}$/.test(slug)?slug:null;
 }catch{return null;}
}
