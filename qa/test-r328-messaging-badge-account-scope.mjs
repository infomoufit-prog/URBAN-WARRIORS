import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import vm from 'node:vm';
const root = resolve(process.argv[2] || '.');
const source = await readFile(resolve(root, 'web/js/modules/kombax-social.js'), 'utf8');
const start = source.indexOf('function renderMessagingOverview(context={}){');
const end = source.indexOf('\nexport async function renderKombaxConversations(', start);
assert.ok(start !== -1 && end > start);
const script = new vm.Script(source.slice(start,end)+'\nrenderMessagingOverview(context);');
const pause = () => new Promise(resolve => setImmediate(resolve));
async function exercise({value, session={id:'a',scope:'kombax'}, context={}, detached=false, swapped=false, mutated=false, fail=false}){
 const badges=Object.fromEntries(['social','showcase','events','groups'].map(k=>[k,{hidden:true,textContent:''}]));
 const calls=[];
 let settle; const pending=new Promise((res,rej)=>{settle=fail?rej:res;});
 const state={session};
 const page={isConnected:true,querySelector(selector){return badges[selector.match(/"([^"]+)"/)[1]];}};
 const nop=()=>{};
 script.runInNewContext({
  state,context,document:{querySelector:()=>page},eventInboxCopy:()=>['','',''],getLocale:()=> 'es',
  eventInboxReady:()=>true,messagingCards:()=>'',esc:s=>s,setMainHtml:nop,messagingHeader:()=>'',subviewActions:()=>'',bindConversationChannelTabs:nop,
  bindSubviewActions:nop,t:(key,vars)=>vars?.count+' sin leer',repos:{kombaxSocial:{headerActivity:()=>{calls.push('social');return pending;}}}
 });
 if(swapped)state.session={id:session.id,scope:'kombax'}; if(detached)page.isConnected=false; if(mutated)state.session.scope='club';
 if(calls.length)settle(value);
 await pause();
 for(const kind of ['showcase','events','groups'])assert.deepEqual(badges[kind],{hidden:true,textContent:''});
 return {calls,social:badges.social};
}
for(const v of [[{message_unread:'900'}],{message_unread:900}]){
 assert.deepEqual(await exercise({value:v}),{calls:['social'],social:{hidden:false,textContent:'900 sin leer'}});
}
for(const v of [0,-5,2.1,Number.MAX_SAFE_INTEGER+1,null,undefined,'1foo',' 5','NaN',true]){
 assert.deepEqual((await exercise({value:{message_unread:v}})).social,{hidden:true,textContent:''});
}
assert.equal((await exercise({session:null})).calls.length,0);
assert.equal((await exercise({session:{id:'s',support_mode:true}})).calls.length,0);
assert.equal((await exercise({context:{profileId:'managed-profile'}})).calls.length,0);
assert.equal((await exercise({swapped:true,value:{message_unread:99}})).social.hidden,true);
assert.equal((await exercise({detached:true,value:{message_unread:99}})).social.hidden,true);
assert.equal((await exercise({fail:true,value:new Error('offline')})).social.hidden,true);
assert.equal((await exercise({session:{id:'s',scope:'club',club_id:'clubA'}})).calls.length,0);
assert.equal((await exercise({session:{id:'s',scope:'platform-admin'}})).calls.length,0);
assert.equal((await exercise({session:{id:'s',scope:'kombax',club_id:'clubA'}})).calls.length,0);
assert.equal((await exercise({session:{id:'s'}})).calls.length,0);
assert.equal((await exercise({mutated:true,value:{message_unread:99}})).social.hidden,true);
console.log('PASS R328: Social badge accepts valid totals, rejects malformed counts, suppresses stale requests and isolated/profile contexts; no invented values for absent channels.');
