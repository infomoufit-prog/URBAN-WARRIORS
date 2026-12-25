import {sportCameraQrToken,sportControlUuid} from './event-sport-control-model.js';
// Printed paid ticket code is KXT-<8 hex>-<index>; legacy keyboard UUID is
// accepted only as manual entry, never by the camera.
export function ticketCheckinCode(raw){
 if(typeof raw!=='string'||raw.length>160)return null;
 const value=raw.trim(),qr=sportCameraQrToken('event_ticket',value);
 if(qr)return qr;
 if(sportControlUuid(value))return value.toLowerCase();
 return /^KXT-[0-9a-f]{8}-[0-9]{2,6}$/i.test(value)?value.toUpperCase():null;
}
export function ticketCheckinRequest(eventId,raw){
 const code=ticketCheckinCode(raw);if(!sportControlUuid(eventId)||!code)return null;
 return code.startsWith('KXFREE:')?{name:'kx_free_event_checkin_v1',args:{p_event:eventId,p_token:code.slice(7)},free:true}:{name:'app_kombax_event_ticket_checkin_r6252',args:{p_event_id:eventId,p_code:code},free:false};
}
export function ticketCheckinOutcome(r,free){
 if(!r||!['valid','already_used','refunded','cancelled','wrong_event','invalid'].includes(r.outcome))return 'uncertain';
 if(r.outcome==='valid'&&(!Number.isFinite(Date.parse(r.used_at))||!free&&(r.ok!==true||r.status!=='used'||!sportControlUuid(r.ticket_id))))return 'uncertain';
 if(r.outcome==='valid'&&free&&typeof r.ticket_code!=='string')return 'uncertain';
 return r.outcome;
}
