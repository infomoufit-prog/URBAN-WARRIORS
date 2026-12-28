// Review-only executable policy oracle, NOT a production authorizer.
// Keep server's live registry facts authoritative; no browser/JWT DOB or user metadata.
export const JUVENILE_ROLE='kx_juvenile';
export const SAFE_READ_PATH='/rpc/kx_juvenile_self_context_v2';
export const SAFE_STATUS_PATH='/rpc/kx_juvenile_self_status_v2';
export function decideJuvenileDataApi(input){
  if(!input.registered)return {allow:input.role!==JUVENILE_ROLE,reason:'legacy_or_orphan_role'};
  // Once registered, always quarantined until controlled adult transition;
  // even a legacy token with authenticated role cannot access legacy APIs.
  if(input.role!==JUVENILE_ROLE||!input.sessionLive)return {allow:false,reason:'role_or_session'};
  if(input.method!=='POST'||![SAFE_READ_PATH,SAFE_STATUS_PATH].includes(input.path))return {allow:false,reason:'legacy_denied'};
  if(input.path===SAFE_STATUS_PATH)return {allow:true,reason:'own_status_only'};
  if(!input.active||!input.guardianCurrent||!input.documentCurrent||!input.sameMember||!input.clubActive||!input.memberActive||!(input.age===14||input.age===15))return {allow:false,reason:'scope_unavailable'};
  return {allow:true,reason:'own_private_context'};
}
// Explicit provider guard: no existing Edge, Storage or Realtime route is
// certified for juvenile sessions; projection via the restricted Data API only.
export function decideJuvenileOtherSurface({registered,role}){
  return !registered&&role!==JUVENILE_ROLE;
}
