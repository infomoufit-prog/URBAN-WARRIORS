import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {esc} from '../core/utils.js';
import {openDetail} from '../ui/components.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {ownerTeamCopy as L} from '../i18n/owner-team-controls-copy.js';
const agents=['dot','chus','codex','claude'],names={dot:'Dot',chus:'Chus',codex:'Codex',claude:'Claude'};
const scopes=['planificacion','borrador','revision'],channels=['general','producto','desarrollo','marketing','auditoria'],evidence=['test','report','draft'];
const states=['draft','approved','revoked','expired'],grantScopes=['read','post_internal','update_assigned_task'],cadences=[0,10,30,60,1440,10080];
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const date=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const fmt=x=>date(x)?new Date(x).toLocaleString():'';
const opt=(values,labels=L)=>values.map(v=>'<option value="'+esc(v)+'">'+esc(labels(v))+'</option>').join('');
const cad=n=>n===0?L('once'):n===1440?L('daily'):n===10080?L('weekly'):n+' '+L('minutes');
const localDate=d=>new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
const field=(key,tag)=>'<label>'+esc(L(key))+tag+'</label>';
const button=(key,attr,cls='btn-ghost')=>'<button type="button" class="btn '+cls+'" '+attr+'>'+esc(L(key))+'</button>';
const taskValid=t=>uuid(t?.id)&&agents.includes(t.target)&&scopes.includes(t.scope)&&channels.includes(t.channel)&&evidence.includes(t.evidence)&&typeof t.brief==='string'&&t.brief.length<=2000&&date(t.due_at)&&date(t.stop_at)&&cadences.includes(t.cadence_minutes)&&states.includes(t.state)&&Number.isSafeInteger(t.revision)&&t.revision>0&&(t.approved_until==null||date(t.approved_until))&&Array.isArray(t.audit)&&t.audit.every(a=>['draft','approve','revoke_task'].includes(a?.action)&&date(a.at));
const grantValid=g=>uuid(g?.id)&&agents.slice(0,3).includes(g.agent)&&Array.isArray(g.channels)&&g.channels.length>0&&g.channels.every(c=>channels.slice(0,4).includes(c))&&Array.isArray(g.scopes)&&g.scopes.length>0&&g.scopes.every(s=>grantScopes.includes(s))&&date(g.expires_at)&&(g.revoked_at==null||date(g.revoked_at))&&typeof g.active==='boolean'&&typeof g.revision==='string'&&/^[a-f0-9]{64}$/.test(g.revision);
export const ownerTeamReadValid=d=>d?.ok===true&&typeof d.drafts_enabled==='boolean'&&d.dispatch_verified===false&&d.schedule_verified===false&&Number.isSafeInteger(d.page)&&d.page>=1&&Number.isSafeInteger(d.task_total)&&d.task_total>=0&&Number.isSafeInteger(d.grant_total)&&d.grant_total>=0&&Array.isArray(d.tasks)&&d.tasks.length<=20&&d.tasks.every(taskValid)&&Array.isArray(d.grants)&&d.grants.length<=100&&d.grants.every(grantValid);
export function ownerTeamReceiptMatches(receipt,read,req){
 if(!ownerTeamReadValid(read)||receipt?.ok!==true||receipt.request_id!==req.p_request||receipt.action!==req.p_action||!uuid(receipt.id)||receipt.dispatch_verified!==false||receipt.schedule_verified!==false)return false;
 if(req.p_action==='revoke_grant')return read.grants.length===1&&read.tasks.length===0&&read.grants[0].id===receipt.id&&receipt.id===req.p_payload.id&&read.grants[0].revoked_at!==null&&read.grants[0].active===false&&receipt.revision===null;
 const row=read.tasks[0];if(read.tasks.length!==1||read.grants.length||row?.id!==receipt.id||row.revision!==receipt.revision)return false;
 if(req.p_action==='draft'){const p=req.p_payload;return row.state==='draft'&&row.revision===1&&['target','scope','channel','brief','evidence','cadence_minutes'].every(k=>row[k]===p[k])&&['due_at','stop_at'].every(k=>Date.parse(row[k])===Date.parse(p[k]));}
 return receipt.id===req.p_payload.id&&row.revision===req.p_payload.expected+1&&row.state===(req.p_action==='approve'?'approved':'revoked');
}
export async function openOwnerAgentApprovals(){
 if(state.session?.platform_level!=='owner'||state.session?.support_mode)return;
 const anchor=[...document.querySelectorAll('#owner-team,#owner-agents')].find(e=>!e.closest('[hidden]'))||document.getElementById('main-view')?.lastElementChild;
 if(!anchor)return;
 const context=captureCommerceContext({anchor});
 const body='<p class="alert">'+esc(L('boundary'))+'</p><p data-team-block></p><form data-team-form hidden>'+field('target','<select name="target">'+opt(agents,v=>names[v])+'</select>')+field('scope','<select name="scope">'+opt(scopes)+'</select>')+field('channel','<select name="channel">'+opt(channels)+'</select>')+field('brief','<textarea name="brief" minlength="5" maxlength="2000" required></textarea>')+field('evidence','<select name="evidence">'+opt(evidence)+'</select>')+field('due','<input type="datetime-local" name="due" required>')+field('cadence','<select name="cadence">'+opt(cadences,cad)+'</select>')+field('stop','<input type="datetime-local" name="stop" required>')+'<p class="muted">'+esc(L('warning'))+'</p><button class="btn btn-primary" type="submit">'+esc(L('save'))+'</button></form><p data-team-status aria-live="polite"></p><div class="row-actions">'+button('retry','data-team-retry hidden')+button('refresh','data-team-refresh')+'</div><h3>'+esc(L('tasks'))+'</h3><div data-team-tasks></div><div class="row-actions">'+button('previous','data-team-prev disabled')+'<span data-team-page></span>'+button('next','data-team-next disabled')+'</div><h3>'+esc(L('grants'))+'</h3><p class="muted">'+esc(L('external'))+'</p><div data-team-grants></div>';
 const modal=openDetail({title:L('title'),subtitle:L('subtitle'),body,width:'880px'}),{wrap}=modal;
 const valid=()=>context()&&!anchor.closest('[hidden]')&&state.session?.platform_level==='owner'&&!state.session.support_mode&&wrap.isConnected;
 const unbind=bindCommerceViewGuard(valid,modal);let alive=true;
 const ownerBox=anchor.closest('#kx-platform-admin-body');const checkPage=()=>{if(!valid()&&wrap.isConnected){wrap.replaceChildren();modal.close();}};
 ownerBox?.addEventListener('kx-owner-page',checkPage);
 wrap.addEventListener('kx:modal-before-close',()=>{alive=false;unbind?.();ownerBox?.removeEventListener('kx-owner-page',checkPage);},{once:true});
 const form=wrap.querySelector('form'),notice=wrap.querySelector('[data-team-status]'),taskList=wrap.querySelector('[data-team-tasks]'),grantList=wrap.querySelector('[data-team-grants]'),retry=wrap.querySelector('[data-team-retry]'),prev=wrap.querySelector('[data-team-prev]'),next=wrap.querySelector('[data-team-next]');
 const byName=n=>form.elements.namedItem(n);
 let page=1,model=null,busy=false,pending=null;
 const live=()=>alive&&valid();
 const read=async(id=null)=>{if(!live())throw Error('context');const d=await backend.globalReadRpc('kx_owner_team_read_review',{p_page:id?1:page,p_id:id});if(!live()||!ownerTeamReadValid(d)||d.page!==(id?1:page))throw Error('unconfirmed');return d;};
 function render(){
  if(!live()||!model)return;
  form.hidden=!model.drafts_enabled;wrap.querySelector('[data-team-block]').textContent=model.drafts_enabled?'':L('blocked');
  taskList.innerHTML=model.tasks.map(t=>'<article class="card"><strong>'+esc(names[t.target])+' · '+esc(L(t.scope))+'</strong><p>'+esc(t.brief)+'</p><p>'+esc(L(t.channel))+' · '+esc(L(t.evidence))+' · '+esc(fmt(t.due_at))+' · '+esc(cad(t.cadence_minutes))+' · '+esc(L('stop'))+' '+esc(fmt(t.stop_at))+'</p><p>'+esc(L(t.state))+(t.approved_until?' · '+esc(L('stop'))+' '+esc(fmt(t.approved_until)):'')+'</p><div class="row-actions">'+(model.drafts_enabled&&t.state==='draft'?button('approve','data-team-action="approve" data-id="'+esc(t.id)+'"','btn-primary'):'')+(['draft','approved'].includes(t.state)?button('revoke','data-team-action="revoke_task" data-id="'+esc(t.id)+'"'):'')+'</div><details><summary>'+esc(L('audit'))+'</summary><ul>'+t.audit.map(a=>'<li>'+esc(L(a.action==='draft'?'draft':a.action==='approve'?'approved':'revoked'))+' · '+esc(fmt(a.at))+'</li>').join('')+'</ul></details></article>').join('')||'<p>'+esc(L('empty'))+'</p>';
  grantList.innerHTML=(model.grants.map(g=>'<article class="card"><strong>'+esc(names[g.agent])+' · '+esc(L(g.active?'active':g.revoked_at?'revoked':'expired'))+'</strong><p>'+esc(g.channels.map(x=>L(x)).join(' · '))+'</p><p>'+esc(g.scopes.map(x=>L(x)).join(' · '))+'</p><p>'+esc(L('stop'))+' '+esc(fmt(g.expires_at))+'</p>'+(g.revoked_at?'<p>'+esc(L('revoked'))+' '+esc(fmt(g.revoked_at))+'</p>':button('revoke','data-team-action="revoke_grant" data-id="'+esc(g.id)+'"'))+'</article>').join('')||'<p>'+esc(L('empty'))+'</p>')+(model.grant_total>100?'<p>'+esc(L('more'))+'</p>':'');
  wrap.querySelector('[data-team-page]').textContent=String(page);
  prev.disabled=page<=1;next.disabled=page*20>=model.task_total;
 }
 function controls(){if(!live())return;wrap.querySelectorAll('form input,form select,form textarea,form button,[data-team-action]').forEach(x=>x.disabled=busy||!!pending);retry.hidden=!pending;retry.disabled=busy;wrap.querySelector('[data-team-refresh]').disabled=busy;prev.disabled=busy||!!pending||page<=1;next.disabled=busy||!!pending||!model||page*20>=model.task_total;syncStop();}
 function syncStop(){if(!live())return;const once=Number(byName('cadence').value)===0;if(once)byName('stop').value=byName('due').value;byName('stop').readOnly=once;}
 function defaults(){byName('due').value=localDate(new Date(Date.now()+3600000));byName('stop').value=byName('due').value;syncStop();}
 async function reload(){if(!live()||busy)return;busy=true;controls();notice.textContent=L('busy');try{model=await read();render();notice.textContent='';}catch{if(live()){model=null;form.hidden=true;taskList.textContent='';grantList.textContent='';notice.textContent=L('unavailable');}}finally{busy=false;controls();}}
 async function execute(req){if(!live()||busy)return;pending=req;busy=true;controls();notice.textContent=L('busy');try{
 const r=await backend.globalWriteRpc('kx_owner_team_mutate_review',req,live);if(!live()||!uuid(r?.id))throw Error('unconfirmed');
 const exact=await read(r.id);if(!ownerTeamReceiptMatches(r,exact,req))throw Error('unconfirmed');
 pending=null;if(req.p_action==='draft'){form.reset();defaults();page=1;}
 model=await read();render();notice.textContent=L('confirmed');
 }catch{if(live())notice.textContent=L('unconfirmed');}finally{busy=false;controls();}}
 function request(action,payload){if(!live()||busy||pending||!window.confirm(L('confirm')+'\n'+L('boundary')))return;
 if(!globalThis.crypto?.randomUUID){notice.textContent=L('unavailable');return;}
 void execute({p_action:action,p_request:crypto.randomUUID(),p_payload:payload,p_confirm:true});}
 form.addEventListener('change',syncStop);
 form.addEventListener('submit',e=>{e.preventDefault();if(!live()||!model?.drafts_enabled||!form.reportValidity())return;try{request('draft',{target:byName('target').value,scope:byName('scope').value,channel:byName('channel').value,brief:byName('brief').value.trim(),evidence:byName('evidence').value,due_at:new Date(byName('due').value).toISOString(),stop_at:new Date(byName('stop').value).toISOString(),cadence_minutes:Number(byName('cadence').value)});}catch{notice.textContent=L('unavailable');}});
 wrap.addEventListener('click',e=>{const b=e.target.closest('button[data-team-action]');if(!b||!live()||!model||busy||pending)return;const a=b.dataset.teamAction,row=(a==='revoke_grant'?model.grants:model.tasks).find(t=>t.id===b.dataset.id);if(row&&['approve','revoke_task','revoke_grant'].includes(a))request(a,{id:row.id,expected:row.revision});});
 retry.onclick=()=>{if(pending)void execute(pending);};
 wrap.querySelector('[data-team-refresh]').onclick=()=>{if(!pending||window.confirm(L('unconfirmed'))){pending=null;void reload();}};
 prev.onclick=()=>{if(page>1&&!busy&&!pending){page--;void reload();}};
 next.onclick=()=>{if(model&&page*20<model.task_total&&!busy&&!pending){page++;void reload();}};
 defaults();await reload();
}
