import assert from 'node:assert/strict';
import {ownerGroupForId,ownerHqUrl,ownerAnalyticsFreshness,ownerAnalyticsSeries} from '../web/js/ui/owner-command-center.js';
import {ownerCommandCenterKeys,ownerCommandCenterCopy} from '../web/js/i18n/owner-command-center-copy.js';
import {ownerReportExtraSources,localizeOwnerReportExtra} from '../web/js/i18n/owner-report-copy.js';
import {ownerDashboardPdf,ownerDashboardSnapshot,ownerReportNumber,ownerReportSeries} from '../web/js/core/owner-dashboard-report.js';
import {PDFDocument} from '../web/assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
const s=readFileSync(new URL('../web/js/modules/platform-admin.js',import.meta.url),'utf8');
for(const [id,group] of [['owner-summary','overview'],['owner-verifications','verification'],['owner-sport-id','verification'],['owner-clubs','identities'],['owner-identities','people'],['owner-finance','finance'],['owner-capabilities','business'],['owner-event-publication','business'],['owner-showcase','business'],['owner-agents','intelligence'],['owner-analytics','intelligence'],['owner-privacy','operations'],['owner-readiness','operations'],['owner-support-entity','operations']]){assert.equal(ownerGroupForId(id),group);assert.ok(s.includes(id),id);}
assert.match(s,/state\.session!==openedSession/);assert.match(s,/bindOwnerSectionAccordions\(box\);mountOwnerCommandCenter/);
assert.deepEqual(ownerAnalyticsFreshness({latest:{metric_date:'2026-12-25'}},Date.parse('2026-12-25T21:00:00Z')),{date:'2026-12-25',stale:false});
assert.deepEqual(ownerAnalyticsFreshness({latest:{metric_date:'2026-12-24'}},Date.parse('2026-12-25T21:00:00Z')),{date:'2026-12-24',stale:false});
assert.deepEqual(ownerAnalyticsFreshness({latest:{metric_date:'2026-11-05'}},Date.parse('2026-12-25T21:00:00Z')),{date:'2026-11-05',stale:true});
for(const invalid of ['2026-02-31','2026-12-26',''])assert.deepEqual(ownerAnalyticsFreshness({latest:{metric_date:invalid}},Date.parse('2026-12-25T21:00:00Z')),{date:null,stale:true});
const chart=ownerAnalyticsSeries([{metric_date:'2026-12-01',sessions:0},{metric_date:'2026-12-02',sessions:null},{metric_date:'2026-12-03',sessions:2},{metric_date:'2026-12-05',sessions:3},{metric_date:'2026-12-06',sessions:4}],'sessions');
assert.deepEqual(chart.rows.map(r=>r.value),[0,null,2,3,4]);assert.deepEqual(chart.segments.map(r=>r.length),[1,1,2]);assert.equal(chart.max,4);
assert.equal(ownerAnalyticsSeries([{metric_date:'2026-12-01',sessions:null}],'sessions').max,null);
assert.equal(ownerAnalyticsSeries([{metric_date:'2026-12-01',sessions:0}],'sessions').max,0);
assert.equal(ownerHqUrl,'https://kombax-hq-workspace.infomoufit.chatgpt.site');
for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of ownerCommandCenterKeys)assert.ok(ownerCommandCenterCopy(key,lang));
for(const lang of ['en','fr','pt','it','de','th','fil'])for(const source of ownerReportExtraSources)assert.ok(localizeOwnerReportExtra(source,lang),lang+' '+source);
for(const unknown of [null,undefined,false,'',{},NaN,-1])assert.equal(ownerReportNumber(unknown),null);assert.equal(ownerReportNumber(0),0);
const metrics={ok:true,days:30,generated_at:'2026-12-25T10:00:00Z',latest:{active_clubs:4,accounts_total:78,active_students:null},period_totals:{sessions:24,attendance:81,payments:3,payment_amount:60,social_messages:10,push_sent:0},daily:Array.from({length:10},(_,i)=>({metric_date:'2026-12-'+String(i+1).padStart(2,'0'),new_accounts:i%4,sessions:i%3===0?null:i+1,social_posts:i,attendance_records:i+12}))};
assert.equal(ownerDashboardSnapshot(metrics)[2].value,null);assert.equal(ownerReportSeries(metrics,'sessions')[0].value,null);
const summary=await ownerDashboardPdf({metrics,detail:false,demo:true}),detail=await ownerDashboardPdf({metrics,detail:true,demo:true,kind:'executive',insights:{ok:false}});
const a=await PDFDocument.load(summary),b=await PDFDocument.load(detail);assert.equal(a.getPageCount(),1);assert.ok(b.getPageCount()>=2);for(const d of [a,b])for(const p of d.getPages()){assert.ok(Math.abs(p.getWidth()-595.28)<.01);assert.ok(Math.abs(p.getHeight()-841.89)<.01);}
const en=await PDFDocument.load(await ownerDashboardPdf({metrics,locale:'en',demo:true}));assert.equal(en.getTitle(),'KOMBAX · Owner · Executive summary');assert.equal(en.getPageCount(),1);
await assert.rejects(ownerDashboardPdf({metrics:{ok:false}}),/OWNER_METRICS_UNAVAILABLE/);
if(process.env.KX_OWNER_EVIDENCE){writeFileSync(process.env.KX_OWNER_EVIDENCE+'/owner-resumen-DEMO.pdf',summary);writeFileSync(process.env.KX_OWNER_EVIDENCE+'/owner-detalle-DEMO.pdf',detail);}
console.log('PASS eight group registry, private HQ link, eight languages, numeric null vs zero, real A4 executive and detailed PDF');
const {ownerModularKeys,ownerModularCopy}=await import('../web/js/i18n/owner-modular-copy.js');
const {ownerAdministrationKeys,ownerAdministrationCopy}=await import('../web/js/i18n/owner-administration-copy.js');
for(const lang of ['es','en','fr','pt','it','de','th','fil']){for(const key of ownerModularKeys)assert.ok(ownerModularCopy(key,lang),lang+' '+key);for(const key of ownerAdministrationKeys)assert.ok(ownerAdministrationCopy(key,lang),lang+' '+key);}
console.log('PASS new eight-locale Owner administration and module labels');
const {ownerBonusKeys,ownerBonusCopy}=await import('../web/js/i18n/owner-bonus-copy.js');
for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of ownerBonusKeys)assert.ok(ownerBonusCopy(key,lang),lang+' '+key);
console.log('PASS new eight-locale bonus template labels');
