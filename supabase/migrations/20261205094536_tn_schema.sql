-- 여행 수첩(Travel Notebook) 테이블, 행 단위 보안(RLS), 권한
-- 이 Supabase 프로젝트는 여러 여행 앱이 함께 씁니다. 이 앱의 객체는 모두 tn_ 으로 시작하고,
-- 다른 앱의 객체와 auth 설정은 건드리지 않습니다. (PRD 9~10장, 구현 계획 5장)

-- ───────── 공통: updated_at 자동 갱신 ─────────
create function public.tn_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ───────── 여행 ─────────
create table public.tn_trips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  destination text check (char_length(destination) <= 100),
  code text check (code ~ '^[A-Z0-9]{3,4}$'),
  stamp_label text check (char_length(stamp_label) <= 20),
  start_date date not null,
  end_date date not null,
  cover_photo_path text,
  cover_color smallint not null default 0 check (cover_color between 0 and 7),
  cover_stamp text,
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  currency_code text not null default 'KRW' check (currency_code ~ '^[A-Z]{3}$'),
  exchange_rate numeric not null default 1 check (exchange_rate > 0),
  budget_krw numeric check (budget_krw >= 0),
  photo_limit smallint not null default 3 check (photo_limit between 1 and 9),
  line_limit smallint not null default 3 check (line_limit between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date),
  -- 자식 테이블이 (trip_id, user_id)로 참조해, 다른 사람의 여행에 행을 붙일 수 없게 합니다
  unique (id, user_id)
);

-- ───────── 사용자 설정 (공용 프로젝트라 profiles 대신 앱 전용 테이블) ─────────
create table public.tn_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme text not null default 'paper' check (theme in ('paper', 'voyage', 'mallang')),
  display_name text check (char_length(display_name) <= 40),
  last_trip_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (last_trip_id, user_id) references public.tn_trips (id, user_id)
    on delete set null (last_trip_id)
);

-- ───────── 날짜별 쪽 ─────────
create table public.tn_days (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  date date not null,
  lines text[] not null default '{}' check (cardinality(lines) <= 10),
  weather text check (weather in ('sunny', 'partly', 'cloudy', 'rain', 'snow', 'wind', 'fog')),
  mood smallint check (mood between 1 and 5),
  decorations jsonb not null default '{}' check (jsonb_typeof(decorations) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (trip_id, user_id) references public.tn_trips (id, user_id) on delete cascade,
  unique (trip_id, date),
  -- 사진·장소가 같은 여행·같은 사용자의 쪽에만 붙도록 참조 대상으로 씁니다
  unique (id, trip_id, user_id)
);

-- ───────── 사진 ─────────
create table public.tn_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  day_id uuid not null,
  storage_path text not null,
  thumb_path text not null,
  position smallint not null default 0,
  caption text check (char_length(caption) <= 40),
  width int check (width > 0),
  height int check (height > 0),
  taken_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (day_id, trip_id, user_id) references public.tn_days (id, trip_id, user_id) on delete cascade
);

-- ───────── 장소 ─────────
create table public.tn_places (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  day_id uuid not null,
  name text not null check (char_length(name) between 1 and 100),
  lat double precision check (lat between -90 and 90),
  lng double precision check (lng between -180 and 180),
  visit_order int not null default 0,
  visit_time time,
  memo text check (char_length(memo) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (day_id, trip_id, user_id) references public.tn_days (id, trip_id, user_id) on delete cascade,
  -- 일정이 같은 여행의 장소에만 연결되도록 참조 대상으로 씁니다
  unique (id, trip_id, user_id)
);

-- ───────── 경비 ─────────
create table public.tn_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  date date not null,
  category text not null check (category in ('food', 'transport', 'lodging', 'sight', 'shopping', 'etc')),
  title text check (char_length(title) <= 100),
  amount numeric not null check (amount >= 0),
  currency_code text not null check (currency_code ~ '^[A-Z]{3}$'),
  rate_to_krw numeric not null check (rate_to_krw > 0),
  payment text not null default 'card' check (payment in ('cash', 'card')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (trip_id, user_id) references public.tn_trips (id, user_id) on delete cascade
);

-- ───────── 준비물 ─────────
create table public.tn_checklist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  label text not null check (char_length(label) between 1 and 100),
  category text not null default 'etc'
    check (category in ('documents', 'clothes', 'toiletries', 'electronics', 'medicine', 'etc')),
  checked boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (trip_id, user_id) references public.tn_trips (id, user_id) on delete cascade
);

