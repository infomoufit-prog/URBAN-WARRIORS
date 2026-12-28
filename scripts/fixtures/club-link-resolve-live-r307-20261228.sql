CREATE OR REPLACE FUNCTION public.app_kombax_club_link_resolve_r307(p_thread_id uuid, p_approve boolean, p_socio_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_thread public.kombax_club_interest_threads_r58;v_account uuid;v_email text;v_confirmed timestamptz;v_profile public.perfiles;v_socio public.socios;v_other uuid;v_mode text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
  select * into v_thread from public.kombax_club_interest_threads_r58 where id=p_thread_id for update;
  if v_thread.id is null then raise exception 'KOMBAX_CLUB_LINK_REQUEST_NOT_FOUND';end if;
  if v_thread.estado<>'abierta' then raise exception 'KOMBAX_CLUB_LINK_REQUEST_ALREADY_RESOLVED';end if;
  if not(public.tiene_rol_club(v_thread.club_id,'direccion','secretaria') or exists(select 1 from public.miembros_club mc where mc.club_id=v_thread.club_id and mc.perfil_id=v_uid and mc.activo and mc.coordinacion)) then raise exception 'KOMBAX_CLUB_LINK_REQUEST_FORBIDDEN';end if;
  if not p_approve then update public.kombax_club_interest_threads_r58 set estado='cerrada',resolved_by=v_uid,resolved_at=now(),resolution='rejected',actualizada_en=now() where id=v_thread.id;return jsonb_build_object('ok',true,'estado','rechazada','thread_id',v_thread.id);end if;
  v_account:=v_thread.account_id;select lower(coalesce(u.email,'')),u.email_confirmed_at into v_email,v_confirmed from auth.users u where u.id=v_account and u.deleted_at is null;
  if v_confirmed is null then raise exception 'KOMBAX_EMAIL_VERIFICATION_REQUIRED';end if;select * into v_profile from public.perfiles where id=v_account;if v_profile.id is null then raise exception 'KOMBAX_PROFILE_REQUIRED';end if;
  if v_thread.request_kind='family' then
     if not exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=v_account and a.fecha_nacimiento <= (current_date-interval '18 years')::date) then raise exception 'KOMBAX_TUTOR_ADULT_REQUIRED'; end if;
     if p_socio_id is null or (v_thread.target_socio_id is not null and p_socio_id<>v_thread.target_socio_id) then raise exception 'KOMBAX_FAMILY_EXPLICIT_TARGET_REQUIRED';end if;
    select * into v_socio from public.socios where id=coalesce(p_socio_id,v_thread.target_socio_id) and club_id=v_thread.club_id for update;
    if v_socio.id is null then raise exception 'KOMBAX_FAMILY_STUDENT_REQUIRED';end if;if v_socio.estado in ('baja','suspendido') then raise exception 'KOMBAX_STUDENT_NOT_ACTIVE';end if;
    insert into public.tutores_socios(club_id,tutor_perfil_id,socio_id,parentesco,contacto_principal) values(v_thread.club_id,v_account,v_socio.id,'Familiar / tutor autorizado',true)
      on conflict(club_id,tutor_perfil_id,socio_id) do update set contacto_principal=true;
    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion) values(v_thread.club_id,v_account,'familia',true,false) on conflict(club_id,perfil_id,rol) do update set activo=true;
    update public.socios set kombax_acceso_estado='activo',kombax_acceso_email=coalesce(kombax_acceso_email,v_email),kombax_acceso_modo='tutor',kombax_acceso_actualizado_en=now(),kombax_vinculado_en=coalesce(kombax_vinculado_en,now()) where id=v_socio.id;
    v_mode:='familia';
  else
    if not exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=v_account and a.fecha_nacimiento <= (current_date-interval '16 years')::date) then raise exception 'KOMBAX_MEMBER_AGE_REQUIRED';end if;
    if p_socio_id is not null then select * into v_socio from public.socios where id=p_socio_id and club_id=v_thread.club_id for update;
    else select * into v_socio from public.socios s where s.club_id=v_thread.club_id and s.perfil_id=v_account for update;
       if v_socio.id is null and exists(select 1 from public.socios s where s.club_id=v_thread.club_id and s.perfil_id is null and lower(btrim(coalesce(s.email,'')))=v_email) then raise exception 'KOMBAX_EXPLICIT_EXISTING_STUDENT_REVIEW_REQUIRED';end if;end if;
    if v_socio.id is null then
      insert into public.socios(club_id,perfil_id,nombre,apellidos,email,estado,kombax_acceso_estado,kombax_acceso_email,kombax_acceso_modo,kombax_acceso_actualizado_en,kombax_vinculado_en)
      values(v_thread.club_id,v_account,coalesce(nullif(btrim(v_profile.nombre),''),split_part(v_email,'@',1)),coalesce(nullif(btrim(v_profile.apellidos),''),'—'),v_email,'activo','activo',v_email,'alumno',now(),now()) returning * into v_socio;
    else
      if v_socio.perfil_id is not null and v_socio.perfil_id<>v_account then raise exception 'KOMBAX_STUDENT_ALREADY_LINKED_TO_OTHER_ACCOUNT';end if;
      select id into v_other from public.socios where club_id=v_thread.club_id and perfil_id=v_account and id<>v_socio.id limit 1;if v_other is not null then raise exception 'KOMBAX_ACCOUNT_ALREADY_HAS_STUDENT_MEMBERSHIP_IN_CLUB';end if;
      update public.socios set perfil_id=v_account,email=coalesce(nullif(email,''),v_email),kombax_acceso_estado='activo',kombax_acceso_email=v_email,kombax_acceso_modo='alumno',kombax_acceso_actualizado_en=now(),kombax_vinculado_en=coalesce(kombax_vinculado_en,now()),actualizado_en=now() where id=v_socio.id returning * into v_socio;
    end if;
    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion) values(v_thread.club_id,v_account,'alumno',true,false) on conflict(club_id,perfil_id,rol) do update set activo=true;
    update public.identidades_sociales set club_origen_id=v_thread.club_id,socio_origen_id=v_socio.id,actualizado_en=now() where perfil_id=v_account and estado='activa';v_mode:='miembro';
  end if;
  update public.kombax_club_interest_threads_r58 set estado='respondida',target_socio_id=v_socio.id,resolved_by=v_uid,resolved_at=now(),resolution='approved',actualizada_en=now() where id=v_thread.id;
  insert into public.notificaciones(club_id,perfil_id,clave,tipo,titulo,cuerpo,ruta,datos,creada_por)
  values(v_thread.club_id,v_account,'club-link-approved-'||v_thread.id,'inscripcion','Vinculación aprobada',case when v_mode='familia' then 'El club ha autorizado tu acceso familiar.' else 'El club ha confirmado tu membresía.' end,case when v_mode='familia' then 'students' else 'social' end,jsonb_build_object('thread_id',v_thread.id,'club_id',v_thread.club_id,'socio_id',v_socio.id,'mode',v_mode),v_uid) on conflict do nothing;
  return jsonb_build_object('ok',true,'estado','aprobada','thread_id',v_thread.id,'club_id',v_thread.club_id,'socio_id',v_socio.id,'mode',v_mode,'private_club_access_enabled',true);
end $function$
;
