-- REVIEW ONLY. Additive private Sport ID photograph persistence for the ADULT holder.
-- Prerequisites: Sport ID v1/v2/v3 and lifecycle v1, Storage RLS enabled. No public image.
-- The physical card rules, public verifier and delegated club issuance are unchanged.
-- Do not enable feature until Edge handler, restricted private bucket and purge scheduler are verified.
begin;
do $$ begin
 if not exists(select 1 from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='storage' and c.relname='objects' and c.relrowsecurity) then raise exception 'SID_PHOTO_STORAGE_RLS_REQUIRED';end if;
end $$;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('kx-sport-id-portrait-v1','kx-sport-id-portrait-v1',false,524288,array['image/jpeg']);
-- Restrictive: even an older broad permissive Storage policy cannot expose this bucket.
create policy kx_sid_portrait_v1_no_client on storage.objects as restrictive for all to anon,authenticated
 using(bucket_id<>'kx-sport-id-portrait-v1') with check(bucket_id<>'kx-sport-id-portrait-v1');
create table kx_sport_id_private.portraits_v1 (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null unique,
 card_id uuid not null,
 account_id uuid not null,
 token_at_consent uuid not null,
 revision_at_consent timestamptz not null,
 profile_id uuid,
 role_at_consent text not null,
 consent_version text not null check(consent_version='sid-photo-private-adult-v1'),
 consent_at timestamptz not null default clock_timestamp(),
 expected_prior uuid,
 sha256 text not null check(sha256 ~ '^[0-9a-f]{64}$'),
 byte_size integer not null check(byte_size between 1 and 524288),
 object_key text not null unique check(object_key ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$'),
 state text not null default 'reserved' check(state in ('reserved','attached','retired','deleted')),
 reserved_until timestamptz not null default clock_timestamp()+interval '5 minutes',
 attached_at timestamptz,
 retired_at timestamptz,
 delete_after timestamptz,
 deleted_at timestamptz
);
-- Intentional no FK cascade: orphaned objects must be purged after card/account deletion.
create unique index kx_sid_portrait_v1_one_active on kx_sport_id_private.portraits_v1(card_id) where state='attached';
create index kx_sid_portrait_v1_cleanup on kx_sport_id_private.portraits_v1(state,delete_after,reserved_until);
alter table kx_sport_id_private.portraits_v1 enable row level security;
revoke all on kx_sport_id_private.portraits_v1 from public,anon,authenticated;

-- The Edge derives p_actor from verified /auth/v1/user, never from request JSON. Only
-- service_role may execute these methods. Scope is EXACT card/account/token/revision.
create function kx_sport_id_private.portrait_guard_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz)
returns kx_sport_id_private.cards language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards%rowtype;
begin
 perform 1 from auth.users where id=p_actor and deleted_at is null and email_confirmed_at is not null and not coalesce(is_anonymous,false) and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 -- Require the signed JWT session_id to remain linked to this actor (not just UID).
 perform 1 from auth.sessions where id=p_session and user_id=p_actor and (not_after is null or not_after>statement_timestamp()) for share;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 perform 1 from public.kombax_account_private_r117 where perfil_id=p_actor and fecha_nacimiento<=(current_date-interval '18 years')::date for share;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 select * into c from kx_sport_id_private.cards where account_id=p_actor and id=p_card and token=p_token and updated_at=p_revision and state='active' and expires_at>statement_timestamp() for update;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 if c.profile_id is not null then
  perform 1 from public.perfiles_kombax_directos where id=c.profile_id and perfil_id=p_actor and estado='activo' and moderacion_estado='normal' and (c.tier='sport' or verificacion_estado='verificado') for share;
  if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 end if;
 if (kx_sport_id_private.verify(c.token)->>'valid') is distinct from 'true' then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 return c;
end $$;
revoke all on function kx_sport_id_private.portrait_guard_v1(uuid,uuid,uuid,uuid,timestamptz) from public,anon,authenticated;

create function public.kx_sid_portrait_read_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards; r kx_sport_id_private.portraits_v1;
begin
 c:=kx_sport_id_private.portrait_guard_v1(p_actor,p_session,p_card,p_token,p_revision);
 select * into r from kx_sport_id_private.portraits_v1 where card_id=c.id and account_id=c.account_id and token_at_consent=c.token and revision_at_consent=c.updated_at and profile_id is not distinct from c.profile_id and role_at_consent=c.role and state='attached';
 if not found then return null;end if;
 return jsonb_build_object('id',r.id,'key',r.object_key,'sha256',r.sha256,'size',r.byte_size);
end $$;

