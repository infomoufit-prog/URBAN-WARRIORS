CREATE OR REPLACE FUNCTION public.comunicar_pago_cuota(p_cuota_id uuid, p_importe numeric, p_fecha date, p_metodo text, p_referencia text DEFAULT NULL::text, p_justificante_path text DEFAULT NULL::text, p_observaciones text DEFAULT NULL::text)
 RETURNS pagos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_cuota public.cuotas; v_pago public.pagos; v_pagado numeric; v_restante numeric;
begin
  select * into v_cuota from public.cuotas where id=p_cuota_id for update;
  if v_cuota.id is null then raise exception 'Cuota no encontrada'; end if;
  if not public.puede_aportar_pago_socio(v_cuota.socio_id) then raise exception 'Sin acceso a esta cuota'; end if;
  if v_cuota.estado in ('pagada','anulada','exenta') then raise exception 'La cuota ya no admite comunicación de pago'; end if;
  if coalesce(p_importe,0)<=0 then raise exception 'El importe debe ser mayor que cero'; end if;
  if p_metodo not in ('transferencia','bizum','efectivo','tarjeta','otro') then raise exception 'Método de pago no válido'; end if;
  if exists(select 1 from public.pagos where cuota_id=v_cuota.id and estado_validacion='pendiente') then
    raise exception 'Ya existe un pago pendiente de validar para esta cuota';
  end if;
  select coalesce(sum(importe),0) into v_pagado from public.pagos where cuota_id=v_cuota.id and estado_validacion='validado';
  v_restante:=greatest(v_cuota.importe-v_pagado,0);
  if p_importe>v_restante+0.005 then raise exception 'El importe supera el saldo pendiente de la cuota'; end if;
  insert into public.pagos(club_id,cuota_id,socio_id,importe,fecha,metodo,referencia,justificante_url,estado_validacion,observaciones,comunicado_por,comunicado_en)
  values(v_cuota.club_id,v_cuota.id,v_cuota.socio_id,p_importe,coalesce(p_fecha,current_date),p_metodo,
    nullif(trim(coalesce(p_referencia,'')),''),nullif(trim(coalesce(p_justificante_path,'')),''),'pendiente',
    nullif(trim(coalesce(p_observaciones,'')),''),auth.uid(),now()) returning * into v_pago;
  update public.cuotas set estado='pendiente_validacion',pago_comunicado_en=now(),avisos_pausados=true,
    motivo_pausa_avisos='Pago comunicado por el usuario',avisos_pausados_hasta=null,avisos_pausados_por=auth.uid(),avisos_pausados_en=now(),actualizado_en=now()
  where id=v_cuota.id;
  insert into public.notificaciones(club_id,rol_destino,clave,tipo,titulo,cuerpo,ruta,datos,creada_por)
  select v_cuota.club_id,rol,'pago-pendiente-'||v_pago.id||'-'||rol::text,'cuota','Justificante pendiente de validar',
    'Un usuario ha comunicado el pago de una mensualidad.','fees',jsonb_build_object('cuota_id',v_cuota.id,'pago_id',v_pago.id),auth.uid()
  from unnest(array['direccion','secretaria','economia']::public.rol_club[]) rol
  on conflict(club_id,rol_destino,clave) where clave is not null and rol_destino is not null do nothing;
  return v_pago;
end; $function$
