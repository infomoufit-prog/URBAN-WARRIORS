-- Review-only; no publication is delayed or modified; no outbound provider or credential.
begin;
create table kx_hq_media_private.alert_config_20243(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into kx_hq_media_private.alert_config_20243 values(true,false);
create table kx_hq_media_private.publication_alerts_20243(
 id uuid primary key default gen_random_uuid(),channel text not null check(channel in ('social','showcase')),content_id uuid not null,
 revision bigint not null check(revision>0),fingerprint bytea not null check(octet_length(fingerprint)=32),state text not null check(state in ('pending','claimed','reviewed','escalated','blocked','superseded','withdrawn')),
 created_at timestamptz not null default clock_timestamp(),updated_at timestamptz not null default clock_timestamp(),claimed_by uuid,lease_until timestamptz,
 unique(channel,content_id,revision),check((state='claimed')=(claimed_by is not null and lease_until is not null))
);
create unique index kx_hq_public_alert_current_20243 on kx_hq_media_private.publication_alerts_20243(channel,content_id) where state not in ('superseded','withdrawn');
create index kx_hq_public_alert_pending_20243 on kx_hq_media_private.publication_alerts_20243(state,created_at);
create table kx_hq_media_private.alert_decisions_20243(
 id uuid primary key default gen_random_uuid(),alert_id uuid not null references kx_hq_media_private.publication_alerts_20243(id),actor_id uuid not null,actor_label text not null,
 action text not null check(action in ('claim','reviewed','escalated','blocked')),reason text,request_id uuid not null,created_at timestamptz not null default clock_timestamp(),unique(actor_id,request_id)
);
alter table kx_hq_media_private.alert_config_20243 enable row level security;
alter table kx_hq_media_private.publication_alerts_20243 enable row level security;
alter table kx_hq_media_private.alert_decisions_20243 enable row level security;
revoke all on kx_hq_media_private.alert_config_20243,kx_hq_media_private.publication_alerts_20243,kx_hq_media_private.alert_decisions_20243 from public,anon,authenticated,service_role;
-- Capture authority is visibility classification, not the current viewer's auth context.
-- This private reference-only view never supplies content to clients. The existing public_items viewer projection remains untouched.
create view kx_hq_media_private.alert_candidates_20243 as
 select 'social'::text as channel,p.id from public.kombax_social_publicaciones p
 join public.kombax_social_perfiles s on s.id=p.autor_perfil_id
 where p.audiencia='publica' and p.estado='activa' and s.visible and s.estado='activo'
 and not exists(select 1 from kombax_moderation.content_state x where x.channel='social' and x.content_id=p.id and x.state in ('hidden','deleted'))
 union all select channel,id from kx_hq_media_private.public_items where channel='showcase';
revoke all on kx_hq_media_private.alert_candidates_20243 from public,anon,authenticated,service_role;
-- Digest includes full row text/refs, not engagement counters.
-- No content bytes, text, actor PII or media URLs are persisted in the queue.
create function kx_hq_media_private.alert_fingerprint_20243(p_channel text,p_content uuid) returns bytea language plpgsql stable security definer set search_path='' as $$
declare i record;payload jsonb;
begin
 if not exists(select 1 from kx_hq_media_private.alert_candidates_20243 where channel=p_channel and id=p_content) then return null;end if;
 if p_channel='social' then
  select jsonb_build_object('text',p.texto,'type',p.tipo,'media_id',p.media_id,'social_media_id',p.social_media_id,'audience',p.audiencia,'media',jsonb_build_object('bucket',m.storage_bucket,'state',m.estado,'path',m.storage_path,'type',m.tipo,'revision',to_jsonb(m)->'actualizado_en'),'title',s.nombre_publico,'media_revision',to_jsonb(m)->'actualizado_en') into payload from public.kombax_social_publicaciones p join public.kombax_social_perfiles s on s.id=p.autor_perfil_id left join public.kombax_social_media m on m.id=p.social_media_id where p.id=p_content;
 elsif p_channel='showcase' then
  select * into i from kx_hq_media_private.public_items where channel=p_channel and id=p_content;
  if not found then return null;end if;
  select jsonb_build_object('name',e.nombre,'summary',e.resumen,'description',e.descripcion,'brand',e.marca_id,'category',to_jsonb(e)->'categoria_id','kind',to_jsonb(e)->'listing_kind','type',to_jsonb(e)->'product_type','image',e.imagen_url,'gallery',e.galeria,'links',jsonb_build_array(to_jsonb(e)->'visitar_url',to_jsonb(e)->'donde_encontrar_url',to_jsonb(e)->'contacto_url'),'warnings',to_jsonb(e)->'safety_warnings','commerce',e.commerce_enabled,'price',to_jsonb(e)->'precio_venta','currency',to_jsonb(e)->'moneda') into payload from public.kombax_showcase_elementos e where e.id=p_content;
 else return null;end if;
 if payload is null then return null;end if;
 if p_channel='social' then return sha256(convert_to(payload::text,'UTF8'));end if;
 return sha256(convert_to(jsonb_build_object('title',i.title,'media',i.media,'payload',payload)::text,'UTF8'));
end $$;
-- Serialize processing per public item. New versions invalidate prior claims and decisions without deleting audit history.
create function kx_hq_media_private.capture_publication_alert_20243(p_channel text,p_content uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare f bytea;current_row kx_hq_media_private.publication_alerts_20243;new_id uuid;next_revision bigint;
begin
 if p_channel not in ('social','showcase') or p_content is null or not exists(select 1 from kx_hq_media_private.alert_config_20243 where singleton and enabled) then return null;end if;
 perform pg_advisory_xact_lock(hashtextextended('hq-publication-alert:'||p_channel||':'||p_content::text,0));
 f:=kx_hq_media_private.alert_fingerprint_20243(p_channel,p_content);
 select * into current_row from kx_hq_media_private.publication_alerts_20243 where channel=p_channel and content_id=p_content and state not in ('superseded','withdrawn') for update;
 if f is null then
  if found then update kx_hq_media_private.publication_alerts_20243 set state='withdrawn',claimed_by=null,lease_until=null,updated_at=clock_timestamp() where id=current_row.id;end if;
  return null;
 end if;
 if current_row.id is not null and current_row.fingerprint=f then return current_row.id;end if;
 if current_row.id is not null then update kx_hq_media_private.publication_alerts_20243 set state='superseded',claimed_by=null,lease_until=null,updated_at=clock_timestamp() where id=current_row.id;end if;
 select coalesce(max(revision),0)+1 into next_revision from kx_hq_media_private.publication_alerts_20243 where channel=p_channel and content_id=p_content;
 insert into kx_hq_media_private.publication_alerts_20243(channel,content_id,revision,fingerprint,state) values(p_channel,p_content,next_revision,f,'pending') returning id into new_id;
 -- Internal PG event for a trusted listener. Not a ChatGPT/Muse wake, never send content or recipient secrets.
 perform pg_notify('kx_hq_publication_alert_20243',jsonb_build_object('id',new_id,'channel',p_channel,'revision',next_revision)::text);
 return new_id;
end $$;
create function kx_hq_media_private.publication_alert_trigger_20243() returns trigger language plpgsql security definer set search_path='' as $$
declare c text:=case when TG_TABLE_NAME='kombax_social_publicaciones' then 'social' else 'showcase' end;
begin
 -- Engagement/current stock updates are not new publications and need no queue lock.
 if TG_OP='UPDATE' then
  if c='social' and (to_jsonb(new)-array['likes_count','comentarios_count','guardados_count','actualizado_en'])=(to_jsonb(old)-array['likes_count','comentarios_count','guardados_count','actualizado_en']) then return null;end if;
  if c='showcase' and (to_jsonb(new)-array['stock','stock_alert_threshold','actualizado_en','actualizado_por','precio_compra_medio','proveedor_compra'])=(to_jsonb(old)-array['stock','stock_alert_threshold','actualizado_en','actualizado_por','precio_compra_medio','proveedor_compra']) then return null;end if;
 end if;
 -- No waiting for providers/moderators. Unexpected queue failure never prevents publication; reconcile before listing.
 begin perform kx_hq_media_private.capture_publication_alert_20243(c,case when TG_OP='DELETE' then old.id else new.id end);
 exception when others then raise warning 'HQ publication alert capture failed; reconciliation required (%).',SQLSTATE;end;
 return null;
end $$;
create trigger kx_hq_publication_alert_20243 after insert or update or delete on public.kombax_social_publicaciones for each row execute function kx_hq_media_private.publication_alert_trigger_20243();
create trigger kx_hq_publication_alert_20243 after insert or update or delete on public.kombax_showcase_elementos for each row execute function kx_hq_media_private.publication_alert_trigger_20243();
-- Reconciliation recovers publication via profile/provider visibility changes, independent media changes or transient errors.
-- Bounded keyset over ACTUAL PUBLIC items. Caller must page; no scanning private drafts.
create function kx_hq_media_private.reconcile_alerts_20243(p_channel text,p_after uuid default null,p_limit integer default 50) returns jsonb language plpgsql security definer set search_path='' as $$
declare x record;n integer:=0;last_id uuid;lim integer:=least(100,greatest(1,coalesce(p_limit,50)));
begin
 if p_channel not in ('social','showcase') then raise exception 'INVALID_CHANNEL';end if;
 for x in select distinct id from (select i.id from kx_hq_media_private.alert_candidates_20243 i where i.channel=p_channel union select a.content_id from kx_hq_media_private.publication_alerts_20243 a where a.channel=p_channel and a.state not in ('superseded','withdrawn')) q where p_after is null or id>p_after order by id limit lim loop
  perform kx_hq_media_private.capture_publication_alert_20243(p_channel,x.id);last_id:=x.id;n:=n+1;
 end loop;
 return jsonb_build_object('checked',n,'next',case when n=lim then last_id else null end);
end $$;
-- Owner AAL2 or individual granted live HQ agent. Never accept caller-supplied agent labels.
create function kx_hq_media_private.alert_actor_20243() returns text language plpgsql stable security definer set search_path='' as $$
declare g kx_hq_media_private.grants;
begin
 if kx_hq_media_private.live_session() and coalesce(auth.jwt()->>'aal','')='aal2' and exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then return 'Owner';end if;
 g:=kx_hq_media_private.access(false);return g.agent_label;
end $$;
create function public.kx_hq_publication_alerts_20243(p_channel text default 'showcase',p_limit integer default 20,p_after uuid default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare label text:=kx_hq_media_private.alert_actor_20243();rows jsonb;reconciled jsonb;
begin
 if p_channel not in ('social','showcase') then raise exception 'INVALID_CHANNEL';end if;
 if not exists(select 1 from kx_hq_media_private.alert_config_20243 where singleton and enabled) then return jsonb_build_object('enabled',false,'items','[]'::jsonb);end if;
 reconciled:=kx_hq_media_private.reconcile_alerts_20243(p_channel,p_after,50);
 select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at,t.id),'[]') into rows from (select a.id,a.channel,a.content_id,a.revision,a.created_at,i.created_at as publication_created_at,i.changed_at as publication_changed_at,a.state,a.claimed_by=auth.uid() as mine,a.lease_until,i.title,i.body,i.media from kx_hq_media_private.publication_alerts_20243 a join kx_hq_media_private.public_items i on i.channel=a.channel and i.id=a.content_id where a.channel=p_channel and a.state in ('pending','claimed','escalated','blocked') and a.fingerprint=kx_hq_media_private.alert_fingerprint_20243(a.channel,a.content_id) order by a.created_at,a.id limit least(50,greatest(1,coalesce(p_limit,20))))t;
 return jsonb_build_object('enabled',true,'agent',label,'items',rows,'reconcile_next',reconciled->'next');
end $$;
create function public.kx_hq_publication_alert_action_20243(p_alert uuid,p_revision bigint,p_action text,p_reason text,p_request uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare label text:=kx_hq_media_private.alert_actor_20243();a kx_hq_media_private.publication_alerts_20243;existing kx_hq_media_private.alert_decisions_20243;actor uuid:=auth.uid();reason_value text:=nullif(btrim(coalesce(p_reason,'')),'');
begin
 if p_alert is null or p_request is null or p_revision is null or p_action not in ('claim','reviewed','escalated','blocked') or (p_action<>'claim' and length(coalesce(reason_value,'')) not between 10 and 1000) or (p_action='claim' and reason_value is not null) then raise exception 'INVALID_ALERT_ACTION';end if;
 perform 1 from kx_hq_media_private.alert_config_20243 where singleton and enabled for share;if not found then raise exception 'HQ_ALERTS_DISABLED';end if;
 -- Revalidate exact live agent/Owner grant under locks before acting; reviewer cannot moderate or delete via this RPC.
 if label='Owner' then perform 1 from public.kombax_platform_admins where perfil_id=actor and activo and nivel='owner' for share;if not found then raise exception 'HQ_ALERT_FORBIDDEN';end if;
 else perform 1 from kx_hq_media_private.grants g where g.account_id=actor and g.revoked_at is null and g.expires_at>clock_timestamp() for share;if not found then raise exception 'HQ_ALERT_FORBIDDEN';end if;
 perform 1 from public.kombax_platform_admins o join kx_hq_media_private.grants g on g.granted_by=o.perfil_id where g.account_id=actor and o.activo and o.nivel='owner' for share of o;if not found then raise exception 'HQ_ALERT_FORBIDDEN';end if;label:=kx_hq_media_private.alert_actor_20243();end if;
 perform pg_advisory_xact_lock(hashtextextended(actor::text||':'||p_request::text,0));
 select * into existing from kx_hq_media_private.alert_decisions_20243 where actor_id=actor and request_id=p_request;
 if found then if existing.alert_id<>p_alert or existing.action<>p_action or existing.reason is distinct from reason_value then raise exception 'REQUEST_REUSED';end if;return jsonb_build_object('ok',true,'duplicate',true);end if;
 select * into a from kx_hq_media_private.publication_alerts_20243 where id=p_alert;
 if not found then raise exception 'ALERT_NOT_FOUND';end if;
 perform pg_advisory_xact_lock(hashtextextended('hq-publication-alert:'||a.channel||':'||a.content_id::text,0));
 select * into a from kx_hq_media_private.publication_alerts_20243 where id=p_alert for update;
 if not exists(select 1 from kx_hq_media_private.public_items i where i.channel=a.channel and i.id=a.content_id) then raise exception 'ALERT_CHANGED_OR_NO_LONGER_PUBLIC';end if;
 if a.revision<>p_revision or a.state not in ('pending','claimed','escalated','blocked') or a.fingerprint is distinct from kx_hq_media_private.alert_fingerprint_20243(a.channel,a.content_id) then raise exception 'ALERT_CHANGED_OR_NO_LONGER_PUBLIC';end if;
 if p_action='claim' then
  if a.state='claimed' and a.lease_until>clock_timestamp() and a.claimed_by<>actor then raise exception 'ALERT_ALREADY_CLAIMED';end if;
  update kx_hq_media_private.publication_alerts_20243 set state='claimed',claimed_by=actor,lease_until=clock_timestamp()+interval '10 minutes',updated_at=clock_timestamp() where id=a.id;
 else
  if a.state<>'claimed' or a.claimed_by is distinct from actor or a.lease_until<=clock_timestamp() then raise exception 'ALERT_CLAIM_REQUIRED';end if;
  update kx_hq_media_private.publication_alerts_20243 set state=p_action,claimed_by=null,lease_until=null,updated_at=clock_timestamp() where id=a.id;
 end if;
 insert into kx_hq_media_private.alert_decisions_20243(alert_id,actor_id,actor_label,action,reason,request_id) values(a.id,actor,label,p_action,reason_value,p_request);
 return jsonb_build_object('ok',true,'state',case when p_action='claim' then 'claimed' else p_action end);
end $$;
revoke all on function kx_hq_media_private.alert_fingerprint_20243(text,uuid),kx_hq_media_private.capture_publication_alert_20243(text,uuid),kx_hq_media_private.publication_alert_trigger_20243(),kx_hq_media_private.reconcile_alerts_20243(text,uuid,integer),kx_hq_media_private.alert_actor_20243(),public.kx_hq_publication_alerts_20243(text,integer,uuid),public.kx_hq_publication_alert_action_20243(uuid,bigint,text,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_hq_publication_alerts_20243(text,integer,uuid),public.kx_hq_publication_alert_action_20243(uuid,bigint,text,text,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
