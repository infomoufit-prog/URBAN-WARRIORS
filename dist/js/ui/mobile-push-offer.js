export function eligiblePushSession(session){
 return Boolean(session?.id&&session.club_id&&session.scope!=='kombax'&&session.scope!=='platform-admin'&&!session.support_mode&&!session.platform_legal_required&&!session.birth_date_required);
}
export function nativePushStatus(native){
 try{return native?.getNotificationPermissionState?.()||'unsupported';}catch{return 'unsupported';}
}
export function offerMobilePush({session,native,anchor,storage=localStorage,ready=true}){
 const existing=document.getElementById('kx-mobile-push-offer');
 const status=nativePushStatus(native);
 if(!ready||!eligiblePushSession(session)||!anchor||status!=='prompt'||!native?.requestNotifications){existing?.remove();return;}
 const key='kx_mobile_push_offer_v1:'+session.id;
 try{if(storage.getItem(key)==='seen'){existing?.remove();return;}}catch{}
 if(existing?.dataset.offerKey===key)return;
 existing?.remove();
 const offer=document.createElement('section');
 offer.id='kx-mobile-push-offer';offer.className='kx-mobile-push-offer';offer.dataset.offerKey=key;offer.setAttribute('aria-labelledby','kx-mobile-push-title');
 offer.innerHTML='<div><strong id="kx-mobile-push-title">Avisos del club en tu móvil</strong><p>Recibe recordatorios de clases, comunicados y avisos de cobro. Los detalles de tus pagos se consultan dentro de Kombax.</p></div><div class="row-actions"><button type="button" class="btn btn-primary btn-sm" data-push-enable>Activar avisos</button><button type="button" class="btn btn-ghost btn-sm" data-push-later>Ahora no</button></div>';
 const dismiss=()=>{try{storage.setItem(key,'seen');}catch{}offer.remove();};
 offer.querySelector('[data-push-enable]').addEventListener('click',()=>{if(nativePushStatus(native)==='prompt')native.requestNotifications();dismiss();});
 offer.querySelector('[data-push-later]').addEventListener('click',dismiss);
 anchor.before(offer);
}
