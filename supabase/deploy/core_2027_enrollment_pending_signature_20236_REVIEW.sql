-- Persist the canonical unsigned enrollment; hand over a fresh, one-use link later.
-- Requires core_2027_member_enrollment_sheet_20235_REVIEW.sql; compatible with ES-20235.2.
begin;
do $$
declare c text; n int; d text; next_d text;
begin
 select count(*),min(conname) into n,c from pg_constraint where conrelid='kx_enrollment_sheet_private.records'::regclass and contype='c' and pg_get_constraintdef(oid) like '%state%pending%token_hash%IS NOT NULL%';
 if n<>1 then raise exception 'ENROLLMENT_PENDING_SOURCE_DRIFT';end if;
 execute format('alter table kx_enrollment_sheet_private.records drop constraint %I',c);
end$$;
alter table kx_enrollment_sheet_private.records add constraint enrollment_token_pending_only check(state='pending' or token_hash is null);
alter table kx_enrollment_sheet_private.records add column handover_by uuid,add column handover_at timestamptz;
create table kx_enrollment_sheet_private.used_tokens(
 token_hash text primary key check(token_hash~'^[a-f0-9]{64}$'),
 record_id uuid not null references kx_enrollment_sheet_private.records(id) on delete cascade,
 issued_at timestamptz not null default now()
);
alter table kx_enrollment_sheet_private.used_tokens enable row level security;
revoke all on kx_enrollment_sheet_private.used_tokens from public,anon,authenticated,service_role;
insert into kx_enrollment_sheet_private.used_tokens(token_hash,record_id,issued_at)
select token_hash,id,prepared_at from kx_enrollment_sheet_private.records where token_hash is not null;
create function kx_enrollment_sheet_private.register_token() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.token_hash is not null and (TG_OP='INSERT' or new.token_hash is distinct from old.token_hash) then
  insert into kx_enrollment_sheet_private.used_tokens(token_hash,record_id) values(new.token_hash,new.id);
 end if;
 return new;
end$$;
create trigger kx_enrollment_sheet_register_token after insert or update of token_hash on kx_enrollment_sheet_private.records for each row execute function kx_enrollment_sheet_private.register_token();
revoke all on function kx_enrollment_sheet_private.register_token() from public,anon,authenticated,service_role;
create or replace function kx_enrollment_sheet_private.projection(r kx_enrollment_sheet_private.records, full_record boolean) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',r.id,'state',case when r.state='pending' and r.token_hash is not null and r.expires_at<=now() then 'expired' else r.state end,'prepared_at',r.prepared_at,'expires_at',r.expires_at,'signed_at',r.signed_at,'title',r.snapshot->>'title','version',r.snapshot->>'version','member_name',r.snapshot->>'member_name','pdf_hash',r.pdf_hash,'pdf_archived_at',r.pdf_archived_at,'link_active',r.state='pending' and r.token_hash is not null and r.expires_at>now(),'resumed',r.handover_by is not null)
 || case when full_record then jsonb_build_object('snapshot',r.snapshot,'snapshot_hash',r.snapshot_hash,'signer',r.signer,'strokes',r.strokes,'evidence_hash',r.evidence_hash) else '{}'::jsonb end
$$;
-- Keep original preparer; the actor who actually handed the new link to the
-- checked signer must still have active access at guest open and signature.
do $$
declare d text; next_d text;
begin
 select pg_get_functiondef('kx_enrollment_sheet_private.guest_record(text)'::regprocedure) into d;
 next_d:=replace(d,'x.prepared_by', 'coalesce(x.handover_by,x.prepared_by)');
 if d=next_d or position('manager(x.club_id,coalesce(x.handover_by,x.prepared_by))' in next_d)=0 or position('active_account(coalesce(x.handover_by,x.prepared_by))' in next_d)=0 then raise exception 'ENROLLMENT_PENDING_SOURCE_DRIFT';end if;
 execute next_d;
 select pg_get_functiondef('public.app_kx_enrollment_sheet_sign_20235(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean)'::regprocedure) into d;
 next_d:=replace(d,'r.prepared_by','coalesce(r.handover_by,r.prepared_by)');
 if d=next_d or position('manager(r.club_id,coalesce(r.handover_by,r.prepared_by))' in next_d)=0 or position('active_account(coalesce(r.handover_by,r.prepared_by))' in next_d)=0 then raise exception 'ENROLLMENT_PENDING_SOURCE_DRIFT';end if;
 execute next_d;
