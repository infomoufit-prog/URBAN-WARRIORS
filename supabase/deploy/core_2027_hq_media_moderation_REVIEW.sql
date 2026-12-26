-- Additive, review-only. HQ is a narrow independent authorization boundary.
begin;
create schema kx_hq_media_private;
revoke all on schema kx_hq_media_private from public,anon,authenticated,service_role;
create table kx_hq_media_private.config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into kx_hq_media_private.config(singleton,enabled) values(true,false);
create table kx_hq_media_private.grants(
 account_id uuid primary key references auth.users(id) on delete cascade,
 agent_label text not null check(length(agent_label) between 2 and 60),
 can_hide boolean not null default false,
 granted_by uuid not null, granted_at timestamptz not null default now(), expires_at timestamptz not null,
 revoked_at timestamptz, check(expires_at>granted_at and expires_at<=granted_at+interval '30 days')
);
create table kx_hq_media_private.reviews(
 id uuid primary key default gen_random_uuid(),channel text not null check(channel in ('social','showcase')),
 content_id uuid not null, actor_id uuid not null, agent_label text not null,
 action text not null check(action in ('review','escalate','hide')),reason text not null check(length(reason) between 10 and 1000),
 created_at timestamptz not null default clock_timestamp(), request_id uuid not null,
 unique(actor_id,request_id)
);
create table kx_hq_media_private.grant_audit(
 id uuid primary key default gen_random_uuid(), actor_id uuid not null, target_id uuid not null,
 action text not null check(action in ('grant','revoke')), agent_label text not null, created_at timestamptz not null default clock_timestamp()
);
alter table kx_hq_media_private.config enable row level security;
alter table kx_hq_media_private.grants enable row level security;
alter table kx_hq_media_private.reviews enable row level security;
alter table kx_hq_media_private.grant_audit enable row level security;
revoke all on all tables in schema kx_hq_media_private from public,anon,authenticated,service_role;
create index kx_hq_media_review_content on kx_hq_media_private.reviews(channel,content_id,created_at desc);
create index kx_hq_media_review_time on kx_hq_media_private.reviews(created_at desc,channel);
create function kx_hq_media_private.live_session() returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from auth.sessions s join auth.users u on u.id=s.user_id where s.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>statement_timestamp()) and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and u.deleted_at is null and (u.banned_until is null or u.banned_until<statement_timestamp()))
$$;
-- No grant to global moderator or Owner. Check exact signed-in account on every request.
create function kx_hq_media_private.access(p_hide boolean default false) returns kx_hq_media_private.grants
language plpgsql stable security definer set search_path='' as $$
declare g kx_hq_media_private.grants%rowtype;
begin
 if not kx_hq_media_private.live_session() or not exists(select 1 from kx_hq_media_private.config where singleton and enabled) then raise exception 'HQ_MODERATION_UNAVAILABLE' using errcode='42501';end if;
 select * into g from kx_hq_media_private.grants where account_id=auth.uid() and revoked_at is null and expires_at>statement_timestamp();
 if not found or (p_hide and (not g.can_hide or coalesce(auth.jwt()->>'aal','')<>'aal2')) then raise exception 'HQ_MODERATION_ACCESS_REQUIRED' using errcode='42501';end if;
 return g;
