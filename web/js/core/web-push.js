import {WEB_PUSH_SETTINGS_COPY as COPY,WEB_PUSH_CATEGORY_COPY as CATEGORY_COPY} from '../i18n/web-push-copy.js';
// Web Push belongs to an authenticated account, not the current workspace.
// A grant from the browser is not proof of a registered server subscription.
export function webPushSupported(browser=globalThis){
  return !browser.UrbanWarriorsNative && browser.isSecureContext===true && !!browser.Notification && !!browser.PushManager && !!browser.navigator?.serviceWorker;
}
export function applicationKey(key){
  if(typeof key!=='string'||!/^B[A-Za-z0-9_-]{86}$/.test(key))throw Error('WEB_PUSH_KEY_INVALID');
  const bytes=Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));
  if(bytes.length!==65||bytes[0]!==4)throw Error('WEB_PUSH_KEY_INVALID');
  return bytes;
}
export async function activateWebPush({browser=globalThis,rpc,config,current,account}){
  if(!webPushSupported(browser)||!config?.enabled||!current())throw Error('WEB_PUSH_UNAVAILABLE');
  if(await browser.Notification.requestPermission()!=='granted')return false;
  if(!current())return false;
  const registration=await browser.navigator.serviceWorker.ready;
  if(!current())return false;
  const sub=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:applicationKey(config.public_key)});
  if(!current()){await sub.unsubscribe();return false;}
  try{
    const j=sub.toJSON();
    const out=await rpc('app_kx_web_push_register_v1',{p_subscription:j,p_account:account});
    if(!current()||out?.ok!==true)throw Error('WEB_PUSH_UNCONFIRMED');
    return true;
  }catch(e){try{await sub.unsubscribe()}catch{}throw e;}
}
export async function releaseWebPush({browser=globalThis,rpc}){
  if(!webPushSupported(browser))return;
  const reg=await browser.navigator.serviceWorker.getRegistration();
  const sub=await reg?.pushManager.getSubscription();
  if(!sub)return;
  // Even if offline or server release fails, stop delivery on this browser.
  try{await rpc('app_kx_web_push_release_v1',{p_endpoint:sub.endpoint});}
  finally{await sub.unsubscribe();}
}
const CATEGORIES=['finance','classes','invitations','security','messages','events','marketing','other'];
export function pushPreferences(value={}){
  return Object.fromEntries(CATEGORIES.map(k=>[k,value?.[k]!==false]));
}
export async function mountWebPushSettings(host,{rpc,current,locale='es',browser=globalThis,account,nativeAction=true}){
  const native=browser.UrbanWarriorsNative;
  if(!host||!current()||(!webPushSupported(browser)&&!native?.getNotificationPermissionState))return;
  const [title,on,off,blocked,unavailable,active,failed]=COPY[locale]||COPY.es;
  const root=document.createElement('section'), heading=document.createElement('strong'), button=document.createElement('button'), status=document.createElement('p');
  heading.textContent=title;button.type='button';button.className='btn btn-ghost btn-sm';button.textContent=on;button.disabled=true;status.setAttribute('role','status');
  const choices=document.createElement('div');choices.className='quick-list';choices.hidden=true;
  root.className='quick-list';root.append(heading,button,status,choices);if(native&&!nativeAction)button.hidden=true;host.append(root);
  let config=null,isActive=false;
  async function refresh(){
    if(!current()||!root.isConnected)return;
    if(native?.getNotificationPermissionState){
      const permission=String(native.getNotificationPermissionState()||'prompt');
      isActive=permission==='granted';button.textContent=isActive?title:on;button.disabled=false;status.textContent=isActive?active:'';
      choices.hidden=false;await renderChoices();return;
    }
    const reg=await browser.navigator.serviceWorker.getRegistration(),sub=await reg?.pushManager.getSubscription();
    if(!current()||!root.isConnected)return;
    const own=sub?await rpc('app_kx_web_push_status_v1',{p_endpoint:sub.endpoint}):null;
    if(!current()||!root.isConnected)return;
    isActive=own?.active===true;
    button.textContent=isActive?off:on;
    // Allow opt-out regardless of disabled server config or revoked browser permission.
    button.disabled=!(sub&&(isActive||browser.Notification.permission==='denied')) && (!config?.enabled||browser.Notification.permission==='denied'||!reg);
    status.textContent=browser.Notification.permission==='denied'?blocked:!config?.enabled?unavailable:isActive?active:'';
    choices.hidden=!isActive;
    if(isActive)await renderChoices();
  }
  async function renderChoices(){
      const prefs=pushPreferences(await rpc('app_kx_web_push_preferences_v1',{}));
      if(!current()||!root.isConnected)return;
      choices.replaceChildren();
      CATEGORIES.forEach((key,i)=>{
        const label=document.createElement('label'), input=document.createElement('input'), text=document.createElement('span');
        input.type='checkbox';input.checked=prefs[key];text.textContent=(CATEGORY_COPY[locale]||CATEGORY_COPY.es)[i];
        label.append(input,text);choices.append(label);
        input.addEventListener('change',async()=>{if(!current())return;input.disabled=true;
          try{const out=await rpc('app_kx_web_push_preferences_v1',{p_category:key,p_enabled:input.checked});if(!current()||out?.[key]!==input.checked)throw Error('PUSH_PREF_UNCONFIRMED');}
          catch{input.checked=!input.checked;status.textContent=failed;}finally{input.disabled=false;}
        });
      });
  }
  try{config=await rpc('app_kx_web_push_config_v1',{});await refresh()}catch{status.textContent=unavailable}
  button.addEventListener('click',async()=>{
    if(!current())return;
    button.disabled=true;
    try{
      if(native?.getNotificationPermissionState){const permission=String(native.getNotificationPermissionState()||'prompt');if(permission==='prompt')native.requestNotifications?.();else native.openNotificationSettings?.();setTimeout(()=>void refresh(),900);return;}
      if(isActive||browser.Notification.permission==='denied'){await releaseWebPush({browser,rpc});}
      else await activateWebPush({browser,rpc,config,current,account});
      await refresh();
    }catch{status.textContent=failed;button.disabled=false;}
  });
}
export function markPushSeen(rpc,source,scope,rows,current,visible=()=>document.visibilityState==='visible'){
  if(!current()||!visible()||!Array.isArray(rows))return;
  const times=rows.map(r=>Date.parse(r.created_at||r.creado_en)).filter(Number.isFinite);
  if(!times.length)return;
  void Promise.resolve().then(()=>current()&&visible()?rpc('app_kx_web_push_seen_v1',{p_source:source,p_scope:scope,p_until:new Date(Math.max(...times)).toISOString()}):null).catch(()=>{});
}
