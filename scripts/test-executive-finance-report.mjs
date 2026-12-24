import assert from 'node:assert/strict';
import {writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {PDFDocument} from 'pdf-lib';
import {financePdf} from '../web/js/core/private-finance-pdf.js';
import {executiveReportInput} from '../web/js/core/finance-report-formats.js';
import {financeReportFormatCopy as C} from '../web/js/i18n/finance-report-formats-copy.js';
const payload={id:'report-A',club_id:'club-A',identificador:'KX-FIN-2026-001234',version:2,dataset_rows:1,snapshot:{club:{id:'club-A',nombre:'Club aislado'},titulo:'Tesorería 2026',periodo:{desde:'2026-01-01',hasta:'2026-12-31'},generado_en:'2026-12-24T12:00:00Z',totales:{generado:100,cobrado:70,pendiente:30,vencido:0,porcentaje_cobro:70,alumnos_con_deuda:1},rows:[{socio_nombre:'DO NOT EXPORT',importe:100}]}};
const original=JSON.stringify(payload);
const input=executiveReportInput(payload,'club-A','report-A','es');assert.equal(JSON.stringify(payload),original);
assert.equal(input.summary.find(([k])=>k==='Saldo vencido')[1],'0,00 €');assert.equal(input.summary.find(([k])=>k==='Saldo pendiente')[1],'30,00 €');
assert.equal(input.rows,undefined);assert.equal(input.cover,undefined);assert.doesNotMatch(JSON.stringify(input),/DO NOT EXPORT/);
assert.match(input.provenance,/KX-FIN-2026-001234/);assert.match(input.provenance,/Versión 2/);assert.match(input.subtitle,/01\/01\/2026/);
assert.throws(()=>executiveReportInput(payload,'club-B','report-A'),/FORBIDDEN/);
assert.throws(()=>executiveReportInput(payload,'club-A','report-B'),/FORBIDDEN/);
assert.throws(()=>executiveReportInput({...payload,snapshot:{...payload.snapshot,club:{id:'club-B'}}},'club-A','report-A'),/FORBIDDEN/);
assert.equal(new Set(['es','en','fr','pt','it','de','fil','th'].map(l=>C('executive',l))).size,8);
const folder=await mkdtemp(join(tmpdir(),'kx-executive-pdf-'));
try{
 const blob=await financePdf(input),bytes=new Uint8Array(await blob.arrayBuffer());assert.equal(blob.type,'application/pdf');assert.equal((await PDFDocument.load(bytes)).getPageCount(),1);
 const file=join(folder,'executive.pdf');await writeFile(file,bytes);try{const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/Resumen ejecutivo/);assert.match(text,/KX-FIN-2026-001234/);assert.match(text,/30,00/);assert.doesNotMatch(text,/DO NOT EXPORT/)}catch(e){if(e.code!=='ENOENT')throw e;}
 console.log('PASS executive private PDF: actual 1-page PDF, immutable source/identifier, exact totals and distinct overdue, no individual rows, 8 labels, cross-club denial');
}finally{await rm(folder,{recursive:true,force:true})}
