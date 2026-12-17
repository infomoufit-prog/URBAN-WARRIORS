export function clubGroupAccess(clubId,rpc){
  if(typeof clubId!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(clubId)) throw Error('GROUPS_CONTEXT_REQUIRED');
  const reads=new Set(['rooms','history']);
  return {
    available:async()=>await rpc.globalReadRpc('app_kx_group_available_r306',{p_club_id:clubId})===true,
    command:(action,params={})=>rpc[reads.has(action)?'globalReadRpc':'globalWriteRpc']('app_kx_group_command_r299',{
      p_action:action,p_params:{...params,scopeKind:'club',scopeId:clubId}
    })
  };
}
