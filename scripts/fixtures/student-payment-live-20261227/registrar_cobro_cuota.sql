CREATE OR REPLACE FUNCTION public.registrar_cobro_cuota(p_cuota_id uuid, p_importe numeric, p_fecha date, p_metodo text, p_referencia text DEFAULT NULL::text, p_observaciones text DEFAULT NULL::text)
 RETURNS pagos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_cuota public.cuotas; v_pago public.pagos; v_pagado numeric; v_previo numeric; v_restante numeric; v_perfil uuid; v_nombre text; v_pagada boolean;
begin
  select * into v_cuota from public.cuotas where id=p_cuota_id for update;
  if v_cuota.id is null then raise exception 'Cuota no encontrada'; end if;
  if not public.tiene_rol_club(v_cuota.club_id,'direccion','secretaria','economia') then raise exception 'Sin permisos para registrar cobros'; end if;
  if coalesce(p_importe,0)<=0 then raise exception 'El importe debe ser mayor que cero'; end if;
  if p_metodo not in ('transferencia','bizum','efectivo','tarjeta','otro') then raise exception 'Método de pago no válido'; end if;
  if v_cuota.estado in ('pagada','anulada','exenta') then raise exception 'La cuota no admite cobros'; end if;
  select coalesce(sum(importe),0) into v_previo from public.pagos where cuota_id=v_cuota.id and estado_validacion='validado';
  v_restante:=greatest(v_cuota.importe-v_previo,0);
  if p_importe>v_restante+0.005 then raise exception 'El importe supera el saldo pendiente de la cuota'; end if;
  insert into public.pagos(club_id,cuota_id,socio_id,importe,fecha,metodo,referencia,estado_validacion,validado_por,validado_en,observaciones,comunicado_por,comunicado_en)
  values(v_cuota.club_id,v_cuota.id,v_cuota.socio_id,p_importe,coalesce(p_fecha,current_date),p_metodo,
    nullif(trim(coalesce(p_referencia,'')),''),'validado',auth.uid(),now(),nullif(trim(coalesce(p_observaciones,'')),''),auth.uid(),now())
  returning * into v_pago;
  select coalesce(sum(importe),0) into v_pagado from public.pagos where cuota_id=v_cuota.id and estado_validacion='validado';
  v_pagada:=v_pagado>=v_cuota.importe-0.005;
  update public.cuotas set estado=case when v_pagada then 'pagada'::public.estado_cuota else 'parcialmente_pagada'::public.estado_cuota end,
    avisos_pausados=v_pagada,motivo_pausa_avisos=case when v_pagada then 'Cobro registrado' else null end,avisos_pausados_hasta=null,
    avisos_pausados_por=case when v_pagada then auth.uid() else null end,avisos_pausados_en=case when v_pagada then now() else null end,actualizado_en=now() where id=v_cuota.id;
  select coalesce(s.perfil_id,t.tutor_perfil_id),trim(s.nombre||' '||s.apellidos) into v_perfil,v_nombre
  from public.socios s
  left join lateral(select tutor_perfil_id from public.tutores_socios where club_id=s.club_id and socio_id=s.id and contacto_principal order by id limit 1)t on true
  where s.id=v_cuota.socio_id and s.club_id=v_cuota.club_id;
  if v_perfil is not null then
    insert into public.notificaciones(club_id,perfil_id,clave,tipo,titulo,cuerpo,ruta,datos,creada_por)
    values(v_cuota.club_id,v_perfil,'pago-'||v_pago.id||'-validado','cuota','Pago registrado',
      v_nombre||': el cobro ha sido registrado correctamente.','fees',jsonb_build_object('cuota_id',v_cuota.id,'pago_id',v_pago.id),auth.uid())
    on conflict(club_id,perfil_id,clave) where clave is not null and perfil_id is not null do nothing;
  end if;
  return v_pago;
end; $function$
