import {installUsageHelp} from './usage-help.js';
installUsageHelp({publicOnly:true,locale:()=>document.documentElement.lang||'es'});
new MutationObserver(()=>window.dispatchEvent(new Event('kombax:localechange')))
 .observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
