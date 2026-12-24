-- REVIEW only; exact 20206 live source verified by prosrc hash, no data change.
-- Prevent stale JWT, deleted/banned/anonymous/unconfirmed accounts from issuing,
-- verifying or advertising a physical community credential. Owner may still revoke
-- historical cards. No automatic changes to cards, roles, publication or grants.
begin;
do $$begin
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='mine') is distinct from 'a36ffdd134f32b31a506aa1a0f082f01' then raise exception 'SPORT_ID_SOURCE_DRIFT:mine'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='request') is distinct from '172432ad8c9712bd6414a276d3a94139' then raise exception 'SPORT_ID_SOURCE_DRIFT:request'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='verify') is distinct from '5905fa43a40a853be9bf522d561935d6' then raise exception 'SPORT_ID_SOURCE_DRIFT:verify'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='review') is distinct from 'b58851e3427b7e8eb10fd48057ddf53d' then raise exception 'SPORT_ID_SOURCE_DRIFT:review'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='owner_queue') is distinct from '9a835f42c49ac4738023a3f312565730' then raise exception 'SPORT_ID_SOURCE_DRIFT:owner_queue'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='owner_review') is distinct from 'df24bb4c31c35c66a906e3458fd923b2' then raise exception 'SPORT_ID_SOURCE_DRIFT:owner_review'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='club_authorized') is distinct from 'd837aff72d148542c3b1c638eda3fc5a' then raise exception 'SPORT_ID_SOURCE_DRIFT:club_authorized'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='club_eligible') is distinct from 'fb74f4c9712e9a82648a08e9225369fc' then raise exception 'SPORT_ID_SOURCE_DRIFT:club_eligible'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='club_issue') is distinct from '4b3b8d3ca3491554ab3bfae69a44b380' then raise exception 'SPORT_ID_SOURCE_DRIFT:club_issue'; end if;
 if (select md5(trim(prosrc)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='badges') is distinct from '86da9693fbc65626f7810a8cd3afd688' then raise exception 'SPORT_ID_SOURCE_DRIFT:badges'; end if;
end$$;
create function kx_sport_id_private.eligible_account(p_account uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from auth.users u where u.id=p_account and u.deleted_at is null
 and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
 and coalesce(u.banned_until,'-infinity')<=now())
$$;
revoke all on function kx_sport_id_private.eligible_account(uuid) from public,anon,authenticated;
create or replace function kx_sport_id_private.mine() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 if not kx_sport_id_private.eligible_account(auth.uid()) then raise exception 'AUTH_REQUIRED'; end if;
 select * into c from kx_sport_id_private.cards where account_id=auth.uid();
 if not found then return null; end if;
 return (to_jsonb(c)-'account_id') || jsonb_build_object('can_share_public',exists(select 1 from public.kombax_account_private_r117 where perfil_id=auth.uid() and fecha_nacimiento <= (current_date-interval '18 years')::date));
end $$;
create or replace function kx_sport_id_private.request(p_profile uuid,p_role text,p_tier text,p_discipline text,p_club text,p_federation text,p_share_name boolean,p_show_badge boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n text; p public.perfiles_kombax_directos%rowtype; c kx_sport_id_private.cards%rowtype; d text:=left(trim(coalesce(p_discipline,'')),80); cl text:=left(trim(coalesce(p_club,'')),100); f text:=left(trim(coalesce(p_federation,'')),100); same_scope boolean:=false; approved text:='sport'; adult boolean:=false;
begin
 perform 1 from auth.users where id=u and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'AUTH_REQUIRED'; end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento <= (current_date-interval '16 years')::date) then raise exception 'SPORT_ID_ADULT_REQUIRED'; end if;
 select exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento <= (current_date-interval '18 years')::date) into adult;
 p_share_name:=adult and coalesce(p_share_name,false); p_show_badge:=adult and coalesce(p_show_badge,false);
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
   if same_scope and c.expires_at>now() then return (to_jsonb(c)-'account_id') || jsonb_build_object('can_share_public',adult); end if;
   if same_scope and c.tier<>'sport' and c.expires_at<=now() then approved:='sport'; end if;
   update kx_sport_id_private.cards set token=gen_random_uuid(),profile_id=p_profile,name=n,role=p_role,discipline=d,club=cl,federation=f,tier=approved,requested_tier=p_tier,share_name=coalesce(p_share_name,false),show_badge=coalesce(p_show_badge,false),issued_at=now(),expires_at=now()+interval '1 year',updated_at=now() where account_id=u returning * into c;
 else
   insert into kx_sport_id_private.cards(account_id,profile_id,name,role,discipline,club,federation,requested_tier,share_name,show_badge) values(u,p_profile,n,p_role,d,cl,f,p_tier,coalesce(p_share_name,false),coalesce(p_show_badge,false)) returning * into c;
 end if;
 return (to_jsonb(c)-'account_id') || jsonb_build_object('can_share_public',adult);
