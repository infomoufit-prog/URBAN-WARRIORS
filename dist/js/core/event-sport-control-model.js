export const sportControlUuid=v=>typeof v==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
export const sportQrToken=(kind,raw)=>{
 if(typeof raw!=='string'||raw.length>160)return null;
 const token=raw.trim();
 if(kind==='club_card')return /^[0-9a-f]{64}$/.test(token)?token:null;
 if(!['sport_id','federation_card'].includes(kind))return null;
 if(sportControlUuid(token))return token;
 const m=token.match(kind==='federation_card'?/^https:\/\/kombax\.es\/federation-card\.html#([a-f0-9-]{36})$/i:/^https:\/\/kombax\.es\/sport-id\.html#([a-f0-9-]{36})$/i);
 return m&&sportControlUuid(m[1])?m[1]:null;
};
const validWeight=v=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<500;
const choices=(v,arr)=>arr.includes(v);
export function sportControlRow(v){
 if(!v||!sportControlUuid(v.id)||typeof v.name!=='string'||v.name.length>360||!Number.isInteger(v.revision)||v.revision<0||!validWeight(v.declared_weight_kg)||!validWeight(v.official_weight_kg)||typeof v.weight_outside!=='boolean'||typeof v.federation_license_ready!=='boolean')return null;
 if(!choices(v.license_review,['pending','pass','fail','not_required'])||!choices(v.document_review,['pending','pass','fail','not_required'])||!choices(v.weight_review,['pending','pass','fail'])||!choices(v.incident_code,['none','identity','license','weight','documents','other'])||!choices(v.decision,['pending','apt','not_apt']))return null;
 if('federation_apt_ready' in v&&typeof v.federation_apt_ready!=='boolean'||'federation_policy_ready' in v&&typeof v.federation_policy_ready!=='boolean'||'decision_recorded' in v&&!choices(v.decision_recorded,['pending','apt','not_apt']))return null;
 if(v.arrived_at!==null&&(!Number.isFinite(Date.parse(v.arrived_at))||!choices(v.arrival_method,['manual','sport_id','club_card'])))return null;
 return v;
}
export function sportControlRoster(v,scope){
 if(!v||v.event_id!==scope.event||v.source!==scope.source||v.actor_type!==scope.actorType||v.actor_id!==scope.actorId||typeof v.can_write!=='boolean'||typeof v.federation_required!=='boolean'||typeof v.classification_known!=='boolean'||typeof v.docs_required!=='boolean'||!Array.isArray(v.rows)||v.rows.length>80||!Number.isInteger(v.total)||v.total<0||typeof v.has_more!=='boolean')return null;
 const rows=v.rows.map(sportControlRow).map(r=>r&&v.federation_required&&r.decision==='apt'&&r.federation_apt_ready!==true?{...r,decision_recorded:'apt',decision:'pending'}:r);return rows.every(Boolean)&&new Set(rows.map(r=>r.id)).size===rows.length?{...v,rows}:null;
}
export function sportControlReady(row,roster){
 return !!(roster.classification_known&&row?.arrived_at&&row.official_weight_kg!==null&&!row.weight_outside&&row.weight_review==='pass'&&['pass','not_required'].includes(row.license_review)&&['pass','not_required'].includes(row.document_review)&&(!roster.docs_required||row.document_review==='pass')&&(!roster.federation_required||row.federation_license_ready===true&&row.federation_policy_ready===true&&row.federation_apt_ready===true&&row.license_review==='pass')&&row.incident_code==='none');
}
// Camera accepts the actual printed Sport ID URL only; a bare UUID could be a
// ticket scanner code and is intentionally limited to explicit manual entry.
export function sportCameraQrToken(kind,raw){
 if(kind==='interclub_pass')return typeof raw==='string'&&/^KXIC1:[a-f0-9]{64}$/.test(raw)?raw:null;
 if(kind==='event_ticket')return typeof raw==='string'&&/^KX(?:EVT|FREE):[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(raw)?raw.toUpperCase().split(':')[0]+':'+raw.split(':')[1].toLowerCase():null;
 if(kind==='federation_card'&&!(typeof raw==='string'&&/^https:\/\/kombax\.es\/federation-card\.html#[0-9a-f-]{36}$/i.test(raw)))return null;
 if(kind==='sport_id'&&!(typeof raw==='string'&&/^https:\/\/kombax\.es\/sport-id\.html#[0-9a-f-]{36}$/i.test(raw)))return null;
 return sportQrToken(kind,raw);
}
