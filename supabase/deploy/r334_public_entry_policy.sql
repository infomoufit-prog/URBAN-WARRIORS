-- R334 public entry: only curated, expressly public, adult-safe content.
-- The 12-item cap is server-side, including direct IDs and media lookup.
-- No private posts, minors, directory profiles or events are copied or published.
create or replace function public.app_kx_public_social_explorer_r316(p_id uuid default null,p_limit integer default 18,p_offset integer default 0)
returns table(id uuid,title text,caption text,kind text,published_at timestamptz)
language sql stable security definer set search_path='' as $$
 with preview as (
  select e.id,e.title,e.caption,e.kind,e.published_at
  from kx_public_explorer_r316.editorial e
  where exists(select 1 from kx_public_explorer_r316.modes m where m.kind='social' and m.enabled)
    and e.explicit_public and e.approved and e.adult_safe_no_personal_data and e.published_at<=now() and e.withdrawn_at is null
  order by e.published_at desc,e.id limit 12
 )
 select p.id,p.title,p.caption,p.kind,p.published_at from preview p
 where p_id is null or p.id=p_id
 order by p.published_at desc,p.id limit least(12,greatest(1,coalesce(p_limit,12)))
 offset least(12,greatest(0,coalesce(p_offset,0)));
$$;
create or replace function public.app_kx_public_media_lookup_r316(p_id uuid)
returns table(media_key text,kind text) language sql stable security definer set search_path='' as $$
 select e.media_key,e.kind from kx_public_explorer_r316.editorial e
 join public.app_kx_public_social_explorer_r316(p_id,1,0) p on p.id=e.id where e.id=p_id;
$$;
revoke all on function public.app_kx_public_social_explorer_r316(uuid,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_social_explorer_r316(uuid,integer,integer) to anon,authenticated;
revoke all on function public.app_kx_public_media_lookup_r316(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_media_lookup_r316(uuid) to service_role;
-- Do not overwrite an explicit disabled switch. The initial production catalog had no mode rows.
insert into kx_public_explorer_r316.modes(kind,enabled) values ('social',true),('events',true) on conflict(kind) do nothing;
