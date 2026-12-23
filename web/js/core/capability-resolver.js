import { backend } from './backend.js';
import { state } from './state.js';
import { accountContextKey, accountContextChanged, createScopedReadCache } from './account-context.js';

const cache=createScopedReadCache(()=>accountContextKey(state.session));
export async function resolveProfileCapabilities(profileId,{refresh=false}={}){
  const id=String(profileId||'');if(!id||!state.session?.id)return [];
  return cache.get(id,async()=>{
    const rows=await backend.globalReadRpc('app_kombax_profile_capabilities_v196',{p_perfil_directo_id:id});
    return Array.isArray(rows)?rows:[];
  },{refresh});
}
export async function profileHasCapability(profileId,capability,options){
  return (await resolveProfileCapabilities(profileId,options)).some(x=>(x.capacidad_clave||x.clave)===capability);
}
export function clearProfileCapabilityCache(profileId=null){cache.invalidate(profileId);}
if(typeof window!=='undefined'){
  window.addEventListener('kombax-identity-changed',()=>clearProfileCapabilityCache());
  window.addEventListener(accountContextChanged,()=>clearProfileCapabilityCache());
}
