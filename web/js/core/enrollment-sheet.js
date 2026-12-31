import {enrollmentSheetCopy as C} from '../i18n/enrollment-sheet-copy.js';
import {localeTag} from '../i18n/formatters.js';

export const enrollmentSheetApi=name=>'app_kx_enrollment_sheet_'+name+(['draft','resume','pending_list'].includes(name)?'_20236':'_20235');
const clean=v=>String(v??'').trim();
export const dateES=v=>!v?C.dash:/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().join('/'):new Date(v).toLocaleString(localeTag('es'),{timeZone:'Europe/Madrid'})+' (Madrid)';
export const money=v=>v==null?C.dash:Number(v).toLocaleString(localeTag('es'),{style:'currency',currency:'EUR'});
export const choice=v=>v===true?C.yes:v===false?C.no:C.notChosen;
export const relationship=v=>({titular:C.self,madre:C.mother,padre:C.father,tutor_legal:C.guardianRole})[v]||C.dash;
export const sha256Bytes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export const newSigningToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
export function signatureValid(strokes){
 if(!Array.isArray(strokes)||!strokes.length||strokes.length>100)return false;
 let n=0,move=false;
 for(const stroke of strokes){if(!Array.isArray(stroke)||stroke.length<2||stroke.length>1000)return false;for(let i=0;i<stroke.length;i++){const p=stroke[i];if(!Array.isArray(p)||p.length!==2||p.some(x=>typeof x!=='number'||!Number.isFinite(x)||x<0||x>1))return false;if(++n>3000)return false;if(i&&Math.abs(p[0]-stroke[i-1][0])+Math.abs(p[1]-stroke[i-1][1])>=.003)move=true;}}
 return move&&n>=2;
}
export function normalizeSignerName(name){return clean(name).replace(/\s+/gu,' ').toLocaleLowerCase('es');}
export function enrollmentSections(s){
 const row=(k,v)=>[k,clean(v)||C.dash];
 return [
 [C.club,[row(C.controller,s.controller),row('CIF',s.club_cif),row(C.contact,s.contact),row(C.address,s.address)]],
 [C.member,[row(C.student,s.member_name),row(C.dob,dateES(s.dob)),row(C.dateJoined,dateES(s.enrolled_on)),row(C.phone,s.phone),row(C.email,s.email),...(s.minor?[row(C.expectedGuardian,s.guardian_name)]:[]),row(C.emergency,s.emergency_name),row(C.emergencyPhone,s.emergency_phone)]],
 [C.activity,[row(C.disciplines,s.activities),row(C.tariff,s.tariff_name?[s.tariff_name,money(s.tariff_amount),s.tariff_period].filter(Boolean).join(' · '):C.dash),row(C.entryFee,money(s.entry_fee)),row(C.feeNote,s.fee_note)]],
 [C.conditions,[[null,s.terms]]],
 [C.privacy,[row(C.purpose,s.purpose),row(C.basis,s.basis),row(C.retention,s.retention),row(C.recipients,s.recipients),row(C.rights,s.rights)]],
 [C.image,[[null,s.private_image_notice],[null,s.public_image_notice],row(C.channels,s.public_channels||C.channelsNone),[null,C.voluntary]]]
 ];
}
export function enrollmentSignatureDetails(record){
 const s=record.signer;
 return [[C.signer,s?.name||C.dash],[C.relationship,relationship(s?.relationship)],[C.termsAccept,s?.terms_accepted?C.accepted:C.notChosen],[C.privacyRead,s?.privacy_read?C.privacyReadProof:C.notChosen],[record.snapshot.private_image_notice,choice(s?.internal_image)],[record.snapshot.public_image_notice,choice(s?.public_image)],[C.signedAt,dateES(record.signed_at)],[C.ref,record.id||C.dash]];
}
// Only .3 has sporting scopes; previous versions retain their existing render exactly.
export function enrollmentSportScopeDetails(record){
 const s=record?.snapshot,t=record?.signer;
 if(s?.version!=='ES-20235.3')return [];
 if(s.sport_destination!=='Descubrir (acceso sin registro)'||typeof s.sport_fiche_notice!=='string'||!s.sport_fiche_notice.trim()||typeof s.sport_portrait_notice!=='string'||!s.sport_portrait_notice.trim()||s.minor!==false)throw Error('ENROLLMENT_SPORT_SCOPE_INVALID');
 if(record.state==='signed'&&(!t||typeof t.sport_fiche_public!=='boolean'||typeof t.sport_fiche_portrait_public!=='boolean'||(t.sport_fiche_portrait_public&&!t.sport_fiche_public)))throw Error('ENROLLMENT_SPORT_SCOPE_INVALID');
 return [[s.sport_fiche_notice,choice(t?.sport_fiche_public)],[s.sport_portrait_notice,choice(t?.sport_fiche_portrait_public)]];
}
export function bytesToBase64(bytes){let s='';for(let i=0;i<bytes.length;i+=0x4000)s+=String.fromCharCode(...bytes.subarray(i,i+0x4000));return btoa(s);}
export function base64ToBytes(value){return Uint8Array.from(atob(value),v=>v.charCodeAt(0));}
export function downloadEnrollmentBlob(blob,filename){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
export function captureSignature(canvas,{onChange=()=>{}}={}){
 const ctx=canvas.getContext('2d');let strokes=[],active=null,pointer=null,total=0;
 const draw=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#13243b';ctx.lineWidth=3.2;ctx.lineCap='round';ctx.lineJoin='round';for(const line of strokes){ctx.beginPath();line.forEach(([x,y],i)=>{if(i===0)ctx.moveTo(x*canvas.width,y*canvas.height);else ctx.lineTo(x*canvas.width,y*canvas.height)});ctx.stroke();}};
 const point=e=>{const r=canvas.getBoundingClientRect();return [Math.round(Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*10000)/10000,Math.round(Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*10000)/10000];};
 const finish=e=>{if(pointer!==e.pointerId)return;if(active?.length<2){total-=active.length;strokes.pop();}active=null;pointer=null;draw();onChange(signatureValid(strokes));};
 canvas.addEventListener('pointerdown',e=>{if(pointer!=null||e.button!==0||strokes.length>=100||total>=3000)return;e.preventDefault();pointer=e.pointerId;canvas.setPointerCapture(pointer);active=[point(e)];strokes.push(active);total++;});
 canvas.addEventListener('pointermove',e=>{if(pointer!==e.pointerId||!active||active.length>=1000||total>=3000)return;e.preventDefault();const p=point(e),q=active.at(-1);if(p[0]===q[0]&&p[1]===q[1])return;active.push(p);total++;draw();});
 ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>canvas.addEventListener(ev,finish));
 draw();
 return {read:()=>JSON.parse(JSON.stringify(strokes)),clear:()=>{strokes=[];active=null;pointer=null;total=0;draw();onChange(false)}};
}
