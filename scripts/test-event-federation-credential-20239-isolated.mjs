import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),id=n=>'73000000-0000-4000-8000-'+String(n).padStart(12,'0');
const [A,B,H,MGR,X,F,F2,C,C2,M,N,L,L2,LF,LP,CR,CR2,CR3]=Array.from({length:18},(_,i)=>id(i+1));
let checks=0;const same=(a,b)=>{assert.deepEqual(a,b);checks++},deny=async f=>{await assert.rejects(f);checks++};
const e=s=>db.exec(s),q=async(s,params=[])=> (await db.query('select '+s+' v',params)).rows[0].v;
const actor=(u,role='authenticated',live='yes')=>e("reset role;set app.actor='"+u+"';set app.live='"+live+"';set role "+role);
const status=(card=CR,member=M,club=C)=>q('public.kx_club_card_federation_seal_status_20238($1,$2,$3,1)',[club,member,card]);
const request=(lic=L,confirm=true,card=CR,member=M,club=C)=>q('public.kx_club_card_federation_seal_request_20238($1,$2,$3,1,$4,$5)',[club,member,card,lic,confirm]);
const issuer=(f=F,l=L)=>q('public.kx_federation_club_seal_status_20238($1,$2)',[f,l]);
const decide=(req,rev,decision,f=F,l=L,confirm=true)=>q('public.kx_federation_club_seal_decide_20238($1,$2,$3,$4,$5,$6)',[f,l,req,rev,decision,confirm]);
const withdraw=(req,rev)=>q('public.kx_club_card_federation_seal_withdraw_20238($1,$2,$3,1,$4,$5,true)',[C,M,CR,req,rev]);
const scan=(club=C,token='a'.repeat(64),role='direccion')=>q('public.kx_club_card_scan_member_20234($1,$2,$3)',[club,token,role]);
try{
await e(`
create role anon;create role authenticated;create role service_role;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.actor',true),'')::uuid$$;
create schema kx_club_card_private;
create table public.perfiles(id uuid primary key);insert into perfiles values('${A}'),('${B}'),('${H}'),('${MGR}'),('${X}');
create table public.kombax_account_private_r117(perfil_id uuid primary key,fecha_nacimiento date);
insert into kombax_account_private_r117 select id,current_date-interval '25 years' from perfiles;
create function kx_club_card_private.enabled() returns boolean language sql stable as $$select true$$;
create function kx_club_card_private.today() returns date language sql stable as $$select current_date$$;
create function kx_club_card_private.adult_account(u uuid) returns boolean language sql stable as $$select exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento<=(current_date-interval '18 years')::date)$$;
create function kx_club_card_private.session_valid() returns boolean language sql stable as $$select auth.uid() is not null and current_setting('app.live',true)='yes'$$;
create function kx_club_card_private.require_live(boolean) returns void language plpgsql as $$begin if not kx_club_card_private.session_valid() then raise exception 'NO_SESSION';end if;end$$;
create function kx_club_card_private.require_live_write(boolean) returns void language sql as $$select kx_club_card_private.require_live($1)$$;
create table public.clubes(id uuid primary key,nombre text,activo boolean);
create table public.socios(id uuid primary key,club_id uuid,perfil_id uuid,estado text,fecha_alta date,fecha_baja date,fecha_nacimiento date,kombax_acceso_estado text);
create function kx_club_card_private.member_valid(c uuid,s uuid) returns boolean language sql stable as $$select exists(select 1 from public.socios where id=s and club_id=c and estado='activo' and kombax_acceso_estado='activo' and fecha_baja is null)$$;
create table kx_club_card_private.guardian_requests(id uuid primary key,club_id uuid,socio_id uuid,guardian_user uuid,state text);
create function kx_club_card_private.guardian_id(c uuid,s uuid,u uuid) returns uuid language sql stable as $$select id from kx_club_card_private.guardian_requests where club_id=c and socio_id=s and guardian_user=u and state='verified'$$;
create function kx_club_card_private.guardian_current(g uuid,c uuid,s uuid,u uuid) returns boolean language sql stable as $$select coalesce(g=kx_club_card_private.guardian_id(c,s,u),false)$$;
create table public.perfiles_kombax_directos(id uuid primary key,perfil_id uuid,tipo text,estado text,verificacion_estado text,moderacion_estado text,nombre_publico text,avatar_path text);
create table public.kombax_perfil_gestores(perfil_directo_id uuid,perfil_id uuid,estado text,rol text);
create table public.kombax_federation_team_v200(federation_profile_id uuid,perfil_id uuid,status text,role_code text);
create table public.kombax_federation_role_capabilities_v200(role_code text,capability_key text);
create table public.kombax_federation_club_relationships_v200(federation_profile_id uuid,club_id uuid,status text);
create table public.kombax_federation_licenses_v200(id uuid primary key,federation_profile_id uuid,club_id uuid,holder_profile_id uuid,holder_club_member_id uuid,holder_direct_profile_id uuid,holder_name text,discipline text,category text,license_number text,season text,valid_from date,expires_at date,status text,verification_status text);
insert into public.clubes values('${C}','DEMO Club',true),('${C2}','DEMO Otra',true);
insert into public.perfiles_kombax_directos values('${F}','${A}','federacion','activo','verificado','normal','Federación DEMO',null),('${F2}','${B}','federacion','activo','verificado','normal','Otra federación',null);
insert into public.socios values('${M}','${C}','${H}','activo',current_date-60,null,current_date-interval '25 years','activo'),('${N}','${C}','${X}','activo',current_date-60,null,current_date-interval '25 years','activo');
insert into public.kombax_federation_club_relationships_v200 values('${F}','${C}','active'),('${F2}','${C2}','active');
insert into public.kombax_federation_team_v200 values('${F}','${B}','active','reader');
insert into public.kombax_federation_role_capabilities_v200 values('reader','federation.licenses.read');
insert into public.kombax_federation_licenses_v200 values
('${L}','${F}','${C}','${H}','${M}',null,'Adult fixture','Boxeo','Senior','DEMO-1','2027',current_date-2,current_date+30,'active','verified'),
('${L2}','${F}','${C}','${X}','${N}',null,'Other member','Boxeo','Senior','DEMO-2','2027',current_date-2,current_date+30,'active','verified'),
('${LF}','${F2}','${C}','${H}','${M}',null,'Wrong federation','Boxeo','Senior','DEMO-3','2027',current_date-2,current_date+30,'active','verified'),
('${LP}','${F}','${C}','${H}','${M}',null,'Draft holder','Boxeo','Senior','DEMO-4','2027',current_date-2,current_date+30,'draft','pending');
create table kx_club_card_private.cards(id uuid primary key,club_id uuid,socio_id uuid,state text,revision integer,expires_on date,token_digest bytea);
insert into kx_club_card_private.cards values('${CR}','${C}','${M}','active',1,current_date+60,sha256(convert_to(repeat('a',64),'UTF8'))),('${CR2}','${C}','${N}','active',1,current_date+60,sha256(convert_to(repeat('b',64),'UTF8')));
create function kx_club_card_private.latest_card(c uuid,m uuid) returns kx_club_card_private.cards language sql stable as $$select x from kx_club_card_private.cards x where club_id=c and socio_id=m order by revision desc limit 1$$;
create function kx_club_card_private.card_current(c kx_club_card_private.cards) returns boolean language sql stable as $$select coalesce(c.state='active' and c.expires_on>=current_date and kx_club_card_private.member_valid(c.club_id,c.socio_id) and (kx_club_card_private.latest_card(c.club_id,c.socio_id)).id=c.id,false)$$;
create function kx_club_card_private.manager(c uuid,u uuid) returns boolean language sql stable as $$select c='${C}'::uuid and u='${MGR}'::uuid$$;
create function kx_club_card_private.viewer(c uuid,m uuid,u uuid) returns boolean language sql stable as $$select kx_club_card_private.manager(c,u) or exists(select 1 from public.socios where club_id=c and id=m and perfil_id=u)$$;
create function kx_club_card_private.lock_active_club(c uuid) returns void language sql as $$select null::void$$;
create function kx_club_card_private.lock_subject(c uuid,m uuid) returns void language sql as $$select null::void$$;
create function kx_club_card_private.lock_manager(c uuid,u uuid) returns void language plpgsql as $$begin if not kx_club_card_private.manager(c,u) then raise exception 'NO_MANAGER';end if;end$$;
create function public.monitor_puede_ver_socio_v057(uuid) returns boolean language sql stable as $$select false$$;
-- QR fixture reproduces exact guards/anchor; existing real QR SQL suite remains separate.
create function public.kx_club_card_scan_member_20234(p_club uuid,p_token text,p_role text) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_club_card_private.cards;s public.socios;manager boolean;debt jsonb:=null;
begin
 if NOT kx_club_card_private.session_valid() then return '{"valid":false}'::jsonb;end if;
 manager:=kx_club_card_private.manager(p_club,auth.uid());
 if not manager or p_role<>'direccion' then return '{"valid":false}'::jsonb;end if;
 select * into c from kx_club_card_private.cards where club_id=p_club and token_digest=sha256(convert_to(p_token,'UTF8'));
 if not found or NOT kx_club_card_private.card_current(c) then return '{"valid":false}'::jsonb;end if;
 select * into s from public.socios where id=c.socio_id;
 if not manager and not public.monitor_puede_ver_socio_v057(s.id) then return '{"valid":false}'::jsonb;end if;
 return jsonb_build_object('valid',true,'club_id',p_club,'member_id',s.id,'can_open_record',manager,'finance',debt);
end$$;
revoke all on function public.kx_club_card_scan_member_20234(uuid,text,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_card_scan_member_20234(uuid,text,text) to authenticated;
`);
await e(fs.readFileSync('supabase/deploy/core_2027_federation_card_20226_REVIEW.sql','utf8'));
await e(fs.readFileSync('supabase/deploy/core_2027_club_card_federation_seal_20238_REVIEW.sql','utf8'));
const [EV,EV2,R1,R2,D1,D2]=Array.from({length:6},(_,i)=>id(40+i));
await e(`
create schema kx_event_sport_control_private;create schema kx_event_license_private;create schema kx_directory;
create table public.miembros_club(club_id uuid,perfil_id uuid,rol text,activo boolean,coordinacion boolean default false);
insert into public.miembros_club values ('${C}','${MGR}','direccion',true,false),('${C}','${X}','comunicacion',true,false);
create table public.kombax_eventos_publicos(id uuid primary key,nombre text,fecha_inicio timestamptz,open boolean);
insert into public.kombax_eventos_publicos values ('${EV}','DEMO Evento',now(),true),('${EV2}','DEMO Otro',now(),true);
create table public.kombax_evento_participantes_publicos(id uuid primary key,evento_id uuid,estado_inscripcion text,origen text);
insert into public.kombax_evento_participantes_publicos values ('${R1}','${EV}','aceptada','kombax'),('${R2}','${EV}','aceptada','kombax');
create table kx_event_license_private.consents(event_id uuid,registration_id uuid,license_id uuid,holder_id uuid,club_id uuid,federation_id uuid,scope_version text,withdrawn_at timestamptz,revision int,primary key(event_id,registration_id,holder_id));
insert into kx_event_license_private.consents values ('${EV}','${R1}','${L}','${H}','${C}','${F}','scope1',null,1),('${EV}','${R2}','${L2}','${X}','${C}','${F}','scope2',null,1);
create table kx_event_license_private.candidate_fixture(event_id uuid,registration_id uuid,license_id uuid,holder_id uuid,club_id uuid,federation_id uuid,scope_version text,active boolean);
insert into kx_event_license_private.candidate_fixture select event_id,registration_id,license_id,holder_id,club_id,federation_id,scope_version,true from kx_event_license_private.consents;
create function kx_event_license_private.candidate(e uuid,r uuid,l uuid) returns table(holder_id uuid,club_id uuid,federation_id uuid,scope_version text) language sql stable as $$
 select c.holder_id,c.club_id,c.federation_id,c.scope_version from kx_event_license_private.candidate_fixture c where c.event_id=e and c.registration_id=r and c.license_id=l and c.active $$;
create function kx_event_sport_control_private.scope(src text,e uuid,t text,o uuid,w boolean) returns jsonb language plpgsql as $$begin
 if not kx_club_card_private.session_valid() or src<>'kombax_event' or e<>'${EV}'::uuid or t<>'club' or o<>'${C}'::uuid or auth.uid() not in ('${MGR}'::uuid,'${X}'::uuid) or not exists(select 1 from public.kombax_eventos_publicos where id=e and open) then raise exception 'DENIED';end if;
 return '{"federation_required":true,"can_write":true}'::jsonb;end$$;
create table kx_directory.self_publication_v1(slug text,account_id uuid,competitor_id uuid);
create table kx_directory.fixture_public(slug text,live boolean);
create function public.kx_directory_profile_v2(s text) returns jsonb language sql stable as $$select jsonb_build_object('slug',slug) from kx_directory.fixture_public where slug=s and live$$;
insert into public.perfiles_kombax_directos values ('${D1}','${H}','competidor','activo','verificado','normal','DEMO H',null),('${D2}','${X}','competidor','activo','verificado','normal','DEMO X',null);
update public.kombax_federation_licenses_v200 set holder_direct_profile_id='${D1}' where id='${L}';
update public.kombax_federation_licenses_v200 set holder_direct_profile_id='${D2}' where id='${L2}';
insert into kx_directory.self_publication_v1 values ('kx-0123456789abcdef0123456789abcdef','${H}','${D1}');
insert into kx_directory.fixture_public values ('kx-0123456789abcdef0123456789abcdef',true);
`);
await e(fs.readFileSync('supabase/deploy/core_2027_event_federation_credential_20239_REVIEW.sql','utf8'));
const list=(f=F,l=L)=>q('public.kx_federation_event_seal_recognitions_20239($1,$2)',[f,l]);
const op=(g,rev,a='approve',event=EV,reg=R1,f=F,l=L,confirm=true)=>q('public.kx_federation_event_seal_recognize_20239($1,$2,$3,$4,$5,$6,$7,$8)',[f,l,event,reg,g,rev,a,confirm]);
const check=(token,kind='federation_card',reg=R1,event=EV,club=C,source='kombax_event')=>q('public.app_kx_event_federation_credential_check_20239($1,$2,$3,$4,$5,$6,$7)',[source,event,'club',club,reg,kind,token]);const no={valid:false};
await actor(MGR);same(await check('a'.repeat(64),'club_seal'),no);
await e('reset role;update kx_event_fed_credential_private.config set enabled=true;update kx_club_card_private.federation_seal_config_20238 set enabled=true');
await actor(A);const design={confirmed:true,primary_color:'#010101',secondary_color:'#aaaaaa'};const federal=await q("public.kx_federation_card_v1('issue',$1,$2,0,$3)",[F,L,JSON.stringify(design)]);const other=await q("public.kx_federation_card_v1('issue',$1,$2,0,$3)",[F,L2,JSON.stringify(design)]);
await actor(MGR);const req=(await request()).request;await actor(A);await decide(req.id,1,'approve');same((await list()).items[0].state,'missing');
await actor(MGR);let result=await check(federal.token);same(result.valid,true);same(result.public_record_slug,'kx-0123456789abcdef0123456789abcdef');same(Object.keys(result).sort(),['valid','kind','expires_on','discipline','category','federation_name','public_record_slug'].sort());same(await check(other.token),no);same(await check(federal.token,'federation_card',R2),no);same(await check('a'.repeat(64),'club_seal'),no);await deny(()=>check(federal.token,'federation_card',R1,EV2));await deny(()=>check(federal.token,'federation_card',R1,EV,C2));await deny(()=>op(req.id,0));same(await check(federal.token,'federation_card',R1,EV,C,'club_event'),no);same(await check(federal.token,'bad'),no);
await actor(X);same(await check(federal.token),no);await actor(B);same((await list()).items[0].can_approve,false);await deny(()=>op(req.id,0));await deny(()=>op(req.id,0,'approve',EV,R1,F2,LF));await actor(A);await deny(()=>op(req.id,0,'approve',EV,R1,F,L,false));await deny(()=>op(req.id,0,'approve',EV,R2));same((await op(req.id,0)).state,'approved');same((await list()).items[0].state,'approved');await deny(()=>op(req.id,0));await actor(MGR);same((await check('a'.repeat(64),'club_seal')).valid,true);same(await check('b'.repeat(64),'club_seal'),no);same(await check('a'.repeat(64),'club_seal',R2),no);
await e('reset role;update kx_directory.fixture_public set live=false');await actor(MGR);same((await check(federal.token)).public_record_slug,null);await actor(A);same((await op(req.id,1,'revoke')).state,'revoked');await actor(MGR);same(await check('a'.repeat(64),'club_seal'),no);same((await check(federal.token)).valid,true);
await actor(A);same((await op(req.id,2)).revision,3);await e("reset role;update kx_event_license_private.consents set withdrawn_at=now(),revision=revision+1 where registration_id='"+R1+"'");await actor(MGR);same(await check(federal.token),no);same(await check('a'.repeat(64),'club_seal'),no);
await e("reset role;update kx_event_license_private.consents set withdrawn_at=null,revision=revision+1 where registration_id='"+R1+"'");await actor(MGR);same((await check(federal.token)).valid,true);same(await check('a'.repeat(64),'club_seal'),no);await actor(A);same((await op(req.id,3)).revision,4);
await e("reset role;update kx_event_license_private.candidate_fixture set active=false where registration_id='"+R1+"'");await actor(MGR);same(await check(federal.token),no);same(await check('a'.repeat(64),'club_seal'),no);
await e("reset role;update kx_event_license_private.candidate_fixture set active=true,scope_version='changed' where registration_id='"+R1+"'");await actor(MGR);same(await check(federal.token),no);same(await check('a'.repeat(64),'club_seal'),no);
await e("reset role;update kx_event_license_private.consents set scope_version='changed',revision=revision+1 where registration_id='"+R1+"'");await actor(MGR);same((await check(federal.token)).valid,true);same(await check('a'.repeat(64),'club_seal'),no);await actor(A);same((await op(req.id,4)).revision,5);
await e("reset role;update public.kombax_federation_licenses_v200 set expires_at=current_date-1 where id='"+L+"'");await actor(MGR);same(await check(federal.token),no);same(await check('a'.repeat(64),'club_seal'),no);
await actor(MGR,'authenticated','no');await deny(()=>check(federal.token));await actor(MGR,'anon');await deny(()=>check(federal.token));await actor(MGR,'service_role');await deny(()=>check(federal.token));
await actor(MGR);await deny(()=>db.query('select * from kx_event_fed_credential_private.recognitions'));await e('reset role');same(await q('(select count(*)::int from kx_event_fed_credential_private.audit)'),5);same(await q('(select count(*)::int from kx_event_fed_credential_private.recognitions)'),1);
console.log('PASS '+checks+' event federation credential checks (actual federation/club seals; isolated event boundary fixture; no arrivals)');
}finally{await db.close()}
