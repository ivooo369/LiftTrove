-- Migration 0055: Public read-only Storage bucket for LiftTrove branding assets (email logo, etc.)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'brand',
  'brand',
  true,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public brand read access" on storage.objects;
create policy "Public brand read access"
  on storage.objects for select
  to public
  using (bucket_id = 'brand');
