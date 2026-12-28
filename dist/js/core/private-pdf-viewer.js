// Private PDFs are rendered as pixels by the pinned same-origin PDF.js worker.
// No native browser PDF plug-in, iframe, external viewer, or public file URL.
const vendor=new URL('../../assets/vendor/pdfjs-6.5.438/',import.meta.url);
const MAX_BYTES=25*1024*1024,MAX_PIXELS=2500000;
function element(tag,text,cls){const node=document.createElement(tag);if(text)node.textContent=text;if(cls)node.className=cls;return node;}
export function mountPrivatePdfViewer(host,blob,{filename='kombax.pdf',valid=()=>true,L=s=>s,downloadEnabled=true,externalDownloadEnabled=false,onPageRendered=()=>{}}={}){
 const area=element('section',null,'kx-private-pdf-viewer');
 const actions=element('div',null,'row-actions'),download=element('a',L('Descargar PDF'),'btn btn-primary');
 const prev=element('button',L('Anterior'),'btn btn-ghost'),next=element('button',L('Siguiente'),'btn btn-ghost');
 const status=element('p',L('Cargando vista PDF…'));status.setAttribute('role','status');
 const counter=element('span');counter.setAttribute('aria-live','polite');
 const canvas=element('canvas');canvas.style.cssText='width:100%;height:auto;max-width:760px;margin:12px auto;background:#fff';canvas.hidden=true;
 prev.type=next.type='button';prev.disabled=next.disabled=true;
 download.download=String(filename).replace(/[^a-zA-Z0-9._-]/g,'_').slice(0,100).replace(/\.pdf$/i,'')+'.pdf';
 download.hidden=true;if(!downloadEnabled)download.style.setProperty('display','none','important');actions.append(download,prev,counter,next);area.append(actions,status,canvas);host.append(area);
 let closed=false,url,port,worker,task,pdf,renderTask,timer,number=1,painting=false;
 let failed=false;const active=()=>!closed&&host.isConnected&&valid();
 const release=()=>{clearTimeout(timer);try{renderTask?.cancel()}catch{}try{task?.destroy()?.catch(()=>{})}catch{}try{worker?.destroy()}catch{}port?.terminate();};
 const dispose=()=>{if(closed)return;closed=true;release();if(url)URL.revokeObjectURL(url);canvas.width=canvas.height=0;area.remove();};
 function fail(){if(!active()||failed)return;failed=true;release();canvas.hidden=true;canvas.width=canvas.height=0;prev.disabled=next.disabled=true;status.textContent=L(downloadEnabled||externalDownloadEnabled?'No se puede mostrar la vista previa. Descarga el PDF para abrirlo.':'No se puede mostrar la vista previa.');}
 async function paint(n){
  if(!active()||failed||!pdf||painting)return;painting=true;prev.disabled=next.disabled=true;
  let page;try{page=await pdf.getPage(n);if(!active()||failed)return;
   const base=page.getViewport({scale:1}),target=Math.min(Math.max(host.clientWidth||760,320)*Math.min(devicePixelRatio||1,2),1400);
   const scale=Math.min(target/base.width,Math.sqrt(MAX_PIXELS/(base.width*base.height)));
   if(!Number.isFinite(scale)||scale<=0)throw Error('KX_PDF_VIEWPORT');
   const viewport=page.getViewport({scale});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   renderTask=page.render({canvas,canvasContext:canvas.getContext('2d',{alpha:false}),viewport,annotationMode:0});
   await renderTask.promise;if(!active()||failed)return;
   number=n;canvas.hidden=false;counter.textContent=number+' / '+pdf.numPages;status.textContent='';
   prev.disabled=number<=1;next.disabled=number>=pdf.numPages;try{onPageRendered(number,pdf.numPages);}catch{}
  }catch{fail()}finally{painting=false;page?.cleanup();}
 }
 prev.onclick=()=>paint(number-1);next.onclick=()=>paint(number+1);
 download.addEventListener('click',e=>{if(!active()){e.preventDefault();dispose();}});
 (async()=>{try{
  if(!(blob instanceof Blob)||blob.size<5||blob.size>MAX_BYTES||await blob.slice(0,5).text()!=='%PDF-')throw Error('KX_PDF_INVALID');
  if(!active())return;if(downloadEnabled){url=URL.createObjectURL(new Blob([blob],{type:'application/pdf'}));download.href=url;download.hidden=false;}
  timer=setTimeout(()=>fail(),20000);
  const parser=await import(new URL('pdf.min.mjs',vendor).href);if(!active()||failed)return;
  port=new Worker(new URL('pdf.worker.min.mjs',vendor),{type:'module'});port.addEventListener('error',fail,{once:true});
  worker=parser.PDFWorker.create({port});
  task=parser.getDocument({data:new Uint8Array(await blob.arrayBuffer()),worker,isEvalSupported:false,useWasm:false,enableXfa:false,useWorkerFetch:false,useSystemFonts:true,disableFontFace:true,disableRange:true,disableStream:true,disableAutoFetch:true,stopAtErrors:true,verbosity:0});
  pdf=await task.promise;if(!active()||failed)return;if(pdf.numPages<1||pdf.numPages>1000)throw Error('KX_PDF_PAGE_LIMIT');
  await paint(1);clearTimeout(timer);
 }catch{fail()}})();
 return dispose;
}

