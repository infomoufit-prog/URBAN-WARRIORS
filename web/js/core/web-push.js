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
const COPY={
 es:['Notificaciones push','Activar en este dispositivo','Desactivar en este dispositivo','Bloqueadas en el navegador; cambia el permiso en Ajustes.','No disponible todavía.','Activadas en este dispositivo.','No se pudo confirmar; inténtalo de nuevo.'],
 en:['Push notifications','Enable on this device','Disable on this device','Blocked by your browser; change permission in Settings.','Not available yet.','Enabled on this device.','Could not confirm; try again.'],
 fr:['Notifications push','Activer sur cet appareil','Désactiver sur cet appareil','Bloquées par le navigateur ; modifiez les autorisations.','Pas encore disponible.','Activées.','Impossible de confirmer. Réessayez.'],
 pt:['Notificações push','Ativar neste dispositivo','Desativar neste dispositivo','Bloqueadas no navegador; altere a permissão nas definições.','Ainda indisponível.','Ativadas.','Não foi possível confirmar; tente novamente.'],
 it:['Notifiche push','Attiva su questo dispositivo','Disattiva su questo dispositivo','Bloccate dal browser; modifica i permessi nelle impostazioni.','Non ancora disponibile.','Attivate.','Impossibile confermare; riprova.'],
 de:['Push-Mitteilungen','Auf diesem Gerät aktivieren','Auf diesem Gerät deaktivieren','Vom Browser blockiert; Berechtigung in den Einstellungen ändern.','Noch nicht verfügbar.','Aktiviert.','Bestätigung fehlgeschlagen; erneut versuchen.'],
 th:['การแจ้งเตือนแบบพุช','เปิดใช้งานบนอุปกรณ์นี้','ปิดใช้งานบนอุปกรณ์นี้','เบราว์เซอร์ปิดกั้น โปรดเปลี่ยนสิทธิ์ในการตั้งค่า','ยังไม่พร้อมใช้งาน','เปิดใช้งานแล้ว','ยืนยันไม่ได้ โปรดลองอีกครั้ง'],
 fil:['Mga push notification','I-on sa device na ito','I-off sa device na ito','Na-block ng browser; baguhin ang pahintulot sa Settings.','Hindi pa available.','Naka-on.','Hindi nakumpirma; subukan muli.']
};
const CATEGORIES=['finance','classes','invitations','security','messages','events','marketing','other'];
const CATEGORY_COPY={
 es:['Cobros y pagos','Clases','Invitaciones','Seguridad','Mensajería','Eventos','Comunidad y comunicaciones','Otros avisos'],
 en:['Charges and payments','Classes','Invitations','Security','Messaging','Events','Community and announcements','Other alerts'],
 fr:['Frais et paiements','Cours','Invitations','Sécurité','Messagerie','Événements','Communauté et annonces','Autres alertes'],
 pt:['Cobranças e pagamentos','Aulas','Convites','Segurança','Mensagens','Eventos','Comunidade e avisos','Outros avisos'],
 it:['Quote e pagamenti','Lezioni','Inviti','Sicurezza','Messaggi','Eventi','Comunità e annunci','Altri avvisi'],
 de:['Beiträge und Zahlungen','Kurse','Einladungen','Sicherheit','Nachrichten','Veranstaltungen','Community und Mitteilungen','Andere Hinweise'],
 th:['ค่าใช้จ่ายและการชำระเงิน','คลาสเรียน','คำเชิญ','ความปลอดภัย','ข้อความ','กิจกรรม','ชุมชนและประกาศ','การแจ้งเตือนอื่น ๆ'],
 fil:['Mga singil at bayad','Mga klase','Mga imbitasyon','Seguridad','Mga mensahe','Mga kaganapan','Komunidad at mga anunsyo','Iba pang abiso']
};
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
