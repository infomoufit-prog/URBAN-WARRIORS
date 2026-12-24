begin;
create schema if not exists kx_event_lifecycle_private;
revoke all on schema kx_event_lifecycle_private from public,anon,authenticated;
create table if not exists kx_event_lifecycle_private.actions(
 event_id uuid primary key references public.kombax_eventos_publicos(id) on delete restrict,
 actor_id uuid not null, subject_type text not null, subject_id uuid not null,
 operation text not null check(operation in ('retire','cancel')), reason text not null,
 created_at timestamptz not null default now(), request_id uuid not null unique
);
alter table kx_event_lifecycle_private.actions enable row level security;
revoke all on kx_event_lifecycle_private.actions from public,anon,authenticated;

create or replace function kx_event_lifecycle_private.linked(p_event uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare r record; found_link boolean;
begin
 -- Live schema has five logical event-ID references without a direct FK.
 -- Conservatively block matches, including the separate internal competition/support domains.
 if exists(select 1 from kx_event_chat_r315.messages where event_id=p_event)
 or exists(select 1 from kx_free_event_private.admissions where event_id=p_event)
 or exists(select 1 from kombax_customer_ops.ticket_events where event_id=p_event)
 or exists(select 1 from public.evento_combates where evento_id=p_event)
 or exists(select 1 from public.evento_participantes where evento_id=p_event) then return true;end if;
 -- Only explicitly harmless configuration references may remain. Unknown new links fail closed.
 for r in select n.nspname,c.relname,a.attname from pg_catalog.pg_constraint k
 join pg_catalog.pg_class c on c.oid=k.conrelid join pg_catalog.pg_namespace n on n.oid=c.relnamespace
 join pg_catalog.pg_attribute a on a.attrelid=c.oid and a.attnum=k.conkey[1]
 where k.contype='f' and k.confrelid='public.kombax_eventos_publicos'::regclass
 and cardinality(k.conkey)=1 and n.nspname<>'kx_event_lifecycle_private'
 loop
 if r.nspname='public' and r.relname in ('kombax_event_visibility_v236','kombax_event_ticket_categories_r265','kombax_event_brand_preferences_v224') then continue;end if;
 if r.nspname='public' and r.relname='kombax_evento_entidades' then
 execute format('select exists(select 1 from %I.%I where %I=$1 and rol<>''organizador_principal'')',r.nspname,r.relname,r.attname) into found_link using p_event;
 else
 execute format('select exists(select 1 from %I.%I where %I=$1)',r.nspname,r.relname,r.attname) into found_link using p_event;
 end if;
 if found_link then return true;end if;
 end loop;
 return false;
end $$;

create or replace function kx_event_lifecycle_private.principal(p_event uuid,p_type text,p_subject uuid)
returns boolean language sql stable security definer set search_path='' as $$
select auth.uid() is not null and exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) and exists (
 select 1 from public.kombax_eventos_publicos e
 where e.id=p_event and e.creador_tipo=p_type
 and ((p_type='club' and e.creador_club_id=p_subject) or (p_type='perfil_directo' and e.creador_perfil_directo_id=p_subject))
 and public.app_kombax_eventos_sujeto_puede_organizar_v160(p_type,p_subject)
)
$$;

create or replace function kx_event_lifecycle_private.guard_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
 -- Preserve only the pre-existing owner-only, exact-slug demonstration cleanup RPCs.
 -- No deletion of a lifecycle audit row or any ordinary published/draft event is permitted.
 if old.slug in ('noche-de-impacto-barcelona-demo','urban-warriors-interclub-jiu-jitsu-palafolls-demo')
 and exists(select 1 from public.kombax_platform_admins a where a.perfil_id=auth.uid() and a.activo and a.nivel='owner')
 and exists(select 1 from auth.users u where u.id=auth.uid() and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now()))
 and not exists(select 1 from kx_event_lifecycle_private.actions where event_id=old.id) then return old;end if;
 raise exception 'EVENT_HISTORY_PROTECTED';end if;
 if old.estado='cancelado' and new.estado<>'cancelado' then raise exception 'EVENT_TERMINAL';end if;
 if old.estado='cancelado' and (new.ticketing_enabled or new.visibilidad is distinct from old.visibilidad) then raise exception 'EVENT_TERMINAL';end if;
 if old.estado<>'cancelado' and new.estado='cancelado' and not exists(select 1 from kx_event_lifecycle_private.actions a where a.event_id=old.id) then
 raise exception 'EVENT_LIFECYCLE_REQUIRED';end if;
 return new;
