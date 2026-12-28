import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openIsolatedPg} from './test-embedded-pg-helper.mjs';
import {resolveClubFeedScope,socialAudienceWritable} from '../web/js/core/social-club-feed-scope.js';
const {db}=await openIsolatedPg({label:'kx-social-scope'});
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),u=id(3),actor=id(4),other=id(5),member=id(6),blocked=id(7),hidden=id(8),memberActor=id(31),spectator=id(32),competitor=id(33),memberB=id(34),foreignMember=id(35),otherUser=id(36);
const c=s=>"'"+s+"'";
assert.equal(socialAudienceWritable('club',false),false);assert.equal(socialAudienceWritable('red',false),false);assert.equal(socialAudienceWritable('publica',false),true);assert.equal(socialAudienceWritable('club',true),true);
const session={id:u,club_id:A},profile={id:actor,club_id:A,sujeto_tipo:'club',network_enabled:true};
assert.deepEqual(resolveClubFeedScope(session,profile),{clubId:A,socialId:actor});
assert.equal(resolveClubFeedScope(session,{...profile,sujeto_tipo:'espectador'}),null);
assert.equal(resolveClubFeedScope(session,{...profile,sujeto_tipo:'perfil_directo'}),null);
assert.equal(resolveClubFeedScope(session,{...profile,club_id:B}),null);
assert.equal(resolveClubFeedScope(null,profile),null);
assert.equal(resolveClubFeedScope({...session,support_mode:true},profile),null);
assert.equal(resolveClubFeedScope(session,{...profile,network_enabled:false}),null);
assert.equal(resolveClubFeedScope({id:u},{...profile,sujeto_tipo:'miembro'}),null);
try{
 await db.exec(`
 create role anon;create role authenticated;create schema auth;create schema private;create schema kombax_moderation;
 create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
 insert into auth.users values ('${u}',null,false,null);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.clubes(id uuid primary key,activo boolean);
 create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,role text default 'direccion');
 create table public.identidades_sociales(id uuid,perfil_id uuid,club_origen_id uuid,estado text);
 create table public.kombax_social_perfiles(id uuid primary key,sujeto_tipo text,club_id uuid,nombre_publico text,slug text,verificado boolean,visible boolean,estado text,affiliate uuid,identidad_social_id uuid,perfil_directo_id uuid);
 create table public.perfiles_kombax_directos(id uuid,perfil_id uuid,estado text,moderacion_estado text,workflow_estado text);
 create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text);
 create table public.kombax_social_publicaciones(id uuid primary key,tipo text,texto text,likes_count integer,comentarios_count integer,creado_en timestamptz,autor_perfil_id uuid,social_media_id uuid,media_id uuid,estado text,audiencia text,audiencia_club_id uuid,comentarios_estado text,allowed boolean,audiencia_federacion_social_id uuid);
 create table public.kombax_social_contactos(id uuid,remitente_social_id uuid,destinatario_social_id uuid,motivo text,estado text,creado_en timestamptz,respondido_en timestamptz,cerrado_en timestamptz,eliminado_remitente_en timestamptz,eliminado_destinatario_en timestamptz,canal text,showcase_elemento_id uuid,showcase_producto_nombre text,showcase_producto_imagen_url text,showcase_marca_nombre text);
 create table public.kombax_social_contacto_mensajes(id uuid,contacto_id uuid,autor_social_id uuid,texto text,creado_en timestamptz,ordinal integer,leido_en timestamptz);
 create function public.app_kombax_social_acceso_v041() returns boolean language sql stable as $$select true$$;
 create function public.app_kombax_contact_pair_blocked_v065(uuid,uuid) returns boolean language sql stable as $$select false$$;
 create function public.app_kombax_my_social_actor_ids_v106() returns table(social_id uuid) language sql stable as $$select id from public.kombax_social_perfiles where id in ('${actor}'::uuid,'${other}'::uuid,'${memberActor}'::uuid,'${memberB}'::uuid,'${competitor}'::uuid,'${spectator}'::uuid)$$;
 create table public.kombax_social_media(id uuid,estado text,tipo text,storage_path text,storage_bucket text,mime_type text,duration_seconds numeric);
 create table public.kombax_perfil_media(id uuid,estado text,tipo text,storage_path text,mime_type text,duration_seconds numeric);
 create table public.kombax_social_guardados(publicacion_id uuid,perfil_id uuid);
 create table public.kombax_social_likes(publicacion_id uuid,perfil_id uuid);
 create table public.kombax_social_preferencias_usuario_v237(publicacion_id uuid,user_id uuid,valor smallint);
 create table public.kombax_social_bloqueos(bloqueador_perfil_id uuid,bloqueado_social_id uuid);
 create table public.kombax_social_post_visibility_clubs_v235(post_id uuid,rule text,club_id uuid);
 create table public.kombax_social_post_visibility_profiles_v237(post_id uuid,social_id uuid);
 create table public.kombax_social_post_visibility_types_v237(post_id uuid,profile_type text);
 create table public.kombax_relaciones(origen_social_id uuid,destino_social_id uuid,estado text);
 create function public.app_kombax_social_club_afiliado_federacion_v083(uuid,uuid) returns boolean language sql stable as $$select false$$;
 create function public.app_kombax_social_usuario_gestiona_club_v083(uuid) returns boolean language sql stable as $$select exists(select 1 from public.miembros_club where club_id=$1 and perfil_id=auth.uid() and activo and role='direccion')$$;
 create table kombax_moderation.content_state(channel text,content_id uuid,state text);
 create function private.kombax_workspace_actor_allowed_v147(p_club uuid,p_social uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_social_perfiles where id=p_social and (club_id=p_club or affiliate=p_club) and visible and estado='activo')$$;
 create function public.app_kombax_social_network_actor_allowed_v255(p_social uuid) returns boolean language sql stable as $$select p_social in ('${actor}'::uuid,'${other}'::uuid,'${memberActor}'::uuid,'${memberB}'::uuid,'${foreignMember}'::uuid,'${spectator}'::uuid,'${competitor}'::uuid)$$;
 create function public.app_kombax_club_permiso_v051(p uuid,q text) returns boolean language sql stable as $$select q='social.act_as_club' and exists(select 1 from public.miembros_club where club_id=p and perfil_id=auth.uid() and activo and role='direccion')$$;
 create function public.app_kombax_social_read_access_r117() returns boolean language sql stable as $$select true$$;
 create function public.app_kombax_social_tipo_v051(p uuid) returns text language sql stable as $$select sujeto_tipo from public.kombax_social_perfiles where id=p$$;
 create function public.app_kombax_social_avatar_url_v063(p uuid) returns text language sql stable as $$select ''::text$$;
 create function public.app_kombax_social_avatar_path_v058(p uuid) returns text language sql stable as $$select ''::text$$;
 create function public.app_kombax_social_contactable_v041(p uuid) returns boolean language sql stable as $$select false$$;
 create function public.app_kombax_social_audiencia_label_v083(p uuid) returns text language sql stable as $$select ''::text$$;
 create function public.app_kombax_social_afiliacion_v072(p uuid) returns jsonb language sql stable as $$select case when affiliate is null then null else jsonb_build_object('club_id',affiliate,'verificada',true) end from public.kombax_social_perfiles where id=p$$;
 create function public.app_kombax_social_puede_ver_publicacion_v083(p uuid) returns boolean language sql stable as $$select allowed from public.kombax_social_publicaciones where id=p$$;
 insert into public.clubes values ('${A}',true),('${B}',true);
 insert into public.miembros_club values ('${A}','${u}',true,'direccion'),('${B}','${u}',true,'direccion');
 insert into public.identidades_sociales values ('${memberActor}','${u}','${A}','activa'),('${memberB}','${u}','${B}','activa'),('${foreignMember}','${otherUser}','${A}','activa');
 insert into public.kombax_social_perfiles(id,sujeto_tipo,club_id,nombre_publico,slug,verificado,visible,estado,affiliate) values
 ('${actor}','club','${A}','A','a',true,true,'activo',null),
 ('${other}','club','${B}','B','b',true,true,'activo',null),
 ('${member}','miembro',null,'Member','m',true,true,'activo','${A}'),
 ('${blocked}','miembro',null,'Blocked','blocked',true,true,'activo','${A}'),
 ('${hidden}','miembro',null,'Hidden','hidden',true,false,'activo','${A}'),
 ('${memberActor}','miembro',null,'Actor member','ma',true,true,'activo','${A}'),
 ('${memberB}','miembro',null,'Actor member B','mb',true,true,'activo','${B}'),
 ('${foreignMember}','miembro',null,'Foreign member','fm',true,true,'activo','${A}'),
 ('${spectator}','espectador',null,'Spectator','sp',true,true,'activo',null),
 ('${competitor}','perfil_directo',null,'Competitor','co',true,true,'activo',null);
 insert into public.perfiles_kombax_directos values ('${competitor}','${u}','activo','normal','verified'),('${spectator}','${u}','activo','normal','verified');
 update public.kombax_social_perfiles set perfil_directo_id=id where id in ('${competitor}','${spectator}');
 update public.kombax_social_perfiles set identidad_social_id=id where id in ('${memberActor}','${memberB}','${foreignMember}');

 insert into public.kombax_social_bloqueos values ('${u}','${blocked}');
 select set_config('request.jwt.claim.sub','${u}',false);
 `);
 await db.exec(readFileSync(new URL('../supabase/migration_archive/R306_no_ejecutar/20261007072152_profile_contacts_scope_fix18.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/deploy/core_2027_social_club_feed_REVIEW.sql',import.meta.url),'utf8'));
 await db.exec(readFileSync(new URL('../supabase/deploy/core_2027_social_identity_context_REVIEW.sql',import.meta.url),'utf8'));
 const post=(n, author,audience='publica',target=null,allowed=true,likes=0)=>db.query("insert into public.kombax_social_publicaciones values ($1,'actualizacion','fixture',$2,0,now(),$3,null,null,'activa',$4,$5,'open',$6,null)",[id(n),likes,author,audience,target,allowed]);
 await post(10,actor,'club',A);await post(11,member);await post(12,actor,'club',B);
 await post(13,actor,'clubes_seleccionados');await db.query("insert into public.kombax_social_post_visibility_clubs_v235 values ($1,'include',$2)",[id(13),A]);
 await post(14,actor,'clubes_seleccionados');await db.query("insert into public.kombax_social_post_visibility_clubs_v235 values ($1,'include',$2)",[id(14),B]);
 await post(15,actor,'perfiles_seleccionados');await post(16,actor,'kombax_excepto');await db.query("insert into public.kombax_social_post_visibility_clubs_v235 values ($1,'exclude',$2)",[id(16),A]);
 await post(17,blocked);await post(18,hidden);await post(19,actor,'publica',null,false);
 await post(20,actor);await db.query("insert into kombax_moderation.content_state values ('social',$1,'hidden')",[id(20)]);
 for(let n=100;n<130;n++)await post(n,other,'publica',null,true,100);
 const feed=(club=A,identity=actor,score=null,time=null,cursor=null,limit=20)=>db.query('select f.*,f.creado_en::text as cursor_timestamp from public.app_kx_social_club_feed_v1($1,$2,$3,$4,$5,$6) f',[club,identity,score,time,cursor,limit]);
 const rows=(await feed()).rows;
 assert.deepEqual(rows.map(x=>x.id).sort(),[id(10),id(11),id(13)],'Exact club results, no external high rankings, target-other or identity-private posts');
 // PostgREST transmits timestamp strings (including microseconds); pg Date truncates them.
 const first=(await feed(A,actor,null,null,null,2)).rows;
 const last=first.at(-1),second=(await feed(A,actor,last.relevance_score,last.cursor_timestamp,last.id,2)).rows;
 assert.equal(first.length,2);assert.equal(second.length,1);assert.equal(new Set([...first,...second].map(x=>x.id)).size,3);
 await assert.rejects(feed(A,other),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await assert.rejects(feed(A,member),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.kombax_social_perfiles set sujeto_tipo='espectador' where id=$1",[actor]);await assert.rejects(feed(A,actor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);await db.query("update public.kombax_social_perfiles set sujeto_tipo='club' where id=$1",[actor]);
 await db.query("update public.miembros_club set activo=false where club_id=$1",[A]);await assert.rejects(feed(),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.miembros_club set activo=true where club_id=$1",[A]);
 await db.query("update public.clubes set activo=false where id=$1",[A]);await assert.rejects(feed(),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.clubes set activo=true where id=$1",[A]);
 // Global feed remains exact, including same-account spectator, manager and member.
 const broad=(club,identity)=>db.query('select * from public.app_kx_social_context_feed_v1($1,$2,null,null,null,20,false)',[club,identity]);
 await db.query("update public.kombax_social_publicaciones set estado='retirada' where autor_perfil_id=$1",[other]);
 const allA=(await broad(A,actor)).rows.map(x=>x.id);
 assert.ok(allA.includes(id(10)));assert.ok(!allA.includes(id(12)));
 assert.ok(!(await broad(null,spectator)).rows.some(x=>['club','clubes_seleccionados','perfiles_seleccionados'].includes(x.audiencia)));
 assert.ok(!(await broad(null,null)).rows.some(x=>['club','clubes_seleccionados','perfiles_seleccionados'].includes(x.audiencia)));
 assert.ok(!(await broad(null,competitor)).rows.some(x=>['club','clubes_seleccionados'].includes(x.audiencia)));
 // Restrict ranking test rows so broad result cannot be paginated before the fixture targets.
 await db.query("update public.kombax_social_publicaciones set estado='retirada' where autor_perfil_id=$1",[other]);
 await db.query("insert into public.kombax_social_post_visibility_profiles_v237 values ($1,$2)",[id(15),competitor]);
 assert.ok((await broad(null,competitor)).rows.some(x=>x.id===id(15)));
 assert.ok(!(await broad(null,spectator)).rows.some(x=>x.id===id(15)));
 await db.query("update public.perfiles_kombax_directos set perfil_id=$1 where id=$2",[otherUser,competitor]);await assert.rejects(broad(null,competitor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);await db.query("update public.perfiles_kombax_directos set perfil_id=$1 where id=$2",[u,competitor]);
 const asMember=(await broad(A,memberActor)).rows.map(x=>x.id);assert.ok(asMember.includes(id(10)));assert.ok(!asMember.includes(id(12)));
 assert.ok((await broad(B,memberB)).rows.some(x=>x.id===id(12)));
 await assert.rejects(broad(A,foreignMember),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await assert.rejects(broad(B,memberActor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await assert.rejects(broad(null,memberActor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await assert.rejects(broad(A,spectator),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.miembros_club set role='alumno' where club_id=$1",[A]);await assert.rejects(broad(A,actor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);assert.ok((await broad(A,memberActor)).rows.some(x=>x.id===id(10)));
 await db.query("update public.miembros_club set role='direccion' where club_id=$1",[A]);
 await db.query("update public.identidades_sociales set estado='revocada' where id=$1",[memberActor]);await assert.rejects(broad(A,memberActor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 // Independent same-club member and different-club actor, not just another identity of the author.
 const peer=id(37),outsider=id(38),peerSocial=id(39),outsideSocial=id(40);
 await db.query("insert into auth.users values ($1,null,false,null),($2,null,false,null)",[peer,outsider]);
 await db.query("insert into public.miembros_club values ($1,$2,true,'alumno'),($3,$4,true,'direccion')",[A,peer,B,outsider]);
 await db.query("insert into public.identidades_sociales values ($1,$2,$3,'activa'),($4,$5,$6,'activa')",[peerSocial,peer,A,outsideSocial,outsider,B]);
 await db.query("insert into public.kombax_social_perfiles(id,sujeto_tipo,nombre_publico,visible,estado,affiliate,identidad_social_id) values ($1,'miembro','Peer fixture',true,'activo',$2,$1),($3,'miembro','Outside fixture',true,'activo',$4,$3)",[peerSocial,A,outsideSocial,B]);
 // The mock allowlist now admits the exact actors; real membership/identity enforcement is still the deployed helper.
 await db.exec("create or replace function public.app_kombax_social_network_actor_allowed_v255(p_social uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_social_perfiles where id=p_social and visible and estado='activo')$$");
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[peer]);
 for(const rows of [(await broad(A,peerSocial)).rows,(await feed(A,peerSocial)).rows])assert.ok(rows.some(x=>x.id===id(10))&&!rows.some(x=>x.id===id(12)));
 await assert.rejects(broad(A,actor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[outsider]);
 for(const rows of [(await broad(B,outsideSocial)).rows,(await feed(B,outsideSocial)).rows,(await broad(null,null)).rows])assert.ok(!rows.some(x=>x.id===id(10)));
 await assert.rejects(broad(A,peerSocial),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("select set_config('request.jwt.claim.sub',$1,false)",[u]);
 await db.exec(`create or replace function public.app_kombax_social_network_actor_allowed_v255(p_social uuid) returns boolean language sql stable as $$select p_social in ('${actor}'::uuid,'${other}'::uuid,'${memberActor}'::uuid,'${memberB}'::uuid,'${foreignMember}'::uuid,'${spectator}'::uuid,'${competitor}'::uuid)$$`);
 // The exact inbox reuses the actual historical profile_contacts RPC and never
 // trusts its account-wide direction/management/read-count fields for two own actors.
 await db.query("update public.identidades_sociales set estado='activa' where id=$1",[memberActor]);
 const insertContact=(n,from,to)=>db.query("insert into public.kombax_social_contactos(id,remitente_social_id,destinatario_social_id,motivo,estado,creado_en,canal) values($1,$2,$3,'informacion','pendiente',now(),'social')",[id(n),from,to]);
 await insertContact(200,memberActor,actor);await insertContact(201,other,memberB);await insertContact(202,competitor,member);await insertContact(203,foreignMember,member);
 await db.query("insert into public.kombax_social_contacto_mensajes values ($1,$2,$3,'fixture incoming',now(),1,null)",[id(210),id(200),memberActor]);
 const contacts=(club,actor)=>db.query('select * from public.app_kx_social_profile_contacts_v1($1,$2,50)',[club,actor]);
 let result=(await contacts(A,actor)).rows;assert.deepEqual(result.map(x=>x.id),[id(200)]);assert.equal(result[0].direccion,'recibida');assert.equal(result[0].gestionable,true);assert.equal(result[0].no_leidos,1);
 result=(await contacts(A,memberActor)).rows;assert.deepEqual(result.map(x=>x.id),[id(200)]);assert.equal(result[0].direccion,'enviada');assert.equal(result[0].gestionable,false);assert.equal(result[0].no_leidos,0);
 assert.deepEqual((await contacts(B,other)).rows.map(x=>x.id),[id(201)]);assert.deepEqual((await contacts(null,competitor)).rows.map(x=>x.id),[id(202)]);assert.deepEqual((await contacts(null,spectator)).rows,[]);
 await assert.rejects(contacts(A,foreignMember),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);await assert.rejects(contacts(A,spectator),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);await assert.rejects(contacts(null,null),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.miembros_club set role='alumno' where club_id=$1",[A]);await assert.rejects(contacts(A,actor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);assert.deepEqual((await contacts(A,memberActor)).rows.map(x=>x.id),[id(200)]);
 await db.query("update public.miembros_club set activo=false where club_id=$1",[A]);await assert.rejects(contacts(A,memberActor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);await db.query("update public.miembros_club set activo=true,role='direccion' where club_id=$1",[A]);
 assert.equal((await db.query("select has_function_privilege('anon','public.app_kx_social_profile_contacts_v1(uuid,uuid,integer)','execute') as allowed")).rows[0].allowed,false);
 const grants=(await db.query(`select has_function_privilege('anon','public.app_kx_social_club_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer)','execute') as anon,has_function_privilege('authenticated','public.app_kx_social_club_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer)','execute') as auth`)).rows[0];assert.deepEqual(grants,{anon:false,auth:true});
 for(const change of ["is_anonymous=true","deleted_at=now()","banned_until=now()+interval '1 hour'"]){await db.exec('begin;update auth.users set '+change);await assert.rejects(feed(),/AUTH_REQUIRED/);await db.exec('rollback');}
 await db.exec("select set_config('request.jwt.claim.sub','',false)");await assert.rejects(feed(),/AUTH_REQUIRED/);
 const repo=readFileSync(new URL('../web/js/core/repositories.js',import.meta.url),'utf8'),ui=readFileSync(new URL('../web/js/modules/kombax-social.js',import.meta.url),'utf8');
 assert.match(repo,/app_kx_social_context_feed_v1/);assert.match(repo,/app_kombax_social_feed_v238/);
 assert.match(ui,/repos.kombaxSocial.feed\(requestCursor,PAGE_SIZE,feedScope\)/);
 assert.match(ui,/clubScope\?Promise.resolve\(\[\]\)/);
 console.log('PASS isolated club-only Social SQL: ranking before pagination, exact actor/club, moderation, audiences, blocked profiles, denied sessions/roles; frontend fail-closed routing.');
}finally{await db.close();}
