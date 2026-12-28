-- REVIEW only: independent sport-purpose verification referral; no payment/buyer dependency.
-- This does not grant document download, change athlete/public profiles, or activate any public surface.
begin;
create table kx_club_fighter_private.sport_doc_age_config(singleton boolean primary key default true check(singleton),enabled boolean not null default false);
insert into kx_club_fighter_private.sport_doc_age_config values(true,false);
alter table kx_club_fighter_private.sport_doc_age_config enable row level security;
revoke all on kx_club_fighter_private.sport_doc_age_config from public,anon,authenticated,service_role;
create table kx_club_fighter_private.sport_doc_age_referrals (
 account_id uuid primary key references public.perfiles(id) on delete cascade,
 case_ref uuid not null unique default gen_random_uuid(),
 grant_id uuid not null references kx_club_fighter_private.publication_grants(id),
 document_id uuid not null, document_fingerprint bytea not null, account_dob_updated_at timestamptz not null,
 policy_version text not null check(policy_version='sport-document-age-review-20237-v1'),
 state text not null check(state in ('pending','approved','revoked')),
 revision bigint not null check(revision>0), authorized_at timestamptz not null default now(),
 reviewed_by uuid references public.perfiles(id) on delete set null,reviewed_at timestamptz,expires_at timestamptz,revoked_at timestamptz,
 check(state<>'approved' or (reviewed_by is not null and reviewed_at>=authorized_at and expires_at>reviewed_at and expires_at<=reviewed_at+interval '1 year')),
 check(state<>'revoked' or revoked_at is not null)
);
alter table kx_club_fighter_private.sport_doc_age_referrals enable row level security;
revoke all on kx_club_fighter_private.sport_doc_age_referrals from public,anon,authenticated,service_role;
create table kx_club_fighter_private.sport_doc_age_audit (
 id uuid primary key default gen_random_uuid(),account_id uuid not null references public.perfiles(id) on delete cascade,
 revision bigint not null,actor uuid references public.perfiles(id) on delete set null,
 action text not null check(action in ('request','approve','revoke')),created_at timestamptz not null default now(),unique(account_id,revision)
);
alter table kx_club_fighter_private.sport_doc_age_audit enable row level security;
revoke all on kx_club_fighter_private.sport_doc_age_audit from public,anon,authenticated,service_role;
-- This hash binds the archive object metadata, not proof contents or document authenticity.
-- Only the restricted private table sees it; no path or digest is returned to UI.
create function kx_club_fighter_private.sport_doc_age_fingerprint(p_account uuid,p_grant uuid,p_document uuid) returns bytea language sql stable security definer set search_path='' as $$
 select sha256(convert_to(concat_ws('|',d.id::text,d.club_id::text,d.socio_id::text,d.tipo,d.storage_path,d.mime_type,d.tamano_bytes::text,d.creado_en::text,coalesce(d.fecha_documento::text,''),o.id::text,coalesce(o.version,''),o.updated_at::text,coalesce(o.metadata::text,'')),'UTF8'))
 from public.documentos_socios d join kx_club_fighter_private.publication_grants g on g.id=p_grant and g.club_id=d.club_id and g.socio_id=d.socio_id and g.account_id=p_account
 join storage.objects o on o.bucket_id='member-documents' and o.name=d.storage_path and o.archived_at is null and not coalesce(o.is_delete_marker,false) and o.updated_at is not null
 join storage.buckets b on b.id=o.bucket_id and not b.public
 where d.id=p_document and split_part(d.storage_path,'/',1)=d.club_id::text and split_part(d.storage_path,'/',2)=d.socio_id::text and d.estado='vigente' and d.ciclo_estado='activo' and d.reemplazado_por is null
 and lower(trim(d.tipo)) in ('identidad','identificacion','documento_identidad','dni','nie','pasaporte')
 and d.mime_type in ('application/pdf','image/jpeg','image/png') and d.tamano_bytes>0 and nullif(trim(d.storage_path),'') is not null
 and kx_club_fighter_private.grant_current(g.id)
