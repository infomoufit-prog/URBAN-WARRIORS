-- REVIEW ONLY. Exact existing function signature+ACL kept; email never returned.
-- Strong Owner AAL2 for account rows; ordinary admin may still search organization records.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_platform_entities_v114(text,integer)') and md5(prosrc)='b0c53afc1f4401bbc5aac3707117892d' and pg_get_userbyid(proowner)='postgres' and proacl::text='{postgres=X/postgres,authenticated=X/postgres}') then raise exception 'OWNER_ACCOUNT_LOOKUP_LEGACY_DRIFT';end if;
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd') then raise exception 'OWNER_ACCOUNT_LOOKUP_AUTH_DRIFT';end if;
end $guard$;
create function kx_event_publication_private.owner_account_lookup_live_review() returns boolean language sql stable security definer set search_path='' as $f$
 select coalesce(kx_event_publication_private.owner_live()
 and not exists(select 1 from public.kombax_platform_entity_sessions e where e.actor_perfil_id=auth.uid() and e.auth_session_id=auth.jwt()->>'session_id' and e.terminado_en is null and e.expira_en>now()),false)
$f$;
revoke all on function kx_event_publication_private.owner_account_lookup_live_review() from public,anon,authenticated,service_role;
create or replace function public.app_kombax_platform_entities_v114(p_query text default '',p_limit integer default 100)
returns table(id uuid,entidad_tipo text,nombre text,estado text,referencia text,actualizado_en timestamptz)
language plpgsql stable security definer set search_path=public,auth as $f$
declare v_q text:=lower(btrim(coalesce(p_query,'')));v_owner boolean;
begin
 if not public.app_kombax_es_platform_admin_v055() then raise exception 'PLATFORM_ADMIN_REQUIRED';end if;
 v_owner:=kx_event_publication_private.owner_account_lookup_live_review();
 if v_q='cuenta' and not v_owner then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 return query
 select x.id,x.entidad_tipo,x.nombre,x.estado,x.referencia,x.actualizado_en from (
   select c.id,'club'::text entidad_tipo,c.nombre,c.activo::text estado,c.slug referencia,c.actualizado_en
   from public.clubes c where v_q='' or lower(coalesce(c.nombre,'')||' '||coalesce(c.slug,'')||' club') like '%'||v_q||'%'
   union all
   select d.id,d.tipo,d.nombre_publico,d.estado,d.slug,d.actualizado_en
   from public.perfiles_kombax_directos d where v_q='' or lower(coalesce(d.nombre_publico,'')||' '||coalesce(d.slug,'')||' '||d.tipo) like '%'||v_q||'%'
   union all
   select p.id,'cuenta',case when nullif(btrim(concat_ws(' ',p.nombre,p.apellidos)),'') is null or strpos(concat_ws(' ',p.nombre,p.apellidos),'@')>0 then 'Cuenta KOMBAX' else btrim(concat_ws(' ',p.nombre,p.apellidos)) end,
     case when u.banned_until is not null and u.banned_until>now() then 'suspendida' else 'activa' end,
     '••••'||right(p.id::text,6),p.actualizado_en
   from public.perfiles p join auth.users u on u.id=p.id
   where v_owner and (v_q in ('','cuenta') or (strpos(concat_ws(' ',p.nombre,p.apellidos),'@')=0 and strpos(lower(coalesce(concat_ws(' ',p.nombre,p.apellidos),'')),v_q)>0) or lower(u.email)=v_q or p.id::text=v_q)
 ) x
 order by x.actualizado_en desc,x.id
 limit least(greatest(coalesce(p_limit,100),1),200);
end $f$;
-- New exact type-only paginated route. Names/last six reference only, email exact input, no email as output.
create function public.app_kx_owner_account_index_review(p_query text default '',p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare q text:=lower(btrim(coalesce(p_query,''))); result jsonb;
begin
 if kx_event_publication_private.owner_account_lookup_live_review() is distinct from true then raise exception 'OWNER_AAL2_REQUIRED' using errcode='42501';end if;
 if p_page is null or p_page not between 1 and 1000 or char_length(q)>180 then raise exception 'OWNER_ACCOUNT_LOOKUP_INVALID_PAGE';end if;
 with wanted as materialized (
  select p.id,'cuenta'::text entidad_tipo,case when nullif(btrim(concat_ws(' ',p.nombre,p.apellidos)),'') is null or strpos(concat_ws(' ',p.nombre,p.apellidos),'@')>0 then 'Cuenta KOMBAX' else btrim(concat_ws(' ',p.nombre,p.apellidos)) end nombre,
   case when u.banned_until is not null and u.banned_until>now() then 'suspendida' else 'activa' end estado,'••••'||right(p.id::text,6) referencia,p.actualizado_en
  from public.perfiles p join auth.users u on u.id=p.id
  where q='' or (strpos(concat_ws(' ',p.nombre,p.apellidos),'@')=0 and strpos(lower(coalesce(concat_ws(' ',p.nombre,p.apellidos),'')),q)>0) or lower(u.email)=q or p.id::text=q
 ), page as (select * from wanted order by actualizado_en desc,id limit 20 offset (p_page-1)*20)
 select jsonb_build_object('ok',true,'review_only',true,'page',p_page,'page_size',20,'total',(select count(*) from wanted),'rows',coalesce((select jsonb_agg(to_jsonb(page) order by page.actualizado_en desc,page.id) from page),'[]'::jsonb)) into result;
 return result;
end $f$;
revoke all on function public.app_kx_owner_account_index_review(text,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_owner_account_index_review(text,integer) to authenticated;
commit;
