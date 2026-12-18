import assert from 'node:assert/strict';import fs from 'node:fs/promises';import vm from 'node:vm';
const c=vm.createContext({});
const m=new vm.SourceTextModule(await fs.readFile(process.env.KX_MESSAGE_CHANNEL_SOURCE || 'web/js/ui/conversation-ui.js','utf8'),{context:c});
const mocks={'../core/utils.js':{esc:v=>String(v).replaceAll('<','&lt;').replaceAll('>','&gt;')},'../core/state.js':{state:{session:{}}},'./icons.js':{icon:i=>'<svg data-icon="'+i+'"></svg>'},'../i18n/index.js':{getLocale:()=>'es',t:k=>k},'../i18n/messaging-overview-copy.js':{MESSAGING_OVERVIEW_COPY:{es:['Mensajería','Cuatro bandejas']}}};
await m.link(k=>new vm.SyntheticModule(Object.keys(mocks[k]),function(){for(const [n,v] of Object.entries(mocks[k]))this.setExport(n,v)},{context:c}));
await m.evaluate();
const {messagingCards,messagingChannelHeader}=m.namespace;
assert.doesNotMatch(messagingCards(),/hero-events|hero-group-messaging|club-groups/);
const all=messagingCards({showEvents:true,showGroups:true,eventCopy:{body:'Organización de eventos'}});
for(const [key,asset] of [['social','hero-social.webp'],['showcase','hero-showcase.webp'],['events','hero-events.webp'],['groups','hero-group-messaging.svg']]){
 await fs.access('web/assets/brand-heroes/'+asset);
 assert.ok(all.includes('kx-msg-'+key)&&all.includes(asset));
 assert.ok(all.includes('data-kx-messaging-unread="'+key+'"'));
 assert.match(messagingChannelHeader(key,'<button id="back">Volver</button>'),new RegExp('kx-msg-'+key));
 assert.match(messagingChannelHeader(key),/kx-messaging-channel-branded/);
 assert.doesNotMatch(messagingChannelHeader(key),/<img|hero-/);
}
assert.match(all,/data-kx-conversations-club-groups hidden/);
assert.match(all,/Organización de eventos/);
assert.match(messagingChannelHeader('events','<button id="back">Volver</button>',{title:'<evento>'}),/&lt;evento&gt;[\s\S]+id="back"/);
console.log('PASS Mensajería: cuatro assets propios, cabeceras distintas y ganchos de permisos, notificaciones y acciones preservados.');