end $$;
create function public.kx_hq_media_grant_v1(p_account uuid,p_label text default null,p_can_hide boolean default false,p_revoke boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g kx_hq_media_private.grants%rowtype; a uuid:=auth.uid();
begin
 if not kx_hq_media_private.live_session() or coalesce(auth.jwt()->>'aal','')<>'aal2' or not exists(select 1 from public.kombax_platform_admins where perfil_id=a and activo and nivel='owner') then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_revoke then
  update kx_hq_media_private.grants set revoked_at=clock_timestamp() where account_id=p_account and revoked_at is null returning * into g;
  if not found then return jsonb_build_object('ok',true,'already_revoked',true);end if;
 else
  if p_account is null or p_account=a or p_can_hide is null or length(btrim(coalesce(p_label,''))) not between 2 and 60 or not exists(select 1 from auth.users where id=p_account and email_confirmed_at is not null and not coalesce(is_anonymous,false) and deleted_at is null and (banned_until is null or banned_until<statement_timestamp())) then raise exception 'VERIFIED_INDEPENDENT_ACCOUNT_REQUIRED';end if;
  insert into kx_hq_media_private.grants(account_id,agent_label,can_hide,granted_by,granted_at,expires_at,revoked_at)
  values(p_account,btrim(p_label),p_can_hide,a,now(),now()+interval '30 days',null)
  on conflict(account_id) do update set agent_label=excluded.agent_label,can_hide=excluded.can_hide,granted_by=a,granted_at=excluded.granted_at,expires_at=excluded.expires_at,revoked_at=null returning * into g;
 end if;
 insert into kx_hq_media_private.grant_audit(actor_id,target_id,action,agent_label) values(a,p_account,case when p_revoke then 'revoke' else 'grant' end,g.agent_label);
 return jsonb_build_object('ok',true,'agent',g.agent_label,'expires_at',g.expires_at,'revoked',g.revoked_at is not null);
end $$;
create function public.kx_hq_media_owner_grants_v1() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_hq_media_private.live_session() or coalesce(auth.jwt()->>'aal','')<>'aal2' or not exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('account_id',account_id,'agent',agent_label,'can_hide',can_hide,'expires_at',expires_at,'revoked_at',revoked_at) order by granted_at desc) from kx_hq_media_private.grants),'[]'::jsonb);
end $$;
create function public.kx_hq_media_owner_escalations_v1() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_hq_media_private.live_session() or coalesce(auth.jwt()->>'aal','')<>'aal2' or not exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(to_jsonb(t) order by t.created_at desc) from (select channel,content_id,agent_label,action,reason,created_at from kx_hq_media_private.reviews where action in ('escalate','hide') order by created_at desc limit 100)t),'[]'::jsonb);
end $$;
-- Public content only. Do not copy entire rows, private paths, club-only posts, drafts or private messages.
create view kx_hq_media_private.public_items as
 select 'social'::text channel,p.id,p.creado_en created_at,coalesce(p.actualizado_en,p.creado_en) changed_at,p.tipo kind,
 s.nombre_publico title,left(p.texto,1500) body,p.likes_count::bigint likes,p.comentarios_count::bigint comments,
 case when m.storage_bucket='kombax-public-media' and m.estado='active' and length(m.storage_path) between 1 and 512 and m.storage_path ~ '^[A-Za-z0-9_./-]+$' and m.storage_path !~ '(^|/)\.\.(/|$)' then
  jsonb_build_array(jsonb_build_object('url','https://poggsobhtutbuagjiydc.supabase.co/storage/v1/object/public/kombax-public-media/'||m.storage_path,'type',m.tipo)) else '[]'::jsonb end media
 from public.kombax_social_publicaciones p join public.kombax_social_perfiles s on s.id=p.autor_perfil_id
 left join public.kombax_social_media m on m.id=p.social_media_id
 where p.audiencia='publica' and p.estado='activa' and s.visible and s.estado='activo' and public.app_kombax_social_puede_ver_publicacion_v083(p.id)
 and not exists(select 1 from kombax_moderation.content_state x where x.channel='social' and x.content_id=p.id and x.state in ('hidden','deleted'))
 union all
 select 'showcase',e.id,e.creado_en,coalesce(e.actualizado_en,e.creado_en),'product',e.nombre,left(concat_ws(' ',e.resumen,e.descripcion),1500),null::bigint,null::bigint,
 coalesce((select jsonb_agg(jsonb_build_object('url',u,'type',case when u ~* '\.(mp4|webm|mov)$' then 'video' else 'photo' end)) from (select distinct u from (
 select e.imagen_url u union all select case when jsonb_typeof(g)='string' then g#>>'{}' else coalesce(g->>'url',g->>'src') end from jsonb_array_elements(case when jsonb_typeof(e.galeria)='array' then e.galeria else '[]'::jsonb end) g) q
 where length(u)<=640 and u ~ '^https://poggsobhtutbuagjiydc\.supabase\.co/storage/v1/object/public/kombax-public-media/[A-Za-z0-9_./-]+$' and u !~ '(^|/)\.\.(/|$)' limit 8) v),'[]'::jsonb)
 from public.kombax_showcase_elementos e join public.kombax_showcase_marcas m on m.id=e.marca_id
 where e.estado='publicado' and m.estado='publicada'
 and not exists(select 1 from kombax_moderation.content_state x where x.channel='showcase' and x.content_id=e.id and x.state in ('hidden','deleted'));
revoke all on kx_hq_media_private.public_items from public,anon,authenticated,service_role;
create function public.kx_hq_media_dashboard_v1(p_channel text default 'social',p_days integer default 30,p_offset integer default 0,p_search text default '') returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare g kx_hq_media_private.grants; items jsonb; series jsonb; decisions jsonb; total bigint; engagement jsonb; begin
 g:=kx_hq_media_private.access(false);
 if p_channel is null or p_channel not in ('social','showcase') or p_days is null or p_days not in (7,30,90) or p_offset is null or p_offset not between 0 and 10000 or length(coalesce(p_search,''))>120 then raise exception 'INVALID_FILTER';end if;
 select count(*),jsonb_build_object('with_media',count(*) filter(where jsonb_array_length(i.media)>0),'likes',sum(i.likes),'comments',sum(i.comments)) into total,engagement from kx_hq_media_private.public_items i where i.channel=p_channel and i.created_at>=current_date-(p_days-1);
 select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc,t.id desc),'[]') into items from (
 select i.*, (select r.action from kx_hq_media_private.reviews r where r.channel=i.channel and r.content_id=i.id and r.created_at>=i.changed_at order by r.created_at desc limit 1) reviewed
 from kx_hq_media_private.public_items i where i.channel=p_channel and i.created_at>=current_date-(p_days-1)
 and (coalesce(p_search,'')='' or i.title ilike '%'||p_search||'%' or i.body ilike '%'||p_search||'%')
 order by i.created_at desc,i.id desc limit 21 offset p_offset) t;
 select jsonb_agg(jsonb_build_object('day',d.day_key,'published',coalesce(v.n,0),'reviewed',coalesce(r.n,0),'hidden',coalesce(r.h,0)) order by d.day_key) into series
 from (select generate_series(current_date-(p_days-1),current_date,interval '1 day')::date as day_key) d
 left join (select created_at::date as day_key,count(*) n from kx_hq_media_private.public_items where channel=p_channel and created_at>=current_date-(p_days-1) group by 1) v using(day_key)
 left join (select created_at::date as day_key,count(*) n,count(*) filter(where action='hide') h from kx_hq_media_private.reviews where channel=p_channel and created_at>=current_date-(p_days-1) group by 1) r using(day_key);
 select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc),'[]') into decisions from (select channel,content_id,agent_label,action,created_at from kx_hq_media_private.reviews where channel=p_channel and created_at>=current_date-(p_days-1) order by created_at desc limit 50)t;
 return jsonb_build_object('agent',g.agent_label,'can_hide',g.can_hide and coalesce(auth.jwt()->>'aal','')='aal2','expires_at',g.expires_at,'total',total,'engagement',engagement,'series',series,'recent',decisions,'has_more',jsonb_array_length(items)>20,'items',case when jsonb_array_length(items)>20 then items-20 else items end);
