import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {qaOptions} from '../core/owner-qa-review-model.js';
import {ownerQaCopy as Q} from '../i18n/owner-qa-review-copy.js';
import {getLocale} from '../i18n/index.js';
import {ownerWorkCopy as C} from '../i18n/owner-work-center-copy.js';
const aspects=['frontend','backend','protection','qa'];
const dossierFamilies={federation:['Federación','Licencias'],finance:['Finanzas'],events:['Events','Eventos'],showcase:['Showcase'],messaging:['Mensajería'],sports_fiche:['Ficha deportiva'],club_card:['Carnets']};
// Reviewed static catalog families only, never entity metadata or effective rights.
export function summarizeOwnerWorkDossier(inventory){if(!Array.isArray(inventory?.capabilities)||!Array.isArray(inventory?.actions))return null;const counts=(family)=>({capabilities:inventory.capabilities.filter(x=>family.includes(x.family)).length,actions:inventory.actions.filter(x=>family.includes(x.family)).length});return {capabilities:inventory.capabilities.length,actions:inventory.actions.length,modules:Object.fromEntries(Object.entries(dossierFamilies).map(([route,family])=>[route,counts(family)]))};}
const roles={dot:'engineering',chus:'qa',claude:'security',codex:'engineering'};
const routes=qaOptions.route;
const el=(tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;n.className=cls;return n;};
const button=(text,action)=>{const n=el('button',text,'btn btn-ghost');n.type='button';n.onclick=action;return n;};
const label=(key,v)=>Q(key==='expected'&&v==='saved'?'savedExpected':v)||v;
const date=v=>new Date(v).toLocaleString(getLocale());
const okDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const validCount=v=>Number.isSafeInteger(v)&&v>=0;
const validEvidence=(x,build)=>x===null||(x&&['PASS','FALLO','BLOQUEADO'].includes(x.result)&&Number.isInteger(x.build)&&x.build>=20000&&x.build<=999999&&(build===null||x.build===build)&&okDate(x.at)&&['action','expected','observed','evidence'].every(k=>qaOptions[k].includes(x[k])));
export function validateOwnerWorkCenter(r,build){
 return r?.ok===true&&r.observed_build===build&&okDate(r.as_of)&&Array.isArray(r.modules)&&r.modules.length===routes.length&&new Set(r.modules.map(x=>x.route)).size===routes.length&&r.modules.every(x=>routes.includes(x.route)&&validCount(x.open_incidents)&&aspects.every(k=>validEvidence(x[k],build))&&validEvidence(x.last_qa,null))&&Array.isArray(r.hq_r306_workers)&&r.hq_r306_workers.length===3&&new Set(r.hq_r306_workers.map(w=>w.agent)).size===3&&r.hq_r306_workers.every(w=>['dot','chus','codex'].includes(w.agent)&&validCount(w.registered)&&validCount(w.active)&&w.active<=w.registered);
}
const css=()=>{const n=el('style');n.textContent=[
'.kx-work-board{display:grid;gap:14px;min-width:0;color:#f8fafc;background:#111014;border:1px solid #3b2630;border-radius:20px;padding:14px}',
'.kx-work-head{border-radius:16px;background:linear-gradient(115deg,#370c19,#151318 60%);padding:17px;border:1px solid #8e3447;box-shadow:inset 4px 0 #e04255}',
'.kx-work-head h3{margin:0 0 7px;font-size:1.55rem;color:#fff}.kx-work-head p,.kx-work-board p{margin:5px 0;color:#c9c4ce;line-height:1.45;overflow-wrap:anywhere}',
'.kx-work-brand{display:flex;align-items:center;gap:12px;min-width:0}.kx-work-brand img{display:block;width:60px;height:60px;object-fit:contain;flex:0 0 60px}.kx-work-brand h3{margin:0;font-size:clamp(1.35rem,4vw,1.8rem)}.kx-work-brand strong{display:block;color:#ffbdc6;font-size:.78rem;letter-spacing:.11em}.kx-work-management{border:1px solid #6f394b;border-radius:15px;background:#1f1820;padding:12px}.kx-work-management h4,.kx-work-status-heading{margin:0 0 8px;color:#fff;font-size:1rem}.kx-work-management-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:7px}.kx-work-management-grid button{display:grid;gap:4px;text-align:left;background:#2c222c;border:1px solid #6c4a59;border-radius:10px;padding:10px 12px;min-height:56px;color:#fff;cursor:pointer;white-space:normal}.kx-work-management-grid button:first-child{border-color:#e15e75;background:#4b1829}.kx-work-management-grid button strong{font-size:.87rem}.kx-work-management-grid button small{color:#e0d4dc;font-size:.76rem;line-height:1.3}.kx-work-status-row{display:flex;align-items:center;justify-content:space-between;gap:8px}.kx-work-status-heading{margin:0}.kx-work-status-row button{min-height:44px}',
'.kx-work-tool,.kx-work-filters,.kx-work-pager{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.kx-work-tool button,.kx-work-pager button{min-height:44px;white-space:normal}',
'.kx-work-filters input[type=search]{max-width:100%;min-width:0;width:100%;color:#fff;background:#23212a;border:1px solid #5f5966;border-radius:9px;padding:12px}.kx-work-filters label{display:flex;gap:8px;align-items:center;min-height:44px;flex-wrap:wrap}',
'.kx-work-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,310px),1fr));gap:10px;min-width:0}.kx-work-card{background:#1b1920;border:1px solid #4b3b44;border-radius:14px;padding:12px;min-width:0}',
'.kx-work-card header{display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap}.kx-work-card h4{margin:0;color:#fff;font-size:1rem;overflow-wrap:anywhere}',
'.kx-work-badge{border:1px solid #7d6674;border-radius:20px;padding:3px 8px;font-size:.78rem;color:#f0e2e8;max-width:100%;overflow-wrap:anywhere}.kx-work-badge.open{border-color:#ef697b;color:#ffbdc6;background:#4a1421}',
'.kx-work-status-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin:12px 0}.kx-work-status{display:grid;gap:3px;background:#28252f;border-radius:9px;padding:8px;min-width:0;border-left:3px solid #918996}.kx-work-status strong{font-size:.84rem;overflow-wrap:anywhere}.kx-work-status small{color:#d8d1de;font-size:.73rem}',
'.kx-work-status.pass{border-color:#51d698;background:#183c2c;color:#b9ffda}.kx-work-status.fail{border-color:#f56d82;background:#441e2b;color:#ffc6cf}.kx-work-status.blocked{border-color:#f5bf5e;background:#41331a;color:#ffe4ad}',
'.kx-work-card details{border-top:1px solid #4b3b44;padding-top:7px}.kx-work-card summary{min-height:44px;cursor:pointer;display:flex;align-items:center;color:#fff}.kx-work-card summary::before{content:"▸";color:#ff9dad}.kx-work-card details[open] summary::before{content:"▾"}.kx-work-card ul{margin:5px 0;padding-left:22px;color:#d9d4df;font-size:.83rem;overflow-wrap:anywhere}',
'.kx-work-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px}.kx-work-overview article{display:grid;gap:4px;background:#211e26;border:1px solid #513743;border-radius:12px;padding:10px;min-width:0}.kx-work-overview strong{font-size:clamp(1.35rem,4vw,2rem);line-height:1;color:#fff}.kx-work-overview small{color:#d8d1de;font-size:.77rem;overflow-wrap:anywhere}.kx-work-overview article:nth-child(2){border-color:#a44d60}.kx-work-overview article:nth-child(2) strong{color:#ffb4c2}',
'.kx-work-team{background:#1b1920;border:1px solid #51404a;padding:14px;border-radius:14px}.kx-work-team h4{margin:0 0 5px;color:#fff}.kx-work-team summary{cursor:pointer;min-height:44px;display:flex;align-items:center;gap:7px;font-size:1.04rem;font-weight:800}.kx-work-team summary::before{content:"▸";color:#ff9dad}.kx-work-team[open] summary::before{content:"▾"}.kx-work-team-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:8px}.kx-work-team-list article{background:#25222a;padding:10px;border-radius:10px;border:1px solid #5b4753}',
'.kx-work-board button:focus-visible,.kx-work-board summary:focus-visible,.kx-work-board input:focus-visible{outline:2px solid #ffbdc6;outline-offset:3px}.kx-work-board [hidden],.kx-work-board [role=status]:empty{display:none!important}',
'@media(max-width:420px){.kx-work-board{padding:9px}.kx-work-head{padding:12px}.kx-work-card{padding:10px}}'
].join('');return n;};
export const ownerWorkTitle=()=>C('title');
export async function mountOwnerWorkCenter(host,{valid=()=>true,read=b=>backend.globalReadRpc('kx_owner_work_center_v1',{p_build:b}),jump=()=>{},canJump=()=>false,dossierSummary=null}={}){
 const opened=state.session,build=Number(window.UW_CONFIG?.release?.build),live=()=>host?.isConnected&&valid()&&state.session===opened&&opened?.platform_level==='owner'&&!opened.support_mode;
 if(!live()||!Number.isInteger(build)||build<20000||build>999999)return;
 let generation=0,data=null,page=1,query='',onlyOpen=false,dossierCounts=null;const compact=window.matchMedia('(max-width:600px)').matches,pageSize=compact?4:6;
 const board=el('section','','kx-work-board'),head=el('header','','kx-work-head'),status=el('p','','muted'),grid=el('div','','kx-work-grid'),team=el('details','','kx-work-team'),dossier=el('details','','kx-work-team'),overview=el('div','','kx-work-overview'),filters=el('div','','kx-work-filters'),pager=el('div','','kx-work-pager');
 const management=el('section','','kx-work-management'),actions=el('div','','kx-work-management-grid'),statusRow=el('div','','kx-work-status-row'),readAt=el('p','');
 const brand=el('div','','kx-work-brand'),logo=el('img');logo.src=new URL('../../assets/brand/kombax-symbol-white.png',import.meta.url).href;logo.alt='KOMBAX';logo.width=60;logo.height=60;logo.decoding='async';const brandText=el('div');brandText.append(el('strong','OWNER'),el('h3',C('title')));brand.append(logo,brandText);head.append(brand,el('p',C('intro')),el('strong',C('screenBuild')+' '+build+' · '+C('readOnly')),readAt);overview.hidden=true;team.open=!compact;dossier.open=!compact;
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const search=el('input');search.type='search';search.placeholder=C('filter');search.setAttribute('aria-label',C('filter'));const checkbox=el('input');checkbox.type='checkbox';const checkLabel=el('label');checkLabel.append(checkbox,document.createTextNode(C('openIncidents')));
 filters.append(search,checkLabel);const jumpButton=(id,key,desc,report=null)=>{if(canJump(id,report)){const b=button('',()=>{if(live()&&canJump(id,report))jump(id,report);});b.setAttribute('aria-label',C(key));b.append(el('strong',C(key)),el('small',C(desc)));actions.append(b);}};
 jumpButton('owner-qa-review','openQA','qaDesc');jumpButton('owner-team','openTeam','teamDesc');jumpButton('owner-contracts','openDossier','dossierDesc');jumpButton('owner-analytics','openAnalytics','analyticsDesc');jumpButton('owner-analytics','openMarketing','marketingDesc','marketing');
 management.append(el('h4',C('workManagement')),actions);management.hidden=!actions.childElementCount;statusRow.append(el('h4',C('workStatus'),'kx-work-status-heading'),button(C('refresh'),()=>void load()));
 board.append(css(),head,statusRow,overview,management,status,filters,el('p',C('evidenceNote')),grid,pager,team,dossier);host.replaceChildren(board);
 function evidenceDetails(item){
  const n=el('details'),summary=el('summary',C('currentCheck'));n.append(summary);const list=el('ul');
  for(const k of aspects){const e=item[k];if(e)list.append(el('li',C(k==='frontend'?'front':k==='backend'?'back':k==='protection'?'protect':'lastQA')+': '+e.result+' · '+C('screenBuild')+' '+e.build+' · '+label('action',e.action)+' · '+label('expected',e.expected)+' → '+label('observed',e.observed)+' · '+label('evidence',e.evidence)+' · '+date(e.at)));}
  if(item.last_qa&&item.last_qa.build!==build){const e=item.last_qa;list.append(el('li',C('lastOther')+': '+e.result+' · '+e.build+' · '+label('action',e.action)+' · '+date(e.at)));}
  if(!list.childElementCount)list.append(el('li',C('unknown')));n.append(list);return n;
 }
 function render(){
  if(!live()||!data)return;grid.replaceChildren();pager.replaceChildren();
  const normalized=query.trim().toLocaleLowerCase(),items=data.modules.filter(x=>(!onlyOpen||x.open_incidents>0)&&(!normalized||Q(x.route).toLocaleLowerCase().includes(normalized)));items.sort((a,b)=>b.open_incidents-a.open_incidents);const max=Math.max(1,Math.ceil(items.length/pageSize));page=Math.min(page,max);
  if(!items.length)grid.append(el('p',C('noMatch')));
  for(const item of items.slice((page-1)*pageSize,page*pageSize)){
   const card=el('article','','kx-work-card'),header=el('header'),badge=el('span',C('incident')+': '+item.open_incidents,'kx-work-badge'+(item.open_incidents?' open':''));
   header.append(el('h4',Q(item.route)),badge);const statuses=el('div','','kx-work-status-grid');
   for(const [k,title] of [['frontend','front'],['backend','back'],['protection','protect'],['qa','lastQA']]){
    const e=item[k],n=el('div','','kx-work-status '+(e?.result==='PASS'?'pass':e?.result==='FALLO'?'fail':e?.result==='BLOQUEADO'?'blocked':''));
    n.append(el('small',C(title)),el('strong',e?.result||C('unknown')),el('small',e?String(e.build):'—'));statuses.append(n);
   }
   card.append(header,statuses);
   const dc=dossierCounts?.modules?.[item.route];if(dc&&validCount(dc.capabilities)&&validCount(dc.actions)&&dc.capabilities<=5000&&dc.actions<=5000)card.append(el('p',C('catalogCount')+': '+dc.capabilities+' · '+C('actionsCount')+': '+dc.actions));
   if(item.last_qa&&item.last_qa.build!==build)card.append(el('p',C('lastOther')+': '+item.last_qa.result+' · '+item.last_qa.build));
   card.append(evidenceDetails(item));grid.append(card);
  }
  const prev=button(C('previous'),()=>{page--;render();}),next=button(C('next'),()=>{page++;render();});prev.disabled=page<=1;next.disabled=page>=max;pager.append(prev,el('span',C('page')+' '+page+' / '+max+' · '+items.length),next);
 }
 function showOverview(){overview.replaceChildren();for(const [key,val] of [['modulesCount',data.modules.length],['incidentsCount',data.modules.reduce((n,x)=>n+x.open_incidents,0)],['checkedCount',data.modules.filter(x=>x.qa!==null).length]]){const box=el('article');box.append(el('strong',String(val)),el('small',C(key)));overview.append(box);}overview.hidden=false;}
 function showTeam(){
  team.replaceChildren(el('summary',C('team')),el('p',C('teamNote')),el('h4',C('accessTitle')),el('p',C('accessNote')));const list=el('div','','kx-work-team-list');
  for(const w of data.hq_r306_workers){const n=el('article');n.append(el('strong',w.agent==='dot'?'Dot':w.agent==='chus'?'Chus':'Codex'),el('p',C(roles[w.agent])),el('p',C('registered')+': '+w.registered+' · '+C('active')+': '+w.active));list.append(n);}
  const c=el('article');c.append(el('strong','Claude'),el('p',C('security')),el('p',C('external')));list.append(c);team.append(list,el('h4',C('taskTitle')),el('p',C('taskNote')));if(canJump('owner-team'))team.append(button(C('openTeam'),()=>{if(live()&&canJump('owner-team'))jump('owner-team');}));
 }
 function showDossier(){
  dossier.replaceChildren(el('summary',C('dossier')),el('p',C('dossierNote')));
  // Integrator adapter accepts only bounded catalog counts, never subject metadata or legal claims.
  const source=dossierCounts;
  if(source&&validCount(source.capabilities)&&validCount(source.actions)&&source.capabilities<=5000&&source.actions<=5000)dossier.append(el('p',C('catalogCount')+': '+source.capabilities+' · '+C('actionsCount')+': '+source.actions));
  else dossier.append(el('p',C('unknown')));
 }
 search.oninput=()=>{query=search.value;page=1;render();};checkbox.onchange=()=>{onlyOpen=checkbox.checked;page=1;render();};
 async function load(){
  const seq=++generation;
  data=null;dossierCounts=null;overview.hidden=true;overview.replaceChildren();grid.replaceChildren();pager.replaceChildren();team.replaceChildren();dossier.replaceChildren();readAt.textContent='';status.textContent=C('loading');
  try{const r=await read(build);if(!live()||seq!==generation)return;if(!validateOwnerWorkCenter(r,build))throw Error('UNVERIFIED');data=r;try{dossierCounts=typeof dossierSummary==='function'?dossierSummary():null;}catch{dossierCounts=null;}readAt.textContent=C('readAt')+': '+date(r.as_of);status.textContent='';showOverview();render();showTeam();showDossier();}
  catch(e){if(live()&&seq===generation){status.textContent=String(e?.message||'').includes('OWNER_AAL2_REQUIRED')?Q('OWNER_AAL2_REQUIRED'):C('unavailable');}}
 }
 await load();
}
