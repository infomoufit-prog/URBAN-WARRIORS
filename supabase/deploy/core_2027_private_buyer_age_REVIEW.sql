-- STAGED. Preserve the existing strict 18+ checkout rule; no public profile required.
-- Reuse private buyer identity verification (R627) and the existing verification bucket.
-- A self-declared DOB or adult declaration is not proof of adulthood.
begin;
create table if not exists private.kx_core_buyer_age_verification(
 request_id uuid primary key references kombax_marketplace.buyer_identity_requests(id) on delete cascade,
 account_id uuid not null references public.perfiles(id) on delete cascade,
 verified_dob date not null,
 verified_by uuid references public.perfiles(id) on delete set null,
 verified_at timestamptz not null default now()
);
alter table private.kx_core_buyer_age_verification enable row level security;
revoke all on private.kx_core_buyer_age_verification from public,anon,authenticated;

create or replace function public.app_kx_core_buyer_review_with_age(p_identity_request_id uuid,p_status text,p_note text,p_request_id uuid,p_verified_dob date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();r kombax_marketplace.buyer_identity_requests;v_out jsonb;v_dob date;
begin
 if uid is null or not public.app_kombax_es_platform_admin_v055() then raise exception 'PLATFORM_OWNER_REQUIRED';end if;
 select * into r from kombax_marketplace.buyer_identity_requests where id=p_identity_request_id for update;
 if r.id is null or r.user_id=uid then raise exception 'BUYER_IDENTITY_REQUEST_NOT_FOUND';end if;
 if p_verified_dob is not null then
  if p_status<>'verified' or p_verified_dob>(current_date-interval '18 years')::date or p_verified_dob<current_date-interval '120 years' then raise exception 'KOMBAX_PURCHASE_ADULT_REQUIRED';end if;
  select d.fecha_nacimiento into v_dob from public.kombax_account_private_r117 d where d.perfil_id=r.user_id for share;
  if v_dob is distinct from p_verified_dob then raise exception 'KOMBAX_PURCHASE_AGE_DATA_CONFLICT';end if;
  if not exists(select 1 from kombax_marketplace.buyer_identity_documents d where d.request_id=r.id and d.status='active' and d.document_type='identity') then raise exception 'BUYER_IDENTITY_DOCUMENT_REQUIRED';end if;
 end if;
 v_out:=public.app_kombax_marketplace_owner_buyer_review_r627(p_identity_request_id,p_status,p_note,p_request_id);
 if coalesce((v_out->>'reused')::boolean,false) then return v_out;end if;
 if p_verified_dob is not null then
  insert into private.kx_core_buyer_age_verification(request_id,account_id,verified_dob,verified_by,verified_at) values(r.id,r.user_id,p_verified_dob,uid,now())
  on conflict(request_id) do update set verified_dob=excluded.verified_dob,verified_by=excluded.verified_by,verified_at=excluded.verified_at;
  insert into public.kombax_actor_audit(actor_perfil_id,accion,objeto_tipo,objeto_id,detalle) values(uid,'commerce.buyer.age.verified','buyer_identity_request',r.id,jsonb_build_object('adult_verified',true));
 else
  -- A fresh review without adult proof invalidates prior proof, but not the buyer's identity or records.
  delete from private.kx_core_buyer_age_verification where request_id=r.id;
 end if;
 return v_out||jsonb_build_object('age_verified',p_verified_dob is not null);
end $$;
revoke all on function public.app_kx_core_buyer_review_with_age(uuid,text,text,uuid,date) from public,anon,authenticated;
grant execute on function public.app_kx_core_buyer_review_with_age(uuid,text,text,uuid,date) to authenticated;

create or replace function kombax_marketplace.checkout_adult_status_r629(p_user_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_count integer;v_distinct integer;v_minor boolean;v_future boolean;v_dob date;v_private date;v_age integer;
begin
 if p_user_id is null then return jsonb_build_object('eligible',false,'status','auth_required','reason','KOMBAX_AUTH_REQUIRED');end if;
 if not exists(select 1 from public.perfiles p where p.id=p_user_id) then return jsonb_build_object('eligible',false,'status','profile_required','reason','KOMBAX_PROFILE_REQUIRED');end if;
 select d.fecha_nacimiento into v_private from public.kombax_account_private_r117 d where d.perfil_id=p_user_id;
 with dates as (
  select s.fecha_nacimiento dob from public.socios s where s.perfil_id=p_user_id and s.fecha_nacimiento is not null
  union all select d.fecha_nacimiento_verificada dob from public.perfiles_kombax_directos d where d.perfil_id=p_user_id and d.fecha_nacimiento_verificada is not null
  union all select v.verified_dob from private.kx_core_buyer_age_verification v join kombax_marketplace.buyer_identity_requests r on r.id=v.request_id and r.user_id=v.account_id
   where v.account_id=p_user_id and v.verified_dob=v_private and r.status='verified' and r.reviewed_at<=v.verified_at
    and exists(select 1 from kombax_marketplace.buyer_identity_documents d where d.request_id=r.id and d.status='active' and d.document_type='identity')
 ) select count(*),count(distinct dob),bool_or(dob>current_date),bool_or(dob>(current_date-interval '18 years')::date),max(dob)
 into v_count,v_distinct,v_future,v_minor,v_dob from dates;
 if v_future or v_distinct>1 or (v_count>0 and v_private is not null and v_private<>v_dob) then return jsonb_build_object('eligible',false,'status','age_conflict','reason','KOMBAX_PURCHASE_AGE_DATA_CONFLICT','minimum_age',18);end if;
 if v_minor or (v_private is not null and v_private>(current_date-interval '18 years')::date) then return jsonb_build_object('eligible',false,'status','minor','reason','KOMBAX_PURCHASE_ADULT_REQUIRED','minimum_age',18);end if;
 if v_count=0 then return jsonb_build_object('eligible',false,'status','age_unverified','reason','KOMBAX_PURCHASE_AGE_VERIFICATION_REQUIRED','minimum_age',18);end if;
 v_age:=extract(year from age(current_date,v_dob))::integer;
 return jsonb_build_object('eligible',true,'status','adult','reason',null,'minimum_age',18,'age',v_age);
end $$;
revoke all on function kombax_marketplace.checkout_adult_status_r629(uuid) from public,anon,authenticated;
-- R63 UI preflight must agree with the existing R629 checkout enforcement.
create or replace function public.app_kombax_commercial_purchase_eligibility_r63()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid(); v_age jsonb;
begin
 if uid is null then raise exception 'AUTH_REQUIRED';end if;
 v_age:=kombax_marketplace.checkout_adult_status_r629(uid);
 return v_age||jsonb_build_object('age_status',kombax_compliance.commercial_age_status_r63(uid),'rule','KOMBAX_PURCHASE_18_PLUS_R629');
end $$;
revoke all on function public.app_kombax_commercial_purchase_eligibility_r63() from public,anon;
grant execute on function public.app_kombax_commercial_purchase_eligibility_r63() to authenticated;
notify pgrst,'reload schema';
commit;
-- Existing verified member/direct DOB still works; a buyer's public profile is not required.
-- No Stripe/price/ticket/seller changes; no new upload collection or public DOB exposure.
