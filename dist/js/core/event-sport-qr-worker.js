/* Classic same-origin worker. Never logs images, pixels, decoded QR, or exceptions. */
/* global importScripts, self */
importScripts(new URL('../../assets/vendor/jsqr-1.4.0/jsQR.js',self.location.href).href);
const valid=(method,text)=>typeof text==='string'&&text.length<=160&&(
 method==='interclub_pass'?/^KXIC1:[a-f0-9]{64}$/.test(text):
 method==='event_ticket'?/^KX(?:EVT|FREE):[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text):
 method==='club_card'?/^[0-9a-f]{64}$/.test(text):
 method==='federation_card'?/^https:\/\/kombax\.es\/federation-card\.html#[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text):
 method==='sport_id'&&/^https:\/\/kombax\.es\/sport-id\.html#[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(text)
);
self.onmessage=({data})=>{
 try{
  const {pixels,width,height,method}=data||{};
  if(!(pixels instanceof ArrayBuffer)||!Number.isInteger(width)||!Number.isInteger(height)||width<64||height<64||width>800||height>800||width*height>480000||pixels.byteLength!==width*height*4||!['sport_id','club_card','event_ticket','federation_card','interclub_pass'].includes(method)){self.postMessage({ok:false});return;}
  const bytes=new Uint8ClampedArray(pixels);
  let result;
  try {const decoded=self.jsQR(bytes,width,height,{inversionAttempts:'attemptBoth'});result=valid(method,decoded?.data)?decoded.data:null;}
  finally {bytes.fill(0);}
  self.postMessage({ok:true,result});
 }catch{self.postMessage({ok:false});}
};
