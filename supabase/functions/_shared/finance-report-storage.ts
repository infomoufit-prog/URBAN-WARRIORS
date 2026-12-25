// Unique per-attempt paths allow the row-locked attachment RPC to choose a
// winner without either concurrent request replacing the other's PDF bytes.
export async function publishFinanceReport({service,payload,bytes,sha,year,requestId}:{service:any,payload:any,bytes:Uint8Array,sha:string,year:string,requestId:string}){
 const path=`${payload.club_id}/${year}/${requestId}/${payload.identificador}.pdf`;
 const storage=service.storage.from('finance-reports');
 const {error:uploadError}=await storage.upload(path,bytes,{contentType:'application/pdf',upsert:false,cacheControl:'private, max-age=0'});
 if(uploadError)throw uploadError;
 // The RPC locks the report and preserves the first attachment. Never delete
 // on an uncertain RPC/network result; the attachment might have succeeded.
 const {data:attachment,error:attachError}=await service.rpc('app_finance_v2_report_file_attach_v145',{p_report_id:payload.id,p_path:path,p_bytes:bytes.byteLength,p_sha256:sha});
 if(attachError)throw attachError;
 const winner=attachment?.archivo_path;
 if(attachment?.ok!==true||attachment.report_id!==payload.id||typeof winner!=='string'||!winner.startsWith(`${payload.club_id}/`)||!winner.endsWith(`/${payload.identificador}.pdf`))throw Error('FINANCE_REPORT_ATTACHMENT_UNVERIFIED');
 if(winner!==path){
   // A definite, scoped result says another attachment won. Only remove our
   // own fresh object; never the winner or a path received from the caller.
   try{const {error}=await storage.remove([path]);if(error)console.warn('Unattached finance PDF cleanup requires retry',requestId);}catch{console.warn('Unattached finance PDF cleanup requires retry',requestId);}
   return {existing:true,archivo_path:winner};
 }
 return {existing:false,archivo_path:path,archivo_bytes:bytes.byteLength,archivo_sha256:sha};
}
