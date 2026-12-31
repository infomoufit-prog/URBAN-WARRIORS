import {backend,client} from './backend.js';
import {interclubUuid} from './interclub-rpc-20249.js';
const accept=new Set(['image/png','image/jpeg','image/webp']);const max=5242880;
function matchPrivate(path,club,event){return typeof path==='string'&&path.startsWith(club+'/'+event+'/')&&path.split('/').length===3&&interclubUuid(path.split('/')[2])}
function matchPublic(path){return typeof path==='string'&&/^[0-9a-f-]{36}\/events\/[0-9a-f-]{36}\/cartel-[0-9]+-[0-9a-zA-Z-]+\.(jpg|png|webp)$/.test(path)}
export async function interclubPrintArtwork({club,event,includeCover=false,files=[]},assertCurrent){
 assertCurrent();if(!interclubUuid(club)||!interclubUuid(event)||files.length>3||files.some(f=>!accept.has(f.type)||f.size<1||f.size>max))throw Error('INTERCLUB_ARTWORK_INVALID');
 const art={logos:[],cover:null,close(){this.cover?.close();for(const x of this.logos)x.close();this.cover=null;this.logos=[];}};
 const decode=async blob=>{if(!accept.has(blob.type)||blob.size<1||blob.size>max)throw Error('INTERCLUB_ARTWORK_INVALID');const image=await createImageBitmap(blob);if(image.width<1||image.height<1||image.width*image.height>16000000){image.close();throw Error('INTERCLUB_ARTWORK_INVALID')}return image;};
 try{for(const f of files){art.logos.push(await decode(f));assertCurrent()};
 if(includeCover){const rows=await backend.globalReadRpc('app_kx_club_event_cover_list_20235',{p_club:club,p_events:[event]});assertCurrent();const row=rows?.find(r=>r.event_id===event);if(!row?.can_manage)throw Error('INTERCLUB_ARTWORK_DENIED');let href,bucket,path;
 if(matchPrivate(row.private_path,club,event)){bucket='kx-club-event-covers';path=row.private_path;href=await backend.signedUrl(bucket,path,60)}
 else if(matchPublic(row.linked_path)){bucket='kombax-public-media';path=row.linked_path;href=backend.publicUrl(bucket,path)}else throw Error('INTERCLUB_ARTWORK_MISSING');
 assertCurrent();const u=new URL(href),expected=new URL(client.url),kind=bucket==='kx-club-event-covers'?'sign':'public';if(u.origin!==expected.origin||u.username||u.password||decodeURIComponent(u.pathname)!=='/storage/v1/object/'+kind+'/'+bucket+'/'+path)throw Error('INTERCLUB_ARTWORK_DENIED');
 const response=await fetch(u,{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(10000)});assertCurrent();if(!response.ok||Number(response.headers.get('content-length'))>max)throw Error('INTERCLUB_ARTWORK_INVALID');const blob=await response.blob();assertCurrent();art.cover=await decode(blob);assertCurrent();
 const verify=await backend.globalReadRpc('app_kx_club_event_cover_list_20235',{p_club:club,p_events:[event]});assertCurrent();const after=verify?.find(r=>r.event_id===event);if(!after?.can_manage||(bucket==='kx-club-event-covers'?after.private_path:after.linked_path)!==path)throw Error('INTERCLUB_ARTWORK_CHANGED');
 }
 return art;
 }catch(error){art.close();throw error;}
}
