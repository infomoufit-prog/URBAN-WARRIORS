-- A rejected manual declaration is not a payment and remains in its history.
-- Guard both existing production functions. Rejected decisions are irreversible
-- through ordinary validation; new declarations must create new pending records.
-- Do not allow any provider attempt, validated or pending declaration, or receipt.
begin;
do $migration$
declare
  validator constant regprocedure := 'public.validar_pago_cuota(uuid,text,text)'::regprocedure;
  voider constant regprocedure := 'public.app_kombax_fee_void_r264(uuid,uuid,text,uuid)'::regprocedure;
  v_before text := pg_get_functiondef(validator);
  f_before text := pg_get_functiondef(voider);
  v_after text;
  f_after text;
  v_acl aclitem[];
  f_acl aclitem[];
  v_owner oid;
  f_owner oid;
  source_review constant text := 'if v_pago.estado_validacion=p_decision then return v_pago; end if;';
  target_review constant text := 'if v_pago.estado_validacion=p_decision then return v_pago; end if; if v_pago.estado_validacion is distinct from ''pendiente'' then raise exception ''FINANCE_PAYMENT_ALREADY_REVIEWED''; end if;';
  source_closed constant text := 'if v_cuota.id is null then raise exception ''Cuota no encontrada''; end if;';
  target_closed constant text := 'if v_cuota.id is null then raise exception ''Cuota no encontrada''; end if; if v_cuota.estado in (''anulada'',''exenta'',''cancelada'') then raise exception ''FINANCE_PAYMENT_CHARGE_CLOSED''; end if;';
  source_payment constant text := 'if exists(select 1 from public.pagos where cuota_id=v_fee.id and club_id=p_club_id)';
  target_payment constant text := 'if exists(select 1 from kombax_payments.payment_attempts where cuota_id=v_fee.id) then raise exception ''FINANCE_VOID_PAYMENT_PROVIDER_REVIEW_REQUIRED''; end if; if exists(select 1 from public.pagos where cuota_id=v_fee.id and club_id=p_club_id and not coalesce(estado_validacion=''rechazado'' and metodo in (''efectivo'',''transferencia'',''bizum'',''otro'') and comunicado_por is not null and rechazado_en is not null and nullif(btrim(motivo_rechazo),'''') is not null and validado_en is null and validado_por is null,false))';
begin
  if md5(v_before)<>'fe88871f65514ad549a5066b583ccca4' or md5(f_before)<>'abec9b89a7e2dfc9b50e2e78e0c58fc2' then raise exception 'FINANCE_VOID_REJECTED_20235_SOURCE_DRIFT'; end if;
  select proacl,proowner into v_acl,v_owner from pg_proc where oid=validator;
  select proacl,proowner into f_acl,f_owner from pg_proc where oid=voider;
  if (length(v_before)-length(replace(v_before,source_review,'')))/length(source_review)<>1 or
     (length(v_before)-length(replace(v_before,source_closed,'')))/length(source_closed)<>1 or
     (length(f_before)-length(replace(f_before,source_payment,'')))/length(source_payment)<>1 then raise exception 'FINANCE_VOID_REJECTED_20235_SOURCE_SHAPE'; end if;
  v_after:=replace(replace(v_before,source_review,target_review),source_closed,target_closed);
  f_after:=replace(f_before,source_payment,target_payment);
  -- Canonical validators already lock cuota row before state change. Install
  -- irreversible rejection first, then allow exclusively rejected reports in R264.
  execute v_after;
  execute f_after;
  if pg_get_functiondef(validator)<>v_after or pg_get_functiondef(voider)<>f_after
      or (select proacl from pg_proc where oid=validator) is distinct from v_acl
      or (select proacl from pg_proc where oid=voider) is distinct from f_acl
      or (select proowner from pg_proc where oid=validator) is distinct from v_owner
      or (select proowner from pg_proc where oid=voider) is distinct from f_owner
      or has_function_privilege('authenticated',validator,'execute') or has_function_privilege('anon',validator,'execute')
      or not has_function_privilege('authenticated',voider,'execute') or has_function_privilege('anon',voider,'execute') then raise exception 'FINANCE_VOID_REJECTED_20235_VERIFY'; end if;
end
$migration$;
commit;
