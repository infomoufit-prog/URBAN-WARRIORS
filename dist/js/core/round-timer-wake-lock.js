// Screen Wake Lock is opportunistic, local and never a background-alarm guarantee.
// One live sentinel per dialog; stale asynchronous grants are always released.
export function createTimerWakeLock({request=null,visible=true,onStatus=()=>{}}={}){
 let enabled=false,running=false,shown=Boolean(visible),disposed=false,sentinel=null,pending=false,generation=0,status='';
 const supported=typeof request==='function';
 const report=next=>{if(status!==next){status=next;onStatus(next);}};
 const releaseLock=lock=>{if(lock&&!lock.released)try{void Promise.resolve(lock.release()).catch(()=>{});}catch{}};
 const release=()=>{generation++;pending=false;const lock=sentinel;sentinel=null;releaseLock(lock);};
 const eligible=()=>!disposed&&supported&&enabled&&running&&shown;
 function reconcile(){
  if(!eligible()){release();report(!supported?'unsupported':!enabled?'off':!running?'ready':'hidden');return;}
  if(sentinel&&!sentinel.released){report('active');return;}
  if(pending)return;
  const token=++generation;pending=true;report('requesting');
  let result;try{result=request();}catch{pending=false;report('unavailable');return;}
  Promise.resolve(result).then(lock=>{
   if(token!==generation||!eligible()){releaseLock(lock);return;}
   pending=false;
   if(!lock||lock.released){report('unavailable');return;}
   sentinel=lock;report('active');
   lock.addEventListener?.('release',()=>{if(sentinel!==lock||token!==generation)return;sentinel=null;report(shown?'unavailable':'hidden');},{once:true});
  },()=>{if(token===generation){pending=false;report('unavailable');}});
 }
 // Requests occur on a user toggle/start/reopen or a visibility return, never on a polling loop.
 report(supported?'off':'unsupported');
 return {
  setEnabled(value){const next=Boolean(value);if(disposed||next===enabled)return;enabled=next;reconcile();},
  setRunning(value){const next=Boolean(value);if(disposed||next===running)return;running=next;reconcile();},
  setVisible(value){const next=Boolean(value);if(disposed||next===shown)return;shown=next;reconcile();},
  dispose(){if(disposed)return;disposed=true;release();},
  status:()=>status
 };
}
