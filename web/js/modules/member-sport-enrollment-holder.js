import {releaseReady} from '../core/release-readiness.js';
import {personalProfileCopy as PC} from '../i18n/personal-profile-copy-20251.js';
import {sportEnrollmentCopy as S} from '../i18n/sport-enrollment-copy-20247.js';
import {backend,client} from '../core/backend.js';
import {enrollmentSections,captureSignature,signatureValid,downloadEnrollmentBlob} from '../core/enrollment-sheet.js';
import {enrollmentSheetPdf} from '../core/enrollment-sheet-pdf.js';
import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {openDetail} from '../ui/components.js';
const version='ES-20235.3';
const make=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el;};
const btn=(text,handler)=>{const b=make('button',text);b.type='button';b.className='btn btn-primary';b.onclick=handler;return b;};
const scopes=[['basic_public',S('basic'),'sport_fiche_notice','p_sport_public'],['private_portrait',S('privatePhoto'),'sport_private_portrait_notice','p_sport_private_portrait'],['public_portrait',S('publicPhoto'),'sport_portrait_notice','p_sport_portrait']];
export async function mountSportEnrollmentHolder(host,{club,member,isCurrent}){
 const args={p_club:club,p_socio:member};const current=()=>host.isConnected&&isCurrent();
 async function refresh(){if(!current())return;host.replaceChildren();
 let st;try{st=await backend.globalReadRpc('kx_member_sport_enrollment_holder_status_20247',args);}catch{return;}
 if(!current()||!st||(!st.can_sign&&!st.record))return;
 const section=make('section');section.className='es-panel';section.append(make('h3',S('title')));host.append(section);
 const sign=st.can_sign&&releaseReady('nativeSportEnrollment20247')?btn(S('signCode'),()=>openSportSign({isCurrent:current,onChanged:refresh})):null;
 if(sign&&!st.record)section.append(sign);
 const msg=make('p');msg.setAttribute('role','status');section.append(msg);
 for(const [key,label] of scopes)if(st[key]===false&&st.record){const row=make('p',label+' · '+PC(12));section.append(row);}else if(st[key]===true&&st.record){const row=make('div');row.append(make('p',label+' · '+S('yesStatus')),btn(S('withdraw')+' '+label.toLowerCase(),async e=>{if(!current()||!window.confirm(S('withdrawConfirm')))return;const b=e.currentTarget;b.disabled=true;try{if(await backend.globalWriteRpc('kx_member_sport_enrollment_withdraw_20247',{p_record:st.record,p_scope:key},current)!==true)throw Error();if(current())await refresh();}catch{if(current()){msg.textContent=C.error;b.disabled=false;}}}));section.append(row);}
 if(sign&&st.record){sign.className='btn btn-ghost btn-sm';section.append(sign);}
 }
 await refresh();
}
function radio(name,notice,blocked=false){const field=make('fieldset');field.className='es-choice';field.append(make('legend',notice));for(const [v,copy] of [['yes',C.yes],['no',C.no]]){const l=make('label'),i=make('input');i.type='radio';i.name=name;i.value=v;i.required=true;i.disabled=blocked&&v==='yes';l.append(i,make('span',copy));field.append(l);}return field;}
function checkbox(name,text){const l=make('label'),i=make('input');i.type='checkbox';i.name=name;i.required=true;l.append(i,make('span',text));return l;}
export function openSportSign({isCurrent,onChanged=()=>{}}){
 if(!isCurrent()||!releaseReady('nativeSportEnrollment20247'))return;const {wrap}=openDetail({title:S('signTitle'),body:'<div data-sport-enrollment-sign></div>',width:'760px'}),host=wrap.querySelector('[data-sport-enrollment-sign]');let token='',busy=false,closed=false;
 const live=()=>!closed&&wrap.isConnected&&isCurrent();const msg=make('p');msg.setAttribute('role','status');host.append(msg);
 wrap.addEventListener('kx:modal-before-close',()=>{closed=true;token='';host.replaceChildren();},{once:true});
 const request=new AbortController();window.addEventListener('pagehide',()=>{closed=true;token='';host.replaceChildren();request.abort();},{once:true,signal:request.signal});wrap.addEventListener('kx:modal-before-close',()=>request.abort(),{once:true});
 const box=make('input');box.type='password';box.autocomplete='off';box.maxLength=64;box.setAttribute('aria-label',S('privateCode'));const label=make('label',S('providedCode'));label.append(box);host.append(label);
 const load=btn(S('review'),async()=>{if(!live()||busy||!releaseReady('nativeSportEnrollment20247')||!/^[a-f0-9]{64}$/.test(box.value.trim())){msg.textContent=C.unavailable;return;}busy=true;load.disabled=true;token=box.value.trim();box.value='';try{const record=await client.rpc('app_kx_enrollment_sheet_sport_guest_20247',{p_token:token,p_client_version:version},live);if(!live()||record?.state!=='pending'||record.snapshot?.version!==version||record.snapshot.minor!==false)throw Error();render(record);}catch{token='';if(live())msg.textContent=C.unavailable;}finally{busy=false;load.disabled=false;}});host.append(load);
 function render(record){const s=record.snapshot;host.replaceChildren(msg);msg.textContent=s.title;
 for(const [title,rows] of enrollmentSections(s)){const panel=make('section');panel.className='es-panel';panel.append(make('h3',title));for(const [label,value] of rows)panel.append(make('p',label?label+': '+value:value));host.append(panel);}
 const form=make('form');form.className='es-panel';form.append(make('h3',C.signature),make('p',s.signature_notice),make('p',s.member_name),checkbox('terms',C.termsAccept),checkbox('privacy',C.privacyRead),radio('internal',s.private_image_notice),radio('public',s.public_image_notice,[...String(s.public_channels||'').trim()].length<3));
 for(const [key,,notice] of scopes)form.append(radio(key,s[notice]));
 form.append(checkbox('self',C.selfSign));const canvas=make('canvas');canvas.width=900;canvas.height=300;canvas.style.cssText='width:100%;height:auto;touch-action:none;border:1px solid #999;background:white';canvas.setAttribute('aria-label',C.draw);form.append(canvas);const pad=captureSignature(canvas);form.append(btn(C.clear,()=>pad.clear()));const submit=make('button',C.sign);submit.type='submit';submit.className='btn btn-primary';form.append(submit);host.append(form);
 form.onsubmit=async ev=>{ev.preventDefault();if(!live()||busy||!releaseReady('nativeSportEnrollment20247')||!form.reportValidity())return;const fd=new FormData(form),strokes=pad.read();if(!signatureValid(strokes)||scopes.some(([k])=>!['yes','no'].includes(fd.get(k)))||fd.get('public_portrait')==='yes'&&(fd.get('basic_public')!=='yes'||fd.get('private_portrait')!=='yes')){msg.textContent=S('choicesInvalid');return;}busy=true;submit.disabled=true;
 try{const arg={p_token:token,p_snapshot_hash:record.snapshot_hash,p_signer_name:s.member_name,p_relationship:'titular',p_terms_accepted:fd.has('terms'),p_privacy_read:fd.has('privacy'),p_internal_image:fd.get('internal')==='yes',p_public_image:fd.get('public')==='yes',p_signature:strokes,p_personal_signature:fd.has('self'),p_client_version:version};for(const [k,,,argName] of scopes)arg[argName]=fd.get(k)==='yes';const sealed=await client.rpc('app_kx_enrollment_sheet_sport_sign_20247',arg,()=>live()&&releaseReady('nativeSportEnrollment20247'));token='';if(!live()||sealed?.state!=='signed'||sealed.id!==record.id||sealed.snapshot_hash!==record.snapshot_hash||!sealed.evidence_hash)throw Error();pad.clear();host.replaceChildren(msg);msg.textContent=C.done+' · '+S('archivedNote');host.append(btn(C.download,async()=>{if(live())downloadEnrollmentBlob(await enrollmentSheetPdf(sealed),'KOMBAX-inscripcion-'+sealed.id.slice(0,8)+'.pdf');}));await onChanged();}
 catch{token='';if(live())msg.textContent=C.unavailable;}finally{busy=false;}}; }
}
