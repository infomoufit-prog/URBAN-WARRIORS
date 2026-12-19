import {installUsageHelp} from './usage-help.js';
installUsageHelp({publicOnly:true,publicSurface:document.body?.dataset.assistSurface,locale:()=>document.documentElement.lang||'es'});
let observedLocale=document.documentElement.lang;
new MutationObserver(()=>{const next=document.documentElement.lang;if(next===observedLocale)return;observedLocale=next;window.dispatchEvent(new Event('kombax:localechange'));})
 .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
