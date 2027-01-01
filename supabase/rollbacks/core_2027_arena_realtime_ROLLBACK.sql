-- Execute only against the reviewed foundation. Remove publication membership BEFORE DROP.
begin;
update kx_arena_realtime_private.gate set enabled=false where singleton;
do $f$begin if exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='kx_arena_refresh_signal') then alter publication supabase_realtime drop table public.kx_arena_refresh_signal;end if;end$f$;
drop trigger kx_arena_public_fight_refresh on public.kombax_evento_combates_publicos;
drop trigger kx_arena_club_fight_refresh on public.evento_combates;
drop table public.kx_arena_refresh_signal;
drop function kx_arena_realtime_private.fight_changed();
drop function kx_arena_realtime_private.bump(text);
drop function kx_arena_realtime_private.can_read(text);
drop table kx_arena_realtime_private.gate;
drop schema kx_arena_realtime_private;
commit;
