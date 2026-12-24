import {readFile} from 'node:fs/promises';import assert from 'node:assert/strict';
const {PGlite}=await import(process.env.KOMBAX_PGLITE_PATH||'@electric-sql/pglite');const db=new PGlite();
const own='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002',pid='00000000-0000-4000-8000-000000000003';
await db.exec(`
create role anon;create role authenticated;
create schema auth;create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,workflow_estado text,moderacion_estado text,publico boolean,descripcion text,ubicacion text,web_publica text,actualizado_en timestamptz);
create table public.kombax_social_perfiles(id uuid primary key default gen_random_uuid(),perfil_directo_id uuid,sujeto_tipo text,visible boolean,estado text,bio text,publicar_habilitado boolean,actualizado_en timestamptz);
create function public.fixture_sync() returns trigger language plpgsql as $$begin update public.kombax_social_perfiles set bio=left(new.descripcion,800),actualizado_en=now() where perfil_directo_id=new.id;return new;end$$;
create trigger fixture_sync after update on public.perfiles_kombax_directos for each row execute function public.fixture_sync();
insert into auth.users(id) values ('${own}'),('${other}');
insert into public.perfiles_kombax_directos values ('${pid}','${own}','media','activo','verificado','verified','normal',true,'old','old','',now());
insert into public.kombax_social_perfiles(perfil_directo_id,sujeto_tipo,visible,estado,bio,publicar_habilitado) values ('${pid}','perfil_directo',true,'activo','old',false);
`);
await db.exec(await readFile('supabase/deploy/core_2027_verified_media_editorial_REVIEW.sql','utf8'));
async function actor(id){await db.query("select set_config('app.actor',$1,false)",[id]);}
const edit=()=>db.query('select public.app_kx_verified_media_editorial($1,$2,$3,$4)',[pid,'new','location','https://example.invalid']);
await actor(other);await assert.rejects(edit,/PROFILE_EDITORIAL_NOT_ALLOWED/);
await actor(own);await assert.rejects(()=>db.query('select public.app_kx_verified_media_editorial($1,$2,$3,$4)',[pid,'x','x','javascript:alert(1)']),/INVALID_EDITORIAL/);
await edit();assert.equal((await db.query("select bio from public.kombax_social_perfiles")).rows[0].bio,'new');
await db.exec("update public.kombax_social_perfiles set visible=false");await assert.rejects(edit,/PROFILE_EDITORIAL_NOT_ALLOWED/);
await db.exec("update public.kombax_social_perfiles set visible=true;update public.perfiles_kombax_directos set moderacion_estado='moderado'");await assert.rejects(edit,/PROFILE_EDITORIAL_NOT_ALLOWED/);
await db.exec("update public.perfiles_kombax_directos set moderacion_estado='normal';update auth.users set deleted_at=now()");await assert.rejects(edit,/AUTH_REQUIRED/);
await db.exec("update auth.users set deleted_at=null;create or replace function public.fixture_sync() returns trigger language plpgsql as $$begin update public.kombax_social_perfiles set bio=left(new.descripcion,800),publicar_habilitado=true where perfil_directo_id=new.id;return new;end$$");await assert.rejects(edit,/PROFILE_EDITORIAL_PROJECTION_CHANGED/);
assert.equal((await db.query("select publicar_habilitado from public.kombax_social_perfiles")).rows[0].publicar_habilitado,false);
assert.equal((await db.query("select count(*)::int n from public.kx_verified_media_editorial_audit")).rows[0].n,1);
assert.deepEqual((await db.query("select has_function_privilege('anon','public.app_kx_verified_media_editorial(uuid,text,text,text)','execute') a,has_function_privilege('authenticated','public.app_kx_verified_media_editorial(uuid,text,text,text)','execute') b")).rows,[{a:false,b:true}]);
console.log('PASS isolated editorial authorization, hidden, moderation, deleted actor, URL, trigger drift rollback, audit/grants');await db.close();
