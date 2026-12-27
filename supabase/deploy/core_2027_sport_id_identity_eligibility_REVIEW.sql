-- REVIEW: one natural-person card across sporting/management identities; spectator-only accounts cannot issue.
-- No change to age, photograph privacy, tier approval, historical issuance, or existing rows.
BEGIN;
DO $$ BEGIN
 IF (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_sport_id_private.request(uuid,text,text,text,text,text,boolean,boolean)')) IS DISTINCT FROM '346a06e1fc3cdd6e86cdd9d885898f88'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_sport_id_private.verify(uuid)')) IS DISTINCT FROM '681544bde130642374f99ce01f65d379'
 OR (SELECT md5(prosrc) FROM pg_proc WHERE oid=to_regprocedure('kx_sport_id_private.badges(uuid[],uuid)')) IS DISTINCT FROM '6759b1f106d762e379114d1d27559e87' THEN RAISE EXCEPTION 'SPORT_ID_IDENTITY_BASE_DRIFT'; END IF;
END $$;
CREATE FUNCTION kx_sport_id_private.has_sport_identity(p_account uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM public.miembros_club m JOIN public.clubes c ON c.id=m.club_id
   WHERE m.perfil_id=p_account AND m.activo AND c.activo AND m.rol::text IN ('direccion','coordinacion','secretaria','economia','monitor','comunicacion'))
 OR EXISTS(SELECT 1 FROM public.socios s JOIN public.clubes c ON c.id=s.club_id
   WHERE s.perfil_id=p_account AND c.activo AND s.estado='activo' AND s.kombax_acceso_estado='activo')
 OR EXISTS(SELECT 1 FROM public.tutores_socios t JOIN public.socios s ON s.id=t.socio_id AND s.club_id=t.club_id JOIN public.clubes c ON c.id=s.club_id
   WHERE t.tutor_perfil_id=p_account AND c.activo AND s.estado='activo' AND s.kombax_acceso_estado='activo')
 OR EXISTS(SELECT 1 FROM public.perfiles_kombax_directos p WHERE p.perfil_id=p_account AND p.tipo IN ('competidor','profesional','media','federacion','marca','organizacion','club','miembro','familia') AND p.estado IN ('activo','borrador') AND p.moderacion_estado='normal')
 OR EXISTS(SELECT 1 FROM public.kombax_perfil_gestores g JOIN public.perfiles_kombax_directos p ON p.id=g.perfil_directo_id
   WHERE g.perfil_id=p_account AND g.estado='activo' AND p.tipo IN ('competidor','profesional','media','federacion','marca','organizacion','club','miembro','familia') AND p.estado='activo' AND p.moderacion_estado='normal');
$$;
REVOKE ALL ON FUNCTION kx_sport_id_private.has_sport_identity(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.kx_sport_id_eligibility_v1() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); reason text;
BEGIN
 IF NOT kx_sport_id_private.eligible_account(u) THEN reason:='auth';
 ELSIF NOT EXISTS(SELECT 1 FROM public.kombax_account_private_r117 b WHERE b.perfil_id=u AND b.fecha_nacimiento<=(current_date-interval '16 years')::date) THEN reason:='age';
 ELSIF NOT kx_sport_id_private.has_sport_identity(u) THEN reason:='identity';
 ELSIF NOT EXISTS(SELECT 1 FROM public.perfiles p WHERE p.id=u AND nullif(trim(concat_ws(' ',p.nombre,p.apellidos)),'') IS NOT NULL) THEN reason:='name';
 END IF;
 RETURN jsonb_build_object('can_request',reason IS NULL,'reason',reason,'profiles',CASE WHEN reason IS NULL THEN coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'tipo',p.tipo,'nombre_publico',p.nombre_publico,'estado',p.estado,'verificacion_estado',p.verificacion_estado) ORDER BY p.id) FROM public.perfiles_kombax_directos p WHERE p.perfil_id=u AND p.tipo IN ('competidor','profesional','media') AND p.estado='activo' AND p.moderacion_estado='normal'),'[]'::jsonb) ELSE '[]'::jsonb END);
END $$;
REVOKE ALL ON FUNCTION public.kx_sport_id_eligibility_v1() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_sport_id_eligibility_v1() TO authenticated;

