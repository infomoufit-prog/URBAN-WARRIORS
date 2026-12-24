-- Apply only after the optional document policy migration and explicit review.
-- Exact production definitions read 24 Dec 2026, narrowly changing missing-receipt
-- anomaly accounting. Historical anomalies, duplicate, early receipt, payment and
-- report checks remain. No permission grants, no records changed.
begin;
do $$ begin
  if to_regprocedure('kx_billing_docs_private.receipt_expected(uuid)') is null then raise exception 'RECEIPT_POLICY_REQUIRED'; end if;
  if md5(replace(pg_get_functiondef('public.app_diagnostico_recibos_v160(uuid)'::regprocedure),chr(13),'')) is distinct from '2f2311a3dd0691b6319a526734802581' then raise exception 'RECEIPT_QA_SCHEMA_DRIFT: app_diagnostico_recibos_v160'; end if;
  if md5(replace(pg_get_functiondef('public.app_finance_receipts_audit_v031()'::regprocedure),chr(13),'')) is distinct from '1de1f31104e1639cd1556b0f134b703e' then raise exception 'RECEIPT_QA_SCHEMA_DRIFT: app_finance_receipts_audit_v031'; end if;
  if md5(replace(pg_get_functiondef('public.app_finance_v2_integrity_v155(uuid)'::regprocedure),chr(13),'')) is distinct from '6efb467725bc44e9614ed56cb037b4f0' then raise exception 'RECEIPT_QA_SCHEMA_DRIFT: app_finance_v2_integrity_v155'; end if;
  if md5(replace(pg_get_functiondef('private.finance_qa_anomalies_v146(uuid)'::regprocedure),chr(13),'')) is distinct from '3a16b79e66d4aeb0c4d5d3e57c9b8dd4' then raise exception 'RECEIPT_QA_SCHEMA_DRIFT: finance_qa_anomalies_v146'; end if;
  if md5(replace(pg_get_functiondef('public.app_diagnostico_final_v160(uuid)'::regprocedure),chr(13),'')) is distinct from 'f77e91fcc885e2e26792104353fba178' then raise exception 'RECEIPT_QA_SCHEMA_DRIFT: app_diagnostico_final_v160'; end if;
end $$;

