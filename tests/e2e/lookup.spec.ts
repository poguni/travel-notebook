import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 환율·날씨 자동 조회: 오늘 환율 채워 주기, 장소·날짜로 지난 날씨 도장 제안(자동으로 찍지 않음)

test('새 여행에서 오늘 환율을 불러오면 환율 칸이 채워지고, 실패하면 직접 적으라고 알린다', async ({
  page,
}) => {
  await loginAsFakeUser(page)
  const asked: string[] = []
  let ok = true
  await page.route('https://open.er-api.com/**', (route, req) => {
    asked.push(new URL(req.url()).pathname)
    return ok
      ? route.fulfill({ json: { result: 'success', rates: { KRW: 8.322567, JPY: 1 } } })
      : route.fulfill({ status: 500, body: '' })
  })
  await page.goto('/trips/new')
  await page.getByLabel('현지 통화').selectOption('JPY')
  const rate = page.getByLabel('환율 (1 JPY당 원)')
  await rate.fill('9')
  await page.getByRole('button', { name: '오늘 환율 불러오기' }).click()
  await expect(rate).toHaveValue('8.32')
  expect(asked).toEqual(['/v6/latest/JPY'])
  await expect(page.getByRole('status').filter({ hasText: '오늘 환율을 채웠어요' })).toContainText(
    'ExchangeRate-API',
  )

  // 통화를 바꾸면 앞 안내는 사라지고, 불러오지 못하면 적어 둔 값은 그대로
  await page.getByLabel('현지 통화').selectOption('USD')
  await expect(page.getByText('오늘 환율을 채웠어요')).toHaveCount(0)
  ok = false
  await page.getByLabel('환율 (1 USD당 원)').fill('1400')
  await page.getByRole('button', { name: '오늘 환율 불러오기' }).click()
  await expect(page.getByText('환율을 불러오지 못했어요. 직접 적어 주세요.')).toBeVisible()
  await expect(page.getByLabel('환율 (1 USD당 원)')).toHaveValue('1400')
})

const DATES = ['2026-10-14', '2026-10-15']

function seed(db: FakeDb, withPlace: boolean) {
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카', destination: '오사카, 일본', start_date: DATES[0], end_date: DATES[1] },
    DATES,
  )
  if (withPlace)
    db.tables.tn_places.push({
      id: 'p1',
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      day_id: db.tables.tn_days[0].id,
      name: '오사카성',
      lat: 34.6873,
      lng: 135.5262,
      visit_order: 0,
      visit_time: null,
      memo: null,
      created_at: '2026-10-14T00:00:00Z',
      updated_at: '2026-10-14T00:00:00Z',
    })
  return String(trip.id)
}

test('그날 장소 위치로 지난 날씨를 찾아 도장을 제안하고, 누를 때만 찍는다', async ({ page }) => {
  // 오늘(실제 날짜)은 여행에서 며칠 지난 뒤라 기록 보관소에서 찾습니다
  const { db } = await loginAsFakeUser(page)
  const id = seed(db, true)
  const asked: URL[] = []
  await page.route('https://archive-api.open-meteo.com/**', (route, req) => {
    asked.push(new URL(req.url()))
    return route.fulfill({ json: { daily: { weather_code: [63], wind_speed_10m_max: [20] } } })
  })
  await page.goto(`/trips/${id}/days/${DATES[0]}`)
  const rain = page.getByRole('group', { name: '날씨' }).getByRole('button', { name: '비' })
  await expect(rain).toHaveAttribute('aria-pressed', 'false')

  await page.getByRole('button', { name: '그날 날씨 찾아보기' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: "오사카성 근처는 '비'였어요." }),
  ).toContainText('Open-Meteo')
  expect(asked).toHaveLength(1)
  expect(asked[0].searchParams.get('latitude')).toBe('34.687')
  expect(asked[0].searchParams.get('start_date')).toBe(DATES[0])
  // 자동으로 찍지 않음
  await expect(rain).toHaveAttribute('aria-pressed', 'false')
  expect(db.tables.tn_days[0].weather ?? null).toBeNull()

  await page.getByRole('button', { name: '비 도장 찍기' }).click()
  await expect(rain).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => db.tables.tn_days[0].weather).toBe('rain')
  await expect(page.getByText('이미 찍혀 있어요')).toBeVisible()
})

test('장소 위치가 없으면 여행지 이름으로 찾고, 오늘 이후 쪽에는 찾아보기가 없다', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-10-14T20:00:00'))
  const { db } = await loginAsFakeUser(page)
  const id = seed(db, false)
  await page.route('https://nominatim.openstreetmap.org/search**', (route) =>
    route.fulfill({
      json: [
        { place_id: 1, name: '오사카', display_name: '오사카, 일본', lat: '34.69', lon: '135.50' },
      ],
    }),
  )
  // 오늘(최근)은 예보 서버가 지난 값을 갖고 있습니다
  await page.route('https://api.open-meteo.com/**', (route) =>
    route.fulfill({ json: { daily: { weather_code: [0], wind_speed_10m_max: [5] } } }),
  )
  await page.goto(`/trips/${id}/days/${DATES[0]}`)
  await page.getByRole('button', { name: '그날 날씨 찾아보기' }).click()
  await expect(page.getByText("오사카, 일본 근처는 '맑음'이었어요.")).toBeVisible()

  await page.goto(`/trips/${id}/days/${DATES[1]}`)
  await expect(page.getByRole('group', { name: '날씨' })).toBeVisible()
  await expect(page.getByRole('button', { name: '그날 날씨 찾아보기' })).toHaveCount(0)
})
