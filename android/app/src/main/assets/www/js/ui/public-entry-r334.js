import {publicEntryCopy} from '../i18n/public-entry-r334-copy.js';
import {getLocale} from '../i18n/index.js';
import {esc} from '../core/utils.js';
export function publicEntryMarkup({area='home',signedIn=false}={}){
 const c=publicEntryCopy(getLocale());
 return `<aside class="kx-public-entry-r334" data-public-entry="${esc(area)}"><div><span class="page-kicker">${esc(c.free)}</span><h3>${esc(c.title)}</h3><p>${esc(c.body)}</p></div><div class="kx-public-entry-actions">${signedIn?'':`<button type="button" class="btn btn-primary" data-public-entry-register>${esc(c.register)}</button><button type="button" class="btn btn-ghost" data-public-entry-login>${esc(c.login)}</button>`}<button type="button" class="btn btn-ghost" data-public-entry-profile>${esc(c.profile)}</button></div></aside>`;
}
export function bindPublicEntry(host,{onAccount,onProfile}={}){
 for(const el of host?.querySelectorAll('[data-public-entry-register]')||[])el.onclick=()=>onAccount?.('register');
 for(const el of host?.querySelectorAll('[data-public-entry-login]')||[])el.onclick=()=>onAccount?.('login');
 for(const el of host?.querySelectorAll('[data-public-entry-profile]')||[])el.onclick=()=>onProfile?.();
}
