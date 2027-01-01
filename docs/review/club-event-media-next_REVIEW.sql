-- REVIEW ONLY. New nonpersonal private event media; never exports or copies old portrait/cover.
begin;
do $$begin if to_regnamespace('kx_club_event_cover_20235') is null or exists(select 1 from kx_club_event_cover_20235.versions) or exists(select 1 from kx_club_event_cover_20235.selected where mode<>'none') or exists(select 1 from storage.objects where bucket_id='kx-club-event-covers') then raise exception 'LEGACY_COVER_REVIEW_REQUIRED';end if;end$$;
create schema kx_club_event_media_next;
revoke all on schema kx_club_event_media_next from public,anon,authenticated,service_role;
create table kx_club_event_media_next.club_policy(club_id uuid primary key,enabled boolean not null default false,epoch uuid not null default gen_random_uuid(),expires_at timestamptz not null,owner_actor uuid not null);
create table kx_club_event_media_next.policy_audit(club_id uuid not null,owner_actor uuid not null,enabled boolean not null,epoch uuid not null,expires_at timestamptz not null,reason text not null default 'owner_decision' check(reason in('owner_decision','club_disabled','rollback')),recorded_at timestamptz not null default clock_timestamp());
create table kx_club_event_media_next.activation(event_id uuid primary key,club_id uuid not null,enabled boolean not null default false,epoch uuid not null default gen_random_uuid(),policy_epoch uuid not null,expires_at timestamptz not null);
create table kx_club_event_media_next.maintenance(singleton boolean primary key default true check(singleton),enabled boolean not null default false,last_success timestamptz);
insert into kx_club_event_media_next.maintenance default values;
create table kx_club_event_media_next.images(event_id uuid not null,club_id uuid not null,slot integer not null check(slot between 0 and 30),epoch uuid not null,revision uuid not null unique default gen_random_uuid(),actor uuid not null,request_id uuid not null,digest bytea not null check(octet_length(digest)=32),jpeg bytea not null check(octet_length(jpeg) between 4 and 262144),expires_at timestamptz not null,primary key(event_id,slot));
create index club_media_expiry_next on kx_club_event_media_next.images(expires_at);
create table kx_club_event_media_next.audit(event_id uuid not null,club_id uuid not null,slot integer not null,actor uuid,revision uuid,action text not null check(action in('save','remove','retire','activate')),notice_version text not null default 'internal-nonpersonal-v1',recorded_at timestamptz not null default clock_timestamp());
alter table kx_club_event_media_next.club_policy enable row level security;alter table kx_club_event_media_next.policy_audit enable row level security;alter table kx_club_event_media_next.activation enable row level security;alter table kx_club_event_media_next.maintenance enable row level security;alter table kx_club_event_media_next.images enable row level security;alter table kx_club_event_media_next.audit enable row level security;
revoke all on all tables in schema kx_club_event_media_next from public,anon,authenticated,service_role;
create function kx_club_event_media_next.live() returns boolean language sql stable set search_path='' as $$select auth.uid() is not null and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(auth.uid())$$;
create function kx_club_event_media_next.writer(u uuid,c uuid) returns boolean language sql stable set search_path='' as $$select kx_sport_record_private.account_live(u) and exists(select 1 from public.miembros_club where perfil_id=u and club_id=c and activo and rol::text in ('direccion','secretaria'))$$;
create function kx_club_event_media_next.healthy() returns boolean language sql stable set search_path='' as $$select exists(select 1 from kx_club_event_media_next.maintenance where singleton and enabled and last_success>statement_timestamp()-interval '2 hours')$$;
create function kx_club_event_media_next.scope(c uuid,e uuid) returns table(epoch uuid,expires_at timestamptz,editable boolean,visible boolean) language sql stable set search_path='' as $$
 select a.epoch,least(a.expires_at,((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid')+interval '30 days'),true,v.estado in('abierto','cerrado','finalizado')
 from public.eventos_competicion v join public.clubes cl on cl.id=v.club_id and cl.activo join kx_club_event_media_next.activation a on a.event_id=v.id and a.club_id=v.club_id join kx_club_event_media_next.club_policy cp on cp.club_id=v.club_id and cp.enabled and cp.epoch=a.policy_epoch and cp.expires_at>statement_timestamp() and a.expires_at<=cp.expires_at
 where v.id=e and v.club_id=c and v.ciclo_estado='activo' and v.estado in('borrador','abierto','cerrado','finalizado') and v.fecha is not null and a.enabled and a.expires_at>statement_timestamp() and a.expires_at<=statement_timestamp()+interval '60 days' and (((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid')+interval '30 days')>statement_timestamp()
 and not exists(select 1 from kx_club_event_cover_20235.versions z where z.event_id=e and z.club_id=c) and not exists(select 1 from kx_club_event_cover_20235.selected z where z.event_id=e and z.club_id=c and z.mode<>'none')
$$;
create function kx_club_event_media_next.readable(c uuid,e uuid,s integer) returns boolean language sql stable set search_path='' as $$select kx_club_event_media_next.live() and kx_club_event_media_next.healthy() and exists(select 1 from kx_club_event_media_next.scope(c,e) x where kx_club_event_media_next.writer(auth.uid(),c) or (s=0 and x.visible and exists(select 1 from public.miembros_club m where m.club_id=c and m.perfil_id=auth.uid() and m.activo)))$$;
create function public.kx_club_event_media_list_next(p_club uuid,p_event uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare manage boolean;rows jsonb;ep uuid;until_at timestamptz;begin
 if not coalesce(kx_club_event_media_next.readable(p_club,p_event,0),false) then
  if kx_club_event_media_next.live() and kx_club_event_media_next.writer(auth.uid(),p_club) and kx_club_event_media_next.healthy() and exists(select 1 from public.eventos_competicion v join public.clubes c on c.id=v.club_id and c.activo join kx_club_event_media_next.club_policy cp on cp.club_id=c.id and cp.enabled and cp.expires_at>statement_timestamp() where v.id=p_event and c.id=p_club and v.ciclo_estado='activo' and v.estado in('borrador','abierto','cerrado','finalizado') and v.fecha is not null and ((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid')+interval '30 days'>statement_timestamp() and not exists(select 1 from kx_club_event_cover_20235.versions where event_id=p_event and club_id=p_club) and not exists(select 1 from kx_club_event_cover_20235.selected where event_id=p_event and club_id=p_club and mode<>'none')) then return jsonb_build_object('club',p_club,'event',p_event,'can_manage',true,'can_activate',true,'epoch',null,'expires_at',null,'items','[]'::jsonb);end if;
  raise exception 'MEDIA_DENIED' using errcode='42501';end if;
 select epoch,expires_at into ep,until_at from kx_club_event_media_next.scope(p_club,p_event);manage:=kx_club_event_media_next.writer(auth.uid(),p_club);
 select coalesce(jsonb_agg(jsonb_build_object('slot',slot,'revision',revision) order by slot),'[]') into rows from kx_club_event_media_next.images where club_id=p_club and event_id=p_event and epoch=ep and expires_at>statement_timestamp() and (slot=0 or manage);
 return jsonb_build_object('club',p_club,'event',p_event,'can_manage',manage,'can_activate',false,'epoch',ep,'expires_at',until_at,'items',rows);end$$;
create function public.kx_club_event_media_read_next(p_club uuid,p_event uuid,p_slot integer,p_revision uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare i kx_club_event_media_next.images;begin
 if p_slot is null or p_slot not between 0 and 30 or not coalesce(kx_club_event_media_next.readable(p_club,p_event,p_slot),false) then raise exception 'MEDIA_DENIED' using errcode='42501';end if;
 select x.* into i from kx_club_event_media_next.images x join kx_club_event_media_next.scope(p_club,p_event) s on s.epoch=x.epoch where x.club_id=p_club and x.event_id=p_event and x.slot=p_slot and x.revision=p_revision and x.expires_at>statement_timestamp();
 return jsonb_build_object('club',p_club,'event',p_event,'slot',p_slot,'revision',p_revision,'jpeg',case when i.revision is not null then replace(encode(i.jpeg,'base64'),E'\n','') end);end$$;
-- List thumbnail only: exact cover, never gallery metadata or bytes. Known revision gets a fresh proof, not another image.
create function public.kx_club_event_media_cover_card_next(p_club uuid,p_event uuid,p_known uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare i kx_club_event_media_next.images;begin
 if not coalesce(kx_club_event_media_next.readable(p_club,p_event,0),false) then return null;end if;
 select x.* into i from kx_club_event_media_next.images x join kx_club_event_media_next.scope(p_club,p_event) s on s.epoch=x.epoch where x.club_id=p_club and x.event_id=p_event and x.slot=0 and x.expires_at>statement_timestamp();
 if not found then return null;end if;
 return jsonb_build_object('club',p_club,'event',p_event,'revision',i.revision,'expires_at',i.expires_at,'jpeg',case when p_known is null then replace(encode(i.jpeg,'base64'),E'\n','') end);end$$;
create function kx_club_event_media_next.clean_jpeg(b bytea) returns boolean language plpgsql immutable set search_path='' as $$
declare n integer:=octet_length(b);i integer:=2;m integer;l integer;sof boolean:=false;dqt boolean:=false;dht boolean:=false;jfif boolean:=false;
begin
 if b is null or n<64 or n>262144 or substring(b,1,2)<>decode('ffd8','hex') or substring(b,n-1,2)<>decode('ffd9','hex') then return false;end if;
 while i<n-2 loop
  if get_byte(b,i)<>255 or i+3>=n then return false;end if;
  m:=get_byte(b,i+1);i:=i+2;l:=get_byte(b,i)*256+get_byte(b,i+1);
  if l<2 or i+l>=n then return false;end if;
  if m=224 then
   if jfif or i<>4 or l<>16 or substring(b,i+3,5)<>decode('4a46494600','hex') or get_byte(b,i+14)<>0 or get_byte(b,i+15)<>0 then return false;end if;jfif:=true;
  elsif m=219 then dqt:=true;
  elsif m=196 then dht:=true;
  elsif m=192 then
   if sof or l<>17 or get_byte(b,i+2)<>8 or get_byte(b,i+3)*256+get_byte(b,i+4)<>540 or get_byte(b,i+5)*256+get_byte(b,i+6)<>960 or get_byte(b,i+7)<>3 then return false;end if;sof:=true;
  elsif m=218 then
   if not(sof and dqt and dht) or l<>12 or get_byte(b,i+2)<>3 then return false;end if;
   i:=i+l;
   -- Entropy: escaped bytes and terminal EOI only, no APP/COM/additional scan.
   while i<n-1 loop
    if get_byte(b,i)<>255 then i:=i+1;continue;end if;
    m:=get_byte(b,i+1);
    if m=217 then return i=n-2;end if;
    if m=0 then i:=i+2;continue;end if;
    return false;
   end loop;
   return false;
  else return false;
  end if;
  i:=i+l;
 end loop;
 return false;
end$$;

create function public.kx_club_event_media_upload_next(p_actor uuid,p_session uuid,p_club uuid,p_event uuid,p_slot integer,p_epoch uuid,p_expected uuid,p_request uuid,p_notice text,p_confirm boolean,p_jpeg text) returns jsonb language plpgsql security definer set search_path='' as $$declare i kx_club_event_media_next.images;b bytea;d bytea;s record;begin
 if p_actor is null or p_session is null or p_request is null or p_slot is null or p_slot not between 0 and 30 or p_notice is distinct from 'internal-nonpersonal-v1' or p_confirm is distinct from true or not kx_club_event_media_next.healthy() then raise exception 'MEDIA_DENIED' using errcode='42501';end if;
 perform 1 from auth.users where id=p_actor and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>clock_timestamp()) for share;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.clubes where id=p_club and activo for share;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.eventos_competicion where id=p_event and club_id=p_club for update;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.miembros_club where perfil_id=p_actor and club_id=p_club and activo and rol::text in ('direccion','secretaria') for share;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from kx_club_event_media_next.activation where event_id=p_event and club_id=p_club for share;if not found then raise exception 'MEDIA_DENIED';end if;
 select * into s from kx_club_event_media_next.scope(p_club,p_event);if not found or p_epoch is distinct from s.epoch or not s.editable or not kx_club_event_media_next.writer(p_actor,p_club) then raise exception 'MEDIA_DENIED';end if;
 if p_jpeg is null or length(p_jpeg)>349528 or length(p_jpeg)%4<>0 or p_jpeg!~'^[A-Za-z0-9+/]+={0,2}$' then raise exception 'MEDIA_INVALID';end if;
 b:=decode(p_jpeg,'base64');if not kx_club_event_media_next.clean_jpeg(b) then raise exception 'MEDIA_INVALID';end if;d:=sha256(b);
 select * into i from kx_club_event_media_next.images where event_id=p_event and slot=p_slot for update;
 if i.request_id=p_request then if i.actor<>p_actor or i.epoch<>s.epoch or i.digest is distinct from d then raise exception 'MEDIA_STALE';end if;return jsonb_build_object('ok',true,'slot',p_slot,'revision',i.revision,'replayed',true);end if;
 if p_expected is distinct from i.revision or (i.event_id is not null and (i.club_id<>p_club or i.epoch<>s.epoch)) then raise exception 'MEDIA_STALE';end if;
 if (select count(*) from kx_club_event_media_next.audit where event_id=p_event and club_id=p_club and action='save' and recorded_at>statement_timestamp()-interval '24 hours')>=62 then raise exception 'MEDIA_LIMIT';end if;
 insert into kx_club_event_media_next.images(event_id,club_id,slot,epoch,actor,request_id,digest,jpeg,expires_at) values(p_event,p_club,p_slot,s.epoch,p_actor,p_request,d,b,s.expires_at) on conflict(event_id,slot) do update set revision=gen_random_uuid(),actor=excluded.actor,request_id=excluded.request_id,digest=excluded.digest,jpeg=excluded.jpeg,expires_at=excluded.expires_at returning * into i;
 insert into kx_club_event_media_next.audit(event_id,club_id,slot,actor,revision,action) values(p_event,p_club,p_slot,p_actor,i.revision,'save');return jsonb_build_object('ok',true,'slot',p_slot,'revision',i.revision,'replayed',false);end$$;
create function public.kx_club_event_media_remove_next(p_club uuid,p_event uuid,p_slot integer,p_revision uuid) returns boolean language plpgsql security definer set search_path='' as $$declare i kx_club_event_media_next.images;begin
 if not coalesce(kx_club_event_media_next.live() and kx_club_event_media_next.writer(auth.uid(),p_club),false) then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.eventos_competicion where id=p_event and club_id=p_club for update;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.miembros_club where perfil_id=auth.uid() and club_id=p_club and activo and rol::text in ('direccion','secretaria') for share;if not found then raise exception 'MEDIA_DENIED';end if;
 delete from kx_club_event_media_next.images where event_id=p_event and club_id=p_club and slot=p_slot and revision=p_revision returning * into i;
 if not found then return false;end if;insert into kx_club_event_media_next.audit(event_id,club_id,slot,actor,revision,action) values(p_event,p_club,p_slot,auth.uid(),i.revision,'remove');return true;end$$;
create function kx_club_event_media_next.retire(c uuid,e uuid) returns void language sql security definer set search_path='' as $$with gone as(delete from kx_club_event_media_next.images where club_id=c and event_id=e returning event_id,club_id,slot,revision) insert into kx_club_event_media_next.audit(event_id,club_id,slot,revision,action) select event_id,club_id,slot,revision,'retire' from gone$$;
create function kx_club_event_media_next.activation_changed() returns trigger language plpgsql security definer set search_path='' as $$begin
 if tg_op='DELETE' then perform kx_club_event_media_next.retire(old.club_id,old.event_id);return old;end if;
 if new.enabled and (not exists(select 1 from kx_club_event_media_next.club_policy cp where cp.club_id=new.club_id and cp.enabled and cp.epoch=new.policy_epoch and cp.expires_at>clock_timestamp() and new.expires_at<=cp.expires_at) or new.expires_at<=clock_timestamp() or new.expires_at>clock_timestamp()+interval '60 days' or not exists(select 1 from public.eventos_competicion v join public.clubes c on c.id=v.club_id and c.activo where v.id=new.event_id and v.club_id=new.club_id and v.ciclo_estado='activo' and v.estado in('borrador','abierto','cerrado','finalizado') and v.fecha is not null) or exists(select 1 from kx_club_event_cover_20235.versions where event_id=new.event_id and club_id=new.club_id) or exists(select 1 from kx_club_event_cover_20235.selected where event_id=new.event_id and club_id=new.club_id and mode<>'none')) then raise exception 'MEDIA_ACTIVATION_DENIED';end if;
 if tg_op='INSERT' then return new;end if;
 if new.enabled is distinct from old.enabled or new.expires_at is distinct from old.expires_at or new.club_id is distinct from old.club_id or new.event_id is distinct from old.event_id or new.epoch is distinct from old.epoch or new.policy_epoch is distinct from old.policy_epoch then new.epoch:=gen_random_uuid();perform kx_club_event_media_next.retire(old.club_id,old.event_id);end if;return new;end$$;
create trigger kx_club_event_media_activation_next before insert or update or delete on kx_club_event_media_next.activation for each row execute function kx_club_event_media_next.activation_changed();
create function kx_club_event_media_next.event_changed() returns trigger language plpgsql security definer set search_path='' as $$begin if tg_op='DELETE' then delete from kx_club_event_media_next.activation where event_id=old.id and club_id=old.club_id;return old;end if;if new.club_id is distinct from old.club_id or new.fecha is distinct from old.fecha or new.hora_inicio is distinct from old.hora_inicio or new.hora_fin is distinct from old.hora_fin or new.ciclo_estado is distinct from old.ciclo_estado or new.estado='cancelado' then update kx_club_event_media_next.activation set enabled=false,epoch=gen_random_uuid() where event_id=old.id and club_id=old.club_id;end if;return new;end$$;
create trigger kx_club_event_media_event_next after update or delete on public.eventos_competicion for each row execute function kx_club_event_media_next.event_changed();
create function kx_club_event_media_next.retire_club_policy(c uuid) returns void language sql security definer set search_path='' as $$with off as(update kx_club_event_media_next.club_policy set enabled=false,epoch=gen_random_uuid() where club_id=c and enabled returning club_id,owner_actor,enabled,epoch,expires_at) insert into kx_club_event_media_next.policy_audit(club_id,owner_actor,enabled,epoch,expires_at,reason) select club_id,owner_actor,enabled,epoch,expires_at,'club_disabled' from off$$;
create function kx_club_event_media_next.club_changed() returns trigger language plpgsql security definer set search_path='' as $$begin
 if tg_op='DELETE' then delete from kx_club_event_media_next.activation where club_id=old.id;perform kx_club_event_media_next.retire_club_policy(old.id);return old;end if;
 if new.activo is distinct from old.activo or new.id is distinct from old.id then update kx_club_event_media_next.activation set enabled=false,epoch=gen_random_uuid() where club_id=old.id;perform kx_club_event_media_next.retire_club_policy(old.id);end if;return new;end$$;
create trigger kx_club_event_media_club_next after update or delete on public.clubes for each row execute function kx_club_event_media_next.club_changed();
-- True Owner AAL2 only; club grant never substitutes event or personal-photo permission.
create function public.kx_club_event_media_policy_status_next(p_club uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$declare cp kx_club_event_media_next.club_policy;begin
 if not coalesce(kx_club_event_media_next.live() and exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner'),false) then raise exception 'OWNER_AAL2_REQUIRED';end if;
 if coalesce(auth.jwt()->>'aal','')<>'aal2' then return jsonb_build_object('club',p_club,'needs_owner_mfa',true);end if;
 if not exists(select 1 from public.clubes where id=p_club) then raise exception 'MEDIA_DENIED';end if;
 select * into cp from kx_club_event_media_next.club_policy where club_id=p_club;return jsonb_build_object('club',p_club,'enabled',coalesce(cp.enabled and cp.expires_at>statement_timestamp(),false),'epoch',cp.epoch,'expires_at',cp.expires_at);end$$;
create function public.kx_club_event_media_policy_next(p_club uuid,p_expected uuid,p_enable boolean,p_expires timestamptz,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$declare cp kx_club_event_media_next.club_policy;next_epoch uuid;until_at timestamptz;begin
 if not coalesce(kx_club_event_media_next.live() and auth.jwt()->>'aal'='aal2' and exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner'),false) or p_confirm is distinct from true or p_enable is null then raise exception 'OWNER_AAL2_REQUIRED';end if;
 perform 1 from public.clubes where id=p_club and (activo or not p_enable) for update;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner' for share;if not found then raise exception 'OWNER_AAL2_REQUIRED';end if;
 select * into cp from kx_club_event_media_next.club_policy where club_id=p_club for update;
 if cp.epoch is distinct from p_expected then raise exception 'MEDIA_STALE';end if;
 if p_enable and (p_expires is null or p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '90 days') then raise exception 'MEDIA_POLICY_EXPIRY';end if;
 if p_enable and cp.enabled and cp.expires_at>clock_timestamp() and p_expires<cp.expires_at then raise exception 'MEDIA_USE_EXPLICIT_REVOCATION';end if;
 if not p_enable and cp.club_id is null then raise exception 'MEDIA_DENIED';end if;
 until_at:=case when p_enable then p_expires else coalesce(cp.expires_at,clock_timestamp()) end;
 next_epoch:=case when p_enable and cp.enabled and cp.expires_at>clock_timestamp() and until_at>=cp.expires_at then cp.epoch else gen_random_uuid() end;
 if cp.epoch is distinct from next_epoch then update kx_club_event_media_next.activation set enabled=false,epoch=gen_random_uuid() where club_id=p_club and enabled;end if;
 insert into kx_club_event_media_next.club_policy values(p_club,p_enable,next_epoch,until_at,auth.uid()) on conflict(club_id) do update set enabled=excluded.enabled,epoch=excluded.epoch,expires_at=excluded.expires_at,owner_actor=excluded.owner_actor;
 insert into kx_club_event_media_next.policy_audit(club_id,owner_actor,enabled,epoch,expires_at) values(p_club,auth.uid(),p_enable,next_epoch,until_at);
 return jsonb_build_object('club',p_club,'enabled',p_enable,'epoch',next_epoch,'expires_at',until_at);end$$;
create function public.kx_club_event_media_activate_next(p_club uuid,p_event uuid,p_confirm boolean,p_notice text) returns jsonb language plpgsql security definer set search_path='' as $$declare cp kx_club_event_media_next.club_policy;a kx_club_event_media_next.activation;until_at timestamptz;begin
 if p_confirm is distinct from true or p_notice is distinct from 'internal-nonpersonal-v1' or not coalesce(kx_club_event_media_next.live() and kx_club_event_media_next.writer(auth.uid(),p_club) and kx_club_event_media_next.healthy(),false) then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.clubes where id=p_club and activo for share;if not found then raise exception 'MEDIA_DENIED';end if;
 select ((v.fecha+coalesce(v.hora_fin,time '23:59:59')) at time zone 'Europe/Madrid')+interval '30 days' into until_at from public.eventos_competicion v where v.id=p_event and v.club_id=p_club and v.ciclo_estado='activo' and v.estado in('borrador','abierto','cerrado','finalizado') and v.fecha is not null for update;if not found then raise exception 'MEDIA_DENIED';end if;
 perform 1 from public.miembros_club where perfil_id=auth.uid() and club_id=p_club and activo and rol::text in ('direccion','secretaria') for share;if not found then raise exception 'MEDIA_DENIED';end if;
 select * into cp from kx_club_event_media_next.club_policy where club_id=p_club and enabled and expires_at>clock_timestamp() for share;if not found then raise exception 'MEDIA_DENIED';end if;
 until_at:=least(until_at,cp.expires_at,clock_timestamp()+interval '60 days');if until_at<=clock_timestamp() then raise exception 'MEDIA_DENIED';end if;
 select * into a from kx_club_event_media_next.activation where event_id=p_event and club_id=p_club for update;
 if a.enabled and a.policy_epoch=cp.epoch and a.expires_at>clock_timestamp() then return jsonb_build_object('ok',true,'event',p_event,'epoch',a.epoch);end if;
 insert into kx_club_event_media_next.activation(event_id,club_id,enabled,policy_epoch,expires_at) values(p_event,p_club,true,cp.epoch,until_at) on conflict(event_id) do update set enabled=true,policy_epoch=excluded.policy_epoch,expires_at=excluded.expires_at returning * into a;
 insert into kx_club_event_media_next.audit(event_id,club_id,slot,actor,revision,action) values(p_event,p_club,-1,auth.uid(),a.epoch,'activate');return jsonb_build_object('ok',true,'event',p_event,'epoch',a.epoch);end$$;
-- Block stale older clients adding a legacy source for an activated event. No effect with default empty allowlist.
create function kx_club_event_media_next.legacy_guard() returns trigger language plpgsql security definer set search_path='' as $$begin if exists(select 1 from kx_club_event_media_next.activation a where a.event_id=new.event_id and a.club_id=new.club_id and a.enabled and a.expires_at>statement_timestamp()) then raise exception 'LEGACY_COVER_DISABLED_FOR_EVENT';end if;return new;end$$;
create trigger kx_club_event_media_legacy_versions_next before insert or update on kx_club_event_cover_20235.versions for each row execute function kx_club_event_media_next.legacy_guard();
create trigger kx_club_event_media_legacy_selected_next before insert or update on kx_club_event_cover_20235.selected for each row execute function kx_club_event_media_next.legacy_guard();
create function kx_club_event_media_next.tick() returns void language plpgsql security definer set search_path='' as $$declare v record;begin
 perform 1 from kx_club_event_media_next.maintenance where singleton and enabled for update skip locked;if not found then return;end if;
 for v in select i.event_id,i.club_id,i.slot,i.revision from kx_club_event_media_next.images i where i.expires_at<=statement_timestamp() or not exists(select 1 from kx_club_event_media_next.scope(i.club_id,i.event_id) s where s.epoch=i.epoch) limit 100 for update skip locked loop
 delete from kx_club_event_media_next.images where event_id=v.event_id and slot=v.slot and revision=v.revision;insert into kx_club_event_media_next.audit(event_id,club_id,slot,revision,action) values(v.event_id,v.club_id,v.slot,v.revision,'retire');end loop;
 update kx_club_event_media_next.maintenance set last_success=case when exists(select 1 from kx_club_event_media_next.images i where i.expires_at<=statement_timestamp() or not exists(select 1 from kx_club_event_media_next.scope(i.club_id,i.event_id) s where s.epoch=i.epoch)) then null else clock_timestamp() end where singleton;end$$;
revoke all on all functions in schema kx_club_event_media_next from public,anon,authenticated,service_role;
revoke all on function public.kx_club_event_media_cover_card_next(uuid,uuid,uuid),public.kx_club_event_media_list_next(uuid,uuid),public.kx_club_event_media_read_next(uuid,uuid,integer,uuid),public.kx_club_event_media_remove_next(uuid,uuid,integer,uuid),public.kx_club_event_media_upload_next(uuid,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,boolean,text) from public,anon,authenticated,service_role;
revoke all on function public.kx_club_event_media_policy_status_next(uuid),public.kx_club_event_media_policy_next(uuid,uuid,boolean,timestamptz,boolean),public.kx_club_event_media_activate_next(uuid,uuid,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_event_media_policy_status_next(uuid),public.kx_club_event_media_policy_next(uuid,uuid,boolean,timestamptz,boolean),public.kx_club_event_media_activate_next(uuid,uuid,boolean,text) to authenticated;
grant execute on function public.kx_club_event_media_cover_card_next(uuid,uuid,uuid),public.kx_club_event_media_list_next(uuid,uuid),public.kx_club_event_media_read_next(uuid,uuid,integer,uuid),public.kx_club_event_media_remove_next(uuid,uuid,integer,uuid) to authenticated;
grant execute on function public.kx_club_event_media_upload_next(uuid,uuid,uuid,uuid,integer,uuid,uuid,uuid,text,boolean,text) to service_role;
commit;
