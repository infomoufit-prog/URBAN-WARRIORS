import {SPORT_ENROLLMENT_DESTINATION_ES_20247} from '../web/js/i18n/sport-enrollment-copy-20247.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import vm from 'node:vm';
import {enrollmentSheetPdf} from '../web/js/core/enrollment-sheet-pdf.js';
const source=fs.readFileSync('scripts/test-enrollment-pdf-pagination-20240-browser.cjs','utf8');
const demo=vm.runInNewContext('('+source.match(/const demoSnapshot=(\{[^\n]+\});/)[1]+')');
const sql=fs.readFileSync('docs/review/native-sport-scope-20247_REVIEW.sql','utf8');
assert.ok(sql.includes("'sport_destination','"+SPORT_ENROLLMENT_DESTINATION_ES_20247+"'"),'exact Spanish signed destination matches SQL');
const notices=[sql.match(/SELECT '([^']+)'::text/gi)[0],fs.readFileSync('supabase/deploy/core_2027_club_fighter_delegation_REVIEW.sql','utf8').match(/select '(Autorizo a este club, de forma opcional y revocable, a crear[^']+)'::text/i)[0],sql.match(/SELECT '([^']+)'::text/gi)[1]].map(v=>v.match(/'([^']+)'/)[1]);
const base={id:'11111111-2222-4333-8444-555555555555',snapshot:{...demo,minor:false,member_name:'Adulto Demo',version:'ES-20235.3',private_card_version:'ES-20235.1',sport_fiche_notice:notices[1],sport_private_portrait_notice:notices[0],sport_portrait_notice:notices[2],sport_destination:'Descubrir (acceso sin registro)'},prepared_at:'2026-12-29T18:00:00Z',link_active:false,state:'signed',signed_at:'2026-12-29T18:20:00Z',evidence_hash:'b'.repeat(64),strokes:[[[.1,.2],[.4,.7],[.9,.2]]],signer:{name:'Adulto Demo',relationship:'titular',terms_accepted:true,privacy_read:true,internal_image:true,public_image:false}};
let count=0;const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kx-native-pdf-'));
try{
for(const [a,b,c] of [[false,false,false],[true,false,false],[false,true,false],[true,true,false],[true,true,true]]){
 const row={...base,signer:{...base.signer,sport_fiche_public:a,sport_fiche_portrait_private:b,sport_fiche_portrait_public:c}};
 const raw=Buffer.from(await (await enrollmentSheetPdf(row)).arrayBuffer());const file=path.join(tmp,'proof.pdf');fs.writeFileSync(file,raw);
 const text=cp.execFileSync('pdftotext',['-layout',file,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
 for(const [i,choice] of [[0,b],[1,a],[2,c]]) assert.ok(text.includes(notices[i]+' '+(choice?'Sí, autorizo':'No autorizo')), 'exact notice and choice '+i);
 assert.ok(raw.toString().endsWith('%KOMBAX-EVIDENCE:'+base.evidence_hash+'\n'));count++;
}
const pending={...base,state:'pending',signer:null,strokes:null,signed_at:null,evidence_hash:null};
const pendingRaw=Buffer.from(await (await enrollmentSheetPdf(pending)).arrayBuffer());let f=path.join(tmp,'pending.pdf');fs.writeFileSync(f,pendingRaw);
const pendingText=cp.execFileSync('pdftotext',['-layout',f,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
for(const notice of notices)assert.ok(pendingText.includes(notice+' Sin decisión'));
assert.ok(!pendingRaw.includes(Buffer.from('%KOMBAX-EVIDENCE:')));count++;
await assert.rejects(enrollmentSheetPdf({...base,signer:{...base.signer,sport_fiche_public:false,sport_fiche_portrait_private:true,sport_fiche_portrait_public:true}}),/INTEGRITY/);count++;
await assert.rejects(enrollmentSheetPdf({...base,snapshot:{...base.snapshot,minor:true}}),/INTEGRITY/);count++;
await assert.rejects(enrollmentSheetPdf({...base,snapshot:{...base.snapshot,sport_destination:'Discover'}}),/INTEGRITY/);count++;
const legacy={...base,snapshot:{...demo,version:'ES-20235.1'},signer:{...base.signer}};const legacyRaw=Buffer.from(await (await enrollmentSheetPdf(legacy)).arrayBuffer());f=path.join(tmp,'legacy.pdf');fs.writeFileSync(f,legacyRaw);const legacyText=cp.execFileSync('pdftotext',[f,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');assert.ok(!legacyText.includes(notices[0]));assert.ok(legacyRaw.toString().endsWith('%KOMBAX-EVIDENCE:'+base.evidence_hash+'\n'));count++;
console.log('PASS '+count+' actual PDF render checks: explicit choices, pending marker, contradictory options, legacy');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
