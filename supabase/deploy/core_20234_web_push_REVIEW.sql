-- REVIEW only. No secret in source. Default disabled; no historical push or real send.
begin;
create schema if not exists kx_web_push_private;
revoke all on schema kx_web_push_private from public,anon,authenticated;
create table if not exists kx_web_push_private.config (
  singleton boolean primary key default true check(singleton), enabled boolean not null default false,native_messages_enabled boolean not null default false,
  public_key text check(public_key is null or public_key ~ '^B[A-Za-z0-9_-]{86}$')
);
alter table kx_web_push_private.config add column if not exists native_messages_enabled boolean not null default false;
insert into kx_web_push_private.config(singleton) values(true) on conflict do nothing;
create table if not exists kx_web_push_private.subscriptions (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null, endpoint text not null unique, p256dh text not null, auth_key text not null,
  active boolean not null default true, activated_at timestamptz not null default clock_timestamp()
);
create table if not exists kx_web_push_private.seen (
 account_id uuid not null references auth.users(id) on delete cascade, source text not null, scope_id uuid not null,
 seen_at timestamptz not null default clock_timestamp(), primary key(account_id,source,scope_id)
);
create table if not exists kx_web_push_private.preferences (
 account_id uuid not null references auth.users(id) on delete cascade,category text not null check(category in ('finance','classes','invitations','security','messages','events','marketing','other')),enabled boolean not null default true,
 primary key(account_id,category)
);
create table if not exists kx_web_push_private.room_mutes (
 account_id uuid not null references auth.users(id) on delete cascade,room_id uuid not null,muted boolean not null,
 primary key(account_id,room_id)
);
alter table kx_web_push_private.preferences enable row level security;
alter table kx_web_push_private.room_mutes enable row level security;
create table if not exists kx_web_push_private.deliveries (
 id uuid primary key default gen_random_uuid(), sub_id uuid not null references kx_web_push_private.subscriptions(id) on delete cascade,
 source text not null, event_id uuid not null, kind text not null check(kind in ('notice','message')),
 attempts integer not null default 0, claimed_at timestamptz not null default clock_timestamp(), sent_at timestamptz,
 result text, unique(sub_id,source,event_id)
);
alter table kx_web_push_private.config enable row level security;
alter table kx_web_push_private.subscriptions enable row level security;
alter table kx_web_push_private.seen enable row level security;
alter table kx_web_push_private.deliveries enable row level security;
create table if not exists kx_web_push_private.native_deliveries (
 id uuid primary key default gen_random_uuid(), device_id uuid not null references public.dispositivos_push(id) on delete cascade, token_hash text not null, source text not null,event_id uuid not null,claimed_at timestamptz not null default clock_timestamp(),result text,sent_at timestamptz,unique(token_hash,source,event_id)
);
alter table kx_web_push_private.native_deliveries enable row level security;
revoke all on all tables in schema kx_web_push_private from public,anon,authenticated;
create or replace function kx_web_push_private.valid_endpoint(e text) returns boolean language sql immutable set search_path='' as $$
 select coalesce(length(e)<=2048 and e ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)/[A-Za-z0-9_./~:%-]+$',false)
$$;
create or replace function kx_web_push_private.live_account(a uuid, s uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from auth.users u join auth.sessions x on x.user_id=u.id where u.id=a and x.id=s
 and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
 and (x.not_after is null or x.not_after>now()))
$$;
create or replace function public.app_kx_web_push_config_v1() returns jsonb language sql stable security definer set search_path='' as $$
 select case when auth.uid() is not null then (select jsonb_build_object('enabled',enabled and public_key is not null,'public_key',case when enabled then public_key end) from kx_web_push_private.config where singleton) else '{"enabled":false}'::jsonb end
