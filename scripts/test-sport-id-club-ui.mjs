import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sportIdClubEligibleRows,sportIdClubIssueResult} from '../web/js/core/sport-id-model.js';
const id='01234567-89ab-4cde-8123-456789abcdef',token='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const row={socio_id:id,name:'Test student',state:'eligible',fecha_nacimiento:'unnecessary'};
assert.deepEqual(sportIdClubEligibleRows({items:[null,row,row,{socio_id:token,name:'X',state:'revoked'},{socio_id:'bogus',name:'X',state:'eligible'}]}),[{socio_id:id,name:row.name,state:'eligible'}]);
assert.deepEqual(sportIdClubEligibleRows(null),[]);
const c={id,token,tier:'sport',requested_tier:'sport',role:'athlete',share_name:false,show_badge:false,state:'active',expires_at:'2030-01-01'};
const now=Date.parse('2029-01-01');
assert.equal(sportIdClubIssueResult(c,now),true);
for(const override of [{state:'revoked'},{tier:'pro'},{requested_tier:'advanced'},{share_name:true},{show_badge:true},{role:'member'},{expires_at:'2028-01-01'}])assert.equal(sportIdClubIssueResult({...c,...override},now),false);
const ui=readFileSync(new URL('../web/js/ui/sport-id.js',import.meta.url),'utf8'),members=readFileSync(new URL('../web/js/modules/groups-members.js',import.meta.url),'utf8');
assert.match(ui,/globalReadRpc\('kx_sport_id_club_eligible_v1',\{p_club:clubId\}\)/);
assert.match(ui,/globalWriteRpc\('kx_sport_id_club_issue_v1',\{p_club:clubId,p_socio:selected.socio_id\}\)/);
assert.match(ui,/eligible.get\(student.value\)/);
assert.match(ui,/state.session.club_id===clubId&&!state.session.support_mode&&has\(state.session,'member'\)/);
assert.match(members,/id="club-sport-id"/);
for(const l of ['es','en','fr','pt','it','de','th','fil']){
 const c=(await import('../web/js/i18n/locales/'+l+'/profile.js')).default.sportId;
 for(const k of ['adultPolicy','clubIssueIntro','clubIssue','clubStudent','clubChoose','clubPolicy','clubConfirm','clubUnavailable','clubEmpty','clubIssued','clubAlready'])assert.ok(c[k],l+': '+k);
 assert.match(c.adultPolicy,/16/);
}
console.log('PASS Sport ID club UI: valid server selection, minimal display data, exact RPC contract, guarded issuance, privacy/level validation and eight languages');
