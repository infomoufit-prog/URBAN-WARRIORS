import {accountContextKey} from './account-context.js';
const ID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ROLES=['direccion','secretaria','comunicacion'];
const TYPES=['noticia','cartel','clase','evento'];
const AUDIENCE=['todos','familias','monitores'];
const err=code=>{throw Object.assign(Error('KX_ASSIST_NOTICE_'+code),{code});};
export function noticeScope({session,workspace,tenantRef}={}){
 if(!ID.test(session?.id||'')||!ID.test(session?.club_id||'')||tenantRef!=='club:'+session.club_id||workspace?.profileId||session.support_mode||session.platform_legal_required||session.birth_date_required||['kombax','platform-admin','owner-support'].includes(session.scope)||!ROLES.includes(session.rol)||session.active_club_role&&session.active_club_role!==session.rol)return null;
 return {club:session.club_id,actor:session.id,role:session.rol,tenantRef,key:accountContextKey(session)};
}
const same=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b);
const clean=(s,max)=>{if(typeof s!=='string'||!s.trim()||s.trim().length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s))err('invalid');return s.trim()};
export const noticeImageAllowed=f=>typeof File!=='undefined'&&f instanceof File&&f.size>0&&f.size<=5*1024*1024&&['image/jpeg','image/png','image/webp','image/gif'].includes(f.type);
export function normalizeNoticeInput(fields,scope){
 if(!scope||!fields||Object.keys(fields).some(k=>!['title','body','audience','type'].includes(k))||!TYPES.includes(fields.type)||!AUDIENCE.includes(fields.audience))err('invalid');
 return Object.freeze({club_id:scope.club,id:null,tipo:fields.type,titulo:clean(fields.title,160),cuerpo:clean(fields.body,4000),audiencia:fields.audience,estado:'borrador',evento_fecha:null,ubicacion:'',imagen_url:''});
}
export function noticeIntent(question){
 const q=String(question||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
 if(/\b(?:no|nunca|elimina|borra|revoca)\b/.test(q)||!(/\b(?:crea|prepara|redacta|escribe|guardar|guarda|crear|redactar|preparar|haz)\b/.test(q)))return null;
 if(/\b(?:social|redes sociales)\b/.test(q)&&/\b(?:publicacion|post|contenido)\b/.test(q))return {kind:'social'};
 if(/\b(?:comunicacion|comunicado|aviso|anuncio|cartel|noticia)\b/.test(q))return {kind:'notice',type:/\bcartel\b/.test(q)?'cartel':'noticia'};
 return null;
}
async function nativeTransport(scope,check){
 const {client}=await import('./backend.js');check();if(client.session?.user?.id!==scope.actor)err('scope');await client.fresh();check();
 if(client.session?.user?.id!==scope.actor||!client.session.access_token)err('scope');
 const headers={apikey:client.key,Authorization:'Bearer '+client.session.access_token,'Content-Type':'application/json'},base=client.url;
 const assert=()=>{check();if(client.session?.user?.id!==scope.actor)err('scope')};
 async function send(path,body,options={}){
  assert();const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...headers,...options.headers},body:body===undefined?undefined:options.raw?body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});assert();if(!r.ok)err('server');const data=await r.json();assert();return data;
 }
 return {
  role:()=>send('/rest/v1/rpc/tiene_rol_club',{p_club_id:scope.club,p_roles:[scope.role]}),
  contract:()=>send('/rest/v1/rpc/app_runtime_contract_v160',{p_club_id:scope.club}),
  save:(payload,requestId)=>send('/rest/v1/rpc/app_mutate_v160',{p_operation:'publicacion.guardar',p_payload:payload,p_request_id:requestId}),
  verify:id=>send('/rest/v1/comunicaciones?'+new URLSearchParams({select:'id,club_id,tipo,titulo,cuerpo,audiencia,estado,imagen_url,creada_por,publicada_en,notificada_en',id:'eq.'+id,club_id:'eq.'+scope.club,limit:'2'})),
  upload:async(file,path)=>{await send('/storage/v1/object/club-public-media/'+path,file,{raw:true,headers:{'Content-Type':file.type,'x-upsert':'false'}});return base+'/storage/v1/object/public/club-public-media/'+path}
 };
}
export function createAssistNoticeDraft({getContext,isCurrent,transportFactory=nativeTransport,release=()=>globalThis.window?.UW_CONFIG?.release}){
 const scope=noticeScope(getContext());const check=()=>{if(isCurrent?.()!==true||!same(scope,noticeScope(getContext())))err('scope')};
 check();let version=0,pending=null;
 const edit=()=>{version++;pending=null;};
 const prepare=(fields,file=null)=>{
  check();if(file&&!noticeImageAllowed(file))err('invalid');edit();
  const draft=Object.freeze({preview:normalizeNoticeInput(fields,scope),attachment:file?Object.freeze({name:file.name,size:file.size}):null});
  pending={draft,file,version};return draft;
 };
 const confirm=async(draft,{confirmed=false,publicAssetConfirmed=false}={})=>{
  check();const selected=pending;if(!selected||selected.draft!==draft||selected.version!==version||confirmed!==true||selected.file&&publicAssetConfirmed!==true)err('confirmation');
  pending=null;const still=()=>{check();if(selected.version!==version)err('scope')};const tr=await transportFactory(scope,still);still();
  const verifyRole=async()=>{if(await tr.role()!==true)err('scope');still()};
  await verifyRole();const c=await tr.contract(),cfg=release();still();
  if(!cfg||c?.ok!==true||c.write_ready!==true||c.backend_version!==cfg.backendVersion||c.mutation_endpoint!=='app_mutate_v160'||Number(c.schema_epoch)!==Number(cfg.schemaEpoch)||!(c.operations||[]).includes('publicacion.guardar'))err('contract');
  const payload={...draft.preview};let uploaded=false;
  try{
   if(selected.file){
    const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[selected.file.type];
    const bytes=new Uint8Array(await selected.file.slice(0,12).arrayBuffer());still();const ascii=String.fromCharCode(...bytes);if(!(ext==='jpg'&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255||ext==='png'&&bytes[0]===137&&ascii.slice(1,4)==='PNG'||ext==='webp'&&ascii.slice(0,4)==='RIFF'&&ascii.slice(8,12)==='WEBP'||ext==='gif'&&/^GIF8[79]a/.test(ascii)))err('invalid');const path=scope.club+'/communications/'+crypto.randomUUID()+'.'+ext;
    payload.imagen_url=await tr.upload(selected.file,path);uploaded=true;still();
    const u=new URL(payload.imagen_url);if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!u.pathname.endsWith('/storage/v1/object/public/club-public-media/'+path))err('server');
   }
   await verifyRole();const requestId=crypto.randomUUID();const r=await tr.save(payload,requestId);still();
   const id=r?.data?.id;if(r?.ok!==true||r.backend_version!==cfg.backendVersion||r.operation!=='publicacion.guardar'||r.request_id!==requestId||!ID.test(id||''))err('unverified');
   const rows=await tr.verify(id);still();const row=rows?.[0];
   if(!Array.isArray(rows)||rows.length!==1||row.id!==id||row.club_id!==scope.club||row.creada_por!==scope.actor||row.estado!=='borrador'||row.publicada_en!=null||row.notificada_en!=null||row.tipo!==payload.tipo||row.titulo!==payload.titulo||row.cuerpo!==payload.cuerpo||row.audiencia!==payload.audiencia||(row.imagen_url||'')!==payload.imagen_url)err('unverified');
   return {id,verified:true,ok:true,status:'draft',attachment:uploaded};
  }catch(error){throw Object.assign(Error('KX_ASSIST_NOTICE_UNCONFIRMED'),{code:'unverified',attachmentMayRemain:uploaded});}
 };
 return {prepare,confirm,edit,cancel:edit};
}
