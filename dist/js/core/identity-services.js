// A beneficiary is not a payer, and a plan does not grant a role.
// This projection is read-only. Server RPCs remain authoritative for every operation.
const rows=v=>Array.isArray(v)?v:[];
const clean=v=>String(v??'').trim();
const inactive=new Set(['suspendido','suspended','cerrado','closed','archivado','archived','inactivo','inactive']);
export const serviceSubjectKey=(type,id)=>JSON.stringify([clean(type),clean(id)]);
export function identityServiceSubjects({managedClubs=[],profiles=[],settings=[],supportMode=false}={}){
 if(supportMode)return [];
 const archived=new Set(rows(settings).filter(x=>x.archived===true).map(x=>clean(x.profile_id)));
 const subjects=new Map();
 const add=(type,id,name,audience)=>{id=clean(id);if(!id)return;const key=serviceSubjectKey(type,id);if(!subjects.has(key))subjects.set(key,{key,type,id,name:clean(name),audience});};
 for(const c of rows(managedClubs))if(c&&c.activo!==false&&!inactive.has(clean(c.estado)))add('club',c.club_id,c.nombre_publico||c.nombre,'club');
 for(const p of rows(profiles))if(p&&p.activo!==false&&!archived.has(clean(p.id))&&!inactive.has(clean(p.estado))&&!inactive.has(clean(p.workflow_estado)))add('direct_profile',p.id,p.nombre_publico,({marca:'brand',federacion:'federation'})[p.tipo]||p.tipo);
 return [...subjects.values()];
}
export function projectCommercialContext(subject,value){
 // A response without the exact identity, or a failed RPC, must not mean "no plan".
 if(!subject||!value||value.subject_type!==subject.type||clean(value.subject_id)!==subject.id||!Object.hasOwn(value,'plan_code'))return {verified:false};
 if(value.plan_code!==null&&(typeof value.plan_code!=='string'||!clean(value.plan_code)))return {verified:false};
 return {verified:true,plan:value.plan_code,pending:Array.isArray(value.pending_plan_requests)?value.pending_plan_requests.length:null,commerce:typeof value.commerce_active==='boolean'?value.commerce_active:null};
}
export function projectCapabilities(value){
 if(!Array.isArray(value))return {verified:false};
 if(value.some(x=>!x||!clean(x.capacidad_clave||x.clave)))return {verified:false};
 return {verified:true,keys:[...new Set(value.map(x=>clean(x.capacidad_clave||x.clave)))].sort()};
}
export function ownedBillingRows(value,subjects=[]){
 const names=new Map(subjects.map(x=>[x.key,x.name]));
 // Keep the existing payer's historical subscriptions separate, even if a beneficiary has since been archived.
 return rows(value).filter(x=>x&&['club','direct_profile'].includes(x.subject_type)&&clean(x.subject_id)).map(x=>({...x,subject_name:names.get(serviceSubjectKey(x.subject_type,x.subject_id))||''}));
}
export async function readIdentityServices(subject,{context,capabilities}){
 const [commercial,caps]=await Promise.all([
  Promise.resolve().then(()=>context(subject.type,subject.id)).catch(()=>null),
  subject.type==='direct_profile'?Promise.resolve().then(()=>capabilities(subject.id)).catch(()=>null):null
 ]);
 return {commercial:projectCommercialContext(subject,commercial),capabilities:subject.type==='direct_profile'?projectCapabilities(caps):null};
}
