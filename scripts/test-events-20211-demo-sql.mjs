import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const F=JSON.parse(fs.readFileSync(new URL('../qa/fixtures/federation-events-20211.json',import.meta.url),'utf8')),I=F.ids;
const db=new PGlite(),id=n=>'00000000-2021-4000-8000-'+String(n).padStart(12,'0');
const q=(sql,p=[])=>db.query(sql,p),x=(sql,p=[])=>q(sql,p).then(r=>r.rows[0]?.x),actor=id=>q("select set_config('app.actor',$1,false)",[id]);
const model=(act,event,payload={},type='perfil_directo',subject=I.federation_profile)=>x('select public.app_kx_event_model_v1($1,$2,$3,$4,$5::jsonb) x',[event,type,subject,act,JSON.stringify(payload)]);
const coord=(act,type,subject,payload={})=>x('select public.app_kx_event_federation_coord_v1($1,$2,$3,$4,$5::jsonb) x',[I.event_public,type,subject,act,JSON.stringify(payload)]);
try{
 // Canonical prerequisites are synthetic test doubles. Both new REVIEW migrations
 // below execute unmodified SQL; there is no replacement of the functions under test.
 await db.exec(`
create role anon;create role authenticated;create schema auth;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table public.clubes(id uuid primary key,activo boolean,nombre text);
create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text,coordinacion boolean);
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,moderacion_estado text,workflow_estado text,nombre_publico text);
create table public.kombax_eventos_publicos(id uuid primary key,creador_tipo text,creador_club_id uuid,creador_perfil_directo_id uuid,tipo text,nombre text,estado text,visibilidad text,publicado_en timestamptz,fecha_inicio timestamptz,fecha_fin timestamptz);
create table public.eventos_competicion(id uuid primary key,club_id uuid);
create table public.kombax_event_visibility_v236(event_id uuid,mode text);
create table public.kombax_event_visibility_clubs_v236(event_id uuid,club_id uuid);
create function public.app_kombax_event_visibility_mode_v236(uuid) returns text language sql stable as $$select mode from public.kombax_event_visibility_v236 where event_id=$1$$;
create table public.kombax_social_perfiles(id uuid primary key,sujeto_tipo text,club_id uuid,perfil_directo_id uuid,estado text,visible boolean,nombre_publico text);
create table public.kombax_evento_entidades(id uuid primary key default gen_random_uuid(),evento_id uuid,rol text,origen text,social_profile_id uuid,puede_gestionar boolean,estado text,orden integer,creado_por uuid,respondido_por uuid,respondido_en timestamptz,actualizado_en timestamptz);
create table public.app_mutation_requests(request_id uuid primary key);
create schema kx_event_lifecycle_private;create table kx_event_lifecycle_private.actions(event_id uuid primary key);
create schema kx_fed_event_transfer_private;
create function kx_fed_event_transfer_private.active_account(u uuid) returns boolean language sql stable as $$select exists(select 1 from auth.users where id=u and deleted_at is null and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=now()))$$;
create function kx_fed_event_transfer_private.organizer_eligible(u uuid) returns boolean language sql stable as $$select exists(select 1 from public.perfiles_kombax_directos where id=u and tipo='federacion' and estado='activo' and verificacion_estado='verificado' and moderacion_estado='normal' and workflow_estado='verified')$$;
create function public.app_kombax_eventos_sujeto_puede_organizar_v160(t text,s uuid) returns boolean language sql stable as $$select t='perfil_directo' and kx_fed_event_transfer_private.organizer_eligible(s) and exists(select 1 from public.perfiles_kombax_directos where id=s and perfil_id=auth.uid())$$;
create function public.app_kombax_evento_puede_gestionar_v160(e uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_eventos_publicos where id=e and public.app_kombax_eventos_sujeto_puede_organizar_v160(creador_tipo,creador_perfil_directo_id))$$;
-- Legacy canonical writer double supplies deterministic fixture ID. No production mutation.
create function public.app_kombax_eventos_mutate_v253(op text,p jsonb,r uuid) returns jsonb language plpgsql as $$begin
 if op<>'event.save' or not public.app_kombax_eventos_sujeto_puede_organizar_v160(p->>'sujeto_tipo',(p->>'sujeto_id')::uuid) then raise exception 'FIXTURE_DENIED';end if;
 insert into public.app_mutation_requests values(r);
 insert into public.kombax_eventos_publicos values('${I.event_public}',p->>'sujeto_tipo',null,(p->>'sujeto_id')::uuid,p->>'tipo',p->>'nombre',p->>'estado',p->>'visibilidad',null,(p->>'fecha_inicio')::timestamptz,null);
 return jsonb_build_object('ok',true,'operation',op,'request_id',r,'data',jsonb_build_object('id','${I.event_public}'));
end$$;
insert into auth.users values('${I.federation_user}',null,false,null),('${I.club_north_manager}',null,false,null),('${I.club_south_manager}',null,false,null),('${I.outsider_user}',null,false,null);
insert into public.clubes values('${I.club_north}',true,'DEMO Norte'),('${I.club_south}',true,'DEMO Sur'),('${I.outsider_club}',true,'DEMO Ajeno');
insert into public.miembros_club values('${I.club_north}','${I.club_north_manager}',true,'direccion',false),('${I.club_south}','${I.club_south_manager}',true,'direccion',false),('${I.outsider_club}','${I.outsider_user}',true,'direccion',false);
insert into public.perfiles_kombax_directos values('${I.federation_profile}','${I.federation_user}','federacion','activo','verificado','normal','verified','DEMO Federación');
insert into public.kombax_social_perfiles values('${id(50)}','perfil_directo',null,'${I.federation_profile}','activo',true,'DEMO Federación'),('${id(51)}','club','${I.club_north}',null,'activo',true,'DEMO Norte'),('${id(52)}','club','${I.club_south}',null,'activo',true,'DEMO Sur');
`);
 for(const sql of ['core_2027_event_model_20211_REVIEW.sql','core_2027_event_federation_coordination_20211_REVIEW.sql'])await db.exec(fs.readFileSync(new URL('../supabase/deploy/'+sql,import.meta.url),'utf8'));
 const payload={request_key:id(100),event_class:'federated',audience:'selected_clubs',details:{nombre:F.scenario,tipo:'federativo',fecha_inicio:F.event_date}};
 await actor(I.federation_user);await assert.rejects(model('create',null,payload),/EVENT_MODEL_NOT_ENABLED/);
 await db.exec('update kx_event_model_private.config set enabled=true;update kx_event_fed_coord_private.config set enabled=true');
 const draft=await model('create',null,payload);assert.equal(draft.event_id,I.event_public);assert.equal(draft.estado,'borrador');assert.equal(draft.visibilidad,'invitacion');assert.equal(draft.organizer_id,I.federation_profile);
 assert.equal((await model('create',null,payload)).event_id,I.event_public);
 const invites=[];
 for(const [club,user,req] of [[I.club_north,I.club_north_manager,101],[I.club_south,I.club_south_manager,104]]){
  await actor(I.federation_user);const created=await coord('invite_club','perfil_directo',I.federation_profile,{request_id:id(req),target_id:club,capacity:10});const invite=created.invitations.find(x=>x.target_id===club);assert.equal(invite.kind,'club_participation');
  await actor(I.outsider_user);await assert.rejects(coord('accept','club',I.outsider_club,{request_id:id(req+1),invitation_id:invite.id,expected_revision:1}),/KX_EVENT_COORD_FORBIDDEN/);
  await actor(user);const accepted=await coord('accept','club',club,{request_id:id(req+2),invitation_id:invite.id,expected_revision:1});assert.equal(accepted.invitations[0].status,'accepted');assert.equal(accepted.invitations[0].responsible_confirmed,true);invites.push(accepted.invitations[0].id);
 }
 await actor(I.federation_user);const state=await coord('state','perfil_directo',I.federation_profile);assert.equal(state.publication_ready,false);assert.equal(state.invitations.filter(i=>i.status==='accepted').length,2);
 // Even correctly selected club visibility cannot publish without the required
 // official evidence. This verifies the actual integrated publication trigger.
 await q('insert into public.kombax_event_visibility_v236 values($1,$2)',[I.event_public,'selected_clubs']);for(const club of [I.club_north,I.club_south])await q('insert into public.kombax_event_visibility_clubs_v236 values($1,$2)',[I.event_public,club]);
 await assert.rejects(q("update public.kombax_eventos_publicos set estado='publicado',visibilidad='invitacion' where id=$1",[I.event_public]),/KX_EVENT_FED_OFFICIAL_EVIDENCE_REQUIRED/);
 assert.equal((await model('state',I.event_public)).estado,'borrador');
 assert.equal(await x('select count(*)::int x from public.kombax_eventos_publicos'),1);
 assert.equal(await x("select has_function_privilege('anon','public.app_kx_event_model_v1(uuid,text,uuid,text,jsonb)','execute') x"),false);
 assert.equal(await x("select has_function_privilege('anon','public.app_kx_event_federation_coord_v1(uuid,text,uuid,text,jsonb)','execute') x"),false);
 console.log('PASS actual combined REVIEW SQL (PGlite; legacy fixture adapters): common event',I.event_public,'draft, replay, two independent club acceptances, outsider denied, publication denied, no duplicate; official end-to-end BLOCKED.');
}finally{await db.close();}
