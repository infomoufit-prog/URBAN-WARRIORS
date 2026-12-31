import {client} from '../core/backend.js';
import {state} from '../core/state.js';
import {ownerPersonalMfaCopy as copy} from '../i18n/owner-personal-mfa-copy.js';

const FRIENDLY_NAME='KOMBAX Owner personal';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function claims(token){
 try{const part=String(token||'').split('.')[1];if(!part)return {};return JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(part.length/4)*4,'=')));}catch{return {};}
}
const ownerSession=s=>Boolean(s?.id&&s.scope==='platform-admin'&&s.platform_admin===true&&s.platform_level==='owner'&&!s.support_mode);
const sameAuth=(s,id,sid)=>Boolean(s?.access_token&&String(s.user?.id)===id&&String(claims(s.access_token).sub)===id&&String(claims(s.access_token).session_id)===sid);
const factors=user=>Array.isArray(user?.factors)?user.factors.filter(f=>f?.factor_type==='totp'&&uuid.test(String(f.id))&&['verified','unverified'].includes(f.status)):[];
const n=(tag,text,className)=>{const a=document.createElement(tag);if(text)a.textContent=text;if(className)a.className=className;return a;};
const button=(text,handler)=>{const b=n('button',text,'btn btn-primary btn-sm');b.type='button';b.addEventListener('click',handler);return b;};
const qrImage=raw=>{const svg=String(raw||'').trim();if(/^<svg[\s>]/i.test(svg)&&svg.length<=100000)return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);if(/^data:image\/svg\+xml(?:;charset=utf-8|;utf8|;base64)?,/i.test(svg)&&svg.length<=150000)return svg;return '';};

