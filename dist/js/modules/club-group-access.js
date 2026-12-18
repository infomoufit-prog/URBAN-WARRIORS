export function clubGroupAccess(clubId,rpc,actorId=''){
  if(typeof clubId!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(clubId)) throw Error('GROUPS_CONTEXT_REQUIRED');
  const read=new Set(['rooms','history']),privateIds=new Set();
  const localMutes=new Set();
  const muteKey=id=>['kx-r311-mute',actorId,clubId,id].join(':');
  const muted=id=>{try{return localMutes.has(id)||localStorage.getItem(muteKey(id))==='1';}catch{return localMutes.has(id);}};
  const setMute=(id,on)=>{if(on)localMutes.add(id);else localMutes.delete(id);try{if(on)localStorage.setItem(muteKey(id),'1');else localStorage.removeItem(muteKey(id));}catch{}};
  const legacy=(action,params={})=>rpc[read.has(action)?'globalReadRpc':'globalWriteRpc']('app_kx_group_command_r299',{
    p_action:action,p_params:{...params,scopeKind:'club',scopeId:clubId}
  });
  const privateRead=new Set(['list','roster','history']);
  const privateCall=(action,p={})=>rpc[privateRead.has(action)?'globalReadRpc':'globalWriteRpc']('app_kx_club_private_rooms_r311',{p_club:clubId,p_action:action,p});
  return {
    available:async()=>await rpc.globalReadRpc('app_kx_group_available_r306',{p_club_id:clubId})===true,
    async people(query='',roomId=null){
      const rows=await rpc.globalReadRpc('app_kx_club_private_candidates_r311',{p_club:clubId,p_query:query});
      if(!Array.isArray(rows))return null;
      const roster=roomId?await privateCall('roster',{roomId}):[];
      const included=new Set(Array.isArray(roster)?roster.filter(x=>x.active).map(x=>x.id):[]);
      return rows.map(({id,name,role})=>({id,name,staff:['direccion','secretaria','monitor','comunicacion','economia'].includes(role),included:included.has(id)}));
    },
    createPrivate:(title,memberIds,requestId)=>privateCall('create',{title,memberIds,requestId}),
    async command(action,params={}){
      if(action==='rooms'){
        const [base,ext]=await Promise.all([legacy('rooms'),privateCall('list').catch(()=>null)]);
        const rooms=Array.isArray(ext?.rooms)?ext.rooms:[];
        rooms.forEach(r=>privateIds.add(r.id));
        return {...base,rooms:[...(base?.rooms||[]),...rooms.map(r=>({
          id:r.id,name:r.title,kind:'group',audience:'invited',restricted:true,archived_at:r.archived_at,
          can_post:!r.archived_at,can_manage_private:r.can_manage&&!r.archived_at,muted:muted(r.id)
        }))]};
      }
      if(!privateIds.has(params.roomId))return legacy(action,params);
      if(action==='mute'){setMute(params.roomId,true);return {ok:true};}
      if(action==='unmute'){setMute(params.roomId,false);return {ok:true};}
      if(action==='history'){
        const rows=await privateCall(action,{roomId:params.roomId,beforeAt:params.beforeAt,beforeId:params.beforeId});
        return {messages:(Array.isArray(rows)?rows:[]).map(r=>({...r,mine:r.author_id===actorId,author:''}))};
      }
      if(action==='send')return privateCall(action,{roomId:params.roomId,body:params.body,requestId:params.requestId});
      if(action==='like'||action==='unlike')return privateCall(action,{roomId:params.roomId,postId:params.messageId});
      if(action==='invite'||action==='remove_member')return privateCall(action==='invite'?'add':'revoke',{roomId:params.roomId,memberId:params.memberId});
      if(action==='archive')return privateCall(action,{roomId:params.roomId});
      throw Error('PRIVATE_ROOM_UNSUPPORTED');
    }
  };
}
