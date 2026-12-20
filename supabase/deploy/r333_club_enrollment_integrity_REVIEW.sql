-- KOMBAX club enrollment integrity: exact member links, idempotent approval, adult tutor gate.
-- No bulk data updates. Production preflight is required; run the associated PGlite test first.
-- Reviewed live definitions; fail closed if another deployment has changed them.
do $$begin if md5(pg_get_functiondef('public.app_aprobar_preinscripcion(uuid)'::regprocedure)) is distinct from '159117842c47919cb955763e305f102b' then raise exception 'KX_ENROLLMENT_BASE_CHANGED';end if;end$$;
do $$begin if md5(pg_get_functiondef('public.app_kombax_alumno_aceptar_r59(text)'::regprocedure)) is distinct from 'a975544d3297dde363284d2b0a986a58' then raise exception 'KX_ENROLLMENT_BASE_CHANGED';end if;end$$;
do $$begin if md5(pg_get_functiondef('public.app_kombax_preinscripcion_aprobar_r59(uuid)'::regprocedure)) is distinct from 'd7f87bf9f4c9cebceb29f1613d14f970' then raise exception 'KX_ENROLLMENT_BASE_CHANGED';end if;end$$;
CREATE OR REPLACE FUNCTION public.app_aprobar_preinscripcion(p_preinscripcion_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  p public.preinscripciones;
  v_socio uuid;
  v_ocupacion integer;
  v_plazas integer;
  v_email text;
  v_email_count integer:=0;
  v_possible_count integer:=0;
  v_disciplina_id uuid;
  v_grupo_id uuid;
  v_matricula uuid;
begin
  select * into p
  from public.preinscripciones
  where id=p_preinscripcion_id
  for update;

  if p.id is null then raise exception 'Preinscripción no encontrada'; end if;
  if not public.tiene_rol_club(p.club_id,'direccion','secretaria') then
    raise exception 'No tienes permiso';
  end if;

  if p.target_socio_id_r120 is not null then
    select s.id into v_socio from public.socios s where s.id=p.target_socio_id_r120 and s.club_id=p.club_id;
    if v_socio is null then raise exception 'MEMBER_CONTEXT_MISMATCH';end if;
    if p.estado='aprobada' then return v_socio;end if;
  end if;
  v_email:=lower(btrim(coalesce(p.email_acceso,p.tutor_email,'')));
  v_disciplina_id:=p.disciplina_id;
  v_grupo_id:=p.grupo_id;

  -- Historical approvals without an exact link require an explicit administrative review.
  if p.estado='aprobada' then
    raise exception 'KOMBAX_APPROVED_LINK_REVIEW_REQUIRED';
  end if;

  if p.estado in ('rechazada','cancelada') then
    raise exception 'La solicitud está cerrada';
  end if;

  -- Disciplina y grupo son opcionales para aprobar y registrar la ficha básica.
  -- Si hay grupo pero no disciplina, deducimos la disciplina del grupo.
  if v_grupo_id is not null and v_disciplina_id is null then
    select g.disciplina_id
      into v_disciplina_id
    from public.grupos g
    where g.id=v_grupo_id
      and g.club_id=p.club_id
      and g.activo;

    if v_disciplina_id is null then
      raise exception 'El grupo no está disponible';
    end if;
  end if;

  if v_disciplina_id is not null
     and not exists(
       select 1
       from public.disciplinas d
       where d.id=v_disciplina_id
         and d.club_id=p.club_id
         and d.activa
     ) then
    raise exception 'La disciplina seleccionada no está disponible';
  end if;

  if v_grupo_id is not null then
    select g.plazas
      into v_plazas
    from public.grupos g
    where g.id=v_grupo_id
      and g.club_id=p.club_id
      and g.disciplina_id=v_disciplina_id
      and g.activo;

    if not found then
      raise exception 'El grupo no está disponible para la disciplina';
    end if;

    select count(distinct sd.socio_id)
      into v_ocupacion
    from public.socio_disciplinas sd
    where sd.club_id=p.club_id
      and sd.grupo_id=v_grupo_id
      and sd.activa;

    if v_plazas is not null and v_ocupacion>=v_plazas then
      update public.preinscripciones
         set estado='lista_espera',
             revisada_por=auth.uid(),
             revisada_en=now(),
             observaciones=coalesce(observaciones,'Grupo completo: trasladada automáticamente a lista de espera.')
       where id=p.id;
      raise exception 'El grupo está completo. La solicitud se ha trasladado a lista de espera';
    end if;
  end if;

  if p.tarifa_id is not null
     and not exists(
       select 1
       from public.tarifas
       where id=p.tarifa_id and club_id=p.club_id and activa
     ) then
    raise exception 'La tarifa seleccionada no está disponible';
  end if;

  if p.tipo_solicitud='adulto' then
    if v_socio is null and p.solicitante_perfil_id is not null then
      select s.id into v_socio
      from public.socios s
      where s.club_id=p.club_id
        and s.perfil_id=p.solicitante_perfil_id
      order by s.creado_en desc
      limit 1;
    end if;

    if v_socio is null and v_email<>'' then
      select count(*) into v_email_count
      from public.socios s
      where s.club_id=p.club_id
        and lower(btrim(coalesce(s.email,'')))=v_email
        and s.estado<>'baja';

      if v_email_count>1 then
        raise exception 'KOMBAX_AMBIGUOUS_EXISTING_MEMBER_EMAIL';
      end if;

      if v_email_count=1 then
        select s.id into v_socio
        from public.socios s
        where s.club_id=p.club_id
          and lower(btrim(coalesce(s.email,'')))=v_email
          and s.estado<>'baja'
        limit 1;
      end if;
    end if;

    if v_socio is null and p.fecha_nacimiento is not null then
      select count(*) into v_possible_count
      from public.socios s
      where s.club_id=p.club_id
        and s.perfil_id is null
        and coalesce(btrim(s.email),'')=''
        and lower(btrim(s.nombre))=lower(btrim(p.nombre))
        and lower(btrim(s.apellidos))=lower(btrim(p.apellidos))
        and s.fecha_nacimiento=p.fecha_nacimiento
        and s.estado<>'baja';

      if v_possible_count>0 then
        raise exception 'KOMBAX_POSSIBLE_IMPORTED_MEMBER_REVIEW_REQUIRED';
      end if;
    end if;
  elsif v_socio is null then
    select s.id into v_socio
    from public.socios s
    where s.club_id=p.club_id
      and lower(s.nombre)=lower(p.nombre)
      and lower(s.apellidos)=lower(p.apellidos)
      and s.fecha_nacimiento is not distinct from p.fecha_nacimiento
    order by s.creado_en desc
    limit 1;
  end if;

  if v_socio is not null and p.tipo_solicitud='adulto' and p.solicitante_perfil_id is not null and exists(
    select 1 from public.socios s where s.id=v_socio and s.perfil_id is not null and s.perfil_id<>p.solicitante_perfil_id
  ) then raise exception 'KOMBAX_STUDENT_ALREADY_LINKED_TO_OTHER_ACCOUNT';end if;

  if v_socio is null then
    insert into public.socios(
      club_id,perfil_id,nombre,apellidos,fecha_nacimiento,telefono,email,
      tutor_nombre,tarifa_id,estado,kombax_acceso_estado
    )
    values(
      p.club_id,
      case when p.tipo_solicitud='adulto' then p.solicitante_perfil_id end,
      p.nombre,p.apellidos,p.fecha_nacimiento,p.telefono,
      case when p.tipo_solicitud='adulto' then nullif(v_email,'') else null end,
      case when p.tipo_solicitud='menor' then p.tutor_nombre end,
      p.tarifa_id,'activo',
      case when p.tipo_solicitud='adulto' and p.solicitante_perfil_id is not null
           then 'activo' else 'sin_activar' end
    )
    returning id into v_socio;
  else
    update public.socios
       set nombre=p.nombre,
           apellidos=p.apellidos,
           fecha_nacimiento=p.fecha_nacimiento,
           telefono=p.telefono,
           email=case when p.tipo_solicitud='adulto' then coalesce(nullif(v_email,''),email) else email end,
           tutor_nombre=case when p.tipo_solicitud='menor' then p.tutor_nombre else tutor_nombre end,
           tarifa_id=coalesce(p.tarifa_id,tarifa_id),
           estado='activo',
           actualizado_en=now()
     where id=v_socio;
  end if;

  -- Solo se crea matrícula deportiva cuando existe disciplina.
  if v_disciplina_id is not null then
    select sd.id into v_matricula
    from public.socio_disciplinas sd
    where sd.club_id=p.club_id
      and sd.socio_id=v_socio
      and sd.disciplina_id=v_disciplina_id
      and sd.grupo_id is not distinct from v_grupo_id
    order by sd.activa desc,sd.fecha_inicio desc,sd.id desc
    limit 1;

    if v_matricula is null then
      insert into public.socio_disciplinas(
        club_id,socio_id,disciplina_id,grupo_id,activa,fecha_inicio,fecha_fin
      )
      values(
        p.club_id,v_socio,v_disciplina_id,v_grupo_id,true,current_date,null
      );
    else
      update public.socio_disciplinas
         set grupo_id=v_grupo_id,
             activa=true,
             fecha_fin=null
       where id=v_matricula;
    end if;
  end if;

  if p.target_socio_id_r120 is null and p.tipo_solicitud='menor' and p.solicitante_perfil_id is not null then
    insert into public.tutores_socios(
      club_id,tutor_perfil_id,socio_id,parentesco,contacto_principal
    )
    values(
      p.club_id,p.solicitante_perfil_id,v_socio,
      coalesce(p.parentesco,'Tutor/a responsable'),
      not exists(
        select 1
        from public.tutores_socios
        where club_id=p.club_id and socio_id=v_socio and contacto_principal
      )
    )
    on conflict(club_id,tutor_perfil_id,socio_id)
    do update set parentesco=excluded.parentesco;
  end if;

  update public.preinscripciones
     set estado='aprobada',
         target_socio_id_r120=v_socio,
         disciplina_id=v_disciplina_id,
         grupo_id=v_grupo_id,
         revisada_por=auth.uid(),
         revisada_en=now()
   where id=p.id;

  if p.solicitante_perfil_id is not null then
    insert into public.notificaciones(
      club_id,perfil_id,clave,tipo,titulo,cuerpo,ruta,datos,creada_por
    )
    values(
      p.club_id,p.solicitante_perfil_id,
      'preinscripcion-'||p.id||'-aprobada',
      'inscripcion','Inscripción aprobada',
      p.nombre||' ya tiene el alta confirmada.',
      'home',
      jsonb_build_object(
        'preinscripcion_id',p.id,
        'socio_id',v_socio,
        'disciplina_id',v_disciplina_id,
        'grupo_id',v_grupo_id
      ),
      auth.uid()
    )
    on conflict(club_id,perfil_id,clave)
    where clave is not null and perfil_id is not null
    do nothing;
  end if;

  return v_socio;
end;
$function$;

CREATE OR REPLACE FUNCTION public.app_kombax_preinscripcion_aprobar_r59(p_preinscripcion_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  p public.preinscripciones;
  v_socio_id uuid;
  v_socio public.socios;
  v_email text;
  v_inv jsonb;
begin
  select * into p
  from public.preinscripciones
  where id=p_preinscripcion_id for update;

  if p.id is null then raise exception 'Preinscripción no encontrada'; end if;
  if not public.tiene_rol_club(p.club_id,'direccion','secretaria') then raise exception 'No tienes permiso'; end if;

  -- A retry never guesses a historical identity or generates a fresh invitation.
  if p.estado='aprobada' then
    if p.target_socio_id_r120 is null or not exists(select 1 from public.socios s where s.id=p.target_socio_id_r120 and s.club_id=p.club_id) then
      raise exception 'KOMBAX_APPROVED_LINK_REVIEW_REQUIRED';
    end if;
    return jsonb_build_object('ok',true,'socio_id',p.target_socio_id_r120,
      'activation',case when p.kombax_activacion_estado='activa' then 'already_linked' when p.kombax_activacion_estado='invitacion_pendiente' then 'invitation_pending' when p.kombax_activacion_estado='pendiente_email' then 'missing_email' else 'pending_review' end,
      'invitation_id',p.kombax_invitacion_id,'invitation_required',p.kombax_invitacion_id is not null);
  end if;
  if p.tipo_solicitud='menor' and p.solicitante_perfil_id is not null and not exists(
    select 1 from auth.users u join public.kombax_account_private_r117 d on d.perfil_id=u.id
    where u.id=p.solicitante_perfil_id and u.email_confirmed_at is not null and u.deleted_at is null
      and d.fecha_nacimiento<=(current_date-interval '18 years')::date
  ) then raise exception 'KOMBAX_AUTHORIZED_ADULT_TUTOR_REQUIRED'; end if;
  v_email:=lower(btrim(coalesce(p.email_acceso,p.tutor_email,'')));
  v_socio_id:=public.app_aprobar_preinscripcion(p_preinscripcion_id);

  select * into v_socio
  from public.socios
  where id=v_socio_id and club_id=p.club_id
  for update;
  if not found then raise exception 'MEMBER_CONTEXT_MISMATCH'; end if;

  -- Adulto con cuenta ya autenticada: la aprobación del club basta.
  if p.tipo_solicitud='adulto' and v_socio.perfil_id is not null then
    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion)
    values(p.club_id,v_socio.perfil_id,'alumno',true,false)
    on conflict(club_id,perfil_id,rol) do update set activo=true;

    update public.socios
    set kombax_acceso_estado='activo',
        kombax_acceso_email=coalesce(nullif(v_email,''),email),
        kombax_acceso_modo='alumno',
        kombax_acceso_actualizado_en=now(),
        kombax_vinculado_en=coalesce(kombax_vinculado_en,now())
    where id=v_socio_id;

    update public.preinscripciones
    set kombax_activacion_estado='activa'
    where id=p.id;

    return jsonb_build_object(
      'ok',true,'socio_id',v_socio_id,'activation','already_linked',
      'email',v_email,'modo','alumno','invitation_required',false
    );
  end if;

  -- Menor solicitado desde una cuenta de padre/madre/tutor ya autenticada:
  -- la aprobación del club autoriza directamente el vínculo familiar; no exige código.
  if p.tipo_solicitud='menor' and p.solicitante_perfil_id is not null then
    insert into public.tutores_socios(
      club_id,tutor_perfil_id,socio_id,parentesco,contacto_principal
    )
    values(
      p.club_id,p.solicitante_perfil_id,v_socio_id,
      coalesce(nullif(p.parentesco,''),'Tutor/a responsable'),true
    )
    on conflict(club_id,tutor_perfil_id,socio_id)
    do update set parentesco=excluded.parentesco,contacto_principal=true;

    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion)
    values(p.club_id,p.solicitante_perfil_id,'familia',true,false)
    on conflict(club_id,perfil_id,rol) do update set activo=true;

    update public.socios
    set kombax_acceso_estado='activo',
        kombax_acceso_email=nullif(v_email,''),
        kombax_acceso_modo='tutor',
        kombax_acceso_actualizado_en=now(),
        kombax_vinculado_en=coalesce(kombax_vinculado_en,now())
    where id=v_socio_id;

    update public.preinscripciones
    set kombax_activacion_estado='activa',
        kombax_invitacion_id=null
    where id=p.id;

    return jsonb_build_object(
      'ok',true,'socio_id',v_socio_id,'activation','family_linked',
      'email',v_email,'modo','tutor','invitation_required',false
    );
  end if;

  -- Altas administrativas sin cuenta previa: la invitación sigue siendo una vía válida.
  if v_email='' then
    update public.preinscripciones
    set kombax_activacion_estado='pendiente_email'
    where id=p.id;

    return jsonb_build_object(
      'ok',true,'socio_id',v_socio_id,'activation','missing_email',
      'invitation_required',false
    );
  end if;

  -- R280 serializes by recipient and never revokes a different child's pending invitation.
  begin
    v_inv:=public.app_kombax_student_invite_get_or_create_bound_r280(p.club_id,v_socio_id,v_email);
  exception when raise_exception then
    if sqlerrm<>'STUDENT_INVITATION_ACTIVE_CONFLICT' then raise;end if;
    update public.preinscripciones set kombax_activacion_estado='pendiente_alta',
      target_socio_id_r120=v_socio_id where id=p.id;
    return jsonb_build_object('ok',true,'socio_id',v_socio_id,'activation','invitation_conflict','invitation_required',false);
  end;

  update public.preinscripciones
  set kombax_activacion_estado='invitacion_pendiente',
      kombax_invitacion_id=(v_inv->>'id')::uuid,
      email_acceso=v_email
  where id=p.id;

  return jsonb_build_object(
    'ok',true,'socio_id',v_socio_id,'activation','invitation_pending',
    'email',v_email,'invitation_id',v_inv->>'id',
    'modo',case when p.tipo_solicitud='menor' then 'tutor' else 'alumno' end,
    'invitation_required',true
  );
