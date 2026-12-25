import assert from 'node:assert/strict';
import {federationStatisticsSnapshot as snapshot,federationStatisticsFilters as filters,federationStatisticsView as view,federationStatisticsLabel as label,federationStatisticsPdfInput as report} from '../web/js/core/federation-statistics.js';
import {federationStatisticsCopy as copy,federationStatisticsCopyKeys as keys} from '../web/js/i18n/federation-statistics-copy.js';
import {financePdf} from '../web/js/core/private-finance-pdf.js';
import {PDFDocument} from '../web/assets/vendor/pdf-lib-1.17.1/pdf-lib.min.mjs';
let tests=0;const eq=(a,b)=>{assert.deepEqual(a,b);tests++};
const data={profile:{id:'f',name:'DEMO Federación Norte'},kpis:{federates_active:5,clubs_active:1,licenses_pending:1,licenses_expiring:1},clubs:[{club_id:'c1',club_name:'DEMO Club Norte'}],licenses:[
{id:'1',status:'active',discipline:'Boxeo',season:'2027',club_id:'c1',expires_at:'2027-01-15',holder_name:'PRIVATE FULL NAME',license_number:'PRIVATE LICENSE',email:'private@test.invalid'},
{id:'2',status:'active',discipline:'Boxeo',season:'2027',club_id:'c1',expires_at:'2026-12-01'},
{id:'3',status:'submitted',discipline:'Muay Thai',season:'2027',club_id:'foreign'},
{id:'4',status:'cancelled',discipline:'Muay Thai',season:'2026'},
{id:'5',status:'unrecognized',discipline:null,season:null,club_id:'c1'},
{id:'1',status:'active',club_id:'c1'}]};
const caps=new Set(['federation.licenses.read','federation.clubs.read','federation.federates.read']);
const s=snapshot('f',data,caps,{capturedAt:'2026-12-25T01:00:00Z'}),v=view(s,{},'2026-12-25');
eq(v.total,5);eq(v.visible,5);eq(v.metrics,[['licenses',5],['active',2],['pending',1],['overdue',1],['soon',1]]);
eq(filters(s).season,['2026','2027','unknown']);eq(view(s,{discipline:'Boxeo',club:'c1'},'2026-12-25').visible,2);
eq(view(s,{status:'submitted',discipline:'Boxeo'}).visible,0);eq(view(s,{club:'foreign'}).filters.club,'');
eq(label('club','unknownClub',s,'es'),'Club no disponible');
eq(v.groups.find(g=>g.key==='club').values,[['c1',3],['noClub',1],['unknownClub',1]]);
const onlyLic=snapshot('f',data,new Set(['federation.licenses.read']));eq(onlyLic.clubs,null);eq(view(onlyLic).groups.some(g=>g.key==='club'),false);eq(filters(onlyLic).club,[]);
const onlyClubs=snapshot('f',data,new Set(['federation.clubs.read']));eq(onlyClubs.rows,null);eq(view(onlyClubs).visible,null);eq(onlyClubs.overall,[['federates',null],['pendingLicenses',null],['expiryLicenses',null],['clubsActive',1]]);
const empty=snapshot('f',{...data,licenses:[]},caps);eq(view(empty).visible,0);
assert.throws(()=>snapshot('other',data,caps));tests++;
assert.throws(()=>report(snapshot('f',data,new Set()),view(snapshot('f',data,new Set()))));tests++;
for(const format of ['summary','detailed']){
 const r=report(s,v,{format,locale:'es'});eq(r.cover,format==='detailed');eq(Boolean(r.rows),format==='detailed');
 assert.doesNotMatch(JSON.stringify({s,r}),/PRIVATE FULL NAME|PRIVATE LICENSE|private@test\.invalid|foreign/);tests++;
 const pdf=await financePdf(r),doc=await PDFDocument.load(await pdf.arrayBuffer());assert.ok(doc.getPageCount()>=(format==='detailed'?2:1));tests++;
 eq(Math.round(doc.getPage(0).getWidth()),595);
}
for(const locale of ['es','en','fr','pt','it','de','th','fil'])for(const k of keys){assert.ok(copy(k,locale),locale+' '+k);tests++;}
console.log('PASS',tests,'authorized snapshot, filters, aggregate-only reports, generated PDFs, eight languages');
