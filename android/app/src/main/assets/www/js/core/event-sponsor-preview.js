import {releaseReady} from './release-readiness.js';
// This client guard is defense-in-depth; the private SQL switch is authoritative.
const PROD='poggsobhtutbuagjiydc';
const hostname=s=>String(s||'').trim().toLowerCase().replace(/\.+$/,'');
export function isolatedPromotionPreview(where=globalThis.location,config=globalThis.window?.UW_CONFIG){
 const host=hostname(where?.hostname);
 if(!host||host==='kombax.es'||host.endsWith('.kombax.es')||host.includes(PROD))return false;
 try{
  const supabase=new URL(config?.supabase?.url);
  if(supabase.href.toLowerCase().includes(PROD)||!['https:','http:'].includes(supabase.protocol)||supabase.username||supabase.password)return false;
 }catch{return false;}
 return true;
}
export function sponsorPreviewReady(where=globalThis.location,config=globalThis.window?.UW_CONFIG){
 return isolatedPromotionPreview(where,config)&&releaseReady('eventPromotions2027')&&releaseReady('eventSponsorWorkspace2027');
}
