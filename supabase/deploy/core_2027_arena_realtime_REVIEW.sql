-- REVIEW ONLY. No publication membership or enablement by this migration.
begin;
create schema kx_arena_realtime_private;
revoke all on schema kx_arena_realtime_private from public,anon,authenticated;
create table kx_arena_realtime_private.gate(singleton boolean primary key check(singleton),enabled boolean not null default false);
insert into kx_arena_realtime_private.gate values(true,false);
revoke all on kx_arena_realtime_private.gate from public,anon,authenticated;
create table public.kx_arena_refresh_signal(scope text primary key check(scope ~ '^(public|club):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),revision uuid not null);
alter table public.kx_arena_refresh_signal enable row level security;
revoke all on public.kx_arena_refresh_signal from public,anon,authenticated;
grant select on public.kx_arena_refresh_signal to anon,authenticated;
create function kx_arena_realtime_private.can_read(p_scope text) returns boolean language plpgsql stable security definer set search_path='' as $f$
declare v_id uuid;
begin
 if p_scope is null or p_scope !~ '^(public|club):[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not exists(select 1 from kx_arena_realtime_private.gate where singleton and enabled) then return false;end if;
 v_id:=split_part(p_scope,':',2)::uuid;
 if auth.uid() is not null and not kx_event_publication_private.session_live() then return false;end if;
 if left(p_scope,7)='public:' then
  return exists(select 1 from public.kombax_eventos_publicos e left join public.kombax_event_visibility_v236 v on v.event_id=e.id where e.id=v_id and e.visibilidad='publico' and coalesce(v.mode,'public')='public' and e.estado in ('publicado','inscripciones_abiertas','inscripciones_cerradas','proximo','en_curso','finalizado') and kx_event_publication_private.discoverable(e.id) and public.app_kombax_event_can_view_v236(e.id));
 end if;
 -- Only actual active membership, no support-mode impersonation or club parameter from client.
 return auth.uid() is not null and exists(select 1 from public.eventos_competicion e join public.miembros_club m on m.club_id=e.club_id and m.perfil_id=auth.uid() and m.activo where e.id=v_id and e.ciclo_estado='activo' and (e.estado<>'borrador' or (public.app_puede_gestionar_eventos_v033(e.club_id) and (m.rol in ('direccion','secretaria','monitor') or coalesce(m.coordinacion,false)))));
end$f$;
revoke all on function kx_arena_realtime_private.can_read(text) from public,anon,authenticated;
grant execute on function kx_arena_realtime_private.can_read(text) to anon,authenticated;
create policy kx_arena_signal_read on public.kx_arena_refresh_signal for select to anon,authenticated using(kx_arena_realtime_private.can_read(scope));
create function kx_arena_realtime_private.bump(p_scope text) returns void language plpgsql security definer set search_path='' as $f$
declare active boolean;
begin
 select enabled into active from kx_arena_realtime_private.gate where singleton for share;
 if active is not true then return;end if;
 insert into public.kx_arena_refresh_signal(scope,revision) values(p_scope,gen_random_uuid()) on conflict(scope) do update set revision=excluded.revision;
end$f$;
revoke all on function kx_arena_realtime_private.bump(text) from public,anon,authenticated;
create function kx_arena_realtime_private.fight_changed() returns trigger language plpgsql security definer set search_path='' as $f$
declare prefix text;old_visible boolean:=false;new_visible boolean:=false;old_id uuid;new_id uuid;
begin
 if tg_table_name='kombax_evento_combates_publicos' then
  prefix:='public:';
  if tg_op<>'INSERT' then old_visible:=old.visible_publico is true;old_id:=old.evento_id;end if;
  if tg_op<>'DELETE' then new_visible:=new.visible_publico is true;new_id:=new.evento_id;end if;
  if tg_op='UPDATE' and row(old.evento_id,old.visible_publico,old.estado,old.orden,old.tatami_ring,old.participante_a_id,old.participante_b_id,old.disciplina,old.categoria,old.peso_texto,case when old.resultado_estado='oficial' then 'oficial' else null end,case when old.resultado_estado='oficial' then old.resultado end,case when old.resultado_estado='oficial' then old.metodo_resultado end,case when old.resultado_estado='oficial' then old.ganador_participante_id end) is not distinct from row(new.evento_id,new.visible_publico,new.estado,new.orden,new.tatami_ring,new.participante_a_id,new.participante_b_id,new.disciplina,new.categoria,new.peso_texto,case when new.resultado_estado='oficial' then 'oficial' else null end,case when new.resultado_estado='oficial' then new.resultado end,case when new.resultado_estado='oficial' then new.metodo_resultado end,case when new.resultado_estado='oficial' then new.ganador_participante_id end) then return null;end if;
 elsif tg_table_name='evento_combates' then
  prefix:='club:';
  if tg_op<>'INSERT' then old_visible:=true;old_id:=old.evento_id;end if;
  if tg_op<>'DELETE' then new_visible:=true;new_id:=new.evento_id;end if;
  if tg_op='UPDATE' and row(old.evento_id,old.estado,old.orden,old.tatami_ring,old.participante_a_id,old.participante_b_id,old.disciplina_texto,old.categoria_texto,old.resultado,old.ganador_participante_id) is not distinct from row(new.evento_id,new.estado,new.orden,new.tatami_ring,new.participante_a_id,new.participante_b_id,new.disciplina_texto,new.categoria_texto,new.resultado,new.ganador_participante_id) then return null;end if;
 else return null;end if;
 -- Updating/reassigning a bout cannot leave either affected event stale.
 -- Do not publish DELETE on the signal itself: RLS cannot protect realtime deletes.
 if old_visible and old_id is not null then perform kx_arena_realtime_private.bump(prefix||old_id::text);end if;
 if new_visible and new_id is not null and (not old_visible or old_id is distinct from new_id) then perform kx_arena_realtime_private.bump(prefix||new_id::text);end if;
 return null;
end$f$;
revoke all on function kx_arena_realtime_private.fight_changed() from public,anon,authenticated;
create trigger kx_arena_public_fight_refresh after insert or update or delete on public.kombax_evento_combates_publicos for each row execute function kx_arena_realtime_private.fight_changed();
create trigger kx_arena_club_fight_refresh after insert or update or delete on public.evento_combates for each row execute function kx_arena_realtime_private.fight_changed();
commit;
