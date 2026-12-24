import assert from 'node:assert/strict';
import {writeFile,readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {financePdf,financePdfMoney,financePdfDate} from '../web/js/core/private-finance-pdf.js';
import {PDFDocument} from 'pdf-lib';
assert.equal(financePdfMoney(1234.56),'1.234,56 €');assert.equal(financePdfDate('2026-01-03'),'03/01/2026');
let poppler=true;try{execFileSync('pdftotext',['-v'],{stdio:'ignore'});}catch(e){if(e.code==='ENOENT')poppler=false;else throw e;}
const folder=await mkdtemp(join(tmpdir(),'kx-finance-pdf-'));
try{
 const input={title:'Borrador no fiscal',notice:'No emitido. Justificante de pago, no factura fiscal',sections:[{fields:[['Razón social','Club de prueba'],['Total','23,00 €']]}]};
 const blob=await financePdf(input),data=new Uint8Array(await blob.arrayBuffer());assert.equal(blob.type,'application/pdf');assert.equal(new TextDecoder().decode(data.slice(0,5)),'%PDF-');
 const doc=await PDFDocument.load(data);assert.equal(doc.getPageCount(),1);
 const report=await financePdf({cover:true,title:'Informe privado de gestión',subtitle:'Periodo 2026',notice:'No fiscal',provenance:'Snapshot 2026-12-24',summary:[['Gastos','110,00 €']],bars:[['Ingresos',100,'100,00 €'],['Gasto',110,'110,00 €']],tableHeaders:['Proveedor','Concepto','Total','Documento'],tableKeys:[1,1.5,.7,1.5],rows:Array.from({length:80},(_,i)=>['Proveedor NIF A123','Factura '+i,'11,20 €','doc-'+i])});
 const file=join(folder,'report.pdf');await writeFile(file,new Uint8Array(await report.arrayBuffer()));const pages=(await PDFDocument.load(await readFile(file))).getPageCount();assert.ok(pages>2);if(poppler){const coverText=execFileSync('pdftotext',['-f','1','-l','1',file,'-'],{encoding:'utf8'});assert.match(coverText,/Informe privado de gestión/);assert.doesNotMatch(coverText,/Proveedor NIF A123/);
 const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/Proveedor NIF A123/);assert.match(text,/doc-79/);assert.match(text,/No fiscal/);assert.match(text,/110,00/);}
 const receipt=await financePdf({title:'Recibo informativo',subtitle:'TEST-2026-1',brand:{name:'Club de prueba'},documentCard:{label:'Total',total:'30,00 €',fields:[['Concepto','Cuota de entrenamiento'],['Fecha','24/12/2026'],['Destinatario','Persona aislada']],notes:'No emitido',notesLabel:'Notas'}});
 const receiptDoc=await PDFDocument.load(new Uint8Array(await receipt.arrayBuffer()));assert.equal(receiptDoc.getPageCount(),1);assert.deepEqual(receiptDoc.getPage(0).getSize(),{width:595.28,height:419.53});
 const inv=await financePdf({title:'Borrador de factura',notice:'No fiscal',invoiceCard:{issuer:{title:'Emisor',values:['Club aislado']},recipient:{title:'Destinatario',values:['Alumno aislado']},details:[],labels:{concept:'Concepto',base:'Base',vat:'IVA',total:'Total',notes:'Notas'},lines:Array.from({length:50},(_,i)=>({value:'Concepto numerado '+String(i+1).padStart(2,'0'),base:'1,00 €',vat:'0,21 €',total:'1,21 €',rate:'21 %'})),totals:{base:'50,00 €',vat:'10,50 €',total:'60,50 €'},notes:'Borrador de ejemplo'}});
 const invBytes=new Uint8Array(await inv.arrayBuffer()),invDoc=await PDFDocument.load(invBytes);assert.ok(invDoc.getPageCount()>1);assert.deepEqual(invDoc.getPage(0).getSize(),{width:595.28,height:841.89});const invPath=join(folder,'invoice.pdf');await writeFile(invPath,invBytes);if(poppler){const invText=execFileSync('pdftotext',['-layout',invPath,'-'],{encoding:'utf8'});for(let n=1;n<=50;n++)assert.match(invText,new RegExp('Concepto numerado '+String(n).padStart(2,'0')));assert.match(invText,/60,50/);assert.match(invText,/Borrador de ejemplo/);}
 console.log('PASS actual downloadable PDFs: header, 1-page draft, multipage table, traceability, numeric values and text extraction');
}finally{await rm(folder,{recursive:true,force:true})}
