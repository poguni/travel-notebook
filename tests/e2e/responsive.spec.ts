import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 7-1 반응형 점검: 모든 화면 × 세 테마 × 세 너비(프로젝트)에서 가로 스크롤이 없는지 보고 화면을 남깁니다.

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)
const DATES = ['2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17']
const LONG = '아주아주긴여행지이름이띄어쓰기없이계속이어지는경우에도화면이밀리지않는지확인'

/** 기록이 고루 찬 여행 하나 (긴 제목·긴 글 포함) */
function seed(db: FakeDb) {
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
  return trip
}

/** 화면 너비를 넘는 요소 (가로 스크롤의 원인) */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth
    if (document.documentElement.scrollWidth <= width) return []
    return [...document.querySelectorAll('body *')]
      .filter((el) => {
        const r = el.getBoundingClientRect()
        return r.width > 0 && r.right > width + 1
      })
      .slice(0, 8)
      .map((el) => `${el.tagName.toLowerCase()}.${el.className}`)
  })
}

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 모든 화면에 가로 스크롤이 없다`, async ({ page }, info) => {
    test.setTimeout(120_000)
    const { db } = await loginAsFakeUser(page, theme)
    await page.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({ contentType: 'image/png', body: PNG }),
    )
    const trip = seed(db)
    const id = String(trip.id)
    const screens: [string, string, string][] = [
      ['bookshelf', '/', '책장'],
      ['new-trip', '/trips/new', '새 여행'],
      ['cover', `/trips/${id}`, String(trip.title)],
      ['day', `/trips/${id}/days/${DATES[0]}`, String(trip.title)],
      ['map', `/trips/${id}/map`, '지도'],
      ['expenses', `/trips/${id}/expenses`, '경비'],
      ['checklist', `/trips/${id}/checklist`, '준비물'],
      ['plans', `/trips/${id}/plans`, '일정'],
      ['trip-settings', `/trips/${id}/settings`, '여행 설정'],
      ['search', `/search?q=${encodeURIComponent('오사카')}`, '검색'],
      ['stats', '/stats', '통계'],
      ['settings', '/settings', '설정'],
      ['not-found', '/no-such-page', '찾을 수 없는 쪽'],
    ]
    const problems: string[] = []
    for (const [name, url, heading] of screens) {
      await page.goto(url)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      // 불러오는 중 문구가 사라질 때까지 (데이터가 그려진 뒤 너비를 잽니다)
      await expect(page.getByText(/불러오는 중|내는 중/)).toHaveCount(0)
      await page.waitForLoadState('networkidle')
      if (heading) await expect(page.locator('main')).toContainText(heading)
      const bad = await overflow(page)
      if (bad.length > 0) problems.push(`${name}: ${bad.join(', ')}`)
      await page.screenshot({
        path: `test-results/shots/m7-${info.project.name}-${theme}-${name}.png`,
        fullPage: true,
      })
    }
    expect(problems).toEqual([])
  })

test('로그인 화면도 가로 스크롤이 없다', async ({ page }, info) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(await overflow(page)).toEqual([])
  await page.screenshot({ path: `test-results/shots/m7-${info.project.name}-login.png` })
})
