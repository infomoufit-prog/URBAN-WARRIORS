import assert from 'node:assert/strict';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {PDFDocument} from '../web/assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs';
import {nutritionReportPdf,nutritionReportDays,selectNutritionPdf} from '../web/js/core/nutrition-pdf-20236.js';
import {nutritionDay,nutritionFromDays,nutritionReportRecords,normalizeNutritionReport} from '../web/js/core/nutrition-model-20236.js';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0'),from=nutritionFromDays(61),today=nutritionDay();
const raw={scope_kind:'prep',scope_id:uid(1),grant_id:uid(2),label:'DEMO Evento',subject_name:'DEMO Atleta',date_from:from,date_to:today,entries:[],weights:[],attendance:[],goals:[{title:'PRIVATE_GOAL_DO_NOT_PRINT'}],target_weight_kg:50,evidence_path:'PRIVATE_EVIDENCE_DO_NOT_PRINT'};
for(let i=0;i<62;i++){const day=nutritionFromDays(61-i);if(i%3===0)raw.entries.push({id:uid(i+10),revision:1,kind:'meal',day,meal:'lunch',food:'DEMO registro '+i,quantity:125,unit:'g',method:''});if(i%5===0)raw.entries.push({id:uid(i+100),revision:1,kind:'training',day,activity:'DEMO técnica',minutes:30,intensity:'light'});if(i%10===0)raw.entries.push({id:uid(i+200),revision:1,kind:'weight',day,weight_kg:70+(i%3)*.125,measurement_time:'08:15'});if(i%15===0)raw.weights.push({measured_at:day+'T12:00:00Z',weight_kg:70.25,verification:'official',note:'PRIVATE_OFFICIAL_NOTE_DO_NOT_PRINT'});}
raw.entries.push({id:uid(999),revision:1,kind:'meal',day:today,meal:'dinner',food:'DEMO INCLUSIVE END',quantity:1,unit:'unit',method:''});
const native=nutritionReportRecords(normalizeNutritionReport(raw),'es');assert.equal(native[0].day,from);assert.equal(native.at(-1).day,today);assert.equal(native.length,raw.entries.length+raw.weights.length+raw.attendance.length);assert.throws(()=>normalizeNutritionReport({...raw,entries:[...raw.entries,{...raw.entries[0],id:uid(888),day:nutritionFromDays(62)}]}));
const days=nutritionReportDays(raw);assert.equal(days.length,62);assert.equal(days[0].meals,1);assert.equal(days[1].meals,0);assert.equal(days[0].minutes,30);assert.equal(days[0].personal,1);assert.equal(days[0].official,1);
const tmp=mkdtempSync(join(tmpdir(),'kx-nutrition-pdf-'));
try{
 let lengths={};
 for(const mode of ['summary','detail']){
  const blob=await nutritionReportPdf(raw,'es',mode),bytes=new Uint8Array(await blob.arrayBuffer()),doc=await PDFDocument.load(bytes);
  lengths[mode]=doc.getPageCount();assert.equal(doc.getPages().every(p=>Math.abs(p.getWidth()-595.28)<1&&Math.abs(p.getHeight()-841.89)<1),true);
  const target=join(tmp,mode+'.pdf');writeFileSync(target,bytes);if(process.env.KX_NUT_CAPTURE_DIR)writeFileSync(join(process.env.KX_NUT_CAPTURE_DIR,'KOMBAX-nutrition-62day-'+mode+'-DEMO.pdf'),bytes);const text=execFileSync('pdftotext',['-layout',target,'-'],{encoding:'utf8'});
  assert.match(text,/Privado · acceso autorizado del entrenador/);assert.match(text,/Calendario de registros/);assert.match(text,/Registros de alimentación por día/);assert.match(text,/Evolución de peso personal/);assert.match(text,/Serie de pesajes registrados/);assert.doesNotMatch(text,/PRIVATE_GOAL_DO_NOT_PRINT|PRIVATE_EVIDENCE_DO_NOT_PRINT|PRIVATE_OFFICIAL_NOTE_DO_NOT_PRINT/);
  if(mode==='summary')assert.doesNotMatch(text,/DEMO registro 0/);else {assert.match(text,/DEMO registro 0/);assert.match(text,/DEMO registro 60/);assert.match(text,/DEMO INCLUSIVE END/);}
  console.log('PASS',mode,doc.getPageCount(),'A4 pages, 62-day calendar, validated sources, no private goals/evidence');
 }
 assert.ok(lengths.detail>lengths.summary);
 const opts={sources:['meal'],from:today,to:today,calendar:false,charts:false};
 const selected=selectNutritionPdf(raw,opts);assert.deepEqual(selected.sources,['meal']);assert.equal(selected.r.entries.length,1);assert.equal(selected.r.weights.length,0);assert.equal(selected.r.attendance.length,0);assert.equal(selected.r.grant_id,raw.grant_id);assert.equal(selected.custom,true);
 for(const invalid of [{sources:[]},{sources:['goals']},{from:nutritionFromDays(62)},{from:today,to:from},{from:'invalid'}])assert.throws(()=>selectNutritionPdf(raw,invalid));
 assert.throws(()=>selectNutritionPdf({...raw,scope_kind:'member'},{sources:['official']}));
 const custom=await nutritionReportPdf(raw,'es','detail',opts),target=join(tmp,'custom.pdf');writeFileSync(target,new Uint8Array(await custom.arrayBuffer()));const customText=execFileSync('pdftotext',['-layout',target,'-'],{encoding:'utf8'}),customDoc=await PDFDocument.load(await custom.arrayBuffer());
 assert.match(customText,/Informe personalizado/);assert.match(customText,/DEMO INCLUSIVE END/);assert.doesNotMatch(customText,/DEMO registro|DEMO técnica|Calendario de registros|Registros de alimentación por día|Evolución de peso personal|Serie de pesajes|70,25|PRIVATE_GOAL_DO_NOT_PRINT|PRIVATE_EVIDENCE_DO_NOT_PRINT/);assert.equal(customDoc.getPageCount(),2);assert.ok(customDoc.getPages().every(p=>Math.abs(p.getWidth()-595.28)<1&&Math.abs(p.getHeight()-841.89)<1));assert.doesNotMatch(customDoc.getTitle(),/DEMO registro|DEMO técnica|PRIVATE_GOAL/);
 const foodOnly=await nutritionReportPdf(raw,'es','summary',{...opts,charts:true});const foodFile=join(tmp,'food-chart.pdf');writeFileSync(foodFile,new Uint8Array(await foodOnly.arrayBuffer()));const foodText=execFileSync('pdftotext',['-layout',foodFile,'-'],{encoding:'utf8'});assert.match(foodText,/Registros de alimentación por día/);assert.doesNotMatch(foodText,/Evolución de peso personal|Serie de pesajes|Observaciones de duración/);
 const summary=await nutritionReportPdf(raw,'es','summary',opts);assert.equal((await PDFDocument.load(await summary.arrayBuffer())).getPageCount(),1);
 if(process.env.KX_NUT_CAPTURE_DIR)writeFileSync(join(process.env.KX_NUT_CAPTURE_DIR,'KOMBAX-nutrition-adaptable-detail-DEMO.pdf'),new Uint8Array(await custom.arrayBuffer()));
 console.log('PASS custom PDF narrowed sources/date, rejects unauthorized sources/period, no excluded contents, compact A4 layout, immutable source/permission');
}finally{rmSync(tmp,{recursive:true,force:true});}