end $function$;

CREATE OR REPLACE FUNCTION public.app_kombax_alumno_aceptar_r59(p_codigo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_uid uuid:=auth.uid(); v_email text; v_confirmed timestamptz; v_inv public.invitaciones_club; v_socio public.socios;
  v_age integer; v_mode text; v_other uuid;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  select lower(coalesce(email,'')),email_confirmed_at into v_email,v_confirmed from auth.users where id=v_uid and deleted_at is null;
  if v_confirmed is null then raise exception 'KOMBAX_EMAIL_VERIFICATION_REQUIRED'; end if;
  select * into v_inv from public.invitaciones_club i
  where upper(i.codigo)=upper(btrim(coalesce(p_codigo,''))) and i.tipo_invitacion='alumno' and i.estado='pendiente' for update;
  if v_inv.id is null or v_inv.socio_id is null then raise exception 'KOMBAX_BOUND_STUDENT_INVITATION_REQUIRED'; end if;
  if v_inv.expira_en<=now() then update public.invitaciones_club set estado='caducada' where id=v_inv.id; raise exception 'La invitación ha caducado'; end if;
  if lower(v_inv.email)<>v_email then raise exception 'La invitación pertenece a otro correo'; end if;
  if not exists(select 1 from public.clubes where id=v_inv.club_id and activo) then raise exception 'KOMBAX_CLUB_NOT_ACTIVE';end if;
  perform pg_advisory_xact_lock(hashtext(v_inv.club_id::text||':'||v_uid::text));
  select * into v_socio from public.socios where id=v_inv.socio_id and club_id=v_inv.club_id for update;
  if v_socio.id is null then raise exception 'KOMBAX_STUDENT_NOT_FOUND'; end if;
  if v_socio.estado in ('baja','suspendido') then raise exception 'KOMBAX_STUDENT_NOT_ACTIVE'; end if;
  if v_socio.fecha_nacimiento is null then raise exception 'KOMBAX_BIRTHDATE_REQUIRED_BEFORE_ACTIVATION'; end if;
  v_age:=extract(year from age(current_date,v_socio.fecha_nacimiento));

  insert into public.perfiles(id,nombre,apellidos)
  values(v_uid,coalesce(nullif(auth.jwt()->'user_metadata'->>'nombre',''),split_part(v_email,'@',1)),coalesce(auth.jwt()->'user_metadata'->>'apellidos',''))
  on conflict(id) do nothing;

  if v_age<16 then
    if not exists(select 1 from public.kombax_account_private_r117 d where d.perfil_id=v_uid
       and d.fecha_nacimiento<=(current_date-interval '18 years')::date)
    then raise exception 'KOMBAX_AUTHORIZED_ADULT_TUTOR_REQUIRED';end if;
    insert into public.tutores_socios(club_id,tutor_perfil_id,socio_id,parentesco,contacto_principal)
    values(v_inv.club_id,v_uid,v_socio.id,'Tutor/a responsable',true)
    on conflict(club_id,tutor_perfil_id,socio_id) do update set contacto_principal=true;
    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion)
    values(v_inv.club_id,v_uid,'familia',true,false)
    on conflict(club_id,perfil_id,rol) do update set activo=true;
    v_mode:='tutor';
  else
    if v_socio.perfil_id is not null and v_socio.perfil_id<>v_uid then raise exception 'KOMBAX_STUDENT_ALREADY_LINKED_TO_OTHER_ACCOUNT'; end if;
    select id into v_other from public.socios where club_id=v_inv.club_id and perfil_id=v_uid and id<>v_socio.id limit 1;
    if v_other is not null then raise exception 'KOMBAX_ACCOUNT_ALREADY_HAS_STUDENT_MEMBERSHIP_IN_CLUB'; end if;
    update public.socios set perfil_id=v_uid where id=v_socio.id and club_id=v_inv.club_id;
    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion)
    values(v_inv.club_id,v_uid,'alumno',true,false)
    on conflict(club_id,perfil_id,rol) do update set activo=true;
    v_mode:='alumno';
  end if;

  update public.socios set kombax_acceso_estado='activo',kombax_acceso_email=v_email,kombax_acceso_modo=v_mode,
    kombax_acceso_actualizado_en=now(),kombax_vinculado_en=coalesce(kombax_vinculado_en,now())
  where id=v_socio.id and club_id=v_inv.club_id;
  update public.invitaciones_club set estado='aceptada',aceptado_por=v_uid,aceptado_en=now() where id=v_inv.id;
  -- A family email may belong to multiple pupils. Only the exact invitation or target member may activate a request.
  update public.preinscripciones set kombax_activacion_estado='activa',target_socio_id_r120=v_socio.id,kombax_invitacion_id=v_inv.id
    where club_id=v_inv.club_id and estado='aprobada'
      and (kombax_invitacion_id=v_inv.id or (target_socio_id_r120=v_socio.id and kombax_activacion_estado is distinct from 'activa'))
      and (target_socio_id_r120 is null or target_socio_id_r120=v_socio.id);
  return jsonb_build_object('ok',true,'club_id',v_inv.club_id,'socio_id',v_socio.id,'modo',v_mode,'estado','activo');
end $function$;
