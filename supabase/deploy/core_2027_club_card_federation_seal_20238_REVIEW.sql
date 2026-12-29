-- REVIEW ONLY. Optional, private, issuer-authorized convalidation.
-- OFF by default. Club membership or a verified licence alone is NOT convalidation.
begin;
create table kx_club_card_private.federation_seal_config_20238(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_club_card_private.federation_seal_config_20238(singleton) values(true);
alter table kx_club_card_private.federation_seal_config_20238 enable row level security;
create table kx_club_card_private.federation_seals_20238(
 id uuid primary key default gen_random_uuid(),card_id uuid not null references kx_club_card_private.cards(id) on delete cascade,
 card_revision integer not null check(card_revision>0),license_id uuid not null references public.kombax_federation_licenses_v200(id) on delete cascade,
 club_id uuid not null references public.clubes(id) on delete cascade,socio_id uuid not null references public.socios(id) on delete cascade,
 federation_id uuid not null references public.perfiles_kombax_directos(id) on delete cascade,license_digest bytea not null,
 state text not null check(state in ('pending','approved','rejected','revoked','withdrawn','invalidated')),
 revision integer not null default 1 check(revision>0),requested_by uuid references public.perfiles(id) on delete set null,
 decided_by uuid references public.perfiles(id) on delete set null,created_at timestamptz not null default now(),changed_at timestamptz not null default now());
create unique index federation_seals_one_live_card_20238 on kx_club_card_private.federation_seals_20238(card_id) where state in ('pending','approved');
create index federation_seals_license_20238 on kx_club_card_private.federation_seals_20238(license_id,changed_at desc);
alter table kx_club_card_private.federation_seals_20238 enable row level security;
create table kx_club_card_private.federation_seal_audit_20238(id uuid primary key default gen_random_uuid(),request_id uuid not null references kx_club_card_private.federation_seals_20238(id) on delete cascade,revision integer not null,actor uuid references public.perfiles(id) on delete set null,action text not null check(action in ('pending','approved','rejected','revoked','withdrawn','invalidated')),created_at timestamptz not null default now(),unique(request_id,revision));
alter table kx_club_card_private.federation_seal_audit_20238 enable row level security;
revoke all on kx_club_card_private.federation_seal_config_20238,kx_club_card_private.federation_seals_20238,kx_club_card_private.federation_seal_audit_20238 from public,anon,authenticated,service_role;

create function kx_club_card_private.federation_seal_enabled_20238() returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from kx_club_card_private.federation_seal_config_20238 where singleton and enabled)
$$;
create function kx_club_card_private.federation_seal_eligible_20238(c kx_club_card_private.cards,l public.kombax_federation_licenses_v200) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(kx_club_card_private.enabled() and kx_club_card_private.card_current(c) and l.club_id=c.club_id and l.holder_club_member_id=c.socio_id
 and kx_fed_card_private.eligible(l)
 -- Minors require the existing issuer's valid guardian-authorized federal credential; never bypass it.
 and case when kx_fed_card_private.subject(l)->>'minor'='true' then exists(select 1 from kx_fed_card_private.cards f where f.license_id=l.id and kx_fed_card_private.valid(f,l)) else true end
 and exists(select 1 from public.perfiles_kombax_directos d where d.id=l.federation_profile_id and length(btrim(d.nombre_publico)) between 1 and 80 and d.nombre_publico !~ '[[:cntrl:]]'),false)
$$;
create function kx_club_card_private.federation_seal_current_20238(g kx_club_card_private.federation_seals_20238) returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(g.id is not null and g.state in ('pending','approved') and exists(
 select 1 from kx_club_card_private.cards c join public.kombax_federation_licenses_v200 l on l.id=g.license_id
 where c.id=g.card_id and c.revision=g.card_revision and c.club_id=g.club_id and c.socio_id=g.socio_id
 and l.federation_profile_id=g.federation_id and g.license_digest=kx_fed_card_private.source_digest(l)
 and kx_club_card_private.federation_seal_eligible_20238(c,l)),false)
$$;
-- Minimal DTO; never licence number, holder DOB, files, contact, federation IDs or private notes.
create function kx_club_card_private.federation_seal_display_20238(c kx_club_card_private.cards) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('status','convalidated','federation_name',btrim(f.nombre_publico),'expires_on',least(c.expires_on,l.expires_at),'checked_on',kx_club_card_private.today())
 from kx_club_card_private.federation_seals_20238 g join public.kombax_federation_licenses_v200 l on l.id=g.license_id join public.perfiles_kombax_directos f on f.id=g.federation_id
 where kx_club_card_private.federation_seal_enabled_20238() and g.card_id=c.id and g.card_revision=c.revision and g.state='approved' and kx_club_card_private.federation_seal_current_20238(g)
