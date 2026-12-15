-- R280 multiaccess candidate: no live application. Reuses approved club linking.
begin;
create or replace function public.app_kombax_club_link_resolve_r117(p_thread_id uuid,p_approve boolean,p_socio_id uuid default null)
returns jsonb language plpgsql security definer set search_path to 'public','auth' as $$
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
end $$;
revoke all on function public.app_kombax_club_link_resolve_r117(uuid,boolean,uuid) from public,anon;
grant execute on function public.app_kombax_club_link_resolve_r117(uuid,boolean,uuid) to authenticated;


-- KOMBAX R118 · prevent already-satisfied membership requests
CREATE OR REPLACE FUNCTION public.app_kombax_club_link_request_r117(
  p_club_id uuid,
  p_request_kind text DEFAULT 'member'::text,
  p_mensaje text DEFAULT NULL::text,
  p_target_socio_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public','auth'
AS $function$
declare
  v_uid uuid:=auth.uid();
  v_kind text:=lower(btrim(coalesce(p_request_kind,'member')));
  v_text text:=btrim(coalesce(p_mensaje,''));
  v_thread uuid;
  v_msg uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED'; end if;
  if v_kind not in ('member','family') then raise exception 'KOMBAX_CLUB_LINK_REQUEST_KIND_INVALID'; end if;
  if char_length(v_text)<2 or char_length(v_text)>1000 then raise exception 'KOMBAX_CLUB_INTEREST_TEXT_INVALID'; end if;
  if not exists(select 1 from public.clubes where id=p_club_id and activo) then raise exception 'KOMBAX_CLUB_NOT_AVAILABLE'; end if;
  if p_target_socio_id is not null and not exists(select 1 from public.socios where id=p_target_socio_id and club_id=p_club_id) then
    raise exception 'KOMBAX_STUDENT_NOT_FOUND';
  end if;

  -- R118: a confirmed member must never recreate a pending member request.
  -- Family is intentionally not short-circuited without an explicit target student:
  -- an existing guardian may legitimately request linkage to another child.
  if v_kind='member'
     and exists(
       select 1 from public.miembros_club m
       where m.club_id=p_club_id and m.perfil_id=v_uid and m.activo and m.rol='alumno'
     )
     and exists(
       select 1 from public.socios s
       where s.club_id=p_club_id and s.perfil_id=v_uid and s.estado='activo'
         and s.kombax_acceso_estado='activo'
     ) then
    return jsonb_build_object(
      'ok',true,'already_linked',true,'club_id',p_club_id,
      'request_kind','member','membership_created',false,
      'club_notified',false,'code_required',false,
      'club_authorization_required',false,'private_club_access_enabled',true
    );
  end if;

  if v_kind='family' and p_target_socio_id is not null
     and exists(
       select 1 from public.miembros_club m
       where m.club_id=p_club_id and m.perfil_id=v_uid and m.activo and m.rol='familia'
     )
     and exists(
       select 1 from public.tutores_socios ts
       where ts.club_id=p_club_id and ts.tutor_perfil_id=v_uid and ts.socio_id=p_target_socio_id
     ) then
    return jsonb_build_object(
      'ok',true,'already_linked',true,'club_id',p_club_id,
      'request_kind','family','target_socio_id',p_target_socio_id,
      'membership_created',false,'club_notified',false,'code_required',false,
      'club_authorization_required',false,'private_club_access_enabled',true
    );
  end if;

  insert into public.perfiles(id,nombre,apellidos)
  values(
    v_uid,
    coalesce(auth.jwt()->'user_metadata'->>'nombre',split_part(coalesce(auth.jwt()->>'email','usuario'),'@',1)),
    coalesce(auth.jwt()->'user_metadata'->>'apellidos','')
  ) on conflict(id) do nothing;

  select btrim(concat_ws(' ',p.nombre,p.apellidos)) into v_name
  from public.perfiles p where p.id=v_uid;

  perform pg_advisory_xact_lock(hashtext(p_club_id::text||':'||v_uid::text));
  if exists(select 1 from public.kombax_club_interest_threads_r58 t where t.club_id=p_club_id and t.account_id=v_uid and t.estado='abierta') then
    select t.id into v_thread from public.kombax_club_interest_threads_r58 t where t.club_id=p_club_id and t.account_id=v_uid and t.estado='abierta' and t.request_kind=v_kind and t.target_socio_id is not distinct from p_target_socio_id;
    if v_thread is null then raise exception 'KOMBAX_OTHER_LINK_REQUEST_PENDING';end if;
    return jsonb_build_object('ok',true,'thread_id',v_thread,'already_pending',true,'membership_created',false);
  end if;
  if v_kind='member' and not exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=v_uid and a.fecha_nacimiento <= (current_date-interval '16 years')::date) then raise exception 'KOMBAX_MEMBER_AGE_REQUIRED';end if;
  if v_kind='family' and not exists(select 1 from public.kombax_account_private_r117 a where a.perfil_id=v_uid and a.fecha_nacimiento <= (current_date-interval '18 years')::date) then raise exception 'KOMBAX_TUTOR_ADULT_REQUIRED';end if;
  insert into public.kombax_club_interest_threads_r58(
    club_id,account_id,estado,request_kind,target_socio_id,resolved_by,resolved_at,resolution
  )
  values(p_club_id,v_uid,'abierta',v_kind,p_target_socio_id,null,null,null)
  on conflict(club_id,account_id)
  do update set
    estado='abierta',
    request_kind=excluded.request_kind,
    target_socio_id=excluded.target_socio_id,
    resolved_by=null,
    resolved_at=null,
    resolution=null,
    actualizada_en=now()
  returning id into v_thread;

  insert into public.kombax_club_interest_messages_r58(thread_id,autor_perfil_id,texto)
  values(v_thread,v_uid,v_text)
  returning id into v_msg;

  insert into public.notificaciones(
    club_id,rol_destino,clave,tipo,titulo,cuerpo,ruta,datos,creada_por
  )
  select
    p_club_id,rol,
    'club-link-'||v_thread::text||'-'||rol::text,
    'inscripcion',
    case when v_kind='family' then 'Solicitud de vinculación familiar' else 'Solicitud de vinculación como miembro' end,
    coalesce(nullif(v_name,''),'Una cuenta KOMBAX')||' solicita autorización del club.',
    'members',
    jsonb_build_object(
      'thread_id',v_thread,'account_id',v_uid,'message_id',v_msg,
      'kind','club_link_request','request_kind',v_kind,'target_socio_id',p_target_socio_id
    ),
    v_uid
  from unnest(array['direccion','secretaria']::public.rol_club[]) rol
  on conflict (club_id,rol_destino,clave)
  where (clave is not null and rol_destino is not null)
  do update set
    titulo=excluded.titulo,cuerpo=excluded.cuerpo,ruta=excluded.ruta,datos=excluded.datos,
    leida=false,leida_en=null,ciclo_estado='activo',
    archivado_en=null,archivado_por=null,papelera_en=null,papelera_por=null,creado_en=now();

  return jsonb_build_object(
    'ok',true,'thread_id',v_thread,'message_id',v_msg,'request_kind',v_kind,
    'membership_created',false,'club_notified',true,
    'code_required',false,'club_authorization_required',true
  );
