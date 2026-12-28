import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const r=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=r('supabase/deploy/directory_self_consent_v1_REVIEW.sql'),v3=r('supabase/deploy/directory_save_publish_v3_REVIEW.sql'),ui=r('web/js/ui/public-directory-consent.js'),editor=r('web/js/modules/sport-directory.js');
assert.match(sql,/p_consent is distinct from true/);assert.match(sql,/p.fecha_nacimiento_verificada <=/);assert.match(sql,/google_opt_in_at=null/);assert.match(sql,/revoke all on kx_directory.self_publication_v1/);assert.match(sql,/self_withdraw_v1/);assert.match(ui,/openSportEditor\(\{id:profileId\},\{openPublish:true\}\)/);assert.match(ui,/state.session===viewer&&readWorkspaceLocation\(\)===space/);assert.match(editor,/data-kx-directory-consent/);assert.match(editor,/p_notice_version:publish\?SPORT_WEB_NOTICE_VERSION:null/);assert.match(editor,/privacy.href='\/privacy.html'/);assert.match(editor,/value:pub.full_card===true&&a.show_age===true/);assert.match(editor,/value:pub.full_card===true&&a.show_history===true/);assert.match(v3,/notice_v3_at=consent_at/);assert.match(v3,/p_notice_version is distinct from/);
const {sportPublicationCopy,sportPublicationReason,SPORT_WEB_NOTICE_VERSION}=await import('../web/js/i18n/sport-publication-copy.js');
for(const l of ['es','en','fr','pt','it','de','th','fil']){const c=(await import('../web/js/i18n/locales/'+l+'/profile.js')).default.sportId;assert.ok(c?.directoryConsent&&c?.directoryWithdraw&&c?.directoryEligibility);assert.equal(sportPublicationCopy(l).length,17);for(const reason of ['inactive','private_identity','verify_identity','adult_required','other_card','withdrawn'])assert.ok(sportPublicationReason(l,reason));}
assert.equal(SPORT_WEB_NOTICE_VERSION,'directory-public-v3-20261226');console.log('PASS existing publication safeguards and single-action versioned notice, all 8 locales.');

const {sportCreationCopy}=await import('../web/js/i18n/sport-creation-copy.js');
for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of ['title','selfAction','private'])assert.ok(sportCreationCopy(key,lang));
assert.match(sportCreationCopy('private','es'),/Descubrir sin cuenta.*Publicar ficha deportiva.*un paso.*foto pública.*por separado/);
assert.match(sportCreationCopy('selfAction','es'),/publicar ficha/);
assert.match(r('web/js/modules/sport-card-creation.js'),/C\('selfAction'\).*p.nombre_publico/);
for(const name of ['js/i18n/sport-creation-copy.js','js/modules/sport-card-creation.js'])assert.equal(r('web/'+name),r('android/app/src/main/assets/www/'+name));
console.log('PASS clarified public publication handoff and web portrait choice in all 8 locales; Android assets match web.');

const {clubFighterDelegationCopy}=await import('../web/js/i18n/club-fighter-delegation-copy.js');
for(const lang of ['es','en','fr','pt','it','de','th','fil'])for(const key of ['managerFlow','publishInDiscover','reviewPublication','published','grantSaved'])assert.ok(clubFighterDelegationCopy(key,lang));
assert.match(clubFighterDelegationCopy('managerFlow','es'),/propuesta privada.*Descubrir.*adulto.*verificada.*autorización vigente/);
assert.match(r('web/js/modules/sport-card-organizations.js'),/dataset\.fighterPublication/);
assert.match(r('web/js/modules/sport-card-organizations.js'),/readyToPublish=row\.eligibility==='eligible'&&row\.publication_ready!==false/);
assert.match(r('web/js/modules/sport-card-organizations.js'),/readyToPublish\?'publishInDiscover':'reviewPublication'/);
assert.match(r('web/js/modules/sport-card-organizations.js'),/submitText:D\('publishInDiscover'\).*kx_club_fighter_publish_v1/);
for(const name of ['js/i18n/club-fighter-delegation-copy.js','js/modules/sport-card-organizations.js','js/modules/groups-members.js'])assert.equal(r('web/'+name),r('android/app/src/main/assets/www/'+name));
console.log('PASS club publication CTA distinguished from private proposal, authorization gate and Android mirror.');
