-- REVIEW / UNAPPLIED. Exact Work premium organizer successor; not a new activation.
begin;
do $guard$
declare g boolean;p boolean;r text;active boolean;
begin
 -- Serialize with the existing activation operators; this migration is not itself an activation.
 select enabled into strict g from kx_mesa_review.gate where id for share;
 select enabled into strict p from kx_mesa_proposal_review.config where singleton for share;
 select mode,activated into strict r,active from kx_mesa_ring_review.config where singleton for share;
 if g is distinct from false or p is distinct from false or r is distinct from 'legacy' or active is distinct from false then
  raise exception 'MESA_PARTNER_REQUIRES_DISABLED_PREMISES';end if;
 if not exists(select 1 from pg_proc x where x.oid=to_regprocedure('kx_mesa_review.allowed(text,uuid,uuid,uuid)')
  and md5(pg_get_functiondef(x.oid))='e81e5a1fbe1b7f46fb9986a5c27b0d2a' and md5(x.prosrc)='79ad0a344139fad96775c5c5476b8fee'
  and pg_get_userbyid(x.proowner)='postgres' and x.proacl::text='{postgres=X/postgres}'
  and x.prosecdef and x.provolatile='s' and x.proconfig=array['search_path=""']
  and not has_function_privilege('authenticated',x.oid,'execute') and not has_function_privilege('anon',x.oid,'execute'))
 then raise exception 'MESA_PARTNER_PREDECESSOR_REQUIRED';end if;
 if not exists(select 1 from kombax_commercial.plan_pricing_r64 p where p.plan_code='federation_partner' and p.audience='federation' and p.active)
 or not exists(select 1 from public.kombax_plan_capacidades c where c.plan_codigo='federation_partner' and c.capacidad_clave='events.public.fights.manage')
 or not exists(select 1 from public.kombax_plan_capacidades c where c.plan_codigo='federation_partner' and c.capacidad_clave='events.public.organize')
 then raise exception 'MESA_PARTNER_CANONICAL_CAPABILITY_REQUIRED';end if;
end $guard$;

CREATE OR REPLACE FUNCTION kx_mesa_review.allowed(src text, c uuid, e uuid, a uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT coalesce(a=auth.uid() AND kx_event_publication_private.session_live() AND kx_event_staff_20235.account_ok(a)
 AND (SELECT enabled FROM kx_mesa_review.gate WHERE id)
 AND CASE WHEN src='events' THEN EXISTS(SELECT 1 FROM public.kombax_eventos_publicos v WHERE v.id=e AND ((v.creador_tipo='club' AND v.creador_club_id=c AND kombax_commercial.active_plan_r64('club',c) IN ('premium','enterprise')) OR (v.creador_tipo='perfil_directo' AND v.creador_perfil_directo_id=c AND EXISTS (SELECT 1 FROM public.perfiles_kombax_directos d WHERE d.id=c AND d.tipo='federacion' AND d.estado='activo' AND d.verificacion_estado='verificado' AND d.moderacion_estado='normal' AND d.workflow_estado IN ('verified','limited')) AND kombax_commercial.active_plan_r64('direct_profile',c) IN ('federacion_institucional','federation','federation_partner','premium','enterprise'))) AND v.estado IN ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso'))
 AND (kx_event_ops_20235.organizer(e,a) OR 'event_fight_registry'=ANY(kx_event_staff_20235.roles(e,a)))
 WHEN src='interclub' THEN kombax_commercial.active_plan_r64('club',c) IN ('premium','enterprise') AND EXISTS(SELECT 1 FROM public.eventos_competicion v WHERE v.id=e AND v.club_id=c AND v.ciclo_estado='activo' AND v.estado NOT IN('cancelado','finalizado'))
 AND public.app_puede_gestionar_eventos_v033(c) AND EXISTS(SELECT 1 FROM public.miembros_club m WHERE m.club_id=c AND m.perfil_id=a AND m.activo AND (m.rol IN('direccion','secretaria') OR m.coordinacion IS TRUE))
 ELSE false END,false)
$function$;
do $verify$
begin
 if not exists(select 1 from pg_proc x where x.oid=to_regprocedure('kx_mesa_review.allowed(text,uuid,uuid,uuid)')
  and md5(x.prosrc)='38c44942b449c1ad984b299d5b5e5b15' and pg_get_userbyid(x.proowner)='postgres'
  and x.proacl::text='{postgres=X/postgres}' and x.prosecdef and x.provolatile='s'
  and not has_function_privilege('authenticated',x.oid,'execute') and not has_function_privilege('anon',x.oid,'execute'))
 then raise exception 'MESA_PARTNER_POSTCONDITION_FAILED';end if;
end $verify$;

commit;
