-- Clear only stale invitation badges for unlinked active pupils.
-- Preserve every invitation, account, profile, email and membership.
do $$begin
 perform 1 from public.socios s where s.estado='activo' and s.kombax_acceso_estado='invitacion_pendiente' for update;
 update public.socios s set kombax_acceso_estado='sin_activar',kombax_acceso_actualizado_en=now()
 where s.estado='activo' and s.kombax_acceso_estado='invitacion_pendiente' and s.perfil_id is null
 and not exists(select 1 from public.tutores_socios t where t.socio_id=s.id and t.club_id=s.club_id)
 and exists(select 1 from public.invitaciones_club i where i.socio_id=s.id and i.club_id=s.club_id and i.tipo_invitacion='alumno')
 and not exists(select 1 from public.invitaciones_club i where i.socio_id=s.id and i.club_id=s.club_id and i.tipo_invitacion='alumno' and (i.estado='aceptada' or (i.estado='pendiente' and i.expira_en>now())));
end$$;