end $$;
-- Hide is reversible in Owner, using exactly the existing content_state and intervention history.
-- Review/escalate do not modify the publication. No deletion, editing, republication, direct messaging, or private content.
create function public.kx_hq_media_review_v1(p_channel text,p_id uuid,p_action text,p_reason text,p_expected timestamptz,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g kx_hq_media_private.grants; before_row jsonb; after_row jsonb; i record; existing kx_hq_media_private.reviews%rowtype;
begin
 g:=kx_hq_media_private.access(p_action='hide');
 if p_channel is null or p_channel not in ('social','showcase') or p_action is null or p_action not in ('review','escalate','hide') or p_id is null or p_request is null or p_expected is null or length(btrim(coalesce(p_reason,''))) not between 10 and 1000 then raise exception 'INVALID_REVIEW';end if;
 -- Serialize revocation, retries and different requests for the same item.
 perform 1 from kx_hq_media_private.config where singleton and enabled for share;
 if not found then raise exception 'HQ_MODERATION_UNAVAILABLE' using errcode='42501';end if;
 select * into g from kx_hq_media_private.grants where account_id=auth.uid() and revoked_at is null and expires_at>clock_timestamp() and (p_action<>'hide' or can_hide) for share;
 if not found then raise exception 'HQ_MODERATION_ACCESS_REQUIRED' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended(g.account_id::text||':'||p_request::text,0));
 select * into existing from kx_hq_media_private.reviews where actor_id=g.account_id and request_id=p_request;
 if found then
  if existing.channel<>p_channel or existing.content_id<>p_id or existing.action<>p_action or existing.reason<>btrim(p_reason) then raise exception 'REQUEST_REUSED';end if;
  return jsonb_build_object('ok',true,'duplicate',true);
 end if;
 if p_channel='social' then select to_jsonb(p) into before_row from public.kombax_social_publicaciones p where id=p_id for update;
 else select to_jsonb(e) into before_row from public.kombax_showcase_elementos e where id=p_id for update;end if;
 select * into i from kx_hq_media_private.public_items where channel=p_channel and id=p_id;
 if not found or i.changed_at is distinct from p_expected then raise exception 'CONTENT_CHANGED_OR_NOT_PUBLIC';end if;
 if p_action='hide' then
  insert into kombax_moderation.content_state(channel,content_id,state,reason,previous_state,previous_commerce)
  values(p_channel,p_id,'hidden',btrim(p_reason),before_row->>'estado',(before_row->>'commerce_enabled')::boolean);
  if p_channel='social' then
   update public.kombax_social_publicaciones set estado='oculta',moderada_por=auth.uid(),moderacion_motivo=btrim(p_reason),actualizado_en=now() where id=p_id returning to_jsonb(kombax_social_publicaciones.*) into after_row;
  else
   update public.kombax_showcase_elementos set estado='oculto',commerce_enabled=false,actualizado_por=auth.uid(),actualizado_en=now() where id=p_id returning to_jsonb(kombax_showcase_elementos.*) into after_row;
  end if;
  insert into kombax_moderation.history(channel,content_id,actor_id,action,reason,before_data,after_data)
  values(p_channel,p_id,auth.uid(),'hide',btrim(p_reason),kombax_moderation.snapshot(before_row),kombax_moderation.snapshot(after_row));
 end if;
 insert into kx_hq_media_private.reviews(channel,content_id,actor_id,agent_label,action,reason,request_id) values(p_channel,p_id,auth.uid(),g.agent_label,p_action,btrim(p_reason),p_request);
 return jsonb_build_object('ok',true,'action',p_action);
end $$;
revoke all on all functions in schema kx_hq_media_private from public,anon,authenticated,service_role;
revoke all on function public.kx_hq_media_grant_v1(uuid,text,boolean,boolean),public.kx_hq_media_owner_grants_v1(),public.kx_hq_media_owner_escalations_v1(),public.kx_hq_media_dashboard_v1(text,integer,integer,text),public.kx_hq_media_review_v1(text,uuid,text,text,timestamptz,uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_hq_media_grant_v1(uuid,text,boolean,boolean),public.kx_hq_media_owner_grants_v1(),public.kx_hq_media_owner_escalations_v1(),public.kx_hq_media_dashboard_v1(text,integer,integer,text),public.kx_hq_media_review_v1(text,uuid,text,text,timestamptz,uuid) to authenticated;
commit;
