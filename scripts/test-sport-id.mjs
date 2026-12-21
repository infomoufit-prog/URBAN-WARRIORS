import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sportIdRolesFor,sportIdMayRequestHigher,sportIdActive,sportIdNumber,sportIdLink,sportIdBadgeHtml} from '../web/js/core/sport-id-model.js';
const p={tipo:'profesional',estado:'activo',verificacion_estado:'verificado'};
assert.deepEqual(sportIdRolesFor(p),['coach','referee','trainer','manager','professional']);
assert.deepEqual(sportIdRolesFor(null,{athlete:true}),['member','athlete']);
assert.equal(sportIdMayRequestHigher(p),true);assert.equal(sportIdMayRequestHigher({...p,verificacion_estado:'no_iniciada'}),false);
assert.deepEqual(sportIdRolesFor({tipo:'federacion'}),[]);
const card={id:'01234567-89ab-4cde-8123-456789abcdef',token:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',tier:'sport',state:'active',expires_at:'2027-12-21'};
assert.equal(sportIdNumber(card.id),'0123456789AB4CDE');assert.equal(sportIdLink(card.token),'https://kombax.es/sport-id.html#'+card.token);assert.equal(sportIdActive(card,Date.parse('2026-12-21')),true);assert.equal(sportIdActive({...card,state:'revoked'},Date.parse('2026-12-21')),false);assert.equal(sportIdBadgeHtml({tier:'<script>'}),'');
const sql=readFileSync(new URL('../supabase/deploy/sport_id_v1_REVIEW.sql',import.meta.url),'utf8');
assert.match(sql,/account_id uuid primary key/);assert.match(sql,/enable row level security/);assert.match(sql,/tier text not null default 'sport'/);assert.match(sql,/to service_role/);assert.match(sql,/c.show_badge and c.state='active'/);assert.match(sql,/case when c.share_name then c.name else null end/);
const ui=readFileSync(new URL('../web/js/ui/sport-id.js',import.meta.url),'utf8');assert.match(ui,/width:54mm;height:85\.6mm/);assert.match(ui,/@page\{size:A4 portrait/);assert.match(ui,/kx_sport_id_verify_v1/);assert.match(ui,/KOMBAX_BRAND\.symbolWhite/);
for(const l of ['es','en','fr','pt','it','de','th','fil']){const c=(await import('../web/js/i18n/locales/'+l+'/profile.js')).default.sportId;assert.ok(c?.intro&&c?.adultPolicy&&c?.preview&&c?.print&&c?.role_coach);}
console.log('PASS Sport ID: role eligibility, unique credential, privacy guards, printable dimensions and translations');
