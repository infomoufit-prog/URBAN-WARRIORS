const MAX=6291456,LIMIT=MAX+32768,PHOTO=2097152;
const IMG=['image/jpeg','image/png','image/webp'],VID=['video/mp4','video/webm'];
const types=new Set([...IMG,...VID]);
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const valid=x=>typeof x==='string'&&uuid.test(x);
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const denied=(status=404)=>new Response(null,{status,headers});
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const hash=async b=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',b)));
const mediaId=h=>h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32);
export async function boundedBody(body,max){
 if(!body)throw Error('BODY_MISSING');
 const rd=body.getReader(),out=new Uint8Array(max);let n=0;
 try{for(;;){const {done,value}=await rd.read();if(done)break;if(n+value.length>max){await rd.cancel();throw Error('BODY_LIMIT');}out.set(value,n);n+=value.length;}}finally{rd.releaseLock();}
 return out.slice(0,n);
}
const magic=(b,m)=>{
 const txt=(a,n)=>String.fromCharCode(...b.slice(a,a+n));
 return m==='image/jpeg'?b.length>=4&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217:
 m==='image/png'?b.length>=33&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)&&txt(12,4)==='IHDR':
 m==='image/webp'?b.length>=20&&txt(0,4)==='RIFF'&&txt(8,4)==='WEBP'&&new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(4,true)===b.length-8:
 m==='video/mp4'?b.length>=16&&txt(4,4)==='ftyp':
 m==='video/webm'?b.length>=8&&[26,69,223,163].every((v,i)=>b[i]===v):false;
};
export function createEventMediaTransport({enabled,eventAllowed,auth,scope,storage,codec,corsOrigin,multipartLimit=LIMIT,maxVideoBytes=MAX,reservationRequired=false}){
 const wrap=(response,origin)=>{if(origin&&origin===corsOrigin){response.headers.set('Access-Control-Allow-Origin',origin);response.headers.set('Vary','Origin');}return response;};
 async function run(req){
  if(!enabled)return denied();
  const origin=req.headers.get('origin');
  if(origin&&origin!==corsOrigin)return denied();
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Headers':'authorization, apikey, content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}});
  const authHeader=req.headers.get('authorization')||'';
  if(!/^Bearer [A-Za-z0-9._-]{16,8192}$/.test(authHeader))return denied();
  const a=await auth(authHeader);
  if(!valid(a))return denied();
  if(req.method==='POST'){
   if(!codec)return denied(503);
   const ct=req.headers.get('content-type')||'';
   if(!/^multipart\/form-data;\s*boundary=/i.test(ct)||ct.length>180)return denied(415);
   const announced=req.headers.get('content-length');
   if(announced!==null&&(!/^\d+$/.test(announced)||Number(announced)>multipartLimit))return denied(413);
   let data;
   try{const b=await boundedBody(req.body,multipartLimit);data=await new Response(b,{headers:{'Content-Type':ct}}).formData();}catch(e){return denied(e?.message==='BODY_LIMIT'?413:400);}
   for(const name of data.keys())if(!['eventId','room','requestId','file'].includes(name)||data.getAll(name).length!==1)return denied(400);
   const e=data.get('eventId'),r=data.get('room'),q=data.get('requestId'),f=data.get('file');
   if(!valid(e)||!valid(r)||!valid(q)||!f||typeof f==='string'||!eventAllowed(e))return denied();
   if(!await scope({e,r,a,op:'mayUpload'}))return denied();
   if(!types.has(f.type))return denied(415);
   if(f.size<1||f.size>(IMG.includes(f.type)?PHOTO:maxVideoBytes))return denied(413);
   const raw=new Uint8Array(await f.arrayBuffer());
   if(!magic(raw,f.type))return denied(415);
   let out;
   try{out=await codec(raw,f.type,{maxWidth:4096,maxHeight:4096,maxPixels:8000000,maxVideoSeconds:15});}catch{return denied(415);}
   const {bytes,mime,width,height,seconds,frames}=out||{};
   if(!(bytes instanceof Uint8Array)||!types.has(mime)||!bytes.length||bytes.length>(IMG.includes(mime)?PHOTO:maxVideoBytes)||!magic(bytes,mime)
   ||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096||width*height>8000000
   ||(IMG.includes(mime)?frames!==1:!Number.isFinite(seconds)||seconds<=0||seconds>15)
   ||IMG.includes(f.type)!==IMG.includes(mime))return denied(415);
   const id=mediaId(await hash(new TextEncoder().encode([e,r,a,q].join(':'))));
   const key=e+'/'+r+'/'+id; const h=reservationRequired?await hash(bytes):null; if(reservationRequired&&!await scope({e,r,a,op:'reserve',i:id,q,m:mime,n:bytes.length,h}))return denied();
   if(!await storage.putIfAbsent(key,bytes,mime))return denied(409);
   if(!await scope({e,r,a,op:reservationRequired?'finalize':'commit',i:id,q,m:mime,n:bytes.length,h}))return denied();
   return Response.json({id,mime},{headers});
  }
  if(req.method==='GET'){
   const q=new URL(req.url).searchParams,e=q.get('eventId'),r=q.get('room'),id=q.get('id');
   if(![e,r,id].every(valid)||!eventAllowed(e)||!await scope({e,r,a,op:'read',i:id}))return denied();
   const obj=await storage.read(e+'/'+r+'/'+id);
   if(!obj||!types.has(obj.mime)||!(obj.bytes instanceof Uint8Array)||obj.bytes.length>(IMG.includes(obj.mime)?PHOTO:maxVideoBytes)||!magic(obj.bytes,obj.mime))return denied();
   if(!await scope({e,r,a,op:'read',i:id}))return denied();
   return new Response(obj.bytes,{headers:{...headers,'Content-Type':obj.mime}});
  }
  return denied(405);
 }
 return async req=>{const origin=req.headers.get('origin');try{return wrap(await run(req),origin);}catch{return wrap(denied(),origin);}};
}

