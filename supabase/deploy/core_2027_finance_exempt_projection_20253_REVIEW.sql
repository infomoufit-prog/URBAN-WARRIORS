-- REVIEW ONLY: align legacy account/detail projections with existing closed-fee
-- semantics. A rejected payment remains unpaid; exempt/void/cancelled dues
-- are not collectible. No data, payment, receipt, role or gate changes.
begin;
set local lock_timeout='3s';
set local statement_timeout='30s';
set local search_path=public,pg_catalog;
do $review$
declare
  names constant text[] := array['v_estado_cuenta_socio','v_finanzas_detalle'];
  old_hashes constant text[] := array['8e2e5a17b2a7d7554ea5e42c825d9185','57b6036d50b59e216e93e3ed1c42a339'];
  new_hashes constant text[] := array['ea9a4c5c3771e208dff0537b0f832864','35436d72596986ad626dba326e60c68f'];
  needle constant text := '''cancelada''::estado_cuota]';
  replacement constant text := '''cancelada''::estado_cuota, ''exenta''::estado_cuota]';
  ids oid[] := array[]::oid[];
  before_defs text[] := array[]::text[];
  before_meta jsonb[] := array[]::jsonb[];
  target_def text;
  relation_id oid;
  meta jsonb;
  was_old integer := 0;
  was_new integer := 0;
  i integer;
begin
  perform pg_advisory_xact_lock(hashtext('kx-finance-exempt-projection-20253'));
  if md5(pg_get_viewdef(to_regclass('public.v_finanzas_metricas_anuales'),false)) is distinct from '296af9fb211ad7a95f09ee864f09d90b' or
     md5(pg_get_viewdef(to_regclass('public.v_finanzas_metricas_mensuales'),false)) is distinct from '9418e189af3f3945cf2c108c09364f46' then
    raise exception 'FINANCE_EXEMPT_DEPENDENT_DRIFT';
  end if;
  for i in 1..array_length(names,1) loop
    relation_id:=to_regclass('public.'||names[i]);
    if relation_id is null or not exists(select 1 from pg_class where oid=relation_id and relkind='v' and pg_get_userbyid(relowner)='postgres' and reloptions @> array['security_invoker=true']) or
       not has_table_privilege('authenticated',relation_id,'SELECT') or has_table_privilege('anon',relation_id,'SELECT') then
      raise exception 'FINANCE_EXEMPT_ACL_DRIFT';
    end if;
    ids:=array_append(ids,relation_id);
    before_defs:=array_append(before_defs,pg_get_viewdef(relation_id,false));
    select jsonb_build_object('owner',c.relowner,'acl',c.relacl::text,'options',c.reloptions,'columns',
      (select jsonb_agg(jsonb_build_array(a.attnum,a.attname,a.atttypid,a.atttypmod,a.attcollation) order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)) into meta from pg_class c where c.oid=relation_id;
    before_meta:=array_append(before_meta,meta);
    if md5(before_defs[i])=old_hashes[i] then was_old:=was_old+1;
    elsif md5(before_defs[i])=new_hashes[i] then was_new:=was_new+1;
    else raise exception 'FINANCE_EXEMPT_SOURCE_DRIFT'; end if;
  end loop;
  if was_new=2 then return; end if;
  if was_old<>2 then raise exception 'FINANCE_EXEMPT_PARTIAL_DRIFT'; end if;
  -- Do not silently hide historical validated amounts or an active receipt
  -- on an internally inconsistent exempt record. Resolve that case separately.
  if exists(select 1 from public.cuotas q where q.estado='exenta' and
    (exists(select 1 from public.pagos p where p.club_id=q.club_id and p.cuota_id=q.id and p.estado_validacion='validado') or
     exists(select 1 from public.recibos_cuota r where r.club_id=q.club_id and r.cuota_id=q.id and r.anulado_en is null))) then
    raise exception 'FINANCE_EXEMPT_VALIDATED_HISTORY_REVIEW_REQUIRED';
  end if;
  for i in 1..array_length(names,1) loop
    if (length(before_defs[i])-length(replace(before_defs[i],needle,'')))/length(needle)<>2 then raise exception 'FINANCE_EXEMPT_SOURCE_SHAPE'; end if;
    target_def:=replace(before_defs[i],needle,replacement);
    if md5(target_def)<>new_hashes[i] then raise exception 'FINANCE_EXEMPT_TARGET_DRIFT'; end if;
    execute format('create or replace view public.%I with (security_invoker=true) as %s',names[i],target_def);
    relation_id:=to_regclass('public.'||names[i]);
    select jsonb_build_object('owner',c.relowner,'acl',c.relacl::text,'options',c.reloptions,'columns',
      (select jsonb_agg(jsonb_build_array(a.attnum,a.attname,a.atttypid,a.atttypmod,a.attcollation) order by a.attnum) from pg_attribute a where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped)) into meta from pg_class c where c.oid=relation_id;
    if relation_id is distinct from ids[i] or meta is distinct from before_meta[i] or pg_get_viewdef(relation_id,false) is distinct from target_def or
       not has_table_privilege('authenticated',relation_id,'SELECT') or has_table_privilege('anon',relation_id,'SELECT') then raise exception 'FINANCE_EXEMPT_VERIFY'; end if;
  end loop;
  if md5(pg_get_viewdef(to_regclass('public.v_finanzas_metricas_anuales'),false)) is distinct from '296af9fb211ad7a95f09ee864f09d90b' or
     md5(pg_get_viewdef(to_regclass('public.v_finanzas_metricas_mensuales'),false)) is distinct from '9418e189af3f3945cf2c108c09364f46' then raise exception 'FINANCE_EXEMPT_DEPENDENT_DRIFT'; end if;
end
$review$;
commit;
