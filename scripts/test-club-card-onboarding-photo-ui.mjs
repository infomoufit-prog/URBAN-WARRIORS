import assert from 'node:assert/strict';
globalThis.window={UW_CONFIG:{release:{backendCapabilities:{privateClubCardPhotoOnboarding20226:true,privateClubCardPhotoChoicesWithdrawals20226:true,clubFighterDelegation20220:true}}}};globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
const {clubCardOnboardingInfo,clubCardOnboardingArgs,clubCardOnboardingResult}=await import('../web/js/core/club-card-onboarding.js');
const {clubCardOnboardingFields}=await import('../web/js/ui/club-card-onboarding.js');
const {validatePhotoChoices}=await import('../web/js/ui/club-card-photo-onboarding-privacy.js');
const {clubCardPhotoOnboardingCopy,clubCardPhotoOnboardingLocales}=await import('../web/js/i18n/club-card-photo-onboarding-copy.js');
let checks=0;const eq=(a,b)=>{assert.deepEqual(a,b);checks++};const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const inv={club_id:id(1),socio_id:id(2)},data={...inv,mode:'adult',card_enabled:true,notice_version:'notice-v1',notice_text:'DEMO notice',policy_version:'policy-v1',policy_text:'DEMO policy',club_privacy:{id:id(3),tipo:'privacidad',version:'DEMOV1',cuerpo:'DEMO club privacy',digest:'a'.repeat(64)},photo_version:'club-link-photo-20226-v2',photo_notice:'DEMO photo',photo_digest:'b'.repeat(64)};
const info=clubCardOnboardingInfo(data,inv);eq(info.photoChoices,true);eq(clubCardOnboardingInfo({...data,photo_digest:'x'},inv),null);eq(clubCardOnboardingInfo({...data,photo_version:'old'},inv),null);
eq(clubCardOnboardingFields(info).map(x=>[x.name,Boolean(x.value),Boolean(x.required)]),[['noticeRead',false,true],['cardAllow',false,false],['cardPrint',false,false],['privatePhotoAllow',false,false],['printPhotoAllow',false,false],['directoryAllow',false,false],['publicPhotoIntent',false,false]]);
const args=(v,i=info)=>clubCardOnboardingArgs(i,{noticeRead:true,...v});
for(const key of ['p_private_photo','p_print_photo','p_public_image_intent'])eq(args({})[key],false);
eq(args({privatePhotoAllow:true,printPhotoAllow:true,publicPhotoIntent:true}).p_private_photo,false);eq(args({privatePhotoAllow:true,printPhotoAllow:true,publicPhotoIntent:true}).p_public_image_intent,false);
const valid=args({cardAllow:true,cardPrint:true,privatePhotoAllow:true,printPhotoAllow:true,directoryAllow:true,publicPhotoIntent:true});for(const key of ['p_private_photo','p_print_photo','p_public_image_intent'])eq(valid[key],true);eq(valid.p_photo_digest,data.photo_digest);
const guardian=clubCardOnboardingInfo({...data,mode:'guardian'},inv);eq(clubCardOnboardingFields(guardian).some(f=>f.name==='publicPhotoIntent'),false);eq(args({cardAllow:true,privatePhotoAllow:true,directoryAllow:true,publicPhotoIntent:true},guardian).p_public_image_intent,false);
const minor=clubCardOnboardingInfo({...data,mode:'minor_requires_guardian'},inv);eq(clubCardOnboardingFields(minor).length,1);eq(args({cardAllow:true,privatePhotoAllow:true},minor).p_private_photo,false);
const result={...inv,ok:true,modo:'alumno',card_authorization:'authorized',photo_authorization:'authorized',public_image_intent:false};eq(clubCardOnboardingResult(result,info),result);eq(clubCardOnboardingResult({...result,photo_authorization:'unknown'},info),null);
window.UW_CONFIG.release.backendCapabilities.clubFighterDelegation20220=false;eq(args({cardAllow:true,privatePhotoAllow:true}).p_directory_version,null);eq(args({directoryAllow:true,publicPhotoIntent:true}).p_public_image_intent,false);
window.UW_CONFIG.release.backendCapabilities.privateClubCardPhotoChoicesWithdrawals20226=false;eq(clubCardOnboardingInfo(data,inv).photoChoices,false);
const row={...inv,invitation_id:id(9),chosen_at:'2026-12-27T00:00:00Z',private_state:'authorized',public_image_intent:true,print_photo:true};eq(validatePhotoChoices([row]),[row]);for(const rows of [[row,row],[{...row,private_state:'bad'}],[{...row,invitation_id:'not-uuid'}]]){assert.throws(()=>validatePhotoChoices(rows),/SCOPE/);checks++;}
for(const [locale,vals] of Object.entries(clubCardPhotoOnboardingLocales)){eq(vals.length,23);for(let i=0;i<vals.length;i++)eq(Boolean(clubCardPhotoOnboardingCopy(i,locale)),true);}
console.log('PASS '+checks+' UI exact photo version, unchecked defaults, private/print/public independently gated, tutor/minor and withdrawal response, eight languages');
