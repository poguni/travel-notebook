-- 6-1 검색 (PRD F-08, 구현 계획 5.3)
-- 여행 제목·여행지, 세 줄 기록, 장소 이름, 일정 제목을 한 번에 찾습니다.
-- security invoker라 RLS가 그대로 걸려 자기 여행만 나옵니다.
create function public.tn_search(q text)
returns table (kind text, trip_id uuid, trip_title text, date date, snippet text)
language sql
stable
security invoker
set search_path = ''
as $$
  with p as (
    -- %, _, \ 는 글자 그대로 찾도록 막습니다. 빈 검색어나 100자 넘는 검색어는 찾지 않습니다.
    select '%' || replace(replace(replace(btrim(q), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat
    where char_length(btrim(q)) between 1 and 100
  ),
  hits as (
    select 1 as rank, 'trip' as kind, t.id as trip_id, t.title as trip_title, t.start_date,
      null::date as date, 0 as ord, concat_ws(' · ', t.title, t.destination) as snippet
    from public.tn_trips t, p
    where t.title ilike p.pat or t.destination ilike p.pat
    union all
    select 2, 'line', t.id, t.title, t.start_date, d.date, l.ord::int, l.line
    from public.tn_days d
    join public.tn_trips t on t.id = d.trip_id
    cross join lateral unnest(d.lines) with ordinality as l(line, ord)
    cross join p
    where l.line ilike p.pat
    union all
    select 3, 'place', t.id, t.title, t.start_date, d.date, pl.visit_order, pl.name
    from public.tn_places pl
    join public.tn_days d on d.id = pl.day_id
    join public.tn_trips t on t.id = pl.trip_id
    cross join p
    where pl.name ilike p.pat
    union all
    select 4, 'plan', t.id, t.title, t.start_date, pn.date, 0, pn.title
    from public.tn_plans pn
    join public.tn_trips t on t.id = pn.trip_id
    cross join p
    where pn.title ilike p.pat
  )
  select h.kind, h.trip_id, h.trip_title, h.date, h.snippet
  from hits h
  order by h.rank, h.start_date desc, h.trip_id, h.date, h.ord, h.snippet
  limit 200
$$;

revoke execute on function public.tn_search(text) from public, anon;
grant execute on function public.tn_search(text) to authenticated;
