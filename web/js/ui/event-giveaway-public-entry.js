import {mountEventGiveaway,readGiveawayLink,giveawayPreviewReady} from './event-giveaway-lifecycle.js';
import {giveawayCopy} from '../i18n/event-giveaway-lifecycle-copy.js';
import {getLocale} from '../i18n/index.js';
const host=document.getElementById('giveaway-preview'),link=readGiveawayLink(),locale=getLocale();
if(host&&link&&giveawayPreviewReady())mountEventGiveaway(host,{...link,readonly:true,sessionSource:()=>null,locale});
else if(host)host.textContent=giveawayCopy('unavailable',locale);
