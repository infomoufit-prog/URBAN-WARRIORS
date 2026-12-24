import assert from 'node:assert/strict';
import {writeFile,readFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {financePdf,financePdfMoney,financePdfDate} from '../web/js/core/private-finance-pdf.js';
import {PDFDocument} from 'pdf-lib';
assert.equal(financePdfMoney(1234.56),'1.234,56 €');assert.equal(financePdfDate('2026-01-03'),'03/01/2026');
const folder=await mkdtemp(join(tmpdir(),'kx-finance-pdf-'));
try{
 const input={title:'Borrador no fiscal',notice:'No emitido. Justificante de pago, no factura fiscal',sections:[{fields:[['Razón social','Club de prueba'],['Total','23,00 €']]}]};
 const blob=await financePdf(input),data=new Uint8Array(await blob.arrayBuffer());assert.equal(blob.type,'application/pdf');assert.equal(new TextDecoder().decode(data.slice(0,5)),'%PDF-');
 const doc=await PDFDocument.load(data);assert.equal(doc.getPageCount(),1);
 const report=await financePdf({cover:true,title:'Informe privado de gestión',subtitle:'Periodo 2026',notice:'No fiscal',provenance:'Snapshot 2026-12-24',summary:[['Gastos','110,00 €']],bars:[['Ingresos',100,'100,00 €'],['Gasto',110,'110,00 €']],tableHeaders:['Proveedor','Concepto','Total','Documento'],tableKeys:[1,1.5,.7,1.5],rows:Array.from({length:80},(_,i)=>['Proveedor NIF A123','Factura '+i,'11,20 €','doc-'+i])});
 const file=join(folder,'report.pdf');await writeFile(file,new Uint8Array(await report.arrayBuffer()));const pages=(await PDFDocument.load(await readFile(file))).getPageCount();assert.ok(pages>2);const coverText=execFileSync('pdftotext',['-f','1','-l','1',file,'-'],{encoding:'utf8'});assert.match(coverText,/Informe privado de gestión/);assert.doesNotMatch(coverText,/Proveedor NIF A123/);
 const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/Proveedor NIF A123/);assert.match(text,/doc-79/);assert.match(text,/No fiscal/);assert.match(text,/110,00/);
 console.log('PASS actual downloadable PDFs: header, 1-page draft, multipage table, traceability, numeric values and text extraction');
}finally{await rm(folder,{recursive:true,force:true})}
