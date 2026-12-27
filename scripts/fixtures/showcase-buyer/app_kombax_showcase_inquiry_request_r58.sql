CREATE OR REPLACE FUNCTION public.app_kombax_showcase_inquiry_request_r58(p_elemento_id uuid, p_mensaje text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_text text:=btrim(coalesce(p_mensaje,''));v_item public.kombax_showcase_elementos;v_id uuid;v_msg uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
  if char_length(v_text)<10 or char_length(v_text)>1000 then raise exception 'KOMBAX_SHOWCASE_INQUIRY_TEXT_INVALID';end if;
  select * into v_item from public.kombax_showcase_elementos where id=p_elemento_id and estado='publicado';
  if v_item.id is null then raise exception 'SHOWCASE_ITEM_NOT_PUBLIC';end if;
  if not exists(select 1 from public.kombax_showcase_marcas m where m.id=v_item.marca_id and m.estado='publicada') then raise exception 'SHOWCASE_PROVIDER_NOT_PUBLIC';end if;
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
end $function$
