import {state} from './state.js';
import {accountContextKey,accountContextChanged} from './account-context.js';
// A read or confirmation belongs to the account, identity and view which opened it.
// A -> B -> A cannot validate an old asynchronous response.
let generation=0;
if(typeof window!=='undefined'){
 for(const event of [accountContextChanged,'kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'])window.addEventListener(event,()=>generation++);
}
export function captureCommerceContext({anchor=globalThis.document?.getElementById('main-view')?.lastElementChild||null}={}){
 const session=state.session, key=accountContextKey(session),ticket=generation;
 return ()=>Boolean(session?.id)&&!session.support_mode&&state.session===session&&key===accountContextKey(state.session)&&ticket===generation&&(!anchor||anchor.isConnected);
}
export function requireCommerceContext(valid){if(!valid())throw Error('KX_CONTEXT_CHANGED');}
export function checkoutDestination(raw){
 if(typeof raw!=='string')throw Error('KX_CHECKOUT_DESTINATION_INVALID');
 try{
  const u=new URL(raw);
  if(u.origin==='https://checkout.stripe.com'&&!u.username&&!u.password&&/^\/c\/pay\/[A-Za-z0-9_-]+$/.test(u.pathname)&&u.href===raw)return raw;
 }catch{}
 throw Error('KX_CHECKOUT_DESTINATION_INVALID');
}
export const checkoutEligible=value=>value?.eligible===true;
// Sensitive modal content must disappear immediately on context change, not only
// block a later button click. A suspended parent remains valid until explicit exit.
export function bindCommerceViewGuard(valid,modal){
 const wrap=modal?.wrap;if(!wrap||typeof window==='undefined')return;
 const events=[accountContextChanged,'kombax-identity-changed','kx-workspace-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
 let stopped=false;const cleanup=()=>{if(stopped)return;stopped=true;events.forEach(e=>window.removeEventListener(e,check));wrap.removeEventListener('kx:modal-before-close',cleanup);observer.disconnect();};
 const check=()=>{if(stopped)return;if(!valid()){cleanup();wrap.replaceChildren();if(typeof modal.discard==='function')modal.discard();else if(wrap.isConnected)modal.close?.();}else if(!wrap.isConnected&&!wrap.hasAttribute('data-kx-modal-suspended'))cleanup();};
 const observer=new MutationObserver(check);observer.observe(document.body,{childList:true,subtree:true});events.forEach(e=>window.addEventListener(e,check));wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});check();
 return cleanup;
}
