import {directoryFullCopy} from '../i18n/public-directory-full-copy.js';
import {getLocale} from '../i18n/index.js';
import {backend} from '../core/backend.js';
import {state} from '../core/state.js';
import {accountContextKey} from '../core/account-context.js';
import {readWorkspaceLocation} from '../core/workspace-location.js';
import {esc,humanError} from '../core/utils.js';
import {openDetail,openForm,toast} from './components.js';
import {sportIdCopy as C,sportIdUuid} from '../core/sport-id-model.js';
export async function openPublicDirectoryConsent(profileId){
 if(!sportIdUuid(profileId)||!state.session?.id||state.session.support_mode)return;
 const viewer=state.session,context=accountContextKey(viewer),space=readWorkspaceLocation(),live=()=>state.session===viewer&&accountContextKey(state.session)===context&&readWorkspaceLocation()===space&&!viewer.support_mode;
 const args={p_competitor:profileId};
 try{
  const s=await backend.globalReadRpc('kx_directory_self_status_v1',args);if(!live())return;
  const {wrap,close}=openDetail({title:C('directoryTitle'),subtitle:C('directoryIntro'),width:'700px',body:'<p>'+esc(s?.published?C('directoryActive'):C('directoryInactive'))+'</p><p>'+esc(C('directoryConsentNote'))+'</p><p>'+esc(s?.name||'—')+' · '+esc(s?.mode||'—')+'</p>'+(!s?.eligible?'<p>'+esc(C('directoryEligibility'))+'</p>':'')+'<div class="row-actions">'+(s?.eligible?'<button type="button" class="btn btn-primary" data-dir-publish>'+esc(C('directoryPublish'))+'</button>':'')+(s?.slug?'<button type="button" class="btn btn-ghost" data-dir-withdraw>'+esc(C('directoryWithdraw'))+'</button>':'')+'</div>'});
  wrap.querySelector('[data-dir-publish]')?.addEventListener('click',()=>{if(!live())return;close?.();const disciplines=Array.isArray(s.disciplines)?s.disciplines.filter(x=>typeof x==='string'&&x.trim()):[];
    openForm({title:C('directoryPublish'),subtitle:C('directoryConsentNote'),fields:[{name:'country',label:C('directoryCountry')+' · '+String(s.country||'—'),type:'checkbox',value:Boolean(s.saved?.country)},{name:'region',label:C('directoryRegion')+' · '+String(s.region||'—'),type:'checkbox',value:Boolean(s.saved?.region)},{name:'club',label:C('directoryClub')+' · '+String(s.club||'—'),type:'checkbox',value:Boolean(s.saved?.club)},{name:'discipline',label:C('directoryDiscipline'),type:'select',options:[{value:'',label:'—'},...disciplines.map(d=>({value:d,label:d}))],value:''},{name:'weight',label:C('directoryWeight'),type:'number',min:'0.01',max:'400',step:'0.01'},{name:'full',label:directoryFullCopy(getLocale())[0],type:'checkbox',value:false,full:true},{name:'consent',label:C('directoryConsent'),type:'checkbox',required:true,value:false,full:true}],submitText:C('directoryPublish'),closeOnlyOwned:true,onSubmit:async v=>{if(!live())throw Error(C('directoryUnavailable'));if(v.consent!==true)throw Error(C('directoryConsent'));const d=String(v.discipline||'').trim(),w=v.weight===''||v.weight==null?null:Number(v.weight);if(Boolean(d)!==(w!==null)||w!==null&&(!Number.isFinite(w)||w<=0||w>400))throw Error(C('directoryCategory'));const out=await backend.globalWriteRpc('kx_directory_self_publish_v2',{...args,p_full_card:v.full===true,p_consent:true,p_country:v.country===true,p_region:v.region===true,p_club:v.club===true,p_discipline:d||null,p_weight:w});if(!live())return;const rows=await backend.publicRpc('kx_directory_profile_v1',{p_slug:out.slug});if(!Array.isArray(rows)||!rows.some(x=>x.slug===out.slug))throw Error(C('directoryUnavailable'));toast(C('directoryActive'));}});
  });
  wrap.querySelector('[data-dir-withdraw]')?.addEventListener('click',()=>{if(!live())return;close?.();openForm({title:C('directoryWithdraw'),subtitle:C('directoryWithdrawNote'),fields:[{name:'confirm',type:'checkbox',label:C('directoryWithdraw'),required:true,value:false}],submitText:C('directoryWithdraw'),closeOnlyOwned:true,onSubmit:async v=>{if(!live()||v.confirm!==true)throw Error(C('directoryWithdrawNote'));await backend.globalWriteRpc('kx_directory_self_withdraw_v1',args);if(live())toast(C('directoryInactive'));}});});
 }catch(e){if(live())toast(humanError(e)||C('directoryUnavailable'),'error');}
}
