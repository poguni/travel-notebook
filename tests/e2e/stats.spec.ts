import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

/**
 * 오사카(2026, 3일, 엔화)와 제주(2025, 2일, 원화).
 * 기대 수치: 여행 2번 · 5일 · 다녀온 나라 0개(여행기록 없음) · 장소 2곳 · 쓴 쪽 3쪽(기록 2 + 사진만 1) · 사진 1장,
 * 지출 9,200 + 4,600 + 120,000 = 133,800원, 날씨 맑음 3 · 비 1, 기분 최고 2 · 좋음 1
 */
function seed(db: FakeDb) {
  const osaka = seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '오사카 2박 3일',
      destination: '오사카',
      start_date: '2026-10-14',
      end_date: '2026-10-16',
      currency_code: 'JPY',
      exchange_rate: 9.2,
    },
    ['2026-10-14', '2026-10-15', '2026-10-16'],
  )
  const jeju = seedTrip(
    db,
    FAKE_USER.id,
    { title: '제주 1박', destination: '제주', start_date: '2025-05-01', end_date: '2025-05-02' },
    ['2025-05-01', '2025-05-02'],
  )
  const day = (trip: unknown, date: string) =>
    db.tables.tn_days.find((d) => d.trip_id === trip && d.date === date)!
  Object.assign(day(osaka.id, '2026-10-14'), { lines: ['좋았다'], weather: 'sunny', mood: 5 })
  Object.assign(day(osaka.id, '2026-10-15'), { lines: ['  '], weather: 'sunny', mood: 4 })
  Object.assign(day(osaka.id, '2026-10-16'), { weather: 'rain' })
  Object.assign(day(jeju.id, '2025-05-01'), { lines: ['바다'], weather: 'sunny', mood: 5 })
  const now = new Date().toISOString()
  const common = { user_id: FAKE_USER.id, created_at: now, updated_at: now }
  db.tables.tn_photos.push({
    ...common,
    id: 'photo-1',
    trip_id: osaka.id,
    day_id: day(osaka.id, '2026-10-15').id,
    storage_path: 'x.webp',
    thumb_path: 'x-thumb.webp',
    position: 0,
  })
  for (const name of ['오사카성', '도톤보리'])
    db.tables.tn_places.push({
      ...common,
      id: `place-${name}`,
      trip_id: osaka.id,
      day_id: day(osaka.id, '2026-10-14').id,
      name,
    })
  const spend = (trip: unknown, category: string, amount: number, currency: string, rate: number) =>
    db.tables.tn_expenses.push({
      ...common,
      id: `exp-${db.tables.tn_expenses.length + 1}`,
      trip_id: trip,
      date: '2026-10-14',
      category,
      title: null,
      amount,
      currency_code: currency,
      rate_to_krw: rate,
      payment: 'card',
    })
  spend(osaka.id, 'food', 1000, 'JPY', 9.2)
  spend(osaka.id, 'shopping', 500, 'JPY', 9.2)
  spend(jeju.id, 'lodging', 120000, 'KRW', 1)
  return { osaka, jeju }
}

const tile = (page: Page, label: string) =>
  page.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) })

test('요약 수치, 연도별 여행, 경비 비율, 날씨·기분 분포를 보여 준다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const { osaka, jeju } = seed(db)
  await page.goto('/stats')
  await expect(page.getByRole('heading', { level: 1, name: '통계' })).toBeVisible()

  for (const [label, value] of [
    ['여행', '2번'],
    ['여행한 날', '5일'],
    ['다녀온 나라', '0개'],
    ['방문 장소', '2곳'],
    ['쓴 쪽', '3쪽'],
    ['사진', '1장'],
  ])
    await expect(tile(page, label).locator('dd')).toHaveText(value)

  await expect(page.getByText('가장 긴 여행은')).toHaveText(
    '가장 긴 여행은 오사카 2박 3일 (3일)이에요.',
  )
  await expect(page.getByRole('link', { name: '오사카 2박 3일' }).first()).toHaveAttribute(
    'href',
    `/trips/${osaka.id}`,
  )

  const years = page.getByRole('list', { name: '연도별 여행 횟수와 날 수' }).getByRole('listitem')
  await expect(years).toHaveText([/2026년\s*1번 · 3일/, /2025년\s*1번 · 2일/])

  const money = page.getByRole('region', { name: '경비' })
  await expect(money).toContainText('133,800원')
  await expect(money.getByRole('list', { name: '분류별 지출' }).getByRole('listitem')).toHaveText([
    /식비\s*9,200원 · 7%/,
    /숙박\s*120,000원 · 90%/,
    /쇼핑\s*4,600원 · 3%/,
  ])
  const byTrip = money.getByRole('list', { name: '여행별 지출' })
  await expect(byTrip.getByRole('listitem')).toHaveText([
    /제주 1박\s*120,000원/,
    /오사카 2박 3일\s*13,800원/,
  ])
  await expect(byTrip.getByRole('link', { name: '제주 1박' })).toHaveAttribute(
    'href',
    `/trips/${jeju.id}/expenses`,
  )

  const mood = page.getByRole('region', { name: '날씨·기분' })
  await expect(mood).toContainText('가장 많았던 날씨는 맑음 (3일)이에요.')
  await expect(mood.getByRole('list', { name: '날씨별 날 수' }).getByRole('listitem')).toHaveText([
    /맑음\s*3일/,
    /비\s*1일/,
  ])
  await expect(mood.getByRole('list', { name: '기분별 날 수' }).getByRole('listitem')).toHaveText([
    /최고\s*2일/,
    /좋음\s*1일/,
    /보통\s*0일/,
    /그저 그럼\s*0일/,
    /지침\s*0일/,
  ])
})

