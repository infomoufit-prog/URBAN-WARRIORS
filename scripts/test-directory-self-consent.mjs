import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const r=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=r('supabase/deploy/directory_self_consent_v1_REVIEW.sql'),ui=r('web/js/ui/public-directory-consent.js');
assert.match(sql,/p_consent is distinct from true/);assert.match(sql,/p.fecha_nacimiento_verificada <=/);assert.match(sql,/google_opt_in_at=null/);assert.match(sql,/revoke all on kx_directory.self_publication_v1/);assert.match(sql,/self_withdraw_v1/);assert.match(ui,/v.consent!==true/);assert.match(ui,/kx_directory_profile_v1/);assert.match(r('web/js/modules/sport-directory.js'),/data-kx-directory-consent/);
for(const l of ['es','en','fr','pt','it','de','th','fil']){const c=(await import('../web/js/i18n/locales/'+l+'/profile.js')).default.sportId;assert.ok(c?.directoryConsent&&c?.directoryWithdraw&&c?.directoryEligibility);}
console.log('PASS Directory explicit self-consent, minimum data, withdrawal and localization contract');
