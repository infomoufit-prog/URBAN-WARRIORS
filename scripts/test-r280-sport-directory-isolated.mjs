import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(), id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');let count=0;
const as=n=>db.query("select set_config('qa.uid',$1,false)",[n?id(n):'']);
const query=async(s,p=[]) => (await db.query(s,p)).rows[0]?.v;
const ok=(label,condition)=>{assert.ok(condition,label);console.log('PASS '+(++count)+' '+label);};
try{
await db.exec(`create role anon;create role authenticated;create schema auth;grant usage on schema auth to authenticated;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('qa.uid',true),'')::uuid$$;
create table perfiles(id uuid primary key);create table perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,nombre_publico text);
create table kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
create table kombax_social_perfiles(id uuid primary key,perfil_directo_id uuid,visible boolean,estado text);`);
for(const n of [1,2,3,4,5,6])await db.query('insert into perfiles values($1)',[id(n)]);
for(const [n,type] of [[1,'competidor'],[2,'competidor'],[3,'competidor'],[4,'federacion'],[5,'federacion']])await db.query('insert into perfiles_kombax_directos values($1,$2,$3,\'activo\',\'verificado\',$4)',[id(n+100),id(n),type,'QA '+n]);
for(const [n,age] of [[1,30],[2,31],[3,17]])await db.query("insert into kombax_account_private_r117 values($1,(current_date-make_interval(years=>$2))::date)",[id(n),age]);
await db.query("insert into kombax_social_perfiles values($1,$2,true,'activo')",[id(201),id(101)]);
await db.exec(fs.readFileSync('supabase/migration_archive/R306_no_ejecutar/20261215171000_kombax_sport_directory_r280.sql','utf8'));
const save=(n,visible=true,social=false,fights=10,wins=6,losses=3,draws=1)=>query('select kx_sport_save_r280($1,$2,$3,$4,$5,$6,$7,$8,$9) v',[id(n+100),'Homónimo QA','Zona QA',visible,social,fights,wins,losses,draws]);
const search=(aid=null,issuer=null,discipline='',validity='all')=>query('select kx_sport_directory_r280($1,$2,$3,$4,$5,$6) v',[aid,'',issuer,discipline,'',validity]);
const imp=(issuer,athlete,ref,kind='competitor',discipline='MMA',from='2020-01-01',until='2099-01-01')=>query('select kx_sport_import_r280($1,$2,$3,$4,$5,$6,$7,$8,$9) v',[id(issuer+100),athlete,ref,discipline,'QA','QA-Season',kind,from,until]);
const review=(issuer,l,status)=>query('select kx_sport_review_license_r280($1,$2,$3) v',[id(issuer+100),l,status]);
await as(1);const a=await save(1,true,true);ok('una ficha por cuenta',a===await save(1,true,true));await assert.rejects(save(1,true,true,2,3,0,0));ok('consistencia combates',true);
await as(2);const b=await save(2);ok('homónimos no se fusionan',a!==b);
await as(3);await assert.rejects(save(3,true),/ADULT_REQUIRED/);const minor=await save(3,false);ok('menor no puede publicar',!(await search(minor)).length);
await as(4);const l1=await imp(4,a,'QA-A');ok('importación controlada pendiente',l1.status==='pending');ok('reimportación idempotente',(await imp(4,a,'QA-A')).license_id===l1.license_id);ok('ambiguo sin ficha a revisión',(await imp(4,null,'QA-UNKNOWN')).status==='review');ok('referencia contradictoria a revisión',(await imp(4,b,'QA-A')).status==='review');await review(4,l1.license_id,'verified');
await as(5);const l2=await imp(5,a,'QA-B','coach','Boxeo');await review(5,l2.license_id,'verified');await assert.rejects(review(5,l1.license_id,'revoked'),/NOT_AUTHORIZED/);ok('emisor ajeno bloqueado',true);
const expired=await imp(5,a,'QA-OLD','competitor','Boxeo','2000-01-01','2001-01-01');await review(5,expired.license_id,'verified');const result=await search(a);ok('una tarjeta y tres licencias',result.length===1&&result[0].licenses.length===3);ok('tipo entrenador independiente',result[0].licenses.some(l=>l.kind==='coach'));ok('combates declarados',result[0].fights===10&&result[0].wins===6&&result[0].losses===3&&result[0].record_source==='declared');ok('caducada diferenciada',result[0].licenses.some(l=>l.status==='expired'));ok('filtro misma licencia',(await search(null,id(104),'Boxeo','current')).length===0);ok('filtro federación/disciplina vigente',(await search(null,id(104),'MMA','current')).length===1);
await as(4);await review(4,l1.license_id,'revoked');ok('revocación inmediata',(await search(null,id(104),'MMA','current')).length===0);ok('sin datos sensibles en proyección',!JSON.stringify(await search(a)).includes('QA-A')&&!JSON.stringify(await search(a)).includes('account_id'));
await as(6);ok('Social opcional verdadero',await query('select kx_sport_by_social_r280($1) v',[id(201)])===a);
await as(1);await save(1,true,false);ok('Social independiente',!(await query('select kx_sport_by_social_r280($1) v',[id(201)]))&&(await search(a)).length===1);await save(1,false);await as(6);ok('ocultación detalle mismo guard',(await search(a)).length===0);ok('ocultación búsqueda',(await search()).every(x=>x.id!==a));
await as(0);await assert.rejects(search(),/AUTH_REQUIRED/);ok('anónimo bloqueado',true);
ok('tabla no concedida a authenticated',!(await query("select has_table_privilege('authenticated','public.kx_sport_athletes_r280','select') v")));
await db.exec(fs.readFileSync('supabase/migration_archive/R306_no_ejecutar/20261217190500_kx_sport_pilot_no_issuance.sql','utf8'));
await db.query("insert into perfiles_kombax_directos values($1,$2,'club','activo','verificado','QA Club')",[id(106),id(6)]);
await db.exec('set role authenticated');
for(const [actor,name] of [[6,'club'],[4,'verified federation']]){
 await as(actor);
 const denied=e=>e.code==='42501';
 await assert.rejects(imp(actor,a,'QA-BLOCKED'),denied);
 await assert.rejects(review(actor,l1.license_id,'verified'),denied);
 await assert.rejects(db.exec("update public.kx_sport_licenses_r280 set status='verified'"),denied);
 await assert.rejects(save(actor,false),/NOT_AUTHORIZED/);
 ok(name+' cannot issue or create a card as that role',true);
}
await as(1);ok('competitor private draft remains editable',a===await save(1,false));
await db.exec('reset role');
console.log('RESULT '+count+'/'+count+' PASS en PGlite ficticio; RPC exactos del candidato.');
}finally{await db.close();}
