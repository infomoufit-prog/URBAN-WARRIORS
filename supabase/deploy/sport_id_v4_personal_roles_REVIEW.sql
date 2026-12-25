-- REVIEW: level one on the eligible natural-person account, independent of club membership.
-- No new role grants, public data, or higher tier bypass. Existing club-issued IDs
-- retain the old membership check. A self-edit rotates the token and ends delegated printing.
begin;
do $$begin
 if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='request') is distinct from 'ce9cc3a1d2c06ce8f35f8190518a863b' then raise exception 'SPORT_ID_SOURCE_DRIFT:request'; end if;
 if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='verify') is distinct from '009b48a269dd76788c3ebc656286014b' then raise exception 'SPORT_ID_SOURCE_DRIFT:verify'; end if;
 if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='kx_sport_id_private' and p.proname='club_print_check') is distinct from '920bdfe645dc2070eb262ea02be4d2fd' then raise exception 'SPORT_ID_SOURCE_DRIFT:club_print_check'; end if;
end$$;
alter table kx_sport_id_private.cards add column self_declared boolean not null default false;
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
   if p_role not in ('member','athlete','competitor','coach','referee','trainer','manager','professional','media') or p_tier<>'sport' then raise exception 'SPORT_ID_PROFILE_REQUIRED'; end if;
   -- A level-one role is self-declared; it grants no club or professional permissions.
   p_show_badge:=false;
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
   same_scope:=(p_profile is not null or c.self_declared or p_role<>'athlete') and c.profile_id is not distinct from p_profile and c.role=p_role and c.requested_tier=p_tier and c.name=n and c.discipline=d and c.club=cl and c.federation=f and c.share_name=coalesce(p_share_name,false) and c.show_badge=coalesce(p_show_badge,false);
   if same_scope and c.expires_at>now() then return (to_jsonb(c)-'account_id') || jsonb_build_object('can_share_public',adult); end if;
   if same_scope and c.tier<>'sport' and c.expires_at<=now() then approved:='sport'; end if;
   update kx_sport_id_private.cards set token=gen_random_uuid(),self_declared=(p_profile is null),profile_id=p_profile,name=n,role=p_role,discipline=d,club=cl,federation=f,tier=approved,requested_tier=p_tier,share_name=coalesce(p_share_name,false),show_badge=coalesce(p_show_badge,false),issued_at=now(),expires_at=now()+interval '1 year',updated_at=now() where account_id=u returning * into c;
 else
   insert into kx_sport_id_private.cards(account_id,profile_id,name,role,discipline,club,federation,requested_tier,share_name,show_badge,self_declared) values(u,p_profile,n,p_role,d,cl,f,p_tier,coalesce(p_share_name,false),coalesce(p_show_badge,false),p_profile is null) returning * into c;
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
 if c.profile_id is null and (c.tier<>'sport' or c.role not in ('member','athlete','competitor','coach','referee','trainer','manager','professional','media') or (not c.self_declared and c.role not in ('member','athlete'))) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.role='athlete' and not c.self_declared and not exists(select 1 from public.socios where perfil_id=c.account_id and estado='activo') then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 return jsonb_build_object('valid',true,'state','active','number',upper(left(replace(c.id::text,'-',''),16)),'tier',c.tier,'role',c.role,'name',case when c.share_name and exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '18 years')::date) then c.name else null end,'expires_at',c.expires_at);
end $$;
create or replace function kx_sport_id_private.club_print_check(p_club uuid,p_socio uuid,p_card uuid,p_token uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select kx_sport_id_private.club_authorized(p_club) and exists(
 select 1 from kx_sport_id_private.club_issuances i
 join kx_sport_id_private.cards c on c.id=i.card_id and c.account_id=i.account_id
 join public.socios s on s.id=i.socio_id and s.club_id=i.club_id and s.perfil_id=i.account_id
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id and s.fecha_nacimiento=a.fecha_nacimiento
 where i.club_id=p_club and i.socio_id=p_socio and i.card_id=p_card and c.token=p_token
 and i.actor_id=auth.uid() and c.state='active' and c.expires_at>now() and c.role='athlete' and c.tier='sport' and not c.self_declared
 and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and a.fecha_nacimiento<=(current_date-interval '16 years')::date and kx_sport_id_private.eligible_account(c.account_id)
 and not exists(select 1 from public.tutores_socios t where t.socio_id=s.id and t.club_id=s.club_id and t.tutor_perfil_id=s.perfil_id))
$$;
-- CREATE OR REPLACE preserves the grants; assert security and table isolation.
do $$begin
 if has_table_privilege('anon','kx_sport_id_private.cards','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','kx_sport_id_private.cards','SELECT,INSERT,UPDATE,DELETE') then raise exception 'SPORT_ID_TABLE_GRANTS'; end if;
 if has_function_privilege('anon','kx_sport_id_private.request(uuid,text,text,text,text,text,boolean,boolean)','EXECUTE') then raise exception 'SPORT_ID_REQUEST_GRANTS'; end if;
end$$;
commit;
