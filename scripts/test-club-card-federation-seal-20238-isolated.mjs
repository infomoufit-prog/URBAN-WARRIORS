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
await actor(MGR);same((await status()).enabled,false);same('federation_seal' in await scan(),false);await deny(()=>request());
await e('reset role;update kx_club_card_private.federation_seal_config_20238 set enabled=true');await actor(MGR);
same((await status()).options.map(r=>r.license_id),[L]);same((await status()).seal,null);await deny(()=>request(L,false));await deny(()=>request(L2));await deny(()=>request(LF));await deny(()=>request(LP));await deny(()=>request(L,true,CR,N));
const created=await request();same(created.request.state,'pending');same(created.seal,null);same((await request()).request.id,created.request.id);same((await scan()).federation_seal,null);
await actor(H);same((await status()).options,[]);same((await status()).request,null);await deny(()=>request());same((await status()).seal,null);
await actor(B);same((await issuer()).items[0].can_approve,false);await deny(()=>decide(created.request.id,1,'approve'));await deny(()=>issuer(F2,L));
await actor(MGR);await deny(()=>decide(created.request.id,1,'approve'));await actor(A);same((await issuer()).items[0].can_approve,true);await deny(()=>decide(created.request.id,1,'approve',F,L,false));await deny(()=>decide(created.request.id,2,'approve'));same((await decide(created.request.id,1,'approve')).state,'approved');
await actor(MGR);const stamp=(await status()).seal;same(stamp.status,'convalidated');same(stamp.federation_name,'Federación DEMO');same(Object.keys(stamp).sort(),['checked_on','expires_on','federation_name','status']);same((await scan()).federation_seal,stamp);same((await scan(C2)).valid,false);same((await scan(C,'b'.repeat(64))).federation_seal,null);
await actor(H);same((await status()).seal,stamp);same((await scan()).valid,false);await actor(X);await deny(()=>status());
await actor(A);same((await decide(created.request.id,2,'revoke')).state,'revoked');await actor(MGR);same((await status()).seal,null);same((await scan()).federation_seal,null);
const second=(await request()).request;await actor(A);await decide(second.id,1,'approve');await e("reset role;update public.kombax_federation_club_relationships_v200 set status='paused' where federation_profile_id='"+F+"'");await actor(MGR);same((await status()).seal,null);same((await status()).options,[]);await e("reset role;update public.kombax_federation_club_relationships_v200 set status='active' where federation_profile_id='"+F+"'");await actor(MGR);same((await status()).seal,null);same((await status()).request.state,'invalidated');
const third=(await request()).request;await actor(A);await decide(third.id,1,'approve');await e("reset role;update public.kombax_federation_licenses_v200 set expires_at=current_date-1 where id='"+L+"'");await actor(MGR);same((await status()).seal,null);same((await scan()).federation_seal,null);await deny(()=>request());await e("reset role;update public.kombax_federation_licenses_v200 set expires_at=current_date+30 where id='"+L+"'");await actor(MGR);same((await status()).seal,null);
const fourth=(await request()).request;await actor(A);await decide(fourth.id,1,'approve');await actor(MGR);same((await withdraw(fourth.id,2)).state,'withdrawn');same((await status()).seal,null);
const fifth=(await request()).request;await actor(A);await decide(fifth.id,1,'approve');await e("reset role;update public.perfiles_kombax_directos set verificacion_estado='pending' where id='"+F+"'");await actor(MGR);same((await status()).seal,null);await e("reset role;update public.perfiles_kombax_directos set verificacion_estado='verificado' where id='"+F+"'");await actor(MGR);same((await status()).seal,null);
const sixth=(await request()).request;await actor(A);await decide(sixth.id,1,'approve');await e("reset role;update kx_club_card_private.cards set state='revoked' where id='"+CR+"'");await actor(MGR);same((await scan()).valid,false);await deny(()=>status());
await e("reset role;update kx_club_card_private.cards set state='active' where id='"+CR+"'");await actor(MGR);same((await status()).seal,null);

const seventh=(await request()).request;await actor(A);await decide(seventh.id,1,'approve');await e("reset role;update public.clubes set activo=false where id='"+C+"'");await actor(MGR);same((await status()).seal,null);await e("reset role;update public.clubes set activo=true where id='"+C+"'");await actor(MGR);same((await status()).seal,null);
const eighth=(await request()).request;await actor(A);await decide(eighth.id,1,'approve');await e("reset role;update public.socios set kombax_acceso_estado='inactivo' where id='"+M+"'");await actor(MGR);await deny(()=>status());await e("reset role;update public.socios set kombax_acceso_estado='activo' where id='"+M+"'");await actor(MGR);same((await status()).seal,null);
await actor(MGR,'authenticated','no');await deny(()=>status());same((await scan()).valid,false);
await actor(MGR,'anon');await deny(()=>status());await deny(()=>scan());await actor(MGR,'service_role');await deny(()=>request());
await actor(MGR);await deny(()=>db.query('select * from kx_club_card_private.federation_seals_20238'));await deny(()=>db.query('select * from kx_club_card_private.federation_seal_audit_20238'));await e('reset role');same(await q("(select count(*)::int from kx_club_card_private.federation_seals_20238)"),8);same(await q("(select count(*)::int from kx_club_card_private.federation_seal_audit_20238)"),24); // eight requests with explicit decision and terminal audit.
console.log('PASS '+checks+' club federation seal isolated checks');
}finally{await db.close()}
