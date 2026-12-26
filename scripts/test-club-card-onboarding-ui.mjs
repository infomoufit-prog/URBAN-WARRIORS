import assert from 'node:assert/strict';
globalThis.window={UW_CONFIG:{}};globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
const {clubCardOnboardingInfo,clubCardOnboardingArgs,clubCardOnboardingResult}=await import('../web/js/core/club-card-onboarding.js');
const {clubCardOnboardingFields}=await import('../web/js/ui/club-card-onboarding.js');
const {clubCardOnboardingCopy,clubCardOnboardingKeys,clubCardOnboardingLocales}=await import('../web/js/i18n/club-card-onboarding-copy.js');
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'),inv={club_id:id(1),socio_id:id(2)},data={...inv,mode:'adult',card_enabled:true,notice_version:'notice-v1',notice_text:'DEMO notice',policy_version:'policy-v1',policy_text:'DEMO policy',club_privacy:{id:id(3),tipo:'privacidad',version:'DEMOV1',cuerpo:'DEMO club privacy',digest:'a'.repeat(64)}};
const info=clubCardOnboardingInfo(data,inv);eq(info.canChoose,true);
eq(clubCardOnboardingInfo({...data,socio_id:id(4)},inv),null);eq(clubCardOnboardingInfo({...data,club_privacy:{...data.club_privacy,digest:'not-real'}},inv),null);eq(clubCardOnboardingInfo({...data,club_privacy:null},inv),null);
const fields=clubCardOnboardingFields(info);eq(fields.map(f=>[f.name,Boolean(f.value),Boolean(f.required)]),[['noticeRead',false,true],['cardAllow',false,false],['cardPrint',false,false]]);
assert.throws(()=>clubCardOnboardingArgs(info,{noticeRead:false,cardAllow:true}),/INVALID/);checks++;
eq(clubCardOnboardingArgs(info,{noticeRead:true,cardPrint:true}).p_authorize,false);eq(clubCardOnboardingArgs(info,{noticeRead:true,cardPrint:true}).p_print_copy,false);
const req=clubCardOnboardingArgs(info,{noticeRead:true,cardAllow:true,cardPrint:true});eq(req.p_print_copy,true);eq(req.p_club_privacy_id,id(3));eq(req.p_club_privacy_digest,'a'.repeat(64));
for(const mode of ['minor_requires_guardian','unavailable']){const i=clubCardOnboardingInfo({...data,mode},inv);eq(i.canChoose,false);eq(clubCardOnboardingFields(i).length,1);eq(clubCardOnboardingArgs(i,{noticeRead:true,cardAllow:true,cardPrint:true}).p_authorize,false);}
eq(clubCardOnboardingInfo({...data,mode:'guardian'},inv).canChoose,true);eq(clubCardOnboardingInfo({...data,card_enabled:false},inv).canChoose,false);
eq(clubCardOnboardingResult({...inv,ok:true,modo:'tutor',card_authorization:'pending_guardian'},info)?.card_authorization,'pending_guardian');
eq(clubCardOnboardingResult({...inv,ok:true,modo:'alumno',card_authorization:'unauthorized'},info),null);
eq(clubCardOnboardingResult({...inv,club_id:id(4),ok:true,modo:'alumno',card_authorization:'authorized'},info),null);
for(const [locale,values] of Object.entries(clubCardOnboardingLocales)){eq(values.length,clubCardOnboardingKeys.length);for(const k of clubCardOnboardingKeys)eq(Boolean(clubCardOnboardingCopy(k,locale)),true);}
console.log('PASS '+checks+' onboarding form, default-off opt-in, exact scope and document digest, eight languages');
