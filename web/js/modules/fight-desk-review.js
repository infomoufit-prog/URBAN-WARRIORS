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
const packet=(s,scope)=>s?.official===false&&s.source===scope.source&&s.event===scope.event&&s.club===scope.club&&Array.isArray(s.rows)&&s.rows.length<=250&&s.rows.every(x=>asId(x.id)&&Number.isSafeInteger(x.revision)&&x.revision>=0&&['wait','live','done','unavailable'].includes(x.state));
const scopeOk=s=>['events','interclub'].includes(s.source)&&asId(s.club)&&asId(s.event);
export async function openFightDeskReview(scope=null,{isCurrent=()=>true}={}){
 if(!releaseReady('eventFightDesk')||!state.session?.id||state.session.support_mode||!isCurrent())return;
 if(scope&&(!scopeOk(scope)||scope.source==='interclub'&&state.session.club_id!==scope.club))return;
 const valid=captureCommerceContext();const modal=openDetail({title:C('title'),subtitle:C('private'),width:'1050px',body:'<section data-kx-fight-desk></section>'});
 modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(valid,modal);
 const host=modal.wrap.querySelector('[data-kx-fight-desk]');const current=()=>valid()&&host.isConnected&&isCurrent()&&releaseReady('eventFightDesk');
 let sheet=null,busy=false,pending=null;
 const call=async(op,p={})=>{if(!current())throw Error('MESA_DENIED');const x=await backend.globalWriteRpc('app_kx_fight_desk_review',{p_source:scope?.source||'events',p_event:scope?.event||null,p_club:scope?.club||null,p_action:op,p},current);if(!current())throw Error('MESA_DENIED');return x};
 function message(key){if(!current())return;host.replaceChildren(text('p',C(key)),action(C('refresh'),()=>void load()));}
 const selectSheet=s=>{if(!packet(s,scope))throw Error('MESA_INVALID');sheet=s;};
 async function load(){if(!current()||busy)return;busy=true;host.replaceChildren(text('p',C('loading')));try{
 if(!scope){const out=await call('index');if(!Array.isArray(out?.events)||out.events.length>100)throw Error();host.replaceChildren(text('h2',C('choose')));if(!out.events.length)host.append(text('p',C('none')));
 for(const r of out.events){if(!asId(r.id)||!asId(r.club))throw Error();const b=action(r.title||C('title'),()=>{scope={source:'events',club:r.club,event:r.id};void load()});host.append(b);}return;}
 selectSheet(await call('list'));paint();
 }catch{message('denied')}finally{busy=false;}}
 async function mutate(row,op,decision=null){if(busy||!current())return;
 const revision=row.revision,request=pending&&pending.fight===row.id&&pending.revision===revision&&pending.op===op&&pending.decision===decision?pending.request:crypto.randomUUID();
 pending={fight:row.id,revision,op,decision,request};busy=true;host.replaceChildren(text('p',C('saving')));
 try{const x=await call(op,{fight:row.id,revision,decision,request});if(x?.confirmed?.official!==false||x.confirmed.operation!==op||x.confirmed.revision!==revision+1)throw Error();selectSheet(x.sheet);pending=null;paint()}
 catch{message('uncertain')}finally{busy=false;}}
 async function room(){if(sheet?.can_present!==true||!current()||busy)return;
 // Opt-in anonymous same-device screen; remove identity data from DOM, no URL or public token.
 const fresh=await call('list');selectSheet(fresh);if(sheet.can_present!==true)throw Error();
 const active=sheet.rows.filter(r=>r.state==='live');
 host.replaceChildren(text('h2',C('display')),text('p',C('anonymous')));
 for(const row of active){const box=text('section');box.style.cssText='padding:24px;margin:12px 0;border:1px solid #444;border-top:4px solid #e34b58;border-radius:12px;text-align:center';const h=text('h3',row.orden>0?C('turn')+' '+row.orden:C('active'));h.style.fontSize='clamp(2rem,7vw,5rem)';box.append(h);const corners=flex(text('div'));corners.append(text('strong',C('red')),text('span','VS'),text('strong',C('blue')));box.append(corners);host.append(box);}
 if(!active.length)host.append(text('p',C('waiting')));
 host.append(action(C('back'),()=>{if(document.fullscreenElement===host)document.exitFullscreen?.().catch(()=>{});void load()}));
 host.append(action(C('full'),()=>host.requestFullscreen?.().catch(()=>{})));
 // Presentation is a snapshot, not an online broadcast; leave it on recheck/deactivation.
 host.append(action(C('refresh'),()=>{room().catch(()=>message('denied'))}));
 }
 function paint(){
 if(!current()||!sheet)return;host.replaceChildren();const intro=text('header');intro.style.cssText='padding:18px;border:1px solid #505056;border-top:4px solid #e34b58;border-radius:12px;margin-bottom:12px';intro.append(text('small','KOMBAX · Premium'),text('h2',sheet.title),text('p',C('provisional')));
 const counters=flex(text('div'));for(const s of ['wait','live','done']){const g=text('div');const n=text('strong',sheet.rows.filter(x=>x.state===s).length);n.style.fontSize='1.6rem';g.append(n,text('p',C(s)));counters.append(g);}intro.append(counters);
 if(sheet.can_present===true)intro.append(action(C('display'),()=>{room().catch(()=>message('denied'))}));
 intro.append(action(C('refresh'),()=>void load()));host.append(intro);
 for(const row of sheet.rows){const box=text('article');box.style.cssText='padding:14px;border:1px solid #48484f;border-radius:12px;margin:10px 0;overflow-wrap:anywhere';const top=flex(text('div'));top.append(text('strong',row.orden>0?C('turn')+' '+row.orden:C('bout')),text('small',C(row.state)));box.append(top,text('p',[row.category,row.ring].filter(Boolean).join(' · ')));
 const corners=flex(text('div'));for(const [key,color] of [['red','#e34b58'],['blue','#6eafff']]){const g=text('div');g.style.cssText='flex:1;min-width:100px;border-top:3px solid '+color+';padding:6px;';g.append(text('small',C(key)),text('h3',row[key]||C(key)));corners.append(g);}box.append(corners);
 if(row.state==='wait')box.append(action(C('start'),()=>void mutate(row,'start')));
 if(row.state==='live'||row.state==='wait'){
 const controls=flex(text('div'));controls.append(action(C('clock'),async()=>{if(!current())return;try{const fresh=await call('list');selectSheet(fresh);if(!sheet.rows.some(x=>x.id===row.id&&x.state===row.state&&x.revision===row.revision))throw Error();const m=await import('../ui/round-timer.js');if(current())await m.openRoundTimer({kind:'combat',scopeId:(scope.source==='events'?'public:':'club:')+scope.event,isCurrent:current});}catch{message('denied')}}));
 const select=text('select');select.setAttribute('aria-label',C('decision'));const none=text('option',C('decision'));none.value='';select.append(none);for(const k of ['red','blue','draw','no_decision']){const o=text('option',C(k));o.value=k;select.append(o);}const finish=action(C('finish'),()=>{if(select.value&&window.confirm(C('confirm')))void mutate(row,row.state==='wait'?'record':'finish',select.value)});finish.disabled=true;select.addEventListener('change',()=>{finish.disabled=!select.value});controls.append(select,finish);box.append(controls);}
 if(row.state==='done'&&['red','blue','draw','no_decision'].includes(row.decision))box.append(text('p',C('recorded')+': '+C(row.decision)));
 host.append(box);}
 if(!sheet.rows.length)host.append(text('p',C('noBouts')));
 host.append(text('p',C('manage')));
 }
 await load();
}
