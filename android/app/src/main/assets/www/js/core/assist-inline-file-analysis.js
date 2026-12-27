// Compact chat analysis uses the existing private MIGRATION transport. No direct
// provider call, public upload, import, arbitrary RPC, or automatic retry.
const MiB=1024*1024,uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const supported=new Set(['pdf','xlsx','csv','jpg','jpeg','png','webp']);
const fail=code=>{throw Error(code)};
const number=v=>(typeof v==='number'||typeof v==='string'&&v.trim()!=='')&&Number.isFinite(Number(v))?Number(v):NaN;
export function inlineAnalysisBatch(inspection){
 if(inspection?.ok!==true||!Array.isArray(inspection.files)||!Array.isArray(inspection.rows)||inspection.files.length!==inspection.rows.length||!inspection.files.length||inspection.files.length>8||inspection.total>32*MiB||inspection.rows.some(r=>!supported.has(r.type)||r.localReview?.status==='unreadable'||!r.localReview))return null;
 const bytes=inspection.files.reduce((sum,f)=>sum+Number(f.size),0);if(!Number.isFinite(bytes)||bytes!==inspection.total||bytes<=0||bytes>32*MiB)return null;
 return Object.freeze({files:Object.freeze([...inspection.files]),count:inspection.files.length,bytes,estimate:Math.min(300,20+inspection.files.length*20+Math.ceil(bytes/MiB)*5)});
}
function exactTicket(rows,ticket,tenant){return Array.isArray(rows)&&rows.some(row=>row.ticket_id===ticket&&row.tenant_ref===tenant&&row.category==='MIGRATION');}
function exactPreview(preview,ticket,ids){return preview?.ticket_id===ticket&&preview.import_requires_confirmation===true&&preview.files_total===ids.length&&Array.isArray(preview.files)&&preview.files.length===ids.length&&new Set(preview.files.map(f=>f.file_id)).size===ids.length&&preview.files.every(f=>ids.includes(f.file_id));}
export function createInlineFileAnalysis({ops,tenantRef,userId,isCurrent,authenticate,prompt}){
 let ticket='',fileIds=[],batch=null,running=false,stageAttempted=false,analysisAttempted=false,ready=false;
 const assert=()=>{if(!isCurrent()||!userId||!tenantRef)fail('scope');};
 const auth=async()=>{assert();if(await authenticate()!==true)fail('scope');assert();};
 const read=async fn=>{assert();const result=await fn();assert();return result;};
 const ticketAllowed=async()=>{await auth();if(!ticket||!exactTicket(await read(()=>ops.tickets(tenantRef,100)),ticket,tenantRef))fail('scope');};
 async function eligibility(initial,needed){
  await auth();const [status,guide,credits,dashboard]=await read(()=>Promise.all([ops.managementStatus(tenantRef),ops.guideAccess(tenantRef),ops.aiCredits(tenantRef),ops.dashboard(tenantRef)]));
  if(status?.ok!==true||status.management!=='20231'||status.tenant_ref!==tenantRef||status.user_id!==userId)fail('scope');
  if(status.ai_configured!==true)fail('configuration');
  if(guide?.allowed!==true||credits?.tenant_ref!==tenantRef||credits.trial!==false)fail('permission');
  const available=number(credits.available);if(!Number.isFinite(available)||available<needed||available<=0)fail('credits');
  const m=dashboard?.migration;if(!m||!Number.isFinite(number(m.remaining))||!Number.isFinite(Date.parse(m.valid_until))||Date.parse(m.valid_until)<=Date.now())fail('allowance');
  if(initial){if(number(m.remaining)<=0)fail('allowance');const max=number(m.documents_max),used=number(m.documents_used),mbMax=number(m.mb_max),mbUsed=number(m.mb_used);if(![max,used,mbMax,mbUsed].every(Number.isFinite)||max<0||used<0||mbMax<0||mbUsed<0||max>0&&used+batch.count>max||mbMax>0&&mbUsed+batch.bytes/MiB>mbMax)fail('allowance');}
  return available;
 }
 async function inspect(inspection){if(stageAttempted||running)fail('scope');batch=inlineAnalysisBatch(inspection);if(!batch)fail('unsupported');const available=await eligibility(true,batch.estimate);return {available,estimate:batch.estimate,count:batch.count};}
 async function stage({confirmed,progress}={}){
  if(running||stageAttempted||!batch||confirmed!==true)fail('scope');running=true;stageAttempted=true;
  try{await eligibility(true,batch.estimate);await auth();const created=await read(()=>ops.createTicket({category:'MIGRATION',subject:'KOMBAX Assist',module:'migration',tenant_ref:tenantRef},isCurrent));if(typeof created?.ticket_id!=='string'||!created.ticket_id)fail('unverified');ticket=created.ticket_id;await ticketAllowed();
   const rows=await read(()=>ops.stageMigrationFiles(ticket,batch.files,step=>{if(isCurrent())progress?.(step);},()=>isCurrent()));
   if(!Array.isArray(rows)||rows.length!==batch.count||rows.some(row=>row?.ok!==true||row.ticket_id!==ticket||row.status!=='STAGED'||!uuid.test(String(row.file_id||'')))||new Set(rows.map(r=>r.file_id)).size!==rows.length)fail('unverified');fileIds=rows.map(r=>r.file_id);batch=null;
   const preview=await read(()=>ops.migrationPreview(ticket));if(!exactPreview(preview,ticket,fileIds)||preview.files_pending!==fileIds.length||preview.files.some(f=>f.status!=='STAGED'))fail('unverified');ready=true;
   return {count:fileIds.length};
  }finally{running=false;}
 }
 async function analysisStatus(){if(!ready||running||analysisAttempted)fail('scope');await ticketAllowed();const [preview,job]=await read(()=>Promise.all([ops.migrationPreview(ticket),ops.migrationJob(ticket)]));if(!exactPreview(preview,ticket,fileIds)||preview.files.some(f=>f.status!=='STAGED')||preview.files_pending!==fileIds.length||job?.files!==fileIds.length||job.pending!==fileIds.length)fail('unverified');const hold=number(job.next_reservation_max);if(!Number.isFinite(hold)||hold<=0||hold>300)fail('unverified');const available=await eligibility(false,hold);return {available,hold,count:fileIds.length};}
 async function analyze({confirmed,expectedHold}={}){
  if(confirmed!==true||running||analysisAttempted||!ready)fail('scope');const state=await analysisStatus();if(state.hold!==expectedHold)fail('changed');if(running||analysisAttempted)fail('scope');running=true;analysisAttempted=true;
  try{await ticketAllowed();await auth();const result=await read(()=>ops.chat(ticket,prompt,'management',crypto.randomUUID(),[],{assertCurrent:isCurrent}));if(result?.ok!==true||result.ticket_id!==ticket||typeof result.message!=='string'||!Number.isInteger(result.files_processed)||result.files_processed<=0||result.files_processed>fileIds.length)fail('unverified');const after=await read(()=>ops.migrationPreview(ticket));if(!exactPreview(after,ticket,fileIds)||!Number.isInteger(after.files_analyzed)||after.files_analyzed<1||after.files_analyzed>fileIds.length||!Number.isInteger(after.needs_review)||after.needs_review<0||after.needs_review>fileIds.length)fail('unverified');
   return {message:result.message,count:fileIds.length,analyzed:after.files_analyzed,review:after.needs_review};
  }finally{running=false;}
 }
 return {inspect,stage,analysisStatus,analyze,hasTicket:()=>Boolean(ticket),reviewTicket:async()=>{await ticketAllowed();return ticket;}};
}
