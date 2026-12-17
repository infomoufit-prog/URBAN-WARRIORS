-- Pilot: deny creation and verification of federation licences to app identities.
-- Competitors retain their own self-managed card and public examples remain fixtures.
begin;
revoke execute on function public.kx_sport_import_r280(uuid,uuid,text,text,text,text,text,date,date)
  from public, anon, authenticated;
revoke execute on function public.kx_sport_review_license_r280(uuid,uuid,text)
  from public, anon, authenticated;
revoke insert, update, delete, truncate on table public.kx_sport_licenses_r280
  from public, anon, authenticated;
commit;