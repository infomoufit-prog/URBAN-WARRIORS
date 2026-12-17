import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const {PGlite}=await import(process.env.KX_TEST_PGLITE||'@electric-sql/pglite');
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const who=async n=>db.query("select set_config('qa.uid',$1,false)",[n?id(n):'']);
const invoke=async (action,tid=null,target=null,scope=null,brief=null)=>(await db.query('select public.kx_hq_owner_queue_r280($1,$2,$3,$4,$5) v',[action,tid,target,scope,brief])).rows[0].v;
try{
 await db.exec("create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;create table public.kombax_platform_admins(perfil_id uuid primary key,nivel text,activo boolean)");
 await db.query("insert into public.kombax_platform_admins values ($1,'owner',true),($2,'owner',true),($3,'admin',true),($4,'owner',false)",[id(1),id(2),id(3),id(4)]);
 await db.exec(await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20261215202000_kombax_owner_agent_approvals_r280.sql',import.meta.url),'utf8'));
 for(const n of [null,3,4,5]){await who(n);await assert.rejects(invoke('list'),/NOT_AUTHORIZED/);}
 await who(1);const {id:tid}=await invoke('draft',null,'dot','planificacion','Demo');assert.equal((await invoke('list'))[0].state,'draft');
 await assert.rejects(invoke('draft',null,'dot','publish','Demo'));
 await who(2);assert.equal((await invoke('list')).length,0);await assert.rejects(invoke('approve',tid),/INVALID_TRANSITION/);
 await who(1);await invoke('approve',tid);assert.equal((await invoke('list'))[0].state,'approved');await assert.rejects(invoke('approve',tid),/INVALID_TRANSITION/);
 await db.query("update public.kx_hq_owner_tasks_r280 set approved_until=now()-interval '1 second' where id=$1",[tid]);assert.equal((await invoke('list'))[0].state,'expired');
 await invoke('revoke',tid);assert.deepEqual((await invoke('list'))[0].audit.map(x=>x.action),['revoke','approve','draft']);
 await assert.rejects(invoke('approve',tid),/INVALID_TRANSITION/);
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from public.kx_hq_owner_tasks_r280'),/permission denied/);await db.exec('reset role');
 await db.exec('set role anon');await assert.rejects(invoke('list'),/permission denied/);await db.exec('reset role');
 console.log('PASS Owner gate, scope, isolation, expiry, revocation, audit, direct access');
}finally{await db.close();}

