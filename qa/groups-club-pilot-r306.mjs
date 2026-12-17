import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const {PGlite}=await import(process.env.KX_QA_DEPS?pathToFileURL(path.resolve(process.env.KX_QA_DEPS,'node_modules/@electric-sql/pglite/dist/index.js')):'@electric-sql/pglite');

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [director,member,outsider,minor,unknown,withdrawn,club,club2]=[1,2,3,4,5,6,101,102].map(id);
const db=new PGlite();
const sql=await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20261217185000_kx_groups_staged_r299.sql',import.meta.url),'utf8');

await db.exec(`
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
$$;
create table public.clubes(id uuid primary key,activo boolean not null default true);
create table public.perfiles(id uuid primary key,nombre text,apellidos text);
create table public.miembros_club (club_id uuid,perfil_id uuid,rol text,activo boolean);
create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);
`);
await db.exec(sql);
const q=async(s,params=[])=>await db.query(s,params);
const acting=async(user,role='authenticated')=>{
  await db.exec('reset role');
  await q("select set_config('request.jwt.claim.sub',$1,false)",[user||'']);
  await db.exec('set role '+role);
};
const call=async(action,fields={},scopeId=club,scopeKind='club')=>{
  const result=await q('select public.app_kx_group_command_r299($1,$2) as value',
    [action,JSON.stringify({scopeKind,scopeId,...fields})]);
  return result.rows[0].value;
};
const forbidden=async(f)=>assert.rejects(f,e=>e.code==='42501');
const insertMembers=async()=>{
  for(const [person,name,born] of [
    [director,'Ana','1985-01-02'],[member,'Leo','1994-01-02'],[outsider,'Eva','1986-01-02'],
    [minor,'Menor','2016-01-02'],[unknown,'Sin fecha',null],[withdrawn,'Inactivo','1991-01-02']
  ]){
    await q('insert into auth.users values($1)',[person]);
    await q("insert into public.perfiles values($1,$2,'Ejemplo')",[person,name]);
    if(born) await q('insert into public.kombax_account_private_r117 values($1,$2)',[person,born]);
    await q('insert into public.miembros_club values($1,$2,$3,$4)',
      [person===outsider?club2:club,person,person===director?'direccion':'alumno',person!==withdrawn]);
  }
};

