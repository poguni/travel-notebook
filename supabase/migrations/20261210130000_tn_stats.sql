-- 6-2 여행 통계 (PRD F-13, 구현 계획 5.3)
-- 통계 화면에 필요한 수치를 JSON 하나로 돌려줍니다. security invoker라 RLS로 자기 기록만 셉니다.
-- 경비는 화면(toKrw)과 같게 지출마다 원으로 바꿔 반올림한 뒤 더합니다.
create function public.tn_stats()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with t as (
    select id, title, start_date, destination, (end_date - start_date + 1) as n
    from public.tn_trips
  ),
  e as (
    select trip_id, category, round(amount * rate_to_krw)::bigint as krw
    from public.tn_expenses
  )
  select jsonb_build_object(
    'trips', (select count(*) from t),
    'days', (select coalesce(sum(n), 0) from t),
    'longest', (
      select jsonb_build_object('id', id, 'title', title, 'days', n)
      from t order by n desc, start_date desc limit 1
    ),
    'by_year', coalesce((
      select jsonb_agg(jsonb_build_object('year', y, 'trips', c, 'days', d) order by y desc)
      from (select extract(year from start_date)::int as y, count(*) as c, sum(n) as d from t group by 1) s
    ), '[]'::jsonb),
    'destinations', (
      select count(distinct lower(btrim(destination))) from t where btrim(coalesce(destination, '')) <> ''
    ),
    'places', (select count(*) from public.tn_places),
    'spent_krw', (select coalesce(sum(krw), 0) from e),
    'by_trip', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'krw', s.krw)
        order by s.krw desc, t.start_date desc)
      from (select trip_id, sum(krw) as krw from e group by 1) s
      join t on t.id = s.trip_id
      where s.krw > 0
    ), '[]'::jsonb),
    'by_category', coalesce((
      select jsonb_agg(jsonb_build_object('category', category, 'krw', krw) order by krw desc)
      from (select category, sum(krw) as krw from e group by 1) s
    ), '[]'::jsonb),
    -- 쓴 쪽: 빈칸이 아닌 기록 줄이나 사진이 하나라도 있는 날 (화면의 hasRecord와 같음)
    'pages', (
      select count(*) from public.tn_days d
      where exists (select 1 from unnest(d.lines) as l(line) where btrim(l.line) <> '')
        or exists (select 1 from public.tn_photos p where p.day_id = d.id)
    ),
    'photos', (select count(*) from public.tn_photos),
    'weather', coalesce((
      select jsonb_agg(jsonb_build_object('weather', weather, 'days', c) order by c desc, weather)
      from (select weather, count(*) as c from public.tn_days where weather is not null group by 1) s
    ), '[]'::jsonb),
    'mood', coalesce((
      select jsonb_agg(jsonb_build_object('mood', mood, 'days', c) order by mood)
      from (select mood, count(*) as c from public.tn_days where mood is not null group by 1) s
    ), '[]'::jsonb)
  )
$$;

revoke execute on function public.tn_stats() from public, anon;
grant execute on function public.tn_stats() to authenticated;
