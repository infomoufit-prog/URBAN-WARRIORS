import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
const sql=await readFile(new URL('../supabase/deploy/r330_group_image_bucket_REVIEW.sql',import.meta.url),'utf8');
const target='kx-group-images-r313';
const setup=async()=>{
  const db=new PGlite();
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create schema storage; create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]); create table storage.objects(id integer primary key,bucket_id text not null,name text); alter table storage.objects enable row level security; grant usage on schema storage to anon,authenticated,service_role; grant select,insert,update,delete on storage.objects to anon,authenticated,service_role; create policy legacy on storage.objects for all to anon,authenticated using(true) with check(true); insert into storage.buckets values ('legacy','legacy',true,1,array['text/plain']); insert into storage.objects values (1,'legacy','old');");
  return db;
};
test('additive, idempotent and isolates every direct client operation without changing pre-existing data',async()=>{
  const db=await setup();
  try{
    await db.exec(sql); await db.exec(sql);
    assert.deepEqual((await db.query('select * from storage.buckets where id=$1',[target])).rows,[{id:target,name:target,public:false,file_size_limit:2097152,allowed_mime_types:['image/webp']}]);
    await db.exec('set role service_role');
    await db.query('insert into storage.objects values (2,$1,$2)',[target,'private']);
    await db.exec('reset role');
    for(const role of ['anon','authenticated']){
      await db.exec('set role '+role);
      assert.deepEqual((await db.query('select id,name from storage.objects order by id')).rows,[{id:1,name:'old'}]);
      await assert.rejects(db.query('insert into storage.objects values (3,$1,$2)',[target,'rejected']),e=>e.code==='42501');
      assert.equal((await db.query('update storage.objects set name=$1 where id=2 returning id',['bad'])).rows.length,0);
      assert.equal((await db.query('delete from storage.objects where id=2 returning id')).rows.length,0);
      await assert.rejects(db.query('update storage.objects set bucket_id=$1 where id=1',[target]),e=>e.code==='42501');
      await db.exec('reset role');
    }
    assert.equal((await db.query('select name from storage.objects where id=2')).rows[0].name,'private');
    assert.equal((await db.query('select public from storage.buckets where id=$1',['legacy'])).rows[0].public,true);
  }finally{await db.close();}
});
test('existing incompatible public bucket aborts without overwriting it or creating a policy',async()=>{
  const db=await setup();
  try{
    await db.query('insert into storage.buckets values ($1,$1,true,2097152,array[$2])',[target,'image/webp']);
    await assert.rejects(db.exec(sql),/KX_GROUP_IMAGE_BUCKET_CONFIGURATION_MISMATCH/);
    await db.exec('rollback');
    assert.equal((await db.query('select public from storage.buckets where id=$1',[target])).rows[0].public,true);
    assert.equal((await db.query("select policyname from pg_policies where policyname='kx_group_images_r313_no_client'")).rows.length,0);
  }finally{await db.close();}
});
test('existing permissive guard with the same name aborts and rolls back bucket creation',async()=>{
  const db=await setup();
  try{
    await db.exec('create policy kx_group_images_r313_no_client on storage.objects for all to anon,authenticated using(true) with check(true)');
    await assert.rejects(db.exec(sql),/KX_GROUP_IMAGE_POLICY_CONFIGURATION_MISMATCH/);
    await db.exec('rollback');
    assert.equal((await db.query('select id from storage.buckets where id=$1',[target])).rows.length,0);
  }finally{await db.close();}
});

