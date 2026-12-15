begin;
alter table public.invitaciones_club
  add column if not exists student_email_attempt_id uuid,
  add column if not exists student_email_attempt_at timestamptz,
  add column if not exists student_email_delivery_state text;

create or replace function public.app_kombax_student_invites_list_r280(p_club_id uuid)
returns table(id uuid,email text,socio_id uuid,expires_at timestamptz,created_at timestamptz,sent_at timestamptz,accepted_at timestamptz,status text,delivery_status text)
language plpgsql stable security definer set search_path=public,auth as $$
begin
  if auth.uid() is null or not coalesce(public.tiene_rol_club(p_club_id,'direccion','secretaria'),false)
     or not exists(select 1 from public.clubes c where c.id=p_club_id and c.activo) then
    raise exception 'STUDENT_INVITE_NOT_AUTHORIZED' using errcode='42501';
  end if;
  return query
    select i.id,i.email::text,i.socio_id,i.expira_en,i.creado_en,i.email_enviado_en,i.aceptado_en,
      case when i.estado='aceptada' then 'accepted'
           when i.estado='caducada' or i.expira_en<=now() then 'expired'
           when i.estado='pendiente' and i.email_enviado_en is not null then 'sent' else 'pending' end,
      case when i.student_email_delivery_state='sending' then 'unconfirmed'
           when i.student_email_delivery_state='uncertain' then 'unconfirmed'
           when i.student_email_delivery_state='rejected' then 'failed'
           when i.student_email_delivery_state='accepted' or i.email_enviado_en is not null then 'provider_accepted'
           when i.email_estado='error' then 'unconfirmed'
           else 'not_sent' end
    from public.invitaciones_club i
    where i.club_id=p_club_id and i.tipo_invitacion='alumno' and i.estado in ('pendiente','aceptada','caducada')
    order by i.creado_en desc,i.id
    limit 100;
end $$;
revoke all on function public.app_kombax_student_invites_list_r280(uuid) from public,anon;
grant execute on function public.app_kombax_student_invites_list_r280(uuid) to authenticated;

create or replace function public.app_kombax_student_invite_get_or_create_r280(
  p_club_id uuid,p_email text,p_nombre text default null,p_expira_horas integer default 168)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_email text:=lower(btrim(coalesce(p_email,''))); v_row public.invitaciones_club; v_new jsonb;
begin
  if auth.uid() is null or not coalesce(public.tiene_rol_club(p_club_id,'direccion','secretaria'),false)
     or not exists(select 1 from public.clubes c where c.id=p_club_id and c.activo) then
    raise exception 'STUDENT_INVITE_NOT_AUTHORIZED' using errcode='42501';
  end if;
  if length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'STUDENT_INVITATION_INVALID_EMAIL'; end if;
  perform pg_advisory_xact_lock(hashtext(p_club_id::text||':student-invite:'||v_email));
  select * into v_row from public.invitaciones_club i
    where i.club_id=p_club_id and i.tipo_invitacion='alumno' and lower(i.email)=v_email and i.estado='pendiente'
    order by i.creado_en desc limit 1 for update;
  if v_row.id is not null and v_row.expira_en>now() then
    return jsonb_build_object('id',v_row.id,'email',v_row.email,'socio_id',v_row.socio_id,'expires_at',v_row.expira_en,'reused',true);
  end if;
  if v_row.id is not null then update public.invitaciones_club set estado='caducada' where id=v_row.id; end if;
  v_new:=public.app_kombax_invitacion_crear_v059(p_club_id,'alumno',v_email,null,p_nombre,p_expira_horas);
  return jsonb_build_object('id',v_new->'id','email',v_new->'email','socio_id',null,'expires_at',v_new->'expira_en','reused',false);
end $$;
revoke all on function public.app_kombax_student_invite_get_or_create_r280(uuid,text,text,integer) from public,anon;
grant execute on function public.app_kombax_student_invite_get_or_create_r280(uuid,text,text,integer) to authenticated;

create or replace function public.app_kombax_student_invite_get_or_create_bound_r280(
  p_club_id uuid,p_socio_id uuid,p_email text default null)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_email text; v_row public.invitaciones_club; v_socio public.socios; v_new jsonb;
begin
  if auth.uid() is null or not coalesce(public.tiene_rol_club(p_club_id,'direccion','secretaria'),false)
     or not exists(select 1 from public.clubes c where c.id=p_club_id and c.activo) then
    raise exception 'STUDENT_INVITE_NOT_AUTHORIZED' using errcode='42501';
  end if;
  select lower(btrim(coalesce(nullif(btrim(p_email),''),s.email,''))) into v_email
    from public.socios s where s.club_id=p_club_id and s.id=p_socio_id;
  if not found then raise exception 'KOMBAX_STUDENT_NOT_FOUND'; end if;
  if v_email is null or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'STUDENT_INVITATION_INVALID_EMAIL'; end if;
  perform pg_advisory_xact_lock(hashtext(p_club_id::text||':student-invite:'||v_email));
  select * into v_socio from public.socios s where s.club_id=p_club_id and s.id=p_socio_id for update;
  if v_socio.id is null then raise exception 'KOMBAX_STUDENT_NOT_FOUND'; end if;
  if v_socio.estado in ('baja','suspendido') then raise exception 'KOMBAX_STUDENT_NOT_ACTIVE'; end if;
  if v_socio.perfil_id is not null then raise exception 'KOMBAX_STUDENT_ALREADY_LINKED'; end if;
  if exists(select 1 from public.invitaciones_club i where i.club_id=p_club_id and i.tipo_invitacion='alumno'
      and i.estado='pendiente' and i.expira_en>now()
      and ((lower(i.email)=v_email and i.socio_id is distinct from p_socio_id)
           or (i.socio_id=p_socio_id and lower(i.email)<>v_email))) then
    raise exception 'STUDENT_INVITATION_ACTIVE_CONFLICT';
  end if;
  select * into v_row from public.invitaciones_club i where i.club_id=p_club_id and i.tipo_invitacion='alumno'
    and i.estado='pendiente' and i.expira_en>now() and i.socio_id=p_socio_id and lower(i.email)=v_email
    order by i.creado_en desc limit 1 for update;
  if v_row.id is not null then
    return jsonb_build_object('id',v_row.id,'email',v_row.email,'socio_id',v_row.socio_id,'expires_at',v_row.expira_en,'reused',true);
  end if;
  update public.invitaciones_club i set estado='caducada' where i.club_id=p_club_id and i.tipo_invitacion='alumno'
    and i.estado='pendiente' and i.expira_en<=now() and (i.socio_id=p_socio_id or lower(i.email)=v_email);
  v_new:=public.app_kombax_alumno_invitar_r58(p_club_id,p_socio_id,v_email);
  return jsonb_build_object('id',v_new->'id','email',v_new->'email','socio_id',v_new->'socio_id','expires_at',v_new->'expira_en','reused',false);
