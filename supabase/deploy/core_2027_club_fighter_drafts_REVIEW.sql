-- Additive, private club draft on exact roster membership. No profile creation or publishing by club.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_sport_card_decide_r287(uuid,text)'::regprocedure) is distinct from 'b81bcc4965cb79f6667cfb48241c0f66'
 or (select md5(prosrc) from pg_proc where oid='public.kx_sport_card_org_r287(uuid,text,uuid,uuid)'::regprocedure) is distinct from '996171af921bc320174f9eac87c23676'
 then raise exception 'SPORT_DRAFT_DRIFT'; end if;
end$$;
create schema kx_club_fighter_private;
revoke all on schema kx_club_fighter_private from public,anon,authenticated,service_role;
create table kx_club_fighter_private.drafts(
 id uuid primary key default gen_random_uuid(),
 club_id uuid not null references public.clubes(id) on delete cascade,
 socio_id uuid not null references public.socios(id) on delete cascade,
 proposer uuid references public.perfiles(id) on delete set null,
 target_account uuid references public.perfiles(id) on delete cascade,
 revision integer not null default 1 check(revision>=1),
 proposed_name text check(proposed_name is null or length(proposed_name) between 1 and 100),
 status text not null default 'requested' check(status in ('requested','accepted','declined','withdrawn')),
 created_at timestamptz not null default now(), resolved_at timestamptz,
 unique(club_id,socio_id)
);
alter table kx_club_fighter_private.drafts enable row level security;
revoke all on kx_club_fighter_private.drafts from public,anon,authenticated,service_role;
create function kx_club_fighter_private.manager(p_club uuid,p_actor uuid) returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.clubes c join public.miembros_club m on m.club_id=c.id where c.id=p_club and c.activo and m.perfil_id=p_actor and m.activo and m.rol in ('direccion','secretaria'))
$$;
create function public.kx_club_fighter_roster_v1(p_club uuid,p_query text default '') returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED'; end if;
 return (select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) from (
 select s.id, trim(concat_ws(' ',s.nombre,s.apellidos)) display_name,
 case when s.fecha_nacimiento > (current_date-interval '18 years')::date or a.fecha_nacimiento > (current_date-interval '18 years')::date then 'minor'
 when s.perfil_id is null or s.kombax_acceso_estado is distinct from 'activo' or s.kombax_acceso_modo is distinct from 'alumno' then 'link_required'
 when a.fecha_nacimiento is null then 'age_required'
 when d.id is null then 'competitor_required' else 'eligible' end eligibility,
 coalesce(q.status,p.status,'none') status,
 q.id draft_id,q.proposed_name,q.revision,
 (q.id is null or q.status='withdrawn') and p.id is null and not exists(select 1 from kx_club_fighter_private.drafts other join public.socios ss on ss.id=other.socio_id and ss.club_id=other.club_id where other.club_id=p_club and other.socio_id<>s.id and other.status in ('requested','accepted') and s.perfil_id is not null and (other.target_account=s.perfil_id or ss.perfil_id=s.perfil_id)) and not coalesce(s.fecha_nacimiento > (current_date-interval '18 years')::date,false) and not coalesce(a.fecha_nacimiento > (current_date-interval '18 years')::date,false) can_propose
 from public.socios s left join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id
 left join lateral (select dd.id from public.perfiles_kombax_directos dd where dd.perfil_id=s.perfil_id and dd.tipo='competidor' and dd.estado='activo' order by dd.id limit 1) d on true
 left join public.kx_sport_card_proposals_r287 p on p.org_kind='club' and p.org_id=p_club and p.competitor_id=d.id
 left join kx_club_fighter_private.drafts q on q.club_id=p_club and q.socio_id=s.id
 where s.club_id=p_club and s.estado='activo' and strpos(lower(concat_ws(' ',s.nombre,s.apellidos)),lower(left(btrim(coalesce(p_query,'')),80)))>0
 order by s.apellidos,s.nombre,s.id limit 100) r);
end$$;
create function public.kx_club_fighter_prepare_v1(p_club uuid,p_socio uuid,p_name text default null) returns uuid language plpgsql security definer set search_path='' as $$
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
 if found and q.status='requested' and q.target_account is not distinct from s.perfil_id then update kx_club_fighter_private.drafts set proposed_name=v_name,revision=revision+1 where id=q.id and proposed_name is distinct from v_name;return q.id; end if;
 if found and q.status<>'withdrawn' then raise exception 'PROPOSAL_ALREADY_EXISTS';end if;
 insert into kx_club_fighter_private.drafts(club_id,socio_id,proposer,target_account,proposed_name) values(p_club,p_socio,auth.uid(),s.perfil_id,v_name)
 on conflict(club_id,socio_id) do update set proposer=excluded.proposer,target_account=excluded.target_account,proposed_name=excluded.proposed_name,revision=kx_club_fighter_private.drafts.revision+1,status='requested',created_at=now(),resolved_at=null
 where kx_club_fighter_private.drafts.status='withdrawn' returning id into v_id;
 if v_id is null then raise exception 'PROPOSAL_ALREADY_EXISTS';end if;return v_id;