// A club receipt is printed from its generated A5 PDF pages, never from a
// separate responsive HTML mock-up. Open the window synchronously on the
// user's click, then render the exact approved bytes with the same local worker.
export function printPrivateClubReceipt(popup,blob,options={}){return printPrivatePages(popup,blob,options,false);}
export function printPrivateA4Report(popup,blob,options={}){return printPrivatePages(popup,blob,options,true);}
async function printPrivatePages(popup,blob,{valid=()=>true,title='KOMBAX'}={},a4=false){
 const safe=()=>{if(!popup||popup.closed||!valid())throw Error('KX_PRINT_CONTEXT');};
 let port,worker,task,renderTask;
 try{
  safe();if(!(blob instanceof Blob)||blob.size<5||blob.size>MAX_BYTES||await blob.slice(0,5).text()!=='%PDF-')throw Error('KX_PDF_INVALID');
  const parser=await import(new URL('pdf.min.mjs',vendor).href);safe();
  port=new Worker(new URL('pdf.worker.min.mjs',vendor),{type:'module'});
  worker=parser.PDFWorker.create({port});
  task=parser.getDocument({data:new Uint8Array(await blob.arrayBuffer()),worker,isEvalSupported:false,useWasm:false,enableXfa:false,useWorkerFetch:false,useSystemFonts:true,disableFontFace:true,disableRange:true,disableStream:true,disableAutoFetch:true,stopAtErrors:true,verbosity:0});
  const pdf=await task.promise;safe();if(pdf.numPages<1||pdf.numPages>30)throw Error('KX_PRINT_PAGE_LIMIT');
  const doc=popup.document;doc.title=title;doc.head.replaceChildren();doc.body.replaceChildren();
  const style=doc.createElement('style');style.textContent='@page{size:'+(a4?'A4 portrait':'A5 landscape')+';margin:0}html,body{margin:0;padding:0;background:#fff}section{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:209.8mm;height:'+(a4?'296.8':'147.8')+'mm;margin:0 auto;break-after:page;page-break-after:always;overflow:hidden}section:last-child{break-after:auto;page-break-after:auto}img{display:block;width:100%;height:100%;object-fit:contain} @media screen{body{background:#e8ebee}section{max-width:100%;height:auto;aspect-ratio:210/'+(a4?'297':'148')+';margin:12px auto}}';
  doc.head.append(style);
  for(let n=1;n<=pdf.numPages;n++){
   const page=await pdf.getPage(n);safe();const base=page.getViewport({scale:1});
   // Reject anything except actual A5-landscape receipt pages; no cropping,
   // scaling of A4 invoices, or misclassified documents.
   if(Math.abs(base.width-595.28)>1||Math.abs(base.height-(a4?841.89:419.53))>1)throw Error('KX_PRINT_RECEIPT_SIZE');
   const scale=Math.min(2.5,Math.sqrt(MAX_PIXELS/(base.width*base.height)));
   const viewport=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
   try{
    renderTask=page.render({canvas,canvasContext:canvas.getContext('2d',{alpha:false}),viewport,annotationMode:0});
    await renderTask.promise;safe();
    const sheet=doc.createElement('section'),img=doc.createElement('img');img.alt='';img.src=canvas.toDataURL('image/png');sheet.append(img);doc.body.append(sheet);await img.decode();safe();
   }finally{canvas.width=canvas.height=0;page.cleanup();}
  }
  safe();popup.addEventListener('afterprint',()=>{try{popup.close()}catch{}},{once:true});popup.focus();popup.print();
 }catch(error){try{popup?.close()}catch{}throw error}
 finally{try{renderTask?.cancel()}catch{}try{await task?.destroy()}catch{}try{worker?.destroy()}catch{}port?.terminate();}
}