end
$function$;


-- Durable, minimal registration intent. Auth metadata is treated as an untrusted request, not authorization.
create table if not exists public.kombax_club_signup_receipts_r280(
 account_id uuid not null references public.perfiles(id) on delete cascade,
 club_id uuid not null references public.clubes(id) on delete cascade,
 kind text not null check(kind in ('member','family')),
 result jsonb not null, created_at timestamptz not null default now(),
 primary key(account_id,club_id,kind));
alter table public.kombax_club_signup_receipts_r280 enable row level security;
revoke all on public.kombax_club_signup_receipts_r280 from public,anon,authenticated;
create or replace function public.app_kombax_complete_club_signup_r280(p_slug text,p_kind text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c uuid; r jsonb;
begin
 if u is null or not exists(select 1 from auth.users where id=u and email_confirmed_at is not null and deleted_at is null) then raise exception 'AUTH_REQUIRED';end if;
 if p_kind not in ('member','family') then raise exception 'INVALID_INTENT';end if;
 select id into c from public.clubes where slug=p_slug and activo;
 if c is null then raise exception 'CLUB_NOT_AVAILABLE';end if;
 perform pg_advisory_xact_lock(hashtext(u::text||':'||c::text||':'||p_kind));
 select result into r from public.kombax_club_signup_receipts_r280 where account_id=u and club_id=c and kind=p_kind;
 if r is not null then return r;end if;
 r:=public.app_kombax_club_link_request_r117(c,p_kind,'Solicitud de vinculacion desde mi cuenta KOMBAX',null);
 insert into public.kombax_club_signup_receipts_r280 values(u,c,p_kind,r,now());
 return r;
end $$;
revoke all on function public.app_kombax_complete_club_signup_r280(text,text) from public,anon;
grant execute on function public.app_kombax_complete_club_signup_r280(text,text) to authenticated;
commit;
