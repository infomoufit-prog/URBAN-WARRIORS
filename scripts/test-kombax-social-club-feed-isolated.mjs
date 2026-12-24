import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {resolveClubFeedScope} from '../web/js/core/social-club-feed-scope.js';
const db=new PGlite(),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),u=id(3),actor=id(4),other=id(5),member=id(6),blocked=id(7),hidden=id(8);
const c=s=>"'"+s+"'";
const session={id:u,club_id:A},profile={id:actor,club_id:A,sujeto_tipo:'club',network_enabled:true};
assert.deepEqual(resolveClubFeedScope(session,profile),{clubId:A,socialId:actor});
assert.equal(resolveClubFeedScope(session,{...profile,sujeto_tipo:'espectador'}),null);
assert.equal(resolveClubFeedScope(session,{...profile,sujeto_tipo:'perfil_directo'}),null);
assert.equal(resolveClubFeedScope(session,{...profile,club_id:B}),null);
assert.equal(resolveClubFeedScope(null,profile),null);
assert.equal(resolveClubFeedScope({...session,support_mode:true},profile),null);
assert.equal(resolveClubFeedScope(session,{...profile,network_enabled:false}),null);
assert.deepEqual(resolveClubFeedScope({id:u},{...profile,sujeto_tipo:'miembro'}),{clubId:A,socialId:actor});
try{
 await db.exec(`
 create role anon;create role authenticated;create schema auth;create schema private;create schema kombax_moderation;
 create table auth.users(id uuid primary key,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
 insert into auth.users values ('${u}',null,false,null);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create table public.clubes(id uuid primary key,activo boolean);
 create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean);
 create table public.kombax_social_perfiles(id uuid primary key,sujeto_tipo text,club_id uuid,nombre_publico text,slug text,verificado boolean,visible boolean,estado text,affiliate uuid);
 create table public.kombax_social_publicaciones(id uuid primary key,tipo text,texto text,likes_count integer,comentarios_count integer,creado_en timestamptz,autor_perfil_id uuid,social_media_id uuid,media_id uuid,estado text,audiencia text,audiencia_club_id uuid,comentarios_estado text,allowed boolean);
 create table public.kombax_social_media(id uuid,estado text,tipo text,storage_path text,storage_bucket text,mime_type text,duration_seconds numeric);
 create table public.kombax_perfil_media(id uuid,estado text,tipo text,storage_path text,mime_type text,duration_seconds numeric);
 create table public.kombax_social_guardados(publicacion_id uuid,perfil_id uuid);
 create table public.kombax_social_likes(publicacion_id uuid,perfil_id uuid);
 create table public.kombax_social_preferencias_usuario_v237(publicacion_id uuid,user_id uuid,valor smallint);
 create table public.kombax_social_bloqueos(bloqueador_perfil_id uuid,bloqueado_social_id uuid);
 create table public.kombax_social_post_visibility_clubs_v235(post_id uuid,rule text,club_id uuid);
 create table kombax_moderation.content_state(channel text,content_id uuid,state text);
 create function private.kombax_workspace_actor_allowed_v147(p_club uuid,p_social uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_social_perfiles where id=p_social and club_id=p_club and visible and estado='activo')$$;
 create function public.app_kombax_social_network_actor_allowed_v255(p_social uuid) returns boolean language sql stable as $$select p_social in ('${actor}'::uuid,'${other}'::uuid)$$;
 create function public.app_kombax_club_permiso_v051(p uuid,q text) returns boolean language sql stable as $$select q='social.act_as_club'$$;
 create function public.app_kombax_social_read_access_r117() returns boolean language sql stable as $$select true$$;
 create function public.app_kombax_social_tipo_v051(p uuid) returns text language sql stable as $$select sujeto_tipo from public.kombax_social_perfiles where id=p$$;
 create function public.app_kombax_social_avatar_url_v063(p uuid) returns text language sql stable as $$select ''::text$$;
 create function public.app_kombax_social_avatar_path_v058(p uuid) returns text language sql stable as $$select ''::text$$;
 create function public.app_kombax_social_contactable_v041(p uuid) returns boolean language sql stable as $$select false$$;
 create function public.app_kombax_social_audiencia_label_v083(p uuid) returns text language sql stable as $$select ''::text$$;
 create function public.app_kombax_social_afiliacion_v072(p uuid) returns jsonb language sql stable as $$select case when affiliate is null then null else jsonb_build_object('club_id',affiliate,'verificada',true) end from public.kombax_social_perfiles where id=p$$;
 create function public.app_kombax_social_puede_ver_publicacion_v083(p uuid) returns boolean language sql stable as $$select allowed from public.kombax_social_publicaciones where id=p$$;
 insert into public.clubes values ('${A}',true),('${B}',true);
 insert into public.miembros_club values ('${A}','${u}',true),('${B}','${u}',true);
 insert into public.kombax_social_perfiles values
 ('${actor}','club','${A}','A','a',true,true,'activo',null),
 ('${other}','club','${B}','B','b',true,true,'activo',null),
 ('${member}','miembro',null,'Member','m',true,true,'activo','${A}'),
 ('${blocked}','miembro',null,'Blocked','blocked',true,true,'activo','${A}'),
 ('${hidden}','miembro',null,'Hidden','hidden',true,false,'activo','${A}');
 insert into public.kombax_social_bloqueos values ('${u}','${blocked}');
 select set_config('request.jwt.claim.sub','${u}',false);
 `);
 await db.exec(readFileSync(new URL('../supabase/deploy/core_2027_social_club_feed_REVIEW.sql',import.meta.url),'utf8'));
 const post=(n, author,audience='publica',target=null,allowed=true,likes=0)=>db.query("insert into public.kombax_social_publicaciones values ($1,'actualizacion','fixture',$2,0,now(),$3,null,null,'activa',$4,$5,'open',$6)",[id(n),likes,author,audience,target,allowed]);
 await post(10,actor,'club',A);await post(11,member);await post(12,actor,'club',B);
 await post(13,actor,'clubes_seleccionados');await db.query("insert into public.kombax_social_post_visibility_clubs_v235 values ($1,'include',$2)",[id(13),A]);
 await post(14,actor,'clubes_seleccionados');await db.query("insert into public.kombax_social_post_visibility_clubs_v235 values ($1,'include',$2)",[id(14),B]);
 await post(15,actor,'perfiles_seleccionados');await post(16,actor,'kombax_excepto');await db.query("insert into public.kombax_social_post_visibility_clubs_v235 values ($1,'exclude',$2)",[id(16),A]);
 await post(17,blocked);await post(18,hidden);await post(19,actor,'publica',null,false);
 await post(20,actor);await db.query("insert into kombax_moderation.content_state values ('social',$1,'hidden')",[id(20)]);
 for(let n=100;n<130;n++)await post(n,other,'publica',null,true,100);
 const feed=(club=A,identity=actor,score=null,time=null,cursor=null,limit=20)=>db.query('select * from public.app_kx_social_club_feed_v1($1,$2,$3,$4,$5,$6)',[club,identity,score,time,cursor,limit]);
 const rows=(await feed()).rows;
 assert.deepEqual(rows.map(x=>x.id).sort(),[id(10),id(11),id(13)],'Exact club results, no external high rankings, target-other or identity-private posts');
 const first=(await feed(A,actor,null,null,null,2)).rows;
 const last=first.at(-1),second=(await feed(A,actor,last.relevance_score,last.creado_en,last.id,2)).rows;
 assert.equal(first.length,2);assert.equal(second.length,1);assert.equal(new Set([...first,...second].map(x=>x.id)).size,3);
 await assert.rejects(feed(A,other),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await assert.rejects(feed(A,member),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.kombax_social_perfiles set sujeto_tipo='espectador' where id=$1",[actor]);await assert.rejects(feed(A,actor),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);await db.query("update public.kombax_social_perfiles set sujeto_tipo='club' where id=$1",[actor]);
 await db.query("update public.miembros_club set activo=false where club_id=$1",[A]);await assert.rejects(feed(),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.miembros_club set activo=true where club_id=$1",[A]);
 await db.query("update public.clubes set activo=false where id=$1",[A]);await assert.rejects(feed(),/CLUB_SOCIAL_SCOPE_FORBIDDEN/);
 await db.query("update public.clubes set activo=true where id=$1",[A]);
 const grants=(await db.query(`select has_function_privilege('anon','public.app_kx_social_club_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer)','execute') as anon,has_function_privilege('authenticated','public.app_kx_social_club_feed_v1(uuid,uuid,numeric,timestamptz,uuid,integer)','execute') as auth`)).rows[0];assert.deepEqual(grants,{anon:false,auth:true});
 for(const change of ["is_anonymous=true","deleted_at=now()","banned_until=now()+interval '1 hour'"]){await db.exec('begin;update auth.users set '+change);await assert.rejects(feed(),/AUTH_REQUIRED/);await db.exec('rollback');}
 await db.exec("select set_config('request.jwt.claim.sub','',false)");await assert.rejects(feed(),/AUTH_REQUIRED/);
 const repo=readFileSync(new URL('../web/js/core/repositories.js',import.meta.url),'utf8'),ui=readFileSync(new URL('../web/js/modules/kombax-social.js',import.meta.url),'utf8');
 assert.match(repo,/if\(clubScope\)\{[\s\S]*?app_kx_social_club_feed_v1[\s\S]*?\}else try\{rows=await backend.globalReadRpc\('app_kombax_social_feed_v238'/);
 assert.match(ui,/repos.kombaxSocial.feed\(requestCursor,PAGE_SIZE,clubScope\)/);
 assert.match(ui,/clubScope\?Promise.resolve\(\[\]\)/);
 console.log('PASS isolated club-only Social SQL: ranking before pagination, exact actor/club, moderation, audiences, blocked profiles, denied sessions/roles; frontend fail-closed routing.');
}finally{await db.close();}
