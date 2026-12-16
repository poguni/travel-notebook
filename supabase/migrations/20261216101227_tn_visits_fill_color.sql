-- 여행기록: 기록마다 색칠 색 (PRD 9.7.1). null이면 지도 전체의 색칠 색(tn_settings.atlas_fill)을 따릅니다.
alter table public.tn_visits add column fill_color text check (fill_color in ('red','orange','yellow','green','teal','blue','purple','pink','red-pastel','orange-pastel','yellow-pastel','green-pastel','teal-pastel','blue-pastel','purple-pastel','pink-pastel'));
comment on column public.tn_visits.fill_color is '색칠로 보기에서 이 기록의 색 (null이면 지도 색칠 색을 따름)';
