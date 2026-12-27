-- REVIEW ONLY: atomic paused recurrence, never activate, never generate a fee.
BEGIN;
CREATE SCHEMA IF NOT EXISTS kx_assist_finance_private;
REVOKE ALL ON SCHEMA kx_assist_finance_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE IF NOT EXISTS kx_assist_finance_private.rule_requests(
 club_id uuid NOT NULL, actor_id uuid NOT NULL, request_id uuid NOT NULL,
 payload jsonb NOT NULL, rule_id uuid NOT NULL, recipient_id uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(club_id,request_id)
);
ALTER TABLE kx_assist_finance_private.rule_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kx_assist_finance_private.rule_requests FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION kx_assist_finance_private.allowed(p_club uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce(auth.uid() IS NOT NULL AND EXISTS (SELECT 1 FROM auth.users u WHERE u.id=auth.uid() AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until<=now()) AND NOT coalesce(u.is_anonymous,false))
 AND EXISTS (SELECT 1 FROM public.clubes c WHERE c.id=p_club AND c.activo)
 AND public.tiene_rol_club(p_club,'direccion','secretaria','economia')
 AND private.finance_flag_v143(p_club,'finance_v2_enabled'),false)
$$;
REVOKE ALL ON FUNCTION kx_assist_finance_private.allowed(uuid) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.app_kx_assist_recurring_draft_read_v1(p_club_id uuid,p_request_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE req kx_assist_finance_private.rule_requests; r public.reglas_cobro; target public.reglas_cobro_destinatarios;
BEGIN
 IF NOT kx_assist_finance_private.allowed(p_club_id) OR p_request_id IS NULL THEN RAISE EXCEPTION 'KX_ASSIST_FINANCE_DENIED' USING ERRCODE='42501'; END IF;
 SELECT * INTO req FROM kx_assist_finance_private.rule_requests WHERE club_id=p_club_id AND request_id=p_request_id AND actor_id=auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_ASSIST_RECURRING_NOT_FOUND'; END IF;
 SELECT * INTO r FROM public.reglas_cobro WHERE club_id=p_club_id AND id=req.rule_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_ASSIST_RECURRING_NOT_FOUND'; END IF;
 SELECT * INTO target FROM public.reglas_cobro_destinatarios WHERE club_id=p_club_id AND regla_id=r.id AND id=req.recipient_id AND tipo='socio';
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_ASSIST_RECURRING_NOT_FOUND'; END IF;
 IF r.activa IS DISTINCT FROM false OR (SELECT count(*) FROM public.reglas_cobro_destinatarios t WHERE t.club_id=p_club_id AND t.regla_id=r.id)<>1 OR NOT EXISTS(SELECT 1 FROM public.socios s WHERE s.club_id=p_club_id AND s.id=target.socio_id AND s.estado='activo')
 OR req.payload IS DISTINCT FROM jsonb_build_object('member',target.socio_id,'concept',r.concepto,'category',r.categoria,'amount_minor',(r.importe*100)::integer,'start',r.fecha_inicio,'generation_day',r.dia_generacion,'due_day',r.dia_vencimiento,'periodicity',r.periodicidad)
 THEN RAISE EXCEPTION 'KX_ASSIST_RECURRING_CHANGED'; END IF;
 RETURN jsonb_build_object('ok',true,'club_id',p_club_id,'request_id',p_request_id,'rule_id',r.id,'recipient_id',target.id,'active',false,'payload',req.payload);
END $$;

CREATE OR REPLACE FUNCTION public.app_kx_assist_recurring_draft_v1(p_club_id uuid,p_request_id uuid,p_member_id uuid,p_concept text,p_category text,p_amount_minor integer,p_start date,p_generation_day integer,p_due_day integer,p_periodicity text,p_confirm boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE payload jsonb; req kx_assist_finance_private.rule_requests; result jsonb; r uuid; t uuid; today date:=(now() AT TIME ZONE 'Europe/Madrid')::date;
BEGIN
 IF NOT kx_assist_finance_private.allowed(p_club_id) OR p_confirm IS DISTINCT FROM true OR p_request_id IS NULL OR p_member_id IS NULL THEN RAISE EXCEPTION 'KX_ASSIST_FINANCE_DENIED' USING ERRCODE='42501'; END IF;
 IF p_concept IS NULL OR length(trim(p_concept)) NOT BETWEEN 1 AND 200 OR p_category IS NULL OR p_category NOT IN ('cuota','matricula','licencia','material','competicion','evento','desplazamiento','otro')
 OR p_amount_minor IS NULL OR p_amount_minor NOT BETWEEN 1 AND 10000000 OR p_start IS NULL OR NOT isfinite(p_start) OR p_start<today OR p_start>today+366
 OR p_generation_day IS NULL OR p_due_day IS NULL OR p_generation_day NOT BETWEEN 1 AND 28 OR p_due_day NOT BETWEEN p_generation_day AND 28
 OR p_periodicity IS NULL OR p_periodicity NOT IN ('mensual','trimestral','semestral','anual') THEN RAISE EXCEPTION 'KX_ASSIST_FINANCE_INVALID'; END IF;
 PERFORM 1 FROM public.socios s WHERE s.club_id=p_club_id AND s.id=p_member_id AND s.estado='activo' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'KX_ASSIST_FINANCE_DENIED' USING ERRCODE='42501'; END IF;
 payload:=jsonb_build_object('member',p_member_id,'concept',trim(p_concept),'category',p_category,'amount_minor',p_amount_minor,'start',p_start,'generation_day',p_generation_day,'due_day',p_due_day,'periodicity',p_periodicity);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_club_id::text||':'||p_request_id::text,0));
 SELECT * INTO req FROM kx_assist_finance_private.rule_requests WHERE club_id=p_club_id AND request_id=p_request_id;
 IF FOUND THEN
  IF req.actor_id IS DISTINCT FROM auth.uid() OR req.payload IS DISTINCT FROM payload THEN RAISE EXCEPTION 'KX_ASSIST_REQUEST_CONFLICT'; END IF;
  RETURN public.app_kx_assist_recurring_draft_read_v1(p_club_id,p_request_id);
 END IF;
 result:=private.finance_mutate_v143('finance.regla.guardar',jsonb_build_object('nombre',trim(p_concept),'concepto',trim(p_concept),'categoria',p_category,'importe',p_amount_minor::numeric/100,'periodicidad',p_periodicity,'fecha_inicio',p_start,'dia_generacion',p_generation_day,'dia_vencimiento',p_due_day,'zona_horaria','Europe/Madrid','activa',false),p_club_id,auth.uid());
 r:=(result->>'regla_id')::uuid;
 result:=private.finance_mutate_v143('finance.destinatario.añadir',jsonb_build_object('regla_id',r,'tipo','socio','socio_id',p_member_id),p_club_id,auth.uid());
 t:=(result->>'destinatario_id')::uuid;
 IF r IS NULL OR t IS NULL THEN RAISE EXCEPTION 'KX_ASSIST_RECURRING_INVALID'; END IF;
 INSERT INTO kx_assist_finance_private.rule_requests(club_id,actor_id,request_id,payload,rule_id,recipient_id) VALUES(p_club_id,auth.uid(),p_request_id,payload,r,t);
 INSERT INTO public.auditoria(club_id,usuario_id,accion,entidad,registro_id,datos_nuevos)
 VALUES(p_club_id,auth.uid(),'FINANCE_V2_MUTATE','finance.assist.rule.draft',r::text,jsonb_build_object('active',false,'request_id',p_request_id));
 RETURN public.app_kx_assist_recurring_draft_read_v1(p_club_id,p_request_id);
END $$;
REVOKE ALL ON FUNCTION public.app_kx_assist_recurring_draft_v1(uuid,uuid,uuid,text,text,integer,date,integer,integer,text,boolean),public.app_kx_assist_recurring_draft_read_v1(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.app_kx_assist_recurring_draft_v1(uuid,uuid,uuid,text,text,integer,date,integer,integer,text,boolean),public.app_kx_assist_recurring_draft_read_v1(uuid,uuid) TO authenticated;
COMMIT;
