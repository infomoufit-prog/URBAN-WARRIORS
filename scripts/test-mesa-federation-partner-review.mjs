import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
if(!process.env.KX_EMBEDDED_PG_MODULE)throw Error('Requires pinned embedded PostgreSQL; never remote');
const source=await fs.readFile(new URL('../supabase/deploy/core_2027_mesa_federation_partner_REVIEW.sql',import.meta.url),'utf8');
const undo=await fs.readFile(new URL('../supabase/rollbacks/core_2027_mesa_federation_partner_ROLLBACK_REVIEW.sql',import.meta.url),'utf8');
const {db}=await openIsolatedPg({label:'kx-mesa-partner'});
const U=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++};const deny=async(p,re)=>{await assert.rejects(p,re);n++;};
const allowed=(src='events',c=U(1),e=U(21),a=U(100))=>db.query('select kx_mesa_review.allowed($1,$2,$3,$4) a',[src,c,e,a]).then(x=>x.rows[0].a);
const flags=(o=true,f=false,l=true,account=true,manager=true,actor=U(100))=>db.query("select set_config('kx.organizer',$1,false),set_config('kx.fight',$2,false),set_config('kx.live',$3,false),set_config('kx.account',$4,false),set_config('kx.manager',$5,false),set_config('kx.uid',$6,false)",[String(o),String(f),String(l),String(account),String(manager),actor]);
const body=async()=>(await db.query("select md5(prosrc) body,md5(pg_get_functiondef(oid)) def,oid::int oid,proacl::text acl,has_function_privilege('authenticated',oid,'execute') auth,has_function_privilege('anon',oid,'execute') anon from pg_proc where oid='kx_mesa_review.allowed(text,uuid,uuid,uuid)'::regprocedure")).rows[0];
try{
 await db.exec(`create role authenticated;create role anon;
 create schema auth;create schema kx_event_publication_private;create schema kx_event_staff_20235;create schema kx_event_ops_20235;create schema kombax_commercial;create schema kx_mesa_review;create schema kx_mesa_proposal_review;create schema kx_mesa_ring_review;
 create table kx_mesa_review.gate(id boolean primary key,enabled boolean);insert into kx_mesa_review.gate values(true,false);
 create table kx_mesa_proposal_review.config(singleton boolean primary key,enabled boolean);insert into kx_mesa_proposal_review.config values(true,false);
 create table kx_mesa_ring_review.config(singleton boolean primary key,mode text,activated boolean);insert into kx_mesa_ring_review.config values(true,'legacy',false);
 create table public.perfiles_kombax_directos(id uuid primary key,tipo text,estado text,verificacion_estado text,moderacion_estado text,workflow_estado text);
 create table public.kombax_eventos_publicos(id uuid primary key,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid,estado text);
 create table public.eventos_competicion(id uuid primary key,club_id uuid,ciclo_estado text,estado text);
 create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text,coordinacion boolean);
 create table kombax_commercial.plan_pricing_r64(plan_code text primary key,audience text,active boolean);
 create table public.kombax_plan_capacidades(plan_codigo text,capacidad_clave text);
 create table kombax_commercial.fixture_plans(subject_type text,subject_id uuid,plan_code text);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('kx.uid',true),'')::uuid$$;
 create function kx_event_publication_private.session_live() returns boolean language sql stable as $$select current_setting('kx.live',true)='true'$$;
 create function kx_event_staff_20235.account_ok(a uuid) returns boolean language sql stable as $$select a=auth.uid() and current_setting('kx.account',true)='true'$$;
 create function kx_event_ops_20235.organizer(e uuid,a uuid) returns boolean language sql stable as $$select a=auth.uid() and current_setting('kx.organizer',true)='true'$$;
 create function kx_event_staff_20235.roles(e uuid,a uuid) returns text[] language sql stable as $$select case when a=auth.uid() and current_setting('kx.fight',true)='true' then array['event_fight_registry'] else array['event_reader'] end$$;
 create function public.app_puede_gestionar_eventos_v033(c uuid) returns boolean language sql stable as $$select current_setting('kx.manager',true)='true'$$;
 create function kombax_commercial.active_plan_r64(t text,s uuid) returns text language sql stable as $$select plan_code from kombax_commercial.fixture_plans where subject_type=t and subject_id=s$$;
 CREATE OR REPLACE FUNCTION kx_mesa_review.allowed(src text, c uuid, e uuid, a uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a)
 AND (SELECT enabled FROM kx_mesa_review.gate WHERE id)
 AND CASE WHEN src='events' THEN EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND ((v.creador_tipo='club' AND v.creador_club_id=c AND kombax_commercial.active_plan_r64('club',c) IN ('premium','enterprise')) OR (v.creador_tipo='perfil_directo' AND v.creador_perfil_directo_id=c AND EXISTS (SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=c AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN ('verified','limited')) AND kombax_commercial.active_plan_r64('direct_profile',c) IN ('federacion_institucional','federation','premium','enterprise'))) AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso'))
 AND (kx_event_ops_20235.organizer(e,a) OR 'event_fight_registry'=ANY(kx_event_staff_20235.roles(e,a)))
 WHEN src='interclub' THEN kombax_commercial.active_plan_r64('club',c) IN ('premium','enterprise') AND EXISTS(SELECT 1 FROM public.eventos_competicion v WHERE v.id=e AND v.club_id=c AND v.ciclo_estado='activo' AND v.estado NOT IN('cancelado','finalizado'))
 AND public.app_puede_gestionar_eventos_v033(c) AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=c AND m.perfil_id=a AND m.activo AND (m.rol IN('direccion','secretaria') OR m.coordinacion IS TRUE))
 ELSE false END,false)
$function$;
 revoke all on function kx_mesa_review.allowed(text,uuid,uuid,uuid) from public,anon,authenticated;
 `);
 await db.query("insert into kombax_commercial.plan_pricing_r64 values('federation_partner','federation',true)");
 await db.query("insert into public.kombax_plan_capacidades values('federation_partner','events.public.fights.manage'),('federation_partner','events.public.organize')");
 for(const [id,plan,t,state,ver,mod,wf] of [[1,'federation_partner','federacion','activo','verificado','normal','verified'],[2,'federation','federacion','activo','verificado','normal','verified'],[3,'federacion_institucional','federacion','activo','verificado','normal','limited'],[4,'federation_partner','marca','activo','verificado','normal','verified'],[5,'federation_partner','federacion','borrador','no_iniciada','normal','draft'],[6,'federation_partner','federacion','activo','verificado','suspendido','verified'],[7,'federation_partner','federacion','activo','verificado','normal','rejected'],[8,'unknown','federacion','activo','verificado','normal','verified'],[9,'premium','federacion','activo','verificado','normal','verified'],[10,'enterprise','federacion','activo','verificado','normal','verified']]){
  await db.query('insert into public.perfiles_kombax_directos values($1,$2,$3,$4,$5,$6)',[U(id),t,state,ver,mod,wf]);
  await db.query("insert into kombax_commercial.fixture_plans values('direct_profile',$1,$2)",[U(id),plan]);
  await db.query("insert into public.kombax_eventos_publicos values($1,'perfil_directo',null,$2,'publicado')",[U(id+20),U(id)]);
 }
 for(const [id,plan] of [[11,'premium'],[12,'enterprise'],[13,'club']]){
  await db.query("insert into kombax_commercial.fixture_plans values('club',$1,$2)",[U(id),plan]);
  await db.query("insert into public.kombax_eventos_publicos values($1,'club',$2,null,'publicado')",[U(id+20),U(id)]);
  await db.query("insert into public.eventos_competicion values($1,$2,'activo','pendiente')",[U(id+40),U(id)]);
  await db.query("insert into public.miembros_club values($1,$2,true,'direccion',false)",[U(id),U(100)]);
 }
 await db.query("insert into public.kombax_eventos_publicos values($1,'perfil_directo',null,$2,'cancelado'),($3,'perfil_directo',null,$2,'finalizado'),($4,'perfil_directo',null,$2,'borrador')",[U(70),U(1),U(71),U(72)]);
 await flags();let before=await body();eq(before.body,'79ad0a344139fad96775c5c5476b8fee');eq(before.def,'e81e5a1fbe1b7f46fb9986a5c27b0d2a');eq(before.auth,false);eq(before.anon,false);
 eq(await allowed(),false);
 await db.exec("update kx_mesa_review.gate set enabled=true where id");
 eq(await allowed(),false);eq(await allowed('events',U(2),U(22)),true);
 await deny(db.exec(source),/MESA_PARTNER_REQUIRES_DISABLED_PREMISES/);await db.exec('rollback');await db.exec("update kx_mesa_review.gate set enabled=false where id");
 await db.exec("delete from public.kombax_plan_capacidades where capacidad_clave='events.public.fights.manage'");
 await deny(db.exec(source),/MESA_PARTNER_CANONICAL_CAPABILITY_REQUIRED/);await db.exec('rollback');
 await db.exec("insert into public.kombax_plan_capacidades values('federation_partner','events.public.fights.manage')");
 await db.exec(source);let after=await body();eq(after.body,'38c44942b449c1ad984b299d5b5e5b15');eq(after.def,'06c74149a9b4248d6bfec1624679beae');eq(after.oid,before.oid);eq(after.acl,before.acl);eq(after.auth,false);eq(after.anon,false);
 eq(await allowed(),false);
 eq((await db.query("select (select enabled from kx_mesa_review.gate where id) mesa,(select enabled from kx_mesa_proposal_review.config where singleton) proposal,(select mode from kx_mesa_ring_review.config where singleton) mode,(select activated from kx_mesa_ring_review.config where singleton) active")).rows[0],{mesa:false,proposal:false,mode:'legacy',active:false});
 // Only fixture gate ON for behavioral proof; production untouched.
 await db.exec("update kx_mesa_review.gate set enabled=true where id");
 for(const id of [1,2,3,9,10,11,12])eq(await allowed('events',U(id),U(id+20)),true);
 for(const id of [4,5,6,7,8,13])eq(await allowed('events',U(id),U(id+20)),false);
 for(const id of [70,71,72])eq(await allowed('events',U(1),U(id)),false);
 eq(await allowed('events',U(2),U(21)),false);eq(await allowed('events',U(1),U(22)),false);eq(await allowed('events',U(1),U(21),U(101)),false);
 eq(await allowed('other'),false);eq(await allowed('interclub',U(1),U(21)),false);
 await flags(false,true);eq(await allowed(),true);await flags(false,false);eq(await allowed(),false);
 await flags(true,false,false);eq(await allowed(),false);await flags(true,false,true,false);eq(await allowed(),false);
 await flags();eq(await allowed('interclub',U(11),U(51)),true);eq(await allowed('interclub',U(12),U(52)),true);eq(await allowed('interclub',U(13),U(53)),false);
 await flags(true,false,true,true,false);eq(await allowed('interclub',U(11),U(51)),false);
 await flags();await db.exec("update public.miembros_club set activo=false where club_id='"+U(11)+"'");eq(await allowed('interclub',U(11),U(51)),false);
 await deny(db.exec(undo),/MESA_PARTNER_REQUIRES_DISABLED_PREMISES/);await db.exec('rollback');await db.exec("update kx_mesa_review.gate set enabled=false where id");
 await db.exec(undo);eq(await body(),before);
 await db.exec("update kx_mesa_review.gate set enabled=true where id");eq(await allowed(),false);eq(await allowed('events',U(2),U(22)),true);
 console.log('PASS '+n+' native exact federation_partner parity checks; gates unchanged, ACL/OID preserved, scope/role restrictions, reversal');
}finally{await db.close()}
