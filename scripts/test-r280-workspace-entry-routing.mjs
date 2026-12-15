import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {accountWorkspaceTargets,accountEntryDestination} from '../web/js/core/workspace-access.js';
import {chooseClubSpace,resolveClubSpaceRole} from '../web/js/core/club-workspaces.js';
import {has} from '../web/js/core/permissions.js';
const source=fs.readFileSync(new URL('../web/js/core/backend.js',import.meta.url),'utf8');
const gateway=fs.readFileSync(new URL('../web/js/modules/gateway.js',import.meta.url),'utf8');
const start=source.indexOf('async switchClub('),end=source.indexOf('async setPreferredLocale',start);
assert(start>=0&&end>start);
const order=[],prefs=new Map();
const ac='account-demo';
const global={id:ac,scope:'kombax'};
const rows=[{club_id:'club1',rol:'secretaria',coordinacion:true,activo:true},{club_id:'club1',rol:'familia',activo:true},{club_id:'club1',rol:'alumno',activo:true}];
const state={session:global,clearTenantState(){},setCapabilities(){}};
let fresh=rows;
const deps={chooseClubSpace,state,client:{session:{access_token:'fixture',user:{id:ac}}},invalidateCache(){},clearContractCache(){},selectClubSlug(){},
 async identityFromAuth(user,slug){const base={id:user.id,scope:'club',club_id:'club1',club:{slug},rol:'coordinacion',roles:['coordinacion','secretaria','familia','alumno'],memberships:fresh,club_space_facets:[]};order.push(['memberships',slug]);return {...base,rol:resolveClubSpaceRole(base,prefs.get(ac+':club1'))};},
 persistSession(s){state.session=s;order.push(['persist',s?.rol]);},
 writeClubSpacePreference(uid,cid,role){prefs.set(uid+':'+cid,role);order.push(['preference',role]);}
};
const code='({'+source.slice(start,end)+'async contract(s){order.push(["contract",s.rol]);}, async switchGlobal(){persistSession(global);}, async signOut(){throw Error("unexpected signout");}})';
const api=vm.runInNewContext(code,{...deps,order,global});
const profiles=[{id:'brand1',tipo:'marca',estado:'activo',nombre_publico:'Marca Demo'}];
const club={club_id:'club1',club:{slug:'club-demo',nombre:'Club Demo'},roles:['coordinacion','familia','alumno']};
const targets=accountWorkspaceTargets({profiles,clubs:[club]});
assert.equal(accountEntryDestination(targets).kind,'select');
assert.equal(targets.find(x=>x.type==='marca').id,'brand1');
assert.equal(targets.filter(x=>x.kind==='club').length,3);
await api.switchClub('club-demo',{role:'familia'});
assert.equal(state.session.id,ac);assert.equal(state.session.rol,'familia');assert.equal(has(state.session,'paymentAdmin'),false);
assert.deepEqual(order.map(x=>x[0]),['memberships','contract','persist','preference']);
assert.equal((await deps.identityFromAuth({id:ac},'club-demo')).rol,'familia','recarga conserva el contexto autorizado');
await api.switchClub('club-demo',{role:'coordinacion'});
assert.equal(state.session.rol,'coordinacion');
await api.switchClub('club-demo',{role:'alumno'});
assert.equal(state.session.rol,'alumno');
await api.switchGlobal();fresh=rows.filter(x=>x.rol!=='familia');
const failureAt=order.length;
await assert.rejects(api.switchClub('club-demo',{role:'familia'}),/no est/);
assert.equal(state.session.scope,'kombax');
assert(!order.slice(failureAt).some(x=>x[0]==='contract'||x[0]==='preference'),'no persistió un rol revocado');
assert.match(gateway,/data-kx-membership-mode=/);
assert.match(gateway,/mode==='tutor'\?'familia':mode==='alumno'\?'alumno'/);
assert.match(gateway,/backend\.switchClub\(target\.slug,\{role:target\.role\|\|null\}\)/);
console.log('PASS marca + club + familia: selección, recarga, límites, participante y revocación en sesión ficticia; sin Supabase real.');
