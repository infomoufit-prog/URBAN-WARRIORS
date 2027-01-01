import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
const {db,secondConnection:second}=await openIsolatedPg({label:'kx-public-arena-routes'});
const read=name=>readFile(new URL('../'+name,import.meta.url),'utf8');
const source=await read('supabase/deploy/core_2027_event_exact_actor_REVIEW.sql');
const listing=source.match(/CREATE OR REPLACE FUNCTION public\.app_kx_public_events_explorer_r316[\s\S]*?\n\$function\$\s*;/)[0]; // exact deployed list body
const review=await read('supabase/deploy/core_2027_public_arena_routes_20257_REVIEW.sql'),rollback=await read('supabase/rollbacks/core_2027_public_arena_routes_20257_ROLLBACK.sql');
const id=n=>'77000000-0000-4000-8000-'+String(n).padStart(12,'0'),v=n=>"'"+id(n)+"'",q=(sql,params)=>db.query(sql,params),run=sql=>db.exec(sql);
try{
await run(`create role anon;create role authenticated;create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;
create schema kx_event_publication_private;create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select coalesce(current_setting('fixture.live',true),'yes')='yes'$$;
create schema kx_public_explorer_r316;create table kx_public_explorer_r316.modes(kind text,enabled bool);insert into kx_public_explorer_r316.modes values('events',true);
create table public.kombax_eventos_publicos(id uuid primary key,nombre text,tipo text,municipio text,fecha_inicio timestamptz,fecha_fin timestamptz,estado text,resumen text,publicado_en timestamptz,visibilidad text,mode text,slug text,discoverable bool,retired bool,private_notes text);
alter table public.kombax_eventos_publicos enable row level security;revoke all on public.kombax_eventos_publicos from anon,authenticated,public;
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_eventos_publicos where id=$1$$;
create function kx_event_publication_private.discoverable(uuid) returns boolean language sql stable as $$select coalesce((select discoverable from public.kombax_eventos_publicos where id=$1),false)$$;
create function public.app_kombax_event_can_view_v236(uuid) returns boolean language sql stable as $$select coalesce((select not retired from public.kombax_eventos_publicos where id=$1),false)$$;`);
await run(listing);
const specs=[['velada','publicado','publico','public',true,false],['torneo','en_curso','publico','public',true,false],['open','finalizado','publico','public',true,false],['exhibicion','inscripciones_abiertas','publico','public',true,false],['campeonato','proximo','publico','public',true,false],['seminario','publicado','publico','public',true,false],['masterclass','publicado','publico','public',true,false],['velada','borrador','publico','public',true,false],['velada','cancelado','publico','public',true,false],['velada','publicado','kombax','kombax',true,false],['velada','publicado','publico','invitation',true,false],['velada','publicado','publico','public',false,false],['velada','publicado','publico','public',true,true],['velada','publicado','publico','public',true,false],['velada','publicado','publico','public',true,false],['velada','publicado','publico','public',true,false]];
const values=specs.map(([kind,status,visible,mode,discoverable,retired],i)=>`(${v(i+1)},'DEMO','${kind}','DEMO',${i===14?'null':'now()'},now(),'${status}','DEMO',${i===13?"now()+interval '1 day'":'now()'},'${visible}','${mode}','${i===15?'../bad':"demo-"+(i+1)}',${discoverable},${retired},'PRIVATE-MARKER')`);
await run('insert into public.kombax_eventos_publicos values'+values.join(','));
await run(review);
console.log('resolver body md5', (await q("select md5(pg_get_functiondef('public.app_kx_public_arena_routes_20257(uuid[])'::regprocedure)) as md5")).rows[0].md5);
const all=Array.from({length:16},(_,i)=>id(i+1));
const expected=Array.from({length:5},(_,i)=>({id:id(i+1),slug:'demo-'+(i+1)}));
async function routes(role,ids,actor='',live=true){await run(`set role ${role};select set_config('fixture.uid','${actor}',false);select set_config('fixture.live','${live?'yes':'no'}',false)`);try{return (await q('select * from public.app_kx_public_arena_routes_20257($1::uuid[]) order by id',[ids])).rows}finally{await run('reset role')}}
assert.deepEqual(await routes('anon',all),expected);
assert.deepEqual(await routes('authenticated',all,id(98)),expected);
assert.deepEqual(await routes('authenticated',all,id(98),false),[]);
assert.deepEqual(await routes('anon',[id(1),id(1),null,id(99)]),[expected[0]]);
assert.deepEqual(await routes('anon',Array.from({length:25},()=>id(1))),[]);
assert.deepEqual(await routes('anon',[]),[]);assert.deepEqual(await routes('anon',null),[]);
assert.deepEqual(await routes('anon',[id(6),id(7),id(8),id(9),id(10),id(11),id(12),id(13),id(14),id(15),id(16)]),[]);
assert.equal((await q("select has_table_privilege('anon','public.kombax_eventos_publicos','SELECT') raw,has_function_privilege('anon','public.app_kx_public_arena_routes_20257(uuid[])','EXECUTE') reader")).rows[0].raw,false);
assert.equal((await q("select has_function_privilege('public','public.app_kx_public_arena_routes_20257(uuid[])','EXECUTE') public_acl")).rows[0].public_acl,false);
await run("update kx_public_explorer_r316.modes set enabled=false");assert.deepEqual(await routes('anon',all),[]);await run("update kx_public_explorer_r316.modes set enabled=true");
await run("update public.kombax_eventos_publicos set mode='invitation' where id="+v(1));assert.deepEqual(await routes('anon',all),expected.slice(1));
if(second){await second.query("update public.kombax_eventos_publicos set discoverable=false where id="+v(2));assert.deepEqual(await routes('anon',all),expected.slice(2));}
await run(rollback);
assert.equal((await q("select to_regprocedure('public.app_kx_public_arena_routes_20257(uuid[])') is null as absent")).rows[0].absent,true);
assert.equal(Number((await q("select count(*) n from public.kombax_eventos_publicos")).rows[0].n),16);
console.log('PASS actual R316 + reviewed resolver, 5 exact public routes / 11 excluded; result id+slug only, role/session, capped request, forged/nonexistent ID, mode/retirement/revocation, concurrent reader after commit, raw ACL, rollback');
}finally{await db.close()}
