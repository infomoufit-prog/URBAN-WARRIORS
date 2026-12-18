begin;
-- STAGED. Additive private Events conversations index. Requires exact R315 and changes no pre-existing object.
create function public.app_kx_event_conversation_index_r318(p_limit integer default 30)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); n integer:=least(60,greatest(1,coalesce(p_limit,30))); result jsonb;
begin
 if a is null then raise exception 'EVENT_CHAT_UNAVAILABLE' using errcode='42501';end if;
 select coalesce(jsonb_agg(to_jsonb(row_data) order by row_data.title,row_data.event_id),'[]'::jsonb) into result
 from (
   select event.id as event_id,event.nombre as title,
     exists (select 1 from kx_event_chat_r315.consents c
        where c.event_id=event.id and c.actor=a and c.registration_id=r.registration_id
          and c.registration_version=r.registration_version and c.active) as opted_in
   from (
     select distinct p.evento_id
     from public.perfiles_kombax_directos d
     join public.kombax_social_perfiles sp on sp.perfil_directo_id=d.id
     join public.kombax_evento_participantes_publicos p on p.competidor_social_profile_id=sp.id
     where d.perfil_id=a and p.origen='kombax' and p.estado_inscripcion='aceptada'
   ) mine
   join public.kombax_eventos_publicos event on event.id=mine.evento_id
   cross join lateral kx_event_chat_r315.registration(event.id,a) r
   where r.registration_id is not null
   order by event.nombre,event.id limit n
 ) row_data;
 return result;
end $$;
revoke all on function public.app_kx_event_conversation_index_r318(integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_conversation_index_r318(integer) to authenticated;
commit;
