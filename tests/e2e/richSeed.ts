import { FAKE_USER } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 7-1·7-2 점검용 데이터: 기록이 고루 찬 여행 하나(긴 제목·띄어쓰기 없는 긴 글 포함)와 화면 목록

export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)
export const DATES = ['2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17']
export const LONG = '아주아주긴여행지이름이띄어쓰기없이계속이어지는경우에도화면이밀리지않는지확인'

/** 기록이 고루 찬 여행 하나 (긴 제목·긴 글 포함) */
export function seedRich(db: FakeDb) {
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '오사카·교토·나라 간사이 한 바퀴 3박 4일 가족 여행',
      destination: LONG,
      code: 'KIX',
      start_date: DATES[0],
      end_date: DATES[3],
      currency_code: 'JPY',
      exchange_rate: 9.2,
      budget_krw: 1500000,
      tags: ['가족여행', '해외', '먹방'],
    },
    DATES,
  )
  const days = db.tables.tn_days.filter((d) => d.trip_id === trip.id)
  Object.assign(days[0], {
    lines: ['오사카성 천수각 꼭대기에서 바람을 맞았다.', LONG, '밤에는 도톤보리.'],
    weather: 'sunny',
    mood: 5,
  })
  Object.assign(days[1], { lines: ['구로몬 시장'], weather: 'rain', mood: 3 })
  const now = new Date().toISOString()
  const mine = { user_id: FAKE_USER.id, trip_id: trip.id, created_at: now, updated_at: now }
  for (const [i, name] of ['오사카성', '도톤보리', LONG].entries())
    db.tables.tn_places.push({
      ...mine,
      id: `place-${i}`,
      day_id: days[0].id,
      name,
      lat: 34.68 + i * 0.01,
      lng: 135.52 + i * 0.01,
      visit_order: i,
      visit_time: `1${i}:00:00`,
      memo: i === 2 ? LONG : null,
    })
  for (const [i, path] of ['a', 'b'].entries()) {
    const full = `${FAKE_USER.id}/${trip.id}/${path}.webp`
    const thumb = `${FAKE_USER.id}/${trip.id}/${path}_thumb.webp`
    db.files.set(full, { body: PNG, contentType: 'image/png' })
    db.files.set(thumb, { body: PNG, contentType: 'image/png' })
    db.tables.tn_photos.push({
      ...mine,
      id: `photo-${i}`,
      day_id: days[0].id,
      storage_path: full,
      thumb_path: thumb,
      position: i,
      caption: i === 0 ? LONG : null,
      width: 1600,
      height: 1067,
      // 촬영 정보 칸 (실제 DB처럼 값이 없으면 null)
      taken_at: null,
      camera: null,
      f_number: null,
      exposure_time: null,
      iso: null,
      lat: null,
      lng: null,
    })
  }
  for (const [i, [category, amount]] of (
    [
      ['food', 123456789],
      ['transport', 2400],
      ['lodging', 32000],
      ['shopping', 15000],
    ] as const
  ).entries())
    db.tables.tn_expenses.push({
      ...mine,
      id: `exp-${i}`,
      date: DATES[i % 2],
      category,
      title: i === 0 ? LONG : null,
      amount,
      currency_code: 'JPY',
      rate_to_krw: 9.2,
      payment: 'card',
    })
  for (const [i, label] of ['여권', '충전기', LONG].entries())
    db.tables.tn_checklist_items.push({
      ...mine,
      id: `check-${i}`,
      label,
      category: i === 0 ? 'documents' : 'electronics',
      checked: i === 0,
      position: i,
    })
  for (const [i, title] of ['오사카성 입장', LONG].entries())
    db.tables.tn_plans.push({
      ...mine,
      id: `plan-${i}`,
      date: DATES[0],
      time: `${String(9 + i).padStart(2, '0')}:00:00`,
      title,
      place_id: 'place-0',
      memo: i === 1 ? LONG : null,
      done: i === 0,
    })
  // 여행기록: 강남구에 두 번(긴 메모·여행 연결), 마포구 한 번
  for (const [i, code] of ['11680', '11680', '11440'].entries())
    db.tables.tn_visits.push({
      id: `visit-${i}`,
      user_id: mine.user_id,
      atlas: 'seoul',
      region_code: code,
      year: 2020 + i,
      month: i === 0 ? null : 5,
      day: i === 2 ? 3 : null,
      memo: i === 0 ? LONG : '한강 산책',
      companions: i === 1 ? LONG.slice(0, 60) : null,
      trip_id: i === 1 ? trip.id : null,
      photo_path: null,
      thumb_path: null,
      sticker: i === 2 ? 'food' : null,
      created_at: '2026-12-15T00:00:00Z',
      updated_at: '2026-12-15T00:00:00Z',
    })
  return trip
}

/** 점검할 화면: [이름, 주소, 본문에 보여야 할 글자] */
export function screensFor(tripId: string): [string, string, string][] {
  return [
    ['bookshelf', '/', '책장'],
    ['new-trip', '/trips/new', '새 여행'],
    ['cover', `/trips/${tripId}`, '쪽 목록'],
    ['day', `/trips/${tripId}/days/${DATES[0]}`, '세 줄 기록'],
    ['map', `/trips/${tripId}/map`, '지도'],
    ['expenses', `/trips/${tripId}/expenses`, '경비'],
    ['checklist', `/trips/${tripId}/checklist`, '준비물'],
    ['plans', `/trips/${tripId}/plans`, '일정'],
    ['trip-settings', `/trips/${tripId}/settings`, '여행 설정'],
    ['summary', `/trips/${tripId}/summary`, '대표 사진 고르기'],
    ['records', '/records/seoul', '지역 목록'],
    ['records-region', '/records/seoul?region=11680', '기록 더하기'],
    ['records-korea', '/records/korea', '우리나라 161개 시·군 중 1곳'],
    ['records-world', '/records/world', '세계 234개 나라·지역 중 1곳'],
    ['search', `/search?q=${encodeURIComponent('오사카')}`, '검색'],
    ['stats', '/stats', '통계'],
    ['settings', '/settings', '설정'],
    ['not-found', '/no-such-page', '찾을 수 없는 쪽'],
  ]
}
