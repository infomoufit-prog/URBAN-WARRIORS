-- Fail closed for new upload and public reads. Withdrawal remains available.
begin;
update kx_directory.web_portrait_gate_v1 set enabled=false where singleton;
commit;
