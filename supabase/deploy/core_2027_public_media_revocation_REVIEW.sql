-- KOMBAX Core 2027: retain existing upload policies and bucket visibility.
-- Add a restrictive ownership/authorization gate to mutation of public media.
-- Scope: currently supported managed path namespaces; unclassified historical paths
-- retain their original uploader-only rule until individually reconciled (no data removal).
begin;
create or replace function private.kx_core_public_media_mutation_allowed(p_name text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_kind text; v_subject uuid; v_raw text;
begin
 if v_uid is null or p_name is null or pg_catalog.split_part(p_name,'/',1)<>v_uid::text then return false; end if;
 v_kind:=pg_catalog.split_part(p_name,'/',2);
 if v_kind in ('club','social','showcase','events') then
  v_raw:=pg_catalog.split_part(p_name,'/',3);
 elsif v_kind ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  v_raw:=v_kind; v_kind:='direct_profile';
 else
  -- Historical path/actor-owned review: no new permission; existing permissive policies still apply.
  return true;
 end if;
 if v_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
 v_subject:=v_raw::uuid;
 case v_kind
  when 'club' then return coalesce(public.app_puede_gestionar_perfil_club_v035(v_subject),false);
  when 'social' then return coalesce(public.app_kombax_social_puede_actuar_v051(v_subject),false);
  when 'showcase' then return coalesce(public.app_kombax_showcase_puede_gestionar_v045(v_subject),false);
  when 'events' then return coalesce(public.app_kombax_evento_puede_gestionar_v160(v_subject),false);
  when 'direct_profile' then return coalesce(public.app_kombax_puede_gestionar_perfil_v070(v_subject,'edit'),false);
  else return false;
 end case;
end $$;
revoke all on function private.kx_core_public_media_mutation_allowed(text) from public,anon,authenticated;
grant execute on function private.kx_core_public_media_mutation_allowed(text) to authenticated;
drop policy if exists kx_core_public_media_delete_guard on storage.objects;
create policy kx_core_public_media_delete_guard on storage.objects as restrictive for delete to authenticated
using (bucket_id<>'kombax-public-media' or private.kx_core_public_media_mutation_allowed(name));
drop policy if exists kx_core_public_media_update_guard on storage.objects;
create policy kx_core_public_media_update_guard on storage.objects as restrictive for update to authenticated
using (bucket_id<>'kombax-public-media' or private.kx_core_public_media_mutation_allowed(name))
with check (bucket_id<>'kombax-public-media' or private.kx_core_public_media_mutation_allowed(name));
commit;
-- No bucket broadened; no objects deleted/moved. Existing insert/select policies are unchanged.
-- Rollback: DROP POLICY kx_core_public_media_delete_guard ON storage.objects;
-- DROP POLICY kx_core_public_media_update_guard ON storage.objects;
-- DROP FUNCTION private.kx_core_public_media_mutation_allowed(text);
