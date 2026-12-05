-- 외래 키에 맞는 인덱스 추가 (Supabase 성능 점검 unindexed_foreign_keys 반영)
-- 여행을 지울 때 쪽을 찾거나, 사용자 데이터를 지울 때 행을 빨리 찾기 위한 인덱스입니다.
create index tn_days_trip_user_idx on public.tn_days (trip_id, user_id);
create index tn_photos_user_idx on public.tn_photos (user_id);
create index tn_places_user_idx on public.tn_places (user_id);
create index tn_expenses_user_idx on public.tn_expenses (user_id);
create index tn_checklist_items_user_idx on public.tn_checklist_items (user_id);
create index tn_plans_user_idx on public.tn_plans (user_id);
