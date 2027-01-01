export const qaOptions=Object.freeze({
 route:['owner','people','enrollment','club_card','sports_fiche','federation','assist','finance','showcase','events','ticketing','messaging','classes','nutrition','pwa','qr','email'],
 role_tested:['owner','manager','monitor','member','family','competitor','federation','organizer','brand','professional','media','spectator','guest'],
 action:['read','create','update','delete','upload','publish','message','invite','charge','reconcile','checkout','scan','install','login'],
 expected:['visible','saved','sent','completed','denied'],
 observed:['matched','technical_error','ui_error','legal_required','provider_required','auth_required','not_verified','no_readback'],
 evidence:['owner_direct','owner_readback','owner_telemetry']
});
export const qaErrors=Object.freeze({matched:['none'],technical_error:['backend_rejected','server_error','network'],ui_error:['ui_unresponsive','ui_incorrect'],legal_required:['requirement'],provider_required:['provider'],auth_required:['authentication'],not_verified:['no_confirmation'],no_readback:['no_confirmation']});
export const qaOutcome=v=>v==='matched'?'PASS':['technical_error','ui_error'].includes(v)?'FALLO':'BLOQUEADO';
export function qaPayload(v){
 const build=Number(v.build);
 if(!Number.isInteger(build)||build<20000||build>999999||v.attested!==true||Object.entries(qaOptions).some(([k,a])=>!a.includes(v[k]))||!qaErrors[v.observed]?.includes(v.error_ref))throw Error('QA_INPUT_INVALID');
 const telemetry_id=v.evidence==='owner_telemetry'?Number(v.telemetry_id):null;
 if(v.evidence==='owner_telemetry'&&(!Number.isSafeInteger(telemetry_id)||telemetry_id<1||telemetry_id>999999999999999||qaOutcome(v.observed)==='PASS'))throw Error('QA_INPUT_INVALID');
 return {...Object.fromEntries(Object.keys(qaOptions).map(k=>[k,v[k]])),build,error_ref:v.error_ref,telemetry_id,attested:true};
}
export function qaSafeDiagnostic(error){
 const code=String(error?.message||error?.code||'');
 for(const k of ['OWNER_AAL2_REQUIRED','QA_STALE_REVISION','QA_REQUEST_CONFLICT','QA_CASE_SCOPE_CHANGED','QA_EVIDENCE_UNAVAILABLE','QA_INPUT_INVALID'])if(code.includes(k))return k;
 return 'QA_UNCONFIRMED';
}
export const qaSameRevision=(row,req)=>row?.case_id===req.p_case&&row?.request_id===req.p_request&&row?.revision===req.p_revision+1&&row.result===qaOutcome(req.p_data.observed)&&Object.entries(req.p_data).filter(([k])=>k!=='attested').every(([k,v])=>row[k]===v);
