-- REVIEW ONLY: initial native scope activation, only after combined exact CI,
-- source and ACL verification, scoped authorization and actual handover plan.
-- Does not enable private/public photo gates, publication, age evidence, or alter signatures.
begin;
lock table kx_enrollment_sheet_private.sport_scope_gate_20247 in exclusive mode;
do $guard$
declare r record;oid_value oid;proc_row record;updated int;
begin
 if (select count(*) from kx_enrollment_sheet_private.sport_scope_gate_20247 where singleton and not enabled)<>1 then raise exception 'NATIVE_SCOPE_ACTIVATION_DRIFT';end if;
 -- A prior native record requires separate review; never automatically restore a withdrawn scope.
 if exists(select 1 from kx_enrollment_sheet_private.sport_bindings_20247) then raise exception 'NATIVE_SCOPE_ACTIVATION_EXISTING_RECORDS_REVIEW_REQUIRED';end if;
 if to_regclass('kx_club_fighter_private.member_portrait_canary_20245') is not null then
   execute 'LOCK TABLE kx_club_fighter_private.member_portrait_canary_20245 IN ACCESS EXCLUSIVE MODE';
   if exists(select 1 from kx_club_fighter_private.member_portrait_canary_20245 where revoked_at is null) then raise exception 'NATIVE_SCOPE_CANARY_REVOKE_FIRST';end if;
 end if;
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('kx_member_sport_portrait_status_20241','kx_member_sport_portrait_attest_20241','kx_member_sport_portrait_save_20241') and p.prosrc like '%20245%') then raise exception 'NATIVE_SCOPE_CANARY_ROLLBACK_FIRST';end if;
 for r in select * from (values
    ('kx_enrollment_sheet_private.sport_private_portrait_notice_20247()','a09f7d08085857078386ef8d34720ca3',true,false,false),
    ('kx_enrollment_sheet_private.sport_portrait_notice_20247()','39526f12ba978097cdb4e37804dfde12',true,false,false),
    ('kx_enrollment_sheet_private.sport_binding_hash_20247(uuid,uuid,uuid,uuid)','63470206b495ef25cdc89f1875b35caa',true,false,false),
    ('kx_enrollment_sheet_private.sport_holder_20247(uuid,uuid,uuid)','1b6dbcb077eec59df9bc27b63269c6cf',true,false,true),
    ('kx_enrollment_sheet_private.sport_snapshot_20247(uuid,uuid,uuid,jsonb)','cc2cda17fc55caa6d726871f7b6945a6',true,false,true),
    ('kx_enrollment_sheet_private.sport_binding_integrity_20247(kx_enrollment_sheet_private.records)','8dc15af0f3afe014f006d66aee09db0e',true,false,true),
    ('kx_enrollment_sheet_private.sport_binding_current_20247(kx_enrollment_sheet_private.records)','bbbae87d8481622be2e07e1cc8c12a17',true,false,true),
    ('kx_enrollment_sheet_private.sport_native_proof_20247(uuid,uuid,uuid,uuid,text,boolean)','da783a03e762192dde4b3192d0928fdf',true,false,true),
    ('kx_enrollment_sheet_private.sport_record_guard_20247()','90fea6cfa158b4773c90a8203317e3c1',true,false,true),
    ('kx_enrollment_sheet_private.sport_draft_20247(uuid,uuid,uuid,jsonb,uuid,boolean)','248f26655d0934687822934cd19f80ff',true,false,true),
    ('kx_enrollment_sheet_private.sport_sign_20247(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean,boolean,boolean,boolean)','5de6e7e0f780050fca23b155ef4bc53f',true,false,true),
    ('public.app_kx_enrollment_sheet_guest_20235(text)','a91fa1f52bc82fa8993675a3328f1547',false,false,true),
    ('public.app_kx_enrollment_sheet_sport_capability_20247(uuid,uuid,text)','4a0799c94fe57ef2b0fca46c7531f0c2',true,true,true),
    ('public.app_kx_enrollment_sheet_sport_draft_20247(uuid,uuid,uuid,jsonb,uuid,boolean,text)','a5609ae89682f27429c50fa92078547b',true,true,true),
    ('public.app_kx_enrollment_sheet_sport_guest_20247(text,text)','bb76ed0c7a6582a7b06663906134eb2b',true,true,true),
    ('public.app_kx_enrollment_sheet_sport_sign_20247(text,text,text,text,boolean,boolean,boolean,boolean,jsonb,boolean,boolean,boolean,boolean,text)','7b0e74b33b53d0342a29f4bb18a2088b',true,true,true),
    ('kx_enrollment_sheet_private.sport_native_negative_20247(uuid,uuid,uuid,text)','68a0d5a119b0b0d74b80a86000d6e381',true,false,true),
    ('kx_enrollment_sheet_private.sport_grant_negative_guard_20247()','41ebb11302d3be9b75ffe3039e45a5d9',true,false,true),
    ('kx_enrollment_sheet_private.sport_private_negative_guard_20247()','c6327de40493fc164432797e543c6d0c',true,false,true),
    ('kx_club_fighter_private.grant_current(uuid)','c8b45d675582035f0dcdf805641c7d58',false,false,true),
    ('kx_club_fighter_private.member_portrait_current_20241(uuid,uuid)','68158c4e80fb1338d0d303cb2662766e',false,false,true),
    ('public.kx_sport_fiche_portrait_cleanup_20241(integer)','87938401760e074efef959d2498b59bb',false,false,true),
    ('public.kx_member_sport_native_scope_status_20247(uuid,uuid)','027b7338029b3c3f7e27f3aaaaada351',true,true,true),
    ('public.kx_member_sport_enrollment_reuse_20247(uuid,uuid,uuid)','0cd747d8cd0ebdc4000c4216812e31af',true,true,true),
    ('public.kx_member_sport_enrollment_reuse_photo_20247(uuid,uuid,uuid)','b6fe8f179a767f4d1fa749ca3936f8d2',true,true,true),
    ('public.kx_member_sport_public_extras_20241(text)','33014c494e072f879877ddaff8a608d2',false,false,true),
    ('public.kx_member_sport_public_extras_attest_20241(uuid,uuid,boolean,boolean,boolean)','ed56cecaa90caa39336dd0b442749171',false,false,true),
    ('public.kx_member_sport_enrollment_reuse_public_photo_20247(uuid,uuid,uuid)','0fc60da374ba571ade0bb620b92a7b6e',true,true,true),
    ('public.kx_member_sport_enrollment_withdraw_20247(uuid,text)','6f6c012045125c6443caa311ecaf5bd4',true,true,true),
    ('public.kx_member_sport_enrollment_holder_status_20247(uuid,uuid)','67686eb5c3d6d6baaf5aaea476c325d5',true,true,true)
 ) v(signature,body_md5,new_function,user_exec,definer) loop
  oid_value:=to_regprocedure(r.signature);
  if oid_value is null then raise exception 'NATIVE_SCOPE_ACTIVATION_SOURCE_DRIFT';end if;
  select md5(prosrc) as body_md5,prosecdef,proconfig,pg_get_userbyid(proowner) as owner into proc_row from pg_proc where oid=oid_value;
  if proc_row.body_md5 is distinct from r.body_md5 or proc_row.prosecdef is distinct from r.definer or proc_row.proconfig is distinct from array['search_path=""']::text[] or proc_row.owner is distinct from 'postgres' then raise exception 'NATIVE_SCOPE_ACTIVATION_SOURCE_DRIFT';end if;
  if r.new_function and (has_function_privilege('anon',oid_value,'execute') or has_function_privilege('authenticated',oid_value,'execute') is distinct from r.user_exec or has_function_privilege('service_role',oid_value,'execute')) then raise exception 'NATIVE_SCOPE_ACTIVATION_ACL_DRIFT';end if;
 end loop;
 if (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='kx_enrollment_sheet_private' and c.relkind='r' and c.relname in ('sport_scope_gate_20247','sport_bindings_20247') and c.relrowsecurity and not has_table_privilege('anon',c.oid,'select,insert,update,delete') and not has_table_privilege('authenticated',c.oid,'select,insert,update,delete') and not has_table_privilege('service_role',c.oid,'select,insert,update,delete'))<>2 then raise exception 'NATIVE_SCOPE_ACTIVATION_TABLE_ACL_DRIFT';end if;
 if (select count(*) from pg_trigger where not tgisinternal and tgenabled in ('O','A') and ((tgname='kx_enrollment_sport_guard_20247' and tgfoid='kx_enrollment_sheet_private.sport_record_guard_20247()'::regprocedure) or (tgname='kx_sport_grant_negative_guard_20247' and tgfoid='kx_enrollment_sheet_private.sport_grant_negative_guard_20247()'::regprocedure) or (tgname='kx_sport_private_negative_guard_20247' and tgfoid='kx_enrollment_sheet_private.sport_private_negative_guard_20247()'::regprocedure)))<>3 then raise exception 'NATIVE_SCOPE_ACTIVATION_TRIGGER_DRIFT';end if;
 update kx_enrollment_sheet_private.sport_scope_gate_20247 set enabled=true where singleton and not enabled;
 get diagnostics updated=row_count;
 if updated<>1 or not exists(select 1 from kx_enrollment_sheet_private.sport_scope_gate_20247 where singleton and enabled) then raise exception 'NATIVE_SCOPE_ACTIVATION_READBACK';end if;
end$guard$;
notify pgrst,'reload schema';
commit;
