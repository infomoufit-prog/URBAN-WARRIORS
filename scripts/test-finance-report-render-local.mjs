import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import os from 'node:os';import path from 'node:path';
const require=createRequire(import.meta.url);
const pdfLib=require(process.env.KOMBAX_PDF_LIB_PATH||'pdf-lib');
const throwUnused=()=>{throw Error('Network/service operation not allowed in PDF render fixture')};
let logoCount=0;
const code=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/finance-report/index.ts',import.meta.url),'utf8'),{mode:'transform'});
const dependencies={
 'npm:pdf-lib@1.17.1':pdfLib,
 'npm:@pdf-lib/fontkit@1.1.1':{default:null},
 'npm:@supabase/supabase-js@2.112.3':{createClient:throwUnused},
 '../_shared/finance-report-storage.ts':{publishFinanceReport:throwUnused},
 '../_shared/document-image.ts':{async embedDocumentImage(pdf,url,{required}){assert.equal(url,'fixture:DEMO-logo');assert.equal(required,true);logoCount++;return await pdf.embedPng(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64'));}}
};
// Replace imports only; the worker's renderer and all layout logic are unchanged.
globalThis.__kxFinanceRenderDeps=dependencies;
globalThis.Deno={serve:()=>{},env:{get:throwUnused}};
globalThis.fetch=throwUnused;
const source=code.replace(/^import (.+?) from ['"]([^'"]+)['"];?$/gm,(_line,bindings,spec)=>{
 assert.ok(dependencies[spec],spec);
 return bindings.startsWith('{')?`const ${bindings}=globalThis.__kxFinanceRenderDeps[${JSON.stringify(spec)}];`:`const ${bindings}=globalThis.__kxFinanceRenderDeps[${JSON.stringify(spec)}].default;`;
});
const mod=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const rows=Array.from({length:110},(_,i)=>({socio_nombre:'DEMO',socio_apellidos:`Registro ${i+1}`,concepto:'Cuota de ejemplo',periodo:'2026-12',importe:30,pagado_validado:20,saldo:10,estado:'pendiente'}));
const payload={identificador:'KX-FIN-DEMO-0001',version:1,tipo:'tesoreria_anual',snapshot:{club:{nombre:'Club DEMO de prueba',cif:'DEMO-CIF',logo_url:'fixture:DEMO-logo',color_primario:'#B56CFF'},periodo:{desde:'2026-01-01',hasta:'2026-12-31'},generado_en:'2026-12-25T10:00:00Z',totales:{generado:3300,cobrado:2200,pendiente:1100,vencido:100},meses:[{mes:'2026-11',generado:300,cobrado:250,pendiente:50},{mes:'2026-12',generado:400,cobrado:300,pendiente:100}],antiguedad:[{bucket:'sin_vencer',total:1000},{bucket:'1_15',total:100}],rows}};
const {bytes,documentLocale}=await mod.buildPdf(payload,'es');
assert.equal(documentLocale,'es');assert.equal(logoCount,1);
const doc=await pdfLib.PDFDocument.load(bytes);assert.ok(doc.getPageCount()>=3);
for(const page of doc.getPages()){assert.ok(Math.abs(page.getWidth()-595.28)<1);assert.ok(Math.abs(page.getHeight()-841.89)<1);}
const tmp=mkdtempSync(path.join(os.tmpdir(),'kx-finance-report-'));
try{
 const file=path.join(tmp,'demo.pdf');writeFileSync(file,bytes);
 const out=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});
 for(const phrase of ['Club DEMO de prueba','CIF/NIF DEMO-CIF','Histograma mensual','Vencimientos del saldo pendiente','Detalle financiero','Registro 110'])assert.ok(out.includes(phrase),phrase);
 for(let page=1;page<=doc.getPageCount();page++)assert.ok(out.includes(`Página ${page}/${doc.getPageCount()}`),'missing footer page '+page);
 console.log('PASS actual Edge render function, PDF-lib A4 + logo fixture, Spanish chart/table/footers:',doc.getPageCount(),'pages',bytes.length,'bytes');
}finally{rmSync(tmp,{recursive:true,force:true});}
