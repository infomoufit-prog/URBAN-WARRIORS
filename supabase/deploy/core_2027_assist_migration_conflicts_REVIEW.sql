-- Additive, review before production. Existing migration RPC remains compatible.
begin;
create or replace function public.app_kx_migration_conflicts_v1(p_ticket_id text,p_records jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v_ticket kombax_customer_ops.tickets%rowtype; v_club uuid; v_row jsonb; f jsonb; src text; v_name text; v_surname text; v_email text; v_birth text; v_result jsonb:='[]'::jsonb;
begin
 if v_uid is null or not exists(select 1 from auth.users u where u.id=v_uid and u.deleted_at is null and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())) then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 if jsonb_typeof(p_records) is distinct from 'array' or jsonb_array_length(p_records) not between 1 and 200 then raise exception 'MIGRATION_IMPORT_INPUT_INVALID';end if;
 select * into v_ticket from kombax_customer_ops.tickets t where t.ticket_id=p_ticket_id and t.user_ref=v_uid and t.category='MIGRATION';
 if not found or v_ticket.tenant_ref !~ '^club:[0-9a-fA-F-]{36}$' then raise exception 'MIGRATION_IMPORT_ACCESS_DENIED' using errcode='42501';end if;
 v_club:=split_part(v_ticket.tenant_ref,':',2)::uuid;
 if not exists(select 1 from public.clubes c where c.id=v_club and c.activo) or not kombax_ai_ops.migration_access_allowed(v_uid,v_ticket.tenant_ref) or not public.tiene_rol_club(v_club,'direccion','secretaria','economia') then raise exception 'MIGRATION_IMPORT_ACCESS_DENIED' using errcode='42501';end if;
 for v_row in select value from jsonb_array_elements(p_records) loop
   if coalesce(v_row->>'kind','')<>'student' or coalesce((v_row->>'selected')::boolean,true)=false then continue; end if;
   if not public.tiene_rol_club(v_club,'direccion','secretaria') then raise exception 'MIGRATION_STUDENT_ROLE_REQUIRED' using errcode='42501';end if;
   src:=left(coalesce(v_row->>'source_ref',''),160);f:=coalesce(v_row->'fields','{}'::jsonb);
   if not exists(select 1 from kombax_customer_ops.migration_file_analysis a cross join lateral jsonb_array_elements(coalesce(a.structured_preview->'records','[]'::jsonb)) r where a.ticket_id=p_ticket_id and a.user_ref=v_uid and r->>'source_ref'=src and r->>'kind'='student') then raise exception 'MIGRATION_SOURCE_ROW_NOT_FOUND';end if;
   if exists(select 1 from kombax_customer_ops.migration_imported_records_v271 r where r.ticket_id=p_ticket_id and r.source_ref=src and r.user_ref=v_uid) then continue;end if;
   v_name:=lower(btrim(left(coalesce(f->>'name',''),200)));v_surname:=lower(btrim(left(coalesce(f->>'surname',''),200)));v_email:=lower(btrim(left(coalesce(f->>'email',''),320)));v_birth:=left(coalesce(f->>'birth_date',''),10);
   if exists(select 1 from public.socios s where s.club_id=v_club and
       ((v_email<>'' and lower(btrim(s.email))=v_email)
       or (v_name<>'' and v_surname<>'' and lower(btrim(s.nombre))=v_name and lower(btrim(s.apellidos))=v_surname and (v_birth='' or s.fecha_nacimiento is null or s.fecha_nacimiento::text=v_birth)))) then
     v_result:=v_result||jsonb_build_array(jsonb_build_object('source_ref',src,'reason','possible_existing_student'));
   end if;
 end loop;
 return jsonb_build_object('ok',true,'conflicts',v_result);
end $$;
revoke all on function public.app_kx_migration_conflicts_v1(text,jsonb) from public,anon,service_role;
grant execute on function public.app_kx_migration_conflicts_v1(text,jsonb) to authenticated;

create or replace function public.app_kx_migration_import_checked_v1(p_ticket_id text,p_request_id uuid,p_records jsonb)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare v_check jsonb; v_club uuid;
begin
 -- First authenticate and authorize before acquiring any club-scoped lock.
 v_check:=public.app_kx_migration_conflicts_v1(p_ticket_id,p_records);
 if jsonb_array_length(v_check->'conflicts')>0 then raise exception 'KX_MIGRATION_CONFLICT_REVIEW_REQUIRED';end if;
 select split_part(t.tenant_ref,':',2)::uuid into v_club from kombax_customer_ops.tickets t where t.ticket_id=p_ticket_id and t.user_ref=auth.uid() and t.category='MIGRATION';
 if v_club is null then raise exception 'MIGRATION_IMPORT_ACCESS_DENIED' using errcode='42501';end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_club::text,2027));
 v_check:=public.app_kx_migration_conflicts_v1(p_ticket_id,p_records);
 if jsonb_array_length(v_check->'conflicts')>0 then raise exception 'KX_MIGRATION_CONFLICT_REVIEW_REQUIRED';end if;
 return public.app_kombax_migration_import_v271(p_ticket_id,p_request_id,p_records);
end $$;
revoke all on function public.app_kx_migration_import_checked_v1(text,uuid,jsonb) from public,anon,service_role;
grant execute on function public.app_kx_migration_import_checked_v1(text,uuid,jsonb) to authenticated;
commit;
