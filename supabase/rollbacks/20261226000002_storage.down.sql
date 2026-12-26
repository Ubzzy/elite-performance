-- Rollback for 20261226000002_storage.sql
--
-- Removes the storage policies and the private progress-photos bucket.
-- On Supabase, SQL can't delete files in storage.objects: empty the bucket
-- through the dashboard or the Storage API first, or the bucket delete fails.

drop policy if exists progress_photos_select_own on storage.objects;
drop policy if exists progress_photos_insert_own on storage.objects;
drop policy if exists progress_photos_update_own on storage.objects;
drop policy if exists progress_photos_delete_own on storage.objects;

delete from storage.buckets where id = 'progress-photos';
