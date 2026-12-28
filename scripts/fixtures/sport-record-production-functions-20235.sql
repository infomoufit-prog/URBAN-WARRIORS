CREATE OR REPLACE FUNCTION public.kx_directory_profile_v2(p_slug text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select to_jsonb(d)||jsonb_build_object('full_card',case when l.federation_delegation_id is not null and kx_fed_directory_private.current_grant(l.federation_delegation_id) then jsonb_build_object('disciplines',(select jsonb_build_array(v.discipline) from kx_fed_directory_private.grants g join public.kx_sport_licenses_r280 v on v.id=g.licence_id where g.id=l.federation_delegation_id),'age',null,'fights',null,'wins',null,'losses',null,'draws',null,'history',null,'history_visible',false,'licenses','[]'::jsonb) when l.delegation_id is not null and kx_club_fighter_private.grant_current(l.delegation_id) then jsonb_build_object('disciplines',to_jsonb(a.declared_disciplines),'age',null,'fights',null,'wins',null,'losses',null,'draws',null,'history',null,'history_visible',false,'licenses','[]'::jsonb) when l.full_card_opt_in_at>=p.public_opt_in_at and l.full_card_opt_in_at<=statement_timestamp()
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
$function$
;
CREATE OR REPLACE FUNCTION public.kx_sport_card_extensions_r280(p_athlete uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare base jsonb; out_card jsonb;
begin
 base:=public.kx_sport_card_geo_r280(p_athlete);
 if base is null then return null;end if;
 select base||jsonb_build_object('portrait_key',case when not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then a.portrait_storage_key end,'linked_club',case when c.id is not null and not kx_club_fighter_private.delegation_only(a.account_id,a.competitor_id) then jsonb_build_object('id',c.id,'name',c.nombre_publico,'source','declared_by_athlete') else null end)
 into out_card from public.kx_sport_athletes_r280 a left join public.perfiles_kombax_directos c on c.id=a.linked_club_id and c.tipo='club' and c.estado='activo' and c.verificacion_estado='verificado' where a.id=p_athlete;
 return out_card;
end $function$
;
CREATE OR REPLACE FUNCTION public.kx_sport_my_bouts_r280(p_competitor uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare aid uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select id into aid from public.kx_sport_athletes_r280 where account_id=auth.uid() and competitor_id=p_competitor;
 if aid is null then raise exception 'SPORT_CARD_REQUIRED'; end if;
 return coalesce((select jsonb_agg(to_jsonb(b)-'athlete_id' order by b.bout_date desc,b.id) from public.kx_sport_bouts_r280 b where b.athlete_id=aid),'[]'::jsonb);
end $function$
;
CREATE OR REPLACE FUNCTION public.kx_sport_save_bout_r280(p_competitor uuid, p_id uuid, p_date date, p_event text, p_discipline text, p_outcome text, p_opponent uuid, p_remove boolean DEFAULT false)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare aid uuid; result uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select a.id into aid from public.kx_sport_athletes_r280 a join public.perfiles_kombax_directos c on c.id=a.competitor_id and c.tipo='competidor' and c.estado='activo'
 where a.account_id=auth.uid() and a.competitor_id=p_competitor for update of a;
 if aid is null then raise exception 'NOT_AUTHORIZED'; end if;
 if coalesce(p_remove,false) then
  delete from public.kx_sport_bouts_r280 where id=p_id and athlete_id=aid returning id into result;
 else
  if p_date is null or p_date>current_date or p_date<'1900-01-01'::date then raise exception 'INVALID_BOUT_DATE'; end if;
  if p_opponent is not null and (p_opponent=aid or not exists(select 1 from public.kx_sport_athletes_r280 o where o.id=p_opponent and o.allow_opponent_link and jsonb_array_length(public.kx_sport_directory_r280(o.id))>0)) then raise exception 'OPPONENT_NOT_LINKABLE';end if;
  if p_id is null then
   if (select count(*) from public.kx_sport_bouts_r280 where athlete_id=aid)>=1000 then raise exception 'HISTORY_LIMIT'; end if;
   if exists(select 1 from public.kx_sport_bouts_r280 b where b.athlete_id=aid and b.bout_date=p_date and b.event_name=trim(p_event) and b.discipline=trim(p_discipline) and b.opponent_athlete_id is not distinct from p_opponent) then raise exception 'DUPLICATE_BOUT';end if;
   insert into public.kx_sport_bouts_r280(athlete_id,opponent_athlete_id,bout_date,event_name,discipline,outcome) values(aid,p_opponent,p_date,trim(p_event),trim(p_discipline),p_outcome) returning id into result;
  else
   if exists(select 1 from public.kx_sport_bouts_r280 b where b.id<>p_id and b.athlete_id=aid and b.bout_date=p_date and b.event_name=trim(p_event) and b.discipline=trim(p_discipline) and b.opponent_athlete_id is not distinct from p_opponent) then raise exception 'DUPLICATE_BOUT';end if;
   update public.kx_sport_bouts_r280 set opponent_athlete_id=p_opponent,bout_date=p_date,event_name=trim(p_event),discipline=trim(p_discipline),outcome=p_outcome where id=p_id and athlete_id=aid returning id into result;
  end if;
 end if;
 if result is null then raise exception 'NOT_AUTHORIZED'; end if;
 insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(auth.uid(),aid,case when p_remove then 'bout.delete' else 'bout.save' end);
 return result;
end $function$
;
