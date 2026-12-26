CREATE OR REPLACE FUNCTION public.validar_pago_cuota(p_pago_id uuid, p_decision text, p_motivo text DEFAULT NULL::text)
 RETURNS pagos
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_pago public.pagos; v_cuota public.cuotas; v_pagado numeric; v_otros numeric; v_perfil uuid; v_nombre text; v_pagada boolean;
begin
  select * into v_pago from public.pagos where id=p_pago_id for update;
  if v_pago.id is null then raise exception 'Pago no encontrado'; end if;
  if not public.tiene_rol_club(v_pago.club_id,'direccion','secretaria','economia') then raise exception 'Sin permisos'; end if;
  if p_decision not in ('validado','rechazado') then raise exception 'Decisión no válida'; end if;
  if p_decision='rechazado' and nullif(trim(coalesce(p_motivo,'')),'') is null then raise exception 'Indica el motivo del rechazo'; end if;
  if v_pago.estado_validacion=p_decision then return v_pago; end if;
  if v_pago.estado_validacion='validado' and p_decision='rechazado' then raise exception 'Un pago validado no puede rechazarse desde esta operación'; end if;
  select * into v_cuota from public.cuotas where id=v_pago.cuota_id for update;
  if v_cuota.id is null then raise exception 'Cuota no encontrada'; end if;
  if p_decision='validado' then
    select coalesce(sum(importe),0) into v_otros from public.pagos where cuota_id=v_cuota.id and id<>v_pago.id and estado_validacion='validado';
    if v_otros+v_pago.importe>v_cuota.importe+0.005 then raise exception 'La validación superaría el importe total de la cuota'; end if;
  end if;
  update public.pagos set estado_validacion=p_decision,
    validado_por=case when p_decision='validado' then auth.uid() else null end,
    validado_en=case when p_decision='validado' then now() else null end,
    motivo_rechazo=case when p_decision='rechazado' then trim(p_motivo) else null end,
    rechazado_en=case when p_decision='rechazado' then now() else null end
  where id=p_pago_id returning * into v_pago;
  select coalesce(sum(importe),0) into v_pagado from public.pagos where cuota_id=v_cuota.id and estado_validacion='validado';
  v_pagada:=v_pagado>=v_cuota.importe-0.005;
  update public.cuotas set
    estado=case when v_pagada then 'pagada'::public.estado_cuota when v_pagado>0 then 'parcialmente_pagada'::public.estado_cuota else 'pendiente'::public.estado_cuota end,
    avisos_pausados=v_pagada,avisos_pausados_hasta=null,
    motivo_pausa_avisos=case when v_pagada then 'Pago validado' else null end,
    avisos_pausados_por=case when v_pagada then auth.uid() else null end,
    avisos_pausados_en=case when v_pagada then now() else null end,actualizado_en=now()
  where id=v_cuota.id;
  select coalesce(s.perfil_id,t.tutor_perfil_id),trim(s.nombre||' '||s.apellidos) into v_perfil,v_nombre
  from public.socios s
  left join lateral(select tutor_perfil_id from public.tutores_socios where club_id=s.club_id and socio_id=s.id and contacto_principal order by id limit 1)t on true
  where s.id=v_pago.socio_id and s.club_id=v_pago.club_id;
  if v_perfil is not null then
    insert into public.notificaciones(club_id,perfil_id,clave,tipo,titulo,cuerpo,ruta,datos,creada_por)
    values(v_pago.club_id,v_perfil,'pago-'||v_pago.id||'-'||p_decision,'cuota',
      case when p_decision='validado' then 'Pago validado' else 'Justificante no validado' end,
      case when p_decision='validado' then v_nombre||': el pago ha sido registrado correctamente.' else v_nombre||': no se ha podido validar el justificante. '||trim(p_motivo) end,
      'fees',jsonb_build_object('cuota_id',v_cuota.id,'pago_id',v_pago.id),auth.uid())
    on conflict(club_id,perfil_id,clave) where clave is not null and perfil_id is not null do nothing;
  end if;
  return v_pago;
end; $function$
