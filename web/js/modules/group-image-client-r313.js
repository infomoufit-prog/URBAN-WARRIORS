// R313: separate, opt-in private image UI. No upload or signed URL is exposed to the browser.
const idRe=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const supported=new Set(['image/jpeg','image/png','image/webp']);
const endpoint='/.netlify/functions/kx-group-images-r313';
export function createGroupImageView({root,session,enabled,live,token,onUploaded,label=k=>k,fetcher=fetch}){
 let generation=0,controller=null,urls=[],form=null,inFlight=false;
 const active=()=>enabled===true&&live()&&['http:','https:'].includes(location.protocol)&&location.hostname!=='appassets.androidplatform.net';
 function clear(){generation++;controller?.abort();controller=null;for(const url of urls)URL.revokeObjectURL(url);urls=[];root.querySelectorAll('[data-kx-group-private-image]').forEach(n=>n.remove());form?.remove();form=null;}
 const busy=()=>inFlight||Boolean(form?.querySelector('input')?.files?.length);
 async function request(room,op,extra=[],body=null,signal){
  if(!active()||!idRe.test(session.club_id)||!idRe.test(room.id))throw Error('IMAGE_UNAVAILABLE');
  const accessToken=await token();if(!accessToken||!active()||signal?.aborted)throw Error('IMAGE_UNAVAILABLE');
  const query=new URLSearchParams([['club',session.club_id],['kind',room.restricted?'private':'base'],['room',room.id],['action',op],...extra]);
  const res=await fetcher(endpoint+'?'+query,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+accessToken,...(body?{'Content-Type':body.type}:{})},...(body?{body}:{}),signal,cache:'no-store',credentials:'omit',redirect:'error'});
  if(!res.ok)throw Error('IMAGE_UNAVAILABLE');return res;
 }
 async function refresh(room,messages){
  clear();if(!active()||!room)return;
  const g=generation,c=new AbortController();controller=c;
  const valid=()=>active()&&g===generation&&!c.signal.aborted;
  try{
   const ids=messages.map(m=>m.id).filter(id=>idRe.test(id)).slice(0,60);
   const rows=await(await request(room,'list',ids.map(id=>['message',id]),null,c.signal)).json();if(!valid()||!Array.isArray(rows))return;
   if(room.can_post){
    const group=root.querySelector('.kx-live-thread');if(group){
      form=document.createElement('form');form.className='row-actions';form.dataset.groupImageForm='';
      const fieldLabel=document.createElement('label');fieldLabel.textContent=label('imageLabel');const file=document.createElement('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';file.required=true;fieldLabel.append(file);
      const send=document.createElement('button');send.type='submit';send.className='btn btn-primary';send.textContent=label('imageSend');const status=document.createElement('span');status.setAttribute('role','status');form.append(fieldLabel,send,status);group.append(form);
      let requestId=null;file.onchange=()=>{requestId=crypto.randomUUID();status.textContent='';};
      form.onsubmit=async e=>{e.preventDefault();e.stopPropagation();if(inFlight||!valid())return;const item=file.files?.[0];if(!item||!supported.has(item.type)||item.size<=0||item.size>2097152){status.textContent=label('imageInvalid');return;}requestId??=crypto.randomUUID();inFlight=true;send.disabled=true;file.disabled=true;
        try{await request(room,'upload',[['request',requestId]],item,c.signal);if(valid()){file.value='';requestId=null;status.textContent=label('imageSent');await onUploaded(room.id);}}
        catch{if(valid())status.textContent=label('imageRetry');}finally{inFlight=false;if(valid()){send.disabled=false;file.disabled=false;}}
      };
    }
   }
   for(const row of rows){if(!valid()||!idRe.test(row.id)||!ids.includes(row.messageId))continue;
    const host=[...root.querySelectorAll('[data-group-message-id]')].find(x=>x.dataset.groupMessageId===row.messageId);if(!host)continue;
    try{const response=await request(room,'download',[['id',row.id]],null,c.signal);if(response.headers.get('Content-Type')!=='image/webp')continue;const blob=await response.blob();if(!valid()||!host.isConnected||blob.size>2097152)continue;
     const src=URL.createObjectURL(blob);urls.push(src);const img=document.createElement('img');img.dataset.kxGroupPrivateImage='';img.alt=label('imageAlt');img.style.maxWidth='100%';img.style.maxHeight='420px';img.src=src;host.append(img);
    }catch{if(!valid())return;}
   }
  }catch{if(valid())clear();}
 }
 return {refresh,clear,busy,uploading:()=>inFlight};
}