await test('Grupos r299: staged permissions and scoped journeys',async(t)=>{
  try{
    await t.test('staged deployment has no grants and no enrolled scope',async()=>{
      assert.equal((await q('select count(*)::int as n from kx_groups_r299.scopes')).rows[0].n,0);
      for(const role of ['anon','authenticated','service_role']){
        await acting(director,role);
        await forbidden(()=>call('rooms'));
        await forbidden(()=>q('select * from kx_groups_r299.messages'));
      }
    });
    await db.exec('reset role');
    await q('insert into public.clubes(id) values($1),($2)',[club,club2]);
    await insertMembers();
    // Fixture-only grants and scope enrollment. These statements are not shipped in the migration.
    await db.exec('grant execute on function public.app_kx_group_command_r299(text,jsonb) to authenticated');
    await q("insert into kx_groups_r299.scopes values ('club',$1,true),('club',$2,false),('federation',$1,true),('event',$1,true),('brand',$1,true)",[club,club2]);

    let notice,group,second,post,reply;
    await t.test('scope, member eligibility, organization gates and no direct table access',async()=>{
      for(const user of [null,outsider,minor,unknown,withdrawn]){
        await acting(user);
        await forbidden(()=>call('rooms'));
      }
      await acting(outsider); await forbidden(()=>call('rooms',{},club2));
      await acting(director);
      for(const kind of ['federation','event','brand']) await forbidden(()=>call('rooms',{},club,kind));
      await forbidden(()=>q('select * from kx_groups_r299.rooms'));
      assert.deepEqual(await call('rooms'),{rooms:[],canManage:true});
    });
    await t.test('official announcement, private group invitation, personal muting',async()=>{
      await acting(director);
      notice=(await call('create',{kind:'notices',name:'Avisos oficiales'})).id;
      group=(await call('create',{kind:'group',name:'Muay Thai',audience:'invited'})).id;
      second=(await call('create',{kind:'group',name:'Boxeo',audience:'scope'})).id;
      post=(await call('send',{roomId:group,body:'Horario de prueba',requestId:id(1000)})).id;
      assert.equal((await call('send',{roomId:group,body:'Horario de prueba',requestId:id(1000)})).id,post);
      await assert.rejects(()=>call('send',{roomId:group,body:'Otro texto',requestId:id(1000)}),/GROUPS_REQUEST_CONFLICT/);
      await call('send',{roomId:notice,body:'Aviso de prueba',requestId:id(1001)});
      await acting(member);
      assert.equal((await call('rooms')).rooms.length,2);
      await forbidden(()=>call('history',{roomId:group}));
      await forbidden(()=>call('send',{roomId:notice,body:'Esto no se publica',requestId:id(1002)}));
      await acting(director);
      for(const person of [minor,outsider,withdrawn]) await forbidden(()=>call('invite',{roomId:group,memberId:person}));
      await call('invite',{roomId:group,memberId:member});
      await acting(member);
      assert.equal((await call('history',{roomId:group})).messages[0].body,'Horario de prueba');
      await call('mute',{roomId:group});
      assert.equal((await call('rooms')).rooms.find(r=>r.id===group).muted,true);
      await call('unmute',{roomId:group});
      assert.equal((await call('rooms')).rooms.find(r=>r.id===group).muted,false);
    });
    await t.test('replies, likes, moderation, pinning and private delivery',async()=>{
      await acting(member);
      await forbidden(()=>call('send',{roomId:second,body:'Fuera del hilo',requestId:id(1003),replyTo:post}));
      reply=(await call('send',{roomId:group,body:'Entendido',requestId:id(1003),replyTo:post})).id;
      await call('like',{roomId:group,messageId:post});
      await call('like',{roomId:group,messageId:post});
      assert.deepEqual((await call('history',{roomId:group})).messages.map(m=>[m.id,m.reply_to,m.likes]),[[reply,post,0],[post,null,1]]);
      await call('unlike',{roomId:group,messageId:post});
      await forbidden(()=>call('pin',{roomId:group,messageId:post}));
      await call('report',{roomId:group,messageId:post,reason:'otro',detail:'Ensayo ficticio'});
      await call('report',{roomId:group,messageId:post,reason:'otro',detail:'Duplicado'});
      await forbidden(()=>q('select * from kx_groups_r299.reports'));
      await acting(director);
      await call('pin',{roomId:group,messageId:post});
      assert.ok((await call('history',{roomId:group})).messages.find(m=>m.id===post).pinned_at);
      await call('edit',{roomId:group,messageId:post,body:'Horario corregido'});
      await db.exec('reset role');
      assert.deepEqual((await q('select evidence,detail from kx_groups_r299.reports')).rows,[{evidence:'Horario de prueba',detail:'Ensayo ficticio'}]);
    });
    await t.test('blocking suppresses content and references in both directions',async()=>{
      await acting(member);
      await call('block',{roomId:group,messageId:post});
      assert.deepEqual((await call('history',{roomId:group})).messages.map(m=>[m.id,m.reply_to]),[[reply,null]]);
      await acting(director);
      assert.deepEqual((await call('history',{roomId:group})).messages.map(m=>m.id),[post]);
      await acting(member);
      await call('unblock',{roomId:group,memberId:director});
      assert.equal((await call('history',{roomId:group})).messages.length,2);
    });
    await t.test('archiving freezes writes and access revocation is immediate',async()=>{
      await acting(director);
      await call('archive',{roomId:group});
      await acting(member);
      assert.equal((await call('history',{roomId:group})).canPost,false);
      await forbidden(()=>call('send',{roomId:group,body:'No se publica',requestId:id(1004)}));
      await db.exec('reset role');
      await q('update public.miembros_club set activo=false where perfil_id=$1',[member]);
      await acting(member); await forbidden(()=>call('history',{roomId:group}));
      await acting(director);
      await db.exec('reset role');
      await q('update public.clubes set activo=false where id=$1',[club]);
      await acting(director); await forbidden(()=>call('rooms'));
    });
  }finally{await db.close();}
});



