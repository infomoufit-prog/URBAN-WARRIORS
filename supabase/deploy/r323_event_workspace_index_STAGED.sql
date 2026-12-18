-- STAGED: private workspace index for Mensajería and event coordination. Depends on R321 and R322.
begin;
create function public.app_kx_event_workspace_index_r323(p_limit integer default 40) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare a uuid:=auth.uid(); n int:=least(60,greatest(1,coalesce(p_limit,40)));
begin
 if kx_event_invite_r322.verified_mail(a) is null then raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';end if;
 return (
  select coalesce(jsonb_agg(to_jsonb(z) order by z.title,z.event_id),'[]'::jsonb) from (
   select event.id as event_id,event.nombre as title,kx_event_work_r321.event_owner(event.id,a) as manager
   from (
    select w.event_id from kx_event_work_r321.members m join kx_event_work_r321.rooms w on w.id=m.room_id
    where m.actor=a and m.active and not w.archived and kx_event_work_r321.invited(w.id,a)
    union
    select f.event_id from kx_event_work_r321.enabled_events f join public.kombax_eventos_publicos v on v.id=f.event_id
    where v.creado_por=a and f.enabled and kx_event_work_r321.event_owner(v.id,a)
   ) candidates join public.kombax_eventos_publicos event on event.id=candidates.event_id
   order by event.nombre,event.id limit n
  ) z
 );
end $$;
revoke all on function public.app_kx_event_workspace_index_r323(integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_workspace_index_r323(integer) to authenticated;
-- Existing R321 is still staged, not deployed to users. Only the R323 gateway is exposed after this chain.
create function public.app_kx_event_workspace_r323(p_event uuid,p_room uuid,p_action text,p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=auth.uid();
begin
 if kx_event_invite_r322.verified_mail(a) is null or p_action not in ('rooms','create','history','send','accept','archive') then
  raise exception 'EVENT_WORK_UNAVAILABLE' using errcode='42501';
 end if;
 return kx_event_work_r321.dispatch(p_event,p_room,p_action,p,a);
end $$;
revoke all on function public.app_kx_event_workspace_r323(uuid,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_workspace_r323(uuid,uuid,text,jsonb) to authenticated;
revoke execute on function public.app_kx_event_work_r321(uuid,uuid,text,jsonb) from authenticated;

commit;
