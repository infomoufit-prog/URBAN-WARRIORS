// Fixed local PDF.js distribution (v6.5.438, Apache-2.0); never passes URLs to the parser.
const vendor=new URL('../../assets/vendor/pdfjs-6.5.438/',import.meta.url);
export const PDF_TEXT_LIMITS=Object.freeze({bytes:10*1024*1024,pages:20,chars:40000,timeout:15000});
export async function extractEntityPdfText(blob,{signal}={}){
 const limits=PDF_TEXT_LIMITS;
 if(!(blob instanceof Blob)||blob.type!=='application/pdf'||!blob.size||blob.size>limits.bytes)throw Error('KX_PDF_SIZE_OR_FORMAT');
 const data=new Uint8Array(await blob.arrayBuffer());
 if(new TextDecoder().decode(data.subarray(0,5))!=='%PDF-')throw Error('KX_PDF_SIZE_OR_FORMAT');
 if(signal?.aborted)throw Error('KX_PDF_ABORTED');
 const parser=await import(new URL('pdf.min.mjs',vendor).href);
 if(signal?.aborted)throw Error('KX_PDF_ABORTED');
 // Explicit dedicated same-origin module worker: no fake-worker or blob fallback.
 const port=new Worker(new URL('pdf.worker.min.mjs',vendor),{type:'module'});
 let worker,task,timer,abort;
 try{
  worker=parser.PDFWorker.create({port});
  const stop=new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(Error('KX_PDF_TIMEOUT')),limits.timeout);
   abort=()=>reject(Error('KX_PDF_ABORTED'));signal?.addEventListener('abort',abort,{once:true});
   port.addEventListener('error',()=>reject(Error('KX_PDF_WORKER')),{once:true});
  });
  const read=async()=>{
   task=parser.getDocument({data,worker,isEvalSupported:false,useWasm:false,enableXfa:false,useWorkerFetch:false,useSystemFonts:false,disableFontFace:true,disableRange:true,disableStream:true,disableAutoFetch:true,stopAtErrors:true,verbosity:0});
   const pdf=await task.promise;
   if(pdf.numPages<1||pdf.numPages>limits.pages)throw Error('KX_PDF_PAGE_LIMIT');
   const pages=[];let size=0,empty=0;
   for(let n=1;n<=pdf.numPages;n++){
    if(signal?.aborted)throw Error('KX_PDF_ABORTED');
    const page=await pdf.getPage(n);const content=await page.getTextContent({includeMarkedContent:false});
    const text=content.items.map(x=>typeof x.str==='string'?x.str+(x.hasEOL?'\n':' '):'').join('').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').trim();
    size+=text.length+1;if(size>limits.chars)throw Error('KX_PDF_TEXT_LIMIT');if(!text)empty++;
    pages.push(text);page.cleanup();
   }
   const text=pages.filter(Boolean).join('\n').trim();
   if(!text)throw Error('KX_PDF_NO_SELECTABLE_TEXT');
   return {text,pages:pdf.numPages,emptyPages:empty,parserVersion:'6.5.438'};
  };
  return await Promise.race([read(),stop]);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);try{const stopped=task?.destroy();stopped?.catch(()=>{});}catch{}try{worker?.destroy();}catch{}port.terminate();}
}
