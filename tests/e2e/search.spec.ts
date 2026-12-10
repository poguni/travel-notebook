import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']

/** 오사카 여행(기록·장소·일정 각 하나씩 "오사카")과 교토 여행 */
function seed(db: FakeDb) {
  const osaka = seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카 2박 3일', destination: '오사카', start_date: DATES[0], end_date: DATES[2] },
    DATES,
  )
  const kyoto = seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '교토 당일치기',
      destination: '교토',
      start_date: '2026-11-01',
      end_date: '2026-11-01',
    },
    ['2026-11-01'],
  )
  const days = db.tables.tn_days
  const day2 = days.find((d) => d.trip_id === osaka.id && d.date === DATES[1])!
  day2.lines = ['오사카성 앞에서 타코야키', '도톤보리 밤 산책']
  days.find((d) => d.trip_id === kyoto.id)!.lines = ['교토역 우동이 맛있었다']
  const now = new Date().toISOString()
  db.tables.tn_places.push({
    id: 'place-1',
    user_id: FAKE_USER.id,
    trip_id: osaka.id,
    day_id: day2.id,
    name: '오사카성',
    lat: null,
    lng: null,
    visit_order: 0,
    visit_time: null,
    memo: null,
    created_at: now,
    updated_at: now,
  })
  db.tables.tn_plans.push({
    id: 'plan-1',
    user_id: FAKE_USER.id,
    trip_id: osaka.id,
    date: DATES[2],
    time: null,
    place_id: null,
    memo: null,
    done: false,
    title: '오사카 쇼핑',
    created_at: now,
    updated_at: now,
  })
  return { osaka, kyoto }
}

test('세 줄 기록의 한 단어로 찾고, 결과를 누르면 그날 쪽이 열리고, 뒤로 가면 결과가 남아 있다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const { osaka } = seed(db)
  await page.goto('/search')
  await expect(page.getByRole('heading', { level: 1, name: '검색' })).toBeVisible()
  const box = page.getByRole('searchbox', { name: '검색어' })
  await expect(box).toBeFocused()

  await box.fill('타코야키')
  await page.getByRole('button', { name: '찾기' }).click()
  await expect(page).toHaveURL(/\/search\?q=%ED%83%80/)
  await expect(page.getByRole('status')).toHaveText('‘타코야키’로 1개를 찾았어요.')
  const lines = page.getByRole('region', { name: /^세 줄 기록/ })
  const hit = lines.getByRole('link', { name: /오사카성 앞에서 타코야키/ })
  await expect(hit).toContainText('오사카 2박 3일 · 10.15 (목)')
  await expect(hit.locator('mark')).toHaveText('타코야키')

  await hit.click()
  await expect(page).toHaveURL(`/trips/${osaka.id}/days/${DATES[1]}`)
  await expect(page.getByRole('textbox').first()).toHaveValue('오사카성 앞에서 타코야키')

  await page.goBack()
  await expect(page.getByRole('searchbox', { name: '검색어' })).toHaveValue('타코야키')
  await expect(page.getByRole('status')).toHaveText('‘타코야키’로 1개를 찾았어요.')
})

test('여행·기록·장소·일정을 한 번에 찾아 종류별로 묶고, 종류마다 알맞은 곳으로 간다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const { osaka } = seed(db)
  await page.goto('/search?q=' + encodeURIComponent('오사카'))
  await expect(page.getByRole('status')).toHaveText('‘오사카’로 4개를 찾았어요.')
  const groups = page.getByRole('region')
  await expect(groups).toHaveText([/^여행 1/, /^세 줄 기록 1/, /^장소 1/, /^일정 1/])
  // 다른 여행(교토)은 나오지 않는다
  await expect(page.getByText('교토')).toHaveCount(0)

  const trip = page.getByRole('region', { name: /^여행/ }).getByRole('link')
  await expect(trip).toHaveText(/오사카 2박 3일 · 오사카\s*여행 표지/)
  await expect(trip).toHaveAttribute('href', `/trips/${osaka.id}`)
  await expect(page.getByRole('region', { name: /^장소/ }).getByRole('link')).toHaveAttribute(
    'href',
    `/trips/${osaka.id}/days/${DATES[1]}`,
  )
  const plan = page.getByRole('region', { name: /^일정/ }).getByRole('link')
  await expect(plan).toContainText('10.16 (금)')
  await plan.click()
  await expect(page).toHaveURL(`/trips/${osaka.id}/plans`)
  await expect(page.getByRole('heading', { level: 1, name: '일정' })).toBeVisible()
})

test('맞는 기록이 없으면 알려 주고, 검색어를 비우면 결과를 지운다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  seed(db)
  await page.goto('/search')
  const box = page.getByRole('searchbox', { name: '검색어' })
  await box.fill('  삿포로 ')
  await box.press('Enter')
  await expect(page.getByRole('status')).toHaveText('‘삿포로’와 맞는 기록이 없어요.')
  await expect(page.getByRole('region')).toHaveCount(0)
  await expect(box).toHaveValue('삿포로')

  await box.fill('')
  await box.press('Enter')
  await expect(page).toHaveURL(/\/search$/)
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('검색에 실패하면 다시 시도할 수 있다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  seed(db)
  let fail = true
  await page.route('**/rest/v1/rpc/tn_search', (route) =>
    fail ? route.fulfill({ status: 500, body: '{}' }) : route.fallback(),
  )
  await page.goto('/search?q=' + encodeURIComponent('오사카'))
  await expect(page.getByRole('alert')).toContainText('검색하지 못했어요.')
  fail = false
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('status')).toHaveText('‘오사카’로 4개를 찾았어요.')
})

test('책장에서 검색으로 갈 수 있다 (데스크탑은 사이드바, 그 밖에는 상단 버튼)', async ({
  page,
}) => {
  await loginAsFakeUser(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '내 책장' })).toBeVisible()
  // 데스크탑은 사이드바 메뉴, 스마트폰·태블릿은 머리글 오른쪽 위 버튼 (보이는 것은 하나뿐)
  const link = page.getByRole('link', { name: '검색', exact: true })
  await expect(link).toHaveCount(1)
  await link.click()
  await expect(page).toHaveURL('/search')
  await expect(page.getByRole('searchbox', { name: '검색어' })).toBeFocused()
})

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 검색 결과`, async ({ page }, info) => {
    const { db } = await loginAsFakeUser(page, theme)
    seed(db)
    await page.goto('/search?q=' + encodeURIComponent('오사카'))
    await expect(page.getByRole('status')).toHaveText('‘오사카’로 4개를 찾았어요.')
    await page.screenshot({
      path: `test-results/shots/m6-${info.project.name}-${theme}-search.png`,
      fullPage: true,
    })
  })
