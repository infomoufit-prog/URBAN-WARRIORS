import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const A=id(1),B=id(2),actor=id(3),student=id(4),member=id(5),other=id(6);
await db.exec(`
create role anon;create role authenticated;create role service_role;create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.actor',true),'')::uuid $$;
create table auth.users(id uuid primary key,deleted_at timestamptz,banned_until timestamptz,is_anonymous boolean);
create table clubes(id uuid primary key,nombre text,activo boolean,branding_version int,theme_id text,logo_url text,cover_url text);
create table miembros_club(club_id uuid,perfil_id uuid,activo boolean,rol text);
create table perfiles(id uuid primary key,nombre text,apellidos text);
create table socios(id uuid primary key,club_id uuid,perfil_id uuid,nombre text,apellidos text,unique(club_id,id));
create type public.estado_cuota as enum ('pendiente','pendiente_validacion','pagada','parcialmente_pagada','anulada','exenta');
create table cuotas(id uuid primary key,club_id uuid,socio_id uuid,estado public.estado_cuota,importe numeric,periodo date,tarifa_id uuid,origen text,categoria_financiera text,concepto text,creado_en timestamptz default now(),unique(club_id,id));
create table pagos(id uuid primary key default gen_random_uuid(),club_id uuid,cuota_id uuid,estado_validacion text,importe numeric,fecha date,validado_en timestamptz,creado_en timestamptz default now(),metodo text,comunicado_por uuid,validado_por uuid);
create table disciplinas(id uuid,club_id uuid,nombre text);create table tarifas(id uuid,club_id uuid,disciplina_id uuid);create table socio_disciplinas(club_id uuid,socio_id uuid,disciplina_id uuid,activa boolean);
create type public.rol_club as enum ('direccion','secretaria','economia','alumno','tutor');

create table tutores_socios(id uuid,club_id uuid,socio_id uuid,tutor_perfil_id uuid,contacto_principal boolean);
create table notificaciones(club_id uuid,perfil_id uuid,rol_destino public.rol_club,clave text,tipo text,titulo text,cuerpo text,ruta text,datos jsonb,creada_por uuid);
create unique index notif_role on notificaciones(club_id,rol_destino,clave) where clave is not null and rol_destino is not null;
create unique index notif on notificaciones(club_id,perfil_id,clave) where clave is not null and perfil_id is not null;
create function public.tiene_rol_club(c uuid, variadic roles text[]) returns boolean language sql stable security definer as $$select exists(select 1 from public.miembros_club where club_id=c and perfil_id=auth.uid() and activo and rol=any(roles))$$;
create function public.puede_ver_socio(s uuid) returns boolean language sql stable security definer as $$select exists(select 1 from public.socios where id=s and perfil_id=auth.uid())$$;
create schema kx_entity_docs_private;create table kx_entity_docs_private.documents(id uuid primary key,club_id uuid,estado text,category text);
insert into clubes(id,nombre,activo) values('${A}','Entidad',true),('${B}','Otra',true);
insert into auth.users values('${actor}',null,null,false),('${student}',null,null,false),('${other}',null,null,false);
insert into perfiles values('${actor}','Gestor','Test'),('${student}','Alumno','Test');
insert into miembros_club values('${A}','${actor}',true,'direccion'),('${A}','${student}',true,'alumno'),('${B}','${other}',true,'direccion');
insert into socios values('${member}','${A}','${student}','Alumno','Test');
`);
let legacy=await readFile(new URL('../supabase/migration_archive/R306_no_ejecutar/016_recibos_cuota.sql',import.meta.url),'utf8');
await db.exec(legacy.split('-- Compatibilidad')[0]+'commit;');
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_finance_expenses_REVIEW.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_optional_billing_documents_REVIEW.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_billing_invoice_lines_REVIEW.sql',import.meta.url),'utf8'));
await db.exec(`
create schema if not exists private;
 alter table notificaciones add column ciclo_estado text default 'activo', add column archivado_en timestamptz, add column archivado_por uuid, add column papelera_en timestamptz, add column papelera_por uuid, add column leida boolean default false, add column leida_en timestamptz;
create table public.app_mutation_requests(request_id uuid primary key,user_id uuid,club_id uuid,operation text,result jsonb,created_at timestamptz default now(),completed_at timestamptz);
create table public.invitaciones_club(id uuid);
alter table cuotas add column pago_comunicado_en timestamptz,add column avisos_pausados boolean default false,add column motivo_pausa_avisos text,add column avisos_pausados_hasta date,add column avisos_pausados_por uuid,add column avisos_pausados_en timestamptz,add column actualizado_en timestamptz,add column vencimiento date,add column concepto_publico text;
alter table pagos add column socio_id uuid,add column referencia text,add column justificante_url text,add column observaciones text,add column comunicado_en timestamptz,add column motivo_rechazo text,add column rechazado_en timestamptz;
create function public.es_miembro_club(c uuid) returns boolean language sql stable as $$ select exists(select 1 from public.miembros_club where club_id=c and perfil_id=auth.uid() and activo) $$;
`);
for (const name of ['puede_aportar_pago_socio','comunicar_pago_cuota','validar_pago_cuota','notificar_pago_validado','registrar_cobro_cuota','kombax_payment_validation_notification_sync_r117','app_mutate_v160_legacy','app_mutate_v160_pre_student_age_r59','app_mutate_v160']) {
  await db.exec((await readFile(new URL('./fixtures/student-payment-live-20261227/'+name+'.sql',import.meta.url),'utf8')));
}
await db.exec(`
create trigger trg_kombax_payment_validation_notification_sync_r117 after insert or update of estado_validacion on public.pagos for each row execute function private.kombax_payment_validation_notification_sync_r117();
create trigger trg_notificar_pago_validado after update of estado_validacion on public.pagos for each row execute function public.notificar_pago_validado();
-- The intervening wrappers in production delegate these operations to legacy.
-- Isolated pass-through, no external integrations.
create function public.app_mutate_v160_pre_finance_stability_155(text,jsonb,uuid) returns jsonb language sql security definer as $$select public.app_mutate_v160_legacy($1,$2,$3)$$;
revoke all on function app_mutate_v160_pre_student_age_r59(text,jsonb,uuid) from public,anon,authenticated,service_role;
revoke all on function app_mutate_v160(text,jsonb,uuid) from public,anon,service_role;
grant execute on function app_mutate_v160(text,jsonb,uuid) to authenticated;
revoke all on function app_mutate_v160_legacy(text,jsonb,uuid) from public,anon,authenticated,service_role;
revoke all on function comunicar_pago_cuota(uuid,numeric,date,text,text,text,text),validar_pago_cuota(uuid,text,text) from public,anon,authenticated;
`);
const as=async a=>db.exec(`reset role;set app.actor='${a}';set role authenticated`);
const get=async (sql,args=[])=>Object.values((await db.query(sql,args)).rows[0])[0];
const fee=async (n,club=A,socio=member)=>{let q=id(n);await db.exec(`reset role;insert into cuotas(id,club_id,socio_id,estado,importe,periodo,origen,categoria_financiera,concepto,vencimiento) values('${q}','${club}','${socio}','pendiente',66,current_date,'cuota','cuota','Producto',current_date+1);`);return q};
let reqn=200;
const call=(op,payload)=>get('select public.app_mutate_v160($1,$2,$3)',[op,JSON.stringify(payload),id(reqn++)]);
const declare=(q,club=A,amount=66,method='efectivo')=>call('pago.comunicar',{club_id:club,cuota_id:q,importe:amount,fecha:'2026-12-26',metodo:method,referencia:'TEST',observaciones:'demo'});
const validate=(p,club=A,decision='validado')=>call('pago.validar',{club_id:club,pago_id:p,decision,motivo:decision==='rechazado'?'demo reject':null});
await as(actor);await get('select app_kx_billing_doc_policy_save_v1($1,$2,$3,true)',[A,'*',JSON.stringify({receipt_mode:'automatic',delivery_mode:'automatic',invoice_enabled:true,series:'TEST',template:{name:'Entidad',show_cif:false,vat_rate:21}})]);
const q=await fee(10);await as(student);
await assert.rejects(declare(q),/FINANCE_MUTATION_FORBIDDEN/);
await db.exec('reset role');
console.log('BEFORE: student permission regression reproduced');
console.log('source hashes',await db.query("select proname,md5(prosrc) from pg_proc where proname in ('app_mutate_v160_pre_student_age_r59','app_mutate_v160')"));
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_student_payment_communication_REVIEW.sql',import.meta.url),'utf8'));
await as(student);const p=await declare(q);assert.equal(p.data.estado_validacion,'pendiente');
await assert.rejects(validate(p.data.id),/FINANCE_MUTATION_FORBIDDEN/);
await assert.rejects(declare(q),/FINANCE_PAYMENT_DUPLICATE|Ya existe un pago/);
await db.exec('reset role');assert.equal(await get('select count(*)::int from pagos where cuota_id=$1',[q]),1);
assert.equal(await get('select estado::text from cuotas where id=$1',[q]),'pendiente_validacion');
assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[q]),0);
assert.equal(await get("select count(*)::int from notificaciones where rol_destino is not null and datos->>'cuota_id'=$1",[q]),3);
await as(other);await assert.rejects(validate(p.data.id,B),/FINANCE_PAYMENT_NOT_FOUND/);
// Reproduce production protection, which the earlier payment fixture omitted.
await db.exec(`reset role;alter table notificaciones add column restaurar_hasta timestamptz;
create function public.app_guard_ciclo_v038() returns trigger language plpgsql as $$
begin
  if (new.ciclo_estado,new.archivado_en,new.archivado_por,new.papelera_en,new.papelera_por,new.restaurar_hasta)
     is distinct from
     (old.ciclo_estado,old.archivado_en,old.archivado_por,old.papelera_en,old.papelera_por,old.restaurar_hasta)
     and coalesce(current_setting('kombax.lifecycle_gateway',true),'')<>'on' then
    raise exception 'LIFECYCLE_GATEWAY_REQUIRED';
  end if;
  return new;
end $$;
create trigger notificaciones_guard_ciclo_v038 before update on public.notificaciones for each row execute function app_guard_ciclo_v038();
`);
await as(actor);await assert.rejects(validate(p.data.id),/LIFECYCLE_GATEWAY_REQUIRED/);
await db.exec('reset role');assert.equal(await get('select estado_validacion from pagos where id=$1',[p.data.id]),'pendiente');
assert.equal(await get('select estado::text from cuotas where id=$1',[q]),'pendiente_validacion');
assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[q]),0);
const sourceHash=await get("select md5(prosrc) from pg_proc where oid='private.kombax_payment_validation_notification_sync_r117()'::regprocedure");
assert.equal(sourceHash,'dba33f0264d07635903fba318b2d5117','exact live notification trigger');
await db.exec(await readFile(new URL('../supabase/deploy/core_2027_payment_notification_lifecycle_REVIEW.sql',import.meta.url),'utf8'));
// A lookalike key and a different club must remain unaffected by the repair.
await db.exec(`insert into notificaciones(club_id,rol_destino,clave,datos) values('${A}','direccion','pago-pendiente-falso',jsonb_build_object('pago_id','${p.data.id}')),('${B}','direccion','pago-pendiente-${p.data.id}-direccion',jsonb_build_object('pago_id','${p.data.id}'));`);
await as(actor);await validate(p.data.id);await db.exec('reset role');
assert.equal(await get("select coalesce(current_setting('kombax.lifecycle_gateway',true),'')"),'');
assert.equal(await get("select count(*)::int from notificaciones where clave='pago-pendiente-falso' and ciclo_estado='activo'"),1);
assert.equal(await get("select count(*)::int from notificaciones where club_id=$1 and ciclo_estado='activo'",[B]),1);
await assert.rejects(db.exec("update notificaciones set ciclo_estado='archivado' where clave='pago-pendiente-falso'"),/LIFECYCLE_GATEWAY_REQUIRED/);
console.log('PASS production lifecycle guard regression: review now archives only exact notices, restores guard, leaves unrelated records and payment security untouched');
assert.equal(await get('select estado::text from cuotas where id=$1',[q]),'pagada');
assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[q]),1);
await as(actor);await assert.rejects(validate(p.data.id),/ALREADY_REVIEWED/);
await db.exec('reset role');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[q]),1);
const receipt=await get('select id from recibos_cuota where cuota_id=$1',[q]);await as(student);assert.ok(await get('select app_kx_billing_doc_receipt_snapshot_v1($1,$2)',[A,receipt]));
await as(other);await assert.rejects(get('select app_kx_billing_doc_receipt_snapshot_v1($1,$2)',[A,receipt]),/FORBIDDEN/);
await db.exec('reset role');assert.equal(await get("select count(*)::int from notificaciones where clave=$1 and perfil_id=$2",['recibo-'+q,student]),1);assert.equal(await get("select count(*)::int from notificaciones where rol_destino is not null and ciclo_estado='activo' and datos->>'cuota_id'=$1",[q]),0);
const adminQ=await fee(14);const register=()=>call('pago.registrar_admin',{club_id:A,cuota_id:adminQ,importe:66,fecha:'2026-12-26',metodo:'efectivo',referencia:'CAJA-TEST'});await as(student);await assert.rejects(register(),/FORBIDDEN/);await as(actor);assert.equal((await register()).data.estado_validacion,'validado');await db.exec('reset role');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[adminQ]),1);
const q2=await fee(11);await as(student);await assert.rejects(declare(q2,A,67),/EXCEEDS_REMAINING/);await assert.rejects(declare(q2,A,0),/AMOUNT_INVALID/);
const part=await declare(q2,A,20,'transferencia');await as(actor);await validate(part.data.id);await db.exec('reset role');assert.equal(await get('select estado::text from cuotas where id=$1',[q2]),'parcialmente_pagada');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[q2]),0);
await as(student);const rem=await declare(q2,A,46,'transferencia');await as(actor);await validate(rem.data.id);await db.exec('reset role');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[q2]),1);
// Same-club other student, foreign club, manager not entitled to impersonate payer, inactive membership.
const alien=id(90),alienMember=id(91),tutor=id(92);
await db.exec(`insert into auth.users values('${alien}',null,null,false),('${tutor}',null,null,false); insert into perfiles values('${alien}','Other','Test'),('${tutor}','Tutor','Test');insert into socios values('${alienMember}','${A}','${alien}','Other','Student'); insert into miembros_club values('${A}','${alien}',true,'alumno'),('${A}','${tutor}',true,'tutor');insert into tutores_socios(id,club_id,socio_id,tutor_perfil_id,contacto_principal) values(gen_random_uuid(),'${A}','${member}','${tutor}',true);`);
const foreign=await fee(12,A,alienMember), own=await fee(13);await as(student);await assert.rejects(declare(foreign),/FORBIDDEN/);await assert.rejects(declare(own,B),/FORBIDDEN/);await as(actor);await assert.rejects(declare(own),/FORBIDDEN/);await as(tutor);const pt=await declare(own,A,66,'transferencia');await as(actor);await validate(pt.data.id,A,'rechazado');await db.exec('reset role');assert.equal(await get('select estado::text from cuotas where id=$1',[own]),'pendiente');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[own]),0);
await db.exec(`update miembros_club set activo=false where perfil_id='${student}'`);await as(student);await assert.rejects(declare(own),/FORBIDDEN/);
const manualQ=await fee(15);await as(actor);await get('select app_kx_billing_doc_policy_save_v1($1,$2,$3,true)',[A,'*',JSON.stringify({receipt_mode:'manual',delivery_mode:'manual',invoice_enabled:true,series:'TEST',template:{name:'Entidad',show_cif:false,vat_rate:21}})]);await db.exec(`reset role;update miembros_club set activo=true where perfil_id='${student}'`);await as(student);const mp=await declare(manualQ);await as(actor);await validate(mp.data.id);await db.exec('reset role');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[manualQ]),0);await as(actor);const prev=await get('select app_kx_billing_doc_preview_v1($1,$2,$3,$4)',[A,manualQ,'receipt','{}']);assert.equal(prev.can_issue,true);await get('select app_kx_billing_doc_receipt_issue_v1($1,$2,$3,true)',[A,manualQ,JSON.stringify({_revision:prev.revision})]);await db.exec('reset role');assert.equal(await get('select count(*)::int from recibos_cuota where cuota_id=$1',[manualQ]),1);
await db.exec('reset role;set role anon');await assert.rejects(declare(own),/permission denied/);
await db.close();console.log('PASS student/tutor payment declaration, exact club/member, admin-only review, pending, partial, denied overpay/duplicate, rejection and automatic receipt, holder access / cross-club denial');
