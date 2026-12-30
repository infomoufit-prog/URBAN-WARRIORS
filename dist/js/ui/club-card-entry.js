import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {clubCardDemoAvailable} from '../core/club-card-demo-model.js';
import {clubCardDemoCopy as DC} from '../i18n/club-card-demo-copy.js';
import {clubCardManager} from '../core/club-card-model.js';
import {releaseReady} from '../core/release-readiness.js';
import {clubCardCopy as C} from '../i18n/club-card-copy.js';
import {esc} from '../core/utils.js';
import {icon} from './icons.js';
import {card,quickRow,badge} from './components.js';

// Keep exactly one visible management entrance in Alumnos. Neither the
// explanation nor the action is shown outside the authorized workspace role.
const authorizedEntry=session=>clubCardManager(session)&&!['platform-admin','owner-support','kombax'].includes(session?.scope);
export function clubCardManagerEntryAvailable(session){
 return authorizedEntry(session)&&releaseReady('privateClubCards')&&releaseReady('privateClubCardWithdrawals');
}
export function clubCardManagerEntryHtml(session){
 if(!authorizedEntry(session))return '';
 const enabled=clubCardManagerEntryAvailable(session);
 const action=enabled?`<button type="button" class="btn btn-primary" id="club-private-card">${esc(C('manage'))}</button>`:badge(C('activationPending'),'warn');
 const help=enabled?'':`<div class="alert alert-info"><span>${esc(C('activationHelp'))}</span></div>`;
 const demo=clubCardDemoAvailable(session)?'<div class="row-actions"><button type="button" class="btn btn-ghost" id="club-private-card-demo">'+esc(DC(0))+'</button></div>':'';
 return card(C('title'),quickRow(icon('idCard'),C('private'),C('intro'),action)+help+demo);
}

export function bindClubCardDemoEntry(root=document,onError=()=>{}){
 root.querySelector('#club-private-card-demo')?.addEventListener('click',()=>{
  if(!clubCardDemoAvailable(state.session))return;
  const openingContext=accountContextKey(state.session);
  void import('./club-card-demo.js').then(m=>{if(openingContext===accountContextKey(state.session)&&clubCardDemoAvailable(state.session))m.openClubCardDemo();}).catch(onError);
 });
}
