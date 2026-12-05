-- tn-photos 버킷: WebP를 만들 수 없는 브라우저(아이폰 Safari 등)를 위해 JPEG도 받습니다.
-- 이 앱의 버킷만 바꾸며 다른 앱의 설정은 건드리지 않습니다.
update storage.buckets
set allowed_mime_types = array['image/webp', 'image/jpeg']
where id = 'tn-photos';
