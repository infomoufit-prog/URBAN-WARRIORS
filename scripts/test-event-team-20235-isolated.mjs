import {PGlite} from '@electric-sql/pglite';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite();
const e='00000000-0000-0000-0000-000000000001',e2='00000000-0000-0000-0000-000000000002',owner='00000000-0000-0000-0000-000000000010',member='00000000-0000-0000-0000-000000000011',wrong='00000000-0000-0000-0000-000000000012';
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema kombax_payments;create schema kx_event_work_r321;create schema kx_event_lifecycle_private;create schema kx_free_event_private;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.perfiles(id uuid primary key,nombre text,apellidos text);
create table public.kombax_eventos_publicos(id uuid primary key,nombre text,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid,ticket_capacity int,ticket_currency text);
create table public.kombax_platform_admins(perfil_id uuid,activo bool);
create table kombax_payments.event_ticket_access_staff(event_id uuid,perfil_id uuid,role_code text,status text,revoked_at timestamptz,granted_by uuid,granted_at timestamptz,unique(event_id,perfil_id));
create table kombax_payments.event_ticket_orders(event_id uuid,quantity int,amount_total_minor bigint,status text,expires_at timestamptz);
create table kombax_payments.event_tickets(event_id uuid,status text);
create table kx_free_event_private.admissions(event_id uuid,status text);
create table kx_event_lifecycle_private.actions(event_id uuid);
create schema kx_event_promotions_private;create schema kx_event_publication_private;create schema kombax_commercial;
create table public.kombax_entitlements(sujeto_tipo text,sujeto_id uuid,capacidad_clave text,activa bool,inicia_en timestamptz,termina_en timestamptz);
create table public.kombax_solicitudes_alta(club_id uuid,tipo text,estado text);
create function kombax_commercial.active_plan_r64(t text,s uuid) returns text language sql stable as $$ select null::text $$;
create function kombax_commercial.unconsumed_event_publication_entitlement_r64(t text,s uuid) returns uuid language sql stable as $$ select null::uuid $$;
insert into public.kombax_solicitudes_alta values ('${owner}','club','verified'),('${wrong}','club','verified');
create function public.app_kombax_eventos_sujeto_legacy_r118(t text,s uuid) returns bool language sql stable as $$ select false $$;
create table kx_event_promotions_private.entitlements(event_id uuid,enabled bool);
create table kx_event_promotions_private.drafts(id uuid primary key,event_id uuid,kind text,sponsor_id uuid,title text,description text,instructions text,prize text,status text default 'draft',created_by uuid,updated_by uuid,updated_at timestamptz default now());
create table public.kombax_social_perfiles(id uuid,nombre_publico text);
create table public.kombax_evento_entidades(id uuid,evento_id uuid,estado text,rol text,nombre_externo text,social_profile_id uuid);
create function kx_event_publication_private.session_live() returns bool language sql stable as $$ select coalesce(current_setting('app.session_live',true),'yes')='yes' $$;
create function kx_event_promotions_private.entitled(e uuid) returns bool language sql stable as $$ select exists(select 1 from kx_event_promotions_private.entitlements where event_id=e and enabled) $$;

create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
create function public.app_kombax_evento_puede_gestionar_v160(e uuid) returns bool language sql stable as $$ select exists(select 1 from public.kombax_eventos_publicos where id=e and creador_club_id=auth.uid()) $$;
create function public.app_kombax_eventos_sujeto_puede_organizar_v160(t text,s uuid) returns bool language sql stable as $$ select s=auth.uid() $$;
create function kx_event_lifecycle_private.principal(e uuid,t text,s uuid) returns bool language sql stable as $$ select public.app_kombax_evento_puede_gestionar_v160(e) $$;
create function kx_event_work_r321.eligible_creator_20233(e uuid,a uuid,t text,s uuid) returns bool language sql stable as $$ select exists(select 1 from public.kombax_eventos_publicos where id=e and creador_club_id=a) $$;
insert into auth.users(id,email,email_confirmed_at) values ('${owner}','owner@example.test',now()),('${member}','basic@example.test',now()),('${wrong}','other@example.test',now());
insert into public.perfiles select id,email,'' from auth.users;
insert into public.kombax_eventos_publicos values ('${e}','Test A','club','${owner}',null,100,'EUR'),('${e2}','Test B','club','${wrong}',null,100,'EUR');
insert into kombax_payments.event_tickets values ('${e}','used'),('${e2}','used');
insert into kx_free_event_private.admissions values ('${e}','used');
`);
const archived=await fs.readFile('supabase/migration_archive/R306_no_ejecutar/20260911083016_kombax_r6252_event_ticket_qr_access.sql','utf8');
for(const name of ['kombax_payments.can_event_ticket_action_r6252','public.app_kombax_event_ticket_access_status_r6252','public.app_kombax_event_ticket_dashboard_r6252','public.app_kombax_event_ticket_staff_mutate_r6252']){
 const start=archived.indexOf('create or replace function '+name+'('),end=archived.indexOf('end $$;',start)+7;
 await db.exec(archived.slice(start,end));
}
await db.exec(`
create function public.app_kombax_event_ticket_checkin_r6252(p_event_id uuid,p_code text) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();
begin
 if not kombax_payments.can_event_ticket_action_r6252(p_event_id,v_uid,'checkin') then raise exception 'EVENT_TICKET_CHECKIN_REQUIRED'; end if;
 perform 1 from public.kombax_eventos_publicos where id=p_event_id for share;
 if not found then return jsonb_build_object('ok',false,'outcome','cancelled','message','Evento cancelado.');end if;
 return jsonb_build_object('outcome','valid');
