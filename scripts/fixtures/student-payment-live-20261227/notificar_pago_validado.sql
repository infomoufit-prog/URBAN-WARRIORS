CREATE OR REPLACE FUNCTION public.notificar_pago_validado()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_perfil uuid; v_nombre text;
begin
  if new.estado_validacion='validado' and old.estado_validacion is distinct from new.estado_validacion then
    select coalesce(s.perfil_id,t.tutor_perfil_id),s.nombre into v_perfil,v_nombre
    from public.socios s
    left join lateral (
      select ts.tutor_perfil_id from public.tutores_socios ts
      where ts.club_id=s.club_id and ts.socio_id=s.id and ts.contacto_principal limit 1
    ) t on true
    where s.club_id=new.club_id and s.id=new.socio_id;
    if v_perfil is not null then
      insert into public.notificaciones(club_id,perfil_id,tipo,titulo,cuerpo,ruta)
      values(new.club_id,v_perfil,'cuota','Pago validado',v_nombre||': pago de '||to_char(new.importe,'FM999999990.00')||' € validado.','fees');
    end if;
  end if;
  return new;
end;
$function$
