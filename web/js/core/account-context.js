// Canonical client-side context. Context selects a view; it NEVER grants authorization.
// Supabase remains responsible for effective role, plan, verification and RLS.
const trim=value=>String(value??'').trim();
export function accountContextKey(session,authUserId=null){
  return JSON.stringify([
    trim(authUserId||session?.id),trim(session?.id),trim(session?.scope),
    trim(session?.club_id),trim(session?.active_club_role||session?.rol),
    session?.support_mode===true,trim(session?.support_entity_type),trim(session?.support_entity_id),trim(session?.support_entity_session_id),
    trim(session?.platform_level)
  ]);
}

// Generation detects A -> B -> A as well as a different role/account.
export function createContextClock(readKey){
  let key=readKey(),generation=0;
  function observe(){const next=readKey();if(next!==key){key=next;generation++;}return key;}
  return {
    snapshot(){return {key:observe(),generation};},
    invalidate(){observe();generation++;},
    current(ticket){return Boolean(ticket&&observe()===ticket.key&&generation===ticket.generation);},
    assert(ticket){if(!this.current(ticket))throw new Error('KOMBAX_CONTEXT_CHANGED');}
  };
}

// Capabilities are cached only for the authenticated context, with finite freshness.
// Refresh invalidates old promises; late results cannot populate another context.
export function createScopedReadCache(readScope,{ttlMs=15000,now=()=>Date.now()}={}){
  const values=new Map(),pending=new Map();
  const clock=createContextClock(readScope);
  let scopedKey=readScope();
  function sync(){
    const next=readScope();
    if(next!==scopedKey){scopedKey=next;values.clear();pending.clear();clock.invalidate();}
  }
  function invalidate(id=null){
    sync();
    if(id===null){values.clear();pending.clear();clock.invalidate();}
    else{values.delete(String(id));pending.delete(String(id));}
  }
  async function get(id,loader,{refresh=false}={}){
    sync();id=String(id??'');if(!id)return [];
    if(refresh)invalidate(id);
    const cached=values.get(id);
    if(cached&&now()-cached.at<ttlMs)return cached.value;
    if(pending.has(id))return pending.get(id);
    const token=clock.snapshot();
    let promise;
    promise=Promise.resolve().then(()=>{
      sync();clock.assert(token);
      if(pending.get(id)!==promise)throw new Error('KOMBAX_CONTEXT_CHANGED');
      return loader();
    }).then(value=>{
      sync();clock.assert(token);
      if(pending.get(id)!==promise)throw new Error('KOMBAX_CONTEXT_CHANGED');
      values.set(id,{value,at:now()});return value;
    }).finally(()=>{if(pending.get(id)===promise)pending.delete(id);});
    pending.set(id,promise);return promise;
  }
  return {get,invalidate};
}

export const accountContextChanged='kombax-account-context-changed';
