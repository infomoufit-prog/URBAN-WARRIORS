import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {stripTypeScriptTypes,createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
const require=createRequire(import.meta.url),pdfLib=require('pdf-lib');
const F=JSON.parse(readFileSync(new URL('../qa/fixtures/federation-events-20211.json',import.meta.url),'utf8')),I=F.ids;
const report=JSON.parse(readFileSync(process.env.KX_EVENTS_DEMO_REPORT||'/tmp/kx-20211-demo-report.json','utf8'));
assert.equal(report.event,I.event_public);assert.equal(report.e2e,'BLOQUEADO');assert.ok(report.rows.every(r=>r.status!=='FALLO'),'do not render a failed test as success');
const snapshot=report.snapshots.find(s=>s.width===390)||report.snapshots[0];
assert.equal(snapshot.event,I.event_public);assert.equal(snapshot.seededRegistration,true);
assert.equal(snapshot.controls.length,2);
assert.equal(snapshot.matches.length,1);
for(const a of F.athletes){const r=snapshot.controls.find(c=>c.id===I[a.ref+'_registration']);assert.equal(r?.decision,'apt');assert.equal(r.official_weight_kg,a.official_weight_kg);}
assert.equal(snapshot.matches[0].visible_publico,false);
const deny=()=>{throw Error('Network/storage operations prohibited in DEMO render');};
const deps={'npm:pdf-lib@1.17.1':pdfLib,'npm:@pdf-lib/fontkit@1.1.1':{default:null},'npm:@supabase/supabase-js@2.112.3':{createClient:deny},'../_shared/document-image.ts':{embedDocumentImage:async(_pdf,url)=>{assert.ok(!url);return null;}}};
globalThis.__kxEventReportDeps=deps;globalThis.Deno={serve:()=>{},env:{get:deny}};globalThis.fetch=deny;
const code=stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/kombax-report-r77/index.ts',import.meta.url),'utf8'),{mode:'transform'});
const source=code.replace(/^import (.+?) from ['"]([^'"]+)['"];?$/gm,(_line,bindings,spec)=>{assert.ok(deps[spec],spec);return bindings.startsWith('{')?'const '+bindings+'=globalThis.__kxEventReportDeps['+JSON.stringify(spec)+'];':'const '+bindings+'=globalThis.__kxEventReportDeps['+JSON.stringify(spec)+'].default;';});
const {build}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const entity={id:I.event_public,name:F.scenario+' · '+I.event_public,organizer:'DEMO Federación · fixture local',date:F.event_date,venue:'DEMO · NO OFICIAL'};
const payload={scope:'event',subject_id:I.event_public,entity,days:30,generated_at:F.event_date,analytics:{current:{gross_minor:0,orders:0,tickets:0,checkins:0,buyers:0,capacity:0,participants:snapshot.controls.length},previous:{},series:[],results:{total:snapshot.matches.length,completed:0}},extra:{results:[{orden:1,a_nombre:F.athletes[0].name,b_nombre:F.athletes[1].name,estado:'propuesto',resultado_estado:'pendiente'}],participants:F.athletes.map(a=>({nombre_publico:a.name,disciplina:F.discipline,categoria:F.category,peso:a.official_weight_kg,estado_inscripcion:'DEMO apto'}))}};
const target=process.env.KX_EVENT_DEMO_PDF_DIR,dir=target||mkdtempSync(path.join(os.tmpdir(),'kx-event-demo-pdf-'));mkdirSync(dir,{recursive:true});
try{
 for(const type of ['general','participants']){
  const out=await build({...payload,report_type:type},'es'),doc=await pdfLib.PDFDocument.load(out.bytes),file=path.join(dir,'KOMBAX-20211-DEMO-'+type+'.pdf');
  assert.equal(out.locale,'es');assert.ok(doc.getTitle().includes(I.event_public));assert.ok(doc.getPageCount()>=1);
  for(const p of doc.getPages()){assert.ok(Math.abs(p.getWidth()-595.28)<1);assert.ok(Math.abs(p.getHeight()-841.89)<1);}
  writeFileSync(file,out.bytes);
  const text=execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'});assert.match(text,/DEMO Campeonato Federativo/);assert.match(text,/NO OFICIAL/);assert.match(text,/Informe privado KOMBAX/);
  if(type==='participants'){assert.match(text,/DEMO Norte A/);assert.match(text,/DEMO Sur B/);assert.match(text,/69,7 kg|69\.7 kg/);assert.match(text,/70 kg/);assert.match(text,/Peso \(kg\)/);}
  console.log('PASS actual KOMBAX R77 render (no network/storage)',type,'event',I.event_public,doc.getPageCount(),'pages',out.bytes.length,'bytes');
 }
const absent=await build({...payload,report_type:'participants',extra:{participants:[{nombre_publico:'DEMO sin peso',peso:null},{nombre_publico:'DEMO vacío',peso:''},{nombre_publico:'DEMO inválido',peso:'N/A'}]},analytics:{current:{participants:3}}},'es');
 const absentFile=path.join(dir,'KOMBAX-20211-DEMO-peso-no-inventado.pdf');writeFileSync(absentFile,absent.bytes);const absentText=execFileSync('pdftotext',['-layout',absentFile,'-'],{encoding:'utf8'});assert.doesNotMatch(absentText,/0 kg|NaN kg|N\/A kg/);assert.match(absentText,/DEMO sin peso/);console.log('PASS missing/malformed weight does not fabricate 0 kg');if(target)rmSync(absentFile);
}finally{if(!target)rmSync(dir,{recursive:true,force:true});}
