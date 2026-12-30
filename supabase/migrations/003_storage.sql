-- =========================================================================
-- SIDEQUEST Migration 003: Private Storage Bucket for Drawings
-- Used by Quest 4 (Lost in Transmission) to store compressed sketches safely.
-- =========================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'sidequest-drawings',
  'sidequest-drawings',
  false,
  524288, -- 512 KB cap per drawing
  array['image/jpeg', 'image/webp', 'image/png']
)
on conflict (id) do nothing;

-- Authenticated players can upload drawings strictly into their own UID folder
create policy "drawings_upload_own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'sidequest-drawings'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Only host admins or the uploading player can read drawings directly
create policy "drawings_read_admin_or_owner" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'sidequest-drawings'
    and (
      public.is_app_admin()
      or (storage.foldername(name))[1] = auth.uid()::text
    )
  );
