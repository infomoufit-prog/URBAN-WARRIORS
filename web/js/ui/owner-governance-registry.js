import {governanceRegistry as R} from '../core/owner-assist-governance-registry.js';
import {ownerAuthorityInventory as I} from '../i18n/owner-authority-inventory.js';
import {ownerDossierLabel} from '../i18n/owner-authority-labels.js';
import {governanceCopy as C,governanceDomain as D,governanceIdentity as ID,governanceControl as CTRL,governanceDeletion as DEL,governanceDeletionReason as DR,governanceDeletionControl as DC} from '../i18n/owner-assist-governance-copy.js';
const modes=['review','evidence','tenant','holder','provider','gate','integration','read','local'];
const deletionModes=['delete-review','deactivate','moderate','revoke','archive','tenant','holder','retain','reconcile','local','unsupported'];
const inventory=new Map([...I.capabilities,...I.actions].map(x=>[x.id,x]));
const norm=v=>String(v||'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function governanceRows({identity='',mode='',deletion='',query='',locale='es'}={}){
 return R.domains.filter(d=>{const controls=R.controls.filter(c=>c.domain===d.id);const matchesMode=!mode||d.mode===mode||controls.some(c=>c.mode===mode)||mode==='gate'&&d.gates.length>0||d.actions.some(a=>R.actionModes[a]===mode);
 return (!identity||d.identities.includes(identity))&&matchesMode&&(!deletion||d.deletion.mode===deletion)&&(!query||norm([D(d.id,locale),DEL(d.deletion.mode,locale),DR(d.deletion.reason,locale),...controls.map(c=>CTRL(c.id,locale)),...d.capabilities.map(k=>ownerDossierLabel(inventory.get(k),locale)),...d.actions.map(k=>ownerDossierLabel(inventory.get(k),locale))].join(' ')).includes(norm(query)));
 });
}
export function mountOwnerGovernanceRegistry(host,{valid,canJump=()=>false,jump=()=>{},locale='es'}){
 if(!host?.isConnected||!valid())return;
 const label=k=>C(k,locale),el=(tag,txt='',cls='')=>{const n=document.createElement(tag);n.textContent=txt;if(cls)n.className=cls;return n;};
 let page=1,identity='',mode='',deletion='',query='';
 const identitySummary=el('div','','kx-platform-review-list'),heading=el('h4',label('title')),filter=el('div','','kx-owner-list-tools'),list=el('div','','kx-platform-review-list'),pager=el('div','','kx-owner-pagination');
 const field=(title,input)=>{const l=el('label',title);l.append(input);filter.append(l);};
 const q=el('input');q.type='search';q.maxLength=120;q.dataset.governanceSearch='';
 const ident=el('select');ident.dataset.governanceIdentity='';ident.append(new Option(label('all'),''));for(const row of R.identities)ident.append(new Option(ID(row.id,locale),row.id));
 const select=el('select');select.dataset.governanceMode='';select.append(new Option(label('all'),''));for(const m of modes)select.append(new Option(label(m),m));
 const deletionSelect=el('select');deletionSelect.dataset.governanceDeletion='';deletionSelect.append(new Option(label('all'),''));for(const m of deletionModes)deletionSelect.append(new Option(DEL(m,locale),m));
 field(label('filter'),q);field(label('identity'),ident);field(label('kind'),select);field(DEL('deletion',locale),deletionSelect);
 host.replaceChildren(heading,el('p',label('intro'),'muted'),filter,identitySummary,list,pager);
 const button=(text,handler)=>{const b=el('button',text,'btn btn-ghost btn-sm');b.type='button';b.onclick=()=>{if(host.isConnected&&valid())handler();};return b;};
 const open=(target)=>target&&canJump(target)?button(label('open'),()=>{if(canJump(target))jump(target);}):null;
 const render=()=>{
  if(!host.isConnected||!valid())return;list.replaceChildren();pager.replaceChildren();identitySummary.replaceChildren();const selected=R.identities.find(x=>x.id===identity);if(selected){identitySummary.append(el('strong',ID(selected.id,locale)),el('p',label('roleSource')));if(selected.baseCapabilities.length){const d=el('details');d.append(el('summary',label('baseCatalog')+' · '+selected.baseCapabilities.length));for(const c of selected.baseCapabilities){const x=inventory.get(c.id);if(x)d.append(el('p',ownerDossierLabel(x,locale)+(c.verified?' · '+label('requiresVerification'):'')));}identitySummary.append(d);}}
  const rows=governanceRows({identity,mode,deletion,query,locale}),max=Math.max(1,Math.ceil(rows.length/8));page=Math.min(page,max);if(!rows.length)list.append(el('p',label('missing'),'muted'));
  for(const d of rows.slice((page-1)*8,page*8)){
    const article=el('article'),body=el('div');article.dataset.governanceDomain=d.id;body.append(el('strong',D(d.id,locale)),el('small',label(d.mode)),el('p',label(d.mode+'Reason')));
    body.append(el('small',DEL('deletion',locale)+': '+DEL(d.deletion.mode,locale)));body.append(el('small',[d.capabilities.length+' '+label('capabilities'),d.actions.length+' '+label('actions'),d.gates.length+' '+label('gates'),(d.routes.length+d.modules.length)+' '+label('routes'),d.guides.length+' '+label('guides')].join(' · ')));
    const details=el('details');details.append(el('summary',label('details')));
    for(const c of R.controls.filter(x=>x.domain===d.id)){const row=el('div','','row-actions');row.append(el('span',CTRL(c.id,locale)+' · '+label(c.mode)));const go=open(c.target);if(go)row.append(go);details.append(row,el('small',label(c.mode+'Reason')));}
    for(const id of d.capabilities){const x=inventory.get(id);if(x)details.append(el('p',ownerDossierLabel(x,locale)+' · '+label(d.mode)));}
    for(const id of d.actions){const x=inventory.get(id);if(x)details.append(el('p',ownerDossierLabel(x,locale)+' · '+label(R.actionModes[id])));}
    const deletionDetail=el('section');deletionDetail.dataset.governanceDeletionDetail='';deletionDetail.append(el('strong',DEL('deletion',locale)),el('p',DR(d.deletion.reason,locale)));
    for(const id of d.deletion.controls){const c=R.deletionControls.find(x=>x.id===id)||R.controls.find(x=>x.id===id);if(!c?.target)continue;const row=el('div','','row-actions');row.append(el('span',DC(id,locale)));const go=open(c.target);if(go){go.dataset.governanceDeletionLink='';row.append(go);}deletionDetail.append(row);}details.append(deletionDetail);
    if(d.gates.length)details.append(el('p',label('gateReason')));
    if(d.target){const go=open(d.target);if(go)body.append(go);else body.append(el('small',label('unavailable')));}
    body.append(details);article.append(body);list.append(article);
  }
  const prev=button(label('previous')||'‹',()=>{page--;render();}),next=button(label('next')||'›',()=>{page++;render();});prev.disabled=page<=1;next.disabled=page>=max;
  pager.append(prev,el('span',page+' / '+max+' · '+rows.length),next);
 };
 q.oninput=()=>{query=q.value.trim();page=1;render();};ident.onchange=()=>{identity=ident.value;page=1;render();};select.onchange=()=>{mode=select.value;page=1;render();};deletionSelect.onchange=()=>{deletion=deletionSelect.value;page=1;render();};render();
}
