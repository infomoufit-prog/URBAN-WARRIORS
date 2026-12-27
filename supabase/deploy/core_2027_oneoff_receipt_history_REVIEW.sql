-- Read-only history of actually issued one-off receipts. Independent of cuota receipts
-- and account totals. Includes explicitly labelled sandbox receipts, no amounts added to reports.
begin;
create or replace function public.app_kx_collection_receipts_v1(
 p_club_id uuid,p_query text default null,p_limit integer default 20,p_offset integer default 0,p_id uuid default null
) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare q text:=nullif(trim(coalesce(p_query,'')),''); out jsonb;
begin
 if not kx_collection_private.actor_can_manage(p_club_id) then raise exception 'NOT_AUTHORIZED'; end if;
 if p_limit is null or p_limit not between 1 and 50 or p_offset is null or p_offset not between 0 and 100000 or length(q)>120 or (p_id is not null and (p_offset<>0 or q is not null)) then raise exception 'INVALID_RECEIPT_HISTORY'; end if;
 with eligible as materialized (
  select v.id,v.receipt_club_name as club_name,v.receipt_logo as club_logo,v.buyer_name,v.concept,v.amount_minor,v.method,'paid'::text as state,
   'KX-'||upper(replace(v.id::text,'-','')) as reference,
   (case when v.provider_livemode=false then 'DEMO-CP-' else 'CP-' end)||lpad(v.receipt_no::text,8,'0') as receipt_no,
   coalesce(v.provider_livemode=false,false) as demo,v.receipt_at,v.settled_at
  from kx_collection_private.operations v
  where v.club_id=p_club_id and v.state='paid' and not v.provider_review
   and v.receipt_no is not null and v.receipt_at is not null and v.settled_at is not null
   and (v.method<>'card' or v.provider_livemode is not null)
   and (p_id is null or v.id=p_id)
 ), filtered as materialized (
  select * from eligible e where q is null or strpos(lower(concat_ws(' ',e.receipt_no,e.reference,e.buyer_name,e.concept)),lower(q))>0
 ), page as (
  select * from filtered order by receipt_at desc,id desc limit p_limit offset p_offset
 )
 select jsonb_build_object('total',(select count(*) from filtered),'rows',coalesce((select jsonb_agg(to_jsonb(p) order by p.receipt_at desc,p.id desc) from page p),'[]'::jsonb)) into out;
 return out;
end $$;
revoke all on function public.app_kx_collection_receipts_v1(uuid,text,integer,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_collection_receipts_v1(uuid,text,integer,integer,uuid) to authenticated;
commit;