$$;
create function kx_club_fighter_private.sport_doc_age_account_epoch(p_account uuid) returns timestamptz language sql stable security definer set search_path='' as $$
 select a.actualizado_en from public.kombax_account_private_r117 a where a.perfil_id=p_account and a.fecha_nacimiento between (current_date-interval '120 years')::date and (current_date-interval '18 years')::date and kx_sport_record_private.account_live(p_account)
 and not exists(select 1 from public.socios s where s.perfil_id=p_account and s.estado='activo' and s.fecha_nacimiento is not null and s.fecha_nacimiento<>a.fecha_nacimiento)
 and not exists(select 1 from public.perfiles_kombax_directos dp where dp.perfil_id=p_account and dp.estado='activo' and dp.fecha_nacimiento_verificada is not null and dp.fecha_nacimiento_verificada<>a.fecha_nacimiento)
$$;
create function kx_club_fighter_private.sport_doc_age_current(p_account uuid,p_grant uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from kx_club_fighter_private.sport_doc_age_referrals r where r.account_id=p_account and r.grant_id=p_grant and r.state='approved' and r.revoked_at is null and r.expires_at>now() and
 exists(select 1 from kx_club_fighter_private.sport_doc_age_config where singleton and enabled)
 and r.account_dob_updated_at=kx_club_fighter_private.sport_doc_age_account_epoch(p_account)
 and r.document_fingerprint=kx_club_fighter_private.sport_doc_age_fingerprint(p_account,p_grant,r.document_id))
$$;
create function kx_club_fighter_private.sport_doc_age_status(p_account uuid,p_grant uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('account',p_account,'grant',p_grant,'revision',coalesce(r.revision,0),'state',case when r.grant_id=p_grant then r.state else 'none' end,
 'current',kx_club_fighter_private.sport_doc_age_current(p_account,p_grant),'document',case when r.grant_id=p_grant then r.document_id else null end,'case_ref',case when r.grant_id=p_grant then r.case_ref else null end,
 'enabled',exists(select 1 from kx_club_fighter_private.sport_doc_age_config where singleton and enabled),
 'review_ready',coalesce(r.grant_id=p_grant and r.state='pending' and r.account_dob_updated_at=kx_club_fighter_private.sport_doc_age_account_epoch(p_account) and r.document_fingerprint=kx_club_fighter_private.sport_doc_age_fingerprint(p_account,p_grant,r.document_id),false))
 from (select 1) x left join kx_club_fighter_private.sport_doc_age_referrals r on r.account_id=p_account
$$;
create function public.kx_sport_doc_age_holder_read_20237(p_grant uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid();
begin
 if u is null or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(u) or not exists(select 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.account_id=u) then raise exception 'SPORT_DOC_AGE_HOLDER_REQUIRED';end if;
 return kx_club_fighter_private.sport_doc_age_status(u,p_grant)||jsonb_build_object('documents',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'kind',d.tipo,'date',d.fecha_documento) order by d.creado_en desc,d.id) from public.documentos_socios d join kx_club_fighter_private.publication_grants g on g.id=p_grant and g.account_id=u and g.club_id=d.club_id and g.socio_id=d.socio_id
 where kx_club_fighter_private.sport_doc_age_fingerprint(u,p_grant,d.id) is not null), '[]'::jsonb));
