import {eligiblePushSession,nativePushStatus} from '../ui/mobile-push-offer.js';

export function createNativePushSync({session,bridge,register,now=Date.now}){
 const pending=new Map(),tokenQueue=new Map();
 let last=null;
 return async function sync(nativeToken){
   const current=session(),native=bridge();
   if(!eligiblePushSession(current)||nativePushStatus(native)!=='granted'){last=null;return false;}
   let token;try{token=String(typeof nativeToken==='string'?nativeToken:native?.getPushToken?.()||'').trim();}catch{return false;}
   if(!token||token.length>2048)return false;
   const key=JSON.stringify([current.id,current.club_id,token]);
   if(last?.key===key&&now()-last.at<600000)return true;
   if(last?.key!==key)last=null;
   if(pending.has(key))return pending.get(key);
   const request=(tokenQueue.get(token)||Promise.resolve()).then(async()=>{
     if(session()?.id!==current.id||session()?.club_id!==current.club_id||!eligiblePushSession(session())||nativePushStatus(bridge())!=='granted')return false;
     const ok=await register(current.club_id,token);
     if(ok===true&&session()?.id===current.id&&session()?.club_id===current.club_id)last={key,at:now()};
     return ok===true;
   }).catch(()=>false).finally(()=>{pending.delete(key);if(tokenQueue.get(token)===request)tokenQueue.delete(token);});
   pending.set(key,request);tokenQueue.set(token,request);return request;
 };
}
