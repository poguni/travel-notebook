-- 여행기록: 다녀온 곳 지도 (PRD 4.17 F-20, 9.7.1, docs/Travel Records Plan.md)
-- 한 지역에 여러 번 다녀올 수 있어 방문마다 한 행입니다. 위 단계 지도(서울 → 우리나라 → 세계)의
-- 표시는 화면에서 계산하므로 저장하지 않습니다. 다른 앱의 객체와 auth 설정은 건드리지 않습니다.
create table public.tn_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  atlas text not null check (atlas in ('seoul', 'korea', 'world')),
  region_code text not null check (region_code ~ '^[A-Z0-9]{2,10}$'),
  year smallint not null check (year between 1900 and 2100),
  month smallint check (month between 1 and 12),
  day smallint check (day between 1 and 31),
  memo text check (char_length(memo) <= 200),
  companions text check (char_length(companions) <= 60),
  trip_id uuid,
  photo_path text,
  thumb_path text,
  sticker text check (sticker in ('plane', 'heart', 'star', 'camera', 'food', 'mountain')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- 일이 있으면 월도 있어야 하고, 그 달에 실제로 있는 날이어야 합니다 (2월 30일 등 막음)
  check (
    day is null
    or (
      month is not null
      and day <= extract(day from (make_date(year, month, 1) + interval '1 month - 1 day'))
    )
  ),
  -- 사진은 보기용·썸네일 두 파일이 함께 있거나 함께 없습니다
  check ((photo_path is null) = (thumb_path is null)),
  -- 본인 여행에만 연결하고, 여행을 지우면 연결만 풉니다
  foreign key (trip_id, user_id) references public.tn_trips (id, user_id)
    on delete set null (trip_id)
);

create index tn_visits_user_atlas_idx on public.tn_visits (user_id, atlas, region_code);
create index tn_visits_trip_user_idx on public.tn_visits (trip_id, user_id);

create trigger tn_visits_updated_at before update on public.tn_visits
  for each row execute function public.tn_set_updated_at();

alter table public.tn_visits enable row level security;
create policy tn_visits_own on public.tn_visits for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.tn_visits from anon;
grant select, insert, update, delete on public.tn_visits to authenticated;

-- 여행기록 표시 방식 (지도 위 단추로 바꾸고 기기 사이에 이어짐)
alter table public.tn_settings
  add column atlas_mark text not null default 'stamp'
  check (atlas_mark in ('stamp', 'pin', 'fill', 'sticker'));
