import fs from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';import assert from 'node:assert/strict';
const {PGlite}=await import(pathToFileURL(path.resolve(process.env.KX_QA_DEPS,'node_modules/@electric-sql/pglite/dist/index.js')));
const db=new PGlite();const read=p=>fs.readFile(p,'utf8');
try{
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 insert into auth.users values ('a868b306-c115-4700-a98d-000000000311','kx-grupos-director@example.invalid',now()),('a868b306-c115-4700-a98d-000000000312','kx-grupos-miembro@example.invalid',now());`);
 const boot=await read('qa/hosted-groups-prerequisites-r306.sql');await assert.rejects(()=>db.exec(boot),/pilot sandbox session marker/);await db.exec('rollback');
 await db.exec("select set_config('kombax.fixture_project','ltsqqpgsjmkyhxtgnsbx',false)");
 await db.exec(boot);await db.exec(boot);
 await db.exec(await read('supabase/migration_archive/R306_no_ejecutar/20261217185000_kx_groups_staged_r299.sql'));
 await db.exec(await read('supabase/migration_archive/R306_no_ejecutar/20261217193500_kx_groups_club_pilot_r306.sql'));
 await db.exec(await read('qa/hosted-groups-fixtures-r306.sql'));
 for(const suffix of ['311','312']){await db.exec("reset role;select set_config('request.jwt.claim.sub','a868b306-c115-4700-a98d-000000000"+suffix+"',false);set role authenticated");
 assert.equal((await db.query("select public.app_kx_group_available_r306('a868b306-c115-4700-a98d-000000000306') as ok")).rows[0].ok,true);
 await assert.rejects(()=>db.query('select * from public.kombax_account_private_r117'),e=>e.code==='42501');}
 console.log('PASS fixture guards and two authenticated sandbox subjects');
}finally{await db.close();}
