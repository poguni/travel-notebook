-- 표지 색을 8가지에서 24가지로 (0~7 기존 색, 8~15 밝은 톤, 16~23 파스텔)
alter table public.tn_trips drop constraint tn_trips_cover_color_check;
alter table public.tn_trips add constraint tn_trips_cover_color_check check (cover_color between 0 and 23);
