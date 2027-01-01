-- REVIEW ONLY. No changes to event visibility, roles, data, or realtime gates.
-- Minimal public route resolver; validates against existing public explorer and public landing contracts.
begin;
create function public.app_kx_public_arena_routes_20257(p_event_ids uuid[])
returns table(id uuid,slug text)
language sql stable security definer set search_path=''
as $f$
  with requested as (
    select distinct x.event_id
    from unnest(p_event_ids) x(event_id)
    where cardinality(p_event_ids) between 1 and 24 and x.event_id is not null
  )
  select e.id,e.slug
  from requested r
  join public.kombax_eventos_publicos e on e.id=r.event_id
  join lateral public.app_kx_public_events_explorer_r316(r.event_id,'','',1,0) g on g.id=e.id
  where e.visibilidad='publico'
    and public.app_kombax_event_visibility_mode_v236(e.id)='public'
    and lower(e.tipo) not in ('seminario','clinic','masterclass','stage','campus')
    and e.slug ~ '^[a-z0-9][a-z0-9_-]{0,159}$'
    and kx_event_publication_private.discoverable(e.id)
    and public.app_kombax_event_can_view_v236(e.id)
    and (auth.uid() is null or kx_event_publication_private.session_live())
$f$;
revoke all on function public.app_kx_public_arena_routes_20257(uuid[]) from public,anon,authenticated;
grant execute on function public.app_kx_public_arena_routes_20257(uuid[]) to anon,authenticated;
commit;
