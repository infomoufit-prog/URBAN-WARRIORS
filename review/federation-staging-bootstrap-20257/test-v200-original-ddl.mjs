// Test canonical 9 historical CREATE TABLEs only with synthetic parent FK stubs.
// Not the current production baseline or a deployable schema. No remote URLs.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {openIsolatedPg} from '../../scripts/test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Requires pinned embedded PostgreSQL 17 module; no external DB accepted');
const extraction=spawnSync('python3',[fileURLToPath(new URL('./extract-v200-create.py',import.meta.url))],{encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
assert.equal(extraction.status,0,extraction.stderr);
const creates=JSON.parse(extraction.stdout);assert.equal(creates.length,9);
const ref=JSON.parse(await fs.readFile(new URL('./reference-schema.json',import.meta.url),'utf8'));
const {db}=await openIsolatedPg({label:'kx-v200-structure'});
try{
 // Stub only FK parent keys, no data, no production auth model. The nine tested tables are original provider code.
 await db.exec('create table public.perfiles(id uuid primary key);create table public.clubes(id uuid primary key);create table public.perfiles_kombax_directos(id uuid primary key);create table public.socios(id uuid primary key);create table public.kombax_capacidades(clave text primary key);');
 for(const item of creates){await db.exec(item.sql)}
 const local=(await db.query("select c.relname,(select count(*)::int from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped) cols,(select count(*)::int from pg_constraint p where p.conrelid=c.oid) constraints,(select count(*)::int from pg_constraint p where p.conrelid=c.oid and p.contype='f') fk from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname like 'kombax_federation_%_v200' order by c.relname")).rows;
 assert.equal(local.length,9);
 for(const t of local){
   const current=ref.relations.find(r=>r.schema_name==='public'&&r.object_name===t.relname);assert.ok(current?.present);
   assert.ok(t.cols>0&&t.constraints>0&&t.fk>0);
   const count=(await db.query('select count(*)::int as n from public.'+t.relname)).rows[0].n;
   assert.equal(count,0);
   console.log('PASS historical CREATE '+t.relname+' | columns '+t.cols+' / current '+current.columns.length+' | constraints '+t.constraints+' / current '+current.constraints.length+' | FK '+t.fk+' | 0 rows');
 }
 console.log('PASS exact 9 canonical historical CREATE statements on real PostgreSQL, synthetic FK parents only. Current full schema/RLS/function parity NOT certified.');
}finally{await db.close()}
