const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const transferId=v=>typeof v==='string'&&UUID.test(v);
const sources=new Set(['club_registration','event_registration']);
const statuses=new Set(['pending','approved','rejected','withdrawn','cancelled','stale']);
const count=v=>Number.isSafeInteger(v)&&v>=0;
const text=v=>typeof v==='string'&&v.trim().length>0;
const eq=(a,b)=>String(a||'')===String(b||'');
export const candidateKey=r=>JSON.stringify([r.source,r.id]);
function exactPair(r,{side,subjectId,eventId,relationshipId,clubId,federationId}){
 return r&&[r.relationship_id,r.event_id,r.club_id,r.federation_id].every(transferId)&&eq(side==='club'?r.club_id:r.federation_id,subjectId)&&(!eventId||eq(r.event_id,eventId))&&(!relationshipId||eq(r.relationship_id,relationshipId))&&(!clubId||eq(r.club_id,clubId))&&(!federationId||eq(r.federation_id,federationId));
}
export function transferIndex(data,scope,{offset=0,limit=50}={}){
 if(!data||data.side!==scope.side||!eq(data.subject_id,scope.subjectId)||!Array.isArray(data.items)||data.items.length>limit||typeof data.has_more!=='boolean'||typeof data.withdrawals_only!=='boolean')throw Error('KX_TRANSFER_SCOPE');
 const items=data.items.map(r=>{
  if(!exactPair(r,{...scope,eventId:null,relationshipId:null})||(!data.withdrawals_only&&(!text(r.event_name)||!text(r.club_name)||!text(r.federation_name)))||[r.event_name,r.club_name,r.federation_name].some(v=>typeof v!=='string')||typeof r.enabled!=='boolean'||(data.withdrawals_only&&r.enabled))throw Error('KX_TRANSFER_SCOPE');
  return r;
 });
 if(new Set(items.map(r=>JSON.stringify([r.relationship_id,r.event_id]))).size!==items.length)throw Error('KX_TRANSFER_SCOPE');
 return {...data,items:items.filter(r=>(!scope.eventId||eq(r.event_id,scope.eventId))&&(!scope.relationshipId||eq(r.relationship_id,scope.relationshipId)))};
}
export function transferState(data,scope){
 if(!data||!exactPair(data,scope)||data.side!==scope.side||typeof data.enabled!=='boolean'||typeof data.can_submit!=='boolean'||typeof data.can_review!=='boolean'||typeof data.withdrawals_only!=='boolean'||!Array.isArray(data.candidates)||!Array.isArray(data.proposals))throw Error('KX_TRANSFER_SCOPE');
 if(!data.enabled&&(data.candidates.length||data.can_submit||data.can_review||data.registered_participants?.length||(!data.withdrawals_only&&data.proposals.length)))throw Error('KX_TRANSFER_SCOPE');
 if(data.withdrawals_only&&data.enabled)throw Error('KX_TRANSFER_SCOPE');
 if(scope.side==='federation'&&data.candidates.length)throw Error('KX_TRANSFER_SCOPE');
 if(scope.side==='club'&&data.registered_participants?.length)throw Error('KX_TRANSFER_SCOPE');
 if(!data.candidates.every(r=>sources.has(r.source)&&transferId(r.id)&&text(r.name)&&text(r.status)&&typeof r.source_version==='string'&&/^[a-f0-9]{64}$/.test(r.source_version))||new Set(data.candidates.map(candidateKey)).size!==data.candidates.length)throw Error('KX_TRANSFER_SCOPE');
 if(!data.proposals.every(r=>transferId(r.id)&&statuses.has(r.status)&&count(r.revision)&&count(r.selected_count)&&count(r.available_count)&&r.available_count<=r.selected_count&&r.source_counts&&count(r.source_counts.club_registration)&&count(r.source_counts.event_registration)&&r.source_counts.club_registration+r.source_counts.event_registration===r.selected_count&&['can_approve','can_reject','can_cancel','can_withdraw'].every(k=>typeof r[k]==='boolean'))||new Set(data.proposals.map(r=>r.id)).size!==data.proposals.length)throw Error('KX_TRANSFER_SCOPE');
 if(data.proposals.some(r=>(data.withdrawals_only||r.withheld===true)&&(r.withheld!==true||r.selected_count!==0||r.available_count!==0||r.can_approve||r.source_counts.club_registration!==0||r.source_counts.event_registration!==0)))throw Error('KX_TRANSFER_SCOPE');
 const registered=data.registered_participants??[];if(!Array.isArray(registered)||!registered.every(r=>transferId(r.id)&&text(r.name)&&text(r.status)))throw Error('KX_TRANSFER_SCOPE');
 return {...data,registered_participants:registered};
}
export function transferSelection(candidates,keys){
 const selected=candidates.filter(r=>keys.has(candidateKey(r)));
 if(!selected.length||selected.length>100||selected.length!==keys.size)throw Error('KX_TRANSFER_SELECTION');
 return selected.map(({source,id,source_version})=>({source,id,source_version}));
}
export function transferAllows(data,side,proposal,action){
 if(!proposal||(!data.enabled&&!data.withdrawals_only))return false;
 if(data.withdrawals_only&&action==='approve')return false;
 return side==='club'?action==='withdraw'&&proposal.can_withdraw===true: (data.can_review===true||data.withdrawals_only===true)&&['approve','reject','cancel'].includes(action)&&proposal['can_'+action]===true;
}
export function transferReceipt(data,key,action,proposalId,expectedRevision){
 const r=data?.receipt;
 if(!r||!eq(r.request_key,key)||r.operation!==action||!transferId(r.proposal_id)||!count(r.revision)||proposalId&&!eq(r.proposal_id,proposalId))throw Error('KX_TRANSFER_RECEIPT');
 const row=data.proposals.find(p=>p.id===r.proposal_id);if(!row){if(!(data.withdrawals_only&&proposalId&&['withdraw','reject','cancel'].includes(action)&&count(expectedRevision)&&r.revision===expectedRevision+1))throw Error('KX_TRANSFER_RECEIPT');}else if(row.revision<r.revision)throw Error('KX_TRANSFER_RECEIPT');
 return r;
}
