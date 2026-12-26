-- =============================================================================
-- ELITE PERFORMANCE — private storage for progress photos
--
-- Objects live at  progress-photos/{auth.uid()}/{uuid}.{ext}
-- The bucket is private: photos are only ever served through short-lived
-- signed URLs created by the owner. Policies restrict every operation to the
-- caller's own top-level folder.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'progress-photos',
  'progress-photos',
  false,
  5242880, -- 5 MB
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists progress_photos_select_own on storage.objects;
drop policy if exists progress_photos_insert_own on storage.objects;
drop policy if exists progress_photos_update_own on storage.objects;
drop policy if exists progress_photos_delete_own on storage.objects;

create policy progress_photos_select_own on storage.objects
  for select to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy progress_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy progress_photos_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy progress_photos_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Rollback: supabase/rollbacks/20261226000002_storage.down.sql (not applied by `supabase db push`).
