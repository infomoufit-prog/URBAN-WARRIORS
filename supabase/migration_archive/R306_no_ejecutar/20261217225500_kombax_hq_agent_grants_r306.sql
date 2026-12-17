begin;
create table public.kx_hq_agent_grants_r306 (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 agent text not null check(agent in ('dot','chus','codex')),
 issuer text not null check(length(issuer) between 8 and 300 and issuer like 'https://%'),
 subject text not null check(length(subject) between 1 and 255),
 audience text not null check(length(audience) between 1 and 255),
 channels text[] not null check(cardinality(channels) between 1 and 4 and array_position(channels,null) is null and channels <@ array['general','producto','desarrollo','marketing']::text[]),
 scopes text[] not null check(cardinality(scopes) between 1 and 3 and array_position(scopes,null) is null and scopes <@ array['read','post_internal','update_assigned_task']::text[]),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null check(expires_at > created_at and expires_at <= created_at + interval '30 days'),
 revoked_at timestamptz
);
create unique index kx_hq306_subject on public.kx_hq_agent_grants_r306(issuer,subject) where revoked_at is null;
create unique index kx_hq306_named on public.kx_hq_agent_grants_r306(owner_id,agent) where revoked_at is null;
create table public.kx_hq_agent_audit_r306 (
 id uuid primary key default gen_random_uuid(),
 grant_id uuid not null references public.kx_hq_agent_grants_r306(id),
 actor text not null,
 action text not null,
 channel text,
 happened_at timestamptz not null default clock_timestamp()
);
alter table public.kx_hq_agent_grants_r306 enable row level security;
alter table public.kx_hq_agent_audit_r306 enable row level security;
revoke all on public.kx_hq_agent_grants_r306, public.kx_hq_agent_audit_r306 from public, anon, authenticated, service_role;
-- Call only from the provisioning adapter AFTER verified provider OIDC subject and Owner consent.
create function public.kx_hq_provision_grant_r306(p_owner uuid,p_agent text,p_issuer text,p_subject text,p_audience text,p_channels text[],p_scopes text[],p_expires timestamptz)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
 if not exists(select 1 from public.kombax_platform_admins where perfil_id=p_owner and activo and nivel='owner') then
   raise exception 'Owner required' using errcode='42501';
 end if;
 insert into public.kx_hq_agent_grants_r306(owner_id,agent,issuer,subject,audience,channels,scopes,expires_at)
 values(p_owner,p_agent,p_issuer,p_subject,p_audience,p_channels,p_scopes,p_expires) returning id into v_id;
 insert into public.kx_hq_agent_audit_r306(grant_id,actor,action) values(v_id,p_owner::text,'provisioned');
 return v_id;
end $$;
create function public.kx_hq_owner_grants_r306(p_revoke uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := auth.uid();
begin
 if not exists(select 1 from public.kombax_platform_admins where perfil_id=v_owner and activo and nivel='owner') then
   raise exception 'Owner required' using errcode='42501';
 end if;
 if p_revoke is not null then
   update public.kx_hq_agent_grants_r306 set revoked_at=clock_timestamp()
    where id=p_revoke and owner_id=v_owner and revoked_at is null;
   if not found then raise exception 'Grant unavailable' using errcode='42501'; end if;
   insert into public.kx_hq_agent_audit_r306(grant_id,actor,action) values(p_revoke,v_owner::text,'revoked');
 end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',id,'agent',agent,'channels',channels,'scopes',scopes,'expires_at',expires_at,'revoked_at',revoked_at) order by created_at desc)
 from public.kx_hq_agent_grants_r306 where owner_id=v_owner),'[]'::jsonb);
end $$;
-- This check records permission, not delivery, and never enables a sensitive action.
-- Transport MUST verify issuer/signature/audience/subject/exp before invoking.
create function public.kx_hq_check_transport_r306(p_issuer text,p_subject text,p_audience text,p_credential_exp timestamptz,p_channel text,p_scope text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_grant public.kx_hq_agent_grants_r306%rowtype;
begin
 if p_credential_exp is null or p_credential_exp<=clock_timestamp() or p_credential_exp>clock_timestamp()+interval '15 minutes' then
   raise exception 'Credential unavailable' using errcode='42501';
 end if;
 select g.* into v_grant from public.kx_hq_agent_grants_r306 g
 where g.issuer=p_issuer and g.subject=p_subject and g.audience=p_audience and g.revoked_at is null and g.expires_at>clock_timestamp()
 and p_channel=any(g.channels) and p_scope=any(g.scopes)
 and exists(select 1 from public.kombax_platform_admins a where a.perfil_id=g.owner_id and a.activo and a.nivel='owner')
 for share;
 if not found then raise exception 'Grant unavailable' using errcode='42501'; end if;
 insert into public.kx_hq_agent_audit_r306(grant_id,actor,action,channel)
 values(v_grant.id,v_grant.agent,'transport_allowed:'||p_scope,p_channel);
 return v_grant.id;
end $$;
revoke all on function public.kx_hq_provision_grant_r306(uuid,text,text,text,text,text[],text[],timestamptz), public.kx_hq_owner_grants_r306(uuid), public.kx_hq_check_transport_r306(text,text,text,timestamptz,text,text) from public,anon,authenticated,service_role;
grant execute on function public.kx_hq_provision_grant_r306(uuid,text,text,text,text,text[],text[],timestamptz),public.kx_hq_check_transport_r306(text,text,text,timestamptz,text,text) to service_role;
grant execute on function public.kx_hq_owner_grants_r306(uuid) to authenticated;
commit;
