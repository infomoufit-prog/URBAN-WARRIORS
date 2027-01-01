import {openArenaAwards,arenaAwardsLabel} from './arena-awards.js';
import {backend} from '../core/backend.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {workspaceIdentityChanged} from '../ui/personal-navigation.js';
import {accountContextChanged} from '../core/account-context.js';
import {competitionScopeCopy as C} from '../i18n/federation-competition-scope-copy.js';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const text=(tag,value='')=>{const el=document.createElement(tag);el.textContent=String(value??'');return el};
const action=(key,fn,primary=false)=>{const b=text('button',C(key));b.type='button';b.className='btn '+(primary?'btn-primary':'btn-ghost');b.style.minHeight='44px';b.addEventListener('click',fn);return b};
const flex=()=>{const el=text('div');el.className='kx-fedscope-flex';return el};
const panel=()=>{const el=text('article');el.className='kx-fedscope-card';return el};
const grid=()=>{const el=text('div');el.className='kx-fedscope-grid';return el};
const metric=(label,value)=>{const n=panel();n.classList.add('kx-fedscope-metric');n.append(text('small',C(label)),text('h3',value==null?'—':value));return n};
const field=(label,control)=>{const l=text('label',C(label));l.className='kx-fedscope-field';l.append(control);return l};
const select=(options,label,start='')=>{const el=text('select');el.setAttribute('aria-label',C(label));for(const [v,s] of options){const o=text('option',s);o.value=v;el.append(o);}el.value=start;return el};
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const validEvent=e=>uuid(e.event)&&['organized','sanctioned','club_read_only'].includes(e.role)&&typeof e.name==='string'&&typeof e.can_open_canonical==='boolean'&&e.can_operate_desk===false&&['registration_count','current_license_count','official_count','provisional_count','fully_validated_count','scheduled_count'].every(k=>e[k]===null||whole(e[k]));
export async function openFederationCompetitionScope({profileId,clubId=null,name='',isCurrent=()=>true,onOpenCanonical=null,onReview=null,onPlan=null}={}){
 const side=clubId?'club':'federation';if(!releaseReady('federationCompetitionScope20250')||!uuid(profileId)||(clubId&&!uuid(clubId))||!isCurrent())return;
 const modal=openDetail({title:C('title'),subtitle:name,width:'1080px',className:'kx-fedcomp-modal',closeMode:'back',body:'<section data-kx-fedcomp-scope></section>'});
 const host=modal.wrap.querySelector('[data-kx-fedcomp-scope]');let year=new Date().getFullYear(),tab='summary',filter='all',busy=false,data=null,annual=null,awards=null,error='',closed=false;
 const scopeValid=()=>!closed&&isCurrent()&&releaseReady('federationCompetitionScope20250');
 const current=()=>host.isConnected&&scopeValid();
 // Reuse existing managed identity guard from caller. On account/workspace change remove private DOM immediately.
 function context(){if(!scopeValid()){host.replaceChildren();discardModalLayer(modal.wrap);cleanup()}}
 function cleanup(){closed=true;for(const event of ['kombax-identity-changed',accountContextChanged,workspaceIdentityChanged])window.removeEventListener(event,context)}
 for(const event of ['kombax-identity-changed',accountContextChanged,workspaceIdentityChanged])window.addEventListener(event,context);
 modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const args=()=>({p_fed:profileId,p_club:clubId,p_side:side,p_year:year});
 const request=async(name,p)=>{if(!current())throw Error();const v=await backend.globalReadRpc(name,p);if(!current())throw Error();return v};
 async function load(){
  if(!current()||busy)return;busy=true;data=null;annual=null;awards=null;error='';host.replaceChildren(text('p',C('loading')));
  try{const [d,a]=await Promise.all(['calendar','annual'].map(p_action=>request('app_kx_federation_competition_scope_review',{...args(),p_action})));
   if(d?.side!==side||d.year!==year||d.can_export!==false||d.coverage!=='visible_window_only'||!Array.isArray(d.events)||d.events.length>300||d.events.some(x=>!validEvent(x)||(side==='club'&&(x.role!=='club_read_only'||x.can_open_canonical!==false||x.provisional_count!==null))))throw Error();
   if(a?.side!==side||a.year!==year||a.coverage!=='complete_current_authorized_scope'||a.calendar_page_independent!==true||a.can_export!==false||!a.totals||!['events','championships','championships_finished','cancelled','organized','sanctioned'].every(k=>whole(a.totals[k]))||!Array.isArray(a.months)||a.months.length!==12||!a.months.every((m,i)=>m.month===i+1&&['events','championships','championships_finished'].every(k=>whole(m[k]))))throw Error();
   data=d;annual=a;
   if(releaseReady('federationAwards20250'))try{const x=await request('app_kx_federation_awards_history_review',args());if(x?.side!==side||x.year!==year||x.public!==false||x.can_export!==false||!Array.isArray(x.entries)||x.entries.length>150||!x.entries.every(e=>uuid(e.event)&&e.verified===false&&e.published===false&&['declared','pending_review','source_changed'].includes(e.status)))throw Error();awards=x.entries}catch{}
  }catch{error=C('denied')}finally{busy=false;if(current())paint()}
 }
 function paint(){
  host.replaceChildren();host.className='kx-fedscope-panel';
  const hero=panel();hero.classList.add('kx-fedscope-hero');const brand=text('div');brand.className='kx-fedscope-brand';const logo=text('img');logo.src='/assets/brand/kombax-symbol-white.png';logo.alt='';brand.append(logo,text('small',C(side==='club'?'club':'fed')));hero.append(brand,text('h2',C('title')),text('p',C('subtitle')));host.append(hero);
  const tabs=flex();tabs.classList.add('kx-fedscope-tabs');tabs.setAttribute('aria-label',C('title'));for(const key of ['summary','calendar','results','history']){const b=action(key,()=>{tab=key;paint()},tab===key);b.setAttribute('aria-pressed',String(tab===key));tabs.append(b)}host.append(tabs);
  const controls=flex();controls.classList.add('kx-fedscope-controls');const y=select(Array.from({length:7},(_,i)=>{const v=new Date().getFullYear()+3-i;return [String(v),String(v)]}),'year',String(year));y.onchange=()=>{year=Number(y.value);void load()};controls.append(field('year',y),action('refresh',()=>void load()));if(side==='federation'){const f=select(['all','organized','sanctioned'].map(x=>[x,C(x)]),'events',filter);f.onchange=()=>{filter=f.value;paint()};controls.append(f)}host.append(controls);
  if(tab==='calendar'&&side==='federation'&&typeof onPlan==='function')controls.append(action('planning',()=>{if(current())onPlan(null)}));
  if(!data||!annual){host.append(text('p',error||C('loading')));return}
  const metrics=grid();metrics.classList.add('kx-fedscope-metrics');for(const [k,v] of [['events',annual.totals.events],['championships',annual.totals.championships],['finished',annual.totals.championships_finished],['cancelled',annual.totals.cancelled]])metrics.append(metric(k,v));host.append(metrics,text('small',C('scope')));
  const rows=data.events.filter(e=>filter==='all'||e.role===filter).filter(e=>tab!=='history'||['finalizado','cancelado'].includes(e.status));
  if(tab==='calendar'){const g=grid();for(const m of annual.months){const n=panel();n.append(text('small',new Date(year,m.month-1,1).toLocaleDateString(undefined,{month:'long'})),text('h3',m.events),text('small',C('championships')+': '+m.championships));g.append(n)}host.append(g)}
  if(tab!=='calendar'||rows.length){host.append(text('small',C('window')));for(const r of rows){const n=panel();n.classList.add('kx-fedscope-event');n.append(text('small',C(r.role)),text('h3',r.name),text('p',r.starts_at?new Date(r.starts_at).toLocaleDateString():C('unknown')));const g=grid();for(const [k,v] of [['entries',r.registration_count],['license',r.current_license_count],['official',r.official_count],['provisional',r.provisional_count]])g.append(metric(k,v));n.append(g);const a=flex();if(side==='federation'&&r.role==='organized'&&r.can_open_canonical===true){if(tab==='calendar'&&typeof onPlan==='function')a.append(action('planEvent',()=>{if(current())onPlan(r.event)},true));if(typeof onOpenCanonical==='function')a.append(action('canonical',()=>{if(current()){modal.back();onOpenCanonical(r.event)}},true));if(releaseReady('federationBoutValidation20239')&&typeof onReview==='function')a.append(action('officialReview',()=>{if(current())onReview(r.event,r.name)}));if(releaseReady('federationAwards20250'))a.append(action('editor',()=>{if(current())void openFederationAwardsEditor({profileId,eventId:r.event,name:r.name,isCurrent:scopeValid,onSaved:()=>{awards=null}})}));}if(releaseReady('arenaAwards20255')&&(side==='club'||r.role==='organized')){const b=text('button',arenaAwardsLabel());b.type='button';b.className='btn btn-ghost';b.addEventListener('click',()=>{if(current())void openArenaAwards({eventId:r.event,name:r.name,clubId,federationId:profileId,year,isCurrent:scopeValid})});a.append(b)}n.append(a);host.append(n)}if(!rows.length)host.append(text('p',C('noData')))}
  if(tab==='history'&&releaseReady('federationAwards20250')){const details=text('details');details.style.cssText='border:1px solid #754553;background:#1c171d;padding:15px;border-radius:12px';details.append(text('summary',C('awards')),text('p',C('private')));if(awards===null)details.append(text('p',C('denied')));else if(!awards.length)details.append(text('p',C('noData')));else for(const e of awards){const item=panel();item.append(text('small',C(e.kind)),text('h3',e.label),text('p',e.event_name+' · '+e.discipline+' · '+e.category),text('strong',C(e.status)));details.append(item)}host.append(details)}
  host.append(text('small',C('noExport')))
 }
 await load()
}
export async function openFederationAwardsEditor({profileId,eventId,name='',isCurrent=()=>true,onSaved=()=>{}}={}){
 if(!uuid(profileId)||!uuid(eventId)||!isCurrent()||!releaseReady('federationAwards20250'))return;
 const modal=openDetail({title:C('editor'),subtitle:name,width:'780px',closeMode:'back',body:'<section data-kx-awards-editor></section>'});
 const host=modal.wrap.querySelector('[data-kx-awards-editor]');let data=null,busy=false,pending=null,note='',closed=false;
 const scopeValid=()=>!closed&&isCurrent()&&releaseReady('federationAwards20250');
 const current=()=>host.isConnected&&scopeValid();
 const events=['kombax-identity-changed',accountContextChanged,workspaceIdentityChanged],cleanup=()=>{closed=true;events.forEach(e=>window.removeEventListener(e,context))};
 const context=()=>{if(!scopeValid()){host.replaceChildren();discardModalLayer(modal.wrap);cleanup()}};
 events.forEach(e=>window.addEventListener(e,context));modal.wrap.addEventListener('kx:modal-before-close',cleanup,{once:true});
 const call=async(op,p={})=>{if(!current())throw Error();const x=await backend.globalWriteRpc('app_kx_federation_awards_editor_review',{p_fed:profileId,p_event:eventId,p_action:op,p},current);if(!current())throw Error();return x};
 async function load(){if(!current()||busy)return;busy=true;host.replaceChildren(text('p',C('loading')));try{const x=await call('list');if(x?.federation!==profileId||x.event!==eventId||x.public!==false||x.official!==false||typeof x.can_manage!=='boolean'||!Array.isArray(x.entries)||x.entries.length>150||!x.entries.every(e=>uuid(e.id)&&whole(e.revision)&&['declared','pending_review','source_changed'].includes(e.status))||!Array.isArray(x.bouts)||x.bouts.length>250||!x.bouts.every(b=>uuid(b.id)&&uuid(b.a)&&uuid(b.b))||!Array.isArray(x.registrations)||x.registrations.length>250||!x.registrations.every(r=>uuid(r.id)))throw Error();data=x;paint()}catch{data=null;if(current()){host.replaceChildren(text('p',C('denied')),action('refresh',()=>void load()))}}finally{busy=false}}
 async function mutate(op,p){
  if(busy||!current()||!data||!window.confirm(C('confirm')))return;
  const key=JSON.stringify([op,p]),request=pending?.key===key?pending.request:crypto.randomUUID();pending={key,request};busy=true;host.replaceChildren(text('p',C('loading')));
  try{const r=await call(op,{...p,request,confirm:true});if(r?.verified!==false||r.record_written!==false||r.published!==false||!uuid(r.entry)||r.revision!==p.revision+1)throw Error();pending=null;note=C('saved');onSaved();}
  catch{note=C('uncertain')}finally{busy=false;if(current())await load()}
 }
 function paint(){
  host.replaceChildren();host.className='kx-fedscope-panel';host.append(text('p',C('private')));if(note){const n=text('p',note);n.setAttribute('role','status');host.append(n)}host.append(action('refresh',()=>void load()));
  const name=id=>data.registrations.find(r=>r.id===id)?.name||C('unknown');
  if(data.can_manage){const form=panel();form.append(text('h3',C('declare')));const kinds=['championship_belt','championship_title','medal','trophy','award'],kind=select(kinds.map(k=>[k,C(k)]),'kind',kinds[0]),label=text('input');label.maxLength=100;label.setAttribute('aria-label',C('label'));const fight=select([['',C('none')],...data.bouts.map(b=>[b.id,name(b.a)+' / '+name(b.b)+' · '+b.category])],'fight');const recipient=select([['',C('none')],...data.registrations.map(r=>[r.id,r.name+' · '+r.discipline+' · '+r.category])],'recipient');const fldFight=field('fight',fight),fldRecipient=field('recipient',recipient);const sync=()=>{const title=kind.value.startsWith('championship_');fldFight.hidden=!title;fldRecipient.hidden=title;fldFight.style.display=title?'grid':'none';fldRecipient.style.display=title?'none':'grid'};kind.onchange=sync;sync();form.append(field('kind',kind),field('label',label),fldFight,fldRecipient,action('save',()=>{const title=kind.value.startsWith('championship_');if(!label.value.trim()||title&&!uuid(fight.value)||!title&&!uuid(recipient.value))return;void mutate('declare',{kind:kind.value,label:label.value.trim(),fight:title?fight.value:null,recipient:title?null:recipient.value,revision:0})},true));host.append(form)}
  else host.append(text('small',C('noEditor')));
  for(const r of data.entries){const n=panel();n.append(text('small',C(r.kind)),text('h3',r.label),text('p',r.discipline+' · '+r.category+' · '+C(r.status)));const buttons=flex(),base={entry:r.id,fight:r.fight,revision:r.revision};if(r.can_correct===true){const l=text('input');l.value=r.label;l.maxLength=100;l.setAttribute('aria-label',C('label'));n.append(field('label',l));buttons.append(action('correct',()=>{if(l.value.trim())void mutate('correct',{...base,label:l.value.trim(),holder:r.holder})}))}if(r.can_prepare===true)buttons.append(action('prepare',()=>void mutate('prepare_result',base),true));if(r.can_revoke===true)buttons.append(action('revoke',()=>void mutate('revoke',base)));n.append(buttons);host.append(n)}if(!data.entries.length)host.append(text('p',C('noData')))
 }
 await load()
}
