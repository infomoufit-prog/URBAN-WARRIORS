-- Sport ID v1. Additive review script; apply only after security and QA acceptance.
-- Existing digital sports cards, federation licenses, tickets and roles are untouched.
begin;
create schema if not exists kx_sport_id_private;
revoke all on schema kx_sport_id_private from public, anon, authenticated;
grant usage on schema kx_sport_id_private to anon, authenticated, service_role;
create table if not exists kx_sport_id_private.cards (
 account_id uuid primary key references public.perfiles(id) on delete cascade,
 id uuid not null unique default gen_random_uuid(),
 token uuid not null unique default gen_random_uuid(),
 profile_id uuid references public.perfiles_kombax_directos(id) on delete set null,
 name text not null check(length(name) between 1 and 150),
 role text not null check(role in ('member','athlete','competitor','coach','referee','trainer','manager','professional','media')),
 discipline text not null default '' check(length(discipline)<=80),
 club text not null default '' check(length(club)<=100),
 federation text not null default '' check(length(federation)<=100),
 tier text not null default 'sport' check(tier in ('sport','advanced','pro')),
 requested_tier text not null default 'sport' check(requested_tier in ('sport','advanced','pro')),
 state text not null default 'active' check(state in ('active','revoked')),
 share_name boolean not null default false,
 show_badge boolean not null default false,
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '1 year',
 updated_at timestamptz not null default now()
);
create table if not exists kx_sport_id_private.reviews (
 id uuid primary key default gen_random_uuid(), card_id uuid not null,
 decision text not null, reason text not null check(length(reason) between 3 and 500),
 reviewed_by uuid, reviewed_at timestamptz not null default now()
);
alter table kx_sport_id_private.cards enable row level security;
alter table kx_sport_id_private.reviews enable row level security;
revoke all on all tables in schema kx_sport_id_private from public,anon,authenticated;
-- The API wrappers below are invokers; only these narrow private functions can read the tables.
create or replace function kx_sport_id_private.mine() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into c from kx_sport_id_private.cards where account_id=auth.uid();
 if not found then return null; end if;
 return to_jsonb(c)-'account_id';
end $$;
create or replace function kx_sport_id_private.request(p_profile uuid,p_role text,p_tier text,p_discipline text,p_club text,p_federation text,p_share_name boolean,p_show_badge boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n text; p public.perfiles_kombax_directos%rowtype; c kx_sport_id_private.cards%rowtype; d text:=left(trim(coalesce(p_discipline,'')),80); cl text:=left(trim(coalesce(p_club,'')),100); f text:=left(trim(coalesce(p_federation,'')),100); same_scope boolean:=false; approved text:='sport';
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento <= (current_date-interval '18 years')::date) then raise exception 'SPORT_ID_ADULT_REQUIRED'; end if;
 if p_tier is null or p_tier not in ('sport','advanced','pro') or p_role is null then raise exception 'SPORT_ID_INVALID'; end if;
 if p_profile is null then
   if p_role not in ('member','athlete') or p_tier<>'sport' then raise exception 'SPORT_ID_PROFILE_REQUIRED'; end if;
   if p_role='athlete' and not exists(select 1 from public.socios where perfil_id=u and estado='activo') then raise exception 'SPORT_ID_MEMBER_REQUIRED'; end if;
   select trim(concat_ws(' ',nombre,apellidos)) into n from public.perfiles where id=u;
 else
   select * into p from public.perfiles_kombax_directos where id=p_profile and perfil_id=u and estado='activo' and moderacion_estado='normal' and tipo in ('competidor','profesional','espectador','media');
   if not found then raise exception 'SPORT_ID_PROFILE_REQUIRED'; end if;
   if not ((p.tipo='competidor' and p_role='competitor') or (p.tipo='profesional' and p_role in ('coach','referee','trainer','manager','professional')) or (p.tipo='espectador' and p_role='member') or (p.tipo='media' and p_role='media')) then raise exception 'SPORT_ID_ROLE_INVALID'; end if;
   if p_tier<>'sport' and (p.tipo not in ('competidor','profesional') or p.verificacion_estado is distinct from 'verificado') then raise exception 'SPORT_ID_VERIFICATION_REQUIRED'; end if;
   n:=trim(p.nombre_publico);
 end if;
 if n is null or length(n)=0 then raise exception 'SPORT_ID_NAME_REQUIRED'; end if;
 n:=left(n,150);
 -- Serializes same-account requests including initial creation.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 select * into c from kx_sport_id_private.cards where account_id=u for update;
 if found then
   if c.state='revoked' then raise exception 'SPORT_ID_REVOKED'; end if;
   same_scope:=c.profile_id is not distinct from p_profile and c.role=p_role and c.requested_tier=p_tier and c.name=n and c.discipline=d and c.club=cl and c.federation=f and c.share_name=coalesce(p_share_name,false) and c.show_badge=coalesce(p_show_badge,false);
   if same_scope and c.expires_at>now() then return to_jsonb(c)-'account_id'; end if;
   if same_scope and c.tier<>'sport' and c.expires_at<=now() then approved:='sport'; end if;
   update kx_sport_id_private.cards set token=gen_random_uuid(),profile_id=p_profile,name=n,role=p_role,discipline=d,club=cl,federation=f,tier=approved,requested_tier=p_tier,share_name=coalesce(p_share_name,false),show_badge=coalesce(p_show_badge,false),issued_at=now(),expires_at=now()+interval '1 year',updated_at=now() where account_id=u returning * into c;
 else
   insert into kx_sport_id_private.cards(account_id,profile_id,name,role,discipline,club,federation,requested_tier,share_name,show_badge) values(u,p_profile,n,p_role,d,cl,f,p_tier,coalesce(p_share_name,false),coalesce(p_show_badge,false)) returning * into c;
 end if;
 return to_jsonb(c)-'account_id';
