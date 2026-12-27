// Persistent portraits use an independent Edge consent contract, never local print consent.
import {client} from './backend.js';
import {state} from './state.js';
import {accountContextKey} from './account-context.js';
import {readWorkspaceLocation} from './workspace-location.js';
import {clubCardUuid,clubCardRevision} from './club-card-model.js';
import {clubPortraitData} from './club-card-portrait.js';
export const CLUB_PERSISTENT_PORTRAIT_POLICY='club-card-persistent-portrait-v1';
export const clubPersistentPortraitScope=s=>{
 if(s?.state!=='active'||!clubCardUuid(s.club_id)||!clubCardUuid(s.socio_id)||!clubCardUuid(s.card?.card_id)||!clubCardRevision(s.revision)||s.revision<=0||s.card.revision!==s.revision)return null;
 return {club:s.club_id,socio:s.socio_id,card:s.card.card_id,revision:s.revision};
};
export function clubPersistentPortraitResult(v){
 if(v?.ok!==true||typeof v.can_write!=='boolean')throw Error('CLUB_PORTRAIT_UNAVAILABLE');
 if(v.id===null&&v.photo===null)return {id:null,photo:'',canWrite:v.can_write};
 if(!clubCardUuid(v.id))throw Error('CLUB_PORTRAIT_UNAVAILABLE');
 if(v.photo===null&&v.unavailable===true)return {id:v.id,photo:'',canWrite:v.can_write,unavailable:true};
 const photo=typeof v.photo==='string'?clubPortraitData('data:image/jpeg;base64,'+v.photo):'';
 if(!photo)throw Error('CLUB_PORTRAIT_UNAVAILABLE');
 return {id:v.id,photo,canWrite:v.can_write};
}
const context=()=>JSON.stringify([accountContextKey(state.session,client.session?.user?.id),readWorkspaceLocation(),state.selectedSocioId]);
const assertAuth=()=>{if(!state.session?.id||state.session.support_mode||state.session.scope==='platform-admin'||client.session?.user?.id!==state.session.id||!client.session.access_token)throw Error('CLUB_PORTRAIT_UNAVAILABLE');};
async function request(body,assertCurrent){
 assertCurrent();assertAuth();const before=context();await client.fresh();assertCurrent();assertAuth();
 if(before!==context())throw Error('CLUB_PORTRAIT_UNAVAILABLE');
 const response=await fetch(client.url+'/functions/v1/club-card-portrait-v1',{method:'POST',headers:{apikey:client.key,'Content-Type':'application/json',Authorization:'Bearer '+client.session.access_token},body:JSON.stringify(body),cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(25000)});
 assertCurrent();assertAuth();if(before!==context()||!response.ok)throw Error('CLUB_PORTRAIT_UNAVAILABLE');
 const value=await response.json();assertCurrent();if(before!==context())throw Error('CLUB_PORTRAIT_UNAVAILABLE');return value;
}
function scoped(snapshot){const scope=clubPersistentPortraitScope(snapshot);if(!scope)throw Error('CLUB_PORTRAIT_UNAVAILABLE');return scope;}
export async function readClubPersistentPortrait(snapshot,assertCurrent){return clubPersistentPortraitResult(await request({action:'read',...scoped(snapshot)},assertCurrent));}
export async function saveClubPersistentPortrait(snapshot,photo,expected,consent,assertCurrent,requestId=crypto.randomUUID()){
 const safe=clubPortraitData(photo);if(!safe||consent!==true||(expected!==null&&!clubCardUuid(expected))||!clubCardUuid(requestId))throw Error('CLUB_PORTRAIT_INPUT');
 const v=await request({action:'save',...scoped(snapshot),jpeg:safe.slice('data:image/jpeg;base64,'.length),expected,requestId,consent:true,consentVersion:CLUB_PERSISTENT_PORTRAIT_POLICY},assertCurrent);
 if(v?.ok!==true||!clubCardUuid(v.id))throw Error('CLUB_PORTRAIT_UNAVAILABLE');return v.id;
}
export async function removeClubPersistentPortrait(snapshot,expected,assertCurrent){
 const {club,socio}=scoped(snapshot);if(expected!==null&&!clubCardUuid(expected))throw Error('CLUB_PORTRAIT_INPUT');
 const v=await request({action:'remove',club,socio,expected},assertCurrent);if(v?.ok!==true||v.id!==null)throw Error('CLUB_PORTRAIT_UNAVAILABLE');return true;
}