create or replace function kx_sport_id_private.request(p_profile uuid,p_role text,p_tier text,p_discipline text,p_club text,p_federation text,p_share_name boolean,p_show_badge boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); n text; p public.perfiles_kombax_directos%rowtype; c kx_sport_id_private.cards%rowtype; d text:=left(trim(coalesce(p_discipline,'')),80); cl text:=left(trim(coalesce(p_club,'')),100); f text:=left(trim(coalesce(p_federation,'')),100); same_scope boolean:=false; approved text:='sport'; adult boolean:=false;
begin
 perform 1 from auth.users where id=u and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'AUTH_REQUIRED'; end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento <= (current_date-interval '16 years')::date) then raise exception 'SPORT_ID_ADULT_REQUIRED'; end if;
 if not kx_sport_id_private.has_sport_identity(u) then raise exception 'SPORT_ID_IDENTITY_REQUIRED'; end if;
 select exists(select 1 from public.kombax_account_private_r117 where perfil_id=u and fecha_nacimiento <= (current_date-interval '18 years')::date) into adult;
 p_share_name:=adult and coalesce(p_share_name,false); p_show_badge:=adult and coalesce(p_show_badge,false);
 if p_tier is null or p_tier not in ('sport','advanced','pro') or p_role is null then raise exception 'SPORT_ID_INVALID'; end if;
 if p_profile is null then
   if p_role not in ('member','athlete','competitor','coach','referee','trainer','manager','professional','media') or p_tier<>'sport' then raise exception 'SPORT_ID_PROFILE_REQUIRED'; end if;
   -- A level-one role is self-declared; it grants no club or professional permissions.
   p_show_badge:=false;
   select trim(concat_ws(' ',nombre,apellidos)) into n from public.perfiles where id=u;
 else
   select * into p from public.perfiles_kombax_directos where id=p_profile and perfil_id=u and estado='activo' and moderacion_estado='normal' and tipo in ('competidor','profesional','media');
   if not found then raise exception 'SPORT_ID_PROFILE_REQUIRED'; end if;
   if not ((p.tipo='competidor' and p_role='competitor') or (p.tipo='profesional' and p_role in ('coach','referee','trainer','manager','professional')) or (p.tipo='media' and p_role='media')) then raise exception 'SPORT_ID_ROLE_INVALID'; end if;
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
 if not kx_sport_id_private.eligible_account(c.account_id) or not kx_sport_id_private.has_sport_identity(c.account_id) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.state<>'active' or c.expires_at<=now() then return jsonb_build_object('valid',false,'state',case when c.state='revoked' then 'revoked' else 'expired' end); end if;
 if not exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '16 years')::date) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.profile_id is not null and not exists(select 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=c.account_id and estado='activo' and moderacion_estado='normal' and tipo in ('competidor','profesional','media') and (c.tier='sport' or verificacion_estado='verificado')) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.profile_id is null and (c.tier<>'sport' or c.role not in ('member','athlete','competitor','coach','referee','trainer','manager','professional','media') or (not c.self_declared and c.role not in ('member','athlete'))) then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 if c.role='athlete' and not c.self_declared and not exists(select 1 from public.socios where perfil_id=c.account_id and estado='activo') then return jsonb_build_object('valid',false,'state','unavailable'); end if;
 return jsonb_build_object('valid',true,'state','active','number',upper(left(replace(c.id::text,'-',''),16)),'tier',c.tier,'role',c.role,'name',case when c.share_name and exists(select 1 from public.kombax_account_private_r117 where perfil_id=c.account_id and fecha_nacimiento <= (current_date-interval '18 years')::date) then c.name else null end,'expires_at',c.expires_at);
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
   and kx_sport_id_private.eligible_account(c.account_id) and kx_sport_id_private.has_sport_identity(c.account_id) and p.tipo in ('competidor','profesional','media') and c.show_badge and c.state='active' and c.expires_at>now() and p.publico and p.estado='activo' and p.moderacion_estado='normal'
   and (c.tier='sport' or p.verificacion_estado='verificado')
   and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=c.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
  union
  select a.id lookup_id,c.tier,c.role
  from kx_sport_id_private.cards c join public.kx_sport_athletes_r280 a on a.competitor_id=c.profile_id and a.account_id=c.account_id
  join public.perfiles_kombax_directos p on p.id=c.profile_id and p.perfil_id=c.account_id
  where a.id=p_athlete and a.visible and kx_sport_id_private.eligible_account(c.account_id) and kx_sport_id_private.has_sport_identity(c.account_id) and p.tipo in ('competidor','profesional','media') and c.show_badge and c.state='active' and c.expires_at>now() and p.publico and p.estado='activo' and p.moderacion_estado='normal'
   and (c.tier='sport' or p.verificacion_estado='verificado')
   and exists(select 1 from public.kombax_account_private_r117 b where b.perfil_id=c.account_id and b.fecha_nacimiento<=(current_date-interval '18 years')::date)
 ) q
$$;
COMMIT;