end $$;
drop trigger if exists kx_event_lifecycle_guard on public.kombax_eventos_publicos;
create trigger kx_event_lifecycle_guard before update or delete on public.kombax_eventos_publicos for each row execute function kx_event_lifecycle_private.guard_event();

create or replace function kx_event_lifecycle_private.guard_order() returns trigger
language plpgsql security definer set search_path='' as $$
declare s text;
begin
 select estado into s from public.kombax_eventos_publicos where id=new.event_id for share;
 if s='cancelado' then raise exception 'EVENT_TERMINAL';end if;
 return new;
end $$;
drop trigger if exists kx_event_lifecycle_order on kombax_payments.event_ticket_orders;
create trigger kx_event_lifecycle_order before insert on kombax_payments.event_ticket_orders for each row execute function kx_event_lifecycle_private.guard_order();

create or replace function kx_event_lifecycle_private.act(p_event uuid,p_type text,p_subject uuid,p_operation text,p_reason text,p_request uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare e public.kombax_eventos_publicos; u uuid:=auth.uid(); reason text:=nullif(btrim(p_reason),''); n integer;
begin
 if u is null or p_request is null or p_operation not in ('retire','cancel') then raise exception 'EVENT_LIFECYCLE_INVALID';end if;
 perform 1 from auth.users where id=u and deleted_at is null and not coalesce(is_anonymous,false) and (banned_until is null or banned_until<=now()) for share;
 if not found then raise exception 'EVENT_AUTH_INACTIVE';end if;
 select * into e from public.kombax_eventos_publicos where id=p_event for update;
 if not found or not kx_event_lifecycle_private.principal(p_event,p_type,p_subject) then raise exception 'EVENT_PRINCIPAL_REQUIRED';end if;
 if e.estado in ('cancelado','finalizado') then raise exception 'EVENT_TERMINAL';end if;
 if p_operation='retire' then
 if e.estado<>'borrador' or e.publicado_en is not null or kx_event_lifecycle_private.linked(p_event) then raise exception 'EVENT_DRAFT_LINKED';end if;
 reason:='draft_retired';
 else
 if e.estado='borrador' and e.publicado_en is null then raise exception 'EVENT_DRAFT_USE_RETIRE';end if;
 if reason is null or char_length(reason)>1000 then raise exception 'EVENT_CANCELLATION_REASON_REQUIRED';end if;
 end if;
 -- All pending Stripe orders block cancellation, even expired locally: webhook may still complete.
 if exists(select 1 from kombax_payments.event_ticket_orders where event_id=p_event and status='pending_payment') then raise exception 'EVENT_PENDING_PAYMENT';end if;
 insert into kx_event_lifecycle_private.actions(event_id,actor_id,subject_type,subject_id,operation,reason,request_id)
 values(p_event,u,p_type,p_subject,p_operation,reason,p_request);
 update public.kombax_eventos_publicos set estado='cancelado',ticketing_enabled=false,
 visibilidad=case when p_operation='retire' then 'invitacion' else visibilidad end,actualizado_en=now() where id=p_event;
 update kx_free_event_private.admissions set status='cancelled',token=gen_random_uuid(),updated_at=now() where event_id=p_event and status='active';
 update kombax_payments.event_ticket_orders set refund_state='refund_pending',refund_reason=reason,refund_requested_at=coalesce(refund_requested_at,now()),updated_at=now()
 where event_id=p_event and status='paid' and refund_state in ('not_required','partially_refunded','refund_failed','manual_review');
 get diagnostics n=row_count;
 insert into kombax_payments.event_ticket_order_history(order_id,from_status,to_status,actor_user_id,source,detail)
 select o.id,o.status,o.status,u,'organizer',jsonb_build_object('event_cancelled',true,'refund_state','refund_pending','reason',reason,'request_id',p_request)
 from kombax_payments.event_ticket_orders o where o.event_id=p_event and o.refund_state='refund_pending';
 return jsonb_build_object('ok',true,'event_id',p_event,'operation',p_operation,'event_status','cancelado','refunds_pending',n,'money_moved',false,'next_action','PROCESS_REFUNDS_IN_KOMBAX');
end $$;

create or replace function kx_event_lifecycle_private.list_events(p_limit integer,p_type text,p_subject uuid) returns jsonb
language sql stable security definer set search_path='' as $$
select coalesce(jsonb_agg(x.row||jsonb_build_object('lifecycle_action',case when kx_event_lifecycle_private.principal(e.id,p_type,p_subject) then
 case when e.estado='borrador' and e.publicado_en is null and not kx_event_lifecycle_private.linked(e.id) then 'retire'
 when e.estado not in ('borrador','cancelado','finalizado') or (e.estado='borrador' and e.publicado_en is not null) then 'cancel' end end) order by x.ord),'[]'::jsonb)
from jsonb_array_elements(public.app_kombax_event_center_list_r69(p_limit)) with ordinality x(row,ord)
join public.kombax_eventos_publicos e on e.id=(x.row->>'id')::uuid
where not exists(select 1 from kx_event_lifecycle_private.actions a where a.event_id=e.id and a.operation='retire')
$$;

-- Invoker wrappers expose no raw data or cross-account grants.
revoke all on function kx_event_lifecycle_private.linked(uuid),kx_event_lifecycle_private.principal(uuid,text,uuid),kx_event_lifecycle_private.guard_event(),kx_event_lifecycle_private.guard_order(),kx_event_lifecycle_private.act(uuid,text,uuid,text,text,uuid),kx_event_lifecycle_private.list_events(integer,text,uuid) from public,anon,authenticated;
grant usage on schema kx_event_lifecycle_private to authenticated;
grant execute on function kx_event_lifecycle_private.act(uuid,text,uuid,text,text,uuid),kx_event_lifecycle_private.list_events(integer,text,uuid) to authenticated;
create or replace function public.app_kx_my_managed_events_lifecycle_v1(p_limit integer,p_type text,p_subject uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kx_event_lifecycle_private.list_events(p_limit,p_type,p_subject)$$;
create or replace function public.app_kx_event_lifecycle_v1(p_event uuid,p_type text,p_subject uuid,p_operation text,p_reason text,p_request uuid) returns jsonb language sql security invoker set search_path='' as $$select kx_event_lifecycle_private.act(p_event,p_type,p_subject,p_operation,p_reason,p_request)$$;
revoke all on function public.app_kx_my_managed_events_lifecycle_v1(integer,text,uuid),public.app_kx_event_lifecycle_v1(uuid,text,uuid,text,text,uuid) from public,anon,authenticated;
grant execute on function public.app_kx_my_managed_events_lifecycle_v1(integer,text,uuid),public.app_kx_event_lifecycle_v1(uuid,text,uuid,text,text,uuid) to authenticated;

-- Keep previous cancellation RPC operating through the authenticated principal gate.
create or replace function public.app_kombax_event_cancel_commercial_plan_r63(p_event_id uuid,p_reason text,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare e public.kombax_eventos_publicos;
begin
 select * into e from public.kombax_eventos_publicos where id=p_event_id;
 return kx_event_lifecycle_private.act(p_event_id,e.creador_tipo,coalesce(e.creador_club_id,e.creador_perfil_directo_id),'cancel',p_reason,p_request_id);
end $$;
revoke all on function public.app_kombax_event_cancel_commercial_plan_r63(uuid,text,uuid) from public,anon;
grant execute on function public.app_kombax_event_cancel_commercial_plan_r63(uuid,text,uuid) to authenticated;
create or replace function public.app_kombax_my_event_tickets_r6253(p_limit integer default 100)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'order_id',o.id,'order_number',o.order_number,'event_id',o.event_id,'event_name',e.nombre,'event_slug',e.slug,'event_date',e.fecha_inicio,'event_end',e.fecha_fin,
    'venue',e.lugar_nombre,'municipio',e.municipio,'province',e.provincia,'country',e.pais,'banner_url',e.banner_url,'poster_url',e.cartel_url,
    'organizer_name',coalesce(nullif(e.organizador_nombre,''),o.seller_name),'organizer_contact_email',e.ticket_contact_email,'organizer_contact_phone',e.ticket_contact_phone,
    'ticket_accent',e.ticket_accent,'ticket_use_event_banner',e.ticket_use_event_banner,'ticket_doors_open_text',e.ticket_doors_open_text,
    'ticket_access_point',e.ticket_access_point,'ticket_instructions',e.ticket_instructions,
    'ticket_logos',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'role',x.rol,'name',x.nombre,'logo_url',x.logo_url) order by array_position(e.ticket_logo_entity_ids,x.id))
      from public.app_kombax_evento_entidades_v160(e.id) x where x.id=any(e.ticket_logo_entity_ids) and x.estado='aceptada'),'[]'::jsonb),
    'quantity',o.quantity,'unit_amount',o.unit_amount_minor/100.0,'amount_total',o.amount_total_minor/100.0,'currency',o.currency,
    'status',case when o.status='pending_payment' and o.expires_at<=now() then 'cancelled' else o.status end,'seller_name',o.seller_name,'created_at',o.created_at,'paid_at',o.paid_at,
    'event_cancelled',e.estado='cancelado','refund_state',o.refund_state,'tickets',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'ticket_code',t.ticket_code,'ticket_token',case when e.estado='cancelado' then null else t.ticket_token end,'status',case when e.estado='cancelado' and t.status='active' then 'cancelled' else t.status end,'ticket_index',t.ticket_index,'used_at',t.used_at) order by t.ticket_index) from kombax_payments.event_tickets t where t.order_id=o.id),'[]'::jsonb)
  ) order by o.created_at desc),'[]'::jsonb)
  from (select * from kombax_payments.event_ticket_orders where buyer_user_id=auth.uid() order by created_at desc limit least(greatest(p_limit,1),200)) o
  join public.kombax_eventos_publicos e on e.id=o.event_id;