test('여행이 없으면 안내하고, 지출·도장이 없으면 그 칸에서 알려 준다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  await page.goto('/stats')
  await expect(page.getByText('아직 셀 여행이 없어요')).toBeVisible()
  await page.getByRole('link', { name: '책장으로 가기' }).click()
  await expect(page).toHaveURL('/')

  seedTrip(db, FAKE_USER.id, { title: '부산', start_date: '2026-01-01', end_date: '2026-01-01' }, [
    '2026-01-01',
  ])
  await page.goto('/stats')
  await expect(tile(page, '여행').locator('dd')).toHaveText('1번')
  await expect(tile(page, '다녀온 나라').locator('dd')).toHaveText('0개')
  await expect(page.getByText('아직 적은 지출이 없어요.')).toBeVisible()
  await expect(page.getByText('쪽에 날씨 도장을 찍으면 여기에 모여요.')).toBeVisible()
  await expect(page.getByText('쪽에 기분 도장을 찍으면 여기에 모여요.')).toBeVisible()
})

test('통계를 불러오지 못하면 다시 시도할 수 있다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  seed(db)
  let fail = true
  await page.route('**/rest/v1/rpc/tn_stats', (route) =>
    fail ? route.fulfill({ status: 500, body: '{}' }) : route.fallback(),
  )
  await page.goto('/stats')
  await expect(page.getByRole('alert')).toContainText('통계를 불러오지 못했어요.')
  fail = false
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(tile(page, '여행').locator('dd')).toHaveText('2번')
})

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 통계 화면`, async ({ page }, info) => {
    const { db } = await loginAsFakeUser(page, theme)
    seed(db)
    await page.goto('/stats')
    await expect(page.getByText('133,800원')).toBeVisible()
    await page.screenshot({
      path: `test-results/shots/m6-${info.project.name}-${theme}-stats.png`,
      fullPage: true,
    })
  })

function visit(atlas: string, region_code: string, i: number, year = 2024) {
  return {
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    user_id: FAKE_USER.id,
    atlas,
    region_code,
    year,
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    fill_color: null,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  }
}

test('여행기록 요약: 세계·우리나라·서울에 다녀온 수와 작은 세계 지도를 기록으로 센다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  seed(db) // 여행지 문구(오사카, 제주)는 나라 수에 들어가지 않습니다
  db.tables.tn_visits.push(
    ...[
      visit('seoul', '11680', 0),
      visit('seoul', '11680', 1, 2025), // 같은 구를 두 번 가도 한 곳
      visit('seoul', '11440', 2),
      visit('korea', '26', 3),
      visit('world', 'JP', 4),
      visit('world', 'FR', 5),
    ],
  )
  await page.goto('/stats')
  const card = page.getByRole('region', { name: '다녀온 곳' })
  // 서울 구는 우리나라의 '서울'로, 우리나라 기록은 세계의 '대한민국'으로 올려 셉니다
  await expect(card).toContainText('세계 3개 나라 · 우리나라 2개 시·군 · 서울 2개 구')
  await expect(card.getByRole('img', { name: '다녀온 나라 3곳을 칠한 세계 지도' })).toBeVisible()
  await expect(card.locator('path[data-visited]')).toHaveCount(3)
  await expect(tile(page, '다녀온 나라').locator('dd')).toHaveText('3개')
  await card.getByRole('link', { name: '여행기록 지도 보기' }).click()
  await expect(page).toHaveURL(/\/records\/world$/)
})

test('여행기록이 없으면 0으로 보이고 여행기록 화면으로 안내한다 (여행이 없어도 보인다)', async ({
  page,
}) => {
  await loginAsFakeUser(page)
  await page.goto('/stats')
  const card = page.getByRole('region', { name: '다녀온 곳' })
  await expect(card).toContainText('세계 0개 나라 · 우리나라 0개 시·군 · 서울 0개 구')
  await expect(card.locator('path[data-visited]')).toHaveCount(0)
  await card.getByRole('link', { name: '여행기록 남기러 가기' }).click()
  await expect(page).toHaveURL(/\/records/)
})

for (const theme of ['paper', 'voyage', 'mallang'] as const) {
  test(`${theme} 테마: 여행기록 요약이 접근성 규칙을 지키고 가로 스크롤이 없다`, async ({
    page,
  }) => {
    const { db } = await loginAsFakeUser(page, theme)
    seed(db)
    db.tables.tn_visits.push(
      ...['JP', 'FR', 'US', 'AU', 'BR', 'EG', 'IT', 'TH'].map((c, i) => visit('world', c, i)),
      visit('korea', '26', 20),
      visit('seoul', '11110', 21),
    )
    await page.goto('/stats')
    const card = page.getByRole('region', { name: '다녀온 곳' })
    await expect(card.locator('path[data-visited]')).toHaveCount(9)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .include('main')
      .analyze()
    expect(
      result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
    ).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false)
    await page.screenshot({
      path: `test-results/shots/stats-records-${test.info().project.name}-${theme}.png`,
      fullPage: true,
    })
  })
}
