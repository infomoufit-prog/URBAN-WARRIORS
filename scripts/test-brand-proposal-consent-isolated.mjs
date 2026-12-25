import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openIsolatedPg,waitForLock} from './test-embedded-pg-helper.mjs';
const {db,secondConnection}=await openIsolatedPg({label:'kx-brand-consent'});
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [brand,target,owner,recipient,editor,outside,other,event,club]=[1,2,10,11,12,13,14,20,21].map(id);
let checks=0;const same=(a,b)=>{assert.deepEqual(a,b);checks++};const deny=async(p,re)=>{await assert.rejects(p,re);checks++};
const actor=u=>db.query("select set_config('app.actor',$1,false)",[u]);
const rpc=(op,payload,dbx=db)=>dbx.query('select public.app_kombax_brand_mutate_v223($1,$2::jsonb) r',[op,JSON.stringify(payload)]);
const proposal=(n,source='brand_invite',status='pending',kind='direct_profile')=>db.query('insert into public.kombax_brand_proposals_v223(id,brand_profile_id,target_type,target_direct_profile_id,target_club_id,target_event_id,source,status,created_by) values($1,$2,$3,$4,$5,$6,$7,$8,$9)',[id(n),brand,kind,kind==='direct_profile'?target:null,kind==='club'?club:null,kind==='event'?event:null,source,status,owner]);
const action=(op,n,status,conn=db)=>rpc(op,{proposal_id:id(n),status},conn);
const brandStatus=(n,s)=>action('proposal.brand_status',n,s);
const response=(n,s)=>action('proposal.respond',n,s);
try{
await db.exec(`
create role anon;create role authenticated;create schema auth;
create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create table public.perfiles_kombax_directos(id uuid primary key,tipo text,estado text,perfil_id uuid);
create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text,rol text);
create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text);
create table public.kombax_eventos_publicos(id uuid primary key);
create table public.kombax_brand_campaigns_v223(id uuid primary key,brand_profile_id uuid,status text);
create table public.kombax_brand_proposals_v223(id uuid primary key,brand_profile_id uuid,campaign_id uuid,target_type text,target_direct_profile_id uuid,target_club_id uuid,target_event_id uuid,source text,status text,message text,terms_summary text,response_note text,created_by uuid,responded_by uuid,created_at timestamptz default now(),updated_at timestamptz default now(),responded_at timestamptz);
create table public.kombax_brand_audit_v223(brand_profile_id uuid,actor_id uuid,action text,object_type text,object_id uuid,before_state jsonb,after_state jsonb);
create table public.test_services(id uuid primary key,active boolean);
create function public.app_kombax_profile_operations_access_r120(uuid) returns jsonb language sql stable as $$select jsonb_build_object('active_service',coalesce((select active from public.test_services where id=$1),false))$$;
create function public.app_kombax_puede_gestionar_perfil_v070(uuid,text) returns boolean language sql stable as $$select exists(select 1 from public.perfiles_kombax_directos p where p.id=$1 and (p.perfil_id=auth.uid() or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=p.id and g.perfil_id=auth.uid() and g.estado='activo' and g.rol in ('owner','admin','editor'))))$$;
create function public.tiene_rol_club(uuid,variadic text[]) returns boolean language sql stable as $$select $1='${club}' and auth.uid() in ('${recipient}','${outside}')$$;
create function public.app_kombax_evento_puede_gestionar_v160(uuid) returns boolean language sql stable as $$select $1='${event}' and auth.uid()='${recipient}'$$;
create function public.app_kombax_brand_mutate_v223(text,jsonb) returns jsonb language sql as $$select '{}'::jsonb$$;
insert into auth.users values('${owner}',null,null,false),('${recipient}',null,null,false),('${editor}',null,null,false),('${outside}',null,null,false),('${other}',null,null,true);
insert into public.perfiles_kombax_directos values('${brand}','marca','activo','${owner}'),('${target}','competidor','activo','${recipient}');
insert into public.kombax_perfil_gestores values('${brand}','${editor}','activo','editor');
insert into public.test_services values('${brand}',true);
insert into public.miembros_club values('${club}','${recipient}',true,'direccion');
insert into public.kombax_eventos_publicos values('${event}');
alter table public.kombax_brand_proposals_v223 enable row level security;
revoke all on public.kombax_brand_proposals_v223 from public,anon,authenticated;
`);
// Execute the exact repository's production R120 delegate on a metadata-shaped local fixture.
const legacy=await readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/20261005165320_kombax_profile_operations_r120.sql',import.meta.url),'utf8');
const actual=legacy.match(/CREATE OR REPLACE FUNCTION public\.app_kombax_brand_mutate_legacy_r120[\s\S]*?end \$function\$;/i)?.[0];assert.ok(actual);
await db.exec(actual);
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_brand_proposal_consent_REVIEW.sql',import.meta.url),'utf8'));
await proposal(30);await proposal(31,'open_campaign_application','interested');await proposal(32,'brand_invite','pending','event');await proposal(33,'brand_invite','pending','club');await proposal(34);await proposal(35);await proposal(36);await proposal(37,'open_campaign_application','interested');await proposal(38,'brand_invite','pending','club');
await actor(owner);await deny(brandStatus(30,'accepted'),/COUNTERPART_CONSENT/);await deny(brandStatus(30,'completed'),/TRANSITION_INVALID/);
same((await brandStatus(30,'in_review')).rows[0].r.status,'in_review');
await actor(recipient);same((await response(30,'accepted')).rows[0].r.status,'accepted');await deny(response(30,'declined'),/TRANSITION_INVALID/);await deny(response(31,'accepted'),/COUNTERPART_CONSENT/);
await actor(owner);same((await brandStatus(31,'accepted')).rows[0].r.status,'accepted');same((await brandStatus(30,'completed')).rows[0].r.status,'completed');await deny(brandStatus(30,'in_review'),/TRANSITION_INVALID/);await deny(action('proposal.withdraw',31,'withdrawn'),/TRANSITION_INVALID/);
await actor(recipient);same((await response(32,'accepted')).rows[0].r.status,'accepted');same((await response(33,'accepted')).rows[0].r.status,'accepted');
await actor(outside);await deny(response(38,'accepted'),/PROPOSAL_UNAVAILABLE/);await deny(response(34,'accepted'),/PROPOSAL_UNAVAILABLE/);await deny(brandStatus(34,'declined'),/PROPOSAL_UNAVAILABLE/);
await actor(other);await deny(response(34,'accepted'),/AUTH_REQUIRED/);
await actor(editor);same((await brandStatus(34,'declined')).rows[0].r.status,'declined');await deny(brandStatus(34,'accepted'),/TRANSITION_INVALID/);
await db.exec(`update public.kombax_perfil_gestores set estado='revocado' where perfil_id='${editor}'`);await deny(brandStatus(35,'declined'),/PROPOSAL_UNAVAILABLE/);
await actor(owner);await db.exec(`update public.test_services set active=false where id='${brand}'`);await deny(brandStatus(37,'accepted'),/VERIFIED_ACTIVE_SERVICE_REQUIRED/);same((await brandStatus(37,'declined')).rows[0].r.status,'declined');
await db.exec(`update auth.users set banned_until=now()+interval '1 hour' where id='${owner}'`);await deny(action('proposal.withdraw',35,'withdrawn'),/AUTH_REQUIRED/);await db.exec(`update auth.users set banned_until=null where id='${owner}'`);
if(secondConnection){
 await secondConnection.query("select set_config('app.actor',$1,false)",[recipient]);await db.exec('begin');same((await action('proposal.withdraw',36,'withdrawn')).rows[0].r.status,'withdrawn');
 const pending=action('proposal.respond',36,'accepted',secondConnection).then(()=>false,e=>/TRANSITION_INVALID/.test(String(e)));
 same(await waitForLock(db,secondConnection),true);await db.exec('commit');same(await pending,true);
}else{same((await action('proposal.withdraw',36,'withdrawn')).rows[0].r.status,'withdrawn');await actor(recipient);await deny(response(36,'accepted'),/TRANSITION_INVALID/);}
same((await db.query("select has_function_privilege('anon','public.app_kombax_brand_mutate_v223(text,jsonb)','execute') a, has_function_privilege('authenticated','public.app_kombax_brand_mutate_legacy_r120(text,jsonb)','execute') b, has_table_privilege('authenticated','public.kombax_brand_proposals_v223','update') c")).rows[0],{a:false,b:false,c:false});
same((await db.query("select count(*)::int n from public.kombax_brand_audit_v223 where action='proposal.respond'")).rows[0].n,3);
console.log('PASS',checks,'brand bilateral consent, role/actor restrictions, legacy audit, terminal states and '+(secondConnection?'real concurrent transactions':'isolated transitions'));
}finally{await db.close();}
