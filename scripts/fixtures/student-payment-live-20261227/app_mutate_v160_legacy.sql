CREATE OR REPLACE FUNCTION public.app_mutate_v160_legacy(p_operation text, p_payload jsonb, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_payload jsonb := coalesce(p_payload,'{}'::jsonb);
  v_club_id uuid;
  v_existing public.app_mutation_requests;
  v_result jsonb;
  v_id uuid;
  v_int integer;
  v_payment public.pagos;
  v_fee public.cuotas;
  v_inv public.invitaciones_club;
  v_days smallint[];
  v_roles public.rol_club[];
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED: inicia sesión de nuevo'; end if;
  if nullif(trim(coalesce(p_operation,'')),'') is null then raise exception 'MUTATION_OPERATION_REQUIRED'; end if;
  if p_request_id is null then raise exception 'MUTATION_REQUEST_ID_REQUIRED'; end if;

  begin
    v_club_id := nullif(trim(coalesce(v_payload->>'club_id','')),'')::uuid;
  exception when invalid_text_representation then
    raise exception 'MUTATION_INVALID_CLUB_ID';
  end;

  -- Gobierno de acceso: solo dos operaciones de bootstrap pueden ejecutarse
  -- antes de pertenecer al club. Todas las demás exigen club_id + membresía.
  if p_operation not in ('cuenta.registrar','invitacion.aceptar') then
    if v_club_id is null then raise exception 'MUTATION_CLUB_REQUIRED'; end if;
    if not public.es_miembro_club(v_club_id) then raise exception 'MUTATION_MEMBERSHIP_REQUIRED'; end if;
  end if;

  if p_operation not in (
    'cuenta.registrar','invitacion.aceptar','invitacion.crear','perfil.guardar','disciplina.guardar','grado.guardar','grupo.guardar',
    'alumno.guardar','preinscripcion.crear','preinscripcion.aprobar','preinscripcion.espera','preinscripcion.rechazar',
    'matricula.solicitar','matricula.desactivar','graduacion.registrar','tarifa.guardar','material.guardar','material.variante.guardar',
    'material.solicitar','material.pedido.estado','publicacion.guardar','sesion.guardar','asistencia.guardar','checkin.registrar',
    'seguimiento.guardar','documento.registrar','notificacion.leer','pago.comunicar','pago.registrar_admin','pago.validar',
    'cuota.pausar_avisos','cuota.reactivar_avisos','avisos.configurar','cuotas.generar','avisos.procesar','club.configurar','push.registrar'
  ) then
    raise exception 'MUTATION_OPERATION_NOT_ALLOWED: %',p_operation;
  end if;

  select * into v_existing from public.app_mutation_requests where request_id=p_request_id;
  if v_existing.request_id is not null then
    if v_existing.user_id<>v_uid or v_existing.operation<>p_operation then
      raise exception 'MUTATION_REQUEST_ID_REUSED';
    end if;
    if v_existing.result is not null then return v_existing.result; end if;
  else
    insert into public.app_mutation_requests(request_id,user_id,club_id,operation)
    values(p_request_id,v_uid,v_club_id,p_operation);
  end if;

  -- Limitar crecimiento sin afectar otras cuentas.
  delete from public.app_mutation_requests
   where user_id=v_uid and created_at < now()-interval '30 days';

  case p_operation
    -- Cuenta/invitación. cuenta.registrar e invitacion.aceptar pueden ejecutarse
    -- antes de que exista una membresía en el club, pero siempre requieren auth.uid().
    when 'cuenta.registrar' then
      v_result := public.registrar_cuenta_club(
        v_payload->>'club_slug',
        v_payload->>'tipo_cuenta',
        v_payload->>'adulto_nombre',
        v_payload->>'adulto_apellidos',
        v_payload->>'telefono',
        nullif(v_payload->>'fecha_nacimiento_adulto','')::date,
        nullif(v_payload->>'menor_nombre',''),
        nullif(v_payload->>'menor_apellidos',''),
        nullif(v_payload->>'fecha_nacimiento_menor','')::date,
        nullif(v_payload->>'disciplina_id','')::uuid,
        nullif(v_payload->>'grupo_id','')::uuid,
        nullif(v_payload->>'tarifa_id','')::uuid
      );

    when 'invitacion.aceptar' then
      v_result := public.aceptar_invitacion_club((v_payload->>'token')::uuid);

    when 'invitacion.crear' then
      v_inv := public.crear_invitacion_club(
        v_club_id,
        v_payload->>'email',
        (v_payload->>'rol')::public.rol_club
      );
      v_result := to_jsonb(v_inv);

    when 'perfil.guardar' then
      v_id := public.app_guardar_perfil_propio(
        coalesce(v_payload->>'nombre',''),
        coalesce(v_payload->>'apellidos',''),
        coalesce(v_payload->>'telefono','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'disciplina.guardar' then
      v_id := public.app_guardar_disciplina(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        v_payload->>'nombre',
        coalesce(v_payload->>'descripcion',''),
        coalesce(nullif(v_payload->>'color',''),'#ffffff'),
        coalesce((v_payload->>'activa')::boolean,true),
        coalesce(nullif(v_payload->>'orden','')::smallint,0::smallint)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'grado.guardar' then
      v_id := public.app_guardar_grado(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        (v_payload->>'disciplina_id')::uuid,
        v_payload->>'nombre',
        coalesce(nullif(v_payload->>'orden','')::smallint,1::smallint),
        nullif(v_payload->>'color',''),
        nullif(v_payload->>'meses_minimos','')::smallint,
        coalesce((v_payload->>'activo')::boolean,true)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'grupo.guardar' then
      v_id := public.app_guardar_grupo(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        (v_payload->>'disciplina_id')::uuid,
        v_payload->>'nombre',
        coalesce(v_payload->>'monitor_nombre',''),
        coalesce(v_payload->>'sala',''),
        nullif(v_payload->>'edad_min','')::smallint,
        nullif(v_payload->>'edad_max','')::smallint,
        nullif(v_payload->>'plazas','')::integer,
        coalesce((v_payload->>'activo')::boolean,true),
        coalesce(v_payload->'horarios','[]'::jsonb)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'alumno.guardar' then
      v_id := public.app_guardar_socio(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        v_payload->>'nombre',
        v_payload->>'apellidos',
        nullif(v_payload->>'fecha_nacimiento','')::date,
        coalesce(v_payload->>'telefono',''),
        coalesce(v_payload->>'email',''),
        coalesce(v_payload->>'tutor_nombre',''),
        nullif(v_payload->>'disciplina_id','')::uuid,
        nullif(v_payload->>'grupo_id','')::uuid,
        nullif(v_payload->>'grado_id','')::uuid,
        coalesce(v_payload->>'grado_texto',''),
        nullif(v_payload->>'tarifa_id','')::uuid,
        coalesce(nullif(v_payload->>'estado',''),'activo'),
        coalesce(v_payload->>'contacto_emergencia',''),
        coalesce(v_payload->>'telefono_emergencia',''),
        coalesce(v_payload->>'notas_internas','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'preinscripcion.crear' then
      v_id := public.app_crear_preinscripcion(
        v_club_id,
        coalesce(nullif(v_payload->>'tipo_solicitud',''),'adulto'),
        v_payload->>'nombre',
        v_payload->>'apellidos',
        nullif(v_payload->>'fecha_nacimiento','')::date,
        coalesce(v_payload->>'tutor_nombre',''),
        coalesce(v_payload->>'tutor_email',''),
        coalesce(v_payload->>'telefono',''),
        nullif(v_payload->>'disciplina_id','')::uuid,
        nullif(v_payload->>'grupo_id','')::uuid,
        nullif(v_payload->>'tarifa_id','')::uuid,
        nullif(v_payload->>'parentesco',''),
        nullif(v_payload->>'observaciones','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'preinscripcion.aprobar' then
      v_id := public.app_aprobar_preinscripcion((v_payload->>'preinscripcion_id')::uuid);
      v_result := jsonb_build_object('id',v_id);

    when 'preinscripcion.espera' then
      perform public.app_lista_espera_preinscripcion(
        (v_payload->>'preinscripcion_id')::uuid,
        nullif(v_payload->>'motivo','')
      );
      v_result := jsonb_build_object('ok',true);

    when 'preinscripcion.rechazar' then
      perform public.app_rechazar_preinscripcion(
        (v_payload->>'preinscripcion_id')::uuid,
        coalesce(v_payload->>'motivo','')
      );
      v_result := jsonb_build_object('ok',true);

    when 'matricula.solicitar' then
      v_id := public.app_solicitar_nueva_matricula(
        (v_payload->>'socio_id')::uuid,
        (v_payload->>'disciplina_id')::uuid,
        (v_payload->>'grupo_id')::uuid,
        nullif(v_payload->>'tarifa_id','')::uuid
      );
      v_result := jsonb_build_object('id',v_id);

    when 'matricula.desactivar' then
      v_id := public.app_desactivar_matricula((v_payload->>'matricula_id')::uuid);
      v_result := jsonb_build_object('id',v_id);

    when 'graduacion.registrar' then
      v_id := public.app_registrar_graduacion(
        v_club_id,
        (v_payload->>'socio_id')::uuid,
        (v_payload->>'disciplina_id')::uuid,
        (v_payload->>'grado_id')::uuid,
        nullif(v_payload->>'fecha','')::date,
        coalesce(v_payload->>'examinador',''),
        coalesce(v_payload->>'nota','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'tarifa.guardar' then
      v_id := public.app_guardar_tarifa(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        v_payload->>'nombre',
        coalesce(v_payload->>'descripcion',''),
        coalesce(nullif(v_payload->>'importe','')::numeric,0),
        coalesce(nullif(v_payload->>'matricula','')::numeric,0),
        coalesce(nullif(v_payload->>'periodicidad',''),'mensual'),
        coalesce((v_payload->>'activa')::boolean,true)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'material.guardar' then
      v_id := public.app_guardar_material(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        nullif(v_payload->>'disciplina_id','')::uuid,
        v_payload->>'nombre',
        coalesce(v_payload->>'categoria',''),
        coalesce(v_payload->>'descripcion',''),
        coalesce(v_payload->>'imagen_url',''),
        coalesce(nullif(v_payload->>'precio','')::numeric,0),
        coalesce(nullif(v_payload->>'stock','')::integer,0),
        coalesce((v_payload->>'obligatorio')::boolean,false),
        coalesce(v_payload->>'referencia',''),
        coalesce((v_payload->>'activo')::boolean,true)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'material.variante.guardar' then
      v_id := public.app_guardar_variante_material(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        (v_payload->>'material_id')::uuid,
        nullif(v_payload->>'talla',''),
        nullif(v_payload->>'color',''),
        nullif(v_payload->>'referencia',''),
        coalesce(nullif(v_payload->>'stock','')::integer,0),
        coalesce((v_payload->>'activa')::boolean,true)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'material.solicitar' then
      v_id := public.app_solicitar_material(
        (v_payload->>'socio_id')::uuid,
        (v_payload->>'material_id')::uuid,
        nullif(v_payload->>'variante_id','')::uuid,
        coalesce(nullif(v_payload->>'cantidad','')::integer,1),
        nullif(v_payload->>'observaciones','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'material.pedido.estado' then
      v_id := public.app_actualizar_pedido_material(
        (v_payload->>'pedido_id')::uuid,
        v_payload->>'estado'
      );
      v_result := jsonb_build_object('id',v_id);

    when 'publicacion.guardar' then
      v_id := public.app_guardar_comunicacion(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        coalesce(nullif(v_payload->>'tipo',''),'noticia'),
        v_payload->>'titulo',
        v_payload->>'cuerpo',
        coalesce(nullif(v_payload->>'audiencia',''),'todos'),
        coalesce(nullif(v_payload->>'estado',''),'borrador'),
        nullif(v_payload->>'evento_fecha','')::timestamptz,
        coalesce(v_payload->>'ubicacion',''),
        coalesce(v_payload->>'imagen_url','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'sesion.guardar' then
      v_id := public.app_guardar_sesion(
        v_club_id,
        nullif(v_payload->>'id','')::uuid,
        (v_payload->>'grupo_id')::uuid,
        (v_payload->>'fecha')::date,
        (v_payload->>'hora_inicio')::time,
        nullif(v_payload->>'hora_fin','')::time,
        coalesce(v_payload->>'monitor_nombre',''),
        coalesce(nullif(v_payload->>'estado',''),'programada'),
        coalesce(v_payload->>'observacion_general',''),
        coalesce(v_payload->>'codigo_acceso','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'asistencia.guardar' then
      v_id := public.app_guardar_asistencia(
        (v_payload->>'sesion_id')::uuid,
        (v_payload->>'socio_id')::uuid,
        (v_payload->>'estado')::public.estado_asistencia,
        nullif(v_payload->>'observacion','')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'checkin.registrar' then
      v_id := public.app_registrar_checkin(
        (v_payload->>'sesion_id')::uuid,
        (v_payload->>'socio_id')::uuid,
        coalesce(v_payload->>'codigo',''),
        coalesce(nullif(v_payload->>'metodo',''),'codigo')
      );
      v_result := jsonb_build_object('id',v_id);

    when 'seguimiento.guardar' then
      v_id := public.app_guardar_seguimiento(
        v_club_id,
        (v_payload->>'socio_id')::uuid,
        v_payload->>'tipo',
        v_payload->>'nota',
        coalesce(nullif(v_payload->>'visibilidad',''),'equipo')::public.visibilidad_seguimiento,
        coalesce(nullif(v_payload->>'fecha','')::date,current_date)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'documento.registrar' then
      v_id := public.app_registrar_documento(
        v_club_id,
        (v_payload->>'socio_id')::uuid,
        v_payload->>'nombre',
        coalesce(nullif(v_payload->>'tipo',''),'otro'),
        v_payload->>'storage_path',
        nullif(v_payload->>'mime_type',''),
        nullif(v_payload->>'tamano_bytes','')::bigint,
        coalesce((v_payload->>'visible_familia')::boolean,true)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'notificacion.leer' then
      perform public.app_marcar_notificacion_leida((v_payload->>'notificacion_id')::uuid);
      v_result := jsonb_build_object('ok',true);

    when 'pago.comunicar' then
      v_payment := public.comunicar_pago_cuota(
        (v_payload->>'cuota_id')::uuid,
        (v_payload->>'importe')::numeric,
        coalesce(nullif(v_payload->>'fecha','')::date,current_date),
        v_payload->>'metodo',
        nullif(v_payload->>'referencia',''),
        nullif(v_payload->>'justificante_path',''),
        nullif(v_payload->>'observaciones','')
      );
      v_result := to_jsonb(v_payment);

    when 'pago.registrar_admin' then
      v_payment := public.registrar_cobro_cuota(
        (v_payload->>'cuota_id')::uuid,
        (v_payload->>'importe')::numeric,
        coalesce(nullif(v_payload->>'fecha','')::date,current_date),
        v_payload->>'metodo',
        nullif(v_payload->>'referencia',''),
        nullif(v_payload->>'observaciones','')
      );
      v_result := to_jsonb(v_payment);

    when 'pago.validar' then
      v_payment := public.validar_pago_cuota(
        (v_payload->>'pago_id')::uuid,
        v_payload->>'decision',
        nullif(v_payload->>'motivo','')
      );
      v_result := to_jsonb(v_payment);

    when 'cuota.pausar_avisos' then
      v_fee := public.pausar_avisos_cuota(
        (v_payload->>'cuota_id')::uuid,
        v_payload->>'motivo',
        nullif(v_payload->>'hasta','')::date
      );
      v_result := to_jsonb(v_fee);

    when 'cuota.reactivar_avisos' then
      v_fee := public.reactivar_avisos_cuota((v_payload->>'cuota_id')::uuid);
      v_result := to_jsonb(v_fee);

    when 'avisos.configurar' then
      select coalesce(array_agg(value::smallint order by ord),array[]::smallint[])
        into v_days
        from jsonb_array_elements_text(coalesce(v_payload->'dias_aviso','[]'::jsonb)) with ordinality x(value,ord);
      v_id := public.app_guardar_config_avisos(
        v_club_id,
        v_days,
        coalesce(nullif(v_payload->>'hora_envio','')::time,'10:00'::time),
        coalesce((v_payload->>'canal_app')::boolean,true),
        coalesce((v_payload->>'canal_push')::boolean,true),
        coalesce((v_payload->>'canal_email')::boolean,false),
        coalesce((v_payload->>'agrupar_por_familia')::boolean,true),
        coalesce(nullif(v_payload->>'marcar_vencida_dia','')::smallint,15::smallint),
        coalesce(nullif(v_payload->>'zona_horaria',''),'Europe/Madrid'),
        coalesce((v_payload->>'activo')::boolean,true)
      );
      v_result := jsonb_build_object('id',v_id);

    when 'cuotas.generar' then
      v_int := public.generar_cuotas_periodo(
        v_club_id,
        coalesce(nullif(v_payload->>'periodo','')::date,date_trunc('month',current_date)::date)
      );
      v_result := jsonb_build_object('creadas',v_int);

    when 'avisos.procesar' then
      v_result := public.procesar_avisos_cobro_club(
        v_club_id,
        coalesce(nullif(v_payload->>'fecha','')::date,current_date)
      );

    when 'club.configurar' then
      if not public.tiene_rol_club(v_club_id,'direccion','secretaria','economia','comunicacion') then
        raise exception 'No tienes permiso para configurar el club';
      end if;
      update public.clubes c set
        nombre=case when v_payload ? 'nombre' then nullif(v_payload->>'nombre','') else c.nombre end,
        lema=case when v_payload ? 'lema' then nullif(v_payload->>'lema','') else c.lema end,
        telefono=case when v_payload ? 'telefono' then nullif(v_payload->>'telefono','') else c.telefono end,
        email=case when v_payload ? 'email' then nullif(v_payload->>'email','') else c.email end,
        direccion=case when v_payload ? 'direccion' then nullif(v_payload->>'direccion','') else c.direccion end,
        web=case when v_payload ? 'web' then nullif(v_payload->>'web','') else c.web end,
        logo_url=case when v_payload ? 'logo_url' then nullif(v_payload->>'logo_url','') else c.logo_url end,
        portada_url=case when v_payload ? 'portada_url' then nullif(v_payload->>'portada_url','') else c.portada_url end,
        color_primario=case when v_payload ? 'color_primario' then nullif(v_payload->>'color_primario','') else c.color_primario end,
        color_secundario=case when v_payload ? 'color_secundario' then nullif(v_payload->>'color_secundario','') else c.color_secundario end,
        actualizado_en=now()
      where c.id=v_club_id;
      if v_payload ? 'dia_vencimiento' then
        insert into public.config_club(club_id,clave,valor,actualizado_por,actualizado_en)
        values(v_club_id,'dia_vencimiento',to_jsonb((v_payload->>'dia_vencimiento')::integer),v_uid,now())
        on conflict(club_id,clave) do update set valor=excluded.valor,actualizado_por=v_uid,actualizado_en=now();
      end if;
      if v_payload ? 'avisos_clase_horas' then
        insert into public.config_club(club_id,clave,valor,actualizado_por,actualizado_en)
        values(v_club_id,'avisos_clase_horas',to_jsonb((v_payload->>'avisos_clase_horas')::integer),v_uid,now())
        on conflict(club_id,clave) do update set valor=excluded.valor,actualizado_por=v_uid,actualizado_en=now();
      end if;
      select to_jsonb(c) into v_result from public.clubes c where c.id=v_club_id;

    when 'push.registrar' then
      if v_club_id is null or not public.es_miembro_club(v_club_id) then raise exception 'Club no válido'; end if;
      insert into public.dispositivos_push(club_id,perfil_id,plataforma,token,activo,ultimo_uso)
      values(v_club_id,v_uid,coalesce(nullif(v_payload->>'plataforma',''),'web'),v_payload->>'token',true,now())
      on conflict(club_id,perfil_id,token) do update set plataforma=excluded.plataforma,activo=true,ultimo_uso=now()
      returning jsonb_build_object('id',id,'activo',activo) into v_result;

    else
      raise exception 'MUTATION_OPERATION_NOT_ALLOWED: %',p_operation;
  end case;

  if v_result is null then v_result := jsonb_build_object('ok',true); end if;
  -- Sobre común que permite al cliente verificar que el servidor correcto respondió.
  v_result := jsonb_build_object(
    'ok',true,
    'backend_version','1.6.0',
    'operation',p_operation,
    'request_id',p_request_id,
    'data',v_result
  );

  update public.app_mutation_requests
     set result=v_result,completed_at=now(),club_id=coalesce(club_id,v_club_id)
   where request_id=p_request_id;
  return v_result;
end; $function$
