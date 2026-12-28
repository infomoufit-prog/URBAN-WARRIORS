const allowed={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const headers={'cache-control':'private, no-store, max-age=0','pragma':'no-cache','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"sandbox; default-src 'none'"};
function fail(status=403,extra={}){return new Response(JSON.stringify({error:'document_unavailable'}),{status,headers:{...headers,...extra,'content-type':'application/json'}});}
// Caller RPC always uses the verified caller's JWT; service never substitutes identity.
export function makeHandler({authorize,fetchPrivate,origins=['https://kombax.es','https://www.kombax.es']}){return async request=>{
 const origin=request.headers.get('origin'),cors=origin&&origins.includes(origin)?{'access-control-allow-origin':origin,'vary':'Origin','access-control-allow-headers':'authorization,content-type,apikey,x-client-info','access-control-allow-methods':'POST,OPTIONS'}:{};if(origin&&!origins.includes(origin))return fail();if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,...cors}});
 const deny=(status=403)=>fail(status,cors);if(request.method!=='POST')return deny(405);const token=request.headers.get('authorization');if(!token||!/^Bearer [^\s]+$/.test(token))return deny();
 try{const b=await request.json();if(!b||Object.keys(b).some(k=>!['grant','federation','revision'].includes(k))||!uuid.test(b.grant)||!uuid.test(b.federation)||!Number.isSafeInteger(b.revision)||b.revision<1)return deny(400);
 const args={p_grant:b.grant,p_fed:b.federation,p_revision:b.revision};const read=()=>authorize(token,args);
 const a=await read();if(a?.id!==b.grant||a.federation_id!==b.federation||a.revision!==b.revision||!uuid.test(a.club_id)||!uuid.test(a.document_id)||!allowed[a.mime]||a.path!==`${a.club_id}/${a.document_id}.${allowed[a.mime]}`||!Number.isSafeInteger(a.size)||a.size<1||a.size>10485760)return deny();
 const file=await fetchPrivate(a.path);if(file?.size!==a.size||file.type&&file.type!==a.mime)return deny();const bytes=new Uint8Array(await file.arrayBuffer());if(bytes.length!==a.size)return deny();
 const m=a.mime,magic=m==='application/pdf'?[37,80,68,70,45]:m==='image/jpeg'?[255,216,255]:m==='image/png'?[137,80,78,71,13,10,26,10]:[82,73,70,70];if(!magic.every((x,i)=>bytes[i]===x)||m==='image/webp'&&String.fromCharCode(...bytes.slice(8,12))!=='WEBP')return deny();
 // Recheck after fetching bytes, before sending response. Revocation cannot recall earlier copies.
 const again=await read();if(!again||['id','federation_id','revision','club_id','document_id','path','mime','size'].some(k=>again[k]!==a[k]))return deny();
 return new Response(bytes,{headers:{...headers,...cors,'content-type':m,'content-disposition':`attachment; filename="federation-document.${allowed[m]}"`}});
 }catch{return deny();}
};}
