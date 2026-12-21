-- R335: public event visuals already selected for publication.
-- Existing public bucket means a known URL is publicly accessible; never use for private media.
-- No data migration, no bucket privacy change, no grant to anon. A private-event path remains denied.
begin;
create or replace function private.kx_event_public_visual_upload_allowed_r335(p_name text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_event uuid;
begin
 if v_uid is null or p_name is null then return false; end if;
 if pg_catalog.split_part(p_name,'/',1)<>v_uid::text then return false; end if;
 if p_name !~ '^[0-9a-fA-F-]{36}/events/[0-9a-fA-F-]{36}/((cartel|banner)-[0-9]+-[0-9a-zA-Z-]+|fighters/[0-9]+-[0-9a-zA-Z-]+)[.](jpg|png|webp)$' then return false; end if;
 begin v_event:=pg_catalog.split_part(p_name,'/',3)::uuid; exception when invalid_text_representation then return false; end;
 if not public.app_kombax_evento_puede_gestionar_v160(v_event) then return false; end if;
 return exists(select 1 from public.kombax_eventos_publicos e
  where e.id=v_event and e.visibilidad='publico' and e.publicado_en<=now()
    and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado'));
end $$;
revoke all on function private.kx_event_public_visual_upload_allowed_r335(text) from public,anon,authenticated;
grant execute on function private.kx_event_public_visual_upload_allowed_r335(text) to authenticated;
drop policy if exists kx_event_public_visual_insert_r335 on storage.objects;
create policy kx_event_public_visual_insert_r335 on storage.objects for insert to authenticated
with check (bucket_id='kombax-public-media' and private.kx_event_public_visual_upload_allowed_r335(name));
commit;
-- Pre-deploy review: authorized event manager + public event -> allow; unauthenticated/other event/invalid path/private/draft -> deny.
-- Verified in transactional RLS tests: banner/fighter metadata insertion allowed for demo organizer; unauthorized and non-public/unknown event denied. Physical upload and withdrawal lifecycle still require browser QA.
