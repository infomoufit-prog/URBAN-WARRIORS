-- ISOLATED QA ONLY. NEVER apply to production or main migrations.
-- A blank grant table is the default. Requires a synthetic fixture database with no external notification/payment services.
BEGIN;
DO $guard$
BEGIN
 IF current_setting('kombax.showcase_qa_isolated',true) IS DISTINCT FROM 'synthetic-only-no-external-services'
 OR (select count(*) from auth.users)>8
 OR exists(select 1 from public.kombax_showcase_inquiries_r58)
 OR to_regprocedure('kx_web_push_private.candidates(boolean)') IS NOT NULL
 OR to_regnamespace('kombax_ai_ops') IS NOT NULL
 OR to_regprocedure('kx_showcase_inquiry_private.provider_manager_20247(uuid)') IS NULL
 THEN raise exception 'QA_ISOLATION_REQUIRED'; END IF;
END $guard$;
create table kx_showcase_inquiry_private.qa_grants_20248 (
 id uuid primary key default gen_random_uuid(),
 item_id uuid not null references public.kombax_showcase_elementos(id),
 provider_id uuid not null references public.kombax_showcase_marcas(id),
 buyer_id uuid not null references auth.users(id),
 seller_id uuid not null references auth.users(id),
 issued_at timestamptz not null default now(),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 unique(item_id,buyer_id), check(buyer_id<>seller_id),
 check(expires_at>issued_at and expires_at<=issued_at+interval '24 hours')
);
alter table kx_showcase_inquiry_private.qa_grants_20248 enable row level security;
revoke all on kx_showcase_inquiry_private.qa_grants_20248 from public,anon,authenticated,service_role;
alter table public.kombax_showcase_inquiries_r58 add column qa_grant_id uuid references kx_showcase_inquiry_private.qa_grants_20248(id);
create function kx_showcase_inquiry_private.qa_live_20248(p_grant uuid) returns boolean language sql stable security definer set search_path to '' as $$
 select exists(select 1 from kx_showcase_inquiry_private.qa_grants_20248 g
 join public.kombax_showcase_elementos e on e.id=g.item_id and e.marca_id=g.provider_id
 join public.kombax_showcase_marcas m on m.id=g.provider_id
 join auth.users b on b.id=g.buyer_id and b.email_confirmed_at is not null and not coalesce(b.is_anonymous,false)
 join auth.users s on s.id=g.seller_id and s.email_confirmed_at is not null and not coalesce(s.is_anonymous,false)
 where g.id=p_grant and g.revoked_at is null and g.issued_at<=now() and now()<g.expires_at
 and e.sku='KX-VENDAS-45-NEGRO' and e.nombre='Vendas de boxeo KOMBAX 4,5 m — Negro'
 and e.estado='publicado' and e.publicado_en<=now() and e.safety_status='allowed' and not coalesce(e.commerce_enabled,true)
 and m.estado='publicada' and m.verificada and m.nombre ~* '(^|[^[:alnum:]])demo($|[^[:alnum:]])'
 and exists(select 1 from public.kombax_showcase_gestores gm where gm.marca_id=g.provider_id and gm.perfil_id=g.seller_id and gm.activo)
 and not exists(select 1 from public.kombax_showcase_gestores gm where gm.marca_id=g.provider_id and gm.perfil_id=g.buyer_id and gm.activo)
 and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='showcase' and cms.content_id=e.id and cms.state in ('hidden','deleted')));
$$;
revoke all on function kx_showcase_inquiry_private.qa_live_20248(uuid) from public,anon,authenticated,service_role;
create function kx_showcase_inquiry_private.qa_inquiry_access_20248(p_inquiry uuid) returns boolean language sql stable security definer set search_path to '' as $$
 select coalesce(auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true' and exists(
 select 1 from public.kombax_showcase_inquiries_r58 i
 left join kx_showcase_inquiry_private.qa_grants_20248 g on g.id=i.qa_grant_id
 where i.id=p_inquiry and case when i.qa_grant_id is null then i.account_id=auth.uid() or kx_showcase_inquiry_private.provider_manager_20247(i.marca_id)
 else kx_showcase_inquiry_private.qa_live_20248(g.id) and g.item_id=i.elemento_id and g.provider_id=i.marca_id and g.buyer_id=i.account_id and ((g.buyer_id=auth.uid() and not kx_showcase_inquiry_private.provider_manager_20247(i.marca_id)) or (g.seller_id=auth.uid() and kx_showcase_inquiry_private.provider_manager_20247(i.marca_id))) end),false);