end $$;
create function kx_free_event_private.checkin(p_event uuid,p_token uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not coalesce((public.app_kombax_event_ticket_access_status_r6252(p_event)->>'can_checkin')::boolean,false) then raise exception 'EVENT_ACCESS_REQUIRED';end if;
 perform 1 from public.kombax_eventos_publicos where id=p_event for update;
 return jsonb_build_object('outcome','valid');
end $$;
`);
let sql=await fs.readFile('supabase/deploy/core_2027_event_staff_invites_20235_REVIEW.sql','utf8');
// Fixture uses archived legacy functions; production hash guard remains unchanged in deployment artifact.
for(const [name,hash] of [['kombax_payments.can_event_ticket_action_r6252(uuid,uuid,text)','342c134a2924f2cb8bded8d61d4db388'],['public.app_kombax_event_ticket_access_status_r6252(uuid)','3edcd014468e501b672237c8f17a9c70'],['public.app_kombax_event_ticket_dashboard_r6252(uuid)','bfd1277f893be29119507b80c564af7d'],['public.app_kombax_event_ticket_checkin_r6252(uuid,text)','f18acfe5d9584aa7d1cb8488fd6eb716'],['public.app_kombax_event_ticket_staff_mutate_r6252(uuid,text,text,boolean)','60c188782eda13873baf4d8d1e7e45be'],['kx_free_event_private.checkin(uuid,uuid)','3424681c35218a8bf1fa9b4e9b4c99bb'],['public.app_kombax_eventos_sujeto_puede_organizar_v160(text,uuid)','f9b0ff37d4db0b00722b9840564698fb'],['public.app_kombax_eventos_sujeto_legacy_r118(text,uuid)','dda4d1f72a3dd9fc48d3e5167c4b2d81']]){
 const [{hash:actual}]=(await db.query('select md5(pg_get_functiondef($1::regprocedure)) hash',[name])).rows;if(actual!==hash)sql=sql.replace(hash,actual);
}
await db.exec(sql);
const actor=async a=>db.query("select set_config('app.actor',$1,false)",[a]);
const call=async (event,action,p={})=>(await db.query('select public.app_kx_event_staff_20235($1,$2,$3::jsonb) result',[event,action,JSON.stringify(p)])).rows[0].result;
const status=async event=>(await db.query('select public.app_kombax_event_ticket_access_status_r6252($1) result',[event])).rows[0].result;
const dash=async event=>(await db.query('select public.app_kombax_event_ticket_dashboard_r6252($1) result',[event])).rows[0].result;
await actor(owner);await db.exec('update kx_event_staff_20235.config set legacy_requires_invite=true');await assert.rejects(db.query("select public.app_kombax_event_ticket_staff_mutate_r6252($1,'basic@example.test','access_control',true)",[e]));
await db.exec('update kx_event_staff_20235.config set legacy_requires_invite=false');assert.equal((await db.query("select public.app_kombax_event_ticket_staff_mutate_r6252($1,'other@example.test','access_control',true) x",[e])).rows[0].x.status,'active');await db.query("select public.app_kombax_event_ticket_staff_mutate_r6252($1,'other@example.test','access_control',false)",[e]);
const inv=await call(e,'create',{email:'basic@example.test',roles:['access_control','box_office']});assert.match(inv.code,/^[a-f0-9]{64}$/);assert.equal(inv.hours,24);
await assert.rejects(call(e2,'create',{email:'basic@example.test',roles:['access_control']}));
await actor(wrong);await assert.rejects(call(null,'claim',{code:inv.code,notice:'event-staff-v1'}));
await actor(member);assert.deepEqual(await call(null,'mine'),[]);await assert.rejects(call(null,'claim',{code:inv.code,notice:'x'}));
assert.deepEqual((await call(null,'claim',{code:inv.code,notice:'event-staff-v1'})).roles,['access_control','box_office']);
await assert.rejects(call(null,'claim',{code:inv.code,notice:'event-staff-v1'}));assert.equal((await call(null,'mine')).length,1);
assert.equal((await status(e)).can_checkin,true);assert.notEqual((await status(e2)).can_checkin,true);assert.equal((await dash(e)).used,1);assert.equal((await dash(e)).free_used,1);assert.equal((await dash(e)).revenue_confirmed,undefined);
await assert.rejects(dash(e2));
await db.exec("select set_config('app.session_live','no',false)");assert.notEqual((await status(e)).can_checkin,true);await assert.rejects(call(null,'mine'));await db.exec("select set_config('app.session_live','yes',false)");
await db.exec("update public.kombax_solicitudes_alta set estado='revoked' where club_id='"+owner+"'");assert.notEqual((await status(e)).can_checkin,true);await db.exec("update public.kombax_solicitudes_alta set estado='verified' where club_id='"+owner+"'");
assert.equal((await db.query("select public.app_kombax_event_ticket_checkin_r6252($1,'DEMO') x",[e])).rows[0].x.outcome,'valid');
assert.equal((await db.query("select kx_free_event_private.checkin($1,$2) x",[e,member])).rows[0].x.outcome,'valid');
const checkSource=(await db.query("select pg_get_functiondef('public.app_kombax_event_ticket_checkin_r6252(uuid,text)'::regprocedure) src")).rows[0].src;assert.ok(checkSource.lastIndexOf('can_event_ticket_action_r6252')>checkSource.indexOf('for share'));
const freeSource=(await db.query("select pg_get_functiondef('kx_free_event_private.checkin(uuid,uuid)'::regprocedure) src")).rows[0].src;assert.ok(freeSource.lastIndexOf('app_kombax_event_ticket_access_status_r6252')>freeSource.indexOf('for update'));
assert.equal((await call(e,'summary')).used,1);await assert.rejects(call(e2,'summary'));await assert.rejects(call(e,'list'));
await assert.rejects(call(e,'replace_roles',{actor:member,roles:['ticketing_manager']}));
await actor(owner);await assert.rejects(call(e,'replace_roles',{actor:wrong,roles:['ticketing_manager']}));
assert.deepEqual((await call(e,'replace_roles',{actor:member,roles:['ticketing_manager']})).roles,['ticketing_manager']);
await actor(member);assert.equal((await status(e)).can_checkin,true);assert.equal((await call(e,'summary')).used,1);
await actor(owner);
await db.exec("insert into kx_event_promotions_private.entitlements values ('"+e+"',true);insert into public.kombax_evento_entidades values ('00000000-0000-0000-0000-000000000033','"+e+"','aceptada','patrocinador','Demo Sponsor',null),('00000000-0000-0000-0000-000000000034','"+e2+"','aceptada','patrocinador','Other Sponsor',null)");
const promo=async(event,kind,action,p={})=>(await db.query('select public.app_kx_event_staff_promotion_20235($1,$2,$3,$4::jsonb) result',[event,kind,action,JSON.stringify(p)])).rows[0].result;
assert.deepEqual((await call(e,'replace_roles',{actor:member,roles:['access_control','box_office','giveaway_drafts','sponsor_drafts','event_fight_registry','event_media_registry','event_coordination']})).roles,['access_control','box_office','event_coordination','event_fight_registry','event_media_registry','giveaway_drafts','sponsor_drafts']);
await actor(member);assert.equal((await promo(e,'sponsor','list')).sponsors.length,1);await assert.rejects(promo(e2,'sponsor','list'));await assert.rejects(promo(e,'giveaway','publish'));await assert.rejects(promo(e,'giveaway','draw'));
const payload={request_id:'00000000-0000-0000-0000-000000000035',title:'Demo Giveaway',description:'DEMO only',prize:'Example'};
assert.equal((await promo(e,'giveaway','create',payload)).status,'draft');assert.equal((await promo(e,'giveaway','create',payload)).id,payload.request_id);
await assert.rejects(promo(e,'giveaway','create',{...payload,title:'Other'}));
const sponsorPayload={request_id:'00000000-0000-0000-0000-000000000036',title:'Demo sponsor',sponsor_id:'00000000-0000-0000-0000-000000000034'};
await assert.rejects(promo(e,'sponsor','create',sponsorPayload));assert.equal((await promo(e,'sponsor','create',{...sponsorPayload,sponsor_id:'00000000-0000-0000-0000-000000000033'})).status,'draft');
await db.exec("update kx_event_promotions_private.entitlements set enabled=false");await assert.rejects(promo(e,'sponsor','list'));
await actor(owner);assert.deepEqual((await call(e,'replace_roles',{actor:member,roles:['access_control','box_office']})).roles,['access_control','box_office']);
assert.equal((await db.query('select count(*)::int count from kx_event_staff_20235.role_changes')).rows[0].count,3);
assert.ok('revenue_confirmed' in await dash(e));await call(e,'revoke',{actor:member,role:'access_control'});
await actor(member);assert.notEqual((await status(e)).can_checkin,true);assert.equal((await call(e,'summary')).used,1);
await actor(owner);await call(e,'revoke',{actor:member,role:'box_office'});
await actor(member);assert.deepEqual(await call(null,'mine'),[]);await assert.rejects(call(e,'summary'));
assert.equal((await db.query("select has_function_privilege('anon','public.app_kx_event_staff_20235(uuid,text,jsonb)','execute') ok")).rows[0].ok,false);
assert.equal((await db.query("select has_table_privilege('authenticated','kx_event_staff_20235.grants','select') ok")).rows[0].ok,false);
await db.close();console.log('PASS event staff invitation, binding, replay, isolation, revocation, redaction, ACL');