$$;
revoke all on function public.app_kombax_my_event_tickets_r6253(integer) from public,anon;
grant execute on function public.app_kombax_my_event_tickets_r6253(integer) to authenticated;


create or replace function public.app_kombax_event_ticket_checkin_r6252(p_event_id uuid,p_code text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_raw text:=trim(coalesce(p_code,''));v_token text;v_ticket kombax_payments.event_tickets;v_outcome text;v_fp text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if not kombax_payments.can_event_ticket_action_r6252(p_event_id,v_uid,'checkin') then raise exception 'EVENT_TICKET_CHECKIN_REQUIRED'; end if;
  perform 1 from public.kombax_eventos_publicos where id=p_event_id and estado<>'cancelado' for share;
  if not found then return jsonb_build_object('ok',false,'outcome','cancelled','message','Evento cancelado.');end if;
  if v_raw='' or char_length(v_raw)>160 then raise exception 'EVENT_TICKET_CODE_INVALID'; end if;
  v_token:=regexp_replace(v_raw,'^KXEVT:','','i');v_fp:=encode(extensions.digest(v_raw,'sha256'),'hex');
  begin
    select * into v_ticket from kombax_payments.event_tickets t
      where t.ticket_token::text=v_token or upper(t.ticket_code)=upper(v_raw) for update;
  exception when invalid_text_representation then
    select * into v_ticket from kombax_payments.event_tickets t where upper(t.ticket_code)=upper(v_raw) for update;
  end;
  if v_ticket.id is null then
    insert into kombax_payments.event_ticket_checkin_audit(event_id,actor_user_id,outcome,scan_fingerprint) values(p_event_id,v_uid,'invalid',v_fp);
    return jsonb_build_object('ok',false,'outcome','invalid','message','Entrada no válida.');
  end if;
  if v_ticket.event_id<>p_event_id then
    insert into kombax_payments.event_ticket_checkin_audit(event_id,ticket_id,actor_user_id,outcome,scan_fingerprint) values(p_event_id,v_ticket.id,v_uid,'wrong_event',v_fp);
    return jsonb_build_object('ok',false,'outcome','wrong_event','message','Esta entrada pertenece a otro evento.');
  end if;
  if v_ticket.status='active' then
    update kombax_payments.event_tickets set status='used',used_at=now(),used_by=v_uid,updated_at=now() where id=v_ticket.id returning * into v_ticket;
    v_outcome:='valid';
  elsif v_ticket.status='used' then v_outcome:='already_used';
  elsif v_ticket.status='refunded' then v_outcome:='refunded';
  else v_outcome:='cancelled'; end if;
  insert into kombax_payments.event_ticket_checkin_audit(event_id,ticket_id,actor_user_id,outcome,scan_fingerprint,used_at)
    values(p_event_id,v_ticket.id,v_uid,v_outcome,v_fp,v_ticket.used_at);
  return jsonb_build_object('ok',v_outcome='valid','outcome',v_outcome,'ticket_id',v_ticket.id,'ticket_code',v_ticket.ticket_code,
    'status',v_ticket.status,'used_at',v_ticket.used_at,'message',case v_outcome when 'valid' then 'Entrada válida. Acceso registrado.' when 'already_used' then 'Esta entrada ya fue utilizada.' when 'refunded' then 'Entrada reembolsada.' else 'Entrada anulada.' end);
end $$;
revoke all on function public.app_kombax_event_ticket_checkin_r6252(uuid,text) from public,anon;
grant execute on function public.app_kombax_event_ticket_checkin_r6252(uuid,text) to authenticated;
-- Retired drafts are not viewable or manageable even via old deep links.
create or replace function public.app_kombax_evento_puede_gestionar_v160(p_evento_id uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare e public.kombax_eventos_publicos; r record;
begin
 if auth.uid() is null or exists(select 1 from kx_event_lifecycle_private.actions where event_id=p_evento_id and operation='retire') then return false;end if;
 select * into e from public.kombax_eventos_publicos where id=p_evento_id;
 if e.id is null then return false;end if;
 if e.creador_tipo='club' and public.app_kombax_eventos_sujeto_puede_organizar_v160('club',e.creador_club_id) then return true;end if;
 if e.creador_tipo='perfil_directo' and public.app_kombax_eventos_sujeto_puede_organizar_v160('perfil_directo',e.creador_perfil_directo_id) then return true;end if;
 for r in select ee.social_profile_id,s.sujeto_tipo,s.sujeto_id from public.kombax_evento_entidades ee cross join lateral public.app_kombax_eventos_social_subject_v160(ee.social_profile_id) s where ee.evento_id=p_evento_id and ee.estado='aceptada' and ee.puede_gestionar loop
 if public.app_kombax_eventos_puede_actuar_social_v160(r.social_profile_id) and public.app_kombax_eventos_sujeto_puede_organizar_v160(r.sujeto_tipo,r.sujeto_id) then return true;end if;
 end loop;
 return false;
end $$;
create or replace function public.app_kombax_event_can_view_v236(p_evento_id uuid) returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_mode text;v_club uuid;v_fed uuid;
begin
 if exists(select 1 from kx_event_lifecycle_private.actions where event_id=p_evento_id and operation='retire') then return false;end if;
 if public.app_kombax_evento_puede_gestionar_v160(p_evento_id) then return true;end if;
 select coalesce(v.mode,case e.visibilidad when 'publico' then 'public' when 'kombax' then 'kombax' else 'invitation' end),v.target_club_id,v.target_federation_social_id
 into v_mode,v_club,v_fed from public.kombax_eventos_publicos e left join public.kombax_event_visibility_v236 v on v.event_id=e.id where e.id=p_evento_id;
 if v_mode is null then return false;end if;
 if v_mode='public' then return true;end if;
 if auth.uid() is null then return false;end if;
 if v_mode='kombax' then return true;end if;
 if v_mode='network' then return public.app_kombax_event_user_in_organizer_network_v236(p_evento_id);end if;
 if v_mode='club' then return public.app_kombax_social_usuario_pertenece_club_v083(v_club);end if;
 if v_mode='federation' then return public.app_kombax_social_usuario_afiliado_federacion_v083(v_fed,false);end if;
 if v_mode='selected_clubs' then return exists(select 1 from public.kombax_event_visibility_clubs_v236 c where c.event_id=p_evento_id and public.app_kombax_social_usuario_pertenece_club_v083(c.club_id));end if;
 if v_mode='invitation' then return public.app_kombax_event_user_invited_v236(p_evento_id);end if;
 return false;
end $$;
notify pgrst,'reload schema';
commit;
