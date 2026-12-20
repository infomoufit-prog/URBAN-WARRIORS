import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
for(const p of ['web/js/modules/kombax-events.js','web/js/modules/finance.js','web/js/modules/showcase.js','web/js/modules/training.js','web/js/modules/groups-members.js','web/js/core/repositories.js']){
 execFileSync(process.execPath,['--check',p],{stdio:'inherit'});
}
const event=read('web/js/modules/kombax-events.js');
const finance=read('web/js/modules/finance.js');
const repo=read('web/js/core/repositories.js');
const training=read('web/js/modules/training.js');
const edge=read('supabase/functions/payment-reminder-test-r335/index.ts');
const migration=read('supabase/deploy/r335_payment_reminder_sandbox_REVIEW.sql');
const storage=read('supabase/deploy/r335_event_public_visuals_REVIEW.sql');
assert.match(event,/rol:role/);
assert.match(finance,/repos\.reminders\.test\(requestId\)/);
assert.doesNotMatch(finance,/repos\.reminders\.process\(/);
assert.match(repo,/payment-reminder-test-r335/);
// Production RLS v085 counts the folders, not the filename.
const restrictedPathSource=repo.split('\n').find(line=>line.includes("restricted?'post/':''"));
assert.ok(restrictedPathSource&&restrictedPathSource.includes('/social/'),'restricted post uses an extra directory without changing the public path');
assert.match(training,/renderAttendance\(preferredSessionId/);
assert.match(read('web/js/modules/groups-members.js'),/changeReview\('\.document-pre','pendiente_documentacion'\)/);
assert.match(read('supabase/deploy/r335_preinscripcion_review_REVIEW.sql'),/for update/);
assert.match(edge,/auth\.getUser/);
assert.doesNotMatch(edge,/procesar_avisos_cobro/);
assert.match(migration,/aviso_cobro_test/);
assert.match(storage,/app_kombax_evento_puede_gestionar_v160/);
console.log('R335 syntax and static contracts passed; no network calls, real payments, SQL execution or provider delivery.');
