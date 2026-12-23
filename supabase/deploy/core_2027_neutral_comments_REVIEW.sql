-- KOMBAX Core 2027: staged only. Do not execute in production without acceptance.
-- Existing Social authors and IDs remain unchanged. Authenticated account comments
-- are anonymous to readers; the responsible account is retained privately for audit.
-- New writing path is deliberately restricted to adults, open public posts and
-- valid accounts. Existing authorized 16–17 profile workflows remain unchanged.
begin;
alter table public.kombax_social_comentarios add column if not exists autor_account_id uuid references public.perfiles(id) on delete cascade;
alter table public.kombax_social_comentarios alter column autor_social_id drop not null;
do $$
begin
  if not exists(select 1 from pg_constraint where conrelid='public.kombax_social_comentarios'::regclass and conname='kx_core_comment_exact_author') then
    alter table public.kombax_social_comentarios add constraint kx_core_comment_exact_author check ((autor_social_id is null) <> (autor_account_id is null)) not valid;
  end if;
end $$;
alter table public.kombax_social_comentarios validate constraint kx_core_comment_exact_author;
create index if not exists kx_core_account_comments_created on public.kombax_social_comentarios(autor_account_id,creado_en desc) where autor_account_id is not null;
-- Public API has no raw table access. Author account UUID must never be returned.
alter table public.kombax_social_comentarios enable row level security;
revoke all on public.kombax_social_comentarios from public,anon,authenticated;

create table if not exists private.kx_core_account_comment_blocks(
  blocker uuid not null references public.perfiles(id) on delete cascade,
  blocked uuid not null references public.perfiles(id) on delete cascade,
  block_id uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  primary key(blocker,blocked),check(blocker<>blocked)
);
alter table private.kx_core_account_comment_blocks enable row level security;
revoke all on private.kx_core_account_comment_blocks from public,anon,authenticated;

create table if not exists private.kx_core_neutral_comment_restrictions(
  account_id uuid primary key references public.perfiles(id) on delete cascade,
  suspended boolean not null default true,
  review_report_id uuid not null,
  reason text not null check(char_length(btrim(reason)) between 3 and 1000),
  reviewed_by uuid references public.perfiles(id) on delete set null,
  reviewed_at timestamptz not null default now()
);
alter table private.kx_core_neutral_comment_restrictions enable row level security;
revoke all on private.kx_core_neutral_comment_restrictions from public,anon,authenticated;

create or replace function private.kx_core_neutral_comment_eligible()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null
   and exists(select 1 from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null and u.deleted_at is null and (u.banned_until is null or u.banned_until<now()))
   and exists(select 1 from public.kombax_account_private_r117 d where d.perfil_id=auth.uid() and d.fecha_nacimiento<=current_date-interval '18 years')
   and not exists(select 1 from public.kombax_solicitudes_eliminacion d where d.perfil_id=auth.uid() and d.alcance='account' and d.completado_en is not null)
   and not exists(select 1 from private.kx_core_neutral_comment_restrictions r where r.account_id=auth.uid() and r.suspended)
   and not exists(select 1 from public.perfiles_kombax_directos p where p.perfil_id=auth.uid() and (p.estado='suspendido' or p.moderacion_estado in ('limitado','suspendido')))
   and not exists(select 1 from public.identidades_sociales i where i.perfil_id=auth.uid() and i.estado='suspendida')
   and coalesce((public.app_kombax_platform_legal_status_v129()->>'required')::boolean,true)=false;
$$;
revoke all on function private.kx_core_neutral_comment_eligible() from public,anon,authenticated;

create or replace function public.app_kx_core_neutral_comment_eligible()
returns boolean language sql stable security definer set search_path='' as $$
 select private.kx_core_neutral_comment_eligible();
$$;
revoke all on function public.app_kx_core_neutral_comment_eligible() from public,anon;
grant execute on function public.app_kx_core_neutral_comment_eligible() to authenticated;

