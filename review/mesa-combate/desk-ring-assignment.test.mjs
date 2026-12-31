import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const {openIsolatedPg,waitForLock}=await import(process.env.KX_PG_HELPER||'../../scripts/test-embedded-pg-helper.mjs');if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Real local PostgreSQL required');
const {db,secondConnection:second}=await openIsolatedPg({label:'kx-ring-race'});assert(second);
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0'), [org,club,event,oa,ob,judge,ticket,r,b,fa,fb,fc,evt2,foreign]=Array.from({length:14},(_,i)=>id(i+1));
let seq=40,n=0;
const act=(c,a)=>c.query("select set_config('demo.actor',$1,false)",[a]);
const state=s=>db.exec(s);
const rpc=(conn=db,op='list',p={},ev=event,c=club)=>conn.query('select public.app_kx_fight_desk_review($1,$2,$3,$4,$5::jsonb) as v',['events',ev,c,op,JSON.stringify(p)]).then(q=>q.rows[0].v);
const assign=(op='list',p={},conn=db,ev=event,c=club)=>conn.query('select public.app_kx_fight_desk_assignments_review($1,$2,$3,$4::jsonb) as v',[ev,c,op,JSON.stringify(p)]).then(q=>q.rows[0].v);
const payload=(actor,ring,duty='ring_manager',revision=0)=>({actor,ring,duty,revision,request:id(++seq),confirm:true});
const start=(f)=>({fight:f,revision:0,request:id(++seq),decision:null});
const ck=async(label,fn)=>{await fn();n++;console.log('PASS',label)};
try{
await db.exec(`create role anon;create role authenticated;create role service_role;
create schema auth;create schema kx_event_publication_private;create schema kx_event_staff_20235;create schema kx_event_ops_20235;create schema kombax_commercial;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('demo.actor',true),'')::uuid$$;
create function kx_event_publication_private.session_live() returns boolean language sql as $$select auth.uid() is not null$$;
create function kx_event_staff_20235.account_ok(uuid) returns boolean language sql as $$select $1 is not null$$;
create function kombax_commercial.active_plan_r64(text,uuid) returns text language sql as $$select case when $1='club' and $2='${club}' then 'premium' end$$;
create function kx_event_ops_20235.organizer(uuid,uuid) returns boolean language sql as $$select $1 in('${event}','${evt2}') and $2='${org}' and auth.uid()=$2$$;
create function public.app_puede_gestionar_eventos_v033(uuid) returns boolean language sql as $$select false$$;
create table kx_event_staff_20235.grants(event_id uuid,actor uuid,revoked_at timestamptz,role_code text,invite_id uuid,granted_at timestamptz,primary key(event_id,actor,role_code));
create function kx_event_staff_20235.roles(uuid,uuid) returns text[] language sql as $$select coalesce(array_agg(g.role_code),array[]::text[]) from kx_event_staff_20235.grants g where g.event_id=$1 and g.actor=$2 and g.revoked_at is null$$;
create table perfiles(id uuid primary key,nombre text,apellidos text);
create table miembros_club(club_id uuid,perfil_id uuid,activo bool,rol text,coordinacion bool);
create table eventos_competicion(id uuid,club_id uuid,ciclo_estado text,estado text,nombre text);
create table kombax_eventos_publicos(id uuid primary key,creador_tipo text,creador_club_id uuid,estado text,nombre text);
create table evento_combates(id uuid,evento_id uuid,club_id uuid,participante_a_id uuid,participante_b_id uuid,tatami_ring text,estado text,ganador_participante_id uuid,resultado text,orden int,categoria_texto text);
create table kombax_evento_combates_publicos(id uuid primary key,evento_id uuid,participante_a_id uuid,participante_b_id uuid,tatami_ring text,estado text,ganador_participante_id uuid,resultado text,resultado_estado text default 'pendiente',orden int,categoria text);
create table evento_participantes(id uuid,club_id uuid,evento_id uuid,estado text,nombre text,apellidos text);
create table demo_reg(id uuid,event uuid,eligible bool);
create function kx_event_ops_20235.registrations(uuid) returns table(id uuid,name text) language sql as $$select r.id,'Persona de muestra'::text from public.demo_reg r where r.event=$1 and eligible$$;
insert into miembros_club values('${club}','${org}',true,'direccion',false);
insert into kombax_eventos_publicos values('${event}','club','${club}','en_curso','DEMO Evento'),('${evt2}','club','${club}','en_curso','DEMO Otro');
insert into demo_reg values('${r}','${event}',true),('${b}','${event}',true),('${r}','${evt2}',true),('${b}','${evt2}',true);
insert into kombax_evento_combates_publicos(id,evento_id,participante_a_id,participante_b_id,tatami_ring,estado,orden) values
('${fa}','${event}','${r}','${b}','Ring A','confirmado',1),('${fb}','${event}','${r}','${b}',' Ring B ','confirmado',2),('${fc}','${event}','${r}','${b}',' ring a ','programado',3),('${foreign}','${evt2}','${r}','${b}','Ring A','programado',1);
insert into perfiles values('${oa}','Encargado A','Muestra'),('${ob}','Encargado B','Muestra'),('${judge}','Juez','Muestra'),('${ticket}','Taquilla','Muestra');
insert into kx_event_staff_20235.grants values
('${event}','${oa}',null,'event_fight_registry','${id(30)}','2026-01-01Z'),('${event}','${ob}',null,'event_fight_registry','${id(31)}','2026-01-01Z'),('${event}','${judge}',null,'event_fight_registry','${id(32)}','2026-01-01Z'),('${event}','${ticket}',null,'box_office','${id(33)}','2026-01-01Z');`);
await db.exec(await readFile(new URL('./desk-connected-review.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('./desk-ring-assignment-review.sql',import.meta.url),'utf8'));
await act(db,org);await state("update kx_mesa_review.gate set enabled=true");
await ck('default legacy preserves prior off-state; assignment API inaccessible',async()=>{await assert.rejects(assign(),/RING_DENIED/);await act(db,oa);assert.equal((await rpc()).rows.length,3);await act(db,org)});
await state("update kx_mesa_ring_review.config set mode='assigned',activated=true");
await ck('organizer central sees every bout; unassigned team sees no event/rows',async()=>{const v=await rpc();assert.equal(v.rows.length,3);assert.equal(v.can_assign,true);await act(db,oa);await assert.rejects(rpc(),/RING_DENIED/);assert.equal((await rpc(db,'index',{},null,null)).events.length,0);await act(db,org)});
await ck('assignment requires existing event fight role, exact ring and explicit confirmation',async()=>{await assert.rejects(assign('assign',payload(ticket,'Ring A')),/RING_ASSIGNMENT_DENIED/);await assert.rejects(assign('assign',payload(oa,'nonexistent')),/RING_ASSIGNMENT_DENIED/);await assert.rejects(assign('assign',{...payload(oa,'Ring A'),confirm:false}),/RING_INVALID/)});
const pa=payload(oa,' Ring A ');await ck('assign exact ring by organizer and idempotent retry',async()=>{let x=await assign('assign',pa);assert.equal(x.revision,1);assert.equal((await assign('assign',pa)).replayed,true);await assert.rejects(assign('assign',{...pa,ring:'ring b'}),/RING_CONFLICT/)});
await assign('assign',payload(ob,'Ring B'));await assign('assign',payload(judge,'ring a','judge'));
await ck('assigned operator receives only their own rows; judge read-only; staff cannot assign',async()=>{await act(db,oa);let v=await rpc();assert.deepEqual(v.rows.map(x=>x.id),[fa,fc]);assert(v.rows.every(x=>x.can_operate===true));assert.equal(v.can_present,false);await assert.rejects(assign(),/RING_DENIED/);await assert.rejects(rpc(db,'start',start(fb)),/RING_DENIED/);await assert.rejects(rpc(db,'start',start(foreign),evt2),/MESA_DENIED|RING_DENIED/);await act(db,judge);v=await rpc();assert.deepEqual(v.rows.map(x=>x.id),[fa,fc]);assert(v.rows.every(x=>x.can_operate===false));await assert.rejects(rpc(db,'start',start(fa)),/RING_DENIED/);await act(db,oa)});
await act(second,ob);
await db.exec('BEGIN');let wait;
try{await rpc(db,'start',start(fa));wait=rpc(second,'start',start(fb)).then(x=>({x}),error=>({error}));assert(await waitForLock(db,second));await db.exec('COMMIT');assert.equal((await wait).x.confirmed.operation,'start');n++;console.log('PASS two real ring managers concurrently start different rings, both succeed')}catch(e){await db.exec('ROLLBACK').catch(()=>{});if(wait)await wait.catch(()=>{});throw e}
await ck('exact ring filter before limit and central complete scope counts',async()=>{await act(db,org);await state("insert into kombax_evento_combates_publicos(id,evento_id,participante_a_id,participante_b_id,tatami_ring,estado,orden) select gen_random_uuid(),'"+event+"','"+r+"','"+b+"','Ring A','programado',i from generate_series(10,265)i");let v=await rpc();assert.equal(v.rows.length,250);assert.equal(v.total_visible,259);assert.equal(v.rows_limited,true);assert.equal(v.ring_counts.find(x=>x.ring==='ring b').live,1);v=await rpc(db,'list',{ring:'Ring B'});assert.equal(v.rows.length,1);assert.equal(v.rows[0].id,fb);assert.equal(v.total_visible,259);assert.equal(v.rows_limited,false);await act(db,oa);await assert.rejects(rpc(db,'list',{ring:'Ring B'}),/RING_DENIED/);await act(db,org);await state("delete from kombax_evento_combates_publicos where orden>=10");await act(db,oa)});
await ck('same ring cannot start second live bout',()=>assert.rejects(rpc(db,'start',start(fc)),/one_live/));
await ck('ring-specific results remain provisional; optimistic revision and central consolidated rows',async()=>{await assert.rejects(rpc(db,'finish',{fight:fa,revision:0,decision:'red',request:id(++seq)}),/MESA_STALE/);let v=await rpc(db,'finish',{fight:fa,revision:1,decision:'red',request:id(++seq)});assert.equal(v.confirmed.official,false);await act(db,org);v=await rpc();assert.equal(v.rows.filter(x=>x.state==='done').length,1);assert.equal(v.rows.filter(x=>x.state==='live').length,1);assert.equal(v.rows.filter(x=>x.state==='wait').length,1)});
await ck('revoking parent grant and regranting with different invitation does not revive assignment',async()=>{await state("update kx_event_staff_20235.grants set revoked_at=now() where actor='"+oa+"'");await act(db,oa);await assert.rejects(rpc(),/MESA_DENIED|RING_DENIED/);await act(db,org);await state("update kx_event_staff_20235.grants set revoked_at=null,invite_id='"+id(35)+"',granted_at=now() where actor='"+oa+"'");await act(db,oa);await assert.rejects(rpc(),/RING_DENIED/);await act(db,org);await assign('assign',payload(oa,'Ring A','ring_manager',1));await act(db,oa);assert.equal((await rpc()).rows.length,2)});
await act(db,org);await db.exec('BEGIN');wait=null;
try{await assign('revoke',payload(oa,'ring a','ring_manager',2));await act(second,oa);wait=rpc(second,'start',start(fc)).then(x=>({x}),error=>({error}));assert(await waitForLock(db,second));await db.exec('COMMIT');assert.match((await wait).error.message,/RING_DENIED/);n++;console.log('PASS revocation wins over waiting ring mutation')}catch(e){await db.exec('ROLLBACK').catch(()=>{});if(wait)await wait.catch(()=>{});throw e}
await act(db,ob);await db.exec('BEGIN');wait=null;
try{await rpc(db,'finish',{fight:fb,revision:1,request:id(++seq),decision:'blue'});wait=second.query("update kx_mesa_ring_review.config set mode='locked'").then(x=>({x}),error=>({error}));assert(await waitForLock(db,second));await db.exec('COMMIT');assert((await wait).x);n++;console.log('PASS ring emergency mode waits for accepted mutation before locking')}catch(e){await db.exec('ROLLBACK').catch(()=>{});if(wait)await wait.catch(()=>{});throw e}
await act(db,org);
await ck('locked emergency stops all delegated access, not organizer; cannot revert legacy',async()=>{await assert.rejects(state("update kx_mesa_ring_review.config set mode='legacy',activated=false"),/RING_NO_LEGACY_FALLBACK/);await act(db,ob);await assert.rejects(rpc(),/RING_DENIED/);await act(db,org);assert.equal((await rpc()).rows.length,3);await assert.rejects(assign(),/RING_DENIED/)});
await ck('no anonymous access, no raw assignments, no official write',async()=>{const q=(await db.query("select has_function_privilege('anon','public.app_kx_fight_desk_assignments_review(uuid,uuid,text,jsonb)','EXECUTE') as a,has_table_privilege('authenticated','kx_mesa_ring_review.assignments','SELECT') as t,(select count(*)::int from kombax_evento_combates_publicos where resultado_estado='oficial') as n")).rows[0];assert.deepEqual(q,{a:false,t:false,n:0})});
console.log(n+' native ring checks, three genuine multi-connection races, no remote DB');
}finally{await db.close()}
