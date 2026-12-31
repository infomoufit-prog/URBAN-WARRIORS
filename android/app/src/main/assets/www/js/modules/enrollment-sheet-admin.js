import {sportEnrollmentCopy as S} from '../i18n/sport-enrollment-copy-20247.js';
import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {enrollmentSheetApi,newSigningToken,sha256Bytes,dateES,money,bytesToBase64,base64ToBytes} from '../core/enrollment-sheet.js';
import {enrollmentSheetPdf} from '../core/enrollment-sheet-pdf.js';
import {mountPrivatePdfViewer} from '../core/private-pdf-viewer.js';
import {state} from '../core/state.js';
import {has} from '../core/permissions.js';
import {releaseReady} from '../core/release-readiness.js';
import {backend,client} from '../core/backend.js';
import {captureCommerceContext,bindCommerceViewGuard} from '../core/commerce-context-guard.js';
import {esc} from '../core/utils.js';
import {openDetail,discardModalLayer,toast} from '../ui/components.js';

const uuid=v=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v||'');
export const enrollmentSheetAllowed=()=>Boolean(state.session?.club_id&&client.session?.user?.id===state.session?.id&&['direccion','coordinacion','secretaria'].includes(state.session.rol)&&has(state.session,'member')&&has(state.session,'document')&&!state.session.support_mode);
const e=esc;
const btn=(label,action,id='')=>'<button type="button" class="btn btn-ghost btn-sm" data-es-action="'+e(action)+'" data-id="'+e(id)+'">'+e(label)+'</button>';
const scope=(anchor=null)=>{const a=state.session,base=captureCommerceContext({anchor});return ()=>enrollmentSheetAllowed()&&base()&&state.session===a&&client.session?.user?.id===a.id;};
const check=v=>{if(!v())throw Error('ENROLLMENT_SHEET_CONTEXT');};
const rpc=async(name,args,current)=>{check(current);const response=await client.rpc(enrollmentSheetApi(name),args,()=>current()===true);check(current);return response;};
function label(name,label,value='',{area=false,required=false,min=0,max=180,full=false}={}){
 const attrs=' name="'+e(name)+'" maxlength="'+max+'" data-es-min="'+min+'" data-es-max="'+max+'" '+(required?'required ':'');
 return '<label class="'+(full?'es-full':'')+'">'+e(label)+(area?'<textarea rows="3"'+attrs+'>'+e(value||'')+'</textarea>':'<input'+attrs+' value="'+e(value||'')+'">')+'</label>';
}
const isMinor=dob=>{if(!dob)return null;const t=new Date(dob+'T00:00:00Z'),now=new Date();if(!Number.isFinite(t.valueOf())||t>now)return null;const adult=new Date(Date.UTC(t.getUTCFullYear()+18,t.getUTCMonth(),t.getUTCDate()));return adult>now;};
const sectionHeading=(title,body)=>'<div class="es-form-step es-full"><strong>'+e(title)+'</strong><span class="es-muted">'+e(body)+'</span></div>';
const memberSummary=(m,activity,tariff,entryFee)=>'<div class="es-panel"><h3>'+e(C.memberFieldsTitle)+'</h3><dl class="es-grid">'+[[C.student,[m.nombre,m.apellidos].filter(Boolean).join(' ')],[C.dob,m.fecha_nacimiento?dateES(m.fecha_nacimiento):null],[C.dateJoined,m.fecha_alta?dateES(m.fecha_alta):null],[C.phone,m.telefono],[C.email,m.email],[C.emergency,m.contacto_emergencia],[C.emergencyPhone,m.telefono_emergencia],[C.disciplines,activity],[C.tariff,tariff],[C.entryFee,entryFee]].map(([k,v])=>'<div class="es-field-pair"><dt class="es-muted">'+e(k)+'</dt><dd>'+e(v||C.notProvided)+'</dd></div>').join('')+'</dl><p class="es-muted">'+e(C.fieldsSourceHint)+'</p><div class="es-actions">'+btn(C.completeMemberFields,'edit-member-fields')+'</div></div>';
const editableEnrollmentTerms=s=>(s.version==='ES-20235.2'||s.private_card_version==='ES-20235.2')&&String(s.terms||'').endsWith(C.cardScopeTermsSuffix)?s.terms.slice(0,-C.cardScopeTermsSuffix.length):s.terms;
const compactClubLabel=(controller,contact)=>[controller,contact].map(v=>String(v||'').trim()).filter(Boolean).join(' · ')||C.clubDetailsMissing;
function settingsHtml(member,club,initial={},pendingMode=false){
 const minor=isMinor(String(member.fecha_nacimiento||'').slice(0,10));
 const controller=club.nombre||'',contact=club.email||'';
 return '<section class="es-panel"><h3>'+e(C.settings)+'</h3><p class="es-muted">'+e(C.prepareHint)+'</p>'
  +'<form data-es-form class="es-grid"><p role="alert" data-es-dob-missing class="es-full" '+(minor===null?'':'hidden')+'>'+e(C.dobError)+'</p>'
  +sectionHeading(C.documentStep,C.documentStepHint)+label('title',C.documentTitle,initial.title||C.defaultTitle,{required:true,min:3,max:100,full:true})
  +'<div class="es-full" data-es-guardian '+(minor===true?'':'hidden')+'>'+label('guardian_expected',C.guardian,minor===true?member.tutor_nombre||'':'',{required:minor===true,min:minor===true?3:0,max:160,full:true})+'</div>'
  +sectionHeading(C.conditionsStep,C.conditionsStepHint)+label('fee',C.fee,initial.fee||'',{max:350,area:true,full:true})+'<p class="es-muted es-full">'+e(C.feeNoteHint)+'</p>'+label('terms',C.terms,initial.terms||(minor?C.defaultMinorTerms:C.defaultTerms),{min:2,max:2200,area:true,full:true,required:true})
  +label('club_cif',C.clubTaxId,initial.club_cif??club.cif??'',{max:40,full:true})+'<p class="es-muted es-full">'+e(C.clubTaxIdHint)+'</p>'+'<details class="es-advanced es-full" data-es-club-details><summary><span><strong>'+e(C.clubDetails)+'</strong><small class="es-muted" data-es-club-summary>'+e(compactClubLabel(controller,contact))+'</small></span><span class="es-advanced-edit">'+e(C.editDetails)+'</span></summary><div class="es-grid es-advanced-fields"><p class="es-muted es-full">'+e(C.clubDetailsHint)+'</p>'
  +label('controller',C.controller,controller,{required:true,min:2})+label('contact',C.contact,contact,{required:true,min:3,max:200})+label('address',C.address,club.direccion||'',{max:240,full:true})+label('retention',C.retention,C.defaultRetention,{min:5,max:500,area:true,required:true})+label('recipients',C.recipients,C.defaultRecipients,{min:5,max:500,area:true,required:true})+'</div></details>'+sectionHeading(C.imageStep,C.imageStepHint)+label('public_channels',C.channels,initial.public_channels||'',{max:350,full:true})+'<div class="es-actions es-full"><button type="button" class="btn btn-ghost" data-es-suggest-channel>'+e(C.chooseKombaxSocial)+'</button></div><p role="status" data-es-channel-status class="es-muted es-full"></p><p class="es-muted es-full">'+e(C.channelsHint)+'</p><p class="es-muted es-full">'+e(C.imageDecisionsHint)+'</p>'
  +(pendingMode?'':'<label class="es-check es-full"><input name="identity" type="checkbox" required><span>'+e(C.identity)+'</span></label>')+'<div class="es-actions es-full"><button type="submit" class="btn btn-primary">'+e(pendingMode?C.saveDraft:C.prepare)+'</button></div></form></section>';
}
// Details are never disabled: their prefills remain part of the same evidence.
// Opening an invalid collapsed field before native focus avoids invisible validation blockers.
function bindSettingsValidation(form){
 const panel=form.querySelector('[data-es-club-details]'),summary=panel.querySelector('[data-es-club-summary]');
 const controls=[...form.querySelectorAll('[data-es-min]')];
 const validate=control=>{
  const length=[...control.value.trim()].length,min=Number(control.dataset.esMin),max=Number(control.dataset.esMax);
  control.setCustomValidity(control.name==='public_channels'&&length>0&&length<3?C.channelsTooShort:length<min||length>max?C.fieldLengthError:'');
  return control.validity.valid;
 };
 const channel=form.elements.public_channels,suggestion=form.querySelector('[data-es-suggest-channel]'),channelStatus=form.querySelector('[data-es-channel-status]');
 const updateChannel=()=>{const length=[...channel.value.trim()].length;suggestion.disabled=length>0;channelStatus.textContent=length>=3?C.channelReady:C.channelNotReady;};
 suggestion.addEventListener('click',()=>{if(channel.value.trim())return;channel.value=C.kombaxSocialChannel;channel.dispatchEvent(new Event('input',{bubbles:true}));});
 const updateSummary=()=>{summary.textContent=compactClubLabel(form.elements.controller.value,form.elements.contact.value);updateChannel();};
 for(const control of controls){if(!validate(control)&&panel.contains(control))panel.open=true;control.addEventListener('input',()=>{validate(control);updateSummary();});}
 form.addEventListener('invalid',ev=>{if(panel.contains(ev.target))panel.open=true;},true);updateChannel();
 return ()=>{for(const control of controls)validate(control);return form.reportValidity();};
}
const stateLabel=x=>({pending:C.pending,expired:C.expired,signed:C.signed,cancelled:C.cancelled})[x]||C.dash;
const isPending=r=>['pending','expired'].includes(r?.state);
const canPrepareMember=m=>['activo','prealta'].includes(m?.estado);
// These are native enrollment records, not uploaded files. Their metadata participates
// in the student-document filter without copying them into the upload table or changing evidence.
function archiveFilterAttrs(r,all){
 if(!all||!(r.state==='signed'||isPending(r)))return '';
 const search=[r.member_name,r.title,C.title,'Inscripción asociación',stateLabel(r.state)].filter(Boolean).join(' ').toLowerCase();
 return ' data-doc-row data-doc-enrollment data-search="'+e(search)+'" data-type="inscripcion_asociacion" data-status="vigente" data-doc-member="'+e(r.member_id||'')+'" data-doc-signed="'+(r.state==='signed'?'true':'false')+'"';
}
function listHtml(rows,{all=false,pendingMode=false,host=false,allowResume=true}={}){
 return rows.length?rows.map(r=>'<div class="es-record"'+archiveFilterAttrs(r,all)+'><strong>'+e(r.title)+'</strong><span class="es-muted">'+e((all?C.title+' · '+r.member_name+' · ':'')+(pendingMode&&r.state==='expired'?C.expiredPending:stateLabel(r.state))+' · '+dateES(r.signed_at||r.prepared_at))+'</span><div class="es-actions">'+(r.state==='signed'?(host?'':btn(C.pdf,'pdf',r.id)):pendingMode&&isPending(r)?(allowResume?btn(C.resume,'resume',r.id):'')+btn(C.preview,'preview',r.id)+(all?'':btn(C.cancelDocument,'cancel',r.id)):r.state==='pending'?btn(C.preview,'preview',r.id)+(all?'':btn(C.cancelPending,'cancel',r.id)):'')+'</div></div>').join(''):'<p class="es-muted">'+e(C.none)+'</p>';
}
function saveFailureMessage(err){const m=String(err?.message||'');return m.includes('DOB_REQUIRED')?C.dobError:m.includes('GUARDIAN_REQUIRED')?C.guardianError:m.includes('ENROLLMENT_SHEET_CONFLICT')?C.conflictError:m.includes('ENROLLMENT_SHEET_MEMBER_INACTIVE')?C.memberInactiveError:m.includes('ENROLLMENT_SHEET_DENIED')?C.permissionError:m.includes('ENROLLMENT_SHEET_LIMIT')?C.limitError:m.includes('ENROLLMENT_SHEET_INVALID')?C.invalidError:C.unconfirmedError;}
function verifiedRecord(value,id){if(value?.id!==id||!value.snapshot||!/^[a-f0-9]{64}$/.test(value.snapshot_hash||''))throw Error('ENROLLMENT_SHEET_INTEGRITY');return value;}

