import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {enrollmentSections,enrollmentSheetApi,captureSignature,signatureValid,normalizeSignerName,downloadEnrollmentBlob} from '../core/enrollment-sheet.js';
import {enrollmentSheetPdf} from '../core/enrollment-sheet-pdf.js';
import {documentBrandLogo} from '../core/private-finance-pdf.js';

const host=document.getElementById('enrollment-content'),status=document.getElementById('enrollment-status'),title=document.getElementById('enrollment-title'),conf=window.UW_CONFIG;
title.textContent=C.title;status.textContent=C.loading;document.title='KOMBAX · '+C.title;
let token=location.hash.slice(1);
// No authentication token, localStorage, analytics or URL query parameters. Remove
// the bearer value from the address bar before any network request.
history.replaceState(null,'',location.pathname);
let committed=false,abandoned=false;
const node=(tag,copy='',cls='')=>{const el=document.createElement(tag);el.textContent=copy;if(cls)el.className=cls;return el;};
const button=(copy,secondary=false)=>{const b=node('button',copy,'es-button'+(secondary?' secondary':''));b.type='button';return b;};
async function request(action,args={}){
 if(abandoned||!/^[a-f0-9]{64}$/.test(token)||!conf?.supabase?.url||!conf?.supabase?.anonKey)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');
 const r=await fetch(conf.supabase.url+'/rest/v1/rpc/'+enrollmentSheetApi(action),{method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',headers:{apikey:conf.supabase.anonKey,'Content-Type':'application/json'},body:JSON.stringify({p_token:token,...args})});
 if(abandoned||!r.ok)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');const body=await r.json();if(!body?.snapshot||!body?.id)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');return body;
}
function fail(){token='';host.replaceChildren();status.textContent=C.unavailable;}
function panel(caption){const p=node('section','','es-panel');p.append(node('h2',caption));return p;}
function field(label,name,type='text'){const l=node('label',label),v=node(type==='select'?'select':'input');v.name=name;v.required=true;if(type!=='select'){v.type=type;v.maxLength=160;v.autocomplete='off';}l.append(v);return [l,v];}
function check(label){const l=node('label','','es-check'),input=node('input');input.type='checkbox';input.required=true;l.append(input,node('span',label));return [l,input];}
function radios(label,name,{publicBlocked=false,publicChannels=''}={}){
 const f=node('fieldset','','es-choice');f.append(node('legend',label));if(name==='public'){const note=node('p',publicBlocked?C.publicImageBlocked:C.channels+': '+publicChannels,'es-muted');note.setAttribute('role','note');f.append(note);}for(const [v,copy] of [['yes',C.yes],['no',C.no]]){const l=node('label'),input=node('input');input.type='radio';input.name=name;input.value=v;input.required=true;if(publicBlocked&&v==='yes')input.disabled=true;l.append(input,node('span',copy));f.append(l);}return f;
}
async function pdf(record,b){b.disabled=true;try{const blob=await enrollmentSheetPdf(record);downloadEnrollmentBlob(blob,'KOMBAX-inscripcion-'+record.id.slice(0,8)+'.pdf');}catch{status.textContent=C.pdfUnavailable;}finally{b.disabled=false;}}
function render(record){
 const s=record.snapshot;if(record.state!=='pending'||!['ES-20235.1','ES-20235.2'].includes(s.version))return fail();
 const logo=documentBrandLogo(s.club_logo);if(logo){const img=document.querySelector('header img');img.src=logo;img.alt=s.club_name;img.referrerPolicy='no-referrer';}
 title.textContent=s.title;status.textContent=s.club_name+' · '+C.draft;host.replaceChildren();
 for(const [heading,rows] of enrollmentSections(s)){const p=panel(heading);for(const [label,value] of rows){if(label){const dl=node('dl','','es-fields');dl.append(node('dt',label),node('dd',value||C.dash));p.append(dl);}else p.append(node('p',value||''));}host.append(p);}
 const preview=button(C.preview,true);preview.onclick=()=>pdf(record,preview);host.append(preview);
 const form=node('form'),p=panel(C.signature);p.tabIndex=-1;p.append(node('p',s.signature_notice),node('p',C.signHint,'es-muted'));if(record.resumed===true){const review=button(C.reviewDocument,true);review.onclick=()=>window.scrollTo({top:0,behavior:'auto'});const copy=button(C.preview,true);copy.onclick=()=>pdf(record,copy);const tools=node('div','','es-actions');tools.append(review,copy);p.append(tools);}
 const [nameLabel,name]=field(C.name,'name');name.value=s.minor?s.guardian_name:s.member_name;name.readOnly=true;p.append(nameLabel);
 const [relLabel,rel]=field(C.relationship,'relationship','select');const option=(v,l)=>{const o=node('option',l);o.value=v;return o;};
 if(s.minor)rel.append(option('',C.dash),option('madre',C.mother),option('padre',C.father),option('tutor_legal',C.guardianRole));else rel.append(option('titular',C.self));p.append(relLabel);
 const [termsLabel,terms]=check(C.termsAccept),[privacyLabel,privacy]=check(C.privacyRead),[selfLabel,self]=check(C.selfSign);
 p.append(termsLabel,privacyLabel,radios(s.private_image_notice,'internal'),radios(s.public_image_notice,'public',{publicBlocked:[...String(s.public_channels||'').trim()].length<3,publicChannels:String(s.public_channels||'').trim()}),selfLabel);
 const canvas=node('canvas','','es-signature');canvas.width=900;canvas.height=300;canvas.setAttribute('aria-label',C.draw);p.append(node('p',C.draw),canvas);
 const pad=captureSignature(canvas),clear=button(C.clear,true);clear.onclick=()=>pad.clear();
 const submit=button(C.sign);submit.type='submit';const error=node('p','');error.setAttribute('role','alert');const actions=node('div','','es-actions');actions.append(clear,submit);p.append(actions,error);form.append(p);host.append(form);if(record.resumed===true){p.focus({preventScroll:true});p.scrollIntoView({block:'start'});}
 form.onsubmit=async e=>{
  e.preventDefault();if(committed||!form.reportValidity())return;error.textContent='';
  const fd=new FormData(form),strokes=pad.read(),who=name.value;
  if(!signatureValid(strokes)||!['yes','no'].includes(fd.get('internal'))||!['yes','no'].includes(fd.get('public'))||normalizeSignerName(who)!==normalizeSignerName(s.minor?s.guardian_name:s.member_name)){error.textContent=C.missingSignature;return;}
  submit.disabled=true;clear.disabled=true;
  try{
   const sealed=await request('sign',{p_snapshot_hash:record.snapshot_hash,p_signer_name:who,p_relationship:rel.value,p_terms_accepted:terms.checked,p_privacy_read:privacy.checked,p_internal_image:fd.get('internal')==='yes',p_public_image:fd.get('public')==='yes',p_signature:strokes,p_personal_signature:self.checked});
   if(sealed.state!=='signed'||sealed.id!==record.id||sealed.snapshot_hash!==record.snapshot_hash||!sealed.evidence_hash)throw Error('ENROLLMENT_SHEET_UNAVAILABLE');
   committed=true;token='';pad.clear();host.replaceChildren();status.textContent=C.done;
   const done=panel(C.done);done.append(node('p',C.saved),node('p',C.ref+': '+sealed.id,'es-muted'));const download=button(C.download);download.onclick=()=>pdf(sealed,download);done.append(download);host.append(done);
  }catch{error.textContent=C.unavailable;submit.disabled=true;clear.disabled=true;token='';}
 };
}
request('guest').then(render).catch(fail);
window.addEventListener('pagehide',()=>{abandoned=true;token='';host.replaceChildren();status.textContent=C.unavailable;});
