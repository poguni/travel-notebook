-- 여행기록 '색칠' 표시 색 (사용자 요청, 2026-12-15)
-- theme: 테마의 보조 강조색(기본) / 원색 8가지 / 파스텔 8가지. 색 값은 앱(recordRules.ts FILL_COLORS)에 있습니다.
alter table public.tn_settings
  add column atlas_fill text not null default 'theme'
  check (atlas_fill in (
    'theme',
    'red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink',
    'red-pastel', 'orange-pastel', 'yellow-pastel', 'green-pastel',
    'teal-pastel', 'blue-pastel', 'purple-pastel', 'pink-pastel'
  ));
