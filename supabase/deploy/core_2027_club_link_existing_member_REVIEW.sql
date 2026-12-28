-- Reviewed direct membership resolution: explicit existing target, no fallback on invalid id.
-- No data migration. Existing administrative records, attendance, payments and documents remain attached.
BEGIN;
DO $$ BEGIN
 IF (select md5(prosrc) from pg_proc where oid='public.app_kombax_club_link_resolve_r307(uuid,boolean,uuid)'::regprocedure) IS DISTINCT FROM 'f8003a7d1ea4e435ac6a472be8385714' THEN
  RAISE EXCEPTION 'KOMBAX_LINK_RESOLVE_SOURCE_DRIFT';
 END IF;
END $$;
-- One personal account has one administrative student record per club. Unlinked
-- records remain nullable and tutor relationships stay in their own table.
-- Refuse migration rather than merging or rewriting any historical duplicates.
DO $$ BEGIN
 IF EXISTS(select 1 from public.socios where perfil_id is not null group by club_id,perfil_id having count(*)>1) THEN
  RAISE EXCEPTION 'KOMBAX_DUPLICATE_LINKED_STUDENTS_REVIEW_REQUIRED';
 END IF;
END $$;
CREATE UNIQUE INDEX kx_socios_one_account_per_club_r20234 ON public.socios(club_id,perfil_id) WHERE perfil_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.app_kombax_club_link_resolve_r307(p_thread_id uuid, p_approve boolean, p_socio_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_thread public.kombax_club_interest_threads_r58;v_account uuid;v_email text;v_confirmed timestamptz;v_profile public.perfiles;v_socio public.socios;v_other uuid;v_mode text;v_birth date;v_created boolean:=false;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED';end if;
  select * into v_thread from public.kombax_club_interest_threads_r58 where id=p_thread_id for update;
  if v_thread.id is null then raise exception 'KOMBAX_CLUB_LINK_REQUEST_NOT_FOUND';end if;
  if v_thread.estado<>'abierta' then raise exception 'KOMBAX_CLUB_LINK_REQUEST_ALREADY_RESOLVED';end if;
  if not(public.tiene_rol_club(v_thread.club_id,'direccion','secretaria') or exists(select 1 from public.miembros_club mc where mc.club_id=v_thread.club_id and mc.perfil_id=v_uid and mc.activo and mc.coordinacion)) then raise exception 'KOMBAX_CLUB_LINK_REQUEST_FORBIDDEN';end if;
  if p_approve is null then raise exception 'KOMBAX_CLUB_LINK_DECISION_REQUIRED';end if;
  if not p_approve then update public.kombax_club_interest_threads_r58 set estado='cerrada',resolved_by=v_uid,resolved_at=now(),resolution='rejected',actualizada_en=now() where id=v_thread.id;return jsonb_build_object('ok',true,'estado','rechazada','thread_id',v_thread.id);end if;
  if not exists(select 1 from public.clubes where id=v_thread.club_id and activo) then raise exception 'KOMBAX_CLUB_NOT_AVAILABLE';end if;
  v_account:=v_thread.account_id;select lower(coalesce(u.email,'')),u.email_confirmed_at into v_email,v_confirmed from auth.users u where u.id=v_account and u.deleted_at is null;
  if v_confirmed is null or nullif(btrim(v_email),'') is null then raise exception 'KOMBAX_EMAIL_VERIFICATION_REQUIRED';end if;select * into v_profile from public.perfiles where id=v_account;if v_profile.id is null then raise exception 'KOMBAX_PROFILE_REQUIRED';end if;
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
    select a.fecha_nacimiento into v_birth from public.kombax_account_private_r117 a where a.perfil_id=v_account;
    if v_birth is null or v_birth>(current_date-interval '16 years')::date then raise exception 'KOMBAX_MEMBER_AGE_REQUIRED';end if;
    -- An explicitly selected target is an instruction to link THAT record, never to create another.
    if v_thread.target_socio_id is not null and p_socio_id is distinct from v_thread.target_socio_id then raise exception 'KOMBAX_MEMBER_EXPLICIT_TARGET_REQUIRED';end if;
    if p_socio_id is not null then
      select * into v_socio from public.socios where id=p_socio_id and club_id=v_thread.club_id for update;
      if v_socio.id is null then raise exception 'KOMBAX_SELECTED_STUDENT_NOT_FOUND';end if;
    else
      select * into v_socio from public.socios s where s.club_id=v_thread.club_id and s.perfil_id=v_account for update;
      if v_socio.id is null and exists(
        select 1 from public.socios s where s.club_id=v_thread.club_id and s.perfil_id is null
          and (lower(btrim(coalesce(s.email,'')))=v_email
               or (nullif(btrim(coalesce(s.email,'')),'') is null
                   and nullif(btrim(coalesce(v_profile.nombre,'')),'') is not null
                   and nullif(btrim(coalesce(v_profile.apellidos,'')),'') is not null
                   and lower(btrim(s.nombre))=lower(btrim(v_profile.nombre))
                   and lower(btrim(s.apellidos))=lower(btrim(v_profile.apellidos))
                   and (s.fecha_nacimiento is null or s.fecha_nacimiento=v_birth)))
      ) then raise exception 'KOMBAX_EXPLICIT_EXISTING_STUDENT_REVIEW_REQUIRED';end if;
    end if;
    if v_socio.id is null or v_socio.perfil_id is null then
      if exists(select 1 from public.socios s where s.club_id=v_thread.club_id and s.perfil_id is not null and s.perfil_id<>v_account and lower(btrim(coalesce(s.email,'')))=v_email) then raise exception 'KOMBAX_SELECTED_STUDENT_EMAIL_MISMATCH';end if;
    end if;
    if v_socio.id is null then
      insert into public.socios(club_id,perfil_id,nombre,apellidos,email,estado,kombax_acceso_estado,kombax_acceso_email,kombax_acceso_modo,kombax_acceso_actualizado_en,kombax_vinculado_en)
      values(v_thread.club_id,v_account,coalesce(nullif(btrim(v_profile.nombre),''),split_part(v_email,'@',1)),coalesce(nullif(btrim(v_profile.apellidos),''),'—'),v_email,'activo','activo',v_email,'alumno',now(),now()) returning * into v_socio;
      v_created:=true;
    else
      if v_socio.estado is distinct from 'activo' then raise exception 'KOMBAX_STUDENT_NOT_ACTIVE';end if;
      if v_socio.perfil_id is not null and v_socio.perfil_id<>v_account then raise exception 'KOMBAX_STUDENT_ALREADY_LINKED_TO_OTHER_ACCOUNT';end if;
      if v_socio.fecha_nacimiento is not null and v_socio.fecha_nacimiento<>v_birth then raise exception 'KOMBAX_SELECTED_STUDENT_BIRTHDATE_MISMATCH';end if;
      if v_socio.perfil_id is null and nullif(btrim(coalesce(v_socio.email,'')),'') is not null and lower(btrim(v_socio.email))<>v_email then raise exception 'KOMBAX_SELECTED_STUDENT_EMAIL_MISMATCH';end if;
      if v_socio.perfil_id is null and exists(select 1 from public.socios s where s.club_id=v_thread.club_id and s.id<>v_socio.id and s.perfil_id is null and lower(btrim(coalesce(s.email,'')))=v_email) then raise exception 'KOMBAX_EXPLICIT_EXISTING_STUDENT_REVIEW_REQUIRED';end if;
      select id into v_other from public.socios where club_id=v_thread.club_id and perfil_id=v_account and id<>v_socio.id limit 1;if v_other is not null then raise exception 'KOMBAX_ACCOUNT_ALREADY_HAS_STUDENT_MEMBERSHIP_IN_CLUB';end if;
      update public.socios set perfil_id=v_account,email=coalesce(nullif(email,''),v_email),kombax_acceso_estado='activo',kombax_acceso_email=v_email,kombax_acceso_modo='alumno',kombax_acceso_actualizado_en=now(),kombax_vinculado_en=coalesce(kombax_vinculado_en,now()),actualizado_en=now() where id=v_socio.id returning * into v_socio;
    end if;
    insert into public.miembros_club(club_id,perfil_id,rol,activo,coordinacion) values(v_thread.club_id,v_account,'alumno',true,false) on conflict(club_id,perfil_id,rol) do update set activo=true;
    update public.identidades_sociales set club_origen_id=v_thread.club_id,socio_origen_id=v_socio.id,actualizado_en=now() where perfil_id=v_account and estado='activa';v_mode:='miembro';
  end if;
  update public.kombax_club_interest_threads_r58 set estado='respondida',target_socio_id=v_socio.id,resolved_by=v_uid,resolved_at=now(),resolution='approved',actualizada_en=now() where id=v_thread.id;
  insert into public.notificaciones(club_id,perfil_id,clave,tipo,titulo,cuerpo,ruta,datos,creada_por)
  values(v_thread.club_id,v_account,'club-link-approved-'||v_thread.id,'inscripcion','Vinculación aprobada',case when v_mode='familia' then 'El club ha autorizado tu acceso familiar.' else 'El club ha confirmado tu membresía.' end,case when v_mode='familia' then 'students' else 'social' end,jsonb_build_object('thread_id',v_thread.id,'club_id',v_thread.club_id,'socio_id',v_socio.id,'mode',v_mode),v_uid) on conflict do nothing;
  return jsonb_build_object('ok',true,'estado','aprobada','thread_id',v_thread.id,'club_id',v_thread.club_id,'socio_id',v_socio.id,'mode',v_mode,'membership_created',v_created,'private_club_access_enabled',true);
end $function$
;
CREATE FUNCTION public.app_kx_club_link_candidates_r20234(p_thread_id uuid,p_query text default '',p_offset integer default 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path=''
AS $$
declare v_uid uuid:=auth.uid(); v_thread public.kombax_club_interest_threads_r58; v_query text:=lower(btrim(coalesce(p_query,''))); v_email text; v_name text; v_last text;
begin
 if v_uid is null or p_offset is null or p_offset<0 or p_offset>100000 or length(v_query)>120 then raise exception 'KOMBAX_LINK_CANDIDATES_INVALID';end if;
 select * into v_thread from public.kombax_club_interest_threads_r58 where id=p_thread_id;
 if v_thread.id is null or v_thread.estado<>'abierta' or v_thread.request_kind<>'member' then raise exception 'KOMBAX_CLUB_LINK_REQUEST_NOT_FOUND';end if;
 if not exists(select 1 from public.miembros_club mc where mc.club_id=v_thread.club_id and mc.perfil_id=v_uid and mc.activo and (mc.rol::text in ('direccion','secretaria') or mc.coordinacion)) then raise exception 'KOMBAX_CLUB_LINK_REQUEST_FORBIDDEN';end if;
 if not exists(select 1 from public.clubes where id=v_thread.club_id and activo) then raise exception 'KOMBAX_CLUB_NOT_AVAILABLE';end if;
 select lower(btrim(coalesce(u.email,''))),lower(btrim(coalesce(p.nombre,''))),lower(btrim(coalesce(p.apellidos,''))) into v_email,v_name,v_last
 from auth.users u join public.perfiles p on p.id=u.id where u.id=v_thread.account_id and u.email_confirmed_at is not null and u.deleted_at is null;
 if nullif(v_email,'') is null then raise exception 'KOMBAX_EMAIL_VERIFICATION_REQUIRED';end if;
 return (
   with matched as (
      select s.id,s.nombre,s.apellidos,
         case when s.telefono is null or btrim(s.telefono)='' then null else right(btrim(s.telefono),4) end telefono_fin,
         nullif(lower(btrim(coalesce(s.email,'')))=v_email,false) as email_coincide,
         (lower(btrim(s.nombre))=v_name and lower(btrim(s.apellidos))=v_last) as nombre_coincide
      from public.socios s
      where s.club_id=v_thread.club_id and s.estado='activo'
      and (s.perfil_id is null or s.perfil_id=v_thread.account_id)
      and (v_thread.target_socio_id is null or s.id=v_thread.target_socio_id)
      and (v_query='' or strpos(lower(concat_ws(' ',s.nombre,s.apellidos,s.email,s.telefono)),v_query)>0)
   ), paged as (
      select * from matched order by email_coincide desc nulls last,nombre_coincide desc,apellidos,nombre,id limit 50 offset p_offset
   ) select jsonb_build_object('thread_id',v_thread.id,'club_id',v_thread.club_id,'total',(select count(*) from matched),
     'items',coalesce((select jsonb_agg(to_jsonb(paged) order by email_coincide desc nulls last,nombre_coincide desc,apellidos,nombre,id) from paged),'[]'::jsonb))
 );
end$$;
REVOKE ALL ON FUNCTION public.app_kx_club_link_candidates_r20234(uuid,text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_club_link_candidates_r20234(uuid,text,integer) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
