import {federationBoutCopy as B,federationBoutHistoryCount} from '../i18n/federation-bout-validation-copy.js';
import {getLocale} from '../i18n/index.js';
import {formatDate} from '../i18n/formatters.js';
import {sportRecordCopy as C} from '../i18n/sport-record-copy.js';
import {releaseReady} from '../core/release-readiness.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {esc} from '../core/utils.js';
import {openDetail,openForm,toast,discardModalLayer} from '../ui/components.js';

const isId=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const enabled=()=>releaseReady('sportRecordScope20236');
const list=x=>Array.isArray(x)?x:[];
const keys=['fights','wins','losses','draws','no_contests'];
const outcomes=['win','loss','draw','no_contest'];
const read=(method,args)=>backend.globalReadRpc('kx_sport_record_'+method+'_20236',args);
const write=(method,args,live)=>backend.globalWriteRpc('kx_sport_record_'+method+'_20236',args,live);
const text=v=>v==null?'—':String(v);
const error=e=>String(e?.message||'').includes('SPORT_RECORD_STALE')?C('stale'):String(e?.message||'').includes('SPORT_RECORD_INCONSISTENT')?C('inconsistent'):String(e?.message||'').includes('SPORT_RECORD_DUPLICATE')?C('duplicate'):C('review');
const security=()=>{
 const actor=state.session,context=accountContextKey(actor),guard=captureCommerceContext({anchor:null});
 return ()=>enabled()&&!!actor?.id&&!actor.support_mode&&state.session===actor&&context===accountContextKey(state.session)&&guard();
};
function protectedDetail(options,still){const modal=openDetail({...options,closeMode:'back'});modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(()=>still()&&(modal.wrap.isConnected||modal.wrap.hasAttribute('data-kx-modal-suspended')),modal);return modal;}
function protectedForm(options,still){let modal;modal=openForm({...options,closeOnlyOwned:true,onSubmit:async(values,context)=>{await options.onSubmit(values,context);if(modal.wrap.isConnected)discardModalLayer(modal.wrap);}});modal.discard=()=>discardModalLayer(modal.wrap);bindCommerceViewGuard(()=>still()&&(modal.wrap.isConnected||modal.wrap.hasAttribute('data-kx-modal-suspended')),modal);return modal;}
const button=(key,{primary=false}={})=>'<button type="button" class="btn btn-'+(primary?'primary':'ghost')+'" data-sr="'+esc(key)+'">'+esc(C(key))+'</button>';
const input=(key,v)=>'<label><span>'+esc(C(key))+'</span><input type="number" min="0" max="99999" step="1" name="'+esc(key)+'" value="'+esc(v??'')+'" placeholder="—"></label>';
const argsFor=({athlete,kind,context,scope})=>({p_athlete:athlete,p_kind:kind,p_context:context,p_scope:scope||null});
const goodRecord=(v,ctx)=>v?.id===ctx.athlete&&Number.isSafeInteger(v.revision)&&v.revision>=0&&v.summary&&v.detail_counts&&Array.isArray(v.bouts)&&keys.every(k=>v.summary[k]===null||Number.isSafeInteger(v.summary[k]));