end $$;
create or replace function kx_sport_id_private.verify(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 select * into c from kx_sport_id_private.cards where token=p_token;
 if not found then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.state<>'active' or c.expires_at<=now() then return jsonb_build_object('valid',false,'state',case when c.state='revoked' then 'revoked' else 'expired' end); end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '18 years')::date) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.profile_id is not null and not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and (c.tier='sport' or verificacion_estado='verificado')) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.profile_id is null and c.role not in ('member','athlete') then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.role='athlete' and not exists(select 1 from public.socios where perfil_id=c.account_id and estado='activo') then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 return jsonb_build_object('valid',true,'state','active','number',upper(left(replace(c.id::text,'-',''),16)),'tier',c.tier,'role',c.role,'name',case when c.share_name then c.name else null end,'expires_at',c.expires_at);
end $$;
-- Privileged review is intentionally not exposed to regular users or self-approval.
create or replace function kx_sport_id_private.review(p_account uuid,p_decision text,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SPORT_ID_REVIEW_DENIED'; end if;
 if p_decision is null or p_decision not in ('sport','advanced','pro','revoked') or length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'SPORT_ID_INVALID'; end if;
 select * into c from kx_sport_id_private.cards where account_id=p_account for update;
 if not found or c.state<>'active' or c.expires_at<=now() then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if p_decision in ('advanced','pro') and (c.requested_tier<>p_decision or not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and verificacion_estado='verificado' and tipo in ('competidor','profesional'))) then raise exception 'SPORT_ID_REVIEW_DENIED'; end if;
 update kx_sport_id_private.cards set state=case when p_decision='revoked' then 'revoked' else 'active' end,tier=case when p_decision='revoked' then tier else p_decision end,requested_tier=case when p_decision='revoked' then requested_tier else p_decision end,token=gen_random_uuid(),updated_at=now() where account_id=p_account returning * into c;
 insert into kx_sport_id_private.reviews(card_id,decision,reason,reviewed_by) values(c.id,p_decision,trim(p_reason),auth.uid());
 return jsonb_build_object('id',c.id,'tier',c.tier,'state',c.state);
