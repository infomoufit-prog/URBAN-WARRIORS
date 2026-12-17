import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.KX_TEST_PGLITE||'@electric-sql/pglite');
const db=new PGlite();
const a='00000000-0000-4000-8000-000000000001', b='00000000-0000-4000-8000-000000000002';
const provision="select public.kx_hq_provision_grant_r306($1,'dot','https://fixture.invalid','fixture-sub','fixture-hq',array['general'],array['read'],now()+interval '1 day') id";
const access=(subject='fixture-sub',channel='general',scope='read',expiry='5 minutes')=>db.query("select public.kx_hq_check_transport_r306('https://fixture.invalid',$1,'fixture-hq',now()+$4::interval,$2,$3) id",[subject,channel,scope,expiry]);
try{
 await db.exec("create role anon;create role authenticated;create role service_role;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;create table public.kombax_platform_admins(perfil_id uuid primary key,nivel text,activo boolean)");
 await db.query("insert into public.kombax_platform_admins values ($1,'owner',true),($2,'owner',true)",[a,b]);
 await db.exec(await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20261217225500_kombax_hq_agent_grants_r306.sql',import.meta.url),'utf8'));
 await db.exec('set role authenticated');
 await assert.rejects(db.query(provision,[a]),/permission denied/);
 await db.exec('set role service_role');
 const id=(await db.query(provision,[a])).rows[0].id;
 for(const args of [['other'],['fixture-sub','marketing'],['fixture-sub','general','publish'],['fixture-sub','general','read','-1 second'],['fixture-sub','general','read','1 hour']])await assert.rejects(access(...args),/unavailable/);
 assert.equal((await access()).rows[0].id,id);
 await assert.rejects(db.query('delete from public.kx_hq_agent_audit_r306'),/permission denied/);
 await db.exec('set role authenticated');
 await db.query("select set_config('qa.uid',$1,false)",[b]);
 await assert.rejects(db.query('select public.kx_hq_owner_grants_r306($1)',[id]),/unavailable/);
 await db.query("select set_config('qa.uid',$1,false)",[a]);
 await db.query('select public.kx_hq_owner_grants_r306($1)',[id]);
 await db.exec('set role service_role');
 await assert.rejects(access(),/unavailable/);
 await db.exec('reset role');
 assert.deepEqual((await db.query('select action from public.kx_hq_agent_audit_r306 order by happened_at')).rows.map(r=>r.action),['provisioned','transport_allowed:read','revoked']);
 console.log('PASS HQ staged grant RPCs: immutable subject, channel/scope, credential expiry, owner revocation, append-only audit.');
}finally{await db.close();}
