-- Non-destructive rollback: separate event activation only; preserve all audit history.
begin;
update kx_arena_portrait_private.activation set enabled=false where enabled;
revoke execute on function public.kx_arena_portraits_read_next(uuid,uuid,uuid[],jsonb) from authenticated;
-- Holder status and withdrawal remain possible; authorization cannot succeed off.
commit;