create or replace function public.app_kx_core_neutral_comment_create(p_post_id uuid,p_text text,p_parent_id uuid,p_request_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid(); existing public.app_mutation_requests; post public.kombax_social_publicaciones;
  parent public.kombax_social_comentarios; comment_id uuid; v_result jsonb;
  message text:=btrim(coalesce(p_text,''));
begin
  if not private.kx_core_neutral_comment_eligible() then raise exception 'KOMBAX_ACCOUNT_COMMENT_NOT_ALLOWED';end if;
  if p_request_id is null then raise exception 'MUTATION_REQUEST_ID_REQUIRED';end if;
  if char_length(message)<1 or char_length(message)>800 then raise exception 'KOMBAX_COMMENT_TEXT_INVALID';end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  -- Serialize against Auth disable/delete and moderator restrictions; revalidate after waiting.
  perform 1 from auth.users u where u.id=uid for share;
  if not found or not private.kx_core_neutral_comment_eligible() then raise exception 'KOMBAX_ACCOUNT_COMMENT_NOT_ALLOWED';end if;
  select * into existing from public.app_mutation_requests where request_id=p_request_id;
  if existing.request_id is not null then
    if existing.user_id<>uid or existing.operation<>'core.account.comment' or existing.result is null then raise exception 'MUTATION_REQUEST_ID_REUSED';end if;
    return existing.result;
  end if;
  select * into post from public.kombax_social_publicaciones where id=p_post_id and estado='activa' for update;
  if post.id is null or post.audiencia is distinct from 'publica' or post.comentarios_estado is distinct from 'open' or not coalesce(public.app_kombax_social_puede_ver_publicacion_v083(p_post_id),false) then raise exception 'KOMBAX_COMMENTS_CLOSED_OR_RESTRICTED';end if;
  if exists(select 1 from public.kombax_social_bloqueos b where b.bloqueador_perfil_id=uid and b.bloqueado_social_id=post.autor_perfil_id) then raise exception 'KOMBAX_COMMENT_BLOCKED';end if;
  if p_parent_id is not null then
    select * into parent from public.kombax_social_comentarios where id=p_parent_id and estado='active' and publicacion_id=p_post_id and parent_id is null for share;
    if parent.id is null then raise exception 'KOMBAX_COMMENT_PARENT_NOT_AVAILABLE';end if;
    if parent.autor_account_id is not null and exists(select 1 from private.kx_core_account_comment_blocks b where (b.blocker=uid and b.blocked=parent.autor_account_id) or (b.blocker=parent.autor_account_id and b.blocked=uid)) then raise exception 'KOMBAX_COMMENT_BLOCKED';end if;
    if parent.autor_social_id is not null and not exists(select 1 from public.kombax_social_perfiles sp where sp.id=parent.autor_social_id and sp.visible and sp.estado='activo' and not exists(select 1 from public.kombax_social_bloqueos b where b.bloqueador_perfil_id=uid and b.bloqueado_social_id=sp.id)) then raise exception 'KOMBAX_COMMENT_PARENT_NOT_AVAILABLE';end if;
  end if;
  if (select count(*) from public.kombax_social_comentarios c where c.autor_account_id=uid and c.creado_en>now()-interval '10 minutes')>=20 then raise exception 'KOMBAX_ACCOUNT_COMMENT_RATE_LIMIT';end if;
  insert into public.app_mutation_requests(request_id,user_id,operation) values(p_request_id,uid,'core.account.comment');
  insert into public.kombax_social_comentarios(publicacion_id,autor_account_id,parent_id,texto) values(p_post_id,uid,p_parent_id,message) returning id into comment_id;
  insert into public.kombax_actor_audit(actor_perfil_id,accion,objeto_tipo,objeto_id,detalle) values(uid,'social.account.comment','social_comment',comment_id,jsonb_build_object('post_id',p_post_id));
  v_result:=jsonb_build_object('id',comment_id,'estado','active');
  update public.app_mutation_requests set result=v_result,completed_at=now() where request_id=p_request_id and user_id=uid;
  return v_result;
end $$;
revoke all on function public.app_kx_core_neutral_comment_create(uuid,text,uuid,uuid) from public,anon;
grant execute on function public.app_kx_core_neutral_comment_create(uuid,text,uuid,uuid) to authenticated;

create or replace function public.app_kx_core_neutral_comment_remove(p_comment_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); removed_id uuid;
begin
  if uid is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.kombax_social_comentarios set estado='removed',actualizado_en=now() where id=p_comment_id and autor_account_id=uid returning id into removed_id;
  if removed_id is null then raise exception 'KOMBAX_COMMENT_DELETE_FORBIDDEN';end if;
  insert into public.kombax_actor_audit(actor_perfil_id,accion,objeto_tipo,objeto_id,detalle) values(uid,'social.account.comment.remove','social_comment',removed_id,'{}'::jsonb);
  return jsonb_build_object('id',removed_id,'estado','removed');
end $$;
revoke all on function public.app_kx_core_neutral_comment_remove(uuid) from public,anon;
grant execute on function public.app_kx_core_neutral_comment_remove(uuid) to authenticated;

-- Block a neutral author by a comment accessible to the viewer. No user UUID
-- is returned to the viewer. Unblock also accepts a prior comment ID.
create or replace function public.app_kx_core_neutral_comment_block(p_comment_id uuid,p_block boolean)
returns boolean language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); target uuid; post uuid; comment_state text;
begin
  if uid is null then raise exception 'AUTH_REQUIRED';end if;
  if p_block is null then raise exception 'KOMBAX_COMMENT_BLOCK_FORBIDDEN';end if;
  select c.autor_account_id,c.publicacion_id,c.estado into target,post,comment_state from public.kombax_social_comentarios c where c.id=p_comment_id;
  if target is null or target=uid then raise exception 'KOMBAX_COMMENT_BLOCK_FORBIDDEN';end if;
  if p_block is true then
    if comment_state is distinct from 'active' or not coalesce(public.app_kombax_social_puede_ver_publicacion_v083(post),false) then raise exception 'KOMBAX_COMMENT_BLOCK_FORBIDDEN';end if;
    insert into private.kx_core_account_comment_blocks(blocker,blocked) values(uid,target) on conflict do nothing;
  else
    delete from private.kx_core_account_comment_blocks where blocker=uid and blocked=target;
  end if;
  return true;
