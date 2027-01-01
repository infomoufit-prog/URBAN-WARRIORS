-- REVIEW only; no activation, no verification or entitlement mutation.
BEGIN;
CREATE OR REPLACE FUNCTION kombax_compliance.event_diagnostic_next(p_event uuid)
RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object(
   'event_id',e.id,'event_name',e.nombre,'state',e.estado,
   'organizer_verified',coalesce((kombax_compliance.organizer_status_r630(e.id)->>'verified')::boolean,false),
   'profile_state',case when p.event_id is null then 'missing' when kombax_compliance.event_compliance_ready_r630(e.id) then 'complete' else 'outstanding' end,
   'free_ready',kx_free_event_private.ready(e.id) and e.fecha_inicio>now(),
   'configured',coalesce(s.enabled,false),
   'reasons',to_jsonb(array_remove(array[
     case when e.estado not in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso') or e.visibilidad is distinct from 'publico' or e.publicado_en is null or e.publicado_en>now() or coalesce((select v.mode from public.kombax_event_visibility_v236 v where v.event_id=e.id),'public')<>'public' then 'public' end,
     case when e.fecha_inicio is null or e.fecha_inicio<=now() or coalesce(e.fecha_fin,e.fecha_inicio+interval '1 day')<=now() then 'future' end,
     case when coalesce(e.aforo,0)<=0 then 'capacity' end,
     case when e.ticketing_enabled is distinct from false or e.ticketing_mode is distinct from 'none' or nullif(btrim(coalesce(e.tickets_url,'')),'') is not null or exists(select 1 from kombax_payments.event_ticket_orders o where o.event_id=e.id) then 'paid_mixed' end,
     case when not coalesce((kombax_compliance.organizer_status_r630(e.id)->>'verified')::boolean,false) then 'organizer' end,
     case when p.event_id is null then 'missing' end,
     case when p.event_id is not null and char_length(btrim(coalesce(p.cancellation_policy,'')))<8 then 'cancellation' end,
     case when p.event_id is not null and char_length(btrim(coalesce(p.refund_policy,'')))<8 then 'refund' end,
     case when p.event_id is not null and p.venue_confirmed is distinct from true then 'venue' end,
     case when p.event_id is not null and p.capacity_confirmed is distinct from true then 'confirm_capacity' end,
     case when p.event_id is not null and p.permits_required and p.permits_status not in ('provided','verified') then 'permits' end,
     case when p.event_id is not null and p.insurance_required and p.insurance_status not in ('provided','verified') then 'insurance' end,
     case when p.event_id is not null and p.event_change_status is distinct from 'normal' then 'change' end,
     case when p.event_id is not null and p.compliance_status is distinct from 'complete' then 'outstanding' end
   ]::text[],null)))
 FROM public.kombax_eventos_publicos e
 LEFT JOIN kombax_compliance.event_profiles p ON p.event_id=e.id
 LEFT JOIN kx_free_event_private.settings s ON s.event_id=e.id
 WHERE e.id=p_event
$$;
REVOKE ALL ON FUNCTION kombax_compliance.event_diagnostic_next(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.kx_event_compliance_diagnostic_v1(p_event uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.app_kombax_evento_puede_gestionar_v160(p_event),false) THEN RAISE EXCEPTION 'EVENT_MANAGE_REQUIRED'; END IF;
 RETURN kombax_compliance.event_diagnostic_next(p_event);
END $$;
REVOKE ALL ON FUNCTION public.kx_event_compliance_diagnostic_v1(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_event_compliance_diagnostic_v1(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.kx_owner_event_compliance_list_v1(p_query text DEFAULT '',p_limit integer DEFAULT 40)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT coalesce(kx_club_card_private.owner_actor(),false) THEN RAISE EXCEPTION 'OWNER_AAL2_REQUIRED'; END IF;
 IF length(coalesce(p_query,''))>100 OR p_limit IS NULL OR p_limit<1 OR p_limit>100 THEN RAISE EXCEPTION 'INVALID_QUERY'; END IF;
 RETURN coalesce((select jsonb_agg(kombax_compliance.event_diagnostic_next(r.id) order by r.fecha_inicio desc nulls last,r.id)
    from (select e.id,e.fecha_inicio from public.kombax_eventos_publicos e
      where strpos(lower(coalesce(e.nombre,'')),lower(btrim(coalesce(p_query,''))))>0 or btrim(coalesce(p_query,''))=''
      order by e.fecha_inicio desc nulls last,e.id limit p_limit) r),'[]'::jsonb);
END $$;
REVOKE ALL ON FUNCTION public.kx_owner_event_compliance_list_v1(text,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.kx_owner_event_compliance_list_v1(text,integer) TO authenticated;
COMMIT;