end $$;
revoke all on function public.app_kombax_student_invite_get_or_create_bound_r280(uuid,uuid,text) from public,anon;
grant execute on function public.app_kombax_student_invite_get_or_create_bound_r280(uuid,uuid,text) to authenticated;


-- Called only by the Edge function after the existing caller-scoped payload RPC authorizes the requester.
create or replace function public.app_kombax_student_invite_claim_email_r280(p_invitation_id uuid,p_resend boolean default false)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v public.invitaciones_club; v_attempt uuid;
begin
  select * into v from public.invitaciones_club i where i.id=p_invitation_id and i.tipo_invitacion='alumno' for update;
  if v.id is null or not exists(select 1 from public.clubes c where c.id=v.club_id and c.activo) then return jsonb_build_object('status','not_pending'); end if;
  if v.estado='caducada' or v.expira_en<=now() then return jsonb_build_object('status','expired'); end if;
  if v.estado<>'pendiente' then return jsonb_build_object('status','not_pending'); end if;
  if v.student_email_delivery_state in ('sending','uncertain')
     or (v.student_email_delivery_state is null and v.email_estado='error') then return jsonb_build_object('status','delivery_unconfirmed'); end if;
  if v.email_enviado_en is not null and not coalesce(p_resend,false) then return jsonb_build_object('status','already_sent'); end if;
  if v.student_email_delivery_state='rejected' and not coalesce(p_resend,false) then return jsonb_build_object('status','retry_requires_confirmation'); end if;
  if v.student_email_attempt_at>now()-interval '2 minutes' or (v.email_enviado_en>now()-interval '2 minutes') then return jsonb_build_object('status','resend_too_soon'); end if;
  v_attempt:=gen_random_uuid();
  update public.invitaciones_club set student_email_attempt_id=v_attempt,student_email_attempt_at=now(),student_email_delivery_state='sending' where id=v.id;
  return jsonb_build_object('status','claimed','attempt_id',v_attempt);
end $$;
revoke all on function public.app_kombax_student_invite_claim_email_r280(uuid,boolean) from public,anon,authenticated;
grant execute on function public.app_kombax_student_invite_claim_email_r280(uuid,boolean) to service_role;

create or replace function public.app_kombax_student_invite_finish_email_r280(p_invitation_id uuid,p_attempt_id uuid,p_outcome text)
returns boolean language plpgsql security definer set search_path=public,auth as $$
begin
  if p_outcome not in ('accepted','rejected','uncertain') or p_outcome is null then return false; end if;
  update public.invitaciones_club set student_email_delivery_state=p_outcome,
    email_estado=case when p_outcome='accepted' then 'enviado' else 'error' end,
    email_enviado_en=case when p_outcome='accepted' then now() else email_enviado_en end,
    email_error=case when p_outcome='accepted' then null else p_outcome end
    where id=p_invitation_id and tipo_invitacion='alumno' and student_email_attempt_id=p_attempt_id and student_email_delivery_state='sending';
  return found;
end $$;
revoke all on function public.app_kombax_student_invite_finish_email_r280(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.app_kombax_student_invite_finish_email_r280(uuid,uuid,text) to service_role;

-- Teams retain the legacy caller-scoped email audit; student delivery can only be recorded via the Edge service.
create or replace function public.app_kombax_invitacion_email_estado_v059(p_invitacion_id uuid,p_estado text,p_error text default null)
returns boolean language plpgsql security definer set search_path=public,auth as $$
declare v public.invitaciones_club;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v from public.invitaciones_club where id=p_invitacion_id;
  if v.id is null or v.tipo_invitacion<>'equipo' or not coalesce(public.tiene_rol_club(v.club_id,'direccion'),false) then
    raise exception 'INVITE_STATUS_NOT_AUTHORIZED' using errcode='42501';
  end if;
  update public.invitaciones_club set email_estado=left(coalesce(nullif(trim(p_estado),''),'error'),30),
    email_enviado_en=case when p_estado='enviado' then now() else email_enviado_en end,
    email_error=left(nullif(trim(coalesce(p_error,'')),''),1000) where id=p_invitacion_id;
  return true;
end $$;
revoke all on function public.app_kombax_invitacion_email_estado_v059(uuid,text,text) from public,anon;
grant execute on function public.app_kombax_invitacion_email_estado_v059(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