end$$;
create function public.kx_sport_doc_age_holder_request_20237(p_grant uuid,p_revision bigint,p_document uuid,p_policy text,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r kx_club_fighter_private.sport_doc_age_referrals;f bytea;epoch timestamptz;n bigint;
begin
 if u is null or not kx_event_publication_private.session_live() or not kx_sport_record_private.account_live(u) or p_confirm is distinct from true or p_policy is distinct from 'sport-document-age-review-20237-v1' then raise exception 'SPORT_DOC_AGE_HOLDER_REQUIRED';end if;
 perform 1 from kx_club_fighter_private.sport_doc_age_config where singleton and enabled for share;if not found then raise exception 'SPORT_DOC_AGE_DISABLED';end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,702));
 perform 1 from kx_club_fighter_private.publication_grants g where g.id=p_grant and g.account_id=u for share;if not found or not kx_club_fighter_private.grant_current(p_grant) then raise exception 'SPORT_DOC_AGE_SCOPE_REQUIRED';end if;
 f:=kx_club_fighter_private.sport_doc_age_fingerprint(u,p_grant,p_document);epoch:=kx_club_fighter_private.sport_doc_age_account_epoch(u);
 if f is null or epoch is null then raise exception 'SPORT_DOC_AGE_SOURCE_REQUIRED';end if;
 select * into r from kx_club_fighter_private.sport_doc_age_referrals where account_id=u for update;
 if p_revision is distinct from coalesce(r.revision,0) then raise exception 'SPORT_DOC_AGE_STALE';end if;
 if r.state='pending' and r.grant_id=p_grant and r.document_id=p_document and r.document_fingerprint=f and r.account_dob_updated_at=epoch then return public.kx_sport_doc_age_holder_read_20237(p_grant);end if;
 if kx_club_fighter_private.sport_doc_age_current(u,p_grant) then raise exception 'SPORT_DOC_AGE_ALREADY_VERIFIED';end if;n:=p_revision+1;
 insert into kx_club_fighter_private.sport_doc_age_referrals(account_id,grant_id,document_id,document_fingerprint,account_dob_updated_at,policy_version,state,revision) values(u,p_grant,p_document,f,epoch,p_policy,'pending',n)
 on conflict(account_id) do update set grant_id=excluded.grant_id,document_id=excluded.document_id,document_fingerprint=excluded.document_fingerprint,account_dob_updated_at=excluded.account_dob_updated_at,state='pending',case_ref=gen_random_uuid(),revision=excluded.revision,authorized_at=now(),reviewed_by=null,reviewed_at=null,expires_at=null,revoked_at=null;
 insert into kx_club_fighter_private.sport_doc_age_audit(account_id,revision,actor,action) values(u,n,u,'request');
 return public.kx_sport_doc_age_holder_read_20237(p_grant);
end$$;
create function public.kx_sport_doc_age_owner_queue_20237(p_offset integer default 0,p_limit integer default 30) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_club_fighter_private.member_age_owner() then raise exception 'SPORT_DOC_AGE_OWNER_REQUIRED';end if;
 if not exists(select 1 from kx_club_fighter_private.sport_doc_age_config where singleton and enabled) then return '[]'::jsonb;end if;
 return coalesce((select jsonb_agg(to_jsonb(x)) from (select r.account_id as account,r.grant_id as "grant",r.case_ref,r.revision,r.state,kx_club_fighter_private.sport_doc_age_current(r.account_id,r.grant_id) as current from kx_club_fighter_private.sport_doc_age_referrals r where r.account_id<>auth.uid() and r.state in ('pending','approved') order by r.authorized_at,r.account_id limit greatest(1,least(coalesce(p_limit,30),50)) offset greatest(0,least(coalesce(p_offset,0),10000))) x),'[]'::jsonb);