end $$;
revoke all on function public.app_kx_core_neutral_comment_block(uuid,boolean) from public,anon;
grant execute on function public.app_kx_core_neutral_comment_block(uuid,boolean) to authenticated;

-- Manage only the viewer's anonymous blocks, using an opaque block handle.
create or replace function public.app_kx_core_neutral_comment_blocks()
returns table(block_id uuid,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select b.block_id,b.created_at from private.kx_core_account_comment_blocks b where b.blocker=auth.uid() order by b.created_at desc,b.block_id;
$$;
revoke all on function public.app_kx_core_neutral_comment_blocks() from public,anon;
grant execute on function public.app_kx_core_neutral_comment_blocks() to authenticated;
create or replace function public.app_kx_core_neutral_comment_unblock(p_block_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED';end if;
  delete from private.kx_core_account_comment_blocks b where b.block_id=p_block_id and b.blocker=auth.uid();
  return found;
end $$;
revoke all on function public.app_kx_core_neutral_comment_unblock(uuid) from public,anon;
grant execute on function public.app_kx_core_neutral_comment_unblock(uuid) to authenticated;

-- Moderators may restrict the account's neutral-comment ability from a real
-- report, not via a client-supplied account ID. No broader privileges or data leak.
create or replace function public.app_kx_core_neutral_comment_review_status(p_report_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare target uuid; suspended boolean;
begin
  if not public.app_kombax_es_moderador_v041() then raise exception 'KOMBAX_MODERATOR_REQUIRED';end if;
  select c.autor_account_id into target from public.kombax_social_reportes r join public.kombax_social_comentarios c on c.id=r.objetivo_id where r.id=p_report_id and r.objetivo_tipo='comentario';
  if target is null then return jsonb_build_object('eligible',false);end if;
  select r.suspended into suspended from private.kx_core_neutral_comment_restrictions r where r.account_id=target;
  return jsonb_build_object('eligible',true,'suspended',coalesce(suspended,false));
end $$;
revoke all on function public.app_kx_core_neutral_comment_review_status(uuid) from public,anon;
grant execute on function public.app_kx_core_neutral_comment_review_status(uuid) to authenticated;

create or replace function public.app_kx_core_neutral_comment_review(p_report_id uuid,p_suspend boolean,p_reason text)
returns boolean language plpgsql security definer set search_path='' as $$
declare target uuid; actor uuid:=auth.uid(); v_reason text:=btrim(coalesce(p_reason,''));
begin
  if actor is null or not public.app_kombax_es_moderador_v041() then raise exception 'KOMBAX_MODERATOR_REQUIRED';end if;
  if p_suspend is null or char_length(v_reason) not between 3 and 1000 then raise exception 'KOMBAX_MODERATION_REASON_REQUIRED';end if;
  select c.autor_account_id into target from public.kombax_social_reportes r join public.kombax_social_comentarios c on c.id=r.objetivo_id where r.id=p_report_id and r.objetivo_tipo='comentario';
  if target is null or target=actor then raise exception 'KOMBAX_ACCOUNT_COMMENT_REVIEW_FORBIDDEN';end if;
  perform pg_advisory_xact_lock(hashtextextended(target::text,0));
  insert into private.kx_core_neutral_comment_restrictions(account_id,suspended,review_report_id,reason,reviewed_by)
  values(target,p_suspend,p_report_id,v_reason,actor) on conflict(account_id) do update set suspended=excluded.suspended,review_report_id=excluded.review_report_id,reason=excluded.reason,reviewed_by=excluded.reviewed_by,reviewed_at=now();
  insert into public.kombax_actor_audit(actor_perfil_id,accion,objeto_tipo,objeto_id,detalle) values(actor,'social.account.comment.review','social_report',p_report_id,jsonb_build_object('suspended',p_suspend,'reason',v_reason));
  return true;
end $$;
revoke all on function public.app_kx_core_neutral_comment_review(uuid,boolean,text) from public,anon;
grant execute on function public.app_kx_core_neutral_comment_review(uuid,boolean,text) to authenticated;

-- The historical profile-author RPC still inserts into the same table.
-- An account block must also be respected when replying as an existing profile.
create or replace function private.kx_core_comment_parent_block_guard()
returns trigger language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); target uuid;
begin
  if uid is null or new.parent_id is null then return new; end if;
  select c.autor_account_id into target from public.kombax_social_comentarios c where c.id=new.parent_id;
  if target is not null and exists(select 1 from private.kx_core_account_comment_blocks b where (b.blocker=uid and b.blocked=target) or (b.blocker=target and b.blocked=uid)) then raise exception 'KOMBAX_COMMENT_BLOCKED';end if;
  return new;
end $$;
revoke all on function private.kx_core_comment_parent_block_guard() from public,anon,authenticated;
drop trigger if exists kx_core_comment_parent_block_guard on public.kombax_social_comentarios;
create trigger kx_core_comment_parent_block_guard before insert on public.kombax_social_comentarios for each row execute function private.kx_core_comment_parent_block_guard();

-- Preserve the existing V083 wrapper/signature and legacy Social author fields.
-- Only neutral account rows receive a label without any personal profile link.
create or replace function public.app_kombax_social_comentarios_v053(p_publicacion_id uuid,p_limit integer default 100)
returns table(id uuid,parent_id uuid,texto text,estado text,creado_en timestamptz,autor_id uuid,autor_nombre text,autor_slug text,autor_avatar_url text,autor_avatar_path text,autor_verificado boolean,propio boolean)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.app_kombax_social_read_access_r117() then raise exception 'AUTH_REQUIRED';end if;
  if not public.app_kombax_social_puede_ver_publicacion_v083(p_publicacion_id) then raise exception 'KOMBAX_POST_AUDIENCE_FORBIDDEN';end if;
  return query select c.id,c.parent_id,c.texto,c.estado,c.creado_en,sp.id,
    case when c.autor_account_id is not null then 'Espectador KOMBAX'::text else sp.nombre_publico end,
    sp.slug,case when sp.id is not null then public.app_kombax_social_avatar_url_v063(sp.id) end,
    case when sp.id is not null then public.app_kombax_social_avatar_path_v058(sp.id) end,
    coalesce(sp.verificado,false),case when c.autor_account_id is not null then c.autor_account_id=auth.uid() else public.app_kombax_social_puede_actuar_v051(sp.id) end
  from public.kombax_social_comentarios c left join public.kombax_social_perfiles sp on sp.id=c.autor_social_id
  where c.publicacion_id=p_publicacion_id and c.estado='active'
    and (
      (sp.id is not null and sp.estado='activo' and sp.visible and not exists(select 1 from public.kombax_social_bloqueos b where b.bloqueador_perfil_id=auth.uid() and b.bloqueado_social_id=sp.id))
      or
      (c.autor_account_id is not null and exists(select 1 from auth.users u where u.id=c.autor_account_id and u.deleted_at is null)
        and not exists(select 1 from private.kx_core_account_comment_blocks b where (b.blocker=auth.uid() and b.blocked=c.autor_account_id) or (b.blocker=c.autor_account_id and b.blocked=auth.uid())))
    )
  order by coalesce(c.parent_id,c.id),case when c.parent_id is null then 0 else 1 end,c.creado_en,c.id limit least(greatest(coalesce(p_limit,100),1),200);
end $$;
-- V053 is historical; only the V083 audience-checking public wrapper is granted.
revoke all on function public.app_kombax_social_comentarios_v053(uuid,integer) from public,anon,authenticated;

-- The existing deletion workflow anonymizes the account instead of necessarily
-- deleting its profile row. Remove its neutral comments on verified completion.
create or replace function private.kx_core_neutral_comment_account_deleted()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.alcance='account' and new.completado_en is not null and old.completado_en is null then
    perform pg_advisory_xact_lock(hashtextextended(new.perfil_id::text,0));
    -- Preserve legitimate replies of others before the FK's ON DELETE CASCADE.
    update public.kombax_social_comentarios c set parent_id=null where c.parent_id in (select p.id from public.kombax_social_comentarios p where p.autor_account_id=new.perfil_id) and c.autor_account_id is distinct from new.perfil_id;
    delete from public.kombax_social_comentarios where autor_account_id=new.perfil_id;
    delete from private.kx_core_account_comment_blocks where blocker=new.perfil_id or blocked=new.perfil_id;
    delete from private.kx_core_neutral_comment_restrictions where account_id=new.perfil_id;
  end if;
  return new;
end $$;
revoke all on function private.kx_core_neutral_comment_account_deleted() from public,anon,authenticated;
drop trigger if exists kx_core_neutral_comment_account_deleted on public.kombax_solicitudes_eliminacion;
create trigger kx_core_neutral_comment_account_deleted after update of completado_en on public.kombax_solicitudes_eliminacion for each row execute function private.kx_core_neutral_comment_account_deleted();
notify pgrst,'reload schema';
commit;