end $$;
revoke all on function kx_sport_id_private.mine() from public,anon,authenticated;
revoke all on function kx_sport_id_private.request(uuid,text,text,text,text,text,boolean,boolean) from public,anon,authenticated;
revoke all on function kx_sport_id_private.verify(uuid) from public,anon,authenticated;
revoke all on function kx_sport_id_private.review(uuid,text,text) from public,anon,authenticated;
grant execute on function kx_sport_id_private.mine(), kx_sport_id_private.request(uuid,text,text,text,text,text,boolean,boolean) to authenticated;
grant execute on function kx_sport_id_private.verify(uuid) to anon,authenticated;
grant execute on function kx_sport_id_private.review(uuid,text,text) to service_role;
create or replace function public.kx_sport_id_mine_v1() returns jsonb language sql stable security invoker set search_path='' as $$select kx_sport_id_private.mine()$$;
create or replace function public.kx_sport_id_request_v1(p_profile uuid,p_role text,p_tier text,p_discipline text,p_club text,p_federation text,p_share_name boolean,p_show_badge boolean) returns jsonb language sql security invoker set search_path='' as $$select kx_sport_id_private.request(p_profile,p_role,p_tier,p_discipline,p_club,p_federation,p_share_name,p_show_badge)$$;
create or replace function public.kx_sport_id_verify_v1(p_token uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kx_sport_id_private.verify(p_token)$$;
create or replace function public.kx_sport_id_review_v1(p_account uuid,p_decision text,p_reason text) returns jsonb language sql security invoker set search_path='' as $$select kx_sport_id_private.review(p_account,p_decision,p_reason)$$;
revoke all on function public.kx_sport_id_mine_v1(),public.kx_sport_id_request_v1(uuid,text,text,text,text,text,boolean,boolean),public.kx_sport_id_verify_v1(uuid),public.kx_sport_id_review_v1(uuid,text,text) from public,anon,authenticated;
grant execute on function public.kx_sport_id_mine_v1(),public.kx_sport_id_request_v1(uuid,text,text,text,text,text,boolean,boolean) to authenticated;
grant execute on function public.kx_sport_id_verify_v1(uuid) to anon,authenticated;
grant execute on function public.kx_sport_id_review_v1(uuid,text,text) to service_role;
-- Only opted-in, publicly visible identities can expose a tier label; no number, token, name or private fields.
create or replace function kx_sport_id_private.badges(p_social uuid[],p_athlete uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(q.lookup_id::text,jsonb_build_object('tier',q.tier,'role',q.role)),'{}'::jsonb)
 from (
  select s.id lookup_id,c.tier,c.role
  from kx_sport_id_private.cards c
  join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
  join public.kombax_social_perfiles s on s.perfil_directo_id=p.id and s.sujeto_tipo='perfil_directo'
  where s.id=any(coalesce(p_social[1:60],array[]::uuid[])) and s.visible and s.estado='activo'
   and c.show_badge and c.state='active' and c.expires_at>now() and p.publico and p.estado='activo' and p.moderacion_estado='normal'
   and (c.tier='sport' or p.verificacion_estado='verificado')
   and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=c.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
  union
  select a.id lookup_id,c.tier,c.role
  from kx_sport_id_private.cards c join public.kx_sport_athletes_r280 a on a.competitor_id=c.profile_id and a.account_id=c.account_id
  join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
  where a.id=p_athlete and a.visible and c.show_badge and c.state='active' and c.expires_at>now() and p.publico and p.estado='activo' and p.moderacion_estado='normal'
   and (c.tier='sport' or p.verificacion_estado='verificado')
   and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=c.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
 ) q
$$;
revoke all on function kx_sport_id_private.badges(uuid[],uuid) from public,anon,authenticated;
grant execute on function kx_sport_id_private.badges(uuid[],uuid) to anon,authenticated;
create or replace function public.kx_sport_id_badges_v1(p_social uuid[],p_athlete uuid) returns jsonb language sql stable security invoker set search_path='' as $$select kx_sport_id_private.badges(p_social,p_athlete)$$;
revoke all on function public.kx_sport_id_badges_v1(uuid[],uuid) from public,anon,authenticated;
grant execute on function public.kx_sport_id_badges_v1(uuid[],uuid) to anon,authenticated;
-- Owner review through the existing authenticated platform administration session.
create or replace function kx_sport_id_private.owner_queue(p_limit integer,p_offset integer,p_filter text,p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not public.app_kombax_es_platform_admin_v055() or not exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then raise exception 'PLATFORM_ADMIN_REQUIRED'; end if;
 if coalesce(p_filter,'pending') not in ('pending','active','revoked','all') then raise exception 'SPORT_ID_INVALID'; end if;
 select jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id),'[]'::jsonb)) into result from (
 select c.id,c.name,c.role,c.tier,c.requested_tier,c.state,c.discipline,c.club,c.federation,c.issued_at,c.expires_at,c.updated_at,
 (p.verificacion_estado='verificado' and p.estado='activo' and p.moderacion_estado='normal') as profile_verified,
 coalesce((select jsonb_agg(to_jsonb(r)) from (select decision,reason,reviewed_at from kx_sport_id_private.reviews where card_id=c.id order by reviewed_at desc limit 5) r),'[]'::jsonb) as reviews
 from kx_sport_id_private.cards c left join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
 where (coalesce(p_filter,'pending')='all' or (p_filter='active' and c.state='active' and c.expires_at>now()) or (p_filter='revoked' and c.state='revoked') or (coalesce(p_filter,'pending')='pending' and c.state='active' and c.expires_at>now() and c.tier<>c.requested_tier))
 and (trim(coalesce(p_query,''))='' or strpos(lower(c.name),lower(left(trim(p_query),100)))>0 or strpos(lower(c.id::text),lower(left(trim(p_query),100)))>0)
 order by c.updated_at desc,c.id limit least(100,greatest(1,coalesce(p_limit,30))) offset greatest(0,coalesce(p_offset,0))
 ) q;
 return result;
