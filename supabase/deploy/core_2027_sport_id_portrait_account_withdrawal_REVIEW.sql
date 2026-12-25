-- REVIEW ONLY; apply after core_2027_sport_id_private_portrait_REVIEW.sql.
-- Account-level withdrawal remains possible independently of card/age/eligibility.
begin;
create table kx_sport_id_private.portrait_withdrawals_v1 (
 account_id uuid primary key,
 generation uuid not null,
 withdrawn_at timestamptz not null
);
alter table kx_sport_id_private.portrait_withdrawals_v1 enable row level security;
revoke all on kx_sport_id_private.portrait_withdrawals_v1 from public,anon,authenticated;

create function public.kx_sid_portrait_withdraw_account_v1(p_actor uuid,p_session uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 -- Serialize with existing portrait guard FOR SHARE, including concurrent reserve/attach.
 -- Withdrawal does not require active card, DOB, profile, confirmation or account eligibility.
 perform 1 from auth.users where id=p_actor and deleted_at is null and not coalesce(is_anonymous,false) for update;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 insert into kx_sport_id_private.portrait_withdrawals_v1(account_id,generation,withdrawn_at)
 values(p_actor,gen_random_uuid(),clock_timestamp())
 on conflict(account_id) do update set generation=excluded.generation,withdrawn_at=excluded.withdrawn_at;
 update kx_sport_id_private.portraits_v1 set state='retired',retired_at=clock_timestamp(),delete_after=greatest(clock_timestamp(),reserved_until+interval '15 minutes')
 where account_id=p_actor and state in ('reserved','attached');
 return true;
end $$;

-- Snapshot before Edge decodes image. A withdrawal between preflight and reserve
-- invalidates that operation even if it had not created a storage reservation yet.
create function public.kx_sid_portrait_save_epoch_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 perform kx_sport_id_private.portrait_guard_v1(p_actor,p_session,p_card,p_token,p_revision);
 select generation into v from kx_sport_id_private.portrait_withdrawals_v1 where account_id=p_actor;
 return v;
end $$;
create function public.kx_sid_portrait_reserve_epoch_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz,p_request uuid,p_expected uuid,p_consent text,p_sha256 text,p_size integer,p_epoch uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 perform kx_sport_id_private.portrait_guard_v1(p_actor,p_session,p_card,p_token,p_revision);
 select generation into v from kx_sport_id_private.portrait_withdrawals_v1 where account_id=p_actor;
 if v is distinct from p_epoch then raise exception 'SID_PHOTO_STALE';end if;
 return public.kx_sid_portrait_reserve_v1(p_actor,p_session,p_card,p_token,p_revision,p_request,p_expected,p_consent,p_sha256,p_size);
end $$;
revoke all on function public.kx_sid_portrait_withdraw_account_v1(uuid,uuid),public.kx_sid_portrait_save_epoch_v1(uuid,uuid,uuid,uuid,timestamptz),public.kx_sid_portrait_reserve_epoch_v1(uuid,uuid,uuid,uuid,timestamptz,uuid,uuid,text,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.kx_sid_portrait_withdraw_account_v1(uuid,uuid),public.kx_sid_portrait_save_epoch_v1(uuid,uuid,uuid,uuid,timestamptz),public.kx_sid_portrait_reserve_epoch_v1(uuid,uuid,uuid,uuid,timestamptz,uuid,uuid,text,text,integer,uuid) to service_role;
-- Do not allow old Edge to bypass the generation check. Wrapper is SECURITY DEFINER.
revoke execute on function public.kx_sid_portrait_reserve_v1(uuid,uuid,uuid,uuid,timestamptz,uuid,uuid,text,text,integer) from service_role;
commit;
