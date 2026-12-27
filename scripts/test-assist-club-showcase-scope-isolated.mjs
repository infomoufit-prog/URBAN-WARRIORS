import {PGlite} from '@electric-sql/pglite';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const db=new PGlite(),id=n=>`d3c4bcdc-abcd-4567-8012-${String(n).padStart(12,'0')}`, [actor,other,club,club2,provider,provider2]=[1,2,3,4,5,6].map(id);
let n=0;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema kombax_commercial;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('fixture.uid',true),'')::uuid$$;create table auth.users(id uuid,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);create table public.clubes(id uuid,activo boolean);create table public.miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text,coordinacion boolean);create table public.kombax_solicitudes_alta(club_id uuid,tipo text,estado text);create table public.kombax_showcase_marcas(id uuid,club_id uuid,sujeto_tipo text,perfil_directo_id uuid,estado text,verificada boolean,nombre text);create function kombax_commercial.active_plan_r64(text,uuid) returns text language sql stable as $$select case when $2='${club}' then 'premium' else '' end$$;create function public.app_kombax_showcase_puede_gestionar_v045(uuid) returns boolean language sql stable as $$select true$$;
 insert into auth.users values('${actor}',null,null,false),('${other}',null,null,false);insert into public.clubes values('${club}',true),('${club2}',true);insert into public.miembros_club values('${club}','${actor}',true,'direccion',false),('${club2}','${other}',true,'direccion',false);insert into public.kombax_showcase_marcas values('${provider}','${club}','club',null,'publicada',true,'Club 1'),('${provider2}','${club2}','club',null,'publicada',true,'Club 2');`);
 await db.exec(await readFile('supabase/deploy/core_2027_assist_club_showcase_scope_REVIEW.sql','utf8'));
 const query=(sql,params=[])=>db.query(sql,params).then(x=>x.rows);
 const call=club=>query('select public.app_kx_assist_club_showcase_provider_v1($1) data',[club]).then(x=>x[0].data);
 const deny=async club=>{await assert.rejects(call(club),/denied|AUTH_REQUIRED|KX_ASSIST_CLUB_SHOWCASE_DENIED/i);n++;};
 await db.exec('set role anon');await deny(club);await db.exec('reset role');await db.query("select set_config('fixture.uid',$1,false)",[actor]);await db.exec('set role authenticated');
 const p=await call(club);assert.equal(p.id,provider);assert.deepEqual(Object.keys(p).sort(),['id','club_id','sujeto_tipo','nombre','verificada','estado'].sort());n+=2;
 await deny(club2);await db.exec('reset role');
 for(const change of [`update public.miembros_club set rol='alumno' where perfil_id='${actor}'`,`update public.miembros_club set rol='direccion',activo=false where perfil_id='${actor}'`,`update public.miembros_club set activo=true where perfil_id='${actor}';update public.clubes set activo=false where id='${club}'`,`update public.clubes set activo=true;update public.kombax_showcase_marcas set verificada=false where id='${provider}'`,`update public.kombax_showcase_marcas set verificada=true;update auth.users set is_anonymous=true where id='${actor}'`]){
 await db.exec(change);await db.exec('set role authenticated');await deny(club);await db.exec('reset role');}
 await db.exec(`update auth.users set is_anonymous=false;delete from public.kombax_showcase_marcas where id='${provider}'`);await db.exec('set role authenticated');assert.equal(await call(club),null);n++;await db.exec('reset role');
 assert.equal((await query('select count(*)::int n from public.kombax_showcase_marcas'))[0].n,1);n++;console.log(`PASS ${n}: exact club provider, denied anon/other club/student/dormant/anonymous/unverified, no provider provision.`);
}finally{await db.close();}
