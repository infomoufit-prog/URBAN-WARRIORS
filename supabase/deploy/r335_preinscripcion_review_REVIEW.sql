-- R335: verified on demo club in forced rollback. Review → documentation → approval; waitlist approval with available capacity; two fictional member records; retry returns same record; outsider rejected. No email sent.
begin;
create or replace function public.app_kombax_preinscripcion_review_r335(p_id uuid,p_club_id uuid,p_estado text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare p public.preinscripciones;
begin
 if auth.uid() is null or not public.tiene_rol_club(p_club_id,'direccion','secretaria') then raise exception 'No tienes permiso'; end if;
 select * into p from public.preinscripciones where id=p_id and club_id=p_club_id for update;
 if not found then raise exception 'Solicitud no encontrada'; end if;
 if not ((p.estado='enviada' and p_estado='en_revision') or (p.estado='en_revision' and p_estado='pendiente_documentacion') or (p.estado='pendiente_documentacion' and p_estado='en_revision')) then
  raise exception 'Transición de solicitud no permitida';
 end if;
 update public.preinscripciones set estado=p_estado::public.estado_preinscripcion,revisada_por=auth.uid(),revisada_en=now() where id=p.id and club_id=p_club_id;
 return jsonb_build_object('ok',true,'id',p.id,'estado',p_estado);
end $$;
revoke all on function public.app_kombax_preinscripcion_review_r335(uuid,uuid,text) from public,anon;
grant execute on function public.app_kombax_preinscripcion_review_r335(uuid,uuid,text) to authenticated;
commit;
