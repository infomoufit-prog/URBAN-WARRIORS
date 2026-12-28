import assert from 'node:assert/strict';
import {nutritionCopyMatrix as matrix} from '../web/js/i18n/nutrition-copy-20236.js';
import {validNutritionRange,nutritionDay,nutritionFromDays,nutritionEntry,normalizeNutritionReport,nutritionReportRows,nutritionSummary} from '../web/js/core/nutrition-model-20236.js';
let n=0;const ok=(x,m)=>{assert.ok(x,m);n++;};
for(const [locale,rows] of Object.entries(matrix.rows))ok(rows.length===matrix.keys.length&&rows.every(x=>typeof x==='string'&&x.trim()),'complete '+locale);
const today=nutritionDay(),from=nutritionFromDays(29),id='11111111-2222-4333-8444-555555555555';
ok(validNutritionRange(from,today),'30 days');ok(validNutritionRange(nutritionFromDays(61),today),'62 days');ok(!validNutritionRange(nutritionFromDays(62),today),'no 63 days');ok(!validNutritionRange('2026-02-31',today),'invalid date');
const raw={scope_kind:'prep',scope_id:id,label:'DEMO',subject_name:'DEMO',date_from:from,date_to:today,entries:[
{id:'11111111-2222-4333-8444-555555555551',revision:1,kind:'meal',day:today,food:'Arroz',meal:'lunch',quantity:200,unit:'g',method:'Cocido'},
{id:'11111111-2222-4333-8444-555555555552',revision:1,kind:'training',day:today,activity:'Técnica',minutes:30,intensity:'light'}],weights:[{measured_at:new Date().toISOString(),weight_kg:70.3,verification:'self'}],attendance:[{day:today,activity:'Kickboxing',scheduled_minutes:60,attendance:'presente'}]};
const r=normalizeNutritionReport(raw,{kind:'prep',id,from,to:today});const s=nutritionSummary(r);
ok(s.meals===1&&s.training===1&&s.attendance===1&&s.weights===1,'actual summary');ok(s.trainingDays[0][1]===30,'actual self-reported duration only, no scheduled mixing');
const rows=nutritionReportRows(r,'es');ok(rows.length===4&&rows.some(x=>x[3].includes('programada')),'source and distinction');ok(rows.some(x=>x[3].includes('kg')),'actual weight');ok(nutritionEntry(raw.entries[0]).quantity===200,'quantity preserved');
for(const bad of [{...raw.entries[0],quantity:0},{...raw.entries[0],unit:'kcal'},{...raw.entries[1],intensity:'lose_weight'},{...raw.entries[1],minutes:0}]){
 assert.throws(()=>nutritionEntry(bad));n++;
}
assert.throws(()=>normalizeNutritionReport(raw,{id:'11111111-2222-4333-8444-555555555999'}));n++;
assert.throws(()=>normalizeNutritionReport({...raw,weights:[{...raw.weights[0],weight_kg:0}]}));n++;
const w={id:'11111111-2222-4333-8444-555555555553',revision:1,kind:'weight',day:today,weight_kg:70.125,measurement_time:'08:15'};const rw=normalizeNutritionReport({...raw,entries:[...raw.entries,w]});ok(nutritionSummary(rw).personalWeights===1&&nutritionSummary(rw).weights===1,'personal and official separate');ok(nutritionReportRows(rw,'es').some(x=>x[1]==='Peso personal autodeclarado'&&x[2]==='08:15'),'report source explicit');for(const bad of [{...w,weight_kg:0},{...w,weight_kg:301},{...w,measurement_time:'24:00'},{...w,weight_kg:70.1234}]){assert.throws(()=>nutritionEntry(bad));n++;}
console.log('PASS',n,'nutrition model and locale checks');
