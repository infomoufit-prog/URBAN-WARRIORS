// Run with Node >=20: node scripts/test-juvenile-boundary-oracle.mjs
import assert from 'node:assert/strict';
import {decideJuvenileDataApi as decide,decideJuvenileOtherSurface as other,JUVENILE_ROLE as role,SAFE_READ_PATH as read,SAFE_STATUS_PATH as status} from '../docs/qa/muse-20237/juvenile-policy-oracle.mjs';
let n=0;const eq=(a,b)=>{assert.equal(a,b);n++};
const base={registered:true,role,sessionLive:true,method:'POST',path:read,active:true,guardianCurrent:true,documentCurrent:true,sameMember:true,clubActive:true,memberActive:true,age:14};
const allowed=p=>decide({...base,...p}).allow;
eq(allowed({}),true);eq(allowed({age:15}),true);
for(const age of [0,13,16,17,18,40,null,undefined])eq(allowed({age}),false);
for(const k of ['active','guardianCurrent','documentCurrent','sameMember','clubActive','memberActive','sessionLive'])for(const v of [false,null,undefined])eq(allowed({[k]:v}),false);
for(const r of ['authenticated','anon','service_role','',null])eq(allowed({role:r}),false);
for(const path of ['/rpc/app_kombax_account_birth_date_set_r117','/rpc/kx_sid_issue_v3','/rpc/kx_sport_record_write_20236','/rpc/app_kombax_alumno_aceptar_r59','/rpc/app_kombax_club_link_resolve_r307','/rpc/app_kx_nutrition_report_20236','/rpc/app_kombax_create_pilot_club_core_r117','/rpc/app_kombax_member_identity_attach_r117','/rpc/app_kombax_direct_private_social_sync_r117','/rpc/stripe_checkout','/rpc/app_mutate_v160','/socios','/miembros_club','/notificaciones','/storage.objects','/rpc/kx_juvenile_self_context_v2/','/rpc/%6bx_juvenile_self_context_v2','/rpc/kx_juvenile_self_context_v2?x=1'])eq(allowed({path}),false);
for(const method of ['GET','PUT','PATCH','DELETE','HEAD','OPTIONS'])eq(allowed({method}),false);
eq(allowed({path:status,active:false}),true);eq(allowed({path:status,sessionLive:false}),false);eq(allowed({path:status,role:'authenticated'}),false);
eq(allowed({registered:false,role:'authenticated'}),true);eq(allowed({registered:false,role:'anon'}),true);eq(allowed({registered:false,role}),false);
for(const r of [role,'authenticated','anon','service_role'])eq(other({registered:true,role:r}),false);
eq(other({registered:false,role}),false);eq(other({registered:false,role:'authenticated'}),true);
console.log('PASS',n,'boundary policy oracle cases (not SQL, Auth or deployed flows)');
