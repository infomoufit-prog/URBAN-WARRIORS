import {ensureArenaStyles} from '../ui/arena-presentation.js';
import {copy} from '../i18n/arena-awards-copy.js';
import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {getLocale} from '../i18n/index.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {accountContextChanged} from '../core/account-context.js';
const kinds=['gold','silver','bronze','championship_belt','championship_title'];
export const arenaAwardsLabel=()=>C(0);
const C=i=>(copy[getLocale().split('-')[0]]||copy.en)[i];
const label=k=>C(2+kinds.indexOf(k));const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const text=(tag,value='')=>{const el=document.createElement(tag);el.textContent=String(value??'');return el};
const action=(title,fn,primary=false)=>{const b=text('button',title);b.type='button';b.className='btn '+(primary?'btn-primary':'btn-ghost');b.style.minHeight='44px';b.addEventListener('click',fn);return b};
const options=(control,pairs,value='')=>{control.replaceChildren();for(const [v,s] of [['',C(23)],...pairs]){const o=text('option',s);o.value=v;control.append(o)}control.value=value};
const field=(name,el)=>{const l=text('label',name);l.style.cssText='display:grid;gap:6px;min-width:0';el.setAttribute('aria-label',name);el.style.cssText='max-width:100%;min-height:44px;width:100%';l.append(el);return l};
const panel=()=>{const el=text('article');el.style.cssText='background:#181b22;border:1px solid #474c58;border-radius:12px;padding:12px;display:grid;gap:8px;min-width:0;overflow-wrap:anywhere';return el};
export async function openArenaAwards({eventId,name='',clubId=null,federationId=null,year=null,isCurrent=()=>true}={}){
 if(!uuid(eventId)||!isCurrent()||!releaseReady('arenaAwards20255')||(clubId&&(!uuid(clubId)||!uuid(federationId)||!Number.isInteger(year))))return;
 ensureArenaStyles();
 const modal=openDetail({title:C(0),subtitle:name,width:'820px',closeMode:'back',body:'<section data-kx-arena-awards></section>'});
 const host=modal.wrap.querySelector('[data-kx-arena-awards]');host.style.cssText='display:grid;gap:12px;min-width:0;overflow-wrap:anywhere';
 let closed=false,busy=false,data=null,pending=null,note='',editing=null;
 const valid=()=>!closed&&host.isConnected&&isCurrent()&&releaseReady('arenaAwards20255');
 const events=['kombax-identity-changed',workspaceIdentityChanged,accountContextChanged];
 const cleanup=()=>{closed=true;data=null;editing=null;pending=null;events.forEach(e=>window.removeEventListener(e,closeContext))};
 function closeContext(){host.replaceChildren();cleanup();discardModalLayer(modal.wrap)}
 events.forEach(e=>window.addEventListener(e,closeContext));modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const request=async(op,p={})=>{if(!valid())throw Error();const args={p_event:eventId,p_action:op,p};const r=await (op==='list'?backend.globalReadRpc('app_kx_arena_award_review',args):backend.globalWriteRpc('app_kx_arena_award_review',args,valid));if(!valid())throw Error();return r};
 async function load(){if(!valid()||busy)return;busy=true;host.replaceChildren(text('p','…'));try{
 const r=await request('list',clubId?{club:clubId,federation:federationId,year}:{});
 if(r?.private!==true||r.event!==eventId||typeof r.can_manage!=='boolean'||typeof r.can_issue!=='boolean'||clubId&&(r.can_manage||r.can_issue)||!Array.isArray(r.entries)||!Array.isArray(r.bouts)||!Array.isArray(r.titles)||!r.entries.every(e=>uuid(e.id)&&uuid(e.recipient)&&uuid(e.bout)&&kinds.includes(e.kind)&&Number.isSafeInteger(e.revision)&&typeof e.current==='boolean'&&['organizer','federation_at_issuance'].includes(e.provenance))||!r.bouts.every(b=>uuid(b.id)&&uuid(b.a)&&uuid(b.b))||!r.titles.every(x=>uuid(x.id)&&uuid(x.bout)&&uuid(x.recipient)&&kinds.slice(3).includes(x.kind)))throw Error();
 data=r;paint();
 }catch{data=null;if(valid())host.replaceChildren(text('p',C(20)),action(C(15),()=>void load()))}finally{busy=false}}
 async function mutate(op,p){if(!valid()||busy||!data?.can_manage||!window.confirm(C(19)))return;const key=JSON.stringify([op,p]);if(pending&&pending.key!==key){note=C(21);paint();return}pending??={key,request:crypto.randomUUID()};busy=true;host.replaceChildren(text('p','…'));
 try{const r=await request(op,{...p,request:pending.request,confirm:true});if(r?.private!==true||r.event!==eventId||!uuid(r.entry)||r.revision!==p.revision+1)throw Error();pending=null;editing=null;note='';}
 catch{note=C(21)}finally{busy=false;if(valid())await load()}}
 function form(){const el=panel(),old=editing?data.entries.find(x=>x.id===editing):null;el.append(text('h3',old?C(24):C(8)));const kind=text('select'),bout=text('select'),recipient=text('select'),title=text('select');
 const fields=[field(C(11),kind),field(C(9),bout),field(C(10),recipient),field(C(12),title)];
 options(kind,kinds.map(k=>[k,label(k)]),old?.kind||'gold');options(bout,data.bouts.map(b=>[b.id,b.a_name+' / '+b.b_name+' · '+b.category]),old?.bout||'');
 const sync=()=>{const b=data.bouts.find(x=>x.id===bout.value);options(recipient,b?[[b.a,b.a_name],[b.b,b.b_name]]:[],old?.recipient||'');const titled=kinds.slice(3).includes(kind.value);fields[3].hidden=!titled;fields[3].style.display=titled?'grid':'none';options(title,titled?data.titles.filter(t=>t.kind===kind.value&&t.bout===bout.value&&t.recipient===recipient.value).map(t=>[t.id,t.label]):[],old?.title_entry||'')};
 kind.onchange=bout.onchange=sync;recipient.onchange=()=>{options(title,data.titles.filter(t=>t.kind===kind.value&&t.bout===bout.value&&t.recipient===recipient.value).map(t=>[t.id,t.label]),old?.title_entry||'')};sync();
 el.append(...fields,action(old?C(13):C(8),()=>{if(!uuid(bout.value)||!uuid(recipient.value)||!kinds.includes(kind.value)||kinds.slice(3).includes(kind.value)&&!uuid(title.value))return;void mutate(old?'correct':'issue',{entry:old?.id??null,revision:old?.revision??0,kind:kind.value,bout:bout.value,recipient:recipient.value,title_entry:title.value||null})},true));return el}
 function paint(){if(!valid()||!data)return;host.replaceChildren(text('p',C(1)),action(C(15),()=>{pending=null;note='';void load()}));if(note){const s=text('p',note);s.setAttribute('role','status');host.append(s)}
 const grid=text('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,104px),1fr));gap:7px';const current=data.entries.filter(x=>x.current===true);
 for(const k of kinds){const box=panel();box.append(text('small',label(k)),text('h3',current.filter(x=>x.kind===k).length));grid.append(box)}host.append(grid);
 if(!current.length)host.append(text('p',C(7)));if(data.can_issue)host.append(form());else if(data.can_manage)host.append(text('p',C(22)));
 for(const r of data.entries){const box=panel();box.append(text('h3',[label(r.kind),r.title_label].filter(Boolean).join(' · ')),text('p',[r.recipient_name,r.discipline,r.category].filter(Boolean).join(' · ')),text('small',C(r.provenance==='federation_at_issuance'?17:16)));if(!r.current)box.append(text('strong',C(18)));if(data.can_manage){const buttons=text('div');buttons.style.cssText='display:flex;flex-wrap:wrap;gap:6px';if(data.can_issue)buttons.append(action(C(24),()=>{editing=r.id;paint()}));buttons.append(action(C(14),()=>void mutate('revoke',{entry:r.id,revision:r.revision})));box.append(buttons)}host.append(box)}
 }
 await load();
}
