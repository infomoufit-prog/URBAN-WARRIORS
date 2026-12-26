CREATE OR REPLACE FUNCTION private.kombax_payment_validation_notification_sync_r117()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if tg_op='INSERT' or old.estado_validacion is distinct from new.estado_validacion then
    if new.estado_validacion='pendiente' then
      insert into public.notificaciones(
        club_id,rol_destino,clave,tipo,titulo,cuerpo,ruta,datos,creada_por
      )
      select
        new.club_id,rol,'pago-pendiente-'||new.id||'-'||rol::text,'cuota',
        'Justificante pendiente de validar',
        'Un usuario ha comunicado un pago pendiente de validación.',
        'fees',
        jsonb_build_object('cuota_id',new.cuota_id,'pago_id',new.id),
        case when exists(select 1 from public.perfiles p where p.id=auth.uid()) then auth.uid() else null end
      from unnest(array['direccion','secretaria','economia']::public.rol_club[]) rol
      on conflict(club_id,rol_destino,clave)
      where clave is not null and rol_destino is not null
      do update set
        titulo=excluded.titulo,cuerpo=excluded.cuerpo,ruta=excluded.ruta,datos=excluded.datos,
        ciclo_estado='activo',archivado_en=null,archivado_por=null,papelera_en=null,papelera_por=null;
    else
      update public.notificaciones n
      set ciclo_estado='archivado',archivado_en=coalesce(n.archivado_en,now()),
          leida=true,leida_en=coalesce(n.leida_en,now())
      where n.club_id=new.club_id
        and n.ciclo_estado='activo'
        and n.datos->>'pago_id'=new.id::text
        and n.clave like 'pago-pendiente-%';
    end if;
  end if;
  return new;
end
$function$
