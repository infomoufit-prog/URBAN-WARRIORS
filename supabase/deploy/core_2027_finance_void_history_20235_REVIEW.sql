-- Only dashboard detail/snapshot projection. No changes to existing payments,
-- invoices, historical snapshots, aggregate rules or the audited R264 write.
-- New reports use the same zero balance for voided/exempt historical rows
-- as the active debt analytics. Original cuota.importe remains untouched.
begin;
do $migration$
declare
  signature constant regprocedure := 'public.app_finance_v2_dashboard_v144(uuid,integer,integer,uuid,uuid,uuid,text,text,uuid,text,text,integer,integer)'::regprocedure;
  before_def text := pg_get_functiondef(signature);
  after_def text;
  source_saldo constant text := 'greatest(q.importe-coalesce(pa.pagado_validado,0),0)::numeric(12,2) as saldo,';
  target_saldo constant text := '(case when q.estado in (''anulada'',''exenta'') then 0 else greatest(q.importe-coalesce(pa.pagado_validado,0),0) end)::numeric(12,2) as saldo,';
  source_age constant text := 'greatest(v_today-q.vencimiento,0) as dias_vencido,';
  target_age constant text := 'case when q.estado in (''anulada'',''exenta'') then 0 else greatest(v_today-q.vencimiento,0) end as dias_vencido,';
begin
  if md5(before_def) <> '64bd06b2a615043090ace811e5fa9f19' then
    -- Exact inverse transformation allows safely recognising this same migration.
    if md5(replace(replace(before_def,target_saldo,source_saldo),target_age,source_age))='64bd06b2a615043090ace811e5fa9f19' then return; end if;
    raise exception 'FINANCE_VOID_HISTORY_20235_SOURCE_CHANGED';
  end if;
  if (length(before_def)-length(replace(before_def,source_saldo,'')))/length(source_saldo)<>1
    or (length(before_def)-length(replace(before_def,source_age,'')))/length(source_age)<>1
  then raise exception 'FINANCE_VOID_HISTORY_20235_SOURCE_SHAPE'; end if;
  after_def := replace(replace(before_def,source_saldo,target_saldo),source_age,target_age);
  execute after_def;
  if pg_get_functiondef(signature) <> after_def then raise exception 'FINANCE_VOID_HISTORY_20235_READBACK'; end if;
end
$migration$;
commit;
