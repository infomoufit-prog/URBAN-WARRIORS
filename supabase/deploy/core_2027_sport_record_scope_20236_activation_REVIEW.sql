-- Separate release-owner activation only after validated migration and frontend handoff.
begin;
do $$begin
 if to_regprocedure('public.kx_sport_record_read_20236(uuid,text,uuid,uuid)') is null or to_regprocedure('public.kx_sport_record_write_20236(uuid,text,uuid,uuid,bigint,text,jsonb)') is null then raise exception 'SPORT_RECORD_CAPABILITY_REQUIRED';end if;
end$$;
update kx_sport_record_private.config set enabled=true where singleton and not enabled;
commit;
