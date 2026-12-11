-- 설정 화면의 사진 화질 고르기 (사용자 요청, 2026-12-11)
-- standard: 긴 변 1600px·약 300KB (기본) / high: 2048px·약 600KB / best: 2560px·약 1MB
-- 바꾼 화질은 새로 올리는 사진부터 적용됩니다. 버킷 파일 크기 제한(5MB) 안에 듭니다.
alter table public.tn_settings
  add column photo_quality text not null default 'standard'
  check (photo_quality in ('standard', 'high', 'best'));