end $$;
create or replace function kx_sport_id_private.owner_review(p_card uuid,p_expected_updated_at timestamptz,p_decision text,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 if auth.uid() is null or not public.app_kombax_es_platform_admin_v055() or not exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then raise exception 'PLATFORM_ADMIN_REQUIRED'; end if;
 if p_decision is null or p_decision not in ('approve','reject','downgrade','revoke') or length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'SPORT_ID_INVALID'; end if;
 select * into c from kx_sport_id_private.cards where id=p_card for update;
 if not found or c.state<>'active' then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if c.account_id=auth.uid() then raise exception 'SPORT_ID_SELF_REVIEW_DENIED'; end if;
 if c.updated_at is distinct from p_expected_updated_at then raise exception 'SPORT_ID_STALE_REVIEW'; end if;
 if p_decision in ('approve','reject') and (c.expires_at<=now() or c.tier=c.requested_tier) then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if p_decision='approve' and (c.requested_tier not in ('advanced','pro') or not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and verificacion_estado='verificado' and tipo in ('competidor','profesional')) or not exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '18 years')::date)) then raise exception 'SPORT_ID_VERIFICATION_REQUIRED'; end if;
 update kx_sport_id_private.cards set
 tier=case when p_decision='approve' then requested_tier when p_decision='downgrade' then 'sport' else tier end,
 requested_tier=case when p_decision='downgrade' then 'sport' when p_decision='reject' then tier else requested_tier end,
 state=case when p_decision='revoke' then 'revoked' else state end,
 token=case when p_decision='reject' then token else gen_random_uuid() end,updated_at=clock_timestamp()
 where id=p_card returning * into c;
 insert into kx_sport_id_private.reviews(card_id,decision,reason,reviewed_by) values(c.id,p_decision,trim(p_reason),auth.uid());
 return jsonb_build_object('id',c.id,'tier',c.tier,'requested_tier',c.requested_tier,'state',c.state,'updated_at',c.updated_at);
end $$;
revoke all on function kx_sport_id_private.owner_queue(integer,integer,text,text),kx_sport_id_private.owner_review(uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function kx_sport_id_private.owner_queue(integer,integer,text,text),kx_sport_id_private.owner_review(uuid,timestamptz,text,text) to authenticated;
create or replace function public.kx_sport_id_owner_queue_v1(p_limit integer,p_offset integer,p_filter text,p_query text) returns jsonb language sql stable security invoker set search_path='' as $$select kx_sport_id_private.owner_queue(p_limit,p_offset,p_filter,p_query)$$;
create or replace function public.kx_sport_id_owner_review_v1(p_card uuid,p_expected_updated_at timestamptz,p_decision text,p_reason text) returns jsonb language sql security invoker set search_path='' as $$select kx_sport_id_private.owner_review(p_card,p_expected_updated_at,p_decision,p_reason)$$;
revoke all on function public.kx_sport_id_owner_queue_v1(integer,integer,text,text),public.kx_sport_id_owner_review_v1(uuid,timestamptz,text,text) from public,anon,authenticated;
grant execute on function public.kx_sport_id_owner_queue_v1(integer,integer,text,text),public.kx_sport_id_owner_review_v1(uuid,timestamptz,text,text) to authenticated;
commit;