async function showPdf({record,clubId,memberId,current,archive=false}){
 check(current);const signed=record.state==='signed';const modal=openDetail({title:record.title,subtitle:signed?C.sealed:C.draft,body:'<div class="kx-enrollment-sheet"><p data-es-pdf-state role="status">'+e(C.loading)+'</p><div data-es-pdf-view></div></div>',width:'820px',closeMode:'back'});
 modal.discard=()=>discardModalLayer(modal.wrap);
 const valid=()=>current()&&(modal.wrap.isConnected||modal.wrap.hasAttribute('data-kx-modal-suspended'));
 bindCommerceViewGuard(valid,modal);const status=modal.wrap.querySelector('[data-es-pdf-state]'),view=modal.wrap.querySelector('[data-es-pdf-view]');
 let dispose=null;modal.wrap.addEventListener('kx:modal-before-close',()=>dispose?.(),{once:true});
 try {
  let blob;
  if(signed&&archive){
   try{
    if(!record.pdf_hash){
     blob=await enrollmentSheetPdf(record);const bytes=new Uint8Array(await blob.arrayBuffer()),h=await sha256Bytes(bytes);check(valid);
     const saved=await rpc('archive_pdf',{p_club:clubId,p_member:memberId,p_id:record.id,p_evidence_hash:record.evidence_hash,p_pdf_base64:bytesToBase64(bytes),p_confirm:true},valid);
     if(saved?.id!==record.id||!/^[a-f0-9]{64}$/.test(saved?.pdf_hash||'')||(saved.created===true&&saved.pdf_hash!==h))throw Error('ENROLLMENT_SHEET_PDF_INTEGRITY');
     record.pdf_hash=saved.pdf_hash;
    }
    const archived=await rpc('pdf',{p_club:clubId,p_member:memberId,p_id:record.id},valid);
    if(archived?.id!==record.id||archived.pdf_hash!==record.pdf_hash||!/^[a-f0-9]{64}$/.test(record.pdf_hash||'')||typeof archived.pdf_base64!=='string'||archived.pdf_base64.length>2000000)throw Error('ENROLLMENT_SHEET_PDF_INTEGRITY');
    const exact=base64ToBytes(archived.pdf_base64),decoder=new TextDecoder(),marker='\n%KOMBAX-EVIDENCE:'+record.evidence_hash+'\n';
    if(!/^[a-f0-9]{64}$/.test(record.evidence_hash||'')||exact.length<100||exact.length>1500000||decoder.decode(exact.subarray(0,5))!=='%PDF-'||decoder.decode(exact.subarray(-marker.length))!==marker||await sha256Bytes(exact)!==record.pdf_hash)throw Error('ENROLLMENT_SHEET_PDF_INTEGRITY');
    // Immutable original bytes, regardless of renderer updates or current club logo.
    check(valid);blob=new Blob([exact],{type:'application/pdf'});status.textContent=C.archived;
   }catch{
    if(!valid())return;
    if(record.pdf_hash){status.textContent=C.archiveMismatch;return;}
    status.textContent=C.archivePending;blob=blob||await enrollmentSheetPdf(record);
   }
  }else{blob=await enrollmentSheetPdf(record);status.textContent=C.draft;}
  check(valid);dispose=mountPrivatePdfViewer(view,blob,{filename:'KOMBAX-inscripcion-'+record.id.slice(0,8)+'.pdf',valid});
 }catch{if(valid())status.textContent=C.pdfUnavailable;}
}
export async function openEnrollmentSheet(memberId,{onChanged=()=>{},host=null,isCurrent=()=>true,initial={},beforePrepare=async()=>true,resumeId=null}={}){
 if(!uuid(memberId)||!enrollmentSheetAllowed()||!isCurrent())return;
 const clubId=state.session.club_id,current=scope(),args={p_club:clubId,p_member:memberId},pendingMode=releaseReady('enrollmentPending20236');
 const history='<section class="es-panel" data-es-history><h3>'+e(pendingMode?C.pendingArchiveTitle:C.archiveTitle)+'</h3>'+(pendingMode?'<p class="es-muted">'+e(C.pendingExplanation)+'</p>':'')+'<div data-es-list></div><div class="es-actions">'+btn(C.reload,'reload')+(pendingMode?btn(C.newVersion,'new-version'):'')+'</div></section>';
 const markup='<div class="kx-enrollment-sheet es-guided-brand"><p data-es-status role="status">'+e(C.loading)+'</p>'+(pendingMode?history:'')+'<div data-es-body></div>'+(!pendingMode?history:'')+'</div>';const modal=host?{wrap:host}:openDetail({title:C.title,body:markup,width:'860px',closeMode:'back'});if(host)host.innerHTML=markup;
 modal.discard=()=>host?host.replaceChildren():discardModalLayer(modal.wrap);let disposed=false;const root=modal.wrap,valid=()=>!disposed&&isCurrent()&&current()&&(root.isConnected||!host&&root.hasAttribute('data-kx-modal-suspended'));if(!host)bindCommerceViewGuard(valid,modal);
 const memberCols=['id','club_id','fecha_nacimiento','tutor_nombre','nombre','apellidos','estado','fecha_alta','telefono','email','contacto_emergencia','telefono_emergencia','tarifa_id'];
 const memberQuery='select='+memberCols.join(',')+'&club_id=eq.'+encodeURIComponent(clubId)+'&id=eq.'+encodeURIComponent(memberId)+'&limit=1';
 const status=root.querySelector('[data-es-status]'),body=root.querySelector('[data-es-body]'),list=root.querySelector('[data-es-list]'),historyPane=root.querySelector('[data-es-history]'); let rows=[],member,club,prepared=null,request=null,inlineDispose=null,settingsPane=null,resumeBusy=false,editPendingId=null;
 let memberSavedWhilePending=false,memberRefreshFailed=false;
 const showHistory=(show=true)=>{if(!pendingMode)return;historyPane.hidden=!show;const name=body.querySelector('[data-es-member-name]');if(name)name.hidden=!show;const fields=body.querySelector('[data-es-member-summary]');if(fields)fields.hidden=!show;};
 const cleanLink=()=>{showHistory();prepared=null;request=null;editPendingId=null;inlineDispose?.();inlineDispose=null;root.querySelector('[data-es-inline-preview]')?.remove();root.querySelector('[data-es-link]')?.remove();root.querySelector('[data-es-resume]')?.remove();};
 root.addEventListener('kx:modal-before-close',cleanLink,{once:true});
 async function refresh(){const r=await rpc(pendingMode?'pending_list':'list',args,valid);if(!Array.isArray(r))throw Error('ENROLLMENT_SHEET_LIST');rows=r;list.innerHTML=host&&!pendingMode?'':listHtml(rows,{pendingMode,host:Boolean(host),allowResume:canPrepareMember(member)});if(prepared&&!rows.some(x=>x.id===prepared.id&&isPending(x)&&(!pendingMode||x.link_active===true)))cleanLink();status.textContent='';const b=root.querySelector('[data-es-action=new-version]');if(b)b.hidden=!canPrepareMember(member)||!rows.some(isPending);}
 try{
  const [members,clubs]=await Promise.all([backend.select('socios',memberQuery),backend.select('clubes','select='+['id','nombre','email','direccion','cif'].join(',')+'&'+'id=eq.'+encodeURIComponent(clubId)+'&limit=1')]);
  check(valid);if(members?.length!==1||clubs?.length!==1||members[0].id!==memberId||members[0].club_id!==clubId||clubs[0].id!==clubId)throw Error('ENROLLMENT_SHEET_DENIED');
  member=members[0];club=clubs[0];const memberName=[member.nombre,member.apellidos].join(' ');body.innerHTML='<p data-es-member-name class="es-member-context"><span class="es-muted">Ficha seleccionada · no se crea otra</span><strong>'+e(memberName)+'</strong><span class="es-muted">Nacimiento: '+e(member.fecha_nacimiento?dateES(member.fecha_nacimiento):C.dash)+'</span></p><div data-es-member-summary></div><div data-es-settings>'+(canPrepareMember(member)?settingsHtml(member,club,initial,pendingMode):'<p role="alert" class="es-panel">'+e(C.memberInactiveError)+'</p>')+'</div>';settingsPane=body.querySelector('[data-es-settings]');await refresh();if(pendingMode&&canPrepareMember(member)&&rows.some(isPending))settingsPane.hidden=true;
 }catch{if(valid())status.textContent=C.error;return;}
 const checkMemberWritable=async()=>{const found=await backend.select('socios','select='+['id','club_id','estado'].join(',')+'&club_id=eq.'+encodeURIComponent(clubId)+'&id=eq.'+encodeURIComponent(memberId)+'&limit=1');check(valid);if(found?.length!==1||found[0].id!==memberId||found[0].club_id!==clubId)throw Error('ENROLLMENT_SHEET_DENIED');if(!canPrepareMember(found[0]))throw Error('ENROLLMENT_SHEET_MEMBER_INACTIVE');};
 const form=body.querySelector('[data-es-form]'),validateSettings=form?bindSettingsValidation(form):null;
 let sportChoice=null;
 if(pendingMode&&form&&releaseReady('nativeSportEnrollment20247')&&await client.rpc('app_kx_enrollment_sheet_sport_capability_20247',{...args,p_client_version:'ES-20235.3'},valid).catch(()=>false)===true&&valid()){
  const l=document.createElement('label');l.className='es-check es-full';sportChoice=document.createElement('input');sportChoice.type='checkbox';sportChoice.checked=true;l.append(sportChoice,document.createTextNode(' '+S('include')));form.insertBefore(l,form.lastElementChild);
 }
 const summary=body.querySelector('[data-es-member-summary]');
 const refreshMemberSummary=async({reload=false}={})=>{
  const previousMinor=isMinor(String(member.fecha_nacimiento||'').slice(0,10));
  if(reload){const found=await backend.select('socios',memberQuery);check(valid);if(found?.length!==1||found[0].id!==memberId||found[0].club_id!==clubId)throw Error('ENROLLMENT_SHEET_DENIED');member=found[0];}
  check(valid);if(!canPrepareMember(member)){summary.replaceChildren();if(form){settingsPane.hidden=true;await refresh();if(valid())status.textContent=C.memberInactiveError;}return;}
  let activity=C.notProvided,tariff=C.notProvided,entryFee=C.notProvided;
  try{
   const filter='&club_id=eq.'+encodeURIComponent(clubId);
   const [links,ds,gs,ts]=await Promise.all([backend.select('socio_disciplinas','select='+['disciplina_id','grupo_id'].join(',')+filter+'&socio_id=eq.'+encodeURIComponent(memberId)+'&activa=eq.true'),backend.select('disciplinas','select='+['id','nombre'].join(',')+filter),backend.select('grupos','select='+['id','nombre'].join(',')+filter),member.tarifa_id?backend.select('tarifas','select='+['id','nombre','importe','periodicidad','matricula'].join(',')+filter+'&id=eq.'+encodeURIComponent(member.tarifa_id)):Promise.resolve([])]);
   check(valid);
   activity=[...new Set((links||[]).map(l=>[ds.find(d=>d.id===l.disciplina_id)?.nombre,gs.find(g=>g.id===l.grupo_id)?.nombre].filter(Boolean).join(' / ')).filter(Boolean))].join('; ')||C.notProvided;
   const t=ts.find(t=>t.id===member.tarifa_id);if(t){tariff=[t.nombre,t.importe!=null?money(t.importe):null,t.periodicidad].filter(Boolean).join(' · ');entryFee=t.matricula!=null?money(t.matricula):C.notProvided;}
  }catch{if(!valid())return;activity=tariff=entryFee=C.unverifiedFields;}
  summary.innerHTML=memberSummary(member,activity,tariff,entryFee);
  const title=body.querySelector('[data-es-member-name]');if(title){title.querySelector('strong').textContent=[member.nombre,member.apellidos].filter(Boolean).join(' ');title.lastElementChild.textContent='Nacimiento: '+(member.fecha_nacimiento?dateES(member.fecha_nacimiento):C.notProvided);}
  if(form){const minor=isMinor(String(member.fecha_nacimiento||'').slice(0,10));if(reload&&minor!==previousMinor&&(form.elements.terms.value===C.defaultTerms||form.elements.terms.value===C.defaultMinorTerms)){form.elements.terms.value=minor===true?C.defaultMinorTerms:C.defaultTerms;form.elements.terms.dispatchEvent(new Event('input',{bubbles:true}));}const guardian=form.elements.guardian_expected,wrapper=form.querySelector('[data-es-guardian]');wrapper.hidden=minor!==true;guardian.required=minor===true;guardian.disabled=minor!==true;guardian.dataset.esMin=minor===true?'3':'0';if(minor===true&&!guardian.value)guardian.value=member.tutor_nombre||'';guardian.dispatchEvent(new Event('input',{bubbles:true}));form.querySelector('[data-es-dob-missing]').hidden=minor!==null;}
 };
 void refreshMemberSummary().catch(()=>{if(valid())status.textContent=C.unverifiedFields;});

 const editPendingSettings=async(id,focusChannels=false)=>{
  if(!pendingMode||!form||!canPrepareMember(member)||!rows.some(r=>r.id===id&&isPending(r))||resumeBusy)return;
  resumeBusy=true;let rec;try{rec=verifiedRecord(await rpc('get',{...args,p_id:id},valid),id);}finally{resumeBusy=false;}
  if(!isPending(rec)||!valid())throw Error('ENROLLMENT_SHEET_UNAVAILABLE');
  if(rec.snapshot.version==='ES-20235.3'&&(!releaseReady('nativeSportEnrollment20247')||!sportChoice)){status.textContent=C.unavailable;return;}
  cleanLink();editPendingId=id;if(sportChoice)sportChoice.checked=rec.snapshot.version==='ES-20235.3';const snapshot=rec.snapshot;
  for(const [field,value] of Object.entries({title:snapshot.title,guardian_expected:snapshot.guardian_name,fee:snapshot.fee_note,terms:editableEnrollmentTerms(snapshot),club_cif:snapshot.club_cif,controller:snapshot.controller,contact:snapshot.contact,address:snapshot.address,retention:snapshot.retention,recipients:snapshot.recipients,public_channels:snapshot.public_channels})){
   const control=form.elements[field];if(control){control.value=value??'';control.dispatchEvent(new Event('input',{bubbles:true}));}
  }
  settingsPane.hidden=false;
  if(focusChannels){form.elements.public_channels.focus();form.elements.public_channels.scrollIntoView({block:'center'});}else settingsPane.scrollIntoView({block:'nearest'});
 };
 const showHandover=(record,raw)=>{if(pendingMode)showHistory(false);prepared={id:record.id,token:raw,record};root.querySelector('[data-es-link]')?.remove();const section=document.createElement('section');section.className='es-panel';section.dataset.esLink='true';const sport=record.snapshot.version==='ES-20235.3';section.innerHTML='<h3>'+e(sport?S('handover'):C.validFor)+'</h3><div class="es-actions">'+btn(sport?S('copyCode'):C.copy,'copy')+(sport?'':btn(C.signInPerson,'sign'))+btn(C.preview,'prepared-pdf')+(pendingMode?btn(C.reload,'reload')+btn(C.returnDocuments,'back-documents'):'')+'</div><p class="es-muted">'+e(C.pending)+'</p>';body.append(section);section.scrollIntoView({block:'nearest'});};
 const pendingMemberChanged=s=>memberSavedWhilePending||[[member.fecha_nacimiento,s.dob],[member.fecha_alta,s.enrolled_on],[member.telefono,s.phone],[member.email,s.email],[member.contacto_emergencia,s.emergency_name],[member.telefono_emergencia,s.emergency_phone]].some(([actual,prior])=>actual!==undefined&&String(actual??'').trim()!==String(prior??'').trim())||[member.nombre,member.apellidos].filter(Boolean).join(' ')!==s.member_name;
 const resumePanel=async id=>{if(!pendingMode||!canPrepareMember(member)||!rows.some(r=>r.id===id&&isPending(r))||resumeBusy)return;cleanLink();resumeBusy=true;let rec;try{rec=verifiedRecord(await rpc('get',{...args,p_id:id},valid),id);}finally{resumeBusy=false;}if(!isPending(rec))throw Error('ENROLLMENT_SHEET_UNAVAILABLE');if(rec.snapshot.version==='ES-20235.3'&&!releaseReady('nativeSportEnrollment20247')){status.textContent=C.unavailable;return;}showHistory(false);settingsPane.hidden=true;const section=document.createElement('section');section.className='es-panel';section.dataset.esResume='';if(pendingMemberChanged(rec.snapshot)){section.innerHTML='<h3>'+e(C.resumeTitle)+'</h3><p role="alert">'+e(C.pendingMemberChanged)+'</p><div class="es-actions">'+btn(C.reprepareMember,'edit-pending-data',id)+btn(C.preview,'preview',id)+btn(C.returnDocuments,'back-documents')+'</div>';body.append(section);section.scrollIntoView({block:'nearest'});return;}section.innerHTML='<h3>'+e(C.resumeTitle)+'</h3><p><strong>'+e(rec.title)+'</strong></p><p>'+e(rec.snapshot.member_name)+' · '+e(C.pending)+'</p><p class="es-muted">'+e(C.signer)+': '+e(rec.snapshot.minor?rec.snapshot.guardian_name:rec.snapshot.member_name)+'</p><p class="es-muted">'+e(C.resumeHint)+'</p>'+([...String(rec.snapshot.public_channels||'').trim()].length<3?'<p role="note" class="es-muted">'+e(C.pendingChannelsMissing)+'</p><div class="es-actions">'+btn(C.editPendingChannels,'edit-pending-channels',id)+'</div>':'')+'<form><label class="es-check"><input name="checked" type="checkbox" required><span>'+e(C.identity)+'</span></label><div class="es-actions"><button type="submit" class="btn btn-primary">'+e(C.issueLink)+'</button>'+btn(C.preview,'preview',id)+btn(C.returnDocuments,'back-documents')+'</div></form>';body.append(section);section.scrollIntoView({block:'nearest'});let attempt=null;section.querySelector('form').onsubmit=async ev=>{ev.preventDefault();if(!valid()||!section.isConnected||resumeBusy||!ev.currentTarget.reportValidity()||rec.snapshot.version==='ES-20235.3'&&!releaseReady('nativeSportEnrollment20247'))return;const b=ev.currentTarget.querySelector('button[type=submit]');resumeBusy=true;b.disabled=true;status.textContent=C.loading;try{if(!await beforePrepare()||!valid())throw Error('ENROLLMENT_SHEET_DENIED');await checkMemberWritable();if(!attempt){const raw=newSigningToken();attempt={raw,hash:await sha256Bytes(new TextEncoder().encode(raw))};}const issued=verifiedRecord(await rpc('resume',{...args,p_id:id,p_snapshot_hash:rec.snapshot_hash,p_token_hash:attempt.hash,p_identity_checked:true,p_confirm:true},valid),id);const readback=verifiedRecord(await rpc('get',{...args,p_id:id},valid),id);if(issued.state!=='pending'||issued.link_active!==true||readback.state!=='pending'||readback.link_active!==true||issued.snapshot_hash!==rec.snapshot_hash||readback.snapshot_hash!==rec.snapshot_hash||issued.expires_at!==readback.expires_at)throw Error('ENROLLMENT_SHEET_INTEGRITY');if(!section.isConnected||!valid())return;section.remove();showHandover(readback,attempt.raw);try{await refresh();await onChanged();}catch{if(valid())status.textContent=C.savedRefreshPending;}}catch(err){if(valid())status.textContent=saveFailureMessage(err);}finally{resumeBusy=false;if(valid())b.disabled=false;}};};

 if(form)form.onsubmit=async ev=>{
  ev.preventDefault();if(!valid())return;if(memberRefreshFailed){status.textContent=C.memberFieldsSavedRefreshFailed;return;}if(isMinor(String(member.fecha_nacimiento||'').slice(0,10))===null){status.textContent=C.dobError;summary.querySelector('button')?.focus();return;}if(!validateSettings())return;
  const submit=form.querySelector('button[type=submit]');if(submit.disabled)return;
  const settings=Object.fromEntries(new FormData(form));delete settings.identity;
  if(String(settings.club_cif??'').trim()===String(club.cif??'').trim())delete settings.club_cif;
  const prior=editPendingId?rows.find(r=>r.id===editPendingId&&isPending(r)):rows.find(isPending);if(editPendingId&&!prior){status.textContent=C.conflictError;return;}if(prior&&!request&&!window.confirm(pendingMode?C.replaceDraftConfirm:C.newConfirm))return;
  submit.disabled=true;status.textContent=C.loading;
  try{
   if(!await beforePrepare()||!valid())throw Error('ENROLLMENT_SHEET_DENIED');await checkMemberWritable();const sport=Boolean(sportChoice?.checked);if(sport&&!releaseReady('nativeSportEnrollment20247'))throw Error('ENROLLMENT_SHEET_UNAVAILABLE');const key=JSON.stringify({settings,sport});
   if(!request||request.key!==key){if(pendingMode)request={id:crypto.randomUUID(),key,replace:prior?.id||null};else{const raw=newSigningToken();request={id:crypto.randomUUID(),raw,hash:await sha256Bytes(new TextEncoder().encode(raw)),key};}}
   const r=verifiedRecord(sport?await client.rpc('app_kx_enrollment_sheet_sport_draft_20247',{...args,p_id:request.id,p_settings:settings,p_replace:request.replace,p_confirm:true,p_client_version:'ES-20235.3'},()=>valid()&&releaseReady('nativeSportEnrollment20247')):await rpc(Object.hasOwn(settings,'club_cif')?(pendingMode?'draft_fields':'prepare_fields'):(pendingMode?'draft':'prepare'),pendingMode?{...args,p_id:request.id,p_settings:settings,p_replace:request.replace,p_confirm:true}:{...args,p_id:request.id,p_token_hash:request.hash,p_settings:settings,p_identity_checked:true,p_confirm:true},valid),request.id);
   const reloaded=verifiedRecord(await rpc('get',{...args,p_id:r.id},valid),r.id);
   if(reloaded.state!=='pending'||reloaded.snapshot_hash!==r.snapshot_hash||(Object.hasOwn(settings,'club_cif')&&String(reloaded.snapshot.club_cif??'').trim()!==String(settings.club_cif??'').trim()))throw Error('ENROLLMENT_SHEET_INTEGRITY');
   if(pendingMode){if(reloaded.link_active!==false||reloaded.signer||reloaded.evidence_hash||reloaded.signed_at)throw Error('ENROLLMENT_SHEET_INTEGRITY');cleanLink();editPendingId=null;memberSavedWhilePending=false;settingsPane.hidden=true;try{await refresh();await onChanged();if(valid())status.textContent=C.draftSaved;}catch{if(valid())status.textContent=C.savedRefreshPending;}}
   else{const raw=request.raw;request=null;showHandover(reloaded,raw);await refresh();}
  }catch(err){if(valid())status.textContent=saveFailureMessage(err);}finally{if(valid())submit.disabled=false;}
 };
 const openLink=()=>{if(!prepared||!valid()||(pendingMode&&Date.parse(prepared.record.expires_at)<=Date.now()))return null;const base=/^https?:$/.test(location.protocol)&&['localhost','127.0.0.1'].includes(location.hostname)?location.origin:'https://kombax.es';return base+'/enrollment-sheet.html#'+prepared.token;};
 root.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-es-action]');if(!b||!valid())return;const action=b.dataset.esAction,id=b.dataset.id;
  b.disabled=true;try{
   if(action==='edit-member-fields'){const mod=await import('./groups-members.js');if(valid())await mod.openMemberRecordFromQr(memberId,clubId,valid,{returnToEnrollment:true,onSaved:async()=>{try{await refreshMemberSummary({reload:true});memberRefreshFailed=false;memberSavedWhilePending=rows.some(isPending);if(valid())status.textContent=memberSavedWhilePending?C.memberFieldsSavedPending:C.memberFieldsSaved;}catch{memberRefreshFailed=true;if(valid())status.textContent=C.memberFieldsSavedRefreshFailed;}}});return;}
   if(action==='reload'){await refresh();if(pendingMode&&!prepared&&!root.querySelector('[data-es-resume]'))settingsPane.hidden=canPrepareMember(member)&&rows.some(isPending);await onChanged();return;}
   if(action==='back-documents'&&pendingMode){if(resumeBusy)return;cleanLink();settingsPane.hidden=canPrepareMember(member)&&rows.some(isPending);await refresh();return;}
   if(action==='new-version'&&pendingMode&&canPrepareMember(member)){const prior=rows.find(isPending);if(prior)await editPendingSettings(prior.id);return;}
   if(action==='edit-pending-channels'&&uuid(id)){await editPendingSettings(id,true);return;}
   if(action==='edit-pending-data'&&uuid(id)){await editPendingSettings(id);return;}
   if(action==='resume'&&pendingMode&&uuid(id)){await resumePanel(id);return;}
   if(action==='copy'){const url=prepared?.record?.snapshot?.version==='ES-20235.3'?(valid()&&Date.parse(prepared.record.expires_at)>Date.now()?prepared.token:null):openLink();if(!url)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');try{await navigator.clipboard.writeText(url);if(valid())toast(C.copy);}catch{if(valid()){const el=root.querySelector('[data-es-link]');let input=el.querySelector('input');if(!input){input=document.createElement('input');input.className='es-link';input.readOnly=true;input.setAttribute('aria-label',C.copy);el.append(input);}input.value=url;input.select();}}return;}
   if(action==='sign'){if(prepared?.record?.snapshot?.version==='ES-20235.3')return;const url=openLink();if(!url)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');window.open(url,'_blank','noopener,noreferrer');return;}
   if(action==='prepared-pdf'&&prepared){if(host){inlineDispose?.();inlineDispose=null;root.querySelector('[data-es-inline-preview]')?.remove();const view=document.createElement('section');view.dataset.esInlinePreview='';body.append(view);const blob=await enrollmentSheetPdf(prepared.record);if(valid())inlineDispose=mountPrivatePdfViewer(view,blob,{filename:'KOMBAX-inscripcion-'+prepared.id.slice(0,8)+'.pdf',valid});}else await showPdf({record:prepared.record,clubId,memberId,current:valid});return;}
   if(action==='cancel'&&!resumeBusy&&uuid(id)&&window.confirm(pendingMode?C.cancelDocumentConfirm:C.cancelConfirm)){if(await rpc('cancel',{...args,p_id:id,p_confirm:true},valid)!==true)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');cleanLink();await refresh();if(pendingMode)settingsPane.hidden=canPrepareMember(member)&&rows.some(isPending);return;}
   if((!host||pendingMode&&action==='preview')&&['preview','pdf'].includes(action)&&uuid(id)&&rows.some(r=>r.id===id)){const rec=verifiedRecord(await rpc('get',{...args,p_id:id},valid),id);if(action==='pdf'&&rec.state!=='signed')throw Error('ENROLLMENT_SHEET_UNAVAILABLE');if(host){inlineDispose?.();root.querySelector('[data-es-inline-preview]')?.remove();const view=document.createElement('section');view.dataset.esInlinePreview='';body.append(view);const blob=await enrollmentSheetPdf(rec);if(valid())inlineDispose=mountPrivatePdfViewer(view,blob,{filename:'KOMBAX-inscripcion-'+rec.id.slice(0,8)+'.pdf',valid});}else await showPdf({record:rec,clubId,memberId,current:valid,archive:action==='pdf'});}
  }catch{if(valid())status.textContent=C.error;}finally{if(valid())b.disabled=false;}
 });
 if(pendingMode&&canPrepareMember(member)&&uuid(resumeId)&&rows.some(r=>r.id===resumeId&&isPending(r)))await resumePanel(resumeId);
 if(host)return ()=>{disposed=true;cleanLink();root.replaceChildren();};
}
export async function mountEnrollmentSheetArchive(host){
 if(!host||!enrollmentSheetAllowed())return;
 const clubId=state.session.club_id,current=scope(host),pendingMode=releaseReady('enrollmentPending20236');
 const notify=()=>{if(current())host.dispatchEvent(new Event('kx:enrollment-archive-updated',{bubbles:true}));};
 host.dataset.esArchiveState='loading';notify();
 try{
  let rows=await rpc(pendingMode?'pending_list':'list',{p_club:clubId,p_member:null},current);
  if(!current())return;if(!Array.isArray(rows))throw Error('ENROLLMENT_SHEET_LIST');
  host.innerHTML='<section class="card kx-enrollment-sheet"><h3>'+e(pendingMode?C.pendingArchiveTitle:C.archiveTitle)+'</h3><p class="es-muted">'+e(pendingMode?C.pendingArchiveLead:C.archiveLead)+'</p>'+listHtml(rows,{all:true,pendingMode})+(pendingMode?'<div class="es-actions">'+btn(C.reload,'reload')+'</div>':'')+'</section>';
  host.dataset.esArchiveState='ready';notify();
  host.onclick=async ev=>{
   const b=ev.target.closest('[data-es-action]');if(!b||!current())return;const action=b.dataset.esAction;if(action==='reload'&&pendingMode){await mountEnrollmentSheetArchive(host);return;}if(!['pdf','preview','resume'].includes(action))return;const row=rows.find(x=>x.id===b.dataset.id&&(action==='pdf'?x.state==='signed':pendingMode&&isPending(x)));
   if(!row||!uuid(row.member_id))return;b.disabled=true;
   try{if(action==='resume'){await openEnrollmentSheet(row.member_id,{resumeId:row.id,isCurrent:current,onChanged:()=>mountEnrollmentSheetArchive(host)});return;}const r=verifiedRecord(await rpc('get',{p_club:clubId,p_member:row.member_id,p_id:row.id},current),row.id);if(action==='pdf'?r.state!=='signed':!isPending(r))throw Error('ENROLLMENT_SHEET_UNAVAILABLE');await showPdf({record:r,clubId,memberId:row.member_id,current,archive:action==='pdf'});}
   catch{if(current())toast(C.error,'error');}finally{if(current())b.disabled=false;}
  };
 }catch{
  // A read failure must not look like there are zero enrollments. The ordinary archive
  // remains usable, and the same authorized read can be retried without creating a record.
  if(!current())return;
  host.dataset.esArchiveState='error';host.style.display='';
  host.innerHTML='<section class="card kx-enrollment-sheet"><h3>'+e(pendingMode?C.pendingArchiveTitle:C.archiveTitle)+'</h3><p role="status">'+e(C.error)+'</p><div class="es-actions">'+btn(C.reload,'reload')+'</div></section>';
  host.onclick=ev=>{if(current()&&ev.target.closest('[data-es-action=reload]'))mountEnrollmentSheetArchive(host);};
  notify();
 }
}
