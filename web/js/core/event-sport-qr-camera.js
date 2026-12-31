import {sportCameraQrToken} from './event-sport-control-model.js';
const MAX_SIDE=800,MAX_PIXELS=480000,SCAN_MS=220,DECODE_MS=1800,SESSION_MS=90000;
export function sportQrRasterSize(w,h){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<64||h<64)return null;
 const scale=Math.min(1,MAX_SIDE/Math.max(w,h),Math.sqrt(MAX_PIXELS/(w*h)));
 const width=Math.floor(w*scale),height=Math.floor(h*scale);
 return width>=64&&height>=64&&width<=MAX_SIDE&&height<=MAX_SIDE&&width*height<=MAX_PIXELS?{width,height}:null;
}
const pause=(p,ms)=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('decode_timeout')),ms);Promise.resolve(p).then(v=>{clearTimeout(timeout);resolve(v);},()=>{clearTimeout(timeout);reject(Error('decode_failed'));});});
const visible=()=>document.visibilityState==='visible';
export function createSportQrCamera({video,method,isCurrent,onState,onCandidate}){
 let active=false,stream=null,worker=null,canvas=null,context=null,scanTimer=0,deadline=0,pending=null,generation=0,native=null;
 const valid=()=>active&&isCurrent()&&navigator.onLine&&visible();
 function state(code){if(isCurrent())onState(code);}
 function stop(code='cameraStopped'){
  if(!active&&!stream&&!worker)return;
  active=false;generation++;clearTimeout(scanTimer);clearTimeout(deadline);
  if(pending){pending.reject(Error('stopped'));pending=null;}
  worker?.terminate();worker=null;native=null;
  stream?.getTracks().forEach(t=>t.stop());stream=null;
  video.pause();video.srcObject=null;video.hidden=true;
  if(canvas){canvas.width=1;canvas.height=1;canvas=null;context=null;}
  window.removeEventListener('offline',hidden);window.removeEventListener('pagehide',hidden);document.removeEventListener('visibilitychange',visibility);
  state(code);
 }
 const hidden=()=>stop('cameraStopped'),visibility=()=>{if(!visible())hidden();};
 function localWorker(){
  if(worker)return worker;
  const w=new Worker(new URL('./event-sport-qr-worker.js',import.meta.url),{name:'kx-sports-qr-local'});
  w.onerror=e=>{e.preventDefault();if(worker===w&&pending){const p=pending;pending=null;p.reject(Error('decoder_failed'));}};
  w.onmessage=e=>{if(worker!==w||!pending)return;const p=pending;pending=null;if(e.data?.ok!==true)p.reject(Error('decoder_failed'));else p.resolve(typeof e.data.result==='string'?[e.data.result]:[]);};
  worker=w;return w;
 }
 function decodeFrame(){
  const size=sportQrRasterSize(video.videoWidth,video.videoHeight);if(!size)return Promise.resolve([]);
  if(!canvas){canvas=document.createElement('canvas');context=canvas.getContext('2d',{alpha:false,willReadFrequently:true});}
  if(!context)throw Error('decoder_failed');
  if(canvas.width!==size.width||canvas.height!==size.height){canvas.width=size.width;canvas.height=size.height;}
  context.drawImage(video,0,0,size.width,size.height);
  const bytes=context.getImageData(0,0,size.width,size.height).data;
  context.clearRect(0,0,size.width,size.height);
  const w=localWorker();
  return new Promise((resolve,reject)=>{
   pending={resolve,reject};
   try{w.postMessage({pixels:bytes.buffer,width:size.width,height:size.height,method},[bytes.buffer]);}catch{pending=null;bytes.fill(0);reject(Error('decoder_failed'));}
  });
 }
 async function scan(g){
  if(g!==generation)return;if(!valid()){stop();return;}
  let detected=[];
  try{
   if(native){
    try{const values=await pause(native.detect(video),DECODE_MS);detected=Array.isArray(values)?values.map(v=>v.rawValue):[];}
    catch{if(g!==generation||!valid())return;native=null;detected=await pause(decodeFrame(),DECODE_MS);}
   }else detected=await pause(decodeFrame(),DECODE_MS);
  }catch{if(g===generation&&active)stop('cameraUnavailable');return;}
  if(g!==generation||!valid()){if(g===generation)stop();return;}
  const tokens=[...new Set(detected.map(raw=>sportCameraQrToken(method,raw)).filter(Boolean))];
  if(tokens.length===1){const candidate=tokens[0];stop('cameraRead');if(isCurrent()&&navigator.onLine&&visible())onCandidate(candidate);return;}
  if(tokens.length>1)state('cameraMultiple');
  scanTimer=setTimeout(()=>void scan(g),SCAN_MS);
 }
 async function start(){
  if(active||!isCurrent()||!navigator.onLine||!visible())return;
  if(!globalThis.isSecureContext||!navigator.mediaDevices?.getUserMedia||!['sport_id','club_card','event_ticket','federation_card','interclub_pass'].includes(method)){state('cameraUnavailable');return;}
  try{const policy=document.permissionsPolicy||document.featurePolicy;if(policy?.allowsFeature&&policy.allowsFeature('camera')===false){state('cameraDenied');return;}}catch{}
  active=true;const g=++generation;state('cameraOpening');
  window.addEventListener('offline',hidden);window.addEventListener('pagehide',hidden);document.addEventListener('visibilitychange',visibility);
  deadline=setTimeout(()=>{if(g===generation&&active)stop('cameraTimeout');},SESSION_MS);
  try{
   const acquired=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280,max:1920},height:{ideal:720,max:1080}},audio:false});
   if(g!==generation||!valid()){acquired.getTracks().forEach(t=>t.stop());if(g===generation)stop();return;}
   stream=acquired;for(const track of stream.getVideoTracks())track.addEventListener('ended',()=>{if(g===generation&&active)stop('cameraUnavailable');},{once:true});
   video.srcObject=stream;video.hidden=false;await video.play();
   if(g!==generation||!valid()){if(g===generation)stop();return;}
   if(globalThis.BarcodeDetector)try{const formats=await pause(BarcodeDetector.getSupportedFormats?.()||['qr_code'],DECODE_MS);if(formats.includes('qr_code'))native=new BarcodeDetector({formats:['qr_code']});}catch{native=null;}
   if(g!==generation||!valid()){if(g===generation)stop();return;}
   state('cameraActive');void scan(g);
  }catch(error){if(g===generation&&active)stop(error?.name==='NotAllowedError'||error?.name==='SecurityError'?'cameraDenied':'cameraUnavailable');}
 }
 return {start,stop,get running(){return active;}};
}
