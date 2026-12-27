import {accountContextKey} from './account-context.js';
import {releaseReady} from './release-readiness.js';
import {noticeScope} from './assist-notice-draft.js';
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const fail=()=>{throw Error('KX_ASSIST_EDITORIAL_DRAFT_UNVERIFIED')};
export function editorialScope(ctx,kind='social'){
 const n=noticeScope(ctx);
 if(n)return {...n,kind:'club',role:n.role};
 if(kind==='notice')return null;
 const {session,workspace,tenantRef}=ctx||{};
 if(!uuid.test(session?.id||'')||!uuid.test(workspace?.profileId||'')||session.club_id||session.support_mode||session.platform_legal_required||session.birth_date_required||['platform-admin','owner-support'].includes(session.scope)||tenantRef!=='profile:'+workspace.profileId||!['marca','federacion','competidor','profesional','media'].includes(workspace.type))return null;
 return {actor:session.id,tenantRef,role:workspace.type,kind:'profile',key:accountContextKey(session),profile:workspace.profileId};
}
const same=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b);
const clean=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))fail();return v.trim()};
async function pinned(scope,assert){
 const {client}=await import('./backend.js');assert();if(client.session?.user?.id!==scope.actor)fail();await client.fresh();assert();
 if(client.session?.user?.id!==scope.actor||!client.session.access_token)fail();
 const url=client.url,headers={apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':'application/json'};
 return async(name,args)=>{assert();if(client.session?.user?.id!==scope.actor)fail();const res=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers,body:JSON.stringify(args),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});assert();if(!res.ok)fail();const r=await res.json();assert();return r};
}
export function createEditorialDraftController({kind='social',getContext,isCurrent,transportFactory=pinned,enabled=()=>releaseReady('assistEditorialDrafts20233')}={}){
 if(!['social','notice'].includes(kind))fail();
 const scope=editorialScope(getContext?.(),kind),assert=()=>{if(enabled()!==true||isCurrent?.()!==true||!same(scope,editorialScope(getContext?.(),kind)))fail()};assert();
 const notice=kind==='notice',prefix='app_kx_assist_'+(notice?'notice':'social')+'_draft_',args=notice?{p_club:scope.club,p_role:scope.role}:{p_tenant_ref:scope.tenantRef,p_role:scope.role};
 let known=new Map(),pending=null,version=0,locked=false,identity=null;
 const verify=(r)=>{assert();if(r?.ok!==true||r.actor_id!==scope.actor||(notice?r.club_id!==scope.club:r.tenant_ref!==scope.tenantRef||!uuid.test(r.social_id)||identity&&r.social_id!==identity))fail();if(!notice)identity=r.social_id;return r};
 const invoke=async(op,p,guard=assert)=>{guard();const call=await transportFactory(scope,guard);guard();const result=await call(prefix+op+'_20233',{...args,...p});guard();return result};
 const list=async(id=null)=>{if(id&&!uuid.test(id))fail();const r=verify(await invoke('read',{p_id:id}));if(!Array.isArray(r.drafts)||r.drafts.length>25||r.drafts.some(d=>!uuid.test(d.id)||id&&d.id!==id||typeof (notice?d.cuerpo:d.body)!=='string'||(notice?!/^[a-f0-9]{32}$/.test(d.revision):!Number.isSafeInteger(d.revision)||d.revision<1)))fail();
  if(!id)known.clear();for(const d of r.drafts)known.set(d.id,Object.freeze({...d}));return r.drafts.map(d=>known.get(d.id));};
 const prepare=(fields,selected=null)=>{
  assert();if(locked||selected&&known.get(selected.id)!==selected||notice&&!selected)fail();
  const body=clean(fields.body,4000),safe=notice?{body,title:clean(fields.title,160),audience:fields.audience}: {body};
  if(notice&&!['todos','familias','monitores'].includes(safe.audience))fail();
  const p=Object.freeze({preview:Object.freeze(safe),selected,version:++version,request:crypto.randomUUID()});pending=p;return p;
 };
 const confirm=async(p,confirmed=false)=>{
  assert();if(locked||confirmed!==true||pending!==p||p.version!==version)fail();
  locked=true;pending=null;const guard=()=>{assert();if(version!==p.version)fail()};
  try{
   const fresh=p.selected?(await list(p.selected.id))[0]:null;guard();
   if(p.selected&&fresh?.revision!==p.selected.revision)fail();
   const payload=notice?{p_id:p.selected.id,p_revision:p.selected.revision,p_title:p.preview.title,p_body:p.preview.body,p_audience:p.preview.audience}:{p_request_id:p.request,p_body:p.preview.body,p_id:p.selected?.id||null,p_revision:p.selected?.revision||null};
   const result=verify(await invoke(notice?'edit':'save',payload,guard));
   if(!uuid.test(result.draft_id)||result.draft_id!==(p.selected?.id||p.request)||result.state!==(notice?'borrador':'draft')||result.body!==p.preview.body||notice&&(result.title!==p.preview.title||result.audience!==p.preview.audience)||!notice&&result.request_id!==p.request)fail();
   const row=(await list(result.draft_id))[0];guard();
   if(!row||row.revision!==result.revision||(notice?row.cuerpo:row.body)!==p.preview.body||notice&&(row.titulo!==p.preview.title||row.audiencia!==p.preview.audience))fail();
   return {id:row.id,verified:true,ok:true,kind,state:'draft'};
  }finally{locked=false;}
 };
 return {list,prepare,confirm,cancel(){version++;pending=null;known.clear();}};
}
