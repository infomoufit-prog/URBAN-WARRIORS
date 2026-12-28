-- Fix editing an existing private sports draft after verified linkage; only explicit, eligible public publication.
-- Guard exact deployed source; does not create/change grants, identity, age checks or public records.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_club_fighter_prepare_v1(uuid,uuid,text)'::regprocedure) is distinct from '9feb98fd6e875c0eebcd4890a330ebba'
 or (select md5(prosrc) from pg_proc where oid='public.kx_club_fighter_roster_v1(uuid,text)'::regprocedure) is distinct from '601cff676226636d118cc126aeae6443'
 or (select md5(prosrc) from pg_proc where oid='public.kx_club_fighter_manager_grant_v1(uuid,uuid)'::regprocedure) is distinct from '585bc93cfe299a07d00d000ecce791d4'
 then raise exception 'CLUB_FIGHTER_DRAFT_LINK_SOURCE_DRIFT';end if;
end$$;
create or replace function public.kx_club_fighter_roster_v1(p_club uuid,p_query text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
 select s.id, trim(concat_ws(' ',s.nombre,s.apellidos)) display_name,
 case when s.fecha_nacimiento > (current_date-interval '18 years')::date or a.fecha_nacimiento > (current_date-interval '18 years')::date then 'minor'
 when s.perfil_id is null or s.kombax_acceso_estado is distinct from 'activo' or s.kombax_acceso_modo is distinct from 'alumno' then 'link_required'
 when a.fecha_nacimiento is null then 'age_required'
 when d.id is null then 'competitor_required' else 'eligible' end eligibility,
 (kx_club_fighter_private.active_holder(p_club,s.id,s.perfil_id)
   and (select count(*) from public.perfiles_kombax_directos dp where dp.perfil_id=s.perfil_id and dp.tipo='competidor' and dp.estado='activo')=1
   and exists(select 1 from public.perfiles_kombax_directos dp where dp.id=d.id and dp.publico and dp.moderacion_estado='normal' and dp.verificacion_estado='verificado' and dp.fecha_nacimiento_verificada<=(current_date-interval '18 years')::date)) publication_ready,
 coalesce(q.status,p.status,'none') status,
 q.id draft_id,q.proposed_name,q.revision,
 coalesce(q.status='requested' and p.id is null
   and ((q.target_account is null and s.perfil_id is null) or ((q.target_account is null or q.target_account=s.perfil_id) and s.perfil_id is not null and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
     and (select count(*) from public.socios ss where ss.club_id=p_club and ss.perfil_id=s.perfil_id)=1
     and exists(select 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=s.perfil_id and m.activo and m.rol='alumno')))
   and not exists(select 1 from kx_club_fighter_private.drafts other join public.socios ss on ss.id=other.socio_id and ss.club_id=other.club_id where other.club_id=p_club and other.socio_id<>s.id and other.status in ('requested','accepted') and s.perfil_id is not null and (other.target_account=s.perfil_id or ss.perfil_id=s.perfil_id))
   and not coalesce(s.fecha_nacimiento > (current_date-interval '18 years')::date,false) and not coalesce(a.fecha_nacimiento > (current_date-interval '18 years')::date,false),false) can_edit,
 (q.id is null or (q.status='withdrawn' and (q.target_account is null or q.target_account is not distinct from s.perfil_id))) and p.id is null and not exists(select 1 from kx_club_fighter_private.drafts other join public.socios ss on ss.id=other.socio_id and ss.club_id=other.club_id where other.club_id=p_club and other.socio_id<>s.id and other.status in ('requested','accepted') and s.perfil_id is not null and (other.target_account=s.perfil_id or ss.perfil_id=s.perfil_id)) and not coalesce(s.fecha_nacimiento > (current_date-interval '18 years')::date,false) and not coalesce(a.fecha_nacimiento > (current_date-interval '18 years')::date,false) can_propose
 from public.socios s left join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id
 left join lateral (select dd.id from public.perfiles_kombax_directos dd where dd.perfil_id=s.perfil_id and dd.tipo='competidor' and dd.estado='activo' order by dd.id limit 1) d on true
 left join public.kx_sport_card_proposals_r287 p on p.org_kind='club' and p.org_id=p_club and p.competitor_id=d.id
 left join kx_club_fighter_private.drafts q on q.club_id=p_club and q.socio_id=s.id
 where s.club_id=p_club and s.estado='activo' and strpos(lower(concat_ws(' ',s.nombre,s.apellidos)),lower(left(btrim(coalesce(p_query,'')),80)))>0
 order by s.apellidos,s.nombre,s.id limit 100) r);
