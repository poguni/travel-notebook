import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']

// 1×1 투명 PNG (지도 타일 대신)
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

/** OpenStreetMap 타일·Nominatim 검색을 가짜로 바꾸고, 검색 요청 시각을 기록합니다. */
async function fakeOsm(page: Page) {
  const searches: { q: string; at: number }[] = []
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: TILE }),
  )
  await page.route('https://nominatim.openstreetmap.org/search**', (route, req) => {
    const q = new URL(req.url()).searchParams.get('q') ?? ''
    searches.push({ q, at: Date.now() })
    const body = q.includes('없는')
      ? []
      : [
          {
            place_id: 101,
            name: '오사카성',
            display_name: '오사카성, 주오구, 오사카시, 일본',
            lat: '34.6873',
            lon: '135.5262',
          },
          {
            place_id: 102,
            name: '오사카성 공원',
            display_name: '오사카성 공원, 주오구, 오사카시, 일본',
            lat: '34.6857',
            lon: '135.5259',
          },
        ]
    return route.fulfill({ json: body })
  })
  return searches
}

function seed(db: FakeDb) {
  return seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카 2박 3일', start_date: DATES[0], end_date: DATES[2] },
    DATES,
  )
}

test('날짜별 쪽에서 장소를 적고, 고치고, 순서를 바꾸고, 뺀다', async ({ page }, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await expect(section.getByText('아직 적은 장소가 없어요.')).toBeVisible()

  // 이름 없이 저장하면 알려 준다
  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  await expect(section.getByLabel('장소 이름')).toBeFocused()
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('alert')).toHaveText('장소 이름을 적어 주세요.')

  await section.getByLabel('장소 이름').fill('오사카성')
  await section.getByLabel('방문 시각').fill('10:00')
  await section.getByLabel('메모 (선택)').fill('천수각 꼭대기 바람')
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('button', { name: '+ 장소 더하기' })).toBeFocused()

  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  await section.getByLabel('장소 이름').fill('구로몬 시장')
  await section.getByLabel('장소 이름').press('Enter')

  const items = section.getByRole('listitem')
  await expect(items).toHaveCount(2)
  await expect(items.nth(0)).toContainText('오사카성')
  await expect(items.nth(0)).toContainText('10:00')
  await expect(items.nth(0)).toContainText('천수각 꼭대기 바람')
  await expect(items.nth(1)).toContainText('구로몬 시장')
  expect(db.tables.tn_places.map((p) => [p.name, p.visit_order, p.visit_time])).toEqual([
    ['오사카성', 0, '10:00'],
    ['구로몬 시장', 1, null],
  ])

  // 고치기: 이름·시각을 바꾸고 앞으로 옮긴다
  await section.getByRole('button', { name: '구로몬 시장 고치기' }).click()
  await section.getByLabel('장소 이름').fill('구로몬 시장 참치')
  await section.getByLabel('방문 시각').fill('09:30')
  await section.getByRole('button', { name: '앞으로' }).click()
  await expect(section.getByRole('button', { name: '앞으로' })).toBeDisabled()
  await section.getByRole('button', { name: '고친 장소 저장' }).click()
  await expect(items.nth(0)).toContainText('구로몬 시장 참치')
  await expect(items.nth(0)).toContainText('09:30')
  await expect(items.nth(1)).toContainText('오사카성')
  await expect(section.getByRole('button', { name: '구로몬 시장 참치 고치기' })).toBeFocused()

  // Esc로 고치기를 그만둔다
  await section.getByRole('button', { name: '오사카성 고치기' }).click()
  await section.getByLabel('장소 이름').fill('바뀌면 안 됨')
  await page.keyboard.press('Escape')
  await expect(items.nth(1)).toContainText('오사카성')

  await section.screenshot({ path: `test-results/shots/m3-${info.project.name}-places.png` })

  // 빼기: 확인 대화상자
  await section.getByRole('button', { name: '오사카성 고치기' }).click()
  await section.getByRole('button', { name: '빼기' }).click()
  const dialog = page.getByRole('dialog', { name: '장소를 뺄까요?' })
  await expect(dialog).toContainText('오사카성')
  await dialog.getByRole('button', { name: '빼기' }).click()
  await expect(items).toHaveCount(1)
  expect(db.tables.tn_places.map((p) => p.name)).toEqual(['구로몬 시장 참치'])

  // 다시 열어도 그대로
  await page.reload()
  await expect(page.getByRole('region', { name: '오늘의 동선' })).toContainText('구로몬 시장 참치')
})

