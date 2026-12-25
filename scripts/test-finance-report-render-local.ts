// Runs the actual Edge generator without binding a server or using any network.
const originalServe=Deno.serve;
(Deno as any).serve=()=>({finished:Promise.resolve()});
const {buildPdf}=await import('../supabase/functions/finance-report/index.ts');
(Deno as any).serve=originalServe;
const {PDFDocument}=await import('npm:pdf-lib@1.17.1');
const rows=Array.from({length:110},(_,i)=>({socio_nombre:'DEMO',socio_apellidos:`Registro ${i+1}`,concepto:'Cuota de ejemplo',periodo:'2026-12',importe:30,pagado_validado:20,saldo:10,estado:'pendiente'}));
const payload={identificador:'KX-FIN-DEMO-0001',version:1,tipo:'tesoreria_anual',snapshot:{club:{nombre:'Club DEMO de prueba',cif:'DEMO-CIF',color_primario:'#B56CFF'},periodo:{desde:'2026-01-01',hasta:'2026-12-31'},generado_en:'2026-12-25T10:00:00Z',totales:{generado:3300,cobrado:2200,pendiente:1100,vencido:100},meses:[{mes:'2026-11',generado:300,cobrado:250,pendiente:50},{mes:'2026-12',generado:400,cobrado:300,pendiente:100}],antiguedad:[{bucket:'sin_vencer',total:1000},{bucket:'1_15',total:100}],rows}};
const {bytes,documentLocale}=await buildPdf(payload,'es');
if(documentLocale!=='es')throw Error('wrong PDF locale');
const doc=await PDFDocument.load(bytes);if(doc.getPageCount()<3)throw Error('expected multiple pages');
const dest=Deno.args[0];if(!dest)throw Error('provide a temp output PDF');
await Deno.writeFile(dest,bytes);
console.log('PASS real Edge PDF generated',doc.getPageCount(),'pages',bytes.length,'bytes, locale',documentLocale);
