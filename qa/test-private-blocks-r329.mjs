import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';
const {PGlite}=await import(pathToFileURL(path.resolve(process.env.KX_QA_DEPS,'node_modules/@electric-sql/pglite/dist/index.js')));
const id=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0');
const [direction,otherManager,outsider,minor,club,club2]=[1,2,3,4,50,51].map(id), invited=[10,11,12,13,14].map(id);
await test('private block RPC shares existing filtering and preserves club isolation',async()=>{
 const db=new PGlite(),q=(s,a=[])=>db.query(s,a);
 const p=async(action,args={},scope=club)=>{
  const x=await q('select public.app_kx_club_private_rooms_r329($1,$2,$3) as data',[scope,action,JSON.stringify(args)]);return x.rows[0].data;
 };
 const block=async (action,opts={})=>(await q('select public.app_kx_club_private_blocks_r329($1,$2,$3,$4,$5) as data',[opts.club||club,action,opts.roomId||null,opts.postId||null,opts.memberId||null])).rows[0].data;
 const act=async uid=>{await db.exec('reset role');await q("select set_config('request.jwt.claim.sub',$1,false)",[uid]);await db.exec('set role authenticated');};
 const nope=fn=>assert.rejects(fn,e=>e.code==='42501');
 const snapshot=async()=>JSON.stringify((await q(`select oid::text,relname,relacl::text,relrowsecurity from pg_class where relnamespace='kx_groups_r299'::regnamespace order by relname`)).rows);
 try{
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz);create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create table public.clubes(id uuid primary key,activo boolean not null default true);
 create table public.perfiles(id uuid primary key,nombre text,apellidos text);
 create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean);
 create table public.kombax_account_private_r117(perfil_id uuid,fecha_nacimiento date);`);
 for(const f of ['R299_FIXTURE_SOURCE.sql','R306_FIXTURE_SOURCE.sql'])await db.exec(await fs.readFile(new URL('./'+f,import.meta.url),'utf8'));
 await q('insert into public.clubes(id) values($1),($2)',[club,club2]);
 for(const [uid,role,where,dob] of [[direction,'direccion',club,'1985-01-01'],[otherManager,'direccion',club,'1985-01-01'],[outsider,'alumno',club2,'1985-01-01'],[minor,'alumno',club,'2020-01-01'],...invited.map(x=>[x,'alumno',club,'1991-01-01'])]){
   await q('insert into auth.users(id) values($1)',[uid]);await q("insert into public.perfiles values($1,'Cuenta','Ficticia')",[uid]);
   await q('insert into public.miembros_club values($1,$2,$3,true)',[where,uid,role]);await q('insert into public.kombax_account_private_r117 values($1,$2)',[uid,dob]);
 }
 await q("insert into kx_groups_r299.scopes values ('club',$1,true),('club',$2,false)",[club,club2]);
 const old=(action,args={})=>q('select public.app_kx_group_command_r299($1,$2) as data',[action,JSON.stringify({scopeKind:'club',scopeId:club,...args})]).then(x=>x.rows[0].data);
 await act(direction);
 const notice=(await old('create',{kind:'notices',name:'Aviso existente'})).id;
 await old('send',{roomId:notice,body:'Aviso anterior intacto',requestId:id(1000)});
 await act(invited[0]);const before=await old('history',{roomId:notice});await db.exec('reset role');
 const relations=await snapshot();
 const originalFunction=(await q("select pg_get_functiondef('public.app_kx_group_command_r299(text,jsonb)'::regprocedure) as def")).rows[0].def;
 await db.exec(await fs.readFile(new URL('../supabase/deploy/STAGED_private_club_rooms_r329.sql',import.meta.url),'utf8'));
 await db.exec(await fs.readFile(new URL('../supabase/deploy/STAGED_private_club_candidates_r329.sql',import.meta.url),'utf8'));
 await db.exec(await fs.readFile(new URL('../supabase/deploy/STAGED_private_club_blocks_r329.sql',import.meta.url),'utf8'));
 await act(direction);await nope(()=>p('list'));
 await db.exec('reset role');await q('insert into kx_private_club_rooms_r329.pilot values($1,true)',[club]);
 await act(direction);
 const options=(await q("select * from public.app_kx_club_private_candidates_r329($1,'cuen')",[club])).rows;
 assert.deepEqual(options.map(x=>x.id).sort(),[otherManager,...invited].sort());
 assert.deepEqual(Object.keys(options[0]),['id','name','role']);
 await act(invited[0]);await nope(()=>q("select * from public.app_kx_club_private_candidates_r329($1,'')",[club]));
 await db.exec('reset role');
 assert.equal(await snapshot(),relations);
 assert.equal((await q("select pg_get_functiondef('public.app_kx_group_command_r299(text,jsonb)'::regprocedure) as def")).rows[0].def,originalFunction);
 await act(invited[0]);assert.deepEqual(await old('history',{roomId:notice}),before);
 await act(direction);const create={title:'Solo cinco',memberIds:invited,requestId:id(1001)};
 const {id:roomId}=await p('create',create);assert.equal((await p('create',create)).id,roomId);
 const roster=await p('roster',{roomId});assert.deepEqual(roster.map(x=>x.id).sort(),[...invited].sort());
 await assert.rejects(()=>p('create',{...create,memberIds:[...invited,minor],requestId:id(3000)}),/PRIVATE_ROOM_INVALID/);
 const post={roomId,body:'Mensaje de prueba',requestId:id(1002)};
 const {id:postId}=await p('send',post);assert.equal((await p('send',post)).id,postId);
 await assert.rejects(()=>p('send',{...post,body:'Distinto'}),/PRIVATE_ROOM_REQUEST_CONFLICT/);
 for(const member of invited){await act(member);assert.equal((await p('list')).invitations[0].id,roomId);await nope(()=>p('history',{roomId}));await p('accept',{roomId});await nope(()=>p('decline',{roomId}));assert.equal((await p('history',{roomId}))[0].id,postId);}
 await p('like',{roomId,postId});await p('like',{roomId,postId});assert.equal((await p('history',{roomId}))[0].likes,1);
 await act(invited[0]);assert.deepEqual(await block('list'),[]);
 await assert.rejects(()=>block(null,{roomId,postId}),e=>e.code==='22023');
 await nope(()=>block('block',{club:club2,roomId,postId}));
 await nope(()=>block('block',{roomId,postId:id(8800)}));
 await block('block',{roomId,postId});await block('block',{roomId,postId});
 assert.equal((await block('list'))[0].id,direction);
 await act(otherManager);assert.deepEqual(await block('list'),[]);
 await nope(()=>block('block',{roomId,postId}));await block('unblock',{memberId:direction});
 await act(invited[0]);assert.equal((await block('list')).length,1);
 await db.exec('reset role');assert.equal((await q("select kx_groups_r299.visible_author('club',$1,$2,$3) as visible",[club,invited[0],direction])).rows[0].visible,false);
 await act(invited[0]);await block('unblock',{memberId:direction}); assert.deepEqual(await block('list'),[]);
 await act(direction);await nope(()=>block('block',{roomId,postId}));
 for(const who of [otherManager,outsider,minor]){await act(who);await nope(()=>p('history',{roomId}));await nope(()=>p('send',post));}
 await act(otherManager);assert.deepEqual((await p('list')).rooms,[]);await nope(()=>p('roster',{roomId}));await nope(()=>p('add',{roomId,memberId:otherManager}));
 await act(direction);await p('revoke',{roomId,memberId:invited[0]});
 await act(invited[0]);await nope(()=>p('history',{roomId}));await nope(()=>p('send',post));assert.deepEqual(await old('history',{roomId:notice}),before);
 await db.exec('reset role');await q('update public.miembros_club set activo=false where perfil_id=$1',[invited[1]]);
 await act(invited[1]);await nope(()=>p('history',{roomId}));
 await act(direction);await p('archive',{roomId});await act(invited[2]);await nope(()=>p('send',post));assert.equal((await p('history',{roomId})).length,1);
 await nope(()=>q('select * from kx_private_club_rooms_r329.rooms'));
 await db.exec('reset role');await q('update auth.users set deleted_at=clock_timestamp() where id=$1',[invited[3]]);
 await act(invited[3]);await nope(()=>p('list'));await nope(()=>p('history',{roomId}));await nope(()=>p('send',post));
 await act(direction);const afterSoftDelete=(await q("select id from public.app_kx_club_private_candidates_r329($1,'')",[club])).rows;
 assert.ok(!afterSoftDelete.some(x=>x.id===invited[3]));
 await db.exec('reset role');await q('delete from auth.users where id=$1',[invited[3]]);await act(invited[3]);await nope(()=>p('history',{roomId}));
 await db.exec('reset role');await q('delete from public.clubes where id=$1',[club]);await act(direction);await nope(()=>p('history',{roomId}));
 }finally{await db.close();}
});


