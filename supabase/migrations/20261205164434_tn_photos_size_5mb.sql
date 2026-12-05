-- tn-photos 버킷의 파일 하나 크기 제한을 2MB에서 5MB로 늘립니다.
-- 앱이 올리기 전에 사진을 줄이므로(긴 변 1600px, 약 300KB) 평소에는 닿지 않는 여유분입니다.
-- 이 앱의 버킷만 바꾸며 다른 앱의 설정은 건드리지 않습니다.
update storage.buckets
set file_size_limit = 5242880
where id = 'tn-photos';
