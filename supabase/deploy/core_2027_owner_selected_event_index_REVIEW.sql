-- UNAPPLIED review-only, scoped Owner event selection. No mutation or new privilege in event operations.
begin;
do $guard$
begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('kx_event_publication_private.owner_live()') and md5(prosrc)='8552bcb5439565a8ff217f92764986cd')
 or to_regprocedure('public.app_kx_owner_selected_event_index_review(text,uuid,text,integer)') is not null then
  raise exception 'OWNER_EVENT_INDEX_PREDECESSOR_REQUIRED';
 end if;
end $guard$;
create function public.app_kx_owner_selected_event_index_review(p_type text,p_subject uuid,p_query text default '',p_page integer default 1)
returns jsonb language plpgsql stable security definer set search_path='' as $f$
declare v_query text:=btrim(coalesce(p_query,''));v_total bigint;v_rows jsonb;
begin
 if not coalesce(kx_event_publication_private.owner_live(),false) then raise exception 'OWNER_AAL2_REQUIRED';end if;
 if p_type is null or p_type not in('club','direct_profile') or p_subject is null or p_page is null or p_page not between 1 and 1000 or char_length(v_query)>80 then raise exception 'OWNER_EVENT_INDEX_SCOPE';end if;
 if (p_type='club' and not exists(select 1 from public.clubes c where c.id=p_subject))
 or (p_type='direct_profile' and not exists(select 1 from public.perfiles_kombax_directos d where d.id=p_subject and d.tipo in('marca','federacion'))) then raise exception 'OWNER_EVENT_INDEX_SCOPE';end if;
 with selected as materialized (
  select e.id,e.nombre,e.fecha_inicio from public.kombax_eventos_publicos e
  where ((p_type='club' and e.creador_tipo='club' and e.creador_club_id=p_subject and e.creador_perfil_directo_id is null)
      or (p_type='direct_profile' and e.creador_tipo='perfil_directo' and e.creador_perfil_directo_id=p_subject and e.creador_club_id is null))
    and (v_query='' or strpos(lower(coalesce(e.nombre,'')),lower(v_query))>0)
 ), page as (
  select * from selected order by fecha_inicio desc nulls last,id limit 40 offset (p_page-1)*40
 )
 select (select count(*) from selected),coalesce((select jsonb_agg(jsonb_build_object('event_id',id,'title',coalesce(nombre,''),'starts_at',fecha_inicio) order by fecha_inicio desc nulls last,id) from page),'[]'::jsonb)
 into v_total,v_rows;
 return jsonb_build_object('ok',true,'review_only',true,'subject_type',p_type,'subject_id',p_subject,'page',p_page,'page_size',40,'total',v_total,'rows',v_rows,'authorization_granted',false);
end $f$;
revoke all on function public.app_kx_owner_selected_event_index_review(text,uuid,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_owner_selected_event_index_review(text,uuid,text,integer) to authenticated;
commit;