end$$;
create function public.kx_club_fighter_cancel_v1(p_club uuid,p_draft uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not kx_club_fighter_private.manager(p_club,auth.uid()) then raise exception 'NOT_AUTHORIZED';end if;
 update kx_club_fighter_private.drafts set status='withdrawn',resolved_at=now(),revision=revision+1 where id=p_draft and club_id=p_club and status='requested';
 if not found then raise exception 'NOT_AUTHORIZED';end if;return true;
end$$;
create function public.kx_club_fighter_mine_v1() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'club_name',c.nombre,'status',q.status,'proposed_name',q.proposed_name,'revision',q.revision,'duplicate',exists(select 1 from public.kx_sport_card_proposals_r287 p join public.perfiles_kombax_directos dp on dp.id=p.competitor_id where p.org_kind='club' and p.org_id=q.club_id and dp.perfil_id=auth.uid() and p.status<>'requested'),'ready',exists(select 1 from public.perfiles_kombax_directos d where d.perfil_id=auth.uid() and d.tipo='competidor' and d.estado='activo')) order by q.created_at desc),'[]'::jsonb)
 from kx_club_fighter_private.drafts q join public.clubes c on c.id=q.club_id and c.activo
 join public.socios s on s.id=q.socio_id and s.club_id=q.club_id
 join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id
 where auth.uid() is not null and s.perfil_id=auth.uid() and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno' and (q.target_account is null or q.target_account=auth.uid())
 and (s.fecha_nacimiento is null or s.fecha_nacimiento<=(current_date-interval '18 years')::date) and a.fecha_nacimiento<=(current_date-interval '18 years')::date and q.status='requested' and kx_club_fighter_private.manager(q.club_id,q.proposer)
$$;
create function public.kx_club_fighter_decide_v1(p_draft uuid,p_accept boolean,p_revision integer) returns boolean language plpgsql security definer set search_path='' as $$
declare q kx_club_fighter_private.drafts; d public.perfiles_kombax_directos; p_id uuid; p_status text;
begin
 if auth.uid() is null or p_accept is null or p_revision is null or p_revision<1 then raise exception 'NOT_AUTHORIZED';end if;
 select qq.* into q from kx_club_fighter_private.drafts qq join public.socios s on s.id=qq.socio_id and s.club_id=qq.club_id join public.kombax_account_private_r117 a on a.perfil_id=s.perfil_id
 where qq.id=p_draft and qq.status='requested' and s.perfil_id=auth.uid() and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and (qq.target_account is null or qq.target_account=auth.uid()) and (s.fecha_nacimiento is null or s.fecha_nacimiento<=(current_date-interval '18 years')::date) and a.fecha_nacimiento<=(current_date-interval '18 years')::date and kx_club_fighter_private.manager(qq.club_id,qq.proposer)
 for update of qq,s;
 if not found then raise exception 'NOT_AUTHORIZED';end if;
 if q.revision<>p_revision then raise exception 'STALE_DRAFT_REVISION';end if;
 if p_accept then
 select * into d from public.perfiles_kombax_directos where perfil_id=auth.uid() and tipo='competidor' and estado='activo' order by id limit 1;
 if not found then raise exception 'COMPETITOR_REQUIRED';end if;
 if public.kx_sport_card_org_r287(q.club_id,'club',d.id,q.proposer) is null then raise exception 'NOT_AUTHORIZED';end if;
 insert into public.kx_sport_card_proposals_r287(org_id,org_kind,competitor_id,proposer,display_name) values(q.club_id,'club',d.id,q.proposer,coalesce(q.proposed_name,d.nombre_publico))
 on conflict do nothing returning id into p_id;
 if p_id is null then select id,status into p_id,p_status from public.kx_sport_card_proposals_r287 where org_kind='club' and org_id=q.club_id and competitor_id=d.id; if p_status is distinct from 'requested' then raise exception 'PROPOSAL_ALREADY_RESOLVED';end if;end if;
 perform public.kx_sport_card_decide_r287(p_id,'accepted');
 end if;
 update kx_club_fighter_private.drafts set target_account=auth.uid(),status=case when p_accept then 'accepted' else 'declined' end,resolved_at=now(),revision=revision+1 where id=q.id;
 return true;
end$$;
revoke all on function kx_club_fighter_private.manager(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.kx_club_fighter_roster_v1(uuid,text),public.kx_club_fighter_prepare_v1(uuid,uuid,text),public.kx_club_fighter_cancel_v1(uuid,uuid),public.kx_club_fighter_mine_v1(),public.kx_club_fighter_decide_v1(uuid,boolean,integer) from public,anon,authenticated,service_role;
grant execute on function public.kx_club_fighter_roster_v1(uuid,text),public.kx_club_fighter_prepare_v1(uuid,uuid,text),public.kx_club_fighter_cancel_v1(uuid,uuid),public.kx_club_fighter_mine_v1(),public.kx_club_fighter_decide_v1(uuid,boolean,integer) to authenticated;
notify pgrst,'reload schema';
commit;
