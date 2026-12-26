// Acknowledgement of the account documents only; never sports or image consent.
export const PLATFORM_LEGAL_VERSIONS=Object.freeze({terms_version:'1.2.0-piloto-20261226',privacy_version:'1.2.0-piloto-20261226'});
export const PLATFORM_LEGAL_NOTICE_VERSION='account-registration-notice-20261226';
const normalizeEmail=value=>String(value||'').trim().toLowerCase();
const validEmail=value=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export function platformLegalIntent(email,versions,terms,privacy){
 const normalized=normalizeEmail(email);
 if(!validEmail(normalized)||terms!==true||privacy!==true||!versions?.terms_version||!versions?.privacy_version)return null;
 return {email:normalized,terms_version:String(versions.terms_version),privacy_version:String(versions.privacy_version),terms_accepted:true,privacy_acknowledged:true,notice_version:PLATFORM_LEGAL_NOTICE_VERSION};
}
export function matchingPlatformLegalIntent(intent,email,active){
 const normalized=normalizeEmail(email);
 return !!(intent&&validEmail(normalized)&&intent.email===normalized&&intent.terms_accepted===true&&intent.privacy_acknowledged===true&&intent.notice_version===PLATFORM_LEGAL_NOTICE_VERSION&&active?.notice_version===PLATFORM_LEGAL_NOTICE_VERSION&&active?.terms_version&&active?.privacy_version&&intent.terms_version===active.terms_version&&intent.privacy_version===active.privacy_version);
}
