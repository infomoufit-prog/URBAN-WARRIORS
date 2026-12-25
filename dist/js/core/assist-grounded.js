// Deterministic tools: never pass archive contents or finance figures to an AI provider.
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export {assistCategoryIds as DOC_CATEGORIES} from '../i18n/assist-grounded-copy.js';
import {assistCategoryIds as DOC_CATEGORIES} from '../i18n/assist-grounded-copy.js';
const normalized=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function assistReadIntent(value){
 const t=normalized(value);
 const doc=/factura|documento|subvencion|justificante|ficha federativa|datos fiscales|archivo|gastos|invoice|document|grant checklist|receipt|tax data|facture|depense|subvention|fattur|documenti|contributi|fatura|despesa|subsidio|rechnung|dokument|ausgaben|forderung|resibo|dokumento|gastos|เอกสาร|ใบแจ้งหนี้|เงินอุดหนุน|ค่าใช้จ่าย/;
 const ident=/identidad|identities|identity|permisos?|permissions?|role|workspace|identite|autorisation|identita|permessi|identidade|permissao|identitat|berechtigung|rolle|pagkakakilanlan|permiso|ตัวตน|สิทธิ์|บทบาท/;
 const mutate=/\b(eliminar|borrar|archivar|restaurar|crear|enviar|publicar|cobrar|transferir|modificar|editar|invitar|pagar|delete|remove|archive|restore|create|send|publish|charge|transfer|modify|edit|invite|pay|supprimer|effacer|archiver|restaurer|creer|envoyer|publier|payer|modifier|inviare|eliminare|creare|pagare|modificare|apagar|criar|enviar|publicar|pagar|loeschen|loschen|erstellen|senden|zahlen|andern|burahin|gumawa|ipadala|magbayad)\b|ลบ|สร้าง|ส่ง|ชำระ|แก้ไข/;
 if(ident.test(t)&&!doc.test(t))return 'identity';
 if(mutate.test(t))return '';
 if(doc.test(t))return 'documents';
 if(/cobrado|generado|pendiente|vencido|saldo|balance|ingresos|resumen financiero|finanzas|collected|outstanding|overdue|finance|income|encaisse|recettes|finances|riscosso|entrate|finanze|receitas|financas|einnahmen|finanzen|offen|uberfallig|natanggap|kita|ยอดเงิน|การเงิน|รายรับ/.test(t))return 'finance';
 return '';
}
export function assistClubScope(session,tenantRef){
 const id=String(session?.club_id||'');
 if(!session?.id||!UUID.test(id)||session.scope==='kombax'||session.scope==='platform-admin'||session.support_mode||session.platform_legal_required||session.birth_date_required||tenantRef!==`club:${id}`)return null;
 if(session.active_club_role&&session.rol&&session.active_club_role!==session.rol)return null;
 const role=String(session.rol||session.active_club_role||'').toLowerCase();
 return ['direccion','secretaria','economia'].includes(role)?{id,actor:session.id,role,name:session.club?.nombre||'Club',finance:['direccion','economia'].includes(role),categories:role==='direccion'?DOC_CATEGORIES:role==='economia'?[DOC_CATEGORIES[0],DOC_CATEGORIES[1],DOC_CATEGORIES[2],DOC_CATEGORIES[4]]:[DOC_CATEGORIES[3],DOC_CATEGORIES[5]]}:null;
}
export function assistProfileScope(session,tenantRef,workspace){
 const id=String(workspace?.profileId||'');
 if(!session?.id||!UUID.test(id)||session.club_id||session.support_mode||session.platform_legal_required||session.birth_date_required||tenantRef!==`profile:${id}`||!['marca','federacion'].includes(workspace?.type)||workspace?.verified!==true)return null;
 return {kind:'profile',id,actor:session.id,role:'owner',name:workspace.name||'',finance:false,categories:DOC_CATEGORIES};
}
export function sameAssistScope(a,b){return !!a&&!!b&&(a.kind||'club')===(b.kind||'club')&&a.id===b.id&&a.actor===b.actor&&a.role===b.role;}
export function selectAssistProfileDocuments(rows,profileId,category='',year=''){
 if(!Array.isArray(rows)||rows.some(row=>row.profile_id!==profileId||row.club_id!=null))throw Error('KX_ASSIST_DOC_SCOPE');
 return rows.filter(r=>UUID.test(r.id)&&r.estado==='vigente'&&(!category||r.category===category)&&(!year||[r.metadata?.fecha,r.metadata?.date,r.metadata?.periodo,r.metadata?.carpeta,r.filename,r.nombre].some(x=>String(x||'').includes(year))));
}
export function selectAssistDocuments(rows,clubId,category='',year=''){
 if(!Array.isArray(rows))throw Error('KX_ASSIST_DOC_RESPONSE');
 if(rows.some(row=>row.club_id!==clubId))throw Error('KX_ASSIST_DOC_SCOPE');
 return rows.filter(r=>UUID.test(r.id)&&r.estado==='vigente'&&(!category||r.category===category)&&(!year||[r.metadata?.fecha,r.metadata?.date,r.metadata?.periodo,r.metadata?.carpeta,r.filename,r.nombre].some(x=>String(x||'').includes(year))));
}
export function quotaSummary(result){
 const summary=result?.summary;
 if(!summary||!['generado','cobrado','pendiente','vencido'].every(k=>summary[k]!=null&&summary[k]!==''&&Number.isFinite(Number(summary[k]))))throw Error('KX_ASSIST_FINANCE_RESPONSE');
 return Object.fromEntries(['generado','cobrado','pendiente','vencido'].map(k=>[k,Number(summary[k])]));
}
export function financeDashboardArgs(clubId,year){return {p_club_id:clubId,p_anio:year?Number(year):null,p_mes:null,p_socio_id:null,p_grupo_id:null,p_disciplina_id:null,p_categoria:null,p_estado:null,p_regla_id:null,p_metodo:null,p_antiguedad:null,p_limit:1,p_offset:0};}
// Uncompressed ZIP, bounded at 40 MiB; no external dependency or network.
export function assistZip(files){
 const enc=new TextEncoder(),locals=[],centrals=[];let offset=0,centralSize=0;
 const crc=bytes=>{let c=0xffffffff;for(const byte of bytes){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;};
 if(files.length>16)throw Error('KX_ASSIST_PACKAGE_LIMIT');
 let total=0;
 files.forEach(({name,bytes},index)=>{
   if(!(bytes instanceof Uint8Array))throw Error('KX_ASSIST_PACKAGE_FILE');
   total+=bytes.length;if(total>40*1024*1024)throw Error('KX_ASSIST_PACKAGE_LIMIT');
   const filename=enc.encode(index+'-'+String(name).replace(/[^A-Za-z0-9._-]/g,'_').slice(0,100));
   const checksum=crc(bytes),lh=new Uint8Array(30),ch=new Uint8Array(46),l=new DataView(lh.buffer),c=new DataView(ch.buffer);
   l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint32(14,checksum,true);l.setUint32(18,bytes.length,true);l.setUint32(22,bytes.length,true);l.setUint16(26,filename.length,true);
   c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint32(16,checksum,true);c.setUint32(20,bytes.length,true);c.setUint32(24,bytes.length,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);
   locals.push(lh,filename,bytes);centrals.push(ch,filename);offset+=lh.length+filename.length+bytes.length;centralSize+=ch.length+filename.length;
 });
 const e=new Uint8Array(22),d=new DataView(e.buffer);d.setUint32(0,0x06054b50,true);d.setUint16(8,files.length,true);d.setUint16(10,files.length,true);d.setUint32(12,centralSize,true);d.setUint32(16,offset,true);
 return new Blob([...locals,...centrals,e],{type:'application/zip'});
}
export function grantChecklist(rows,requirements,{today=new Date().toISOString().slice(0,10),complete=true,allowedCategories=DOC_CATEGORIES,checkedContent=false}={}){
 return requirements.map(r=>{
   const term=normalized(r.term).trim(),cat=String(r.category||'');
   if(!allowedCategories.includes(cat)||!term)return {...r,state:'no comprobable',documents:[]};
   const matches=rows.filter(d=>d.category===cat&&(checkedContent&&d.matched_content===true||normalized([d.nombre,d.filename,JSON.stringify(d.metadata||{})].join(' ')).includes(term)));
   const dateValid=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
   const valid=matches.filter(d=>!d.metadata?.caducidad||(dateValid(d.metadata.caducidad)&&d.metadata.caducidad>=today));
   const uncertain=matches.some(d=>d.metadata?.caducidad&&!dateValid(d.metadata.caducidad));
   return {...r,state:valid.length?'presente':uncertain?'no comprobable':matches.length?'caducado':complete?'faltante en resultados autorizados':'no comprobable',documents:matches.map(d=>({id:d.id,name:d.nombre||d.filename}))};
 });
}
