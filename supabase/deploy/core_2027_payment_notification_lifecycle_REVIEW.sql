-- Fix for 27 Dec 2026: legitimate payment review rolls back because the automatic
-- notification archive lacked its transaction-local lifecycle gateway marker.
-- No payment, receipt, role, or notification record is changed by this migration.
BEGIN;
DO $migration$
DECLARE
  f regprocedure := 'private.kombax_payment_validation_notification_sync_r117()'::regprocedure;
  v_def text;
  v_hash text;
  v_start text := 'begin' || chr(10) || '  if tg_op=''INSERT'' or old.estado_validacion is distinct from new.estado_validacion then';
  v_end text := '    end if;' || chr(10) || '  end if;' || chr(10) || '  return new;';
  v_scope text := '        and n.clave like ''pago-pendiente-%'';';
BEGIN
  SELECT pg_get_functiondef(oid),md5(prosrc) INTO STRICT v_def,v_hash FROM pg_proc WHERE oid=f;
  IF v_hash <> 'dba33f0264d07635903fba318b2d5117'
     OR strpos(v_def,v_start)=0 OR strpos(v_def,v_end)=0 OR strpos(v_def,v_scope)=0 THEN
    RAISE EXCEPTION 'PAYMENT_NOTIFICATION_LIFECYCLE_SOURCE_CHANGED';
  END IF;
  -- Only the trusted trigger on pagos may open the gateway, only while syncing
  -- the exact club and payment's staff notices. Restore prior state on all exits.
  v_def := replace(v_def,v_start,
    'declare v_previous_gateway text := pg_catalog.current_setting(''kombax.lifecycle_gateway'',true);'||chr(10)||v_start||chr(10)||
    '    perform pg_catalog.set_config(''kombax.lifecycle_gateway'',''on'',true);');
  v_def := replace(v_def,v_scope,
    '        and n.rol_destino in (''direccion'',''secretaria'',''economia'')'||chr(10)||
    '        and n.clave=''pago-pendiente-''||new.id||''-''||n.rol_destino::text;');
  v_def := replace(v_def,v_end,
    '    end if;'||chr(10)||
    '    perform pg_catalog.set_config(''kombax.lifecycle_gateway'',coalesce(v_previous_gateway,''''),true);'||chr(10)||
    '  end if;'||chr(10)||'  return new;'||chr(10)||
    'exception when others then'||chr(10)||
    '  perform pg_catalog.set_config(''kombax.lifecycle_gateway'',coalesce(v_previous_gateway,''''),true);'||chr(10)||'  raise;');
  EXECUTE v_def;
END $migration$;
COMMIT;