test('지도 화면에서 날짜별로 장소를 적으면 그날 쪽에도 보인다', async ({ page }, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  db.tables.tn_places.push({
    id: 'p1',
    user_id: FAKE_USER.id,
    trip_id: trip.id,
    day_id: db.tables.tn_days[0].id,
    name: '간사이국제공항',
    lat: null,
    lng: null,
    visit_order: 0,
    visit_time: '11:20:00',
    memo: null,
    created_at: '2026-10-14T00:00:00Z',
    updated_at: '2026-10-14T00:00:00Z',
  })
  await page.goto(`/trips/${trip.id}/map`)
  await expect(page.getByRole('heading', { level: 1, name: '지도' })).toBeVisible()
  const day1 = page.getByRole('region', { name: 'DAY 1 · 10.14 (수)' })
  await expect(day1).toContainText('간사이국제공항')
  await expect(day1).toContainText('11:20')

  const day3 = page.getByRole('region', { name: 'DAY 3 · 10.16 (금)' })
  await day3.getByRole('button', { name: '+ 장소 더하기' }).click()
  await day3.getByLabel('장소 이름').fill('후시미 이나리')
  await day3.getByRole('button', { name: '장소 더하기' }).click()
  await expect(day3.getByRole('listitem')).toHaveCount(1)
  expect(db.tables.tn_places.find((p) => p.name === '후시미 이나리')?.day_id).toBe(
    db.tables.tn_days[2].id,
  )
  await page.screenshot({
    path: `test-results/shots/m3-${info.project.name}-map-list.png`,
    fullPage: true,
  })

  await page.getByRole('link', { name: 'DAY 3 쪽 펼치기' }).click()
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[2]}$`))
  await expect(page.getByRole('region', { name: '오늘의 동선' })).toContainText('후시미 이나리')
})

test('장소를 저장하지 못하면 알려 주고 양식은 그대로 둔다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  db.failWrites = true
  await section.getByLabel('장소 이름').fill('도톤보리')
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('alert')).toContainText('장소를 저장하지 못했어요')
  await expect(section.getByLabel('장소 이름')).toHaveValue('도톤보리')
  db.failWrites = false
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('listitem')).toHaveCount(1)
})

test('장소 이름으로 찾아 위치를 고르고, 지도를 눌러 핀을 옮긴다', async ({ page }, info) => {
  const searches = await fakeOsm(page)
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  await expect(section.getByText('아직 핀이 없어요.')).toBeVisible()
  // 지도 출처 표기
  await expect(section.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()

  // 이름을 쓰지 않고 검색어로 찾으면, 고른 곳의 이름이 장소 이름이 된다
  await section.getByLabel('위치 검색어').fill('오사카성')
  await section.getByLabel('위치 검색어').press('Enter')
  await expect(section.getByRole('status').filter({ hasText: '2곳을 찾았어요.' })).toBeVisible()
  await section.getByRole('button', { name: /^오사카성 오사카성, 주오구/ }).click()
  await expect(section.getByLabel('장소 이름')).toHaveValue('오사카성')
  await expect(section.getByText('핀: 34.68730, 135.52620')).toBeVisible()
  await expect(section.locator('.leaflet-marker-icon')).toHaveCount(1)

  // 자동 완성 없음: 글자를 쳐도 요청하지 않는다
  await section.getByLabel('위치 검색어').fill('오사카성 공')
  await page.waitForTimeout(400)
  expect(searches).toHaveLength(1)

  // 연달아 찾아도 요청 사이는 1초 이상
  await section.getByRole('button', { name: '찾기' }).click()
  await expect(section.getByRole('status').filter({ hasText: '2곳을 찾았어요.' })).toBeVisible()
  await section.getByLabel('위치 검색어').fill('없는 곳')
  await section.getByRole('button', { name: '찾기' }).click()
  await expect(section.getByRole('status')).toContainText('찾은 곳이 없어요')
  expect(searches.map((s) => s.q)).toEqual(['오사카성', '오사카성 공', '없는 곳'])
  for (let i = 1; i < searches.length; i++)
    expect(searches[i].at - searches[i - 1].at).toBeGreaterThanOrEqual(990)

  // 지도를 누르면 그 자리로 핀이 옮겨 간다
  const map = section.getByRole('application')
  await map.scrollIntoViewIfNeeded()
  const box = (await map.boundingBox())!
  await page.mouse.click(box.x + box.width * 0.25, box.y + box.height * 0.3)
  await expect(section.getByText('핀: 34.68730, 135.52620')).toHaveCount(0)
  await expect(section.getByText(/^핀: 34\.6\d{4}, 135\.5\d{4}$/)).toBeVisible()
  await section.screenshot({ path: `test-results/shots/m3-${info.project.name}-location.png` })

  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('listitem')).toHaveCount(1)
  const saved = db.tables.tn_places[0]
  expect(saved.name).toBe('오사카성')
  expect(saved.lat as number).toBeGreaterThan(34.6)
  expect(saved.lat as number).toBeLessThan(34.7)
  expect(saved.lng as number).toBeGreaterThan(135.5)
  expect(saved.lng as number).toBeLessThan(135.6)
})

test('키보드로 지도를 옮겨 가운데에 핀을 꽂고, 핀을 뺄 수 있다', async ({ page }) => {
  await fakeOsm(page)
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  db.tables.tn_places.push({
    id: 'p1',
    user_id: FAKE_USER.id,
    trip_id: trip.id,
    day_id: db.tables.tn_days[0].id,
    name: '난바 숙소',
    lat: 34.6667,
    lng: 135.5,
    visit_order: 0,
    visit_time: null,
    memo: null,
    created_at: '2026-10-14T00:00:00Z',
    updated_at: '2026-10-14T00:00:00Z',
  })
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await section.getByRole('button', { name: '난바 숙소 고치기' }).click()
  await expect(section.getByText('핀: 34.66670, 135.50000')).toBeVisible()

  // 지도에 포커스를 두고 화살표로 옮긴 뒤 가운데에 핀 꽂기
  await section.getByRole('application').focus()
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.waitForTimeout(500)
  await section.getByRole('button', { name: '가운데에 핀 꽂기' }).click()
  await expect(section.getByText('핀: 34.66670, 135.50000')).toHaveCount(0)
  // 날짜별 쪽의 ←·→ 쪽 넘기기는 지도에서 일어나지 않는다
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[0]}$`))

  await section.getByRole('button', { name: '핀 빼기' }).click()
  await expect(section.getByText('아직 핀이 없어요.')).toBeVisible()
  await section.getByRole('button', { name: '고친 장소 저장' }).click()
  await expect(section.getByRole('button', { name: '난바 숙소 고치기' })).toBeFocused()
  expect([db.tables.tn_places[0].lat, db.tables.tn_places[0].lng]).toEqual([null, null])
})
