import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 여행 한 장 요약: 대표 사진 3장, 동선 지도, 총 경비, 날씨를 카드 이미지로

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17']
const COLORS = ['#e07a5f', '#3d85c6', '#81b29a', '#f2cc8f', '#6d597a']
/** 바탕 지도 타일 대신 쓰는 1px 그림 (실제 OpenStreetMap처럼 다른 주소에서 그려도 되게 허용) */
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)
const tiles: string[] = []
async function serveTiles(page: Page, ok: boolean) {
  tiles.length = 0
  await page.route('https://tile.openstreetmap.org/**', (route, req) => {
    tiles.push(new URL(req.url()).pathname)
    return ok
      ? route.fulfill({
          contentType: 'image/png',
          headers: { 'access-control-allow-origin': '*' },
          body: TILE,
        })
      : route.abort()
  })
}

const svg = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/></svg>`,
  )

function seed(db: FakeDb) {
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '오사카 3박 4일',
      destination: '오사카, 일본',
      start_date: DATES[0],
      end_date: DATES[3],
    },
    DATES,
  )
  const days = db.tables.tn_days.filter((d) => d.trip_id === trip.id)
  ;['sunny', 'sunny', 'rain', null].forEach((w, i) => (days[i].weather = w))
  days[0].lines = ['오사카성에 올랐다.', '', '']
  // 사진: 첫날 2장, 둘째·셋째·넷째 날 1장씩 → 처음 고르는 것은 첫날·셋째 날·넷째 날의 첫 사진
  const owner = [0, 0, 1, 2, 3]
  COLORS.forEach((color, i) => {
    const thumb = `${FAKE_USER.id}/t/s${i}_thumb800.webp`
    db.files.set(thumb, { body: svg(color), contentType: 'image/svg+xml' })
    db.tables.tn_photos.push({
      id: `photo-${i}`,
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      day_id: days[owner[i]].id,
      storage_path: `${FAKE_USER.id}/t/s${i}.webp`,
      thumb_path: thumb,
      position: i,
      caption: null,
      width: 400,
      height: 300,
      taken_at: null,
      camera: null,
      f_number: null,
      exposure_time: null,
      iso: null,
      lat: null,
      lng: null,
      created_at: new Date().toISOString(),
    })
  })
  const place = (id: string, day: number, order: number, lat: number | null, lng: number | null) =>
    db.tables.tn_places.push({
      id,
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      day_id: days[day].id,
      name: id,
      lat,
      lng,
      visit_order: order,
      visit_time: null,
      memo: null,
      created_at: '2026-10-14T00:00:00Z',
      updated_at: '2026-10-14T00:00:00Z',
    })
  place('오사카성', 0, 0, 34.687, 135.526)
  place('도톤보리', 0, 1, 34.669, 135.501)
  place('교토역', 1, 0, 34.985, 135.758)
  place('어딘가', 2, 0, null, null)
  const now = new Date().toISOString()
  for (const [i, [amount, currency, rate]] of [
    [10000, 'JPY', 9.2],
    [35000, 'KRW', 1],
  ].entries())
    db.tables.tn_expenses.push({
      id: `exp-${i}`,
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      date: DATES[0],
      category: 'food',
      amount,
      currency_code: currency,
      rate_to_krw: rate,
      title: null,
      payment: 'card',
      created_at: now,
      updated_at: now,
    })
  return String(trip.id)
}

test('여행 표지에서 한 장 요약으로 가면 사진·동선·경비·날씨가 담긴 카드를 그리고 이미지로 저장한다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  await serveTiles(page, true)
  const id = seed(db)
  await page.goto(`/trips/${id}`)
  await page.getByRole('link', { name: '한 장 요약' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${id}/summary$`))
  await expect(page.getByRole('heading', { level: 1, name: '한 장 요약' })).toBeVisible()

  // 총 경비 = 10000 × 9.2 + 35000 = 127,000원, 날씨는 많이 찍은 순서
  const card = page.getByRole('img', { name: /한 장 요약/ })
  await expect(card).toHaveAttribute('aria-label', /총 경비 127,000원/)
  await expect(card).toHaveAttribute('aria-label', /맑음 2일, 비 1일/)
  await expect(card).toHaveAttribute('aria-label', /장소 4곳/)
  await expect(page.getByRole('status').filter({ hasText: '카드를 그리는 중' })).toHaveCount(0)
  // 동선 바탕은 OpenStreetMap 지도 (오사카·교토가 함께 들어오는 확대 단계의 타일)
  await expect(card).toHaveAttribute('data-map', 'osm')
  expect(tiles.length).toBeGreaterThan(0)
  expect(tiles.every((t) => /^\/(9|10|11)\//.test(t))).toBe(true)

  // 처음 고른 사진: 여행 처음·가운데·끝 (첫날·셋째 날·넷째 날)
  const picker = page.getByRole('region', { name: /대표 사진 고르기/ })
  const pressed = picker.getByRole('button', { pressed: true })
  await expect(pressed).toHaveCount(3)
  await expect(page.getByRole('heading', { name: '대표 사진 고르기 (3/3)' })).toBeVisible()
  for (const n of [1, 4, 5])
    await expect(picker.getByRole('button', { name: `사진 ${n}`, exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

  // 첫 사진 칸에 첫날 사진 색이 그려졌다 (다른 주소의 사진이어도 캔버스에 그릴 수 있음)
  const pixel = () =>
    page.locator('canvas').evaluate((c: HTMLCanvasElement) => {
      const d = c.getContext('2d')!.getImageData(200, 400, 1, 1).data
      return `${d[0]},${d[1]},${d[2]}`
    })
  await expect.poll(pixel).toBe('224,122,95')

  // 3장이 찼을 때는 더 고르지 못하고, 하나를 빼면 다른 사진을 고를 수 있다
  await picker.getByRole('button', { name: '사진 2', exact: true }).click()
  await expect(pressed).toHaveCount(3)
  await picker.getByRole('button', { name: '사진 1', exact: true }).click()
  await picker.getByRole('button', { name: '사진 2', exact: true }).click()
  await expect(page.getByRole('heading', { name: '대표 사진 고르기 (3/3)' })).toBeVisible()
  // 고른 순서대로 실리므로 이제 첫 칸은 셋째 날 사진(사진 4)
  await expect.poll(pixel).toBe('242,204,143')

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '이미지로 저장' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('오사카 3박 4일 - 한 장 요약.png')
  await expect(page.getByRole('status').filter({ hasText: '이미지를 저장했어요' })).toBeVisible()

  const a11y = await new AxeBuilder({ page }).analyze()
  expect(a11y.violations).toEqual([])
})

test('사진·장소·경비가 없어도 카드를 그린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '빈 여행', start_date: DATES[0], end_date: DATES[0] },
    [DATES[0]],
  )
  await page.goto(`/trips/${trip.id}/summary`)
  await expect(page.getByText('이 여행에는 아직 사진이 없어요', { exact: false })).toBeVisible()
  await expect(
    page.getByRole('img', { name: /총 경비 0원. 날씨 기록 없음. 장소 0곳/ }),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: '이미지로 저장' })).toBeEnabled()
})

test('지도 타일을 받지 못하면 앱에 있는 경계 지도를 바탕으로 동선을 그린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  await serveTiles(page, false)
  const id = seed(db)
  await page.goto(`/trips/${id}/summary`)
  const card = page.getByRole('img', { name: /한 장 요약/ })
  await expect(card).toHaveAttribute('data-map', 'atlas')
  await expect(page.getByRole('button', { name: '이미지로 저장' })).toBeEnabled()
})
