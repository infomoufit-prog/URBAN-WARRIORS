-- Additive, independent digital and physical lifecycle. Never delete existing history/licenses.
begin;
alter table public.kx_sport_athletes_r280 add column if not exists withdrawn_at timestamptz;
create or replace function public.kx_sport_withdraw_guard_v1() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.withdrawn_at is not null and (new.visible or new.social_opt_in or new.show_age or new.show_history or new.allow_opponent_link) then
  raise exception 'SPORT_CARD_WITHDRAWN';
 end if;
 if tg_op='UPDATE' and old.withdrawn_at is not null and new.withdrawn_at is null and (new.visible or new.social_opt_in or new.show_age or new.show_history or new.allow_opponent_link) then
  raise exception 'SPORT_CARD_RESTORE_PRIVATE';
 end if;
 return new;
end $$;
revoke all on function public.kx_sport_withdraw_guard_v1() from public,anon,authenticated;
drop trigger if exists kx_sport_withdraw_guard_v1 on public.kx_sport_athletes_r280;
create trigger kx_sport_withdraw_guard_v1 before insert or update on public.kx_sport_athletes_r280 for each row execute function public.kx_sport_withdraw_guard_v1();
create or replace function public.kx_sport_digital_lifecycle_v1(p_competitor uuid,p_athlete uuid,p_action text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); a public.kx_sport_athletes_r280%rowtype;
begin
 if u is null or p_action is null or p_action not in ('withdraw','restore') then raise exception 'NOT_AUTHORIZED'; end if;
 perform 1 from auth.users where id=u and deleted_at is null and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'NOT_AUTHORIZED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_competitor::text,701));
 perform 1 from public.perfiles_kombax_directos where id=p_competitor and perfil_id=u and tipo='competidor' for share;
 if not found then raise exception 'NOT_AUTHORIZED'; end if;
 select * into a from public.kx_sport_athletes_r280 where account_id=u and competitor_id=p_competitor and id=p_athlete for update;
 if not found then raise exception 'NOT_AUTHORIZED'; end if;
 if p_action='restore' and not exists(select 1 from public.perfiles_kombax_directos where id=p_competitor and estado='activo' and moderacion_estado='normal') then raise exception 'NOT_AUTHORIZED'; end if;
 if p_action='withdraw' then
  -- Same advisory lock namespace as independent public-directory self-publish.
  perform kx_directory.self_withdraw_v1(p_competitor);
  if a.withdrawn_at is null then
   update public.kx_sport_athletes_r280 set withdrawn_at=clock_timestamp(),updated_at=clock_timestamp(),visible=false,social_opt_in=false,show_age=false,show_history=false,allow_opponent_link=false where id=a.id returning * into a;
   insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(u,a.id,'athlete.withdraw');
  end if;
 elsif a.withdrawn_at is not null then
  update public.kx_sport_athletes_r280 set withdrawn_at=null,updated_at=clock_timestamp(),visible=false,social_opt_in=false,show_age=false,show_history=false,allow_opponent_link=false where id=a.id returning * into a;
  insert into public.kx_sport_audit_r280(actor,athlete_id,operation) values(u,a.id,'athlete.restore_private');
 end if;
 return jsonb_build_object('id',a.id,'withdrawn',a.withdrawn_at is not null);
end $$;
revoke all on function public.kx_sport_digital_lifecycle_v1(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.kx_sport_digital_lifecycle_v1(uuid,uuid,text) to authenticated;
create or replace function kx_sport_id_private.self_revoke(p_card uuid,p_expected_updated_at timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); c kx_sport_id_private.cards%rowtype;
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,0));
 perform 1 from auth.users where id=u and deleted_at is null and coalesce(banned_until,'-infinity')<=now() for share;
 if not found then raise exception 'AUTH_REQUIRED'; end if;
 select * into c from kx_sport_id_private.cards where account_id=u and id=p_card for update;
 if not found or c.updated_at is distinct from p_expected_updated_at then raise exception 'SPORT_ID_UNAVAILABLE'; end if;
 if c.state='active' then
  update kx_sport_id_private.cards set state='revoked',share_name=false,show_badge=false,token=gen_random_uuid(),updated_at=clock_timestamp() where id=c.id returning * into c;
  insert into kx_sport_id_private.reviews(card_id,decision,reason,reviewed_by) values(c.id,'revoke','holder self-revocation',u);
 end if;
 return jsonb_build_object('id',c.id,'state',c.state,'tier',c.tier,'updated_at',c.updated_at);
end $$;
create or replace function public.kx_sport_id_self_revoke_v1(p_card uuid,p_expected_updated_at timestamptz) returns jsonb language sql security invoker set search_path='' as $$select kx_sport_id_private.self_revoke(p_card,p_expected_updated_at)$$;
revoke all on function kx_sport_id_private.self_revoke(uuid,timestamptz),public.kx_sport_id_self_revoke_v1(uuid,timestamptz) from public,anon,authenticated;
grant execute on function kx_sport_id_private.self_revoke(uuid,timestamptz),public.kx_sport_id_self_revoke_v1(uuid,timestamptz) to authenticated;
commit;
