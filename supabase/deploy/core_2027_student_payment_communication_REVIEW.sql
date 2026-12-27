-- REVIEW: repair member payment communication without granting finance permissions.
-- Source-guarded patch to the live internal finance wrapper; no data changes, no ACL changes.
begin;
do $migration$
declare
  target regprocedure := 'public.app_mutate_v160_pre_student_age_r59(text,jsonb,uuid)'::regprocedure;
  entrypoint regprocedure := 'public.app_mutate_v160(text,jsonb,uuid)'::regprocedure;
  original_body text;
  original_def text;
  original_acl aclitem[];
  original_config text[];
  original_owner oid;
  new_body text;
  old_guard text := $old$  if v_club is null or not public.tiene_rol_club(v_club,'direccion','secretaria','economia') then raise exception 'FINANCE_MUTATION_FORBIDDEN'; end if;$old$;
  new_guard text := $new$  -- A payment declaration is NOT a financial approval. Only the exact linked payer may declare.
  if p_operation='pago.comunicar' then
    if v_club is null or not coalesce(public.es_miembro_club(v_club),false) then
      raise exception 'FINANCE_MUTATION_FORBIDDEN';
    end if;
    begin
      select q.* into v_cuota
      from public.cuotas q
      join public.socios s on s.id=q.socio_id and s.club_id=q.club_id
      where q.id=(v_payload->>'cuota_id')::uuid and q.club_id=v_club
        and coalesce(public.puede_aportar_pago_socio(s.id),false);
    exception when invalid_text_representation then
      raise exception 'FINANCE_MUTATION_FORBIDDEN';
    end;
    if v_cuota.id is null then raise exception 'FINANCE_MUTATION_FORBIDDEN'; end if;
  elsif v_club is null or not public.tiene_rol_club(v_club,'direccion','secretaria','economia') then
    raise exception 'FINANCE_MUTATION_FORBIDDEN';
  end if;$new$;
begin
  select p.prosrc,pg_get_functiondef(p.oid),p.proacl,p.proconfig,p.proowner
    into strict original_body,original_def,original_acl,original_config,original_owner
    from pg_catalog.pg_proc p where p.oid=target;
  if md5(original_body)<>'ec6ed3b17eb82d68589c7f1563c6be31'
    or (select md5(prosrc) from pg_catalog.pg_proc where oid=entrypoint)<>'30d4c328caa1d75fdec88681ddfc7503'
    or (select not prosecdef from pg_catalog.pg_proc where oid=target)
    or has_function_privilege('authenticated',target,'execute')
    or has_function_privilege('anon',target,'execute')
    or has_function_privilege('service_role',target,'execute')
    or not has_function_privilege('authenticated',entrypoint,'execute')
    or has_function_privilege('anon',entrypoint,'execute') then
    raise exception 'KX_STUDENT_PAYMENT_SOURCE_DRIFT';
  end if;
  if (length(original_body)-length(replace(original_body,old_guard,'')))/length(old_guard)<>1 then
    raise exception 'KX_STUDENT_PAYMENT_SOURCE_DRIFT';
  end if;
  new_body:=replace(original_body,old_guard,new_guard);
  execute replace(original_def,original_body,new_body);
  if (select prosrc from pg_catalog.pg_proc where oid=target) is distinct from new_body
    or (select proacl from pg_catalog.pg_proc where oid=target) is distinct from original_acl
    or (select proconfig from pg_catalog.pg_proc where oid=target) is distinct from original_config
    or (select proowner from pg_catalog.pg_proc where oid=target) is distinct from original_owner
    or has_function_privilege('authenticated',target,'execute')
    or has_function_privilege('anon',target,'execute')
    or has_function_privilege('service_role',target,'execute') then
    raise exception 'KX_STUDENT_PAYMENT_VERIFY_FAILED';
  end if;
end $migration$;
commit;