end $$;
create or replace function kx_sport_id_private.verify(p_token uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 select * into c from kx_sport_id_private.cards where token=p_token;
 if not found then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if not kx_sport_id_private.eligible_account(c.account_id) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.state<>'active' or c.expires_at<=now() then return jsonb_build_object('valid',false,'state',case when c.state='revoked' then 'revoked' else 'expired' end); end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '16 years')::date) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.profile_id is not null and not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and (c.tier='sport' or verificacion_estado='verificado')) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.profile_id is null and c.role not in ('member','athlete') then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.role='athlete' and not exists(select 1 from public.socios where perfil_id=c.account_id and estado='activo') then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 return jsonb_build_object('valid',true,'state','active','number',upper(left(replace(c.id::text,'-',''),16)),'tier',c.tier,'role',c.role,'name',case when c.share_name and exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '18 years')::date) then c.name else null end,'expires_at',c.expires_at);
end $$;
create or replace function kx_sport_id_private.review(p_account uuid,p_decision text,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'SPORT_ID_REVIEW_DENIED'; end if;
 if p_decision is null or p_decision not in ('sport','advanced','pro','revoked') or length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'SPORT_ID_INVALID'; end if;
 select * into c from kx_sport_id_private.cards where account_id=p_account for update;
 if not found or c.state<>'active' or c.expires_at<=now() then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if p_decision in ('advanced','pro') and (not kx_sport_id_private.eligible_account(c.account_id) or not exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '16 years')::date) or c.requested_tier<>p_decision or not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and verificacion_estado='verificado' and tipo in ('competidor','profesional'))) then raise exception 'SPORT_ID_REVIEW_DENIED'; end if;
 update kx_sport_id_private.cards set state=case when p_decision='revoked' then 'revoked' else 'active' end,tier=case when p_decision='revoked' then tier else p_decision end,requested_tier=case when p_decision='revoked' then requested_tier else p_decision end,token=gen_random_uuid(),updated_at=now() where account_id=p_account returning * into c;
 insert into kx_sport_id_private.reviews(card_id,decision,reason,reviewed_by) values(c.id,p_decision,trim(p_reason),auth.uid());
 return jsonb_build_object('id',c.id,'tier',c.tier,'state',c.state);
end $$;
create or replace function kx_sport_id_private.owner_queue(p_limit integer,p_offset integer,p_filter text,p_query text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb; state_filter text:=split_part(coalesce(p_filter,'pending'),':',1); level_filter text:=split_part(coalesce(p_filter,'pending'),':',2);
begin
 if not kx_sport_id_private.eligible_account(auth.uid()) or not public.app_kombax_es_platform_admin_v055() or not exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then raise exception 'PLATFORM_ADMIN_REQUIRED'; end if;
 if state_filter not in ('pending','active','revoked','all') or level_filter not in ('','sport','advanced','pro') or coalesce(p_filter,'pending') ~ ':[^:]*:' then raise exception 'SPORT_ID_INVALID'; end if;
 select jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(q) order by q.updated_at desc,q.id),'[]'::jsonb)) into result from (
 select c.id,c.name,c.role,c.tier,c.requested_tier,c.state,c.discipline,c.club,c.federation,c.issued_at,c.expires_at,c.updated_at,
 (p.verificacion_estado='verificado' and p.estado='activo' and p.moderacion_estado='normal') as profile_verified,
 coalesce((select jsonb_agg(to_jsonb(r)) from (select decision,reason,reviewed_at from kx_sport_id_private.reviews where card_id=c.id order by reviewed_at desc limit 5) r),'[]'::jsonb) as reviews
 from kx_sport_id_private.cards c left join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
 where (state_filter='all' or (state_filter='active' and c.state='active' and c.expires_at>now()) or (state_filter='revoked' and c.state='revoked') or (state_filter='pending' and c.state='active' and c.expires_at>now() and c.tier<>c.requested_tier))
 and (level_filter='' or (case when state_filter='pending' then c.requested_tier else c.tier end)=level_filter)
 and (trim(coalesce(p_query,''))='' or strpos(lower(c.name),lower(left(trim(p_query),100)))>0 or strpos(lower(c.id::text),lower(left(trim(p_query),100)))>0)
 order by c.updated_at desc,c.id limit least(100,greatest(1,coalesce(p_limit,30))) offset greatest(0,coalesce(p_offset,0))
 ) q;
 return result;
