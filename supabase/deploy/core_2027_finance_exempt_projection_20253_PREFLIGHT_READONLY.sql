-- READ ONLY. Execute separately before and after the reviewed transaction.
-- No emails, row identities, credentials, data writes, grants or gate changes.
with expected(name,old_hash,new_hash) as (values
 ('v_estado_cuenta_socio','8e2e5a17b2a7d7554ea5e42c825d9185','ea9a4c5c3771e208dff0537b0f832864'),
 ('v_finanzas_detalle','57b6036d50b59e216e93e3ed1c42a339','35436d72596986ad626dba326e60c68f'),
 ('v_finanzas_metricas_anuales','296af9fb211ad7a95f09ee864f09d90b','296af9fb211ad7a95f09ee864f09d90b'),
 ('v_finanzas_metricas_mensuales','9418e189af3f3945cf2c108c09364f46','9418e189af3f3945cf2c108c09364f46')),
actual as (select e.*,c.oid,md5(pg_get_viewdef(c.oid,false)) hash,pg_get_userbyid(c.relowner) owner,c.reloptions opts,
 c.relacl::text acl,has_table_privilege('authenticated',c.oid,'select') auth_read,has_table_privilege('anon',c.oid,'select') anon_read
 from expected e left join pg_class c on c.relname=e.name and c.relnamespace='public'::regnamespace and c.relkind='v'),
hist as (select count(*) exempt_count,count(*) filter(where exists(select 1 from public.pagos p where p.club_id=q.club_id and p.cuota_id=q.id and p.estado_validacion='validado') or exists(select 1 from public.recibos_cuota r where r.club_id=q.club_id and r.cuota_id=q.id and r.anulado_en is null)) conflicting_history
 from public.cuotas q where q.estado='exenta'),
closed as (select count(*) filter(where estado='exenta' and saldo<>0) exempt_nonzero,count(*) filter(where estado::text in ('anulada','cancelada') and saldo<>0) void_nonzero from public.v_estado_cuenta_socio)
select current_setting('search_path') search_path,
 (select jsonb_agg(jsonb_build_object('name',name,'oid',oid,'hash',hash,'owner',owner,'opts',opts,'acl',acl,'auth_read',auth_read,'anon_read',anon_read,
 'state',case when old_hash=new_hash and hash=old_hash then 'unchanged' when hash=old_hash then 'before' when hash=new_hash then 'after' else 'drift' end) order by name) from actual) views,
 (select to_jsonb(hist) from hist) history,
 (select to_jsonb(closed) from closed) balance_check;
