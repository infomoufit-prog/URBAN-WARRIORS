-- REVIEW: cancellation of a personal student/family invitation, not of an account
-- or membership. r280 remains unchanged for deployed clients. Publish SQL first.
begin;
do $$begin
  if (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='app_kombax_student_invites_list_r280' and pg_get_function_identity_arguments(p.oid)='p_club_id uuid') is distinct from '1f511206cef45b4a5e28af50349bd96e'
    or (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='app_kombax_alumno_aceptar_r59' and pg_get_function_identity_arguments(p.oid)='p_codigo text') is distinct from 'ae6d9dd8ae07241b70f50e23160727ad'
    or (select md5(p.prosrc) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='app_kombax_invitacion_validar_v059' and pg_get_function_identity_arguments(p.oid)='p_codigo text, p_email text') is distinct from 'b1863e14a2a629bd7354cc235da20783'
  then raise exception 'STUDENT_INVITATION_REVOCATION_SOURCE_DRIFT'; end if;
end$$;

create or replace function public.app_kombax_student_invites_list_r281(p_club_id uuid)
returns table(id uuid,email text,socio_id uuid,expires_at timestamptz,created_at timestamptz,sent_at timestamptz,accepted_at timestamptz,status text,delivery_status text)
language plpgsql stable security definer set search_path='' as $$
begin
  -- Do not use tiene_rol_club here: it also permits a support delegation.
  -- Coordination is represented by an active secretaria membership in the DB.
  if not exists(
    select 1 from auth.users u join public.miembros_club m on m.perfil_id=u.id
      join public.clubes c on c.id=m.club_id
    where u.id=auth.uid() and u.deleted_at is null and u.email_confirmed_at is not null
      and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()
      and m.club_id=p_club_id and m.activo and m.rol in ('direccion','secretaria') and c.activo
  ) then raise exception 'STUDENT_INVITE_NOT_AUTHORIZED' using errcode='42501';end if;
  return query
    select i.id,i.email::text,i.socio_id,i.expira_en,i.creado_en,i.email_enviado_en,i.aceptado_en,
      case when i.estado='aceptada' then 'accepted'
           when i.estado='revocada' then 'revoked'
           when i.estado='caducada' or i.expira_en<=now() then 'expired'
           when i.estado='pendiente' and i.email_enviado_en is not null then 'sent' else 'pending' end,
      case when i.student_email_delivery_state in ('sending','uncertain') then 'unconfirmed'
           when i.student_email_delivery_state='rejected' then 'failed'
           when i.student_email_delivery_state='accepted' or i.email_enviado_en is not null then 'provider_accepted'
           when i.email_estado='error' then 'unconfirmed'
           else 'not_sent' end
    from public.invitaciones_club i
    where i.club_id=p_club_id and i.tipo_invitacion='alumno' and i.estado in ('pendiente','aceptada','caducada','revocada')
    order by i.creado_en desc,i.id
    limit 100;
end $$;

create or replace function public.app_kombax_student_invite_revoke_r281(p_club_id uuid,p_invitation_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid(); v public.invitaciones_club%rowtype; v_email text;
begin
  -- Lock a real active membership, confirmed account and club through the state change.
  perform 1 from auth.users u join public.miembros_club m on m.perfil_id=u.id
    join public.clubes c on c.id=m.club_id
  where u.id=v_uid and u.deleted_at is null and u.email_confirmed_at is not null
    and not coalesce(u.is_anonymous,false) and coalesce(u.banned_until,'-infinity')<=now()
    and m.club_id=p_club_id and m.activo and m.rol in ('direccion','secretaria') and c.activo
  limit 1 for share of u,m,c;
  if not found then raise exception 'STUDENT_INVITE_NOT_AUTHORIZED' using errcode='42501';end if;
  select lower(i.email) into v_email
    from public.invitaciones_club i
    where i.id=p_invitation_id and i.club_id=p_club_id and i.tipo_invitacion='alumno';
  if not found then raise exception 'STUDENT_INVITE_UNAVAILABLE' using errcode='42501';end if;
  -- Same sender lock key as r280. Accept uses the invitation row lock as
  -- its serialization point, so acceptance and cancellation cannot both win.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_club_id::text||':student-invite:'||v_email));
  select * into v from public.invitaciones_club i
    where i.id=p_invitation_id and i.club_id=p_club_id and i.tipo_invitacion='alumno' for update;
  if not found then raise exception 'STUDENT_INVITE_UNAVAILABLE' using errcode='42501';end if;
  if v.estado='revocada' then
    return jsonb_build_object('ok',true,'id',v.id,'status','revoked','reused',true);
  end if;
  if v.estado<>'pendiente' or v.expira_en<=now() then raise exception 'STUDENT_INVITE_NOT_PENDING';end if;

  -- Both the personal URL validation and authoritative acceptance require
  -- estado='pendiente'. Preserve the invitation, delivery history and audit.
  update public.invitaciones_club set estado='revocada' where id=v.id;

  if v.socio_id is not null then
    -- Only reconcile the exact pending access marker; never unlink an existing
    -- pupil, tutor, membership, accepted enrollment or another live invitation.
    update public.socios s set kombax_acceso_estado='sin_activar',kombax_acceso_actualizado_en=now()
      where s.id=v.socio_id and s.club_id=v.club_id and s.perfil_id is null
        and s.kombax_acceso_estado='invitacion_pendiente'
        and lower(coalesce(s.kombax_acceso_email,''))=lower(v.email)
        and not exists(select 1 from public.tutores_socios t where t.club_id=s.club_id and t.socio_id=s.id)
        and not exists(select 1 from public.invitaciones_club i where i.club_id=v.club_id and i.socio_id=v.socio_id and i.tipo_invitacion='alumno' and i.estado='pendiente' and i.expira_en>now());

    -- Approved enrollment remains approved. Retain the historical invitation
    -- reference; the UI can review it and issue a new invitation if appropriate.
    update public.preinscripciones p set kombax_activacion_estado='pendiente_alta'
      where p.club_id=v.club_id and p.estado='aprobada'
        and p.kombax_activacion_estado='invitacion_pendiente'
        and p.kombax_invitacion_id=v.id
        and p.target_socio_id_r120=v.socio_id;
  end if;
  insert into public.kombax_actor_audit(actor_perfil_id,club_id,accion,objeto_tipo,objeto_id,detalle)
    values(v_uid,p_club_id,'student_invitation.revoke','invitacion_alumno',v.id,jsonb_build_object('status','revoked'));
  return jsonb_build_object('ok',true,'id',v.id,'status','revoked','reused',false);
end $$;

revoke all on function public.app_kombax_student_invites_list_r281(uuid) from public,anon,authenticated,service_role;
revoke all on function public.app_kombax_student_invite_revoke_r281(uuid,uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_student_invites_list_r281(uuid) to authenticated;
grant execute on function public.app_kombax_student_invite_revoke_r281(uuid,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
