// Supabase Realtime protocol 1.0: the socket is a notification, NOT a data API.
// Only the two-column, RLS-protected signal publication may be subscribed to.
const TABLE='kx_arena_refresh_signal';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noop=()=>{};
export function arenaRealtimeSubscribe({eventId,privateEvent=false,url,key,getToken=()=>null,current=()=>true,onRefresh=noop,Socket=globalThis.WebSocket,visible=()=>!globalThis.document?.hidden,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 if(!uuid.test(String(eventId))||!key||!Socket||!current())return {dispose:noop,wake:noop};
 let endpoint;try{endpoint=new URL(url);if(endpoint.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(endpoint.hostname)||endpoint.username||endpoint.password||endpoint.port)throw Error();endpoint.protocol='wss:';endpoint.pathname='/realtime/v1/websocket';endpoint.search='';endpoint.hash='';endpoint.searchParams.set('apikey',key);endpoint.searchParams.set('vsn','1.0.0');}catch{return {dispose:noop,wake:noop};}
 const scope=(privateEvent?'club:':'public:')+String(eventId).toLowerCase(),topic='realtime:kx-arena:'+scope,filter='scope=eq.'+scope;
 const bindings=['INSERT','UPDATE'].map(event=>({event,schema:'public',table:TABLE,filter}));
 let socket=null,retry=null,guard=null,heart=null,disposed=false,attempt=0,serial=0,ref=0,joinRef=null,heartbeatRef=null,ids=new Map(),token=null,lastRevision=null,debounce=null;
 const valid=()=>!disposed&&current();const canConnect=()=>valid()&&visible();const auth=()=>privateEvent?getToken():key;
 function cleanTimers(){[retry,guard,heart,debounce].forEach(t=>{if(t!=null)clearTimer(t)});retry=guard=heart=debounce=null;}
 function detach(){cleanTimers();++serial;ids.clear();joinRef=heartbeatRef=null;lastRevision=null;token=null;const old=socket;socket=null;if(old){old.onopen=old.onmessage=old.onerror=old.onclose=null;try{old.close()}catch{}}}
 function dispose(){if(disposed)return;disposed=true;detach();}
 function fail(){detach();if(!canConnect()){if(!valid())dispose();return;}retry=setTimer(connect,Math.min(30000,2000*2**Math.min(attempt++,4)));}
 function push(event,payload,channel=topic,id=String(++ref)){socket.send(JSON.stringify({topic:channel,event,payload,ref:id,join_ref:channel===topic?joinRef:null}));return id;}
 function pulse(){if(!canConnect()){detach();return;}if(auth()!==token||heartbeatRef){fail();return;}try{heartbeatRef=push('heartbeat',{},'phoenix');heart=setTimer(pulse,25000);}catch{fail();}}
 function refresh(){if(!canConnect()||debounce!==null)return;debounce=setTimer(()=>{debounce=null;if(canConnect())onRefresh();},120);}
 function connect(){retry=null;if(!canConnect()||socket)return;token=auth();if(!token){fail();return;}let local;try{local=new Socket(endpoint.toString());}catch{fail();return;}socket=local;const generation=++serial;
 const still=()=>generation===serial&&socket===local&&canConnect();// Allow realistic cold mobile/proxy handshakes; polling already runs independently.
 guard=setTimer(()=>{if(generation===serial)fail()},18000);
 local.onerror=local.onclose=()=>{if(generation===serial)fail()};
 local.onopen=()=>{if(generation!==serial||socket!==local)return;if(!still()||auth()!==token){fail();return;}try{joinRef=String(++ref);push('phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:bindings,private:false},access_token:token},topic,joinRef);}catch{fail();}};
 local.onmessage=e=>{if(!still()){if(generation===serial)detach();return;}if(auth()!==token){fail();return;}
 let m;try{if(typeof e.data!=='string'||e.data.length>16384)return;m=JSON.parse(e.data)}catch{return;}
 if(m.topic==='phoenix'&&m.event==='phx_reply'&&m.ref===heartbeatRef){if(m.payload?.status==='ok')heartbeatRef=null;else fail();return;}
 if(m.topic!==topic)return;
 if(m.event==='phx_error'||m.event==='phx_close'){fail();return;}
 if(m.event==='phx_reply'&&m.ref===joinRef&&!ids.size){const rows=m.payload?.response?.postgres_changes;if(m.payload?.status!=='ok'||!Array.isArray(rows)||rows.length!==2){fail();return;}
 for(const row of rows){if(!bindings.some(b=>b.event===row.event&&b.schema===row.schema&&b.table===row.table&&b.filter===row.filter)||!Number.isSafeInteger(row.id)||ids.has(row.id)){fail();return;}ids.set(row.id,row.event);}
 if(new Set(ids.values()).size!==2){fail();return;}clearTimer(guard);guard=null;attempt=0;heart=setTimer(pulse,25000);refresh();return;}
 if(m.event!=='postgres_changes'||!ids.size)return;const d=m.payload?.data,r=d?.record,received=m.payload?.ids;
 if(!Array.isArray(received)||received.length!==1||ids.get(received[0])!==d?.type||d.schema!=='public'||d.table!==TABLE||d.errors||r?.scope!==scope||!uuid.test(String(r?.revision))||Object.keys(r).some(k=>k!=='scope'&&k!=='revision'))return;
 if(r.revision===lastRevision)return;lastRevision=r.revision;refresh();
 };
 }
 function wake(){if(!valid()){dispose();return;}if(!visible()){detach();return;}if(socket&&auth()!==token)detach();if(!socket&&!retry)connect();}
 wake();return {dispose,wake};
}
