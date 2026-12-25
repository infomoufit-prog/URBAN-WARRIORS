import {communicationTemplates} from '../i18n/event-communications-copy.js';
export const communicationId=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export const communicationAudiences=side=>({club:['club_registrants'],federation:['affiliated_clubs'],event:['event_participants','event_spectators']})[side]||[];
export const communicationActions=m=>m?.status==='draft'?['edit','approve','cancel']:m?.status==='approved'?['simulate','cancel']:m?.status==='simulated'&&!m.simulated_read_at?['simulate_read']:[];
export const communicationContent=(value,side)=>value&&communicationAudiences(side).includes(value.audience)&&communicationTemplates.includes(value.template)&&typeof value.title==='string'&&value.title.trim().length>=3&&value.title.trim().length<=100&&typeof value.body==='string'&&value.body.trim().length>=5&&value.body.trim().length<=1600;
const date=s=>typeof s==='string'&&Number.isFinite(Date.parse(s));
const exact=(a,b)=>a===b;
export function communicationState(raw,scope){
 if(!raw||raw.demo!==true||raw.delivery_mode!=='simulation_only'||!exact(raw.side,scope.side)||!exact(raw.subject_id,scope.subjectId)||!exact(raw.actor_type,scope.actorType)||!exact(raw.actor_id,scope.actorId)||!Array.isArray(raw.messages)||raw.messages.length>20)throw Error('KX_COMMS_UNVERIFIED');
 const ids=new Set();
 for(const row of raw.messages){
  if(!communicationId(row?.id)||ids.has(row.id)||!communicationContent(row,scope.side)||!['draft','approved','simulated','cancelled'].includes(row.status)||!Number.isInteger(row.revision)||row.revision<1||!date(row.created_at)||row.simulated_recipient_count!==3||!([0,3].includes(row.simulated_delivery_count))||!([0,1].includes(row.simulated_read_count)))throw Error('KX_COMMS_UNVERIFIED');
  if((row.status==='simulated')!==(row.simulated_delivery_count===3)||(row.status==='simulated')!==date(row.simulated_at)||(row.simulated_read_count===1)!==date(row.simulated_read_at)||row.simulated_read_count>row.simulated_delivery_count||(['approved','simulated'].includes(row.status)&&!date(row.approved_at)))throw Error('KX_COMMS_UNVERIFIED');
  ids.add(row.id);
 }
 return raw;
}
export function communicationReceipt(raw,pending){
 const r=raw?.receipt;
 if(!r||r.demo!==true||r.request_key!==pending.key||r.operation!==pending.action||!communicationId(r.message_id)||(pending.messageId&&r.message_id!==pending.messageId)||!Number.isInteger(r.revision)||r.revision!==(pending.payload.expected_revision||0)+1)throw Error('KX_COMMS_UNVERIFIED');
 const row=raw.messages.find(x=>x.id===r.message_id);
 const expected={create:'draft',edit:'draft',approve:'approved',cancel:'cancelled',simulate:'simulated',simulate_read:'simulated'}[pending.action];
 if(row&&row.revision===r.revision&&(row.status!==expected||(pending.action==='simulate_read'&&row.simulated_read_count!==1)))throw Error('KX_COMMS_UNVERIFIED');
 return r;
}
