import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {releaseReady} from '../core/release-readiness.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {deskCopy as C} from '../i18n/fight-desk-review-copy.js';
const U=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const asId=x=>typeof x==='string'&&U.test(x);
const text=(tag,value='')=>{const el=document.createElement(tag);el.textContent=String(value??'');return el};
const action=(label,fn)=>{const b=text('button',label);b.type='button';b.className='btn btn-ghost';b.style.minHeight='44px';b.addEventListener('click',fn);return b};
const flex=(node)=>{node.style.cssText='display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between';return node};
const packet=(s,scope)=>s?.official===false&&s.source===scope.source&&s.event===scope.event&&s.club===scope.club&&(!s.ring_mode||['assigned','locked'].includes(s.ring_mode))&&(!s.ring_counts||Array.isArray(s.ring_counts)&&s.ring_counts.length<=1000&&s.ring_counts.every(r=>typeof r.ring==='string'&&['wait','live','done','unavailable'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)))&&Array.isArray(s.rows)&&s.rows.length<=250&&s.rows.every(x=>asId(x.id)&&Number.isSafeInteger(x.revision)&&x.revision>=0&&['wait','live','done','unavailable'].includes(x.state)&&(!s.ring_mode||typeof x.can_operate==='boolean'));
const scopeOk=s=>['events','interclub'].includes(s.source)&&asId(s.club)&&asId(s.event);
// The exact authorized event index is the existing server permission source.
// A contextual shortcut is never inferred from names, client roles, or organizer type.
export async function authorizedFightDeskScope(eventId,{isCurrent=()=>true}={}){
 if(!asId(eventId)||!releaseReady('eventFightDesk')||!state.session?.id||state.session.support_mode||!isCurrent())return null;
 const valid=captureCommerceContext({anchor:null});const current=()=>valid()&&isCurrent()&&releaseReady('eventFightDesk')&&!state.session?.support_mode;
 try{const x=await backend.globalWriteRpc('app_kx_fight_desk_review',{p_source:'events',p_event:null,p_club:null,p_action:'index',p:{}},current);
  if(!current()||!Array.isArray(x?.events)||x.events.length>100||x.events.some(r=>!asId(r?.id)||!asId(r?.club)))return null;
  const matches=x.events.filter(r=>r.id===eventId);return matches.length===1?{source:'events',event:eventId,club:matches[0].club}:null;
 }catch{return null}
}
export async function openFightDeskReview(scope=null,{isCurrent=()=>true}={}){
 if(!releaseReady('eventFightDesk')||!state.session?.id||state.session.support_mode||!isCurrent())return;
 if(scope&&(!scopeOk(scope)||scope.source==='interclub'&&state.session.club_id!==scope.club))return;
 const valid=captureCommerceContext();const modal=openDetail({title:C('title'),subtitle:C('private'),width:'1050px',closeMode:'back',body:'<section data-kx-fight-desk></section>'});
 modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(valid,modal);
 const host=modal.wrap.querySelector('[data-kx-fight-desk]');const current=()=>valid()&&host.isConnected&&isCurrent()&&releaseReady('eventFightDesk');
 let sheet=null,busy=false,pending=null,history=null,historyPending=null,historyNotice='',ringFilter=null,assignmentPending=null;
 const call=async(op,p={})=>{if(!current())throw Error('MESA_DENIED');const x=await backend.globalWriteRpc('app_kx_fight_desk_review',{p_source:scope?.source||'events',p_event:scope?.event||null,p_club:scope?.club||null,p_action:op,p},current);if(!current())throw Error('MESA_DENIED');return x};
 function message(key){if(!current())return;host.replaceChildren(text('p',C(key)),action(C('refresh'),()=>void load()));}
 const selectSheet=s=>{if(!packet(s,scope))throw Error('MESA_INVALID');sheet=s;};
 async function load(){if(!current()||busy)return;busy=true;host.replaceChildren(text('p',C('loading')));try{
 if(!scope){const out=await call('index');if(!Array.isArray(out?.events)||out.events.length>100)throw Error();host.replaceChildren(text('h2',C('choose')));if(!out.events.length)host.append(text('p',C('none')));
 for(const r of out.events){if(!asId(r.id)||!asId(r.club))throw Error();const b=action(r.title||C('title'),()=>{scope={source:'events',club:r.club,event:r.id};void load()});host.append(b);}return;}
 selectSheet(await call('list',ringFilter===null?{}:{ring:ringFilter}));await loadHistory();paint();
 }catch{message('denied')}finally{busy=false;}}
 async function mutate(row,op,decision=null){if(busy||!current())return;
 if(sheet?.ring_mode&&row.can_operate!==true)return;
 const revision=row.revision,request=pending&&pending.fight===row.id&&pending.revision===revision&&pending.op===op&&pending.decision===decision?pending.request:crypto.randomUUID();
 pending={fight:row.id,revision,op,decision,request};busy=true;host.replaceChildren(text('p',C('saving')));
 try{const x=await call(op,{fight:row.id,revision,decision,request});if(x?.confirmed?.official!==false||x.confirmed.operation!==op||x.confirmed.revision!==revision+1)throw Error();selectSheet(x.sheet);if(ringFilter!==null)selectSheet(await call('list',{ring:ringFilter}));pending=null;await loadHistory();paint()}
 catch{message('uncertain')}finally{busy=false;}}
 const historyEnabled=()=>releaseReady('eventFightDeskHistory20250')&&current()&&sheet?.can_present===true;
 const historyCall=async(op,p={})=>{if(!historyEnabled())throw Error('PROPOSAL_DENIED');const x=await backend.globalWriteRpc('app_kx_fight_desk_history_review',{p_source:scope.source,p_event:scope.event,p_club:scope.club,p_action:op,p},historyEnabled);if(!historyEnabled())throw Error('PROPOSAL_DENIED');return x};
 async function loadHistory(){
  history=null;if(!historyEnabled())return;
  try{const x=await historyCall('list',ringFilter===null?{}:{ring:ringFilter});if(x?.source!==scope.source||x.club!==scope.club||x.event!==scope.event||x.official!==false||x.record_written!==false||!Array.isArray(x.rows)||x.rows.length>250||!x.rows.every(r=>asId(r.fight)&&sheet.rows.some(z=>z.id===r.fight)&&Number.isSafeInteger(r.event_revision)&&r.event_revision>=0&&['unconfirmed','confirmed','revoked'].includes(r.event_status)&&['none','pending_review','revoked','source_changed'].includes(r.pair_status)))throw Error();
   history=new Map(x.rows.map(r=>[r.fight,r]));
  }catch{history=null}
 }
 async function mutateHistory(row,op,decision=null){
  if(busy||!historyEnabled()||!history)return;
  const h=history.get(row.id);if(!h)return;
  const key=JSON.stringify([row.id,h.event_revision,op,decision]);const request=historyPending?.key===key?historyPending.request:crypto.randomUUID();
  historyPending={key,request};busy=true;host.replaceChildren(text('p',C('saving')));
  try{const x=await historyCall(op,{fight:row.id,revision:h.event_revision,decision,request,confirm:true});
   const expected=op==='propose'?h.event_revision:h.event_revision+1;
   if(x?.official!==false||x.record_written!==false||x.event_revision!==expected||!['confirmed','revoked'].includes(x.event_status))throw Error();
   historyPending=null;historyNotice=C('reason_'+x.history_preparation)||C('reason_not_requested');
   selectSheet(await call('list',ringFilter===null?{}:{ring:ringFilter}));await loadHistory();paint();
  }catch{history=null;message('uncertain')}finally{busy=false}
 }
 function historyControls(row,box){
  if(!historyEnabled())return;
  const h=history?.get(row.id);if(!h)return;
  if(row.state!=='done'&&h.event_revision===0)return;
  const wrap=text('section');wrap.style.cssText='margin-top:14px;padding:12px;border:1px solid #49414a;background:#211b22;border-radius:10px';
  const title=text('strong',C('historyTitle'));wrap.append(title,text('p',C('history_'+h.event_status)+' · '+C('pair_'+h.pair_status)));
  if(h.can_confirm===true)wrap.append(action(C('historyConfirm'),()=>{if(window.confirm(C('historyConfirmQ')))void mutateHistory(row,'confirm_prepare')}));
  if(h.can_prepare===true)wrap.append(action(C('historyPrepare'),()=>{if(window.confirm(C('historyPrepareQ')))void mutateHistory(row,'propose')}));
  if(h.can_correct===true){const controls=flex(text('div'));const select=text('select');select.setAttribute('aria-label',C('historyCorrect'));const blank=text('option',C('decision'));blank.value='';select.append(blank);for(const k of ['red','blue','draw','no_decision']){const o=text('option',C(k));o.value=k;select.append(o)}const go=action(C('historyCorrect'),()=>{if(select.value&&window.confirm(C('historyCorrectQ')))void mutateHistory(row,'correct',select.value)});go.disabled=true;select.onchange=()=>go.disabled=!select.value;controls.append(select,go);wrap.append(controls)}
  if(h.can_revoke===true)wrap.append(action(C('historyRevoke'),()=>{if(window.confirm(C('historyRevokeQ')))void mutateHistory(row,'revoke')}));
  box.append(wrap)
 }
 const ringKey=value=>String(value||'').trim().toLowerCase();
 const ringMode=()=>scope?.source==='events'&&['assigned','locked'].includes(sheet?.ring_mode);
 const ringCanAssign=()=>ringMode()&&sheet?.can_assign===true&&current()&&releaseReady('eventFightDeskRing20250');
 const ringDutyName=k=>C(({ring_manager:'ringManager',judge:'ringJudge',referee:'ringReferee'})[k]);
 const optionList=(label,items)=>{const s=text('select');s.setAttribute('aria-label',C(label));const blank=text('option',C('ringChoose'));blank.value='';s.append(blank);for(const [v,l] of items){const o=text('option',l);o.value=v;s.append(o)}return s};
 async function ringCall(op,p={}){
  if(!ringCanAssign())throw Error('RING_DENIED');
  const x=await backend.globalWriteRpc('app_kx_fight_desk_assignments_review',{p_event:scope.event,p_club:scope.club,p_action:op,p},ringCanAssign);
  if(!ringCanAssign())throw Error('RING_DENIED');return x
 }
 async function assignmentPanel(details){
  if(!ringCanAssign()||!details.isConnected)return;
  details.replaceChildren(text('summary',C('ringAssignment')),text('p',C('loading')));
  try{const x=await ringCall('list');if(x?.event!==scope.event||x.club!==scope.club||x.official!==false||!Array.isArray(x.grants)||x.grants.length>250||!x.grants.every(g=>asId(g.actor)&&typeof g.name==='string')||!Array.isArray(x.rings)||x.rings.length>100||!x.rings.every(r=>typeof r==='string'&&r.length>0&&r.length<=120)||!Array.isArray(x.assignments)||x.assignments.length>750||!x.assignments.every(r=>asId(r.actor)&&typeof r.ring==='string'&&r.ring.length<=120&&['ring_manager','judge','referee'].includes(r.duty)&&Number.isSafeInteger(r.revision)&&r.revision>0&&typeof r.active==='boolean'&&typeof r.effective==='boolean'))throw Error();
   if(!ringCanAssign()||!details.isConnected)return;
   details.replaceChildren(text('summary',C('ringAssignment')),text('p',C('ringNote')));
   const team=optionList('ringTeam',x.grants.map(g=>[g.actor,g.name])),ring=optionList('ringField',x.rings.map(r=>[r,r])),duty=optionList('ringDuty',['ring_manager','judge','referee'].map(k=>[k,ringDutyName(k)]));
   const controls=flex(text('div'));controls.className='kx-desk-assignment-controls';for(const [el,key] of [[team,'ringTeam'],[ring,'ringField'],[duty,'ringDuty']]){const l=text('label',C(key));l.append(el);controls.append(l)}
   async function change(op,p){
    if(busy||!ringCanAssign()||!window.confirm(C('ringConfirm')))return;
    const k=JSON.stringify([op,p]),request=assignmentPending?.key===k?assignmentPending.request:crypto.randomUUID();assignmentPending={key:k,request};busy=true;
    try{const out=await ringCall(op,{...p,request,confirm:true});if(out?.official!==false||out.revision!==p.revision+1||out.active!==(op==='assign'))throw Error();assignmentPending=null;}
    catch{if(details.isConnected)details.append(text('p',C('uncertain')));return}
    finally{busy=false}
    await assignmentPanel(details)
   }
   controls.append(action(C('ringAssign'),()=>{if(!team.value||!ring.value||!duty.value)return;const row=x.assignments.find(z=>z.actor===team.value&&z.ring===ring.value&&z.duty===duty.value);if(row?.effective===true)return;void change('assign',{actor:team.value,ring:ring.value,duty:duty.value,revision:row?.revision||0})}));details.append(controls);
   for(const r of x.assignments){const box=flex(text('div'));box.style.cssText+=';margin:8px 0;padding:8px;border-top:1px solid #444';const name=x.grants.find(g=>g.actor===r.actor)?.name||C('ringInactive');box.append(text('span',[name,r.ring,ringDutyName(r.duty),C(r.effective===true?'ringActive':'ringInactive')].join(' · ')));if(r.active===true)box.append(action(C('ringRevoke'),()=>void change('revoke',{actor:r.actor,ring:r.ring,duty:r.duty,revision:r.revision})));details.append(box)}
  }catch{if(details.isConnected&&current())details.replaceChildren(text('summary',C('ringAssignment')),text('p',C('denied')),action(C('refresh'),()=>void assignmentPanel(details)))}
 }
 async function timerScope(row){
  const base=(scope.source==='events'?'public:':'club:')+scope.event;
  if(!ringMode())return base;
  // Shared timer truncates its key to 120 bytes; exact digest avoids cross-ring collisions.
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(ringKey(row.ring)));
  return base+':ring:'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
 }
 async function room(){if(sheet?.can_present!==true||!current()||busy)return;
 // Opt-in anonymous same-device screen; remove identity data from DOM, no URL or public token.
 const fresh=await call('list');selectSheet(fresh);if(sheet.can_present!==true)throw Error();
 const active=ringMode()&&Array.isArray(sheet.active_turns)?sheet.active_turns:sheet.rows.filter(r=>r.state==='live');
 host.className='kx-desk-panel kx-desk-room';const brand=text('div');brand.className='kx-desk-brand';const logo=text('img');logo.src='/assets/brand/kombax-symbol-white.png';logo.alt='';brand.append(logo,text('small','KOMBAX'));
 host.replaceChildren(brand,text('h2',C('display')),text('p',C('anonymous')));
 for(const row of active){const box=text('section');box.style.cssText='padding:24px;margin:12px 0;border:1px solid #444;border-top:4px solid #e34b58;border-radius:12px;text-align:center';const h=text('h3',row.orden>0?C('turn')+' '+row.orden:C('active'));h.style.fontSize='clamp(2rem,7vw,5rem)';box.append(h);const corners=flex(text('div'));corners.append(text('strong',C('red')),text('span','VS'),text('strong',C('blue')));box.append(corners);host.append(box);}
 if(!active.length)host.append(text('p',C('waiting')));
 host.append(action(C('back'),()=>{if(document.fullscreenElement===host)document.exitFullscreen?.().catch(()=>{});void load()}));
 host.append(action(C('full'),()=>host.requestFullscreen?.().catch(()=>{})));
 // Presentation is a snapshot, not an online broadcast; leave it on recheck/deactivation.
 host.append(action(C('refresh'),()=>{room().catch(()=>message('denied'))}));
 }
 function paint(){
 if(!current()||!sheet)return;host.replaceChildren();host.className='kx-desk-panel';const intro=text('header');intro.className='kx-desk-hero';const brand=text('div');brand.className='kx-desk-brand';const logo=text('img');logo.src='/assets/brand/kombax-symbol-white.png';logo.alt='';brand.append(logo,text('small','KOMBAX · Premium'));intro.append(brand,text('h2',sheet.title),text('p',C('provisional')));
 const counters=flex(text('div'));counters.className='kx-desk-counters';for(const s of ['wait','live','done']){const g=text('div');const n=text('strong',ringMode()&&Array.isArray(sheet.ring_counts)?sheet.ring_counts.reduce((sum,r)=>sum+Number(r[s]||0),0):sheet.rows.filter(x=>x.state===s).length);n.style.fontSize='1.6rem';g.append(n,text('p',C(s)));counters.append(g);}intro.append(counters);
 if(ringMode()){const counts=Array.isArray(sheet.ring_counts)?sheet.ring_counts:null;const keys=counts?counts.map(r=>r.ring):[...new Set(sheet.rows.map(r=>ringKey(r.ring)))];if(ringFilter!==null&&!keys.includes(ringFilter))ringFilter=null;
  const heading=text('h3',C('ringCentral'));intro.append(heading,text('p',C('ringBrief')));const groups=flex(text('div'));groups.className='kx-desk-rings';const all=action(C('ringAll'),()=>{if(busy)return;ringFilter=null;void load()});all.setAttribute('aria-pressed',String(ringFilter===null));groups.append(all);
  for(const k of keys){const rows=sheet.rows.filter(r=>ringKey(r.ring)===k);const count=counts?.find(r=>r.ring===k);const label=rows[0]?.ring?.trim()||k||C('ringUnknown');const b=action(label+' · '+(count?.live??rows.filter(r=>r.state==='live').length)+' '+C('live')+' / '+(count?.done??rows.filter(r=>r.state==='done').length)+' '+C('done'),()=>{if(busy)return;ringFilter=k;void load()});b.setAttribute('aria-pressed',String(ringFilter===k));groups.append(b)}intro.append(groups);if(sheet.rows_limited===true)intro.append(text('p',C('ringLimited')));
  if(ringCanAssign()){const d=text('details');d.className='kx-desk-assignment';d.append(text('summary',C('ringAssignment')));d.ontoggle=()=>{if(d.open&&d.childElementCount===1)void assignmentPanel(d)};intro.append(d)}
 }

 if(sheet.can_present===true)intro.append(action(C('display'),()=>{room().catch(()=>message('denied'))}));
 intro.append(action(C('refresh'),()=>void load()));if(historyEnabled()&&!history)intro.append(text('p',C('historyDenied')));if(historyNotice){const n=text('p',historyNotice);n.setAttribute('role','status');intro.append(n)}host.append(intro);
 for(const row of sheet.rows.filter(r=>ringFilter===null||ringKey(r.ring)===ringFilter)){const box=text('article');box.className='kx-desk-bout';box.style.overflowWrap='anywhere';const top=flex(text('div'));top.append(text('strong',row.orden>0?C('turn')+' '+row.orden:C('bout')),text('small',C(row.state)));box.append(top,text('p',[row.category,row.ring].filter(Boolean).join(' · ')));
 const corners=flex(text('div'));corners.className='kx-desk-corners';for(const [key,color] of [['red','#e34b58'],['blue','#6eafff']]){const g=text('div');g.style.cssText='flex:1;min-width:100px;border-top:3px solid '+color+';padding:10px;';g.className='kx-desk-corner '+key;g.append(text('small',C(key)),text('h3',row[key]||C(key)));corners.append(g);}box.append(corners);
 const canOperate=!ringMode()||row.can_operate===true;if(!canOperate)box.append(text('p',C('ringReadOnly')));
 if(canOperate&&row.state==='wait')box.append(action(C('start'),()=>void mutate(row,'start')));
 if(canOperate&&(row.state==='live'||row.state==='wait')){
 const controls=flex(text('div'));controls.className='kx-desk-actions';controls.append(action(C('clock'),async()=>{if(!current())return;try{const fresh=await call('list',ringFilter===null?{}:{ring:ringFilter});selectSheet(fresh);if(!sheet.rows.some(x=>x.id===row.id&&x.state===row.state&&x.revision===row.revision&&(!ringMode()||x.can_operate===true)))throw Error();const key=await timerScope(row);const m=await import('../ui/round-timer.js');if(current())await m.openRoundTimer({kind:'combat',scopeId:key,isCurrent:current});}catch{message('denied')}}));
 const select=text('select');select.setAttribute('aria-label',C('decision'));const none=text('option',C('decision'));none.value='';select.append(none);for(const k of ['red','blue','draw','no_decision']){const o=text('option',C(k));o.value=k;select.append(o);}const finish=action(C('finish'),()=>{if(select.value&&window.confirm(C('confirm')))void mutate(row,row.state==='wait'?'record':'finish',select.value)});finish.disabled=true;select.addEventListener('change',()=>{finish.disabled=!select.value});controls.append(select,finish);box.append(controls);}
 if(row.state==='done'&&['red','blue','draw','no_decision'].includes(row.decision))box.append(text('p',C('recorded')+': '+C(row.decision)));
 historyControls(row,box);host.append(box);}
 if(!sheet.rows.length)host.append(text('p',C('noBouts')));
 host.append(text('p',C('manage')));
 }
 await load();
}
