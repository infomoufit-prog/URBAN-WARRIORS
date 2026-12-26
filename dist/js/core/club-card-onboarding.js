import {releaseReady} from './release-readiness.js';
import {CLUB_FIGHTER_DELEGATION_VERSION} from '../i18n/club-fighter-delegation-copy.js';
import {clubCardUuid} from './club-card-model.js';
export function clubCardOnboardingInfo(data,invitation){
 if(!data||!clubCardUuid(data.club_id)||!clubCardUuid(data.socio_id)||data.club_id!==invitation?.club_id||data.socio_id!==invitation?.socio_id||!['adult','guardian','minor_requires_guardian','unavailable'].includes(data.mode)||typeof data.card_enabled!=='boolean'||typeof data.notice_version!=='string'||typeof data.policy_version!=='string'||typeof data.notice_text!=='string'||typeof data.policy_text!=='string'||data.notice_text.length>5000||data.policy_text.length>5000)return null;
 if(!data.notice_version||!data.policy_version||!data.notice_text||!data.policy_text)return null;
 const doc=data.club_privacy;if(!doc||!clubCardUuid(doc.id)||doc.tipo!=='privacidad'||typeof doc.version!=='string'||!doc.version||typeof doc.cuerpo!=='string'||!doc.cuerpo.trim()||doc.cuerpo.length>200000||!/^([a-f0-9]{64})$/.test(doc.digest||''))return null;
 return {...data,canChoose:data.card_enabled&&['adult','guardian'].includes(data.mode)};
}
export function clubCardOnboardingArgs(info,values){
 if(!info||values?.noticeRead!==true)throw Error('CLUB_CARD_ONBOARDING_INVALID');
 const authorize=info.canChoose&&values.cardAllow===true,printCopy=authorize&&values.cardPrint===true;
 return {p_notice_version:info.notice_version,p_policy_version:info.policy_version,p_notice_read:true,p_authorize:authorize,p_print_copy:printCopy,p_club_privacy_id:info.club_privacy.id,p_club_privacy_digest:info.club_privacy.digest,...(releaseReady('clubFighterDelegation20220')?{p_directory_authorize:info.mode==='adult'&&values.directoryAllow===true,p_directory_version:CLUB_FIGHTER_DELEGATION_VERSION}:{})};
}
export function clubCardOnboardingResult(data,info){
 if(data?.ok!==true||data.club_id!==info?.club_id||data.socio_id!==info?.socio_id||!['alumno','tutor'].includes(data.modo)||!['not_requested','authorized','already_authorized','pending_guardian','needs_review','unavailable'].includes(data.card_authorization))return null;
 return data;
}