$$;
create function public.kx_club_card_federation_seal_status_20238(p_club uuid,p_socio uuid,p_card uuid,p_revision integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare c kx_club_card_private.cards;g kx_club_card_private.federation_seals_20238;opts jsonb:='[]';manager boolean;
begin
 perform kx_club_card_private.require_live(true);
 if not kx_club_card_private.viewer(p_club,p_socio,auth.uid()) then raise exception 'CLUB_CARD_UNAVAILABLE' using errcode='42501';end if;
 c:=kx_club_card_private.latest_card(p_club,p_socio);
 if c.id is distinct from p_card or c.revision is distinct from p_revision or not coalesce(kx_club_card_private.card_current(c),false) then raise exception 'CLUB_CARD_UNAVAILABLE' using errcode='42501';end if;
 if not kx_club_card_private.federation_seal_enabled_20238() then return jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card_id',p_card,'revision',p_revision,'enabled',false,'options','[]'::jsonb,'request',null,'seal',null);end if;
 manager:=kx_club_card_private.manager(p_club,auth.uid());
 if manager then
  select coalesce(jsonb_agg(x),'[]') into opts from (
   select l.id as license_id,btrim(f.nombre_publico) as federation_name,l.expires_at as expires_on,'verified' as status
   from public.kombax_federation_licenses_v200 l join public.perfiles_kombax_directos f on f.id=l.federation_profile_id
   where l.club_id=p_club and l.holder_club_member_id=p_socio and kx_club_card_private.federation_seal_eligible_20238(c,l) order by f.nombre_publico,l.expires_at,l.id limit 30)x;
  select * into g from kx_club_card_private.federation_seals_20238 where card_id=p_card order by case when state in ('pending','approved') then 0 else 1 end,created_at desc,id desc limit 1;
 end if;
 return jsonb_build_object('club_id',p_club,'socio_id',p_socio,'card_id',p_card,'revision',p_revision,'enabled',true,'options',opts,
 'request',case when g.id is not null then jsonb_build_object('id',g.id,'license_id',g.license_id,'revision',g.revision,'state',case when g.state in ('pending','approved') and not kx_club_card_private.federation_seal_current_20238(g) then 'invalidated' else g.state end) end,
 'seal',kx_club_card_private.federation_seal_display_20238(c));
end$$;
create function public.kx_club_card_federation_seal_request_20238(p_club uuid,p_socio uuid,p_card uuid,p_revision integer,p_license uuid,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_club_card_private.cards;l public.kombax_federation_licenses_v200;g kx_club_card_private.federation_seals_20238;
begin
 perform kx_club_card_private.require_live_write(true);perform kx_club_card_private.lock_active_club(p_club);perform kx_club_card_private.lock_manager(p_club,auth.uid());perform kx_club_card_private.lock_subject(p_club,p_socio);
 if not kx_club_card_private.federation_seal_enabled_20238() or p_confirm is distinct from true then raise exception 'CLUB_CARD_UNAVAILABLE';end if;
 c:=kx_club_card_private.latest_card(p_club,p_socio);select * into l from public.kombax_federation_licenses_v200 where id=p_license and club_id=p_club and holder_club_member_id=p_socio for share;
 if c.id is distinct from p_card or c.revision is distinct from p_revision or not kx_club_card_private.federation_seal_eligible_20238(c,l) then raise exception 'CLUB_CARD_UNAVAILABLE';end if;
 select * into g from kx_club_card_private.federation_seals_20238 where card_id=p_card and state in ('pending','approved') for update;
 if found then
  if g.license_id=p_license and kx_club_card_private.federation_seal_current_20238(g) then return public.kx_club_card_federation_seal_status_20238(p_club,p_socio,p_card,p_revision);end if;
  if kx_club_card_private.federation_seal_current_20238(g) then raise exception 'CLUB_CARD_STALE';end if;
  update kx_club_card_private.federation_seals_20238 set state='invalidated',revision=revision+1,changed_at=now() where id=g.id returning * into g;
  insert into kx_club_card_private.federation_seal_audit_20238(request_id,revision,actor,action) values(g.id,g.revision,auth.uid(),'invalidated');
 end if;
 insert into kx_club_card_private.federation_seals_20238(card_id,card_revision,license_id,club_id,socio_id,federation_id,license_digest,state,requested_by)
 values(c.id,c.revision,l.id,c.club_id,c.socio_id,l.federation_profile_id,kx_fed_card_private.source_digest(l),'pending',auth.uid()) returning * into g;
 insert into kx_club_card_private.federation_seal_audit_20238(request_id,revision,actor,action) values(g.id,g.revision,auth.uid(),'pending');
 return public.kx_club_card_federation_seal_status_20238(p_club,p_socio,p_card,p_revision);
end$$;
create function public.kx_club_card_federation_seal_withdraw_20238(p_club uuid,p_socio uuid,p_card uuid,p_card_revision integer,p_request uuid,p_revision integer,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_club_card_private.federation_seals_20238;
begin
 perform kx_club_card_private.require_live_write(false);perform kx_club_card_private.lock_active_club(p_club);perform kx_club_card_private.lock_manager(p_club,auth.uid());perform kx_club_card_private.lock_subject(p_club,p_socio);
 select * into g from kx_club_card_private.federation_seals_20238 where id=p_request and club_id=p_club and socio_id=p_socio and card_id=p_card and card_revision=p_card_revision for update;
 if not found or p_confirm is distinct from true or g.revision is distinct from p_revision or g.state not in ('pending','approved') then raise exception 'CLUB_CARD_STALE';end if;
 update kx_club_card_private.federation_seals_20238 set state='withdrawn',revision=revision+1,changed_at=now() where id=g.id returning * into g;
 insert into kx_club_card_private.federation_seal_audit_20238(request_id,revision,actor,action) values(g.id,g.revision,auth.uid(),'withdrawn');
 return jsonb_build_object('id',g.id,'revision',g.revision,'state',g.state);
end$$;
create function public.kx_federation_club_seal_status_20238(p_federation uuid,p_license uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare l public.kombax_federation_licenses_v200;rows jsonb;approver boolean;
begin
 perform kx_club_card_private.require_live(false);
 if not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.read') then raise exception 'CLUB_CARD_UNAVAILABLE' using errcode='42501';end if;
 select * into l from public.kombax_federation_licenses_v200 where id=p_license and federation_profile_id=p_federation;
 if not found then raise exception 'CLUB_CARD_UNAVAILABLE' using errcode='42501';end if;
 approver:=kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.approve');
 select coalesce(jsonb_agg(x),'[]') into rows from (
 select g.id,g.revision,case when g.state in ('pending','approved') and not kx_club_card_private.federation_seal_current_20238(g) then 'invalidated' else g.state end state,
 btrim(left(cl.nombre,80)) club_name,g.card_revision,approver and g.state='pending' and kx_club_card_private.federation_seal_enabled_20238() and kx_club_card_private.federation_seal_current_20238(g) can_approve,
 approver and g.state in ('pending','approved') can_close
 from kx_club_card_private.federation_seals_20238 g join public.clubes cl on cl.id=g.club_id where g.license_id=p_license and g.federation_id=p_federation order by g.created_at desc,g.id desc limit 30)x;
 return jsonb_build_object('license_id',p_license,'federation_id',p_federation,'enabled',kx_club_card_private.federation_seal_enabled_20238(),'items',rows);
end$$;
create function public.kx_federation_club_seal_decide_20238(p_federation uuid,p_license uuid,p_request uuid,p_revision integer,p_decision text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare g kx_club_card_private.federation_seals_20238;new_state text;
begin
 perform kx_club_card_private.require_live_write(false);
 if p_confirm is distinct from true or p_decision not in ('approve','reject','revoke') or not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.read') or not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.approve') then raise exception 'CLUB_CARD_UNAVAILABLE' using errcode='42501';end if;
 select * into g from kx_club_card_private.federation_seals_20238 where id=p_request and federation_id=p_federation and license_id=p_license;
 if not found then raise exception 'CLUB_CARD_UNAVAILABLE' using errcode='42501';end if;
 perform kx_club_card_private.lock_subject(g.club_id,g.socio_id);
 perform 1 from public.kombax_federation_licenses_v200 where id=p_license and federation_profile_id=p_federation for share;
 if not found then raise exception 'CLUB_CARD_UNAVAILABLE';end if;
 select * into g from kx_club_card_private.federation_seals_20238 where id=p_request and federation_id=p_federation and license_id=p_license for update;
 if not found or g.revision is distinct from p_revision or not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.approve') or not kx_fed_card_private.fed_cap(p_federation,auth.uid(),'federation.licenses.read') then raise exception 'CLUB_CARD_STALE';end if;
 if p_decision='approve' and g.state='pending' and kx_club_card_private.federation_seal_enabled_20238() and kx_club_card_private.federation_seal_current_20238(g) then new_state:='approved';
 elsif p_decision='reject' and g.state='pending' then new_state:='rejected';
 elsif p_decision='revoke' and g.state in ('pending','approved') then new_state:='revoked';
 else raise exception 'CLUB_CARD_STALE';end if;
 update kx_club_card_private.federation_seals_20238 set state=new_state,decided_by=auth.uid(),revision=revision+1,changed_at=now() where id=g.id returning * into g;
 insert into kx_club_card_private.federation_seal_audit_20238(request_id,revision,actor,action) values(g.id,g.revision,auth.uid(),g.state);
 return jsonb_build_object('id',g.id,'revision',g.revision,'state',g.state);
end$$;
-- Historical approvals do not automatically resurrect after a suspension.
create function kx_club_card_private.invalidate_federation_seals_20238(p_card uuid,p_license uuid,p_federation uuid,p_club uuid,p_socio uuid) returns void language sql security definer set search_path='' as $$
 with changed as(update kx_club_card_private.federation_seals_20238 set state='invalidated',revision=revision+1,changed_at=now()
 where state in ('pending','approved') and coalesce(p_card,p_license,p_federation,p_club,p_socio) is not null
 and (p_card is null or card_id=p_card) and (p_license is null or license_id=p_license) and (p_federation is null or federation_id=p_federation)
 and (p_club is null or club_id=p_club) and (p_socio is null or socio_id=p_socio) returning id,revision)
 insert into kx_club_card_private.federation_seal_audit_20238(request_id,revision,action) select id,revision,'invalidated' from changed
$$;
create function kx_club_card_private.federation_seal_source_changed_20238() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='kombax_federation_licenses_v200' then
  if kx_fed_card_private.source_digest(old) is distinct from kx_fed_card_private.source_digest(new) then perform kx_club_card_private.invalidate_federation_seals_20238(null,old.id,null,null,null);end if;
 elsif tg_table_name='kombax_federation_club_relationships_v200' then
  if tg_op='DELETE' then perform kx_club_card_private.invalidate_federation_seals_20238(null,null,old.federation_profile_id,old.club_id,null);return old;end if;
  if old.status='active' and (new.status is distinct from 'active' or new.club_id is distinct from old.club_id or new.federation_profile_id is distinct from old.federation_profile_id) then perform kx_club_card_private.invalidate_federation_seals_20238(null,null,old.federation_profile_id,old.club_id,null);end if;
 elsif tg_table_name='cards' and tg_table_schema='kx_fed_card_private' then
  if old.status='active' and (new.status is distinct from 'active' or old.source_digest is distinct from new.source_digest or old.guardian_request_id is distinct from new.guardian_request_id) then perform kx_club_card_private.invalidate_federation_seals_20238(null,old.license_id,null,null,null);end if;
 elsif tg_table_name='cards' and tg_table_schema='kx_club_card_private' then
  if old.state='active' and (new.state is distinct from 'active' or old.revision is distinct from new.revision) then perform kx_club_card_private.invalidate_federation_seals_20238(old.id,null,null,null,null);end if;
 elsif tg_table_name='perfiles_kombax_directos' then
  if old.tipo='federacion' and (old.estado is distinct from new.estado or old.verificacion_estado is distinct from new.verificacion_estado or old.moderacion_estado is distinct from new.moderacion_estado or old.tipo is distinct from new.tipo) then perform kx_club_card_private.invalidate_federation_seals_20238(null,null,old.id,null,null);end if;
 elsif tg_table_name='clubes' then
  if old.activo and not coalesce(new.activo,false) then perform kx_club_card_private.invalidate_federation_seals_20238(null,null,null,old.id,null);end if;
 elsif tg_table_name='socios' then
  if old.estado is distinct from new.estado or old.perfil_id is distinct from new.perfil_id or old.club_id is distinct from new.club_id or old.fecha_baja is distinct from new.fecha_baja or old.kombax_acceso_estado is distinct from new.kombax_acceso_estado or old.fecha_nacimiento is distinct from new.fecha_nacimiento then perform kx_club_card_private.invalidate_federation_seals_20238(null,null,null,old.club_id,old.id);end if;
 end if;
 return new;
end$$;
create trigger kx_club_seal_license_change_20238 after update on public.kombax_federation_licenses_v200 for each row execute function kx_club_card_private.federation_seal_source_changed_20238();
create trigger kx_club_seal_affiliation_change_20238 after update or delete on public.kombax_federation_club_relationships_v200 for each row execute function kx_club_card_private.federation_seal_source_changed_20238();
create trigger kx_club_seal_card_change_20238 after update of state,revision on kx_club_card_private.cards for each row execute function kx_club_card_private.federation_seal_source_changed_20238();
create trigger kx_club_seal_issuer_change_20238 after update of estado,verificacion_estado,moderacion_estado,tipo on public.perfiles_kombax_directos for each row execute function kx_club_card_private.federation_seal_source_changed_20238();
create trigger kx_club_seal_federal_card_change_20238 after update of status,source_digest,guardian_request_id on kx_fed_card_private.cards for each row execute function kx_club_card_private.federation_seal_source_changed_20238();
create trigger kx_club_seal_club_change_20238 after update of activo on public.clubes for each row execute function kx_club_card_private.federation_seal_source_changed_20238();
create trigger kx_club_seal_holder_change_20238 after update of estado,perfil_id,club_id,fecha_baja,kombax_acceso_estado,fecha_nacimiento on public.socios for each row execute function kx_club_card_private.federation_seal_source_changed_20238();

revoke all on function kx_club_card_private.federation_seal_enabled_20238(),kx_club_card_private.federation_seal_eligible_20238(kx_club_card_private.cards,public.kombax_federation_licenses_v200),kx_club_card_private.federation_seal_current_20238(kx_club_card_private.federation_seals_20238),kx_club_card_private.federation_seal_display_20238(kx_club_card_private.cards),kx_club_card_private.invalidate_federation_seals_20238(uuid,uuid,uuid,uuid,uuid),kx_club_card_private.federation_seal_source_changed_20238() from public,anon,authenticated,service_role;
revoke all on function public.kx_club_card_federation_seal_status_20238(uuid,uuid,uuid,integer),public.kx_club_card_federation_seal_request_20238(uuid,uuid,uuid,integer,uuid,boolean),public.kx_club_card_federation_seal_withdraw_20238(uuid,uuid,uuid,integer,uuid,integer,boolean),public.kx_federation_club_seal_status_20238(uuid,uuid),public.kx_federation_club_seal_decide_20238(uuid,uuid,uuid,integer,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_card_federation_seal_status_20238(uuid,uuid,uuid,integer),public.kx_club_card_federation_seal_request_20238(uuid,uuid,uuid,integer,uuid,boolean),public.kx_club_card_federation_seal_withdraw_20238(uuid,uuid,uuid,integer,uuid,integer,boolean),public.kx_federation_club_seal_status_20238(uuid,uuid),public.kx_federation_club_seal_decide_20238(uuid,uuid,uuid,integer,text,boolean) to authenticated;
-- Existing QR authorization and rate-limit path remains authoritative. Append only
-- the currently approved minimal seal DTO after successful scoped lookup; OFF preserves response exactly.
do $qr$ declare old text;patched text;anchor text:='''can_open_record'',manager,''finance'',debt);';begin
 select pg_get_functiondef('public.kx_club_card_scan_member_20234(uuid,text,text)'::regprocedure) into old;
 if strpos(old,anchor)=0 or strpos(old,'NOT kx_club_card_private.session_valid()')=0 or strpos(old,'NOT kx_club_card_private.card_current(c)')=0 or strpos(old,'monitor_puede_ver_socio_v057(s.id)')=0 then raise exception 'CLUB_CARD_SEAL_QR_SOURCE_DRIFT';end if;
 patched:=replace(old,anchor,'''can_open_record'',manager,''finance'',debt)||case when kx_club_card_private.federation_seal_enabled_20238() then jsonb_build_object(''federation_seal'',kx_club_card_private.federation_seal_display_20238(c)) else ''{}''::jsonb end;');
 if patched=old then raise exception 'CLUB_CARD_SEAL_QR_SOURCE_DRIFT';end if;execute patched;
end $qr$;
notify pgrst,'reload schema';
commit;
