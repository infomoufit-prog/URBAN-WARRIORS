import {memberSportDocAgeCopy as DOCAGE} from '../i18n/member-sport-doc-age-copy.js';
import {enrollmentAgeCopy as E} from '../i18n/enrollment-age-reference-copy-20253.js';
import {sportPublicationStepsCopy as P} from '../i18n/sport-publication-steps-copy-20249.js';
import {sportEnrollmentCopy as S} from '../i18n/sport-enrollment-copy-20247.js';
import {clubFighterDelegationCopy as D} from '../i18n/club-fighter-delegation-copy.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {releaseReady} from '../core/release-readiness.js';
const spanish=()=>document.documentElement.lang.toLowerCase().startsWith('es');
import {localizeReview20237} from '../i18n/review-20237-copy.js';
const publicationText=(es,en)=>spanish()?es:(localizeReview20237(es,document.documentElement.lang)||en);
const uuid=x=>typeof x==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(x);
const rev=x=>Number.isSafeInteger(x)&&x>=0;
export async function mountMemberSportPublication(host,{args,record,live,form}){
 const section=document.createElement('section');section.dataset.memberPublication='';section.style.display='grid';section.style.gap='.7rem';host.append(section);
 const current=()=>live()&&section.isConnected&&form.isConnected&&releaseReady('memberSportPublication20237');
 const heading=document.createElement('h3');heading.textContent=publicationText('Descubrir · ficha pública','Discover · public sports record');section.append(heading);
 const note=document.createElement('p');note.setAttribute('role','status');section.append(note);
 const controls=document.createElement('div');controls.style.display='grid';controls.style.gap='.6rem';section.append(controls);
 const transition=()=>backend.globalReadRpc('kx_member_sport_transition_read_20237',args);
 const status=()=>backend.globalReadRpc('kx_member_sport_public_status_20237',args);
 const valid=(a,b)=>a?.member===args.p_socio&&b?.member===args.p_socio&&rev(a.revision)&&rev(b.publication_revision)&&a.candidate===b.candidate;
 let dirty=false,busy=false;
 form.addEventListener('input',()=>{dirty=true;controls.replaceChildren();if(current())note.textContent=publicationText('Guarda los cambios primero.','Save changes first.');});
 async function refresh(){if(!current()||dirty)return;controls.replaceChildren();note.textContent=publicationText('Comprobando permisos…','Checking permissions…');
 try{const [a,b,reference]=await Promise.all([transition(),status(),releaseReady('enrollmentAgeReferenceReview20253')?backend.globalReadRpc('kx_enrollment_age_publication_status_20253',args).catch(()=>null):null]);if(!current()||dirty)return;if(!valid(a,b))throw Error();if(!a.enabled||!b.enabled){note.textContent=publicationText('Publicación no habilitada. La ficha sigue privada.','Publication is disabled. Your record stays private.');return;}
 if(a.canonical_exists){note.textContent=publicationText('Ya existe una ficha deportiva canónica. No se crea otra.','A canonical sports record already exists. No duplicate is created.');return;}
 const checklist=document.createElement('ol');checklist.dataset.memberPublicationChecklist='';checklist.style.cssText='display:grid;gap:.45rem;padding-inline-start:1.4rem;margin:0';controls.append(checklist);
 const linked=a.linked===true,authorized=uuid(a.grant),referenceReady=releaseReady('enrollmentAgeReferenceReview20253')&&reference?.enabled===true&&reference.member===args.p_socio&&reference.grant===a.grant&&reference.age_ready===true&&uuid(reference.case)&&rev(reference.case_revision)&&reference.case_revision>0,age=authorized&&(a.sport_document_ready===true||a.prior_verified_age_ready===true||a.source_current===true||referenceReady);
 const step=(title,complete,detail)=>{const li=document.createElement('li');li.style.cssText='overflow-wrap:anywhere;line-height:1.45';const h=document.createElement('strong');h.textContent=title+' · '+P(complete?'ready':'pending');li.append(h);const p=document.createElement('div');p.textContent=detail;li.append(p);checklist.append(li);return li;};
 step(P('linked'),linked,P(linked?'linkedReady':'linkedMissing'));
 const permissionStep=step(P('permission'),authorized,P(authorized?'permissionReady':'permissionMissing'));
 const ageStep=step(P('age'),age,P(age?'ageReady':authorized?'ageMissing':'ageAfterPermission'));
 if(!age&&authorized&&!b.published){const more=document.createElement('details'),label=document.createElement('summary');label.textContent=P('ageAction');more.open=true;more.append(label);const explanation=document.createElement('p');explanation.textContent=P('ageInstructions');ageStep.append(more);if(releaseReady('enrollmentAgeReferenceReview20253')){const review=document.createElement('section');review.dataset.enrollmentAgeReviewInline='';review.style.cssText='min-width:0;max-width:100%;margin-top:.6rem';more.append(review);const alternative=document.createElement('details'),altTitle=document.createElement('summary');altTitle.textContent=DOCAGE('title');alternative.append(altTitle,explanation);more.append(alternative);void import('../ui/enrollment-age-reference-20253.js').then(m=>current()&&!dirty&&review.isConnected&&m.mountEnrollmentAgeManager(review,{args,isCurrent:()=>current()&&!dirty})).catch(()=>{});}else more.append(explanation);}
 const preview=document.createElement('details'),previewHeading=document.createElement('summary');previewHeading.textContent=P('preview');preview.dataset.memberPublicationPreview='';preview.open=true;preview.append(previewHeading);const previewNote=document.createElement('p');previewNote.textContent=P('previewNotice');preview.append(previewNote);const saved=record.record||{};for(const value of [saved.sporting_name,saved.discipline,Number.isFinite(saved.category_kg)?P('weight')+': '+saved.category_kg+' kg':null])if(value!=null&&String(value).trim()){const p=document.createElement('p');p.textContent=String(value);preview.append(p);}controls.append(preview);
 const photoNote=document.createElement('p');photoNote.textContent=P('photoIndependent');controls.append(photoNote);
 if(b.published){note.textContent=publicationText('Visible en Descubrir. Puedes retirarla.','Visible in Discover. You can withdraw it.');if(/^km-[a-f0-9]{32}$/.test(b.slug||'')){const link=document.createElement('a');link.className='btn btn-ghost';link.href='/directorio-deportivo?carnet='+encodeURIComponent(b.slug);link.target='_blank';link.rel='noopener noreferrer';link.textContent=publicationText('Ver ficha pública','View public record');controls.append(link);}}
 else if(linked&&authorized&&!age)note.textContent=P('ageOnly');
 else if(!linked||!authorized||!age)note.textContent=publicationText('Ficha privada. Falta vinculación, autorización pública específica o acreditación de mayoría de edad vigente.','Private record. A linked account, specific public authorization or current adult-age evidence is missing.');
 else note.textContent=publicationText('Disponible para publicar. No se muestra la edad, historial privado, foto ni datos de contacto.','Ready for publication. Age, private history, photo and contact details are not shown.');
 if(!b.published&&a.linked&&!uuid(a.grant)&&a.source_revision===record.revision){
  const grant=await backend.globalReadRpc('kx_club_fighter_manager_grant_v1',args);if(!current()||dirty)return;
  const native=await backend.globalReadRpc('kx_member_sport_native_scope_status_20247',args).catch(()=>null);if(!current()||dirty)return;
  if(native?.basic_denied===true){note.textContent=S('deniedBasic');permissionStep.lastElementChild.textContent=S('deniedBasic');}else if(native?.basic_public===true&&uuid(native.record)&&grant?.active!==true){
    if(!releaseReady('nativeSportEnrollment20247')){note.textContent=S('notReused');return;}
    const reuse=document.createElement('button');reuse.type='button';reuse.className='btn btn-primary';reuse.textContent=S('reuse');permissionStep.append(reuse);
    reuse.onclick=async()=>{if(!current()||dirty||busy||!releaseReady('nativeSportEnrollment20247'))return;busy=true;reuse.disabled=true;try{const id=await backend.globalWriteRpc('kx_member_sport_enrollment_reuse_20247',{...args,p_record:native.record},()=>current()&&!dirty&&busy&&releaseReady('nativeSportEnrollment20247'));if(!current()||dirty||!uuid(id))throw Error();const checked=await transition();if(!current()||dirty||checked.grant!==id)throw Error();await refresh();}catch{if(current())note.textContent=S('notReused');}finally{busy=false;if(reuse.isConnected)reuse.disabled=false;}};
  }else if(grant?.active!==true&&grant?.eligible===true&&releaseReady('clubFighterDelegation20220')){
   const attest=document.createElement('button');attest.type='button';attest.className='btn btn-ghost';attest.dataset.memberPublicationAttest='';attest.textContent=P('existing');permissionStep.append(attest);
   attest.onclick=async()=>{if(!current()||dirty||busy||attest.disabled)return;
    const existing=permissionStep.querySelector('[data-inline-publication-proof]');if(existing){existing.hidden=!existing.hidden;return;}
    attest.disabled=true;const details=document.createElement('div');details.dataset.inlinePublicationProof='';details.style.cssText='display:grid;gap:.45rem;margin-top:.5rem';permissionStep.append(details);
    try{
     const raw=await backend.globalReadRpc('kx_club_fighter_documents_v1',args);if(!current()||dirty)return;
     const docs=Array.isArray(raw)?raw.filter(d=>uuid(d.id)):[], notice=document.createElement('p');notice.textContent=D('notice');details.append(notice);
     const proof=document.createElement('form');proof.style.cssText='display:grid;gap:.45rem';details.append(proof);
     const label=(title,input)=>{const l=document.createElement('label');l.textContent=title+' ';l.append(input);proof.append(l);return l;};
     const select=document.createElement('select'),ext=document.createElement('option');ext.value='external';ext.textContent=D('external');select.append(ext);for(const d of docs){const o=document.createElement('option');o.value=d.id;o.textContent=D('document')+' · '+String(d.date||'');select.append(o);}label(D('document'),select);
     const date=document.createElement('input');date.type='date';date.required=true;const dateLabel=label(D('signed'),date);const ref=globalThis.crypto?.randomUUID?.()||'';
     const confirm=document.createElement('input');confirm.type='checkbox';confirm.required=true;label(D('attestConfirm'),confirm);
     const save=document.createElement('button');save.type='submit';save.className='btn btn-primary';save.textContent=D('grant');save.disabled=true;proof.append(save);
     const update=()=>{const external=select.value==='external';dateLabel.hidden=!external;date.required=external;save.disabled=busy||!confirm.checked||(external&&(!uuid(ref)||!date.value));};select.onchange=update;date.oninput=update;confirm.onchange=update;update();
     proof.onsubmit=async ev=>{ev.preventDefault();if(!current()||dirty||busy||!confirm.checked||!proof.reportValidity())return;const external=select.value==='external';if(external&&(!uuid(ref)||!/^\d{4}-\d{2}-\d{2}$/.test(date.value))||!external&&!docs.some(d=>d.id===select.value))return;
      busy=true;save.disabled=true;const guard=()=>current()&&!dirty&&busy&&confirm.checked&&proof.isConnected;
      try{const latest=await backend.globalReadRpc('kx_member_sport_native_scope_status_20247',args).catch(()=>null);if(!guard()||latest?.basic_denied===true||latest?.basic_public===true)throw Error();const action=external?'kx_club_fighter_external_attest_v1':'kx_club_fighter_attest_v1';const payload={...args,p_version:'club-directory-delegation-v1-20261226',p_confirm:true,...(external?{p_reference:ref,p_signed:date.value,p_until:null}:{p_document:select.value})};const id=await backend.globalWriteRpc(action,payload,guard);if(!guard()||!uuid(id))throw Error();const checked=await transition();if(!guard()||checked?.grant!==id)throw Error();busy=false;await refresh();}
      catch{if(current())note.textContent=S('notReused');}finally{busy=false;if(save.isConnected)update();}
     };
    }catch{if(current())note.textContent=publicationText('No se pudo comprobar la publicación.','Publication status unavailable.');}finally{if(attest.isConnected)attest.disabled=false;}
   };
  }
 }
 const kind=a.source_current&&['sport_document','prior_verified_age'].includes(a.source_kind)?a.source_kind:referenceReady&&reference.bound===true&&a.source_kind==='enrollment_reference_verified'?'enrollment_reference_verified':(a.sport_document_ready?'sport_document':a.prior_verified_age_ready?'prior_verified_age':referenceReady?'enrollment_reference_verified':null);
 if(kind==='enrollment_reference_verified'){const msg=document.createElement('p');msg.textContent=E('publicationReady');ageStep.append(msg);}
 if(!b.published&&linked&&authorized&&age&&kind&&a.source_revision===record.revision){
  const confirm=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.dataset.memberPublishConfirm='';confirm.append(check,document.createTextNode(publicationText(' Confirmo publicar el nombre deportivo, club, disciplina y categoría autorizados.',' I confirm publication of the authorized sporting name, club, discipline and category.')));controls.append(confirm);
  const publish=document.createElement('button');publish.type='button';publish.className='btn btn-primary';publish.dataset.memberPublish='';publish.disabled=true;publish.textContent=P('publishBasic');controls.append(publish);check.onchange=()=>{publish.disabled=!check.checked||busy};
  publish.onclick=async()=>{if(!current()||dirty||busy||!check.checked)return;busy=true;publish.disabled=true;
   try{let candidate=a;if(!a.ready||a.source_kind!==kind||kind==='enrollment_reference_verified'&&reference.bound!==true){const newSource=kind==='enrollment_reference_verified';if(newSource&&(!referenceReady||!releaseReady('enrollmentAgeReferenceReview20253')))throw Error();candidate=await backend.globalWriteRpc(newSource?'kx_member_sport_transition_prepare_enrollment_20253':'kx_member_sport_transition_prepare_20237',{...args,p_grant:a.grant,...(newSource?{p_case:reference.case,p_case_revision:reference.case_revision}:{p_source:kind}),p_source_revision:record.revision,p_revision:a.revision,p_confirm:true},()=>current()&&!dirty&&busy&&check.checked&&(!newSource||releaseReady('enrollmentAgeReferenceReview20253')));if(!current()||dirty)return;const checked=await transition();if(!current()||dirty)return;if(!uuid(candidate?.candidate)||!checked?.ready||checked.candidate!==candidate.candidate||checked.revision!==candidate.revision||checked.source_revision!==record.revision||checked.source_kind!==kind)throw Error();candidate=checked;}
    if(kind==='enrollment_reference_verified'){const latest=await backend.globalReadRpc('kx_enrollment_age_publication_status_20253',args);if(!current()||dirty||!releaseReady('enrollmentAgeReferenceReview20253')||latest?.enabled!==true||latest?.bound!==true||latest?.case!==reference.case||latest?.case_revision!==reference.case_revision||latest?.grant!==a.grant)throw Error();}
    const before=await status();if(!current()||dirty)return;if(before.candidate!==candidate.candidate||before.candidate_revision!==candidate.revision||!rev(before.publication_revision)||!before.enabled||!before.ready)throw Error();
    const result=await backend.globalWriteRpc('kx_member_sport_public_set_20237',{...args,p_candidate:candidate.candidate,p_candidate_revision:candidate.revision,p_publication_revision:before.publication_revision,p_publish:true,p_confirm:true},()=>current()&&!dirty&&busy&&check.checked);if(!current()||dirty)return;
    const after=await status();if(!current()||dirty)return;if(!after.published||after.slug!==result?.slug||after.candidate!==candidate.candidate||after.candidate_revision!==candidate.revision||after.publication_revision!==result.publication_revision)throw Error();await refresh();
   }catch{if(current())note.textContent=publicationText('Publicación no confirmada. Vuelve a comprobar el estado.','Publication unconfirmed. Check status again.');}finally{busy=false;if(current()&&publish.isConnected)publish.disabled=!check.checked;}
  };
 }
 if(b.published&&uuid(b.candidate)&&rev(b.candidate_revision)){
  const confirm=document.createElement('label'),check=document.createElement('input');check.type='checkbox';confirm.append(check,document.createTextNode(publicationText(' Confirmo retirar la ficha pública. La ficha del club se conserva.',' I confirm withdrawing the public record. The private club record remains.')));controls.append(confirm);
  const button=document.createElement('button');button.type='button';button.className='btn btn-ghost';button.dataset.memberWithdraw='';button.textContent=publicationText('Retirar de Descubrir','Withdraw from Discover');button.disabled=true;controls.append(button);check.onchange=()=>button.disabled=!check.checked||busy;
  button.onclick=async()=>{if(!current()||dirty||busy||!check.checked)return;busy=true;button.disabled=true;try{const result=await backend.globalWriteRpc('kx_member_sport_public_set_20237',{...args,p_candidate:b.candidate,p_candidate_revision:b.candidate_revision,p_publication_revision:b.publication_revision,p_publish:false,p_confirm:true},()=>current()&&!dirty&&busy&&check.checked);if(!current()||dirty)return;const after=await status();if(!current()||dirty)return;if(after.published||after.candidate!==b.candidate||after.publication_revision!==result?.publication_revision)throw Error();await refresh();}catch{if(current())note.textContent=publicationText('Retirada no confirmada.','Withdrawal unconfirmed.');}finally{busy=false;if(button.isConnected)button.disabled=!check.checked;}};
 }
 }catch{if(current())note.textContent=publicationText('No se pudo comprobar la publicación.','Publication status unavailable.');}
 }
 await refresh();
}
