-- Read-only duplicate review. Does not stage native analysis rows, create
-- students, accept source refs, or invoke any provider.
begin;
create or replace function public.app_kx_local_csv_duplicate_preview_v1(p_ticket_id text,p_rows jsonb)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare u uuid:=auth.uid(); t kombax_customer_ops.tickets%rowtype; c uuid; r jsonb; n text;s text;e text;i integer:=0;hits jsonb:='[]'::jsonb;
begin
 if u is null or not exists(select 1 from auth.users a where a.id=u and a.deleted_at is null and not coalesce(a.is_anonymous,false) and (a.banned_until is null or a.banned_until<=now())) then raise exception 'AUTH_REQUIRED' using errcode='42501';end if;
 select * into t from kombax_customer_ops.tickets a where ticket_id=p_ticket_id and user_ref=u and category='MIGRATION' and status not in('CLOSED','RESOLVED');
 if not found or t.tenant_ref !~ '^club:[0-9a-fA-F-]{36}$' then raise exception 'MIGRATION_ACCESS_DENIED' using errcode='42501';end if;
 c:=split_part(t.tenant_ref,':',2)::uuid;
 if not exists(select 1 from public.clubes a where a.id=c and a.activo) or kombax_ai_ops.migration_access_allowed(u,t.tenant_ref) is not true or public.tiene_rol_club(c,'direccion','secretaria') is not true or kombax_commercial.trial_safe_r97(t.tenant_ref) is distinct from false then raise exception 'MIGRATION_ACCESS_DENIED' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 200 or octet_length(p_rows::text)>250000 then raise exception 'CSV_PREVIEW_INVALID';end if;
 for r in select value from jsonb_array_elements(p_rows) loop
   i:=i+1;
   if jsonb_typeof(r) is distinct from 'object' or r - 'name' - 'surname' - 'email'<>'{}'::jsonb or jsonb_typeof(r->'name') is distinct from 'string' or jsonb_typeof(r->'surname') is distinct from 'string' or jsonb_typeof(r->'email') is distinct from 'string' then raise exception 'CSV_PREVIEW_INVALID';end if;
   n:=lower(btrim(r->>'name'));s:=lower(btrim(r->>'surname'));e:=lower(btrim(r->>'email'));
   if length(n) not between 1 and 200 or length(s) not between 1 and 200 or length(e)>320 or n||s||e ~ '[[:cntrl:]]' or (e<>'' and e !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$') then raise exception 'CSV_PREVIEW_INVALID';end if;
   if exists(select 1 from public.socios a where a.club_id=c and ((e<>'' and lower(btrim(a.email))=e) or (lower(btrim(a.nombre))=n and lower(btrim(a.apellidos))=s))) then hits:=hits||jsonb_build_array(i);end if;
 end loop;
 return jsonb_build_object('ok',true,'conflict_rows',hits);
end $$;
revoke all on function public.app_kx_local_csv_duplicate_preview_v1(text,jsonb) from public,anon,service_role;
grant execute on function public.app_kx_local_csv_duplicate_preview_v1(text,jsonb) to authenticated;
commit;
