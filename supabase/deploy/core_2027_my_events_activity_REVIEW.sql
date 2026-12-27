-- Additive, read-only account activity. Existing event creation, public catalogue,
-- tickets and organizer permissions stay unchanged. No access to other accounts.
BEGIN;
CREATE FUNCTION public.app_kx_my_events_activity_v1(p_limit integer DEFAULT 100)
RETURNS TABLE(event_id uuid, name text, start_at timestamptz, event_status text,
 interest text, registration_status text, available boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=''
AS $$
WITH own AS (
 SELECT i.evento_id, i.estado interest, NULL::text registration_status, i.actualizado_en changed
 FROM public.kombax_evento_interes i
 WHERE i.perfil_id=auth.uid()
 UNION ALL
 SELECT r.evento_id, NULL::text, r.estado_inscripcion, r.actualizado_en
 FROM public.kombax_evento_participantes_publicos r
 JOIN public.kombax_social_perfiles sp ON sp.id=r.competidor_social_profile_id
 WHERE r.origen='kombax' AND
 ((sp.sujeto_tipo='perfil_directo' AND EXISTS (SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=sp.perfil_directo_id AND d.perfil_id=auth.uid()))
 OR (sp.sujeto_tipo='miembro' AND EXISTS (SELECT 1 FROM public.identidades_sociales s WHERE s.id=sp.identidad_social_id AND s.perfil_id=auth.uid())))
), visibility AS (
 SELECT o.*, e.nombre, e.fecha_inicio,e.estado,
 (e.visibilidad='publico' AND e.publicado_en<=now()
 AND public.app_kombax_event_visibility_mode_v236(e.id)='public'
 AND e.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado')) visible
 FROM own o JOIN public.kombax_eventos_publicos e ON e.id=o.evento_id
)
SELECT CASE WHEN visible THEN evento_id END, CASE WHEN visible THEN nombre END,
 CASE WHEN visible THEN fecha_inicio END, CASE WHEN visible THEN estado END,
 interest,registration_status,coalesce(visible,false)
FROM visibility
WHERE auth.uid() IS NOT NULL AND coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
ORDER BY changed DESC,evento_id LIMIT least(200,greatest(1,coalesce(p_limit,100)));
$$;
REVOKE ALL ON FUNCTION public.app_kx_my_events_activity_v1(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_my_events_activity_v1(integer) TO authenticated;
COMMIT;
