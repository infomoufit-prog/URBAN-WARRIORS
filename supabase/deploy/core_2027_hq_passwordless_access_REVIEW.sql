begin;
-- Keep the existing 30-day RPC compatible; new owner-only grants are revocable for one year.
alter table kx_hq_media_private.grants drop constraint grants_check;
alter table kx_hq_media_private.grants add constraint grants_check check(expires_at>granted_at and expires_at<=granted_at+interval '365 days');
create function public.kx_hq_media_grant_v2(p_account uuid,p_label text default null,p_can_hide boolean default false,p_revoke boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare g kx_hq_media_private.grants%rowtype; a uuid:=auth.uid();
begin
 if not kx_hq_media_private.live_session() or coalesce(auth.jwt()->>'aal','')<>'aal2' or not exists(select 1 from public.kombax_platform_admins where perfil_id=a and activo and nivel='owner') then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_revoke then
  update kx_hq_media_private.grants set revoked_at=clock_timestamp() where account_id=p_account and revoked_at is null returning * into g;
  if not found then return jsonb_build_object('ok',true,'already_revoked',true);end if;
 else
  if p_account is null or p_account=a or p_can_hide is null or length(btrim(coalesce(p_label,''))) not between 2 and 60 or not exists(select 1 from auth.users where id=p_account and email_confirmed_at is not null and not coalesce(is_anonymous,false) and deleted_at is null and (banned_until is null or banned_until<statement_timestamp())) then raise exception 'VERIFIED_INDEPENDENT_ACCOUNT_REQUIRED';end if;
  insert into kx_hq_media_private.grants(account_id,agent_label,can_hide,granted_by,granted_at,expires_at,revoked_at)
  values(p_account,btrim(p_label),p_can_hide,a,now(),now()+interval '365 days',null)
  on conflict(account_id) do update set agent_label=excluded.agent_label,can_hide=excluded.can_hide,granted_by=a,granted_at=excluded.granted_at,expires_at=excluded.expires_at,revoked_at=null returning * into g;
 end if;
 insert into kx_hq_media_private.grant_audit(actor_id,target_id,action,agent_label) values(a,p_account,case when p_revoke then 'revoke' else 'grant' end,g.agent_label);
 return jsonb_build_object('ok',true,'agent',g.agent_label,'expires_at',g.expires_at,'revoked',g.revoked_at is not null);
end $$;
revoke all on function public.kx_hq_media_grant_v2(uuid,text,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.kx_hq_media_grant_v2(uuid,text,boolean,boolean) to authenticated;
commit;
