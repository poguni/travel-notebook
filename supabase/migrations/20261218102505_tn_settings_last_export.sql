-- 백업 알림 (개발 보고서 v2 업데이트 계획, 2026-12-18)
-- 설정의 'JSON 파일로 내려받기'를 마친 때. 비어 있으면 아직 내보낸 적 없음.
-- 기기마다가 아니라 계정에 저장해 휴대폰에서 백업해도 다른 기기 책장의 안내가 사라집니다.
alter table public.tn_settings
  add column last_export_at timestamptz;