end$$;
create function public.kx_sport_doc_age_owner_read_20237(p_account uuid,p_grant uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not kx_club_fighter_private.member_age_owner() or p_account=auth.uid() or not exists(select 1 from kx_club_fighter_private.sport_doc_age_referrals r where r.account_id=p_account and r.grant_id=p_grant) then raise exception 'SPORT_DOC_AGE_OWNER_REQUIRED';end if;
 return kx_club_fighter_private.sport_doc_age_status(p_account,p_grant);
end$$;
create function public.kx_sport_doc_age_owner_approve_20237(p_account uuid,p_grant uuid,p_revision bigint,p_document uuid,p_verified_dob date,p_expires_at timestamptz,p_policy text,p_original_checked boolean,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r kx_club_fighter_private.sport_doc_age_referrals;dob date;
begin
 if not kx_club_fighter_private.member_age_owner() or p_account is null or p_account=u or p_original_checked is distinct from true or p_confirm is distinct from true or p_policy is distinct from 'sport-document-age-review-20237-v1' then raise exception 'SPORT_DOC_AGE_OWNER_REQUIRED';end if;
 perform 1 from kx_club_fighter_private.sport_doc_age_config where singleton and enabled for share;if not found then raise exception 'SPORT_DOC_AGE_DISABLED';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text,702));
 select * into r from kx_club_fighter_private.sport_doc_age_referrals where account_id=p_account and grant_id=p_grant for update;
 if not found or r.state<>'pending' or p_revision is distinct from r.revision or p_document is distinct from r.document_id then raise exception 'SPORT_DOC_AGE_STALE';end if;
 select a.fecha_nacimiento into dob from public.kombax_account_private_r117 a where a.perfil_id=p_account for share;
 -- Reviewer enters date from original checked evidence; no value is copied to referral/audit or returned.
 if dob is null or dob is distinct from p_verified_dob or r.account_dob_updated_at is distinct from kx_club_fighter_private.sport_doc_age_account_epoch(p_account) or r.document_fingerprint is distinct from kx_club_fighter_private.sport_doc_age_fingerprint(p_account,p_grant,p_document) or p_expires_at is null or p_expires_at<=now() or p_expires_at>now()+interval '1 year' then raise exception 'SPORT_DOC_AGE_SOURCE_REQUIRED';end if;
 update kx_club_fighter_private.sport_doc_age_referrals set state='approved',reviewed_by=u,reviewed_at=now(),expires_at=p_expires_at,revision=revision+1 where account_id=p_account;
 insert into kx_club_fighter_private.sport_doc_age_audit(account_id,revision,actor,action) values(p_account,r.revision+1,u,'approve');
 return public.kx_sport_doc_age_owner_read_20237(p_account,p_grant);
end$$;
create function public.kx_sport_doc_age_revoke_20237(p_account uuid,p_revision bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid();r kx_club_fighter_private.sport_doc_age_referrals;
begin
 if p_account is null or not(coalesce(u=p_account and kx_event_publication_private.session_live() and kx_sport_record_private.account_live(u),false) or kx_club_fighter_private.member_age_owner()) then raise exception 'SPORT_DOC_AGE_REVOKE_FORBIDDEN';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text,702));
 select * into r from kx_club_fighter_private.sport_doc_age_referrals where account_id=p_account for update;
 if not found or r.revision is distinct from p_revision then raise exception 'SPORT_DOC_AGE_STALE';end if;if r.state='revoked' then return true;end if;
 update kx_club_fighter_private.sport_doc_age_referrals set state='revoked',revoked_at=now(),revision=revision+1 where account_id=p_account;
 insert into kx_club_fighter_private.sport_doc_age_audit(account_id,revision,actor,action) values(p_account,p_revision+1,u,'revoke');return true;
end$$;
revoke all on function kx_club_fighter_private.sport_doc_age_fingerprint(uuid,uuid,uuid),kx_club_fighter_private.sport_doc_age_account_epoch(uuid),kx_club_fighter_private.sport_doc_age_current(uuid,uuid),kx_club_fighter_private.sport_doc_age_status(uuid,uuid),public.kx_sport_doc_age_holder_read_20237(uuid),public.kx_sport_doc_age_holder_request_20237(uuid,bigint,uuid,text,boolean),public.kx_sport_doc_age_owner_queue_20237(integer,integer),public.kx_sport_doc_age_owner_read_20237(uuid,uuid),public.kx_sport_doc_age_owner_approve_20237(uuid,uuid,bigint,uuid,date,timestamptz,text,boolean,boolean),public.kx_sport_doc_age_revoke_20237(uuid,bigint) from public,anon,authenticated,service_role;
grant execute on function public.kx_sport_doc_age_holder_read_20237(uuid),public.kx_sport_doc_age_holder_request_20237(uuid,bigint,uuid,text,boolean),public.kx_sport_doc_age_owner_queue_20237(integer,integer),public.kx_sport_doc_age_owner_read_20237(uuid,uuid),public.kx_sport_doc_age_owner_approve_20237(uuid,uuid,bigint,uuid,date,timestamptz,text,boolean,boolean),public.kx_sport_doc_age_revoke_20237(uuid,bigint) to authenticated;
notify pgrst,'reload schema';
commit;
