-- Restore exact references only when server-generated approval evidence agrees with an already active,
-- confirmed account, member record and club role. No new memberships or invitations are granted.
with evidence as (
 select p.id as request_id, count(distinct s.id) as candidates, (array_agg(distinct s.id))[1] as member_id
 from public.preinscripciones p
 join public.notificaciones n on n.club_id=p.club_id and n.tipo='inscripcion'
   and n.clave='preinscripcion-'||p.id::text||'-aprobada' and n.perfil_id=p.solicitante_perfil_id
 join public.socios s on s.club_id=p.club_id and n.datos->>'socio_id'=s.id::text
   and n.datos->>'preinscripcion_id'=p.id::text
 where p.estado='aprobada' and p.target_socio_id_r120 is null
 group by p.id
), verified as (
 select p.id as request_id,s.id as member_id
 from evidence e join public.preinscripciones p on p.id=e.request_id
 join public.socios s on s.id=e.member_id and s.club_id=p.club_id and s.perfil_id=p.solicitante_perfil_id
 join auth.users u on u.id=s.perfil_id and u.email_confirmed_at is not null and u.deleted_at is null
 where e.candidates=1 and p.tipo_solicitud='adulto' and p.kombax_activacion_estado in ('activa','pendiente_alta')
 and s.estado='activo' and s.kombax_acceso_estado='activo' and s.kombax_acceso_modo='alumno'
 and exists(select 1 from public.miembros_club m where m.club_id=p.club_id and m.perfil_id=s.perfil_id and m.rol='alumno' and m.activo)
)
update public.preinscripciones p
set target_socio_id_r120=v.member_id,kombax_activacion_estado='activa'
from verified v where p.id=v.request_id and p.target_socio_id_r120 is null and p.estado='aprobada';
