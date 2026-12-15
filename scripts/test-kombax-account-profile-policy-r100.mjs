import assert from 'node:assert/strict';
import {accountProfilePolicy,canRequestAccountProfile} from '../web/js/core/account-profile-policy.js';
const policy=accountProfilePolicy;
const can=(p,type)=>canRequestAccountProfile(type,p);
const base=policy();
assert.equal(base.kind,'multifacet');
assert.equal(base.existing.length,0);
assert.deepEqual(base.allowed,['club','competidor','marca','federacion','profesional','media','espectador','miembro_familia']);
for(const type of ['marca','federacion','profesional','media','competidor']){
  const p=policy({profiles:[{tipo:type}]});
  assert.equal(can(p,type),false);
  assert.equal(can(p,'club'),true);
  assert.equal(can(p,'miembro_familia'),true);
}
const club=policy({managedClubs:[{club_id:'club-fixture'}]});
assert.equal(can(club,'club'),false);assert.equal(can(club,'marca'),true);assert.equal(can(club,'federacion'),true);
const combined=policy({managedClubs:[{club_id:'club-fixture'}],profiles:[{tipo:'marca'},{tipo:'federacion'}]});
assert.equal(can(combined,'club'),false);assert.equal(can(combined,'marca'),false);assert.equal(can(combined,'federacion'),false);assert.equal(can(combined,'competidor'),true);assert.equal(can(combined,'miembro_familia'),true);
assert.equal(can(policy({applications:[{tipo:'marca',estado:'submitted'}]}),'marca'),false);
for(const estado of ['rejected','withdrawn'])assert.equal(can(policy({applications:[{tipo:'marca',estado}]}),'marca'),true);
const linked=policy({memberships:[{modo:'tutor',estado:'activo'}]});
assert.equal(linked.member,true);assert.equal(can(linked,'marca'),true);
assert.equal(policy({memberships:[{modo:'alumno',estado:'pendiente'}]}).member,false);
assert.equal(can(policy({memberProfiles:[{id:'p-fixture'}]}),'espectador'),false);
assert.equal(can(policy({profiles:[{tipo:'espectador'}]}),'espectador'),false);
console.log('PASS policy R118 multifacet: neutral account, compatible roles, authorized relationships, no duplicate profiles or pending applications.');
