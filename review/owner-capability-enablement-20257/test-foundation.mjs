// Disposable exact SQL foundation test, NO production DB URL or data.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openIsolatedPg} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Real embedded PG required; never connect remotely');
const migration=await fs.readFile(new URL('./foundation.sql.reference',import.meta.url),'utf8');
const {db}=await openIsolatedPg({label:'kx-owner-cap-catalog'});
try {
  // Synthetic authority adapters only, not production authentication.
  await db.exec(`
create role anon;
create role authenticated;
create table public.kombax_platform_admins(perfil_id uuid primary key,nivel text not null check(nivel in('owner','admin')),activo boolean not null);
create schema auth;
create schema private;
create schema kx_event_publication_private;
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('kx.test_uid',true),'')::uuid $f$;
create function public.app_kombax_es_platform_admin_v055() returns boolean language sql stable as $f$ select coalesce(current_setting('kx.test_owner',true),'')='true' $f$;
create function private.kombax_security_owner_aal2_v149() returns boolean language sql stable as $f$ select coalesce(current_setting('kx.test_aal2',true),'')='true' $f$;
create function kx_event_publication_private.session_live() returns boolean language sql stable as $f$ select coalesce(current_setting('kx.test_live',true),'')='true' $f$;
grant usage on schema public to anon,authenticated;
`);
  await db.exec(migration);
  const gate=(await db.query('select enabled from kx_owner_function_catalog_review.gate where singleton')).rows[0];assert.equal(gate.enabled,false);
  const perms=(await db.query("select has_function_privilege('anon','public.app_kx_owner_function_catalog_review()','execute') anon, has_function_privilege('authenticated','public.app_kx_owner_function_catalog_review()','execute') auth,has_table_privilege('authenticated','kx_owner_function_catalog_review.gate','select,update') table_access")).rows[0];
  assert.deepEqual(perms,{anon:false,auth:false,table_access:false});
  assert.equal((await db.query('select count(*)::int as n from kx_owner_function_catalog_review.catalog()')).rows[0].n,23);
  await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/OWNER_AAL2_LIVE_SESSION_REQUIRED/);
  const actor="00000000-0000-4000-8000-000000000001";
  await db.query("insert into public.kombax_platform_admins values($1,'admin',true)",[actor]);
  await db.exec("select set_config('kx.test_uid','"+actor+"',false),set_config('kx.test_owner','true',false),set_config('kx.test_aal2','true',false),set_config('kx.test_live','true',false)");
  await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/OWNER_AAL2_LIVE_SESSION_REQUIRED/);
  await db.query("update public.kombax_platform_admins set nivel='owner' where perfil_id=$1",[actor]);
  await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/OWNER_FUNCTION_ENABLEMENT_UNAVAILABLE/);
  await db.exec('set role authenticated');
  await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/permission denied/);
  await db.exec('reset role');
  // Explicit disposable-only exercise of gate body; no production activation instructions.
  await db.exec("update kx_owner_function_catalog_review.gate set enabled=true where singleton");
  for(const field of ['kx.test_owner','kx.test_aal2','kx.test_live']){
    await db.query("select set_config($1,'false',false)",[field]);
    await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/OWNER_AAL2_LIVE_SESSION_REQUIRED/);
    await db.query("select set_config($1,'true',false)",[field]);
  }
  const out=(await db.query('select public.app_kx_owner_function_catalog_review() as out')).rows[0].out;
  assert.equal(out.review_only,true);assert.equal(out.mutation_allowed,false);assert.equal(out.features.length,23);
  assert.ok(out.features.every(x=>x.state==='integration_required'&&x.mutation_allowed===false));
  await db.exec('set role authenticated');
  await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/permission denied/);
  await db.exec('reset role');
  await db.exec('update kx_owner_function_catalog_review.gate set enabled=false where singleton');
  await assert.rejects(db.exec('select public.app_kx_owner_function_catalog_review()'),/OWNER_FUNCTION_ENABLEMENT_UNAVAILABLE/);
  console.log('PASS exact foundation, 23 catalog rows, RLS/no grant, role/AAL2/live/gate denials, synthetic read-only projection, no mutation');
}finally{await db.close()}