// Personal TOTP only. Supabase Auth returns the actual elevated session; no application
// policy mutation, no raw error logging, no credentials cached by this view.
export function mountOwnerPersonalMfa(el,{valid=()=>true,onDone=()=>{}}={}){
 if(!el||!valid()||!ownerSession(state.session))return;
 const initial=state.session,id=String(initial.id),sid=String(claims(client.session?.access_token).session_id||'');
 if(!uuid.test(id)||!uuid.test(sid)||!sameAuth(client.session,id,sid))return;
 let generation=0,stopped=false,busy=false;
 const context=()=>!stopped&&el.isConnected&&valid()&&state.session===initial&&ownerSession(state.session)&&sameAuth(client.session,id,sid);
 const check=g=>()=>context()&&g===generation;
 const cleanup=()=>{if(stopped)return;stopped=true;generation++;el.replaceChildren();observer.disconnect();for(const ev of events)window.removeEventListener(ev,checkContext);window.removeEventListener('pagehide',cleanup);};
 const checkContext=()=>{if(!context())cleanup();};
 const events=['kombax-account-context-changed','kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
 const observer=new MutationObserver(checkContext);
 observer.observe(document.body,{childList:true,subtree:true});for(const ev of events)window.addEventListener(ev,checkContext);window.addEventListener('pagehide',cleanup);
 const shell=()=>{const section=n('section',null,'kx-platform-section');section.append(n('h4',copy('title')),n('p',copy('explanation'),'muted'));el.replaceChildren(section);return section;};
 const fail=()=>{if(!context())return;const s=shell();s.append(n('p',copy('unavailable'),'muted'),button(copy('retry'),start));};
 const cancel=()=>{generation++;if(context())showStart();};
 const finish=g=>{busy=false;if(context()&&g!==generation)showStart();};
 const showStart=()=>{if(!context())return;const s=shell(),launch=button(copy('launch'),start);launch.disabled=busy;s.append(n('p',copy('intro'),'muted'),launch);if(busy)s.append(n('p',copy('waiting'),'muted'));};
 const userInfo=async(g)=>{
  const guard=check(g);
  if(!guard())throw Error('context');
  // Server confirms the real, unexpired privileged session, not a local UI role.
  const owner=await client.rpc('app_kombax_platform_context_v055',{},guard);
  if(!guard()||owner?.authorized!==true||owner?.nivel!=='owner'||!(Date.parse(owner.expires_at)>Date.now()))throw Error('context');
  const user=await client.request('/auth/v1/user',{method:'GET',assertCurrent:guard},false);
  if(!guard()||String(user?.id)!==id)throw Error('context');
  return user;
 };
 const complete=async(g)=>{
  if(!check(g)()||claims(client.session?.access_token).aal!=='aal2')throw Error('context');
  // Confirm the updated session directly through the backend. No policy switch.
  await client.fresh();await userInfo(g);
  if(!check(g)()||claims(client.session?.access_token).aal!=='aal2')throw Error('context');
  const s=shell();s.append(n('p',copy('success'),'muted'));
  try{await onDone();}catch{}finally{if(!context())cleanup();}
 };
 async function start(){
  if(!context()||busy)return;
  const g=++generation;busy=true;const s=shell();s.append(n('p',copy('waiting'),'muted'),button(copy('cancel'),cancel));
  try{
   const user=await userInfo(g);
   if(!check(g)())return;
   if(claims(client.session?.access_token).aal==='aal2'){await complete(g);return;}
   showChoices(g,factors(user));
  }catch{if(check(g)())fail();}
  finally{finish(g);}
 }
 function showChoices(g,all){
  if(!check(g)())return;
  const s=shell();s.append(n('p',copy('intro'),'muted'));
  const verified=all.filter(f=>f.status==='verified'),pending=all.filter(f=>f.status==='unverified');
  verified.forEach((f,i)=>s.append(button(copy('existing')+(verified.length>1?' '+(i+1):''),()=>showCode(g,f.id,null,false))));
  // Pending factors can be resumed if the Owner already saved their key. Never
  // delete pre-existing verified factors; discard is offered only for a personal pending setup.
  pending.forEach((f,i)=>s.append(button(copy('pending')+(pending.length>1?' '+(i+1):''),()=>showCode(g,f.id,null,f.friendly_name===FRIENDLY_NAME))));
  if(!verified.length&&!pending.some(f=>f.friendly_name===FRIENDLY_NAME))s.append(button(copy('add'),()=>enroll(g)));
  s.append(button(copy('cancel'),cancel));
 }
 async function enroll(g){
  if(!check(g)()||busy)return;
  busy=true;const s=shell();s.append(n('p',copy('waiting'),'muted'),button(copy('cancel'),cancel));
  try{
   const user=await userInfo(g);
   if(!check(g)())return;
   if(factors(user).some(f=>f.status==='verified'||f.friendly_name===FRIENDLY_NAME)){showChoices(g,factors(user));return;}
   const response=await client.request('/auth/v1/factors',{method:'POST',body:JSON.stringify({factor_type:'totp',friendly_name:FRIENDLY_NAME}),assertCurrent:check(g)},false);
   if(!check(g)())return;
   const factorId=String(response?.id||''),secret=String(response?.totp?.secret||''),qr=qrImage(response?.totp?.qr_code);
   if(!uuid.test(factorId)||!(/^[A-Z2-7]{16,128}={0,6}$/i.test(secret)||qr))throw Error('unconfirmed');
   busy=false;showCode(g,factorId,{secret:/^[A-Z2-7]{16,128}={0,6}$/i.test(secret)?secret:'',qr},true);
  }catch{if(check(g)())fail();}
  finally{finish(g);}
 }
 function showCode(g,factorId,setup,discardable){
  if(!check(g)()||busy)return;
  const section=shell();
  if(setup){
   section.append(n('p',copy('scan')));
   if(setup.qr){const img=n('img');img.src=setup.qr;img.alt=copy('qr');img.style.cssText='max-width:min(230px,100%);height:auto;display:block;background:white;padding:8px;box-sizing:border-box';section.append(img);}
   if(setup.secret){const details=n('details'),summary=n('summary',copy('manual')),key=n('code',setup.secret);key.style.overflowWrap='anywhere';key.style.userSelect='all';details.append(summary,key);section.append(details);}setup.secret='';setup.qr='';
  }else if(discardable)section.append(n('p',copy('pendingHint'),'muted'));
  const form=n('form',null,'form-grid');form.style.gridTemplateColumns='minmax(0,1fr)';
  const label=n('label',copy('code'),'field full'),code=n('input');code.type='text';code.inputMode='numeric';code.autocomplete='one-time-code';code.maxLength=6;code.pattern='[0-9]{6}';code.required=true;code.spellcheck=false;label.append(code);
  const error=n('p',null,'muted');error.setAttribute('role','status');error.setAttribute('aria-live','polite');
  const submit=n('button',copy('verify'),'btn btn-primary btn-sm');submit.type='submit';const controls=n('div',null,'row-actions');controls.append(submit,button(copy('cancel'),cancel));form.append(label,controls,error);section.append(form);
  if(discardable){
   const label=n('label',null,'field full'),ack=n('input');ack.type='checkbox';label.append(ack,document.createTextNode(' '+copy('discardConfirm')));const discard=button(copy('discard'),async()=>{
    if(!check(g)()||busy||!ack.checked)return;busy=true;discard.disabled=true;
    try{
     const user=await userInfo(g),f=factors(user).find(x=>x.id===factorId);
     if(!check(g)()||f?.status!=='unverified'||f.friendly_name!==FRIENDLY_NAME||claims(client.session?.access_token).aal!=='aal1')throw Error('context');
     await client.request('/auth/v1/factors/'+encodeURIComponent(factorId),{method:'DELETE',assertCurrent:check(g)},false);
     if(!check(g)())return;
     const after=factors(await userInfo(g));if(after.some(x=>x.id===factorId))throw Error('unconfirmed');
     showChoices(g,after);
    }catch{if(check(g)())fail();}finally{finish(g);}
   });discard.disabled=true;ack.addEventListener('change',()=>discard.disabled=!ack.checked||busy);section.append(label,discard);
  }
  form.addEventListener('submit',async e=>{
   e.preventDefault();e.stopPropagation();
   if(!check(g)()||busy||!/^\d{6}$/.test(code.value))return;
   const digits=code.value;code.value='';busy=true;submit.disabled=true;error.textContent=copy('waiting');
   try{
    const guard=check(g);const user=await userInfo(g);if(!factors(user).some(f=>f.id===factorId))throw Error('context');
    const challenge=await client.request('/auth/v1/factors/'+encodeURIComponent(factorId)+'/challenge',{method:'POST',body:JSON.stringify({channel:null}),assertCurrent:guard},false);
    if(!guard()||!uuid.test(String(challenge?.id)))throw Error('unconfirmed');
    const response=await client.request('/auth/v1/factors/'+encodeURIComponent(factorId)+'/verify',{method:'POST',body:JSON.stringify({challenge_id:challenge.id,code:digits}),assertCurrent:guard},false);
    if(!guard())return;
    // The returned token must be issued for the exact current user AND Auth
    // session, with actual AAL2. Never retain QR/OTP or write elevated credentials.
    const source=response?.session?.access_token?response.session:response;
    const tokenClaims=claims(source?.access_token);
    if(!source?.refresh_token||String(source?.user?.id)!==id||String(tokenClaims.sub)!==id||String(tokenClaims.session_id)!==sid||tokenClaims.aal!=='aal2'||!(Number(tokenClaims.exp)>Math.floor(Date.now()/1000)))throw Error('unconfirmed');
    client.adoptOwnerMfaSession({...source,expires_at:Number(tokenClaims.exp)},guard);
    if(!guard())return;
    await complete(g);
   }catch{
    if(check(g)()){
     if(claims(client.session?.access_token).aal==='aal2')fail();
     else{error.textContent=copy('codeError');submit.disabled=false;code.focus();}
    }
   }finally{finish(g);}
  });
  code.focus();
 }
 showStart();
 return {dispose:cleanup};
}
