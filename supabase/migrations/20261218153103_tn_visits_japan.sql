-- 여행기록 일본 지도 (나라 아래 지역): tn_visits.atlas에 'japan'을 더합니다.
-- 일본 지도의 region_code는 도도부현(ISO 3166-2:JP 숫자 두 자리, 예: 27) 또는
-- 도시(전국지방공공단체코드 5자리, 예: 27100)로, 기존 region_code 규칙(^[A-Z0-9]{2,10}$)에 들어맞습니다.
-- 이 앱의 테이블만 고치고 다른 앱의 객체와 auth 설정은 건드리지 않습니다.
alter table public.tn_visits drop constraint tn_visits_atlas_check;
alter table public.tn_visits add constraint tn_visits_atlas_check
  check (atlas in ('seoul', 'korea', 'japan', 'world'));
