begin;
-- Isolated permission proof. No message routes and no event enrollments inserted.
create schema kx_event_participant_gate_r312;
revoke all on schema kx_event_participant_gate_r312 from public,anon,authenticated,service_role;
create table kx_event_participant_gate_r312.enabled_events(
 event_id uuid primary key references public.kombax_eventos_publicos(id),
 enabled boolean not null default false
);
alter table kx_event_participant_gate_r312.enabled_events enable row level security;
revoke all on kx_event_participant_gate_r312.enabled_events from public,anon,authenticated,service_role;

create function public.app_kx_event_participant_available_r312(p_event uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists (
   select 1
   from kx_event_participant_gate_r312.enabled_events x
   join public.kombax_eventos_publicos e on e.id=x.event_id
   join public.kombax_evento_participantes_publicos p on p.evento_id=e.id
   join public.kombax_social_perfiles sp on sp.id=p.competidor_social_profile_id
   join public.perfiles_kombax_directos d on d.id=sp.perfil_directo_id
   join public.kombax_account_private_r117 a on a.perfil_id=d.perfil_id
   where x.event_id=p_event and x.enabled
     and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso')
     and p.origen='kombax' and p.estado_inscripcion='aceptada'
     and sp.sujeto_tipo='perfil_directo' and sp.estado='activo'
     and d.tipo='competidor' and d.estado='activo' and d.perfil_id=auth.uid()
     and a.fecha_nacimiento <= (current_date-interval '18 years')::date
 );
$$;
revoke all on function public.app_kx_event_participant_available_r312(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_event_participant_available_r312(uuid) to authenticated;
commit;