end $$;
create or replace function kx_sport_id_private.owner_review(p_card uuid,p_expected_updated_at timestamptz,p_decision text,p_reason text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 if not kx_sport_id_private.eligible_account(auth.uid()) or not public.app_kombax_es_platform_admin_v055() or not exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner') then raise exception 'PLATFORM_ADMIN_REQUIRED'; end if;
 if p_decision is null or p_decision not in ('approve','reject','downgrade','revoke') or length(trim(coalesce(p_reason,''))) not between 5 and 500 then raise exception 'SPORT_ID_INVALID'; end if;
 select * into c from kx_sport_id_private.cards where id=p_card for update;
 if not found or c.state<>'active' then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if c.account_id=auth.uid() then raise exception 'SPORT_ID_SELF_REVIEW_DENIED'; end if;
 if c.updated_at is distinct from p_expected_updated_at then raise exception 'SPORT_ID_STALE_REVIEW'; end if;
 if p_decision in ('approve','reject') and (c.expires_at<=now() or c.tier=c.requested_tier) then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if p_decision='approve' and (not kx_sport_id_private.eligible_account(c.account_id) or c.requested_tier not in ('advanced','pro') or not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and verificacion_estado='verificado' and tipo in ('competidor','profesional')) or not exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '16 years')::date)) then raise exception 'SPORT_ID_VERIFICATION_REQUIRED'; end if;
 update kx_sport_id_private.cards set
 tier=case when p_decision='approve' then requested_tier when p_decision='downgrade' then 'sport' else tier end,
 requested_tier=case when p_decision='downgrade' then 'sport' when p_decision='reject' then tier else requested_tier end,
 state=case when p_decision='revoke' then 'revoked' else state end,
 token=case when p_decision='reject' then token else gen_random_uuid() end,updated_at=clock_timestamp()
 where id=p_card returning * into c;
 insert into kx_sport_id_private.reviews(card_id,decision,reason,reviewed_by) values(c.id,p_decision,trim(p_reason),auth.uid());
 return jsonb_build_object('id',c.id,'tier',c.tier,'requested_tier',c.requested_tier,'state',c.state,'updated_at',c.updated_at);
end $$;
create or replace function kx_sport_id_private.club_authorized(p_club uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
   select 1 from public.clubes c join public.miembros_club m on m.club_id=c.id
   join auth.users au on au.id=m.perfil_id
   where c.id=p_club and c.activo and m.perfil_id=auth.uid() and m.activo
   and (m.rol='direccion' or coalesce(m.coordinacion,false))
   and kx_sport_id_private.eligible_account(au.id)
 );
$$;
create or replace function kx_sport_id_private.club_eligible(p_club uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare items jsonb;
begin
 if not kx_sport_id_private.club_authorized(p_club) then raise exception 'SPORT_ID_CLUB_DENIED'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('socio_id',s.id,'name',left(trim(concat_ws(' ',s.nombre,s.apellidos)),150),'state','eligible') order by s.nombre,s.apellidos,s.id),'[]'::jsonb)
 into items from public.socios s
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id and s.fecha_nacimiento=a.fecha_nacimiento
 join auth.users u on u.id=s.perfil_id
 where s.club_id=p_club and s.estado='activo'
 and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and a.fecha_nacimiento <= (current_date-interval '16 years')::date
 and kx_sport_id_private.eligible_account(u.id)
 and not exists(select 1 from kx_sport_id_private.cards c where c.account_id=s.perfil_id)
 and not exists(select 1 from public.tutores_socios t where t.socio_id=s.id and t.club_id=s.club_id and t.tutor_perfil_id=s.perfil_id)
 and length(trim(concat_ws(' ',s.nombre,s.apellidos)))>0;
 return jsonb_build_object('items',items);
