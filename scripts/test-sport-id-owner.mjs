import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const r=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=r('supabase/deploy/sport_id_v1_REVIEW.sql'),ui=r('web/js/ui/sport-id-owner.js'),owner=r('web/js/modules/platform-admin.js');
assert.match(sql,/nivel='owner'/);assert.match(sql,/app_kombax_es_platform_admin_v055\(\)/);assert.match(sql,/SPORT_ID_SELF_REVIEW_DENIED/);assert.match(sql,/SPORT_ID_STALE_REVIEW/);assert.match(sql,/insert into kx_sport_id_private.reviews/);assert.match(ui,/p_expected_updated_at:c.updated_at/);assert.match(ui,/minLength:5,maxLength:500/);assert.match(owner,/owner-sport-id-content/);
for(const l of ['es','en','fr','pt','it','de','th','fil']){const c=(await import('../web/js/i18n/locales/'+l+'/profile.js')).default.sportId;assert.ok(c?.ownerApprove&&c?.ownerReject&&c?.ownerRevoke&&c?.ownerReason);}
console.log('PASS Sport ID Owner security contract, review UI and locales');