create function public.kx_sid_portrait_reserve_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz,p_request uuid,p_expected uuid,p_consent text,p_sha256 text,p_size integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards; r kx_sport_id_private.portraits_v1; prior uuid; v_id uuid;
begin
 c:=kx_sport_id_private.portrait_guard_v1(p_actor,p_session,p_card,p_token,p_revision);
 if p_request is null or p_consent is distinct from 'sid-photo-private-adult-v1' or p_sha256 is null or p_sha256 !~ '^[0-9a-f]{64}$' or p_size is null or p_size not between 1 and 524288 then raise exception 'SID_PHOTO_CONSENT_OR_INPUT_REQUIRED';end if;
 select * into r from kx_sport_id_private.portraits_v1 where request_id=p_request;
 if found then
  if r.card_id<>c.id or r.account_id<>p_actor or r.token_at_consent<>p_token or r.revision_at_consent<>p_revision or r.expected_prior is distinct from p_expected or r.sha256<>p_sha256 or r.byte_size<>p_size or (r.state<>'attached' and (r.state<>'reserved' or r.reserved_until<=clock_timestamp())) then raise exception 'SID_PHOTO_STALE';end if;
  return jsonb_build_object('id',r.id,'key',r.object_key,'state',r.state,'sha256',r.sha256,'size',r.byte_size);
 end if;
 select id into prior from kx_sport_id_private.portraits_v1 where card_id=c.id and state='attached';
 if prior is distinct from p_expected then raise exception 'SID_PHOTO_STALE';end if;
 if (select count(*) from kx_sport_id_private.portraits_v1 where account_id=p_actor and consent_at>=clock_timestamp()-interval '1 day')>=20 then raise exception 'SID_PHOTO_RATE_LIMIT';end if;
 if (select count(*) from kx_sport_id_private.portraits_v1 where card_id=c.id and state='reserved' and reserved_until>clock_timestamp())>=3 then raise exception 'SID_PHOTO_RATE_LIMIT';end if;
 v_id:=gen_random_uuid();
 insert into kx_sport_id_private.portraits_v1(id,request_id,card_id,account_id,token_at_consent,revision_at_consent,profile_id,role_at_consent,consent_version,expected_prior,sha256,byte_size,object_key)
 values(v_id,p_request,c.id,p_actor,c.token,c.updated_at,c.profile_id,c.role,p_consent,p_expected,p_sha256,p_size,c.id::text||'/'||v_id::text||'.jpg') returning * into r;
 return jsonb_build_object('id',r.id,'key',r.object_key,'state',r.state,'sha256',r.sha256,'size',r.byte_size);
end $$;

create function public.kx_sid_portrait_attach_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards; r kx_sport_id_private.portraits_v1; prior uuid;
begin
 c:=kx_sport_id_private.portrait_guard_v1(p_actor,p_session,p_card,p_token,p_revision);
 select * into r from kx_sport_id_private.portraits_v1 where id=p_id and card_id=c.id and account_id=p_actor and token_at_consent=c.token and revision_at_consent=c.updated_at and profile_id is not distinct from c.profile_id and role_at_consent=c.role for update;
 if not found then raise exception 'SID_PHOTO_UNAVAILABLE';end if;
 if r.state='attached' then return jsonb_build_object('id',r.id);end if;
 if r.state<>'reserved' or r.reserved_until<=clock_timestamp() then raise exception 'SID_PHOTO_STALE';end if;
 select id into prior from kx_sport_id_private.portraits_v1 where card_id=c.id and state='attached';
 if prior is distinct from r.expected_prior then raise exception 'SID_PHOTO_STALE';end if;
 -- Only trusted Edge writes private bucket and compares byte digest. SQL additionally
 -- requires exact Storage metadata; never attach a nonexistent or different object.
 if not exists(select 1 from storage.objects where bucket_id='kx-sport-id-portrait-v1' and name=r.object_key and metadata->>'mimetype'='image/jpeg' and metadata->>'size'=r.byte_size::text) then raise exception 'SID_PHOTO_STORAGE_REQUIRED';end if;
 update kx_sport_id_private.portraits_v1 set state='retired',retired_at=clock_timestamp(),delete_after=greatest(clock_timestamp(),reserved_until+interval '15 minutes') where id=prior and state='attached';
 update kx_sport_id_private.portraits_v1 set state='attached',attached_at=clock_timestamp() where id=r.id;
 return jsonb_build_object('id',r.id);
end $$;

