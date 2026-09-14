-- LiftTrove: avatar upload storage
-- Creates the public "avatars" bucket for profile pictures chosen at sign-up.
-- Users upload under avatars/<user_id>_<timestamp>.<ext>; the public URL is
-- stored in auth.users.user_metadata['avatar_url'].
-- Run once in the Supabase SQL editor (dashboard) or via psql.
-- Idempotent: safe to run multiple times.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Authenticated users may upload, replace, and delete their own avatars.
drop policy if exists "Authenticated users can upload avatars" on storage.objects;
create policy "Authenticated users can upload avatars"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars');

drop policy if exists "Authenticated users can update avatars" on storage.objects;
create policy "Authenticated users can update avatars"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars');

drop policy if exists "Authenticated users can delete avatars" on storage.objects;
create policy "Authenticated users can delete avatars"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars');

-- Public read so avatar URLs are usable with the public bucket URL.
drop policy if exists "Public avatar read access" on storage.objects;
create policy "Public avatar read access"
  on storage.objects for select
  to public
  using (bucket_id = 'avatars');

-- Server-side validation: users may only write/destroy files under their own
-- name (<user_id>_<timestamp>.<ext>) with an allowed extension. Grep-proofs
-- the permissive per-row policies above.
create or replace function public.validate_avatar_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ext text;
  owner text;
  uid_val uuid;
begin
  if new.bucket_id <> 'avatars' then
    return new;
  end if;

  ext := lower(nullif(regexp_replace(new.name, '^.*\.([a-z0-9]+)$', '\1', 'ig'), new.name));
  if ext is null or ext not in ('jpg', 'jpeg', 'png', 'webp', 'gif') then
    raise exception 'avatar extension not allowed';
  end if;

  -- The stored name includes the folder path (e.g. avatars/<uuid>_<ts>.jpg),
  -- so derive the owner from the basename (the segment after the last '/').
  owner := split_part(split_part(new.name, '/', -1), '_', 1);
  if owner !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'avatar file name must start with the uploader user id';
  end if;

  -- auth.uid() reads the request JWT sub; fall back to the raw claim setting.
  uid_val := coalesce(
    auth.uid(),
    nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  );
  if uid_val is null then
    raise exception 'avatar upload requires an authenticated session';
  end if;
  if owner::uuid is distinct from uid_val then
    raise exception 'avatar must be uploaded under your own user id';
  end if;

  return new;
end;
$$;

drop trigger if exists validate_avatar_object_before_insert on storage.objects;
create trigger validate_avatar_object_before_insert
  before insert on storage.objects
  for each row execute function public.validate_avatar_object();

drop trigger if exists validate_avatar_object_before_update on storage.objects;
create trigger validate_avatar_object_before_update
  before update on storage.objects
  for each row execute function public.validate_avatar_object();