end$$;
create function public.app_kx_enrollment_sheet_draft_20236(p_club uuid,p_member uuid,p_id uuid,p_settings jsonb,p_replace uuid,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare s jsonb; h text; r kx_enrollment_sheet_private.records; existing uuid;
begin
 if kx_event_publication_private.session_live() is not true or kx_enrollment_sheet_private.manager(p_club,auth.uid()) is not true or p_id is null or p_confirm is not true then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 perform 1 from public.socios where club_id=p_club and id=p_member and estado in('activo','prealta') for update;
 if not found then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 s:=kx_enrollment_sheet_private.snapshot(p_club,p_member,p_settings);h:=kx_enrollment_sheet_private.hash(s);
 select * into r from kx_enrollment_sheet_private.records where id=p_id;
 if found then
  if r.club_id<>p_club or r.socio_id<>p_member or r.prepared_by<>auth.uid() or r.snapshot_hash<>h or r.state<>'pending' then raise exception 'ENROLLMENT_SHEET_CONFLICT';end if;
  return kx_enrollment_sheet_private.projection(r,true);
 end if;
 select id into existing from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and state='pending' for update;
 if existing is distinct from p_replace then raise exception 'ENROLLMENT_SHEET_CONFLICT';end if;
 if (select count(*) from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and prepared_at>now()-interval '1 day')>=10 then raise exception 'ENROLLMENT_SHEET_LIMIT';end if;
 if existing is not null then update kx_enrollment_sheet_private.records set state='cancelled',token_hash=null where id=existing;end if;
 insert into kx_enrollment_sheet_private.records(id,club_id,socio_id,prepared_by,snapshot,snapshot_hash,token_hash,expires_at) values(p_id,p_club,p_member,auth.uid(),s,h,null,now()) returning * into r;
 return kx_enrollment_sheet_private.projection(r,true);
end$$;
create function public.app_kx_enrollment_sheet_resume_20236(p_club uuid,p_member uuid,p_id uuid,p_snapshot_hash text,p_token_hash text,p_identity_checked boolean,p_confirm boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare r kx_enrollment_sheet_private.records;s public.socios;a uuid:=auth.uid();
begin
 if kx_event_publication_private.session_live() is not true or kx_enrollment_sheet_private.manager(p_club,a) is not true or p_id is null or p_snapshot_hash is null or p_snapshot_hash!~'^[a-f0-9]{64}$' or p_token_hash is null or p_token_hash!~'^[a-f0-9]{64}$' or p_identity_checked is not true or p_confirm is not true then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 select * into s from public.socios where club_id=p_club and id=p_member and estado in('activo','prealta') for update;
 if not found then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 perform 1 from public.miembros_club m where m.club_id=p_club and m.perfil_id=a and m.activo and (m.rol::text in ('direccion','secretaria','coordinacion') or m.coordinacion is true) for share;
 if not found or kx_fed_event_transfer_private.active_account(a) is not true or kx_event_publication_private.session_live() is not true then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 select * into r from kx_enrollment_sheet_private.records where club_id=p_club and socio_id=p_member and id=p_id and state='pending' for update;
 if not found or r.snapshot_hash<>p_snapshot_hash or s.fecha_nacimiento::text is distinct from r.snapshot->>'dob' or concat_ws(' ',s.nombre,s.apellidos) is distinct from r.snapshot->>'member_name' or (s.fecha_nacimiento>(current_date-interval '18 years')::date) is distinct from (r.snapshot->>'minor')::boolean then raise exception 'ENROLLMENT_SHEET_CONFLICT';end if;
 if r.token_hash=p_token_hash and r.handover_by=a and r.expires_at>now() then return kx_enrollment_sheet_private.projection(r,true);end if;
 if exists(select 1 from kx_enrollment_sheet_private.used_tokens where token_hash=p_token_hash) then raise exception 'ENROLLMENT_SHEET_CONFLICT';end if;
 if (select count(*) from kx_enrollment_sheet_private.used_tokens where record_id=p_id and issued_at>now()-interval '1 day')>=20 then raise exception 'ENROLLMENT_SHEET_LIMIT';end if;
 update kx_enrollment_sheet_private.records set token_hash=p_token_hash,handover_by=a,handover_at=now(),expires_at=now()+interval '20 minutes' where id=r.id returning * into r;
 return kx_enrollment_sheet_private.projection(r,true);
end$$;
create function public.app_kx_enrollment_sheet_pending_list_20236(p_club uuid,p_member uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if kx_event_publication_private.session_live() is not true or kx_enrollment_sheet_private.manager(p_club,auth.uid()) is not true or (p_member is not null and not exists(select 1 from public.socios where club_id=p_club and id=p_member)) then raise exception 'ENROLLMENT_SHEET_DENIED' using errcode='42501';end if;
 return (select coalesce(jsonb_agg(kx_enrollment_sheet_private.projection(r,false)||jsonb_build_object('member_id',r.socio_id) order by (r.state='pending') desc,r.prepared_at desc,r.id),'[]') from (select * from kx_enrollment_sheet_private.records where club_id=p_club and (socio_id=p_member or (p_member is null and state in('pending','signed'))) order by (state='pending') desc,prepared_at desc,id limit 100) r);
end$$;
revoke all on function public.app_kx_enrollment_sheet_draft_20236(uuid,uuid,uuid,jsonb,uuid,boolean),public.app_kx_enrollment_sheet_resume_20236(uuid,uuid,uuid,text,text,boolean,boolean),public.app_kx_enrollment_sheet_pending_list_20236(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_enrollment_sheet_draft_20236(uuid,uuid,uuid,jsonb,uuid,boolean),public.app_kx_enrollment_sheet_resume_20236(uuid,uuid,uuid,text,text,boolean,boolean),public.app_kx_enrollment_sheet_pending_list_20236(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