create function public.kx_sid_portrait_remove_v1(p_actor uuid,p_session uuid,p_card uuid,p_token uuid,p_revision timestamptz,p_expected uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare c kx_sport_id_private.cards; prior uuid;
begin
 c:=kx_sport_id_private.portrait_guard_v1(p_actor,p_session,p_card,p_token,p_revision);
 select id into prior from kx_sport_id_private.portraits_v1 where card_id=c.id and state='attached';
 if prior is distinct from p_expected then raise exception 'SID_PHOTO_STALE';end if;
 -- Invalidates pending reservations too; upload racing retirement cannot attach.
 update kx_sport_id_private.portraits_v1 set state='retired',retired_at=clock_timestamp(),delete_after=greatest(clock_timestamp(),reserved_until+interval '15 minutes') where card_id=c.id and account_id=p_actor and state in ('reserved','attached');
 return true;
end $$;

-- No automatic migration across token/revision/profile/role changes or deletions.
-- Cancels pending uploads as well as attached photographs.
create function kx_sport_id_private.portrait_card_change_v1() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='DELETE' then
  update kx_sport_id_private.portraits_v1 set state='retired',retired_at=clock_timestamp(),delete_after=greatest(clock_timestamp(),reserved_until+interval '15 minutes') where card_id=old.id and state in ('reserved','attached');return old;
 end if;
 if new.token is distinct from old.token or new.updated_at is distinct from old.updated_at or new.profile_id is distinct from old.profile_id or new.role is distinct from old.role or new.state<>'active' or new.account_id is distinct from old.account_id or new.expires_at is distinct from old.expires_at then
  update kx_sport_id_private.portraits_v1 set state='retired',retired_at=clock_timestamp(),delete_after=greatest(clock_timestamp(),reserved_until+interval '15 minutes') where card_id=old.id and state in ('reserved','attached');
 end if;
 return new;
end $$;
revoke all on function kx_sport_id_private.portrait_card_change_v1() from public,anon,authenticated;
create trigger kx_sid_portrait_card_change_v1 before update or delete on kx_sport_id_private.cards for each row execute function kx_sport_id_private.portrait_card_change_v1();

-- Requires verified scheduled maintenance before opening the feature. Retired objects
-- are unreadable immediately; physical deletion is delayed beyond reservation+grace.
-- No reactivation if account/profile eligibility is lost. No deletion of a live ref.
create function public.kx_sid_portrait_cleanup_candidates_v1(p_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 update kx_sport_id_private.portraits_v1 r set state='retired',retired_at=clock_timestamp(),delete_after=greatest(clock_timestamp(),reserved_until+interval '15 minutes')
 where r.state in ('reserved','attached') and r.id in(select q.id from kx_sport_id_private.portraits_v1 q where (q.state='reserved' and q.reserved_until<=clock_timestamp()) or (q.state='attached' and not exists(select 1 from kx_sport_id_private.cards c join public.kombax_account_private_r117 a on a.perfil_id=c.account_id where c.id=q.card_id and c.account_id=q.account_id and c.token=q.token_at_consent and c.updated_at=q.revision_at_consent and c.profile_id is not distinct from q.profile_id and c.role=q.role_at_consent and a.fecha_nacimiento<=(current_date-interval '18 years')::date and (kx_sport_id_private.verify(c.token)->>'valid')='true')) order by q.consent_at limit least(100,greatest(1,coalesce(p_limit,25))));
 return coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'key',r.object_key)) from (select id,object_key from kx_sport_id_private.portraits_v1 where state='retired' and delete_after<=clock_timestamp() order by delete_after limit least(100,greatest(1,coalesce(p_limit,25)))) r),'[]'::jsonb);
end $$;
create function public.kx_sid_portrait_cleanup_confirm_v1(p_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare r kx_sport_id_private.portraits_v1;
begin
 select * into r from kx_sport_id_private.portraits_v1 where id=p_id for update;
 if not found or r.state not in ('retired','deleted') or r.delete_after>clock_timestamp() then return false;end if;
 if exists(select 1 from storage.objects where bucket_id='kx-sport-id-portrait-v1' and name=r.object_key) then return false;end if;
 update kx_sport_id_private.portraits_v1 set state='deleted',deleted_at=coalesce(deleted_at,clock_timestamp()) where id=r.id;
 return true;
end $$;
revoke all on function public.kx_sid_portrait_read_v1(uuid,uuid,uuid,uuid,timestamptz),public.kx_sid_portrait_reserve_v1(uuid,uuid,uuid,uuid,timestamptz,uuid,uuid,text,text,integer),public.kx_sid_portrait_attach_v1(uuid,uuid,uuid,uuid,timestamptz,uuid),public.kx_sid_portrait_remove_v1(uuid,uuid,uuid,uuid,timestamptz,uuid),public.kx_sid_portrait_cleanup_candidates_v1(integer),public.kx_sid_portrait_cleanup_confirm_v1(uuid) from public,anon,authenticated;
grant execute on function public.kx_sid_portrait_read_v1(uuid,uuid,uuid,uuid,timestamptz),public.kx_sid_portrait_reserve_v1(uuid,uuid,uuid,uuid,timestamptz,uuid,uuid,text,text,integer),public.kx_sid_portrait_attach_v1(uuid,uuid,uuid,uuid,timestamptz,uuid),public.kx_sid_portrait_remove_v1(uuid,uuid,uuid,uuid,timestamptz,uuid),public.kx_sid_portrait_cleanup_candidates_v1(integer),public.kx_sid_portrait_cleanup_confirm_v1(uuid) to service_role;
commit;
