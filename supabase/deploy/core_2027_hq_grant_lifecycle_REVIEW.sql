-- Review-only. Existing media grants and OIDC transport remain separate. No grants issued.
begin;
-- Refuse unexpected concurrent revisions: these are exact production body hashes.
do $guard$
declare pair record; body_hash text; source text;
begin
 for pair in select * from (values
 ('kx_hq_media_private.access(boolean)','72c7fc174efd94494cf534b4a8c14025'),
 ('public.kx_hq_media_grant_v1(uuid,text,boolean,boolean)','d76803635c8197d975d820357cf92b76'),
 ('public.kx_hq_media_grant_v2(uuid,text,boolean,boolean)','a04fafd10d6b1ef18593438984483bb9'),
 ('public.kx_hq_media_review_v1(text,uuid,text,text,timestamptz,uuid)','86ac6d0ed836189f935f1b440c900b7c')
 ) p(signature,expected)
 loop
  select md5(prosrc),pg_get_functiondef(oid) into body_hash,source from pg_proc where oid=to_regprocedure(pair.signature);
  if body_hash is distinct from pair.expected then raise exception 'Unexpected HQ function revision: %',pair.signature;end if;
  if pair.signature like '%grant_v%' then
   -- Another Owner's account is not an independent agent account.
   source:=replace(source,'p_account=a or p_can_hide','p_account=a or exists(select 1 from public.kombax_platform_admins where perfil_id=p_account and activo and nivel=''owner'') or p_can_hide');
  elsif pair.signature like '%access(boolean)' then
   -- The grant is only valid while its grantor remains an active Owner and the
   -- recipient has not become an active Owner account.
   source:=replace(source,'expires_at>statement_timestamp();','expires_at>statement_timestamp() and exists(select 1 from public.kombax_platform_admins where perfil_id=granted_by and activo and nivel=''owner'') and not exists(select 1 from public.kombax_platform_admins where perfil_id=account_id and activo and nivel=''owner'');');
  else
   -- Repeat the grantor/recipient checks after the locked grant row for writes.
   source:=replace(source,'if not found then raise exception ''HQ_MODERATION_ACCESS_REQUIRED'' using errcode=''42501'';end if;','if not found then raise exception ''HQ_MODERATION_ACCESS_REQUIRED'' using errcode=''42501'';end if;
 perform 1 from public.kombax_platform_admins where perfil_id=g.granted_by and activo and nivel=''owner'' for share;
 if not found or exists(select 1 from public.kombax_platform_admins where perfil_id=g.account_id and activo and nivel=''owner'') then raise exception ''HQ_MODERATION_ACCESS_REQUIRED'' using errcode=''42501'';end if;');
  end if;
  execute source;
  select md5(prosrc) into body_hash from pg_proc where oid=to_regprocedure(pair.signature);
  if body_hash=pair.expected then raise exception 'HQ function patch did not apply: %',pair.signature;end if;
 end loop;
end $guard$;
-- Cheap, content-free status for revocation/expiry revalidation in the portal.
create function public.kx_hq_media_access_status_v1() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare owner_allowed boolean:=false; agent_allowed boolean:=false; can_hide boolean:=false; g kx_hq_media_private.grants;
begin
 if not kx_hq_media_private.live_session() then raise exception 'HQ_MODERATION_ACCESS_REQUIRED' using errcode='42501';end if;
 owner_allowed:=coalesce(auth.jwt()->>'aal','')='aal2' and exists(select 1 from public.kombax_platform_admins where perfil_id=auth.uid() and activo and nivel='owner');
 begin
  g:=kx_hq_media_private.access(false);agent_allowed:=true;
  can_hide:=g.can_hide and coalesce(auth.jwt()->>'aal','')='aal2';
 exception when insufficient_privilege then
  agent_allowed:=false;
 end;
 return jsonb_build_object('owner',owner_allowed,'moderator',agent_allowed,'can_hide',can_hide,'expires_at',case when agent_allowed then g.expires_at else null end);
end $$;
revoke all on function public.kx_hq_media_access_status_v1() from public,anon,authenticated,service_role;
grant execute on function public.kx_hq_media_access_status_v1() to authenticated;
commit;
