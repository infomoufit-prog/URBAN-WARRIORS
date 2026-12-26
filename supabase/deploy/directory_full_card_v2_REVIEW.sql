-- Additive, explicit opt-in for detailed WEB projection. Existing v1 is unchanged.
begin;
do $$begin
 if (select md5(prosrc) from pg_proc where oid='public.kx_directory_profile_v1(text)'::regprocedure) is distinct from '972c7bd4469994c6770f2c558f4ebf11'
 or (select md5(prosrc) from pg_proc where oid='public.kx_directory_self_publish_v1(uuid,boolean,boolean,boolean,boolean,text,numeric)'::regprocedure) is distinct from 'dc3821e5484b5f67acff9eb3edddce1b'
 or (select md5(prosrc) from pg_proc where oid='kx_directory.self_publish_v1(uuid,boolean,boolean,boolean,boolean,text,numeric)'::regprocedure) is distinct from '58a1143556d5547222c49d16feaf59e3'
 or (select md5(prosrc) from pg_proc where oid='kx_directory.self_withdraw_v1(uuid)'::regprocedure) is distinct from '5f4ce0ebe27117b57e4a30853c148019'
 then raise exception 'DIRECTORY_FULL_CARD_SOURCE_DRIFT';end if;
end$$;
alter table kx_directory.self_publication_v1 add column full_card_opt_in_at timestamptz;
create function public.kx_directory_self_publish_v2(p_competitor uuid,p_consent boolean,p_country boolean,p_region boolean,p_club boolean,p_discipline text,p_weight numeric,p_full_card boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v jsonb;
begin
 if auth.uid() is null or p_full_card is null then raise exception 'AUTH_REQUIRED';end if;
 v:=public.kx_directory_self_publish_v1(p_competitor,p_consent,p_country,p_region,p_club,p_discipline,p_weight);
 update kx_directory.self_publication_v1 set full_card_opt_in_at=case when p_full_card then statement_timestamp() end
 where competitor_id=p_competitor and account_id=auth.uid() and slug=v->>'slug';
 if not found then raise exception 'DIRECTORY_CONSENT_REQUIRED';end if;
 return v;
end$$;
create function public.kx_directory_profile_v2(p_slug text)
returns jsonb language sql stable security definer set search_path='' as $$
select to_jsonb(d)||jsonb_build_object('full_card',case when l.full_card_opt_in_at>=p.public_opt_in_at and l.full_card_opt_in_at<=statement_timestamp()
 and a.visible and a.withdrawn_at is null and pr.tipo='competidor' and pr.publico and pr.estado='activo' and pr.moderacion_estado='normal'
 and pr.verificacion_estado='verificado' and pr.fecha_nacimiento_verificada <= current_date-interval '18 years'
 then jsonb_build_object('disciplines',to_jsonb(a.declared_disciplines),
 'age',case when a.show_age then extract(year from age(current_date,pr.fecha_nacimiento_verificada))::integer else null end,
 'fights',a.fights,'wins',a.wins,'losses',a.losses,'draws',a.draws,
 'history',case when a.show_history then (select coalesce(jsonb_agg(b),'[]'::jsonb) from (select bout_date as date,event_name as event,discipline,outcome from public.kx_sport_bouts_r280 where athlete_id=a.id order by bout_date desc,id limit 100) b) else null end,
 'history_visible',a.show_history,
 'licenses',(select coalesce(jsonb_agg(z),'[]'::jsonb) from (select i.nombre_publico as issuer,l2.discipline,l2.category,l2.kind,l2.valid_until from public.kx_sport_licenses_r280 l2 join public.perfiles_kombax_directos i on i.id=l2.issuer_id and i.tipo='federacion' and i.estado='activo' and i.publico and i.moderacion_estado='normal' and i.verificacion_estado='verificado' where l2.athlete_id=a.id and l2.status='verified' and current_date between l2.valid_from and l2.valid_until order by l2.valid_until desc,l2.id limit 100) z))
 else null end)
from public.kx_directory_profile_v1(p_slug) d
join kx_directory.profiles p on p.slug=d.slug
left join kx_directory.self_publication_v1 l on l.slug=d.slug
left join public.kx_sport_athletes_r280 a on a.competitor_id=l.competitor_id and a.account_id=l.account_id
left join public.perfiles_kombax_directos pr on pr.id=l.competitor_id and pr.perfil_id=l.account_id
where l.slug is null or (a.visible and a.withdrawn_at is null)
$$;
revoke all on function public.kx_directory_self_publish_v2(uuid,boolean,boolean,boolean,boolean,text,numeric,boolean),public.kx_directory_profile_v2(text) from public,anon,authenticated,service_role;
grant execute on function public.kx_directory_self_publish_v2(uuid,boolean,boolean,boolean,boolean,text,numeric,boolean) to authenticated;
grant execute on function public.kx_directory_profile_v2(text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