end $$;
create or replace function kx_sport_id_private.club_issue(p_club uuid,p_socio uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); s public.socios%rowtype; a uuid; n text; cl text; dob date; c kx_sport_id_private.cards%rowtype;
begin
 if not kx_sport_id_private.club_authorized(p_club) then raise exception 'SPORT_ID_CLUB_DENIED'; end if;
 -- Lock membership and club authorization rows against concurrent disable/revocation.
 perform 1 from auth.users where id=actor and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'SPORT_ID_CLUB_DENIED'; end if;
 perform 1 from public.clubes where id=p_club and activo for share;
 if not found then raise exception 'SPORT_ID_CLUB_DENIED'; end if;
 perform 1 from public.miembros_club where club_id=p_club and perfil_id=actor and activo and (rol='direccion' or coalesce(coordinacion,false)) for share;
 if not found then raise exception 'SPORT_ID_CLUB_DENIED'; end if;
 select * into s from public.socios where id=p_socio and club_id=p_club and estado='activo'
 and kombax_acceso_estado='activo' and kombax_acceso_modo='alumno' for share;
 if not found or s.perfil_id is null or s.fecha_nacimiento is null then raise exception 'SPORT_ID_STUDENT_INELIGIBLE'; end if;
 a:=s.perfil_id;
 -- Same lock namespace as self-request; one card per account.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(a::text,0));
 select fecha_nacimiento into dob from public.kombax_account_private_r117 where perfil_id=a for share;
 if dob is distinct from s.fecha_nacimiento or dob > (current_date-interval '16 years')::date then raise exception 'SPORT_ID_STUDENT_INELIGIBLE'; end if;
 perform 1 from auth.users where id=a and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found or exists(select 1 from public.tutores_socios where socio_id=s.id and club_id=s.club_id and tutor_perfil_id=a) then raise exception 'SPORT_ID_STUDENT_INELIGIBLE'; end if;
 if exists(select 1 from kx_sport_id_private.cards where account_id=a) then raise exception 'SPORT_ID_ALREADY_EXISTS'; end if;
 n:=left(trim(concat_ws(' ',s.nombre,s.apellidos)),150);
 select left(nombre,100) into cl from public.clubes where id=p_club;
 if n is null or length(n)=0 then raise exception 'SPORT_ID_NAME_REQUIRED'; end if;
 insert into kx_sport_id_private.cards(account_id,name,role,club,share_name,show_badge)
 values(a,n,'athlete',coalesce(cl,''),false,false) returning * into c;
 insert into kx_sport_id_private.club_issuances(card_id,account_id,actor_id,club_id,socio_id,operation)
 values(c.id,a,actor,p_club,p_socio,'issue_sport');
 return (to_jsonb(c)-'account_id') || jsonb_build_object('can_share_public',dob <= (current_date-interval '18 years')::date);
end $$;
create or replace function kx_sport_id_private.badges(p_social uuid[],p_athlete uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(q.lookup_id::text,jsonb_build_object('tier',q.tier,'role',q.role)),'{}'::jsonb)
 from (
  select s.id lookup_id,c.tier,c.role
  from kx_sport_id_private.cards c
  join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
  join public.kombax_social_perfiles s on s.perfil_directo_id=p.id and s.sujeto_tipo='perfil_directo'
  where s.id=any(coalesce(p_social[1:60],array[]::uuid[])) and s.visible and s.estado='activo'
   and kx_sport_id_private.eligible_account(c.account_id) and c.show_badge and c.state='active' and c.expires_at>now() and p.publico and p.estado='activo' and p.moderacion_estado='normal'
   and (c.tier='sport' or p.verificacion_estado='verificado')
   and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=c.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
  union
  select a.id lookup_id,c.tier,c.role
  from kx_sport_id_private.cards c join public.kx_sport_athletes_r280 a on a.competitor_id=c.profile_id and a.account_id=c.account_id
  join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
  where a.id=p_athlete and a.visible and kx_sport_id_private.eligible_account(c.account_id) and c.show_badge and c.state='active' and c.expires_at>now() and p.publico and p.estado='activo' and p.moderacion_estado='normal'
   and (c.tier='sport' or p.verificacion_estado='verificado')
   and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=c.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
 ) q
$$;
-- A club may print the credential it just issued only while its management
-- authorization and the exact student-account link are still valid. No card data
-- are returned through this boolean check; the public QR verifier remains separate.
create function kx_sport_id_private.club_print_check(p_club uuid,p_socio uuid,p_card uuid,p_token uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select kx_sport_id_private.club_authorized(p_club) and exists(
 select 1 from kx_sport_id_private.club_issuances i
 join kx_sport_id_private.cards c on c.id=i.card_id and c.account_id=i.account_id
 join public.socios s on s.id=i.socio_id and s.club_id=i.club_id and s.perfil_id=i.account_id
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id and s.fecha_nacimiento=a.fecha_nacimiento
 where i.club_id=p_club and i.socio_id=p_socio and i.card_id=p_card and c.token=p_token
 and i.actor_id=auth.uid() and c.state='active' and c.expires_at>now() and c.role='athlete' and c.tier='sport'
 and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and a.fecha_nacimiento<=(current_date-interval '16 years')::date and kx_sport_id_private.eligible_account(c.account_id)
 and not exists(select 1 from public.tutores_socios t where t.socio_id=s.id and t.club_id=s.club_id and t.tutor_perfil_id=s.perfil_id))
$$;
revoke all on function kx_sport_id_private.club_print_check(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function kx_sport_id_private.club_print_check(uuid,uuid,uuid,uuid) to authenticated;
create function public.kx_sport_id_club_print_check_v1(p_club uuid,p_socio uuid,p_card uuid,p_token uuid) returns boolean
language sql stable security invoker set search_path='' as $$select kx_sport_id_private.club_print_check(p_club,p_socio,p_card,p_token)$$;
revoke all on function public.kx_sport_id_club_print_check_v1(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.kx_sport_id_club_print_check_v1(uuid,uuid,uuid,uuid) to authenticated;
commit;
