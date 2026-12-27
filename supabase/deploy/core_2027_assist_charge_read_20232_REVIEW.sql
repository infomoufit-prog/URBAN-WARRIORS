-- Narrow, read-only Assist projection. Requires canonical cuota and collection schemas.
begin;
create function public.app_kx_assist_charge_read_v1(
 p_club_id uuid,p_member_id uuid default null,p_member_name text default null,
 p_reference text default null,p_kind text default 'all',p_order text default 'latest',
 p_year integer default null,p_limit integer default 10
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
 v_member uuid:=p_member_id; v_member_count integer; v_name text:=nullif(trim(p_member_name),'');
 v_reference text:=nullif(upper(trim(p_reference)),''); v_total bigint; v_rows jsonb;
 v_start timestamptz; v_end timestamptz;
begin
 if auth.uid() is null or not kx_collection_private.actor_can_manage(p_club_id) then raise exception 'NOT_AUTHORIZED'; end if;
 if p_kind is null or p_kind not in ('all','quota','oneoff') or p_order is null or p_order not in ('latest','oldest') or p_limit is null or p_limit not between 1 and 20 or (p_year is not null and p_year not between 2000 and 2099) or (p_member_id is not null and v_name is not null) or length(coalesce(v_name,''))>120 or (v_reference is not null and v_reference !~ '^(KX-[0-9A-F]{32}|(DEMO-)?CP-[0-9]{8,20}|[0-9A-F]{8}-([0-9A-F]{4}-){3}[0-9A-F]{12})$') then raise exception 'INVALID_QUERY'; end if;
 if v_name is not null then
  select count(*),min(s.id::text)::uuid into v_member_count,v_member from public.socios s
  where s.club_id=p_club_id and lower(trim(regexp_replace(concat_ws(' ',s.nombre,s.apellidos),'[[:space:]]+',' ','g')))=lower(trim(regexp_replace(v_name,'[[:space:]]+',' ','g')));
  if v_member_count <> 1 then return jsonb_build_object('club_id',p_club_id,'status',case when v_member_count=0 then 'member_not_found' else 'member_ambiguous' end); end if;
 elsif v_member is not null and not exists(select 1 from public.socios s where s.club_id=p_club_id and s.id=v_member) then
  return jsonb_build_object('club_id',p_club_id,'status','member_not_found');
 end if;
 if p_year is not null then
  v_start:=make_date(p_year,1,1)::timestamp at time zone 'Europe/Madrid';v_end:=make_date(p_year+1,1,1)::timestamp at time zone 'Europe/Madrid';
 end if;
 with selected as (
  select q.id,'quota'::text kind,q.creado_en created_at,coalesce(nullif(q.concepto_publico,''),q.concepto) concept,round(q.importe*100)::bigint amount_minor,q.estado::text state,q.id::text reference,false demo
  from public.cuotas q
  join public.socios s on s.id=q.socio_id and s.club_id=q.club_id
  left join public.finance_document_lifecycle_v155 l on l.club_id=q.club_id and l.entity_type='cuota' and l.entity_id=q.id
  where p_kind in ('all','quota') and q.club_id=p_club_id and coalesce(l.estado,'active')='active'
   and (v_member is null or q.socio_id=v_member) and (v_reference is null or upper(q.id::text)=v_reference)
   and (v_start is null or q.creado_en>=v_start and q.creado_en<v_end)
  union all
  select o.id,'oneoff',o.created_at,o.concept,o.amount_minor::bigint,r.view->>'state',r.view->>'reference',coalesce(o.provider_livemode=false,false)
  from kx_collection_private.operations o
  cross join lateral (select kx_collection_private.view_row(o,false,false) as view) r
  where p_kind in ('all','oneoff') and o.club_id=p_club_id and (v_member is null or o.member_id=v_member)
   and (v_reference is null or upper(o.id::text)=v_reference or r.view->>'reference'=v_reference or r.view->>'receipt_no'=v_reference)
   and (v_start is null or o.created_at>=v_start and o.created_at<v_end)
 ), page as (
  select * from selected order by case when p_order='oldest' then created_at end asc,case when p_order='latest' then created_at end desc,kind,id limit p_limit
 )
 select (select count(*) from selected),coalesce((select jsonb_agg(to_jsonb(page) order by case when p_order='oldest' then created_at end asc,case when p_order='latest' then created_at end desc,kind,id) from page),'[]'::jsonb) into v_total,v_rows;
 return jsonb_build_object('status','ok','club_id',p_club_id,'year',p_year,'order',p_order,'kind',p_kind,'total',v_total,'rows',v_rows,'limit',p_limit);
end$$;
revoke all on function public.app_kx_assist_charge_read_v1(uuid,uuid,text,text,text,text,integer,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_assist_charge_read_v1(uuid,uuid,text,text,text,text,integer,integer) to authenticated;
commit;
