import {ownerMediaCredentialsCopy as copy} from '../i18n/owner-media-credentials-copy.js';
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(x);
const digest=x=>typeof x==='string'&&/^[0-9a-f]{32}$/i.test(x);
const node=(tag,text='',cls='')=>{const el=document.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el;};
const button=(text,action,style='ghost')=>{const el=node('button',text,'btn btn-'+style);el.type='button';el.onclick=action;return el;};
const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleDateString():'—';
const stateKeys={pending:'pending',verified:'verified',rejected:'rejected',revoked:'revoked',expired:'expired',active:'active',approved:'approved',none:'unknown'};
const tierKeys={sport:'sport',advanced:'advanced',pro:'pro'};
export function mountOwnerMediaCredentials(slot,{scope,valid,read,write,mountMedia=null,openTeam=null,openGuardianOriginal=null,openAgeCase=null,locale}={}){
 if(!slot?.isConnected||!scope||!uuid(scope.id)||!['club','account'].includes(scope.type)||typeof valid!=='function'||typeof read!=='function'||typeof write!=='function'||!valid())return null;
 const scopeId=scope.id,scopeType=scope.type,T=k=>copy(k,locale);let disposed=false,generation=0,ageSerial=0,busy=false,data=null,preview=null;
 const current=()=>!disposed&&slot.isConnected&&valid()&&scope.id===scopeId&&scope.type===scopeType;
 const section=node('section','','kx-platform-section');section.dataset.ownerMediaCredentials='';
 section.append(node('h3',T('title')),node('p',T('intro'),'muted'));
 const policy=node('div'),team=node('div','','row-actions'),status=node('p','','muted'),content=node('div'),caseHost=node('div'),editor=node('div');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');policy.dataset.ownerMediaPolicy='';content.dataset.ownerMediaRows='';editor.dataset.ownerMediaEditor='';caseHost.dataset.ownerMediaCase='';
 section.append(policy,team,status,content,caseHost,editor);slot.replaceChildren(section);
 const setStatus=v=>{if(current())status.textContent=T(v)};
 const ageOpener=openAgeCase||((host,args)=>{const load=args.kind==='document_age'?import('./member-sport-doc-age-review.js'):import('./member-sport-age-review.js');void load.then(m=>{if(args.valid()){const mount=args.kind==='document_age'?m.mountMemberSportDocAgeOwner:m.mountMemberSportAgeOwner;mount(host,{selectedCase:{account:args.account,grant:args.grant},scopeCurrent:args.valid,onChanged:args.onChanged,autoOpen:true});if(args.valid()&&!host.hasChildNodes())host.textContent=T('unavailable');}}).catch(()=>{if(args.valid())host.textContent=T('unavailable');});});
 const safeRow=r=>r&&uuid(r.id)&&digest(r.revision)&&typeof r.state==='string';
 const guardianRow=r=>safeRow(r)&&['pending','verified','rejected','revoked','expired'].includes(r.state)&&r.approval_available===false;
 const sportRow=r=>safeRow(r)&&['active','revoked'].includes(r.state)&&['sport','advanced','pro'].includes(r.tier)&&['sport','advanced','pro'].includes(r.requested_tier)&&typeof r.approval_available==='boolean';
 const accepted=r=>r?.ok===true&&r.review_only===true&&r.subject?.id===scopeId&&r.subject?.type===scopeType&&typeof r.gate_enabled==='boolean'&&r.consent_override===false&&Array.isArray(r.guardian_requests)&&Array.isArray(r.sport_ids)&&Array.isArray(r.existing_age_cases)&&Array.isArray(r.document_age_cases)&&r.guardian_requests.length<=100&&r.sport_ids.length<=20&&r.existing_age_cases.length<=30&&r.document_age_cases.length<=30&&r.guardian_requests.every(guardianRow)&&r.sport_ids.every(sportRow)&&r.existing_age_cases.every(x=>uuid(x?.grant)&&x.kind==='existing_age')&&r.document_age_cases.every(x=>uuid(x?.grant)&&x.kind==='document_age')&&(scopeType==='club'?r.sport_ids.length===0&&r.existing_age_cases.length===0&&r.document_age_cases.length===0:r.guardian_requests.length===0);
 const stateText=value=>T(stateKeys[value]||'unknown');const tierText=value=>T(tierKeys[value]||'unknown');
 const heading=(parent,title,subtitle)=>{parent.append(node('h4',T(title)));if(subtitle)parent.append(node('p',T(subtitle),'muted'));};
 const refresh=async(msg='')=>{if(!current()||busy)return;const ticket=++generation;ageSerial++;data=null;preview=null;content.replaceChildren();editor.replaceChildren();caseHost.replaceChildren();setStatus('loading');try{const r=await read({p_type:scopeType,p_subject:scopeId},()=>current()&&generation===ticket);if(!current()||generation!==ticket)return;if(!accepted(r))throw Error();data=r;draw();setStatus(msg||'ready');}catch{if(current()&&generation===ticket){setStatus('unavailable');content.append(button(T('refresh'),()=>void refresh()));}}};
 const rowActions=(row,kind)=>{if(data.gate_enabled!==true)return [];
 if(kind==='guardian')return row.state==='pending'?['reject']:row.state==='verified'?['revoke']:[];
 if(row.state!=='active')return [];const pending=Date.parse(row.expires_at)>Date.now()&&row.tier!==row.requested_tier;return [...(pending&&row.approval_available===true?['approve']:[]),...(pending?['reject']:[]),...(row.tier!=='sport'?['downgrade']:[]),'revoke'];};
 const stateCard=(parent,row,kind,label)=>{const a=node('article'),labelBox=node('div');labelBox.append(node('strong',label),node('small',stateText(row.state)+' · '+T('expiry')+' '+date(row.expires_on||row.expires_at)));
 if(kind==='sport_id')labelBox.append(node('p',T('currentLevel')+': '+tierText(row.tier)+' · '+T('requestedLevel')+': '+tierText(row.requested_tier)));
 else if(row.state==='pending')labelBox.append(node('p',T('guardianEvidence'),'muted'));
 else if(row.state==='verified'&&row.current!==true)labelBox.append(node('p',T('notCurrent'),'muted'));
 a.append(labelBox);const controls=node('div','','row-actions');
 for(const action of rowActions(row,kind))controls.append(button(T(action),()=>prepare(row,kind,action,label),action==='revoke'?'danger':action==='approve'?'primary':'ghost'));
 if(kind==='guardian'&&row.state==='pending'&&typeof openGuardianOriginal==='function')controls.append(button(T('originalReview'),()=>{if(current()&&!busy)openGuardianOriginal({club:scopeId,request:row.id,current});}));
 a.append(controls);parent.append(a);};
 function draw(){if(!current()||!data)return;content.replaceChildren();ageSerial++;preview=null;editor.replaceChildren();caseHost.replaceChildren();
 heading(content,'technical','technicalNote');const gateList=node('div','','kx-admin-club-stats'),keys=['private_card','documentary','card_portrait','card_federation_seal','public_sport','private_sport_portrait','public_sport_portrait','federation_document_share','sport_id_portrait'];
 for(const key of keys){const flag=data.technical?.[key],el=node('span');el.append(node('span',T(key)+' '),node('strong',T(flag===true?'enabled':flag===false?'disabled':'unknown')));gateList.append(el);}content.append(gateList);
 if(data.gate_enabled!==true)content.append(node('p',T('gateOff'),'muted'));
 if(scopeType==='club'){
  heading(content,'records','recordNote');const list=node('div','','kx-admin-club-stats');
  for(const key of ['recorded_approved','recorded_expired','recorded_denied','recorded_revoked','recorded_private_portrait','recorded_documentary']){const el=node('span');el.append(node('span',T(key)+' '),node('strong',Number.isSafeInteger(data.recorded_card_scopes?.[key])?String(data.recorded_card_scopes[key]):'—'));list.append(el);}content.append(list);
  heading(content,'guardian','guardianEvidence');const cases=node('div','','kx-platform-review-list');data.guardian_requests.forEach((r,i)=>stateCard(cases,r,'guardian',T('case')+' '+(/^[0-9a-f]{8}$/i.test(r.case_reference)?r.case_reference:String(i+1))+' · '+date(r.requested_at)));
  if(!data.guardian_requests.length)cases.append(node('p',T('empty'),'muted'));content.append(cases);
 }else{
  heading(content,'sportId','sportNote');const cards=node('div','','kx-platform-review-list');data.sport_ids.forEach((r,i)=>stateCard(cards,r,'sport_id',T('sportId')+' '+(data.sport_ids.length>1?i+1:'')));if(!data.sport_ids.length)cards.append(node('p',T('empty'),'muted'));content.append(cards);
  heading(content,'age','ageNote');const age=node('div','','kx-platform-review-list');for(const r of [...data.existing_age_cases,...data.document_age_cases]){const a=node('article'),x=node('div'),isDoc=r.kind==='document_age';x.append(node('strong',T(isDoc?'documentAge':'existingAge')),node('small',T(r.current===true?'active':r.enabled===false?'disabled':'pending')));a.append(x);if(typeof ageOpener==='function'&&r.enabled===true&&(r.current===true||r.has_decision===true||r.review_ready===true||r.evidence_available===true||r.state==='pending'))a.append(button(T('review'),()=>{if(!current()||busy)return;const ageTicket=++ageSerial;caseHost.replaceChildren();const exact=()=>current()&&ageTicket===ageSerial&&caseHost.isConnected&&data&&[...data.existing_age_cases,...data.document_age_cases].some(k=>k.grant===r.grant&&k.kind===r.kind);if(exact())ageOpener(caseHost,{account:scopeId,grant:r.grant,kind:r.kind,valid:exact,onChanged:()=>{if(exact())void refresh();}});}));age.append(a);}if(!age.children.length)age.append(node('p',T('empty'),'muted'));content.append(age);
 }
 content.append(button(T('refresh'),()=>void refresh()));
 }
 function prepare(row,kind,decision,label){if(!current()||busy||!data||!rowActions(row,kind).includes(decision))return;preview={row,kind,decision,request:crypto.randomUUID(),ticket:generation};editor.replaceChildren();
 const box=node('div','','alert');box.setAttribute('role','group');box.append(node('strong',T(decision)+' · '+label),node('p',T('confirmNote')));
 const reasonLabel=node('label',T('reason')),reason=node('textarea');reason.rows=3;reason.minLength=10;reason.maxLength=500;reason.style.width='100%';reasonLabel.append(reason);
 const confirmLabel=node('label'),confirm=node('input');confirm.type='checkbox';confirmLabel.append(confirm,document.createTextNode(' '+T('confirmNote')));
 const actions=node('div','','row-actions'),cancel=button(T('cancel'),()=>{if(!busy){preview=null;editor.replaceChildren();}}),ok=button(T('confirm'),()=>void submit(preview,reason,confirm,box),'primary');ok.disabled=true;const check=()=>{ok.disabled=!confirm.checked||reason.value.trim().length<10||reason.value.trim().length>500};confirm.onchange=check;reason.oninput=check;
 actions.append(cancel,ok);box.append(reasonLabel,confirmLabel,actions);editor.append(box);reason.focus();};
 async function submit(p,reason,confirm,box){if(!p||preview!==p||!current()||busy||generation!==p.ticket||!confirm.checked||!rowActions(p.row,p.kind).includes(p.decision)||reason.value.trim().length<10||reason.value.trim().length>500)return;
 busy=true;box.querySelectorAll('button,input,textarea').forEach(x=>x.disabled=true);let confirmed=false;
 try{const r=await write({p_type:scopeType,p_subject:scopeId,p_kind:p.kind,p_row:p.row.id,p_revision:p.row.revision,p_decision:p.decision,p_reason:reason.value.trim(),p_request:p.request,p_confirm:true},()=>current()&&generation===p.ticket);if(!current()||generation!==p.ticket)return;if(r?.ok!==true||r.review_only!==true||r.subject!==scopeId||r.kind!==p.kind||r.request_id!==p.request||r.consent_granted!==false||!safeRow(r.data)||r.data.id!==p.row.id)throw Error();const fresh=await read({p_type:scopeType,p_subject:scopeId},()=>current()&&generation===p.ticket);if(!current()||generation!==p.ticket)return;
 const actual=(p.kind==='guardian'?fresh?.guardian_requests:fresh?.sport_ids)?.find(z=>z.id===p.row.id);
 const matches=p.kind==='guardian'?actual?.state===(p.decision==='reject'?'rejected':'revoked'):p.decision==='approve'?actual?.tier===p.row.requested_tier:p.decision==='reject'?actual?.requested_tier===actual?.tier:p.decision==='downgrade'?actual?.tier==='sport'&&actual?.requested_tier==='sport':actual?.state==='revoked';if(!accepted(fresh)||!actual||actual.revision!==r.data.revision||!matches)throw Error();data=fresh;confirmed=true;draw();setStatus('saved');
 }catch{if(current()&&generation===p.ticket){preview=null;editor.replaceChildren();setStatus('unavailable');}}finally{busy=false;if(current()&&!confirmed&&generation===p.ticket)void refresh('unavailable');}}
 if(scopeType==='club'){
  heading(policy,'media','mediaNote');const mediaRoot=node('div');policy.append(mediaRoot);
  const init=mountMedia||(async(host,opts)=>{const m=await import('./club-event-media-owner-next.js');if(opts.valid())return m.mountClubEventMediaOwnerNext(host,opts);});
  void Promise.resolve().then(()=>init(mediaRoot,{clubId:scopeId,valid:()=>current()&&mediaRoot.isConnected})).then(()=>{if(current()&&!mediaRoot.hasChildNodes())mediaRoot.textContent=T('unavailable');}).catch(()=>{if(current())mediaRoot.textContent=T('unavailable');});
  if(typeof openTeam==='function')team.append(button(T('team'),()=>{if(current()&&!busy)openTeam(scopeId,current);}));
 }
 void refresh();return {dispose(){disposed=true;generation++;ageSerial++;preview=null;data=null;slot.replaceChildren();}};
}
