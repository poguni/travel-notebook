import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']

// 1×1 투명 PNG (지도 타일 대신)
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

/**
 * OpenStreetMap 타일·Nominatim 검색을 가짜로 바꾸고, 검색어를 기록합니다.
 * 요청 간격은 브라우저가 보낸 시각으로 잽니다(nominatimSentAt). 가짜 서버(Node)가 받은 시각은
 * 브라우저→Node 전달 지연이 섞여 들쭉날쭉하기 때문입니다.
 */
async function fakeOsm(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __nominatimAt: number[] }
    w.__nominatimAt = []
    const original = window.fetch
    window.fetch = (input, init) => {
      if (String(input instanceof Request ? input.url : input).includes('nominatim'))
        w.__nominatimAt.push(performance.now())
      return original(input, init)
    }
  })
  const searches: { q: string }[] = []
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: TILE }),
  )
  await page.route('https://nominatim.openstreetmap.org/search**', (route, req) => {
    const q = new URL(req.url()).searchParams.get('q') ?? ''
    searches.push({ q })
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

/** 브라우저가 Nominatim에 검색 요청을 보낸 시각들 (ms) */
function nominatimSentAt(page: Page): Promise<number[]> {
  return page.evaluate(() => (window as unknown as { __nominatimAt: number[] }).__nominatimAt)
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
  const sentAt = await nominatimSentAt(page)
  expect(sentAt).toHaveLength(3)
  for (let i = 1; i < sentAt.length; i++)
    expect(sentAt[i] - sentAt[i - 1]).toBeGreaterThanOrEqual(990)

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

function seedPlaces(db: FakeDb, tripId: string) {
  const day = (i: number) => db.tables.tn_days[i].id
  const rows: [string, number, number, number | null, number | null, string | null][] = [
    ['간사이국제공항', 0, 0, 34.4347, 135.2441, '11:20:00'],
    ['난바 숙소', 0, 1, 34.6667, 135.5011, '14:30:00'],
    ['도톤보리', 0, 2, 34.6687, 135.5013, '19:00:00'],
    ['오사카성', 1, 0, 34.6873, 135.5262, '10:00:00'],
    ['편의점', 1, 1, null, null, null],
    ['우메다 공중정원', 1, 2, 34.7053, 135.4903, '17:20:00'],
  ]
  for (const [name, d, order, lat, lng, time] of rows)
    db.tables.tn_places.push({
      id: `p-${name}`,
      user_id: FAKE_USER.id,
      trip_id: tripId,
      day_id: day(d),
      name,
      lat,
      lng,
      visit_order: order,
      visit_time: time,
      memo: name === '오사카성' ? '천수각 꼭대기 바람' : null,
      created_at: '2026-10-14T00:00:00Z',
      updated_at: '2026-10-14T00:00:00Z',
    })
}

test('여행 지도: 날짜별 색 핀과 동선을 그리고, 날짜를 골라 보고, 핀에서 그날 쪽으로 간다', async ({
  page,
}, info) => {
  await fakeOsm(page)
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedPlaces(db, String(trip.id))
  await page.goto(`/trips/${trip.id}/map`)

  const map = page.getByRole('region', { name: /^여행 지도/ })
  const pins = map.locator('.leaflet-marker-icon')
  await expect(pins).toHaveCount(5)
  // 날짜마다 방문 순서대로 이은 선 (DAY 1, DAY 2)
  await expect(map.locator('path.leaflet-interactive')).toHaveCount(2)
  await expect(map.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()
  // 위치 없는 장소는 번호만 세고 핀은 없다 (우메다 공중정원은 3번째)
  await expect(
    map.getByRole('button', { name: 'DAY 2 · 3번째 우메다 공중정원' }).locator('[aria-hidden]'),
  ).toHaveText('3')
  await expect(page.getByText('위치를 꽂지 않은 장소 1곳은 지도에 보이지 않아요.')).toBeVisible()
  await page.screenshot({
    path: `test-results/shots/m3-${info.project.name}-trip-map.png`,
    fullPage: true,
  })

  // 날짜 고르기: 지도와 아래 칸이 그날만 보인다
  const filter = page.getByRole('group', { name: '날짜 고르기' })
  await filter.getByRole('button', { name: /DAY 2/ }).click()
  await expect(filter.getByRole('button', { name: /DAY 2/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(page).toHaveURL(/\?day=2026-10-15$/)
  await expect(pins).toHaveCount(2)
  await expect(map.locator('path.leaflet-interactive')).toHaveCount(1)
  await expect(page.getByRole('region', { name: /^DAY 1 ·/ })).toHaveCount(0)
  await expect(page.getByRole('region', { name: /^DAY 2 ·/ })).toBeVisible()

  // 키보드: 핀에 포커스를 두고 Enter로 열면 장소 정보와 그날 쪽 링크
  await map.getByRole('button', { name: 'DAY 2 · 1번째 오사카성' }).focus()
  await page.keyboard.press('Enter')
  const popup = map.locator('.leaflet-popup')
  await expect(popup).toContainText('오사카성')
  await expect(popup).toContainText('DAY 2 · 1번째 · 10:00')
  await expect(popup).toContainText('천수각 꼭대기 바람')
  await popup.getByRole('link', { name: 'DAY 2 쪽 펼치기' }).click()
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[1]}$`))

  // 뒤로 오면 고른 날짜가 그대로
  await page.goBack()
  await expect(page).toHaveURL(/\?day=2026-10-15$/)
  await filter.getByRole('button', { name: '모든 날' }).click()
  await expect(pins).toHaveCount(5)
})

test('여행 지도: 촬영 위치가 있는 사진을 사진 표시로 꽂고, 누르면 사진과 그날 쪽 링크', async ({
  page,
}, info) => {
  await fakeOsm(page)
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  const days = db.tables.tn_days.filter((d) => d.trip_id === trip.id)
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  )
  const photo = (i: number, dayIndex: number, caption: string, at: [number, number] | null) => {
    const thumb = `${FAKE_USER.id}/${trip.id}/p${i}_thumb.webp`
    db.files.set(thumb, { body: png, contentType: 'image/png' })
    db.tables.tn_photos.push({
      id: `photo-${i}`,
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      day_id: days[dayIndex].id,
      storage_path: `${FAKE_USER.id}/${trip.id}/p${i}.webp`,
      thumb_path: thumb,
      position: i,
      caption,
      width: 1,
      height: 1,
      taken_at: null,
      camera: null,
      f_number: null,
      exposure_time: null,
      iso: null,
      lat: at?.[0] ?? null,
      lng: at?.[1] ?? null,
    })
  }
  photo(0, 0, '도톤보리 간판', [34.6687, 135.5013])
  photo(1, 1, '천수각', [34.6873, 135.5259])
  photo(2, 1, '위치 없는 사진', null)
  await page.goto(`/trips/${trip.id}/map`)

  // 장소 핀이 없어도 사진이 있으면 지도를 보여 준다
  const map = page.getByRole('region', { name: /^여행 지도/ })
  await expect(map.locator('.leaflet-marker-icon')).toHaveCount(2)
  const first = map.getByRole('button', { name: 'DAY 1 사진 · 도톤보리 간판' })
  await expect(first).toBeVisible()
  await expect
    .poll(() => first.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1)
  await page.screenshot({ path: `test-results/shots/map-photos-${info.project.name}.png` })

  // 날짜를 고르면 그날 사진만
  await page
    .getByRole('group', { name: '날짜 고르기' })
    .getByRole('button', { name: /DAY 2/ })
    .click()
  await expect(map.locator('.leaflet-marker-icon')).toHaveCount(1)

  // 키보드로 열면 사진, 설명, 그날 쪽 링크
  await map.getByRole('button', { name: 'DAY 2 사진 · 천수각' }).focus()
  await page.keyboard.press('Enter')
  const popup = map.locator('.leaflet-popup')
  await expect(popup.getByRole('img', { name: '천수각' })).toBeVisible()
  await popup.getByRole('link', { name: 'DAY 2 쪽 펼치기' }).click()
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[1]}$`))
})

test('여행 지도: 위치를 꽂은 장소가 없으면 안내한다', async ({ page }) => {
  await fakeOsm(page)
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/map`)
  await expect(page.getByText(/아직 적은 장소가 없어요\. 아래에서 장소를 더하고/)).toBeVisible()
  await expect(page.getByRole('region', { name: /^여행 지도/ })).toHaveCount(0)
})

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 오늘의 동선 작은 지도에 번호 핀을 잇고, 누르면 지도 화면에서 그날을 연다`, async ({
    page,
  }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    let tiles = 0
    await page.route('https://tile.openstreetmap.org/**', (route) => {
      tiles++
      return route.fulfill({ contentType: 'image/png', body: TILE })
    })
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    seedPlaces(db, String(trip.id))
    await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)

    const section = page.getByRole('region', { name: '오늘의 동선' })
    const mini = section.getByRole('link', { name: '오늘의 동선을 지도에서 크게 보기' })
    await expect(mini).toBeVisible()
    // 위치가 있는 두 곳만 핀 (편의점은 번호만 세어 우메다 공중정원이 3번)
    const pins = mini.locator('span[aria-hidden="true"]')
    await expect(pins).toHaveText(['1', '3'])
    await expect(pins.last()).toHaveAttribute('data-last', '')
    // 핀 두 개는 상자 안, 서로 다른 자리 (글꼴이 다 들어온 뒤 한 번에 잽니다)
    await page.evaluate(() => document.fonts.ready)
    const m = await mini.evaluate((el) => {
      const box = el.getBoundingClientRect()
      const pins = [...el.querySelectorAll('span[aria-hidden="true"]')].map((p) =>
        p.getBoundingClientRect(),
      )
      return {
        height: box.height,
        inside: pins.every(
          (p) =>
            p.left >= box.left - 0.5 &&
            p.right <= box.right + 0.5 &&
            p.top >= box.top - 0.5 &&
            p.bottom <= box.bottom + 0.5,
        ),
        gap: Math.hypot(pins[0].x - pins[1].x, pins[0].y - pins[1].y),
      }
    })
    expect(m.height).toBeCloseTo(118, 0)
    expect(m.inside).toBe(true)
    expect(m.gap).toBeGreaterThan(30)
    // 날짜별 쪽에서는 지도 타일을 불러오지 않는다
    expect(tiles).toBe(0)
    await section.screenshot({
      path: `test-results/shots/m3-${info.project.name}-${theme}-mini-route.png`,
    })

    await mini.click()
    await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/map[?]day=${DATES[1]}$`))
    await expect(
      page.getByRole('group', { name: '날짜 고르기' }).getByRole('button', { name: /DAY 2/ }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

test('위치를 꽂은 장소가 없으면 작은 지도를 두지 않는다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await expect(section.getByText('아직 적은 장소가 없어요.')).toBeVisible()
  await expect(section.getByRole('link')).toHaveCount(0)
})