import {clubGroupAccess} from '../web/js/modules/club-group-access.js';
await test('R306 real UI adapter to persistent club RPC: two separate actors and revocation',async()=>{
 const p=new PGlite(),q=(s,a=[])=>p.query(s,a);
 try{
 await p.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.clubes(id uuid primary key,activo boolean not null default true);
 create table public.perfiles(id uuid primary key,nombre text,apellidos text);
 create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);
 create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);`);
 await p.exec(sql);
 await p.exec(await fs.readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20261217193500_kx_groups_club_pilot_r306.sql',import.meta.url),'utf8'));
 await q('insert into public.clubes(id) values($1),($2)',[club,club2]);
 for(const [uid,name,which,role] of [[director,'Dirección demo',club,'direccion'],[member,'Socio demo',club,'alumno'],[outsider,'Otro club',club2,'alumno']]){
  await q('insert into auth.users values($1)',[uid]);await q('insert into public.perfiles values($1,$2,null)',[uid,name]);
  await q("insert into public.kombax_account_private_r117 values($1, date '1995-02-02')",[uid]);
  await q('insert into public.miembros_club values($1,$2,$3,true)',[which,uid,role]);
 }
 const api=(uid)=>{const run=async(name,args)=>{
  await p.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await p.exec('set role authenticated');
  return name==='app_kx_group_available_r306'?(await q('select public.app_kx_group_available_r306($1) as value',[args.p_club_id])).rows[0].value
  :(await q('select public.app_kx_group_command_r299($1,$2) as value',[args.p_action,JSON.stringify(args.p_params)])).rows[0].value;
 };return clubGroupAccess(club,{globalReadRpc:run,globalWriteRpc:run});};
 const a=api(director),b=api(member),c=api(outsider);
 assert.equal(await a.available(),false);
 await forbidden(()=>a.command('rooms'));
 await p.exec('reset role');await q("insert into kx_groups_r299.scopes values ('club',$1,true)",[club]);
 assert.equal(await a.available(),true);assert.equal(await b.available(),true);assert.equal(await c.available(),false);
 const notice=(await a.command('create',{kind:'notices',name:'Avisos oficiales'})).id;
 await a.command('send',{roomId:notice,body:'Horario del sábado',requestId:id(1001)});
 assert.deepEqual((await b.command('history',{roomId:notice})).messages.map(m=>m.body),['Horario del sábado']);
 await forbidden(()=>b.command('send',{roomId:notice,body:'Sin permiso',requestId:id(1002)}));
 const room=(await a.command('create',{kind:'group',audience:'scope',name:'Equipo'})).id;
 const mid=(await b.command('send',{roomId:room,body:'Confirmo asistencia',requestId:id(1003)})).id;
 await a.command('send',{roomId:room,body:'Perfecto',requestId:id(1004),replyTo:mid});
 const persisted=(await api(member).command('history',{roomId:room})).messages;
 assert.deepEqual(persisted.map(m=>[m.body,m.reply_to,m.mine]),[['Perfecto',mid,false],['Confirmo asistencia',null,true]]);
 await p.exec('reset role');await q('update public.miembros_club set activo=false where perfil_id=$1',[member]);
 assert.equal(await b.available(),false);await forbidden(()=>b.command('history',{roomId:room}));
 }finally{await p.close();}
});

