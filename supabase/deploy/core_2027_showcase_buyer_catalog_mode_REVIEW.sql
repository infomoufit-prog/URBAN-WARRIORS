-- Additive read model: public catalog remains authoritative; no seller/account data added.
-- Guard new inquiries only; historical threads and commerce mutations unchanged.
begin;
-- Do not overwrite another concurrent production repair.
do $$ begin
 if not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kombax_showcase_inquiry_request_r58(uuid,text)') and md5(prosrc)='0de3c9583c77bfabeaa6e8747912e115') or not exists(select 1 from pg_proc where oid=to_regprocedure('public.app_kx_public_showcase_browse_r335(uuid,text,text,timestamptz,uuid,integer)') and md5(prosrc)='dc4372fe26dcd46b7634a30adb12695b') then raise exception 'SHOWCASE_BUYER_BASE_DRIFT';end if;
end $$;
create function public.app_kx_public_showcase_browse_v2(p_id uuid default null,p_query text default '',p_categoria text default null,p_cursor timestamptz default null,p_cursor_id uuid default null,p_limit integer default 24)
returns table(id uuid,slug text,nombre text,resumen text,descripcion text,imagen_url text,precio_orientativo numeric,moneda text,marca_nombre text,categoria_nombre text,categoria_slug text,sujeto_tipo text,publicado_en timestamptz,demo boolean,can_continue boolean,commercial_mode text)
language sql stable security definer set search_path='' as $$
select r.*,case when r.demo then 'demo' when not r.can_continue then 'info' when not coalesce(e.commerce_enabled,false) then 'showcase' when e.precio_venta is not null and (e.stock is null or e.stock>0) and kombax_marketplace.seller_ready_r627(e.marca_id) then 'sale' else 'sale_pending' end
from public.app_kx_public_showcase_browse_r335(p_id,p_query,p_categoria,p_cursor,p_cursor_id,p_limit) r
join public.kombax_showcase_elementos e on e.id=r.id
order by r.publicado_en desc,r.id desc;
$$;
revoke all on function public.app_kx_public_showcase_browse_v2(uuid,text,text,timestamptz,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_public_showcase_browse_v2(uuid,text,text,timestamptz,uuid,integer) to anon,authenticated;

create or replace function public.app_kombax_showcase_inquiry_request_r58(p_elemento_id uuid,p_mensaje text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_text text:=btrim(coalesce(p_mensaje,''));v_item public.kombax_showcase_elementos;v_id uuid;v_msg uuid;
begin
  if v_uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
  if char_length(v_text)<10 or char_length(v_text)>1000 then raise exception 'KOMBAX_SHOWCASE_INQUIRY_TEXT_INVALID';end if;
  -- Product and service consultations do not require Commerce or Stripe. Preserve demo exclusion, publication readiness and safety.
  select e.* into v_item from public.kombax_showcase_elementos e
  join public.kombax_showcase_marcas m on m.id=e.marca_id and m.estado='publicada'
  where e.id=p_elemento_id and e.estado='publicado' and e.publicado_en<=now()
    and coalesce(e.safety_status,'')='allowed'
    and nullif(btrim(e.nombre),'') is not null
    and nullif(btrim(coalesce(nullif(btrim(e.resumen),''),e.descripcion)),'') is not null
    and concat_ws(' ',e.slug,e.nombre,m.nombre) !~* '(^|[^[:alnum:]])demo($|[^[:alnum:]])'
    and concat_ws(' ',e.slug,e.nombre,e.resumen,m.nombre) !~* '(\[QA(\s+TEST)?\]|QA[-_ ]TEST|\mfictici[oa]\M|\mde demostraci[oó]n\M)'
    and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='showcase' and cms.content_id=e.id and cms.state in ('hidden','deleted'));
  if v_item.id is null then raise exception 'SHOWCASE_ITEM_NOT_PUBLIC';end if;
  insert into public.perfiles(id,nombre,apellidos)
  values(v_uid,coalesce(auth.jwt()->'user_metadata'->>'nombre',split_part(coalesce(auth.jwt()->>'email','usuario'),'@',1)),coalesce(auth.jwt()->'user_metadata'->>'apellidos',''))
  on conflict(id) do nothing;
  insert into public.kombax_showcase_inquiries_r58(elemento_id,marca_id,account_id)
  values(v_item.id,v_item.marca_id,v_uid)
  on conflict(elemento_id,account_id) do update
    set estado=case when kombax_showcase_inquiries_r58.estado='cerrada' then 'abierta' else kombax_showcase_inquiries_r58.estado end,actualizada_en=now()
  returning id into v_id;
  insert into public.kombax_showcase_inquiry_messages_r58(inquiry_id,autor_perfil_id,texto) values(v_id,v_uid,v_text) returning id into v_msg;
  update public.kombax_showcase_inquiries_r58 set actualizada_en=now() where id=v_id;
  return jsonb_build_object('ok',true,'id',v_id,'message_id',v_msg,'channel','showcase','social_network_created',false);
end $$;
revoke all on function public.app_kombax_showcase_inquiry_request_r58(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_showcase_inquiry_request_r58(uuid,text) to authenticated;
commit;