-- ───────── 일정 ─────────
create table public.tn_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  trip_id uuid not null,
  date date not null,
  time time,
  title text not null check (char_length(title) between 1 and 100),
  place_id uuid,
  memo text check (char_length(memo) <= 500),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (trip_id, user_id) references public.tn_trips (id, user_id) on delete cascade,
  -- 장소를 지우면 일정은 남기고 연결만 풉니다
  foreign key (place_id, trip_id, user_id) references public.tn_places (id, trip_id, user_id)
    on delete set null (place_id)
);

-- ───────── 인덱스 (외래 키, 자주 쓰는 조회) ─────────
create index tn_trips_user_start_idx on public.tn_trips (user_id, start_date desc);
create index tn_settings_last_trip_idx on public.tn_settings (last_trip_id, user_id);
create index tn_days_user_idx on public.tn_days (user_id);
create index tn_photos_day_idx on public.tn_photos (day_id, trip_id, user_id);
create index tn_photos_trip_idx on public.tn_photos (trip_id, user_id);
create index tn_places_day_idx on public.tn_places (day_id, trip_id, user_id);
create index tn_places_trip_idx on public.tn_places (trip_id, user_id);
create index tn_expenses_trip_date_idx on public.tn_expenses (trip_id, user_id, date);
create index tn_checklist_items_trip_idx on public.tn_checklist_items (trip_id, user_id, position);
create index tn_plans_trip_date_idx on public.tn_plans (trip_id, user_id, date);
create index tn_plans_place_idx on public.tn_plans (place_id, trip_id, user_id);

-- ───────── updated_at 트리거 ─────────
create trigger tn_trips_updated_at before update on public.tn_trips
  for each row execute function public.tn_set_updated_at();
create trigger tn_settings_updated_at before update on public.tn_settings
  for each row execute function public.tn_set_updated_at();
create trigger tn_days_updated_at before update on public.tn_days
  for each row execute function public.tn_set_updated_at();
create trigger tn_photos_updated_at before update on public.tn_photos
  for each row execute function public.tn_set_updated_at();
create trigger tn_places_updated_at before update on public.tn_places
  for each row execute function public.tn_set_updated_at();
create trigger tn_expenses_updated_at before update on public.tn_expenses
  for each row execute function public.tn_set_updated_at();
create trigger tn_checklist_items_updated_at before update on public.tn_checklist_items
  for each row execute function public.tn_set_updated_at();
create trigger tn_plans_updated_at before update on public.tn_plans
  for each row execute function public.tn_set_updated_at();

-- ───────── 행 단위 보안: 로그인한 본인의 행만 읽고 씁니다 ─────────
alter table public.tn_trips enable row level security;
alter table public.tn_settings enable row level security;
alter table public.tn_days enable row level security;
alter table public.tn_photos enable row level security;
alter table public.tn_places enable row level security;
alter table public.tn_expenses enable row level security;
alter table public.tn_checklist_items enable row level security;
alter table public.tn_plans enable row level security;

create policy tn_trips_own on public.tn_trips for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_settings_own on public.tn_settings for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_days_own on public.tn_days for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_photos_own on public.tn_photos for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_places_own on public.tn_places for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_expenses_own on public.tn_expenses for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_checklist_items_own on public.tn_checklist_items for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy tn_plans_own on public.tn_plans for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ───────── 권한: 로그인 사용자만, 로그인 전(anon)은 접근 불가 ─────────
revoke all on public.tn_trips, public.tn_settings, public.tn_days, public.tn_photos,
  public.tn_places, public.tn_expenses, public.tn_checklist_items, public.tn_plans
  from anon;
grant select, insert, update, delete on public.tn_trips, public.tn_settings, public.tn_days,
  public.tn_photos, public.tn_places, public.tn_expenses, public.tn_checklist_items, public.tn_plans
  to authenticated;
revoke execute on function public.tn_set_updated_at() from public, anon, authenticated;