CREATE OR REPLACE FUNCTION public.app_diagnostico_recibos_v160(p_club_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select jsonb_build_object(
    'ok',
      to_regclass('public.recibos_cuota') is not null
      and to_regprocedure('public.emitir_recibo_cuota(uuid)') is not null
      and exists(select 1 from pg_trigger where tgname='trg_emitir_recibo_cuota_pagada' and not tgisinternal),
    'club_id',p_club_id,
    'recibos',count(*),
    'pagadas_sin_recibo',(
      select count(*) from public.cuotas c
      where c.club_id=p_club_id and c.estado='pagada' and kx_billing_docs_private.receipt_expected(c.id)
        and not exists(select 1 from public.recibos_cuota r where r.club_id=c.club_id and r.cuota_id=c.id)
    )
  )
  from public.recibos_cuota r where r.club_id=p_club_id;
$function$;

CREATE OR REPLACE FUNCTION public.app_finance_receipts_audit_v031()
 RETURNS TABLE(control text, estado text, detalle text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select 'trigger de emisión',
    case when exists(select 1 from pg_trigger where tgname='trg_emitir_recibo_cuota_pagada' and not tgisinternal) then 'OK' else 'FALLO' end,
    'emite en modo automático al pasar el cargo a pagada; la decisión registrada distingue emisión voluntaria'
  union all
  select 'clasificación de recibo',
    case when exists(select 1 from pg_trigger where tgname='trg_clasificar_recibo_v031' and not tgisinternal) then 'OK' else 'FALLO' end,
    'cuota/material/otro'
  union all
  select 'pagadas sin recibo',case when count(*)=0 then 'OK' else 'FALLO' end,count(*)::text
  from public.cuotas q
  where q.estado='pagada' and kx_billing_docs_private.receipt_expected(q.id) and not exists(
    select 1 from public.recibos_cuota r where r.club_id=q.club_id and r.cuota_id=q.id
  )
  union all
  select 'material pagado sin recibo',case when count(*)=0 then 'OK' else 'FALLO' end,count(*)::text
  from public.cuotas q
  where q.origen='material' and q.estado='pagada' and kx_billing_docs_private.receipt_expected(q.id) and not exists(
    select 1 from public.recibos_cuota r where r.club_id=q.club_id and r.cuota_id=q.id
  )
  union all
  select 'recibos de material identificados',case when count(*)=0 then 'OK' else 'FALLO' end,count(*)::text||' incorrectos'
  from public.recibos_cuota r join public.cuotas q on q.club_id=r.club_id and q.id=r.cuota_id
  where q.origen='material' and (r.origen<>'material' or r.concepto is null or r.actividad not like 'Material:%')
  union all
  select 'recibos antes de pago completo',case when count(*)=0 then 'OK' else 'FALLO' end,count(*)::text
  from public.recibos_cuota r join public.cuotas q on q.club_id=r.club_id and q.id=r.cuota_id
  where q.estado<>'pagada' and r.anulado_en is null
  union all
  select 'recibo único por cargo',case when count(*)=0 then 'OK' else 'FALLO' end,count(*)::text||' duplicados'
  from (
    select club_id,cuota_id from public.recibos_cuota group by club_id,cuota_id having count(*)>1
  ) d;
$function$;

CREATE OR REPLACE FUNCTION public.app_finance_v2_integrity_v155(p_club_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v jsonb;
begin
  if auth.uid() is null or not public.tiene_rol_club(p_club_id,'direccion','secretaria','economia') then raise exception 'FINANCE_INTEGRITY_FORBIDDEN'; end if;
  with pay as (
    select p.club_id,p.cuota_id,
      coalesce(sum(p.importe) filter(where p.estado_validacion='validado'),0)::numeric(12,2) valid_sum,
      count(*) filter(where p.estado_validacion='pendiente')::int pending_count,
      coalesce(sum(p.importe) filter(where p.estado_validacion='pendiente'),0)::numeric(12,2) pending_sum,
      coalesce(max(p.importe) filter(where p.estado_validacion='pendiente'),0)::numeric(12,2) max_pending
    from public.pagos p where p.club_id=p_club_id group by p.club_id,p.cuota_id
  ), rec as (
    select club_id,cuota_id,count(*) filter(where anulado_en is null)::int active_receipts
    from public.recibos_cuota where club_id=p_club_id group by club_id,cuota_id
  ), q as (
    select c.id,c.concepto,c.importe,c.estado,c.vencimiento,
      coalesce(pay.valid_sum,0) valid_sum,coalesce(pay.pending_count,0) pending_count,
      coalesce(pay.pending_sum,0) pending_sum,coalesce(pay.max_pending,0) max_pending,
      coalesce(rec.active_receipts,0) active_receipts
    from public.cuotas c left join pay on pay.club_id=c.club_id and pay.cuota_id=c.id left join rec on rec.club_id=c.club_id and rec.cuota_id=c.id
    where c.club_id=p_club_id
  ), issues as (
    select 'OVERPAYMENT' code,id entity_id,'cuota' entity_type,'La suma validada supera el importe del cargo.' message,'critical' severity from q where valid_sum>importe
    union all select 'PAID_WITH_PENDING',id,'cuota','La cuota ya está pagada pero conserva pagos pendientes. Revísalos o recházalos.','warning' from q where valid_sum>=importe and pending_count>0
    union all select 'PENDING_EXCEEDS_REMAINING',id,'cuota','Existe un pago pendiente cuyo importe supera el saldo restante.','warning' from q where pending_count>0 and max_pending>greatest(importe-valid_sum,0)
    union all select 'PAID_WITHOUT_RECEIPT',id,'cuota','La cuota está completamente pagada pero no tiene recibo activo.','critical' from q where valid_sum>=importe and active_receipts=0 and estado not in ('anulada','exenta') and kx_billing_docs_private.receipt_expected(id)
    union all select 'RECEIPT_TOO_EARLY',id,'cuota','Existe un recibo activo antes de completar el pago.','critical' from q where valid_sum<importe and active_receipts>0
    union all select 'STATE_MISMATCH',id,'cuota','El estado de la cuota no coincide con sus pagos validados.','warning' from q where ((valid_sum>=importe) <> (estado='pagada')) and estado not in ('anulada','exenta')
    union all select 'REPORT_PDF_PENDING',i.id,'informe','Existe un snapshot histórico cuyo PDF todavía no se ha generado.','warning' from public.informes_financieros i where i.club_id=p_club_id and i.archivo_path is null and coalesce((select l.estado from public.finance_document_lifecycle_v155 l where l.club_id=i.club_id and l.entity_type='informe' and l.entity_id=i.id),'active')<>'trash'
    union all select 'REPORT_FILE_MISSING',i.id,'informe','El informe registra un PDF que no existe en almacenamiento.','critical' from public.informes_financieros i where i.club_id=p_club_id and i.archivo_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='finance-reports' and o.name=i.archivo_path)
  )
  select jsonb_build_object('ok',not exists(select 1 from issues where severity='critical'),'blocking',count(*) filter(where severity='critical'),'warnings',count(*) filter(where severity='warning'),'issues',coalesce(jsonb_agg(jsonb_build_object('code',code,'entity_id',entity_id,'entity_type',entity_type,'message',message,'severity',severity) order by severity,code) filter(where code is not null),'[]'::jsonb)) into v from issues;
  return coalesce(v,jsonb_build_object('ok',true,'blocking',0,'warnings',0,'issues','[]'::jsonb));
end $function$;

CREATE OR REPLACE FUNCTION private.finance_qa_anomalies_v146(p_club uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_dup_rule integer:=0;v_dup_key integer:=0;v_overpaid integer:=0;v_view_mismatch integer:=0;v_receipt_early integer:=0;v_paid_no_receipt integer:=0;v_report_missing integer:=0;v_rules_no_target integer:=0;v_active_rules integer:=0;v_pending_validation integer:=0;v_block_total integer:=0;
begin
 select count(*) into v_dup_rule from(select 1 from public.cuotas where club_id=p_club and regla_cobro_id is not null and ciclo_clave is not null group by regla_cobro_id,socio_id,ciclo_clave having count(*)>1)d;
 select count(*) into v_dup_key from(select 1 from public.cuotas where club_id=p_club and generacion_clave is not null group by generacion_clave having count(*)>1)d;
 select count(*) into v_overpaid from public.cuotas q join lateral(select coalesce(sum(p.importe),0)::numeric paid from public.pagos p where p.club_id=q.club_id and p.cuota_id=q.id and p.estado_validacion='validado')x on true where q.club_id=p_club and x.paid>q.importe+0.01;
 select count(*) into v_view_mismatch from public.v_estado_cuenta_socio v join lateral(select coalesce(sum(p.importe),0)::numeric paid from public.pagos p where p.club_id=v.club_id and p.cuota_id=v.cuota_id and p.estado_validacion='validado')x on true where v.club_id=p_club and abs(coalesce(v.pagado_validado,0)-x.paid)>0.01;
 select count(*) into v_receipt_early from public.recibos_cuota r join public.v_estado_cuenta_socio v on v.club_id=r.club_id and v.cuota_id=r.cuota_id where r.club_id=p_club and r.anulado_en is null and coalesce(v.saldo,0)>0.01;
 select count(*) into v_paid_no_receipt from public.cuotas q where q.club_id=p_club and q.estado='pagada' and kx_billing_docs_private.receipt_expected(q.id) and not exists(select 1 from public.recibos_cuota r where r.club_id=q.club_id and r.cuota_id=q.id and r.anulado_en is null);
 select count(*) into v_report_missing from public.informes_financieros r where r.club_id=p_club and r.archivo_path is not null and not exists(select 1 from storage.objects o where o.bucket_id='finance-reports' and o.name=r.archivo_path);
 select count(*) into v_active_rules from public.reglas_cobro r where r.club_id=p_club and r.activa;
 select count(*) into v_rules_no_target from public.reglas_cobro r where r.club_id=p_club and r.activa and not exists(select 1 from public.reglas_cobro_destinatarios d where d.club_id=r.club_id and d.regla_id=r.id);
 select count(*) into v_pending_validation from public.pagos p where p.club_id=p_club and p.estado_validacion='pendiente';
 v_block_total:=v_dup_rule+v_dup_key+v_overpaid+v_view_mismatch+v_receipt_early+v_paid_no_receipt+v_report_missing;
 return jsonb_build_object('blocking',jsonb_build_object('total',v_block_total,'duplicate_rule_student_cycle',v_dup_rule,'duplicate_generation_key',v_dup_key,'validated_overpayment',v_overpaid,'account_view_mismatch',v_view_mismatch,'receipt_before_full_payment',v_receipt_early,'paid_charge_without_active_receipt',v_paid_no_receipt,'report_file_missing',v_report_missing),'warnings',jsonb_build_object('active_rules',v_active_rules,'active_rules_without_target',v_rules_no_target,'payments_pending_validation',v_pending_validation));end $function$;

CREATE OR REPLACE FUNCTION public.app_diagnostico_final_v160(p_club_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_missing text[] := array[]::text[];
  v_sig text;
  v_pagadas_sin_recibo bigint;
begin
  for v_sig in select unnest(array[
    'public.registrar_cuenta_club(text,text,text,text,text,date,text,text,date,uuid,uuid,uuid)',
    'public.aceptar_invitacion_club(uuid)',
    'public.crear_invitacion_club(uuid,text,public.rol_club)',
    'public.app_guardar_perfil_propio(text,text,text)',
    'public.app_guardar_disciplina(uuid,uuid,text,text,text,boolean,smallint)',
    'public.app_guardar_grado(uuid,uuid,uuid,text,smallint,text,smallint,boolean)',
    'public.app_guardar_grupo(uuid,uuid,uuid,text,text,text,smallint,smallint,integer,boolean,jsonb)',
    'public.app_guardar_socio(uuid,uuid,text,text,date,text,text,text,uuid,uuid,uuid,text,uuid,text,text,text,text)',
    'public.app_crear_preinscripcion(uuid,text,text,text,date,text,text,text,uuid,uuid,uuid,text,text)',
    'public.app_aprobar_preinscripcion(uuid)',
    'public.app_lista_espera_preinscripcion(uuid,text)',
    'public.app_rechazar_preinscripcion(uuid,text)',
    'public.app_solicitar_nueva_matricula(uuid,uuid,uuid,uuid)',
    'public.app_desactivar_matricula(uuid)',
    'public.app_registrar_graduacion(uuid,uuid,uuid,uuid,date,text,text)',
    'public.app_guardar_tarifa(uuid,uuid,text,text,numeric,numeric,text,boolean)',
    'public.app_guardar_material(uuid,uuid,uuid,text,text,text,text,numeric,integer,boolean,text,boolean)',
    'public.app_guardar_variante_material(uuid,uuid,uuid,text,text,text,integer,boolean)',
    'public.app_solicitar_material(uuid,uuid,uuid,integer,text)',
    'public.app_actualizar_pedido_material(uuid,text)',
    'public.app_guardar_comunicacion(uuid,uuid,text,text,text,text,text,timestamptz,text,text)',
    'public.app_guardar_sesion(uuid,uuid,uuid,date,time,time,text,text,text,text)',
    'public.app_guardar_asistencia(uuid,uuid,public.estado_asistencia,text)',
    'public.app_registrar_checkin(uuid,uuid,text,text)',
    'public.app_guardar_seguimiento(uuid,uuid,text,text,public.visibilidad_seguimiento,date)',
    'public.app_registrar_documento(uuid,uuid,text,text,text,text,bigint,boolean)',
    'public.app_marcar_notificacion_leida(uuid)',
    'public.comunicar_pago_cuota(uuid,numeric,date,text,text,text,text)',
    'public.registrar_cobro_cuota(uuid,numeric,date,text,text,text)',
    'public.validar_pago_cuota(uuid,text,text)',
    'public.pausar_avisos_cuota(uuid,text,date)',
    'public.reactivar_avisos_cuota(uuid)',
    'public.app_guardar_config_avisos(uuid,smallint[],time,boolean,boolean,boolean,boolean,smallint,text,boolean)',
    'public.generar_cuotas_periodo(uuid,date)',
    'public.procesar_avisos_cobro_club(uuid,date)'
  ]::text[]) loop
    if to_regprocedure(v_sig) is null then
      v_missing := array_append(v_missing,v_sig);
    end if;
  end loop;

  select count(*) into v_pagadas_sin_recibo
  from public.cuotas c
  where c.club_id=p_club_id and c.estado='pagada' and kx_billing_docs_private.receipt_expected(c.id)
    and not exists(
      select 1 from public.recibos_cuota r
      where r.club_id=c.club_id and r.cuota_id=c.id
    );

  return jsonb_build_object(
    'ok',
      coalesce(array_length(v_missing,1),0)=0
      and to_regprocedure('public.app_mutate_v160(text,jsonb,uuid)') is not null
      and to_regprocedure('public.app_runtime_contract_v160(uuid)') is not null
      and to_regprocedure('public.app_write_channel_probe_v160(uuid)') is not null
      and to_regprocedure('public.emitir_recibo_cuota(uuid)') is not null
      and exists(select 1 from pg_trigger where tgname='trg_emitir_recibo_cuota_pagada' and not tgisinternal)
      and has_function_privilege('authenticated','public.app_mutate_v160(text,jsonb,uuid)','EXECUTE')
      and not has_table_privilege('authenticated','public.disciplinas','INSERT')
      and not has_table_privilege('authenticated','public.socios','INSERT')
      and not has_table_privilege('authenticated','public.grupos','UPDATE')
      and v_pagadas_sin_recibo=0,
    'version','1.6.0',
    'build',12,
    'migration','017',
    'gateway','app_mutate_v160',
    'missing_internal_functions',to_jsonb(v_missing),
    'pagadas_sin_recibo',v_pagadas_sin_recibo,
    'receipt_trigger',exists(select 1 from pg_trigger where tgname='trg_emitir_recibo_cuota_pagada' and not tgisinternal)
  );
end;
$function$;

commit;