$$;
revoke all on function kx_showcase_inquiry_private.qa_inquiry_access_20248(uuid) from public,anon,authenticated,service_role;
create function public.app_kx_showcase_qa_allowed_20248(p_elemento_id uuid) returns boolean language sql stable security definer set search_path to '' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true' and exists(select 1 from kx_showcase_inquiry_private.qa_grants_20248 g
 where g.item_id=p_elemento_id and g.buyer_id=auth.uid() and not kx_showcase_inquiry_private.provider_manager_20247(g.provider_id) and kx_showcase_inquiry_private.qa_live_20248(g.id) and not exists(select 1 from public.kombax_showcase_inquiries_r58 i where i.elemento_id=g.item_id and i.account_id=g.buyer_id and i.qa_grant_id is distinct from g.id));
$$;
revoke all on function public.app_kx_showcase_qa_allowed_20248(uuid) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_qa_allowed_20248(uuid) to authenticated;
CREATE FUNCTION kx_showcase_inquiry_private.request_20248(p_elemento_id uuid, p_mensaje text, p_qa boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_uid uuid:=auth.uid();v_text text:=btrim(coalesce(p_mensaje,''));v_item public.kombax_showcase_elementos;v_id uuid;v_msg uuid;v_qa uuid;
begin
  if v_uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
  if char_length(v_text)<10 or char_length(v_text)>1000 then raise exception 'KOMBAX_SHOWCASE_INQUIRY_TEXT_INVALID';end if;
  if p_qa then
    select g.id into v_qa from kx_showcase_inquiry_private.qa_grants_20248 g where g.item_id=p_elemento_id and g.buyer_id=v_uid and not kx_showcase_inquiry_private.provider_manager_20247(g.provider_id) and kx_showcase_inquiry_private.qa_live_20248(g.id) for share;
    if v_qa is null then raise exception 'QA_SCOPE_REQUIRED';end if;
    select e.* into v_item from public.kombax_showcase_elementos e where e.id=p_elemento_id;
  else
  -- Product and service consultations do not require Commerce or Stripe. Preserve demo exclusion, publication readiness and safety.
  select e.* into v_item from public.kombax_showcase_elementos e
  join public.kombax_showcase_marcas m on m.id=e.marca_id and m.estado='publicada'
  where e.id=p_elemento_id and e.estado='publicado' and e.publicado_en<=now()
    and coalesce(e.safety_status,'')='allowed'
    and nullif(btrim(e.nombre),'') is not null
    and nullif(btrim(coalesce(nullif(btrim(e.resumen),''),e.descripcion)),'') is not null
    and concat_ws(' ',e.slug,e.nombre,m.nombre) !~* '(^|[^[:alnum:]])demo($|[^[:alnum:]])'
    and concat_ws(' ',e.slug,e.nombre,e.resumen,m.nombre) !~* '(\[QA(\s+TEST)?\]|QA[-_ ]TEST|\mfictici[oa]\M|\mde demostraci[oó]n\M)'
    and not exists(select 1 from kombax_moderation.content_state cms where cms.channel='showcase' and cms.content_id=e.id and cms.state in ('hidden','deleted'));
  end if;
  if v_item.id is null then raise exception 'SHOWCASE_ITEM_NOT_PUBLIC';end if;
  insert into public.perfiles(id,nombre,apellidos)
  values(v_uid,coalesce(auth.jwt()->'user_metadata'->>'nombre',split_part(coalesce(auth.jwt()->>'email','usuario'),'@',1)),coalesce(auth.jwt()->'user_metadata'->>'apellidos',''))
  on conflict(id) do nothing;
  insert into public.kombax_showcase_inquiries_r58(elemento_id,marca_id,account_id,qa_grant_id)
  values(v_item.id,v_item.marca_id,v_uid,v_qa)
  on conflict(elemento_id,account_id) do update
    set estado=case when kombax_showcase_inquiries_r58.estado='cerrada' then 'abierta' else kombax_showcase_inquiries_r58.estado end,actualizada_en=now()
    where kombax_showcase_inquiries_r58.qa_grant_id is not distinct from v_qa
  returning id into v_id;
  if v_id is null then raise exception 'QA_SCOPE_CONFLICT';end if;
  insert into public.kombax_showcase_inquiry_messages_r58(inquiry_id,autor_perfil_id,texto) values(v_id,v_uid,v_text) returning id into v_msg;
  update public.kombax_showcase_inquiries_r58 set actualizada_en=now() where id=v_id;
  return jsonb_build_object('ok',true,'id',v_id,'message_id',v_msg,'channel','showcase','social_network_created',false,'qa',p_qa);
end $function$
;
revoke all on function kx_showcase_inquiry_private.request_20248(uuid,text,boolean) from public,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_inquiry_request_r58(p_elemento_id uuid,p_mensaje text) returns jsonb language sql security definer set search_path to '' as $$ select kx_showcase_inquiry_private.request_20248(p_elemento_id,p_mensaje,false); $$;
revoke all on function public.app_kombax_showcase_inquiry_request_r58(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kombax_showcase_inquiry_request_r58(uuid,text) to authenticated;
CREATE OR REPLACE FUNCTION public.app_kx_showcase_qa_request_20248(p_elemento_id uuid,p_mensaje text) returns jsonb language sql security definer set search_path to '' as $$ select kx_showcase_inquiry_private.request_20248(p_elemento_id,p_mensaje,true); $$;
revoke all on function public.app_kx_showcase_qa_request_20248(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.app_kx_showcase_qa_request_20248(uuid,text) to authenticated;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_inquiry_messages_r58(p_inquiry_id uuid, p_limit integer DEFAULT 150)
 RETURNS TABLE(id uuid, autor_perfil_id uuid, autor_nombre text, texto text, creado_en timestamp with time zone, propio boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_i public.kombax_showcase_inquiries_r58;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
  select i.* into v_i from public.kombax_showcase_inquiries_r58 i where i.id=p_inquiry_id;
  if v_i.id is null then raise exception 'SHOWCASE_INQUIRY_NOT_FOUND';end if;
  if not kx_showcase_inquiry_private.qa_inquiry_access_20248(v_i.id) then raise exception 'SHOWCASE_INQUIRY_FORBIDDEN';end if;
  return query select x.id,x.autor_perfil_id,concat_ws(' ',p.nombre,p.apellidos),x.texto,x.creado_en,x.autor_perfil_id=auth.uid()
  from public.kombax_showcase_inquiry_messages_r58 x join public.perfiles p on p.id=x.autor_perfil_id
  where x.inquiry_id=p_inquiry_id order by x.creado_en,x.id limit least(greatest(coalesce(p_limit,150),1),300);
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_inquiry_send_r58(p_inquiry_id uuid, p_mensaje text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare v_uid uuid:=auth.uid();v_text text:=btrim(coalesce(p_mensaje,''));v_i public.kombax_showcase_inquiries_r58;v_id uuid;
begin
  if v_uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then raise exception 'AUTH_REQUIRED';end if;
  if char_length(v_text)<2 or char_length(v_text)>1000 then raise exception 'KOMBAX_SHOWCASE_INQUIRY_TEXT_INVALID';end if;
  select i.* into v_i from public.kombax_showcase_inquiries_r58 i where i.id=p_inquiry_id for update;
  if v_i.id is null then raise exception 'SHOWCASE_INQUIRY_NOT_FOUND';end if;
  if v_i.qa_grant_id is not null then perform 1 from kx_showcase_inquiry_private.qa_grants_20248 g where g.id=v_i.qa_grant_id for share; end if;
  if not kx_showcase_inquiry_private.qa_inquiry_access_20248(v_i.id) then raise exception 'SHOWCASE_INQUIRY_FORBIDDEN';end if;
  insert into public.kombax_showcase_inquiry_messages_r58(inquiry_id,autor_perfil_id,texto) values(v_i.id,v_uid,v_text) returning id into v_id;
  update public.kombax_showcase_inquiries_r58 set estado=case when v_uid=account_id then 'abierta' else 'respondida' end,actualizada_en=now() where id=v_i.id;
  return jsonb_build_object('ok',true,'id',v_id,'inquiry_id',v_i.id,'channel','showcase');
end $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_provider_inquiries_r58(p_marca_id uuid, p_limit integer DEFAULT 80)
 RETURNS TABLE(id uuid, elemento_id uuid, producto_nombre text, account_id uuid, account_nombre text, estado text, actualizada_en timestamp with time zone, mensajes bigint)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
begin
  if not coalesce(kx_showcase_inquiry_private.provider_manager_20247(p_marca_id),false) then raise exception 'SHOWCASE_MANAGEMENT_REQUIRED';end if;
  return query select i.id,i.elemento_id,case when i.qa_grant_id is null then e.nombre else 'PRUEBA PRIVADA · '||e.nombre end,i.account_id,concat_ws(' ',p.nombre,p.apellidos),i.estado,i.actualizada_en,
    (select count(*) from public.kombax_showcase_inquiry_messages_r58 x where x.inquiry_id=i.id)
  from public.kombax_showcase_inquiries_r58 i
  join public.kombax_showcase_elementos e on e.id=i.elemento_id
  join public.perfiles p on p.id=i.account_id
  where i.marca_id=p_marca_id and kx_showcase_inquiry_private.qa_inquiry_access_20248(i.id) order by i.actualizada_en desc limit least(greatest(coalesce(p_limit,80),1),150);
end $function$;
CREATE OR REPLACE FUNCTION public.app_kx_showcase_history_r329(p_inquiry_id uuid, p_limit integer DEFAULT 150)
 RETURNS TABLE(id uuid, autor_perfil_id uuid, autor_nombre text, texto text, creado_en timestamp with time zone, propio boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_uid uuid:=auth.uid();
BEGIN
 IF v_uid IS NULL OR coalesce(auth.jwt()->>'is_anonymous','false')='true' OR NOT EXISTS (
   SELECT 1 FROM public.kombax_showcase_inquiries_r58 i
   WHERE i.id=p_inquiry_id AND kx_showcase_inquiry_private.qa_inquiry_access_20248(i.id)
 ) THEN RAISE EXCEPTION 'SHOWCASE_INQUIRY_FORBIDDEN' USING ERRCODE='42501'; END IF;
 RETURN QUERY
 SELECT recent.id,recent.autor_perfil_id,recent.autor_nombre,recent.texto,recent.creado_en,recent.propio
 FROM (
   SELECT m.id,m.autor_perfil_id,concat_ws(' ',p.nombre,p.apellidos) autor_nombre,
          m.texto,m.creado_en,m.autor_perfil_id=v_uid propio
   FROM public.kombax_showcase_inquiry_messages_r58 m
   JOIN public.perfiles p ON p.id=m.autor_perfil_id
   WHERE m.inquiry_id=p_inquiry_id
   ORDER BY m.creado_en DESC,m.id DESC
   LIMIT least(greatest(coalesce(p_limit,150),1),300)
 ) recent ORDER BY recent.creado_en,recent.id;
END $function$;
CREATE OR REPLACE FUNCTION public.app_kombax_showcase_my_inquiries_r58(p_limit integer DEFAULT 50)
 RETURNS TABLE(id uuid, elemento_id uuid, marca_id uuid, producto_nombre text, marca_nombre text, imagen_url text, estado text, actualizada_en timestamp with time zone, mensajes bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
  select i.id,i.elemento_id,i.marca_id,case when i.qa_grant_id is null then e.nombre else 'PRUEBA PRIVADA · '||e.nombre end,m.nombre,e.imagen_url,i.estado,i.actualizada_en,
    (select count(*) from public.kombax_showcase_inquiry_messages_r58 x where x.inquiry_id=i.id)
  from public.kombax_showcase_inquiries_r58 i
  join public.kombax_showcase_elementos e on e.id=i.elemento_id
  join public.kombax_showcase_marcas m on m.id=i.marca_id
  where i.account_id=auth.uid() and kx_showcase_inquiry_private.qa_inquiry_access_20248(i.id) and auth.uid() is not null and coalesce(auth.jwt()->>'is_anonymous','false')<>'true'
  order by i.actualizada_en desc limit least(greatest(coalesce(p_limit,50),1),100);
$function$;
COMMIT;
