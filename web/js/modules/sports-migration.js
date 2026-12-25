import {state} from '../core/state.js';
import {releaseReady,examplesAllowed} from '../core/release-readiness.js';
import {accountContextKey,accountContextChanged} from '../core/account-context.js';
import {captureCommerceContext} from '../core/commerce-context-guard.js';
import {usageWorkspaceContext,workspaceIdentityChanged,isManagedWorkspaceActive} from '../ui/personal-navigation.js';
import {openDetail,discardModalLayer} from '../ui/components.js';
import {esc} from '../core/utils.js';
import {sportMigrationCopy as copy} from '../i18n/sports-migration-copy.js';
import {sportFields,SPORT_DEMO_EVENT,sportTemplate,demoSportCsv,demoSportCsvIssues,parseSportCsv,suggestSportMapping,createSportStaging} from '../core/sports-migration-model.js';
const L=k=>esc(copy(k));
const roles=new Set(['direccion','secretaria','coordinacion']);
const events=[workspaceIdentityChanged,accountContextChanged,'kombax-identity-changed','uw-kombax-private-context-changed','hashchange','popstate'];
export function sportsMigrationScope(context={}){
 const s=state.session,w=usageWorkspaceContext();
 if(!releaseReady('sportsMigrationDemo')||!examplesAllowed()||!s?.id||s.support_mode)return null;
 if(s.club_id&&roles.has(s.rol)&&(!s.active_club_role||s.active_club_role===s.rol)&&!w&&(!context.profileType||context.profileType==='club')&&!context.profileId&&(!context.tenantRef||context.tenantRef==='club:'+s.club_id))return {type:'club',id:s.club_id};
 if(!s.club_id&&w?.type==='federacion'&&w.profileId&&isManagedWorkspaceActive(w.profileId)&&(!context.profileType||context.profileType==='federacion')&&(!context.profileId||context.profileId===w.profileId)&&(!context.tenantRef||context.tenantRef==='profile:'+w.profileId))return {type:'federacion',id:w.profileId};
 return null;
}
export function openSportsMigration({context={},eventId=null,onHandoff,isCurrent=()=>true}={}){
 const scope=sportsMigrationScope(context),s=state.session,key=accountContextKey(s),frozen=captureCommerceContext();
 if(!scope||!isCurrent())return;
 // The actual event is only contextual; the simulated records always use the disjoint synthetic event.
 const eventRef=typeof eventId==='string'&&/^[a-f0-9-]{36}$/i.test(eventId)?eventId.slice(-8):'';
 const currentScope=()=>{const n=sportsMigrationScope(context);return n&&n.type===scope.type&&n.id===scope.id&&state.session===s&&accountContextKey(s)===key&&frozen()&&isCurrent();};
 const modal=openDetail({title:copy('title'),subtitle:'KOMBAX Assist · DEMO',width:'980px',className:'kx-sports-migration-modal',body:'<section class="kx-sports-migration" aria-live="polite"></section>'});
 const host=modal.wrap.querySelector('.kx-sports-migration');
 let stage=createSportStaging(),parsed=null,mapping=null,prepared=null,delimiter=',',error='',notice='',closed=false,readGeneration=0,reviewMode=false,rollbackMode=false;
 const current=()=>!closed&&modal.wrap.isConnected&&currentScope();
 function clean(){if(closed)return;closed=true;readGeneration++;stage=parsed=mapping=prepared=null;host.replaceChildren();events.forEach(e=>window.removeEventListener(e,close));observer.disconnect();}
 function close(){clean();discardModalLayer(modal.wrap);}
 const observer=new MutationObserver(()=>{if(!currentScope())close();else if(!modal.wrap.isConnected&&!modal.wrap.hasAttribute('data-kx-modal-suspended'))clean();});
 observer.observe(document.body,{childList:true,subtree:true});
 modal.wrap.addEventListener('kx:modal-before-close',clean,{once:true});events.forEach(e=>window.addEventListener(e,close));
 const button=(action,label,primary=false,attrs='')=>'<button type="button" class="btn '+(primary?'btn-primary':'btn-ghost')+'" data-sports-action="'+esc(action)+'" '+attrs+'>'+L(label)+'</button>';
 function assign(source){
  parsed=mapping=prepared=null;reviewMode=rollbackMode=false;notice=error='';
  try{parsed=parseSportCsv(source,delimiter);mapping=suggestSportMapping(parsed.headers);}catch(e){error=e.message;}
  draw();
 }
 function draw(){
  if(!current())return;
  const snapshot=stage.snapshot(),plan=prepared?.plan;
  const checks=[['stepFile',!!parsed],['stepMap',!!mapping&&sportFields.every(k=>mapping[k]>=0)&&new Set(sportFields.map(k=>mapping[k])).size===sportFields.length],['stepReview',!!plan&&!plan.summary.blocked],['stepConfirm',snapshot.receipt?.result==='staged']];
  host.innerHTML='<header class="kx-sports-migration-hero"><span>DEMO · KOMBAX Assist</span><h3>'+L('title')+'</h3><p>'+L('intro')+'</p><p><strong>'+L('context')+':</strong> '+esc(scope.type)+' · #'+esc(String(scope.id).slice(-8))+(eventRef?' · '+L('event')+' #'+esc(eventRef):'')+'<br>'+L('demoEvent')+': <b>'+SPORT_DEMO_EVENT+'</b></p></header><p class="kx-sports-migration-note">'+L('localOnly')+'</p>'+
    (error?'<p role="alert" class="alert alert-error">'+L(error)+'</p>':'')+(notice?'<p role="status" class="kx-sports-migration-success">'+L(notice)+'</p>':'')+
    '<div class="row-actions">'+button('template','template')+button('example','example',true)+button('issues','issues')+'</div>'+
    '<div class="kx-sports-migration-fields"><label>'+L('delimiter')+'<select data-sports-delimiter><option value="," '+(delimiter===','?'selected':'')+'>,</option><option value=";" '+(delimiter===';'?'selected':'')+'>;</option><option value="tab" '+(delimiter==='\t'?'selected':'')+'>TAB</option></select></label><label>'+L('upload')+'<input type="file" accept=".csv,text/csv,text/tab-separated-values" data-sports-file></label></div>'+
    '<section class="kx-sports-migration-check"><h4>'+L('checklist')+'</h4><ol>'+checks.map(([k,ok])=>'<li><span>'+L(k)+'</span><b data-check="'+esc(k)+'" class="'+(ok?'done':'')+'">'+L(ok?'done':'pending')+'</b></li>').join('')+'</ol><p>'+L('nextSupport')+'</p>'+(typeof onHandoff==='function'?button('support','support'):'')+'</section>'+
    (parsed?'<section><h4>'+L('mapping')+'</h4><div class="kx-sports-migration-fields">'+sportFields.map(k=>'<label>'+L(k)+'<select data-sports-map="'+esc(k)+'"><option value="-1">—</option>'+parsed.headers.map((h,i)=>'<option value="'+i+'" '+(mapping[k]===i?'selected':'')+'>'+esc(h)+'</option>').join('')+'</select></label>').join('')+'</div><div class="row-actions">'+button('preview','preview',true)+button('reset','reset')+'</div></section>':'')+
    (plan?'<section class="kx-sports-migration-diff"><h4>'+L('preview')+'</h4><div class="kx-sports-migration-summary">'+Object.entries(plan.summary).map(([k,n])=>'<article><span>'+L(k)+'</span><strong>'+n+'</strong></article>').join('')+'</div><div class="kx-sports-migration-rows">'+plan.rows.map(r=>'<article><header><strong>#'+r.line+' · '+esc(/^00000000-2021-4000-8000-000000000[0-9]{3}$/.test(r.next.reference)?'DEMO #'+r.next.reference.slice(-4):'—')+'</strong><span class="badge">'+L(r.status)+'</span></header><div>'+L('discipline')+': '+esc(r.next.discipline||'—')+' · '+L('license')+': '+esc(r.next.license||'—')+'</div><div>'+L('weight')+' · '+L('before')+': '+esc(r.before?.weight||'—')+' → '+L('after')+': '+esc(Number.isFinite(Number(r.next.weight))?r.next.weight:'—')+'</div>'+(r.errors.length?'<ul>'+r.errors.map(e=>'<li>'+L(e)+'</li>').join('')+'</ul>':'')+'</article>').join('')+'</div>'+(plan.eligible&&!reviewMode?button('review','confirm',true):'')+(plan.eligible&&reviewMode?'<label class="kx-sports-migration-confirm"><input type="checkbox" data-sports-confirm> '+L('approve')+'</label>'+button('confirm','confirm',true,'disabled'):'')+(!plan.eligible&&!plan.summary.blocked?'<p>'+L('nothing')+'</p>':'')+'</section>':'')+
    (snapshot.canRollback?'<section class="kx-sports-migration-check">'+(!rollbackMode?button('rollback-review','rollback'):'<label class="kx-sports-migration-confirm"><input type="checkbox" data-sports-rollback> '+L('rollbackApprove')+'</label>'+button('rollback','rollback',false,'disabled'))+'</section>':'')+
    '<div class="row-actions">'+button('close','close')+'</div>';
  host.querySelector('[data-sports-file]')?.addEventListener('change',async e=>{
   const file=e.target.files?.[0],gen=++readGeneration;if(!file)return;
   if(file.size>65536){error='fileLimit';parsed=mapping=prepared=null;draw();return;}
   if(!/\.csv$/i.test(file.name)){error='csvInvalid';parsed=mapping=prepared=null;draw();return;}
   try{const source=await file.text();if(current()&&gen===readGeneration)assign(source);}
   catch{if(current()&&gen===readGeneration){error='csvInvalid';parsed=mapping=prepared=null;draw();}}
  });
  host.querySelector('[data-sports-delimiter]')?.addEventListener('change',e=>{readGeneration++;delimiter=e.target.value==='tab'?'\t':e.target.value;parsed=mapping=prepared=null;reviewMode=false;error=notice='';draw();});
  host.querySelectorAll('[data-sports-map]').forEach(el=>el.addEventListener('change',()=>{mapping[el.dataset.sportsMap]=Number(el.value);prepared=null;reviewMode=false;draw();}));
  for(const [check,action] of [['confirm','confirm'],['rollback','rollback']])host.querySelector('[data-sports-'+check+']')?.addEventListener('change',e=>{const target=host.querySelector('[data-sports-action="'+action+'"]');if(target)target.disabled=!e.target.checked;});
  host.querySelectorAll('[data-sports-action]').forEach(b=>b.onclick=()=>{
   if(!current())return;
   const action=b.dataset.sportsAction;error='';
   try{
    if(action==='close')return close();
    if(action==='support'){close();if(currentScope())onHandoff();return;}
    if(action==='template'){const url=URL.createObjectURL(new Blob([sportTemplate()],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='kombax-sports-demo.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);return;}
    if(action==='example'||action==='issues'){readGeneration++;delimiter=',';return assign(action==='example'?demoSportCsv():demoSportCsvIssues());}
    if(action==='reset'){readGeneration++;parsed=mapping=prepared=null;reviewMode=false;notice='';}
    if(action==='preview'){prepared=stage.prepare(parsed,mapping);reviewMode=false;notice='';}
    if(action==='review')reviewMode=true;
    if(action==='confirm'&&reviewMode&&prepared?.plan.eligible){const result=stage.confirm(parsed,mapping,prepared.revision,host.querySelector('[data-sports-confirm]')?.checked===true);notice=result.result==='same'?'nothing':'staged';prepared=stage.prepare(parsed,mapping);reviewMode=false;rollbackMode=false;}
    if(action==='rollback-review'){rollbackMode=true;reviewMode=false;}
    if(action==='rollback'&&rollbackMode){stage.rollback(snapshot.revision,host.querySelector('[data-sports-rollback]')?.checked===true);notice='rolledBack';rollbackMode=false;reviewMode=false;if(parsed)prepared=stage.prepare(parsed,mapping);}
   }catch(e){error=e.message;reviewMode=rollbackMode=false;}
   draw();
  });
 }
 draw();return modal;
}