$$;
create or replace function public.app_kx_web_push_register_v1(p_subscription jsonb,p_account uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid(); s uuid; e text:=p_subscription->>'endpoint'; k text:=p_subscription#>>'{keys,p256dh}'; h text:=p_subscription#>>'{keys,auth}';
begin
 s:=(auth.jwt()->>'session_id')::uuid;
 if a is null or p_account is distinct from a or s is null or not kx_web_push_private.live_account(a,s) then raise exception 'PUSH_AUTH_REQUIRED' using errcode='42501';end if;
 if not exists(select 1 from kx_web_push_private.config where singleton and enabled and public_key is not null) then raise exception 'PUSH_UNAVAILABLE';end if;
 if not kx_web_push_private.valid_endpoint(e) or k is null or k !~ '^B[A-Za-z0-9_-]{86}$' or h is null or h !~ '^[A-Za-z0-9_-]{22}$' then raise exception 'PUSH_INVALID_SUBSCRIPTION';end if;
 -- Lock the endpoint, reject an active lease from another account, and renew
 -- with a fresh ID so a previously claimed delivery cannot target a new lease.
 perform pg_advisory_xact_lock(hashtextextended(e,0));
 if exists(select 1 from kx_web_push_private.subscriptions z where z.endpoint=e and z.account_id<>a and z.active and kx_web_push_private.live_account(z.account_id,z.session_id)) then raise exception 'PUSH_ENDPOINT_IN_USE';end if;
 delete from kx_web_push_private.subscriptions z where z.endpoint=e;
 insert into kx_web_push_private.subscriptions(account_id,session_id,endpoint,p256dh,auth_key)
 values(a,s,e,k,h);
 return '{"ok":true}'::jsonb;
end $$;
create or replace function public.app_kx_web_push_status_v1(p_endpoint text) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('active',exists(select 1 from kx_web_push_private.subscriptions s where s.endpoint=p_endpoint and s.account_id=auth.uid() and s.session_id=(auth.jwt()->>'session_id')::uuid and s.active and kx_web_push_private.live_account(s.account_id,s.session_id)))
$$;
create or replace function public.app_kx_web_push_release_v1(p_endpoint text) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'PUSH_AUTH_REQUIRED' using errcode='42501';end if;
 update kx_web_push_private.subscriptions set active=false where endpoint=p_endpoint and account_id=auth.uid();
 return '{"ok":true}'::jsonb;
end $$;
create or replace function public.app_kx_web_push_seen_v1(p_source text,p_scope uuid,p_until timestamptz) returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or p_scope is null or p_until is null or p_until>clock_timestamp() or p_until<now()-interval '30 days' or p_source not in ('groups','private_groups','event_info','event_participant','showcase','social') then raise exception 'PUSH_AUTH_REQUIRED' using errcode='42501';end if;
 -- Suppresses only caller's future push for events already displayed; cannot mark another account's records.
 insert into kx_web_push_private.seen(account_id,source,scope_id,seen_at) values(auth.uid(),p_source,p_scope,p_until)
 on conflict(account_id,source,scope_id) do update set seen_at=greatest(kx_web_push_private.seen.seen_at,excluded.seen_at);
end $$;
create or replace function public.app_kx_web_push_preferences_v1(p_category text default null,p_enabled boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'PUSH_AUTH_REQUIRED' using errcode='42501';end if;
 if p_category is not null then
  if p_category not in ('finance','classes','invitations','security','messages','events','marketing','other') or p_enabled is null then raise exception 'PUSH_INVALID_PREFERENCE';end if;
  insert into kx_web_push_private.preferences(account_id,category,enabled) values(auth.uid(),p_category,p_enabled) on conflict(account_id,category) do update set enabled=excluded.enabled;
 end if;
 return coalesce((select jsonb_object_agg(category,enabled) from kx_web_push_private.preferences where account_id=auth.uid()),'{}'::jsonb);
end $$;
create or replace function public.app_kx_web_push_room_mute_v1(p_room uuid,p_muted boolean default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();
begin
 if a is null or not exists(select 1 from kx_private_club_rooms_r329.rooms r join kx_private_club_rooms_r329.pilot p on p.club_id=r.club_id and p.enabled where r.id=p_room and kx_private_club_rooms_r329.eligible(r.club_id,a) and ((r.owner_id=a and exists(select 1 from public.miembros_club m where m.club_id=r.club_id and m.perfil_id=a and m.activo and m.rol in ('direccion','secretaria'))) or exists(select 1 from kx_private_club_rooms_r329.roster z where z.room_id=r.id and z.member_id=a and z.active and z.accepted))) then raise exception 'PUSH_ROOM_UNAVAILABLE' using errcode='42501';end if;
 if p_muted is not null then insert into kx_web_push_private.room_mutes values(a,p_room,p_muted) on conflict(account_id,room_id) do update set muted=excluded.muted;end if;
 return (select jsonb_build_object('muted',muted) from kx_web_push_private.room_mutes where account_id=a and room_id=p_room);
end $$;
create or replace function public.app_kx_web_push_room_preferences_v1(p_room_ids uuid[],p_local_muted uuid[] default '{}'::uuid[]) returns jsonb language plpgsql security definer set search_path='' as $$
declare room uuid; existing jsonb; out jsonb:='{}'::jsonb;
begin
 if auth.uid() is null or cardinality(p_room_ids)>100 then raise exception 'PUSH_INVALID_ROOM_LIST';end if;
 foreach room in array coalesce(p_room_ids,'{}'::uuid[]) loop
  begin
   existing:=public.app_kx_web_push_room_mute_v1(room,null);
   if existing is null then existing:=public.app_kx_web_push_room_mute_v1(room,room=any(coalesce(p_local_muted,'{}'::uuid[])));end if;
   if existing is not null then out:=out||jsonb_build_object(room::text,existing->'muted');end if;
  exception when insufficient_privilege then continue;
  end;
 end loop;
 return out;
end $$;
revoke all on function public.app_kx_web_push_room_preferences_v1(uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.app_kx_web_push_room_preferences_v1(uuid[],uuid[]) to authenticated;
create or replace function kx_web_push_private.pref(a uuid,cat text) returns boolean language sql stable set search_path='' as $$
 select coalesce((select p.enabled from kx_web_push_private.preferences p where p.account_id=a and p.category=cat),true)
$$;
create or replace function kx_web_push_private.category(t text) returns text language sql immutable set search_path='' as $$
 select case when t in ('cuota','aviso_cobro','cobro_puntual','pago','validacion_pago','recibo') then 'finance' when t in ('clase','reserva_sesion','sesion_cambio') then 'classes' when t='inscripcion' then 'invitations' when t in ('owner_action','verificacion','accion') then 'security' when t='evento' then 'events' when t in ('comunidad','comunicacion') then 'marketing' when t='mensaje' then 'messages' else 'other' end
$$;
create or replace function public.app_kx_push_filter_internal_v1(p_accounts uuid[],p_tipo text) returns uuid[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(a),'{}'::uuid[]) from unnest(p_accounts) a where kx_web_push_private.pref(a,kx_web_push_private.category(p_tipo))
$$;
revoke all on function public.app_kx_push_filter_internal_v1(uuid[],text) from public,anon,authenticated;
grant execute on function public.app_kx_push_filter_internal_v1(uuid[],text) to service_role;
-- Recipient checks mirror the existing access conditions, deliberately excluding
-- moderator/support delegation, minors, demo feeds and public/nonmember rooms.
create or replace function kx_web_push_private.social_recipient(a uuid, sid uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.kombax_social_perfiles sp where sp.id=sid and sp.visible and sp.estado='activo' and sp.publicar_habilitado and
 (
  (sp.sujeto_tipo='miembro' and exists(select 1 from public.identidades_sociales i join public.socios s on s.id=i.socio_origen_id and s.club_id=i.club_origen_id join public.miembros_club mc on mc.club_id=s.club_id and mc.perfil_id=a and mc.rol='alumno' and mc.activo where i.id=sp.identidad_social_id and i.perfil_id=a and i.estado='activa' and s.perfil_id=a and s.estado='activo' and s.kombax_acceso_estado='activo' and s.fecha_nacimiento<=current_date-interval '18 years'))
  or (sp.sujeto_tipo='club' and exists(select 1 from public.miembros_club m join public.clubes c on c.id=m.club_id and c.activo where m.club_id=sp.club_id and m.perfil_id=a and m.activo and (m.rol='direccion' or coalesce(m.coordinacion,false) or (exists(select 1 from public.kombax_club_team_permissions kp where kp.club_id=m.club_id and kp.perfil_id=a and kp.permiso='social.publish' and kp.activo) and exists(select 1 from public.kombax_club_team_permissions kp where kp.club_id=m.club_id and kp.perfil_id=a and kp.permiso='social.act_as_club' and kp.activo)))) and (exists(select 1 from public.kombax_solicitudes_alta x where x.club_id=sp.club_id and x.tipo='club' and x.estado='verified') or exists(select 1 from kombax_commercial.pilot_club_activations_r110 x where x.club_id=sp.club_id and x.activation_status='active')))
  or (sp.sujeto_tipo='perfil_directo' and exists(select 1 from public.perfiles_kombax_directos d where d.id=sp.perfil_directo_id and d.perfil_id=a and d.estado='activo' and d.verificacion_estado='verificado' and d.social_activo and (d.tipo in ('marca','federacion','media') or (d.tipo='competidor' and d.fecha_nacimiento_verificada<=current_date-interval '18 years') or (d.tipo='profesional' and exists(select 1 from public.kombax_perfil_persona_privada_v196 p where p.perfil_directo_id=d.id and public.app_kombax_profile_age_v196(p.fecha_nacimiento)>=18)))))
 ))
$$;
create or replace function kx_web_push_private.showcase_recipient(a uuid, provider uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.kombax_showcase_marcas m where m.id=provider and m.estado='publicada' and
 (
  exists(select 1 from public.perfiles_kombax_directos d where d.id=m.perfil_directo_id and d.estado='activo' and (d.perfil_id=a or exists(select 1 from public.kombax_perfil_gestores g where g.perfil_directo_id=d.id and g.perfil_id=a and g.estado='activo' and g.rol in ('owner','admin','editor'))))
  or ((m.sujeto_tipo<>'club' or coalesce(kombax_commercial.active_plan_r64('club',m.club_id),'') in ('club','premium','enterprise','club_saas','club_pro') or exists(select 1 from public.kombax_solicitudes_alta x where x.club_id=m.club_id and x.tipo='club' and x.estado='verified')) and exists(select 1 from public.kombax_showcase_gestores g where g.marca_id=m.id and g.perfil_id=a and g.activo))
  or (m.sujeto_tipo='club' and exists(select 1 from public.miembros_club mc join public.clubes c on c.id=mc.club_id and c.activo where mc.club_id=m.club_id and mc.perfil_id=a and mc.activo and (mc.rol in ('direccion','secretaria','comunicacion') or coalesce(mc.coordinacion,false))) and (coalesce(kombax_commercial.active_plan_r64('club',m.club_id),'') in ('club','premium','enterprise','club_saas','club_pro') or exists(select 1 from public.kombax_solicitudes_alta x where x.club_id=m.club_id and x.tipo='club' and x.estado='verified')))
 ))
$$;
create or replace function kx_web_push_private.native_devices() returns table(id uuid,account_id uuid,activated_at timestamptz,token text)
language sql stable set search_path='' as $$
 select distinct on (d.token) d.id,d.perfil_id,d.creado_en,d.token
 from public.dispositivos_push d join public.clubes c on c.id=d.club_id and c.activo
 join kx_web_push_private.config cfg on cfg.singleton and cfg.native_messages_enabled
 join auth.users u on u.id=d.perfil_id and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
 where d.activo and d.plataforma='android' and length(d.token)>0
 and exists(select 1 from public.miembros_club m where m.club_id=d.club_id and m.perfil_id=d.perfil_id and m.activo)
 and not exists(select 1 from public.dispositivos_push z where z.token=d.token and z.activo and z.perfil_id<>d.perfil_id)
 order by d.token,d.ultimo_uso desc,d.id
$$;
create or replace function kx_web_push_private.candidates(p_native boolean default false)
returns table(sub_id uuid, source text,event_id uuid,kind text,scope_id uuid,created_at timestamptz)
language sql stable set search_path='' as $$
with subs as materialized (
 select s.id,s.account_id,s.activated_at from kx_web_push_private.subscriptions s join kx_web_push_private.config c on c.singleton and c.enabled
 where not p_native and s.active and kx_web_push_private.live_account(s.account_id,s.session_id)
 union all select d.id,d.account_id,d.activated_at from kx_web_push_private.native_devices() d where p_native
), recent as materialized (
 select s.id sub_id,'notice'::text source,n.id event_id,'notice'::text kind,n.id scope_id,n.creado_en created_at
 from subs s join public.notificaciones n on
   (n.perfil_id=s.account_id or (n.perfil_id is null and n.club_id is not null and (n.rol_destino is not null or n.audiencia='todos')))
   and (n.club_id is null or exists(select 1 from public.miembros_club m join public.clubes c on c.id=m.club_id and c.activo where m.club_id=n.club_id and m.perfil_id=s.account_id and m.activo and (n.perfil_id is not null or n.rol_destino is null or m.rol=n.rol_destino)))
 where not p_native and kx_web_push_private.pref(s.account_id,kx_web_push_private.category(n.tipo)) and (n.tipo<>'aviso_cobro' or not exists(select 1 from public.configuracion_avisos_cuota q where q.club_id=n.club_id and not q.canal_push)) and n.ciclo_estado='activo' and not n.leida and not exists(select 1 from public.notificaciones_lecturas l where l.notificacion_id=n.id and l.perfil_id=s.account_id) and coalesce(n.programada_para,n.creado_en)<=now() and coalesce(n.programada_para,n.creado_en)>=greatest(s.activated_at,now()-interval '15 minutes')
 union all
 select s.id,'groups',m.id,'message',m.room_id,m.created_at from subs s join kx_groups_r299.messages m on m.created_at>=greatest(s.activated_at,now()-interval '15 minutes') and m.author_id<>s.account_id and m.removed_at is null
 join kx_groups_r299.rooms r on r.id=m.room_id and r.scope_kind='club' and r.archived_at is null
 join kx_groups_r299.scopes sc on sc.id=r.scope_id and sc.kind=r.scope_kind and sc.enabled
 where kx_groups_r299.club_eligible(r.scope_id,s.account_id) and kx_groups_r299.club_eligible(r.scope_id,m.author_id) and kx_groups_r299.visible_author(r.scope_kind,r.scope_id,s.account_id,m.author_id)
 and (r.audience='scope' or exists(select 1 from kx_groups_r299.members z where z.room_id=r.id and z.user_id=s.account_id) or exists(select 1 from public.miembros_club mm where mm.club_id=r.scope_id and mm.perfil_id=s.account_id and mm.activo and mm.rol in ('direccion','secretaria')))
 and not exists(select 1 from kx_groups_r299.mutes z where z.room_id=r.id and z.user_id=s.account_id)
 union all
 select s.id,'private_groups',m.id,'message',m.room_id,m.created_at from subs s join kx_private_club_rooms_r329.posts m on m.created_at>=greatest(s.activated_at,now()-interval '15 minutes') and m.author_id<>s.account_id
 join kx_private_club_rooms_r329.rooms r on r.id=m.room_id and r.archived_at is null
 join kx_private_club_rooms_r329.pilot p on p.club_id=r.club_id and p.enabled
 join kx_groups_r299.scopes g on g.kind='club' and g.id=r.club_id and g.enabled
 join kx_web_push_private.room_mutes mute on mute.room_id=r.id and mute.account_id=s.account_id and not mute.muted
 where kx_private_club_rooms_r329.eligible(r.club_id,s.account_id) and kx_private_club_rooms_r329.eligible(r.club_id,m.author_id) and kx_groups_r299.visible_author('club',r.club_id,s.account_id,m.author_id)
 and ((r.owner_id=s.account_id and exists(select 1 from public.miembros_club x where x.club_id=r.club_id and x.perfil_id=s.account_id and x.activo and x.rol in ('direccion','secretaria'))) or exists(select 1 from kx_private_club_rooms_r329.roster z where z.room_id=r.id and z.member_id=s.account_id and z.active and z.accepted))
 and (r.owner_id=m.author_id or exists(select 1 from kx_private_club_rooms_r329.roster z where z.room_id=r.id and z.member_id=m.author_id and z.active and z.accepted))
 union all
 select s.id,'event_info',m.id,'message',m.event_id,m.created_at from subs s join kx_event_information_private.messages m on m.created_at>=greatest(s.activated_at,now()-interval '15 minutes') and m.actor<>s.account_id and not m.hidden
 join kx_event_information_private.rooms r on r.event_id=m.event_id and r.enabled
 join kx_event_information_private.members x on x.event_id=m.event_id and x.actor=s.account_id and x.active
 where kx_event_information_private.public_open(m.event_id) and kx_event_information_private.adult(s.account_id)
 union all
 select s.id,'event_participant',m.id,'message',m.event_id,m.created_at from subs s join kx_event_chat_r315.messages m on m.created_at>=greatest(s.activated_at,now()-interval '15 minutes') and m.actor<>s.account_id
 join kx_event_chat_r315.consents c on c.event_id=m.event_id and c.actor=s.account_id and c.active
 join lateral kx_event_chat_r315.registration(c.event_id,c.actor) rr on rr.registration_id=c.registration_id and rr.registration_version=c.registration_version
 where exists(select 1 from kx_event_chat_r315.registration(m.event_id,m.actor) r join kx_event_chat_r315.consents z on z.event_id=m.event_id and z.actor=m.actor and z.registration_id=r.registration_id and z.registration_version=r.registration_version and z.active where r.registration_id=m.registration_id and r.registration_version=m.registration_version)
 union all
 select s.id,'social',m.id,'message',m.contacto_id,m.creado_en from subs s join public.kombax_social_contacto_mensajes m on m.creado_en>=greatest(s.activated_at,now()-interval '15 minutes') and m.creado_por<>s.account_id and m.leido_en is null and not m.moderation_hidden
 join public.kombax_social_contactos c on c.id=m.contacto_id and c.estado='aceptada'
 where ((m.autor_social_id=c.destinatario_social_id and c.creado_por=s.account_id and c.eliminado_remitente_en is null and kx_web_push_private.social_recipient(s.account_id,c.remitente_social_id)) or (m.autor_social_id=c.remitente_social_id and c.eliminado_destinatario_en is null and kx_web_push_private.social_recipient(s.account_id,c.destinatario_social_id)))
 and not exists(select 1 from public.kombax_social_bloqueos b where (b.bloqueador_perfil_id=s.account_id and b.bloqueado_social_id=m.autor_social_id) or (b.bloqueador_perfil_id=m.creado_por and b.bloqueado_social_id in(c.remitente_social_id,c.destinatario_social_id)))
 union all
 select s.id,'showcase',m.id,'message',m.inquiry_id,m.creado_en from subs s join public.kombax_showcase_inquiry_messages_r58 m on m.creado_en>=greatest(s.activated_at,now()-interval '15 minutes') and m.autor_perfil_id<>s.account_id
 join public.kombax_showcase_inquiries_r58 i on i.id=m.inquiry_id and i.estado in ('abierta','respondida')
 where (m.autor_perfil_id=i.account_id and kx_web_push_private.showcase_recipient(s.account_id,i.marca_id)) or (s.account_id=i.account_id and kx_web_push_private.showcase_recipient(m.autor_perfil_id,i.marca_id))
)
select distinct r.sub_id,r.source,r.event_id,r.kind,r.scope_id,r.created_at from recent r join subs s on s.id=r.sub_id
where (r.kind<>'message' or kx_web_push_private.pref(s.account_id,'messages')) and (r.source not in ('event_info','event_participant') or kx_web_push_private.pref(s.account_id,'events')) and not exists(select 1 from kx_web_push_private.seen z where z.account_id=s.account_id and z.source=r.source and z.scope_id=r.scope_id and z.seen_at>=r.created_at)
$$;
-- Exclusive claim by unique delivery reference. Deliberately at-most-once to
-- avoid duplicate notifications after ambiguous provider acceptance.
create or replace function public.app_kx_web_push_claim_internal_v1(p_limit integer,p_public_key text)
returns table(delivery_id uuid,sub_id uuid,endpoint text,p256dh text,auth_key text,kind text)
language sql security definer set search_path='' as $$
 with fresh as (
 select c.* from kx_web_push_private.candidates() c where exists(select 1 from kx_web_push_private.config x where x.singleton and x.enabled and x.public_key=p_public_key) and not exists(select 1 from kx_web_push_private.deliveries d where d.sub_id=c.sub_id and d.source=c.source and d.event_id=c.event_id)
 order by c.created_at desc limit least(greatest(coalesce(p_limit,40),1),100)
 ), claimed as (
 insert into kx_web_push_private.deliveries(sub_id,source,event_id,kind,attempts) select f.sub_id,f.source,f.event_id,f.kind,1 from fresh f
 on conflict(sub_id,source,event_id) do nothing returning id,sub_id,kind
 )
 select d.id,s.id,s.endpoint,s.p256dh,s.auth_key,d.kind from claimed d join kx_web_push_private.subscriptions s on s.id=d.sub_id where s.active
$$;
-- Recheck access after claim, immediately before dispatch.
create or replace function public.app_kx_web_push_confirm_internal_v1(p_delivery uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_web_push_private.deliveries d join kx_web_push_private.candidates() c on c.sub_id=d.sub_id and c.source=d.source and c.event_id=d.event_id where d.id=p_delivery and d.result is null and d.claimed_at>=now()-interval '2 minutes')
$$;
create or replace function public.app_kx_web_push_finalize_internal_v1(p_delivery uuid,p_result text) returns void language plpgsql security definer set search_path='' as $$
declare sid uuid;
begin
 if p_result not in ('accepted','expired','failed','revoked') then raise exception 'PUSH_INVALID_RESULT';end if;
 update kx_web_push_private.deliveries set result=p_result,sent_at=case when p_result='accepted' then clock_timestamp() end where id=p_delivery and result is null returning sub_id into sid;
 if p_result='expired' and sid is not null then update kx_web_push_private.subscriptions set active=false where id=sid;end if;
 delete from kx_web_push_private.deliveries where claimed_at<now()-interval '30 days';
end $$;
create or replace function public.app_kx_native_message_push_claim_internal_v1(p_limit integer default 30)
returns table(delivery_id uuid,device_id uuid,token text) language sql security definer set search_path='' as $$
 with fresh as (
 select c.*,md5(dev.token) token_hash from kx_web_push_private.candidates(true) c join kx_web_push_private.native_devices() dev on dev.id=c.sub_id where c.kind='message' and not exists(select 1 from kx_web_push_private.native_deliveries d where d.token_hash=md5(dev.token) and d.source=c.source and d.event_id=c.event_id)
 order by c.created_at desc limit least(greatest(coalesce(p_limit,30),1),100)), claimed as (
 insert into kx_web_push_private.native_deliveries(device_id,token_hash,source,event_id) select f.sub_id,f.token_hash,f.source,f.event_id from fresh f
 on conflict(token_hash,source,event_id) do nothing returning id,device_id)
 select d.id,s.id,s.token from claimed d join kx_web_push_private.native_devices() s on s.id=d.device_id
$$;
create or replace function public.app_kx_native_message_push_confirm_internal_v1(p_delivery uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_web_push_private.native_deliveries d join kx_web_push_private.candidates(true) c on c.sub_id=d.device_id and c.source=d.source and c.event_id=d.event_id where d.id=p_delivery and d.result is null and d.claimed_at>=now()-interval '2 minutes')
$$;
create or replace function public.app_kx_native_message_push_finalize_internal_v1(p_delivery uuid,p_result text) returns void language plpgsql security definer set search_path='' as $$
declare did uuid;
begin
 if p_result not in ('accepted','expired','failed','revoked') then raise exception 'PUSH_INVALID_RESULT';end if;
 update kx_web_push_private.native_deliveries set result=p_result,sent_at=case when p_result='accepted' then clock_timestamp() end where id=p_delivery and result is null returning device_id into did;
 if p_result='expired' and did is not null then update public.dispositivos_push set activo=false where id=did;end if;
 delete from kx_web_push_private.native_deliveries where claimed_at<now()-interval '30 days';
end $$;
revoke all on function public.app_kx_native_message_push_claim_internal_v1(integer),public.app_kx_native_message_push_confirm_internal_v1(uuid),public.app_kx_native_message_push_finalize_internal_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.app_kx_native_message_push_claim_internal_v1(integer),public.app_kx_native_message_push_confirm_internal_v1(uuid),public.app_kx_native_message_push_finalize_internal_v1(uuid,text) to service_role;
revoke all on all functions in schema kx_web_push_private from public,anon,authenticated;
revoke all on function public.app_kx_web_push_config_v1(),public.app_kx_web_push_register_v1(jsonb,uuid),public.app_kx_web_push_status_v1(text),public.app_kx_web_push_release_v1(text),public.app_kx_web_push_seen_v1(text,uuid,timestamptz),public.app_kx_web_push_preferences_v1(text,boolean),public.app_kx_web_push_room_mute_v1(uuid,boolean),public.app_kx_web_push_claim_internal_v1(integer,text),public.app_kx_web_push_confirm_internal_v1(uuid),public.app_kx_web_push_finalize_internal_v1(uuid,text) from public,anon,authenticated;
grant execute on function public.app_kx_web_push_config_v1(),public.app_kx_web_push_register_v1(jsonb,uuid),public.app_kx_web_push_status_v1(text),public.app_kx_web_push_release_v1(text),public.app_kx_web_push_seen_v1(text,uuid,timestamptz),public.app_kx_web_push_preferences_v1(text,boolean),public.app_kx_web_push_room_mute_v1(uuid,boolean) to authenticated;
grant execute on function public.app_kx_web_push_claim_internal_v1(integer,text),public.app_kx_web_push_confirm_internal_v1(uuid),public.app_kx_web_push_finalize_internal_v1(uuid,text) to service_role;
commit;