end$$;
create or replace function public.kx_club_fighter_prepare_v1(p_club uuid,p_socio uuid,p_name text default null) returns uuid language plpgsql security definer set search_path='' as $$
declare s public.socios; q kx_club_fighter_private.drafts; v_id uuid; v_name text:=nullif(btrim(p_name),'');
begin
 if not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED'; end if;
 select * into s from public.socios where id=p_socio and club_id=p_club and estado='activo' for update;
 if not found or s.fecha_nacimiento>(current_date-interval '18 years')::date or exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=s.perfil_id and a.fecha_nacimiento>(current_date-interval '18 years')::date) then raise exception 'NOT_AUTHORIZED';end if;
 if v_name is not null and (length(v_name)>100 or v_name ~ '[[:cntrl:]]') then raise exception 'INVALID_NAME';end if;
 if s.perfil_id is not null then
 perform pg_advisory_xact_lock(hashtextextended(p_club::text || ':' || s.perfil_id::text,0));
 if exists(select 1 from kx_club_fighter_private.drafts other join public.socios ss on ss.id=other.socio_id and ss.club_id=other.club_id where other.club_id=p_club and other.socio_id<>s.id and other.status in ('requested','accepted') and (other.target_account=s.perfil_id or ss.perfil_id=s.perfil_id)) then raise exception 'DUPLICATE_ACCOUNT_DRAFT';end if;
 end if;
 if exists(select 1 from public.kx_sport_card_proposals_r287 p join public.perfiles_kombax_directos d on d.id=p.competitor_id where p.org_kind='club' and p.org_id=p_club and d.perfil_id=s.perfil_id) then raise exception 'PROPOSAL_ALREADY_EXISTS';end if;
 select * into q from kx_club_fighter_private.drafts where club_id=p_club and socio_id=p_socio for update;
 if found and q.target_account is not null and q.target_account is distinct from s.perfil_id then raise exception 'DRAFT_LINK_CHANGED';end if;
 if found and q.status='requested' then
 -- A roster-only draft belongs to this exact ficha, not to an arbitrary future account.
 -- Bind it only after the canonical alumno linkage has actually been completed.
 if q.target_account is not null or s.perfil_id is not null then
   if (q.target_account is not null and q.target_account is distinct from s.perfil_id) or s.perfil_id is null or s.kombax_acceso_estado is distinct from 'activo' or s.kombax_acceso_modo is distinct from 'alumno'
      or (select count(*) from public.socios ss where ss.club_id=p_club and ss.perfil_id=s.perfil_id)<>1 then raise exception 'DRAFT_LINK_CHANGED';end if;
   perform 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=s.perfil_id and m.activo and m.rol='alumno' for share;
   if not found then raise exception 'DRAFT_LINK_CHANGED';end if;
 end if;
 update kx_club_fighter_private.drafts set proposed_name=v_name,target_account=s.perfil_id,revision=revision+1
 where id=q.id and (proposed_name is distinct from v_name or target_account is distinct from s.perfil_id);
 return q.id;
 end if;
 if found and q.status<>'withdrawn' then raise exception 'PROPOSAL_ALREADY_EXISTS';end if;
 insert into kx_club_fighter_private.drafts(club_id,socio_id,proposer,target_account,proposed_name) values(p_club,p_socio,auth.uid(),s.perfil_id,v_name)
 on conflict(club_id,socio_id) do update set proposer=excluded.proposer,target_account=excluded.target_account,proposed_name=excluded.proposed_name,revision=kx_club_fighter_private.drafts.revision+1,status='requested',created_at=now(),resolved_at=null
 where kx_club_fighter_private.drafts.status='withdrawn' returning id into v_id;
 if v_id is null then raise exception 'PROPOSAL_ALREADY_EXISTS';end if;return v_id;
end$$;
create or replace function public.kx_club_fighter_manager_grant_v1(p_club uuid,p_socio uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare g kx_club_fighter_private.publication_grants; s public.socios; d public.perfiles_kombax_directos; a public.kx_sport_athletes_r280;
begin
 if not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 select * into s from public.socios where id=p_socio and club_id=p_club;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 select * into g from kx_club_fighter_private.publication_grants where club_id=p_club and socio_id=p_socio and account_id=s.perfil_id and revoked_at is null;
 select * into d from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo' and publico and moderacion_estado='normal' and verificacion_estado='verificado' and fecha_nacimiento_verificada<=(current_date-interval '18 years')::date order by id limit 1;
 if g.id is null or not kx_club_fighter_private.grant_current(g.id) then
   return jsonb_build_object('active',false,'eligible',kx_club_fighter_private.active_holder(p_club,p_socio,s.perfil_id),'ready',d.id is not null and (select count(*) from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo')=1,'version','club-directory-delegation-v1-20261226');
 end if;
 select * into a from public.kx_sport_athletes_r280 where account_id=s.perfil_id;
 return jsonb_build_object('active',true,'id',g.id,'revision',g.revision,'ready',d.id is not null and (select count(*) from public.perfiles_kombax_directos where perfil_id=s.perfil_id and tipo='competidor' and estado='activo')=1,'source',g.source,'valid_until',g.evidence_valid_until,'name',case when a.id is not null then a.display_name else d.nombre_publico end,'level',a.competition_level,'disciplines',a.declared_disciplines,'weight',(select category_kg from kx_directory.categories ca join kx_directory.self_publication_v1 l on l.slug=ca.profile_slug where l.delegation_id=g.id order by ca.discipline limit 1),'published',g.last_published_at is not null);
end$$;
-- Restate original endpoint-only ACLs without changing role grants.
revoke all on function public.kx_club_fighter_prepare_v1(uuid,uuid,text),public.kx_club_fighter_roster_v1(uuid,text),public.kx_club_fighter_manager_grant_v1(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_fighter_prepare_v1(uuid,uuid,text),public.kx_club_fighter_roster_v1(uuid,text),public.kx_club_fighter_manager_grant_v1(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