export async function openSportRecordEditor(ctx){
 if(!enabled()||!isId(ctx?.athlete)||!isId(ctx?.context)||!['holder','club','representative'].includes(ctx?.kind)||(ctx.kind!=='holder'&&!isId(ctx.scope)))return;
 const still=security(),args=argsFor(ctx);if(!still())return;
 const {wrap}=protectedDetail({title:C('title'),subtitle:C('declared'),body:'<div class="kx-sport-record-editor" data-sr-host></div>'},still);
 const live=()=>still()&&(wrap.isConnected||wrap.hasAttribute('data-kx-modal-suspended')),host=wrap.querySelector('[data-sr-host]');
 let record=null,busy=false,edit=null,searchTurn=0,verified=[];
 const status=(message='')=>{if(live())host.querySelector('[data-sr-status]')?.replaceChildren(message);};
 const readback=async()=>{const v=await read('read',args);if(!live()||!goodRecord(v,ctx))throw Error();verified=[];if(releaseReady('federationBoutValidation20239'))try{const rows=await backend.globalReadRpc('kx_sport_verified_bouts_20239',args);if(live()&&Array.isArray(rows))verified=rows.filter(x=>x.status==='verified'&&isId(x.declared)&&typeof x.issuer==='string');}catch{}if(!live())throw Error();return v;};
 async function load(){if(!live()||busy)return;busy=true;try{record=await readback();if(live())render();}catch(e){if(live())host.innerHTML='<p role="status">'+esc(error(e))+'</p>'+button('reload');host.querySelector('[data-sr=reload]')?.addEventListener('click',load);}finally{busy=false;}}
 async function mutate(action,data,verify){
  if(!live()||busy||!record)return;
  busy=true;host.querySelectorAll('button').forEach(b=>b.disabled=true);
  try{
   const saved=await write('write',{...args,p_revision:record.revision,p_action:action,p_data:data},live);
   if(!live()||!goodRecord(saved,ctx)||!verify(saved))throw Error();
   const fresh=await readback();if(fresh.revision!==saved.revision||!verify(fresh,saved))throw Error();
   record=fresh;edit=null;render();status(C('saved'));
  }catch(e){if(live()){status(error(e));host.querySelectorAll('button').forEach(b=>b.disabled=false);}}finally{busy=false;}
 }
 function render(){
  if(!live())return;
  const r=record;
  host.innerHTML='<header class="kx-sr-heading"><div><h2>'+esc(r.name)+'</h2><p>'+esc(C('official'))+'</p></div><div class="kx-sr-count">'+esc(text(r.detail_counts.fights))+'<small>'+esc(C('detail'))+'</small></div></header>'
   +(verified.length?'<p class="kx-sr-note">'+esc(federationBoutHistoryCount(verified.length))+'</p>':'')+'<section class="kx-sr-panel"><h3>'+esc(C('summary'))+'</h3><p>'+esc(C('explanation'))+'</p><form data-sr-summary><div class="kx-sr-stats">'+keys.map(k=>input(k,r.summary[k])).join('')+'</div><button class="btn btn-primary" type="submit">'+esc(C('save'))+'</button></form>'+(!r.coherent?'<p role="alert">'+esc(C('inconsistent'))+'</p>':'')+'</section>'
   +(ctx.kind==='club'&&r.allow_public===true?'<section class="kx-sr-panel"><h3>'+esc(C('visibility'))+'</h3><form data-sr-visibility><label class="kx-sr-check"><input name="totals" type="checkbox" '+(r.public_totals?'checked':'')+'>'+esc(C('showTotals'))+'</label><label class="kx-sr-check"><input name="history" type="checkbox" '+(r.public_history?'checked':'')+'>'+esc(C('showHistory'))+'</label><button class="btn btn-primary" type="submit">'+esc(C('publish'))+'</button></form></section>':'')
   +'<section class="kx-sr-panel"><div class="kx-sr-head"><h3>'+esc(C('detail'))+'</h3>'+button('add',{primary:true})+'</div><div class="kx-sr-bout-list">'+(r.bouts.length?r.bouts.map(b=>'<article><div><time>'+esc(formatDate(b.date,{locale:getLocale(),dateStyle:'medium'}))+'</time><strong>'+esc(b.event)+'</strong><small>'+esc(b.discipline+(b.opponent?' · '+b.opponent:''))+'</small></div><span class="kx-sr-outcome" data-outcome="'+esc(b.outcome)+'">'+esc(C(b.outcome))+'</span>'+(verified.find(x=>x.declared===b.id)?'<small>'+esc(B('verifiedBy'))+' '+esc(verified.find(x=>x.declared===b.id).issuer)+'</small>':'')+'<div class="kx-sr-actions"><button type="button" class="btn btn-ghost btn-sm" data-sr-edit="'+esc(b.id)+'">'+esc(C('edit'))+'</button><button type="button" class="btn btn-ghost btn-sm" data-sr-remove="'+esc(b.id)+'">'+esc(C('remove'))+'</button></div></article>').join(''):'<p>'+esc(C('empty'))+'</p>')+'</div><div data-sr-bout-edit></div></section><p role="status" aria-live="polite" data-sr-status></p>'+button('reload');
  const form=host.querySelector('[data-sr-summary]');
  if(ctx.kind==='club'&&releaseReady('sportRecordClubValidation20247')){const validation=document.createElement('section');form.after(validation);let dirty=false;form.addEventListener('input',()=>{dirty=true;});void import('./sport-record-validation.js').then(m=>live()&&m.mountClubRecordValidation(validation,{args:{p_club:ctx.context,p_subject:ctx.athlete,p_kind:'athlete',p_scope:ctx.scope},live:()=>live()&&validation.isConnected&&!busy,revision:r.revision,dirty:()=>dirty}));}
  form.onsubmit=e=>{e.preventDefault();if(!live()||busy||!form.reportValidity())return;const values=Object.fromEntries(keys.map(k=>[k,form.elements[k].value===''?null:Number(form.elements[k].value)]));if(keys.some(k=>values[k]!==null&&(!Number.isSafeInteger(values[k])||values[k]<0||values[k]>99999))){status(C('inconsistent'));return;}void mutate('summary',values,v=>keys.every(k=>v.summary[k]===values[k]));};
  const vis=host.querySelector('[data-sr-visibility]');
  if(vis){vis.elements.totals.onchange=()=>{if(!vis.elements.totals.checked)vis.elements.history.checked=false;};vis.elements.history.onchange=()=>{if(vis.elements.history.checked)vis.elements.totals.checked=true;};vis.onsubmit=e=>{e.preventDefault();const p={totals:vis.elements.totals.checked,history:vis.elements.history.checked};void mutate('visibility',p,v=>v.public_totals===p.totals&&v.public_history===p.history);};}
  host.querySelector('[data-sr=reload]').onclick=load;
  host.querySelector('[data-sr=add]').onclick=()=>editBout({});
  host.querySelectorAll('[data-sr-edit]').forEach(x=>x.onclick=()=>{const b=r.bouts.find(v=>v.id===x.dataset.srEdit);if(b)editBout(b);});
  host.querySelectorAll('[data-sr-remove]').forEach(x=>x.onclick=()=>{if(!live()||busy)return;const id=x.dataset.srRemove;protectedForm({closeOnlyOwned:true,title:C('remove'),subtitle:C('removeConfirm'),fields:[],submitText:C('remove'),onSubmit:async()=>{await mutate('remove_bout',{id},v=>!v.bouts.some(b=>b.id===id));},width:'480px'},still);});
 }
 function editBout(b){
  if(!live()||busy)return;const slot=host.querySelector('[data-sr-bout-edit]');edit={id:b.id||null,opponent_id:isId(b.opponent_id)?b.opponent_id:null,opponent:b.opponent||''};++searchTurn;
  slot.innerHTML='<form class="kx-sr-bout-form"><h3>'+esc(C(b.id?'edit':'add'))+'</h3><div class="kx-sr-fields"><label>'+esc(C('date'))+'<input type="date" name="date" required value="'+esc(b.date||'')+'"></label><label>'+esc(C('event'))+'<input name="event" required maxlength="120" value="'+esc(b.event||'')+'"></label><label>'+esc(C('discipline'))+'<input name="discipline" required maxlength="80" value="'+esc(b.discipline||'')+'"></label><label>'+esc(C('outcome'))+'<select name="outcome" required><option value="">—</option>'+outcomes.map(k=>'<option value="'+esc(k)+'" '+(b.outcome===k?'selected':'')+'>'+esc(C(k))+'</option>').join('')+'</select></label></div>'
   +'<label>'+esc(C('opponent'))+'<input type="search" name="opponent_query" maxlength="100" placeholder="'+esc(C('search'))+'"></label><p>'+esc(C('opponentHint'))+'</p><div class="kx-sr-actions">'+button('search')+button('none')+'</div><p data-sr-selected>'+esc(edit.opponent||C('none'))+'</p><div data-sr-results></div><div class="kx-sr-actions"><button type="submit" class="btn btn-primary">'+esc(C('saveBout'))+'</button>'+button('cancel')+'</div></form>';
  const f=slot.querySelector('form'),selected=f.querySelector('[data-sr-selected]'),results=f.querySelector('[data-sr-results]');
  f.querySelector('[data-sr=none]').onclick=()=>{if(!live())return;edit.opponent_id=null;edit.opponent='';selected.textContent=C('none');};
  f.querySelector('[data-sr=cancel]').onclick=()=>{edit=null;++searchTurn;slot.replaceChildren();};
  f.querySelector('[data-sr=search]').onclick=async()=>{if(!live()||!edit)return;const turn=++searchTurn,q=f.elements.opponent_query.value.trim();if(q.length<2)return;try{const rows=list(await backend.globalReadRpc('kx_sport_find_opponents_r280',{p_query:q})).filter(v=>isId(v.id)&&v.id!==ctx.athlete&&typeof v.name==='string');if(!live()||turn!==searchTurn||!slot.isConnected||!edit)return;results.replaceChildren();for(const v of rows){const btn=document.createElement('button');btn.type='button';btn.className='btn btn-ghost btn-sm';btn.textContent=v.name;btn.onclick=()=>{if(live()&&turn===searchTurn&&edit){edit.opponent_id=v.id;edit.opponent=v.name;selected.textContent=v.name;results.replaceChildren();}};results.append(btn);}if(!rows.length)results.textContent=C('none');}catch{if(live()&&turn===searchTurn)status(C('review'));}};
  f.onsubmit=e=>{e.preventDefault();if(!live()||busy||!edit||!f.reportValidity())return;const p={id:edit.id,date:f.elements.date.value,event:f.elements.event.value.trim(),discipline:f.elements.discipline.value.trim(),outcome:f.elements.outcome.value,opponent_id:edit.opponent_id};if(!p.event||!p.discipline||!outcomes.includes(p.outcome))return;void mutate('save_bout',p,(v,saved)=>{const id=p.id||saved?.saved_bout||v.saved_bout;return isId(id)&&v.bouts.some(x=>x.id===id&&x.date===p.date&&x.event===p.event&&x.discipline===p.discipline&&x.outcome===p.outcome&&(x.opponent_id||null)===p.opponent_id);});};
  slot.scrollIntoView({block:'nearest'});
 }
 await load();
}
export async function openSportRecordPermissions({athlete,competitor}){
 if(!enabled()||!isId(athlete)||!isId(competitor))return;
 const still=security(),{wrap}=protectedDetail({title:C('scope'),subtitle:C('declared'),body:'<div data-sr-permissions class="kx-sport-record-editor"></div>'},still),host=wrap.querySelector('[data-sr-permissions]'),live=()=>still()&&(wrap.isConnected||wrap.hasAttribute('data-kx-modal-suspended'));
 async function load(){if(!live())return;try{
 const data=await read('scopes',{p_kind:'holder',p_context:competitor,p_athlete:athlete,p_member:null});if(!live())return;host.replaceChildren();
 const add=(row,kind)=>{
  if(!isId(row.id))return;const article=document.createElement('article');article.className='kx-sr-panel';const name=document.createElement('strong');name.textContent=row.name;article.append(name);
  if(isId(row.scope)){if(row.current){const small=document.createElement('p');small.textContent=C('active')+' · '+C(kind==='club'&&row.allow_public===true?'publicAllowed':'editOnly');article.append(small);}const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=C('revoke');b.onclick=()=>revoke(row.scope);article.append(b);}
  else{const b=document.createElement('button');b.type='button';b.className='btn btn-primary';b.textContent=C('permit');b.onclick=()=>{if(!live())return;protectedForm({closeOnlyOwned:true,title:C('permit'),subtitle:C(kind==='club'?'clubNotice':'repNotice'),fields:[...(kind==='club'?[{name:'public',type:'checkbox',label:C('allowPublic'),value:false}]:[]),{name:'confirm',type:'checkbox',required:true,label:C('confirm'),value:false}],submitText:C('permit'),onSubmit:async v=>{if(!live()||v.confirm!==true)throw Error(C('review'));const out=await write('grant',{p_athlete:athlete,p_club_grant:kind==='club'?row.id:null,p_relation:kind==='representative'?row.id:null,p_document:null,p_public:kind==='club'&&v.public===true,p_confirm:true},live);if(!isId(out))throw Error(C('review'));await load();if(live())toast(C('saved'));}},still);};article.append(b);}
  host.append(article);
 };
 const revoke=id=>{if(!live())return;protectedForm({closeOnlyOwned:true,title:C('revoke'),subtitle:C('revokeConfirm'),fields:[],submitText:C('revoke'),onSubmit:async()=>{if(!live()||await write('revoke',{p_scope:id},live)!==true)throw Error(C('review'));await load();},width:'480px'},still);};
 list(data?.clubs).forEach(v=>add(v,'club'));list(data?.representatives).forEach(v=>add(v,'representative'));const shown=new Set([...list(data?.clubs),...list(data?.representatives)].map(v=>v.scope));
 list(data?.withdrawable).filter(v=>isId(v.id)&&!shown.has(v.id)).forEach(v=>{const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=C('revoke');b.onclick=()=>revoke(v.id);host.append(b);});
 if(!host.children.length)host.textContent=C('noScope');
 }catch(e){if(live())host.textContent=error(e);}}
 await load();
}
export async function openClubSportRecord(club,member){
 if(!enabled()||!isId(club)||!isId(member))return;const still=security();if(!still())return;
 try{const data=await read('scopes',{p_kind:'club',p_context:club,p_athlete:null,p_member:member});if(!still())return;const rows=list(data?.records);if(rows.length!==1||!isId(rows[0].athlete)||!isId(rows[0].parent)){toast(C('createFirst'),'warning');return;}const r=rows[0];
 if(r.current===true&&isId(r.scope)){return openSportRecordEditor({athlete:r.athlete,kind:'club',context:club,scope:r.scope});}
 const docs=list(await backend.globalReadRpc('kx_club_fighter_documents_v1',{p_club:club,p_socio:member})).filter(v=>isId(v.id));if(!still())return;
 if(!docs.length){protectedDetail({title:C('scope'),body:'<p>'+esc(C('noDoc'))+'</p>'},still);return;}
 protectedForm({closeOnlyOwned:true,title:C('permit'),subtitle:C('clubNotice'),fields:[{name:'doc',type:'select',required:true,label:C('document'),value:'',options:[{value:'',label:'—'},...docs.map(d=>({value:d.id,label:String(d.kind)+' · '+String(d.date)}))]},{name:'public',type:'checkbox',value:false,label:C('allowPublic')},{name:'confirm',type:'checkbox',required:true,value:false,label:C('attest'),full:true}],submitText:C('permit'),onSubmit:async v=>{if(!still()||v.confirm!==true||!docs.some(d=>d.id===v.doc))throw Error(C('review'));const out=await write('grant',{p_athlete:r.athlete,p_club_grant:r.parent,p_relation:null,p_document:v.doc,p_public:v.public===true,p_confirm:true},still);if(!isId(out))throw Error(C('review'));const next=await read('scopes',{p_kind:'club',p_context:club,p_athlete:r.athlete,p_member:member});if(!still()||!list(next?.records).some(x=>x.athlete===r.athlete&&x.scope===out&&x.current===true))throw Error(C('review'));setTimeout(()=>{if(still())void openSportRecordEditor({athlete:r.athlete,kind:'club',context:club,scope:out});},0);}},still);
 }catch(e){if(still())toast(error(e),'warning');}
}
export async function openRepresentedSportRecords(profile){
 if(!enabled()||!isId(profile))return;
 const still=security(),{wrap}=protectedDetail({title:C('represented'),subtitle:C('repNotice'),body:'<div class="kx-sport-record-editor" data-sr-represented></div>'},still),host=wrap.querySelector('[data-sr-represented]'),live=()=>still()&&(wrap.isConnected||wrap.hasAttribute('data-kx-modal-suspended'));
 try{const data=await read('scopes',{p_kind:'representative',p_context:profile,p_athlete:null,p_member:null});if(!live())return;for(const r of list(data?.records).filter(x=>isId(x.athlete)&&isId(x.scope))){const b=document.createElement('button');b.type='button';b.className='btn btn-ghost';b.textContent=r.name+' · '+C('title');b.onclick=()=>{if(live())void openSportRecordEditor({athlete:r.athlete,kind:'representative',context:profile,scope:r.scope});};host.append(b);}if(!host.children.length)host.textContent=C('noScope');}catch(e){if(live())host.textContent=error(e);}
}
