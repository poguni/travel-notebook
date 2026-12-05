-- 여행 수첩 사진 저장소 (PRD 10장, 구현 계획 5.4)
-- 비공개 버킷 tn-photos. 경로는 {user_id}/{trip_id}/{파일 이름}이며, 본인 폴더에만 접근합니다.
-- 사진은 브라우저에서 WebP로 줄여 올리므로 WebP만, 장당 2MB까지 받습니다.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tn-photos', 'tn-photos', false, 2097152, array['image/webp']);

create policy tn_photos_select_own on storage.objects for select to authenticated
  using (bucket_id = 'tn-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy tn_photos_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'tn-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy tn_photos_update_own on storage.objects for update to authenticated
  using (bucket_id = 'tn-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'tn-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy tn_photos_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'tn-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
