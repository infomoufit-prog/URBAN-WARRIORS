-- R330: private, empty storage for club group images. Review before apply.
-- This does not deploy an RPC, grant access, or enable any club, UI, or function.
-- Do not apply a legacy all-migrations bundle to the hosted database.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '20s';
do $preflight$
begin
  if not exists (
    select 1 from pg_catalog.pg_class
    where oid = 'storage.objects'::regclass
      and relrowsecurity
  ) then raise exception 'STORAGE_RLS_REQUIRED'; end if;
end
$preflight$;

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('kx-group-images-r313', 'kx-group-images-r313', false, 2097152, array['image/webp'])
on conflict (id) do nothing;

do $guard$
declare
  bucket_cfg storage.buckets%rowtype;
  rule pg_catalog.pg_policy%rowtype;
  roles oid[];
  expected text := regexp_replace('(bucket_id <> ''kx-group-images-r313''::text)', '[[:space:]()]', '', 'g');
begin
  select * into bucket_cfg from storage.buckets where id = 'kx-group-images-r313';
  if not found or bucket_cfg.name is distinct from 'kx-group-images-r313'
     or bucket_cfg.public is distinct from false
     or bucket_cfg.file_size_limit is distinct from 2097152
     or bucket_cfg.allowed_mime_types is distinct from array['image/webp'] then
    raise exception 'KX_GROUP_IMAGE_BUCKET_CONFIGURATION_MISMATCH';
  end if;
  select array_agg(oid order by oid) into roles from pg_catalog.pg_roles
  where rolname in ('anon', 'authenticated');
  if coalesce(cardinality(roles), 0) <> 2 then raise exception 'KX_GROUP_IMAGE_ROLES_MISSING'; end if;
  if not exists(select 1 from pg_catalog.pg_policy where polrelid = 'storage.objects'::regclass
                and polname = 'kx_group_images_r313_no_client') then
    create policy kx_group_images_r313_no_client on storage.objects
      as restrictive for all to anon, authenticated
      using (bucket_id <> 'kx-group-images-r313')
      with check (bucket_id <> 'kx-group-images-r313');
  end if;
  select * into strict rule from pg_catalog.pg_policy
  where polrelid = 'storage.objects'::regclass and polname = 'kx_group_images_r313_no_client';
  if rule.polpermissive or rule.polcmd <> '*'
     or (select array_agg(role_id order by role_id) from unnest(rule.polroles) role_id) is distinct from roles
     or regexp_replace(pg_catalog.pg_get_expr(rule.polqual, rule.polrelid), '[[:space:]()]', '', 'g') is distinct from expected
     or regexp_replace(pg_catalog.pg_get_expr(rule.polwithcheck, rule.polrelid), '[[:space:]()]', '', 'g') is distinct from expected then
    raise exception 'KX_GROUP_IMAGE_POLICY_CONFIGURATION_MISMATCH';
  end if;
end
$guard$;
commit;

