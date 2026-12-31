import {state} from './state.js';
import {client} from './backend.js';
import {accountContextKey} from './account-context.js';
import {customClassRole} from './custom-class-model.js';
import {releaseReady} from './release-readiness.js';
const UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,HEX=/^[0-9a-f]{64}$/;
import {normalizeClassTimerPreset} from './class-timer-routine-model.js';
export function createClassTimerRoutine(row,{isCurrent=()=>true,readRpc=(name,args,guard)=>client.rpc(name,args,guard),uuid=()=>crypto.randomUUID()}={}){
 const actor=state.session,role=customClassRole(actor),context=accountContextKey(actor),club=actor?.club_id,id=row?.id,source=row?.standalone===true?'standalone':'group';
 let disposed=false;const valid=()=>!disposed&&releaseReady('classTimerRoutineNext')&&actor===state.session&&accountContextKey(state.session)===context&&customClassRole(state.session)===role&&!!role&&UUID.test(club||'')&&UUID.test(id||'')&&row?.club_id===club&&['programada','en_curso'].includes(row?.estado)&&isCurrent();
 if(!valid())return null;
 const call=async(action,extras={})=>{if(!valid())throw Error('TIMER_ROUTINE_CONTEXT');const r=await readRpc('kx_class_timer_routine_review_v1',{p_club:club,p_role:role,p_source:source,p_session:id,p_action:action,...extras},valid);if(!valid())throw Error('TIMER_ROUTINE_CONTEXT');
  if(r?.source!==source||r.club_id!==club||r.session_id!==id||!HEX.test(r.context||'')||!Number.isInteger(r.revision)||r.revision<0||typeof r.can_edit!=='boolean'||typeof r.stale!=='boolean'||r.stale&&r.preset!==null||r.preset!==null&&!normalizeClassTimerPreset(r.preset))throw Error('TIMER_ROUTINE_UNCONFIRMED');
  return {...r,preset:r.preset===null?null:normalizeClassTimerPreset(r.preset)};
 };
 let snapshot=null;
 return {current:valid,dispose(){disposed=true;snapshot=null;},async read(){snapshot=await call('read');if(snapshot.confirmed!==null)throw Error('TIMER_ROUTINE_UNCONFIRMED');return snapshot;},
  async mutate(action,raw=null){if(!snapshot?.can_edit||!valid()||!['save','clear'].includes(action))throw Error('TIMER_ROUTINE_DENIED');const preset=action==='save'?normalizeClassTimerPreset(raw):null;if(action==='save'&&!preset)throw Error('TIMER_ROUTINE_INVALID');const before=snapshot,req=uuid();snapshot=null;
   const result=await call(action,{p_context:before.context,p_expected_revision:before.revision,p_request:req,p_preset:preset});if(!result.confirmed||result.confirmed.request_id!==req||result.confirmed.operation!==action||result.confirmed.revision!==before.revision+1||result.revision!==before.revision+1||result.stale||JSON.stringify(result.preset)!==JSON.stringify(preset))throw Error('TIMER_ROUTINE_UNCONFIRMED');
   const fresh=await call('read');if(fresh.confirmed!==null||fresh.context!==result.context||fresh.revision!==result.revision||fresh.stale||JSON.stringify(fresh.preset)!==JSON.stringify(preset))throw Error('TIMER_ROUTINE_UNCONFIRMED');snapshot=fresh;return fresh;
  }
 };
}
