import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 여행 수첩과 오가기: 기록 목록에서 연결된 여행 표지로, 여행 표지에서 그 여행의 기록 지도로

let n = 0
function visit(atlas: string, code: string, year: number, tripId: string | null) {
  n++
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    user_id: FAKE_USER.id,
    atlas,
    region_code: code,
    year,
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: tripId,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    fill_color: null,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  }
}

function seed(db: FakeDb) {
  const sea = seedTrip(
    db,
    FAKE_USER.id,
    { title: '남쪽 바다 여행', start_date: '2025-04-03', end_date: '2025-04-04' },
    ['2025-04-03', '2025-04-04'],
  )
  const tokyo = seedTrip(
    db,
    FAKE_USER.id,
    { title: '도쿄 여행', start_date: '2024-08-01', end_date: '2024-08-02' },
    ['2024-08-01', '2024-08-02'],
  )
  const empty = seedTrip(
    db,
    FAKE_USER.id,
    { title: '빈 여행', start_date: '2023-01-01', end_date: '2023-01-01' },
    ['2023-01-01'],
  )
  db.tables.tn_visits.push(
    visit('korea', '26', 2025, String(sea.id)), // 부산
    visit('seoul', '11140', 2025, String(sea.id)), // 중구
    visit('world', 'JP', 2024, String(tokyo.id)),
    visit('seoul', '11680', 2019, null), // 강남구 (여행 연결 없음)
  )
  return { sea: String(sea.id), tokyo: String(tokyo.id), empty: String(empty.id) }
}

const visited = (page: Page) => page.locator('path[data-region][data-visited]')
const tabs = (page: Page) => page.getByRole('navigation', { name: '지도 고르기' })

test('여행 표지에서 그 여행의 기록 지도로 가고, 기록에서 다시 여행 표지로 돌아온다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const ids = seed(db)

  // 시·군과 서울 구 기록이 있는 여행은 우리나라 지도로 엽니다
  await page.goto(`/trips/${ids.sea}`)
  await page.getByRole('link', { name: '이 여행의 기록 지도 (기록 2개)' }).click()
  await expect(page).toHaveURL(new RegExp(`/records/korea\\?trip=${ids.sea}$`))
  await expect(page.getByText('남쪽 바다 여행의 기록만 보는 중')).toBeVisible()
  await expect(page.getByText('우리나라 161개 시·군 중 2곳')).toBeVisible()
  await expect(page.locator('path[data-region="26"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('path[data-region="11"]')).toHaveAttribute('data-visited', 'true')
  // 연도 막대도 이 여행의 해만
  await expect(
    page
      .getByRole('group', { name: '연도별 보기' })
      .getByRole('button', { name: /^(전체|\d{4}년)$/ }),
  ).toHaveText(['전체', '2025년'])

  // 지도 탭을 바꿔도 이 여행의 기록만 봅니다 (여행과 상관없는 강남구는 빠짐)
  await tabs(page).getByRole('link', { name: '서울' }).click()
  await expect(page).toHaveURL(new RegExp(`/records/seoul\\?trip=${ids.sea}$`))
  await expect(page.getByText('서울 25개 구 중 1곳')).toBeVisible()
  await expect(visited(page)).toHaveCount(1)
  await expect(page.locator('path[data-region="11680"]')).not.toHaveAttribute(
    'data-visited',
    'true',
  )

  // 기록 목록에서 연결된 여행 표지로
  await page.getByRole('button', { name: /^중구/ }).click()
  await expect(page).toHaveURL(new RegExp(`trip=${ids.sea}`))
  await page.getByRole('link', { name: '남쪽 바다 여행 수첩 펼치기' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${ids.sea}$`))
  await expect(page.getByRole('heading', { name: '남쪽 바다 여행', level: 1 })).toBeVisible()

  // 알림 띠의 단추: 수첩 펼치기, 모든 기록 보기
  await page.goBack()
  await page.getByRole('button', { name: '지역 목록' }).click()
  await page.getByRole('link', { name: '수첩 펼치기', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${ids.sea}$`))
  await page.goto(`/records/seoul?trip=${ids.sea}`)
  await page.getByRole('button', { name: '모든 기록 보기' }).click()
  await expect(page).toHaveURL(/\/records\/seoul$/)
  await expect(page.getByText('남쪽 바다 여행의 기록만 보는 중')).toHaveCount(0)
  await expect(page.getByText('서울 25개 구 중 2곳')).toBeVisible()
  expect(db.tables.tn_visits).toHaveLength(4)
})

test('나라 기록이 있는 여행은 세계 지도로, 기록이 없는 여행은 단추를 보이지 않는다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const ids = seed(db)
  await page.goto(`/trips/${ids.tokyo}`)
  await page.getByRole('link', { name: '이 여행의 기록 지도 (기록 1개)' }).click()
  await expect(page).toHaveURL(new RegExp(`/records/world\\?trip=${ids.tokyo}$`))
  await expect(page.getByText('도쿄 여행의 기록만 보는 중')).toBeVisible()
  await expect(page.getByText('세계 234개 나라·지역 중 1곳')).toBeVisible()
  await expect(page.locator('path[data-region="JP"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('path[data-region="KR"]')).not.toHaveAttribute('data-visited', 'true')
  // 이 여행에서 기록하지 않은 지도로 가면 알려 줍니다
  await tabs(page).getByRole('link', { name: '서울' }).click()
  await expect(page.getByText('이 여행에는 이 지도에 남긴 기록이 없어요.')).toBeVisible()

  await page.goto(`/trips/${ids.empty}`)
  await expect(page.getByRole('link', { name: '여행기록에 담기' })).toBeVisible()
  await expect(page.getByRole('link', { name: /이 여행의 기록 지도/ })).toHaveCount(0)
})

for (const theme of ['paper', 'voyage', 'mallang'] as const) {
  test(`${theme} 테마: 여행 기록 지도 화면이 접근성 규칙을 지키고 가로 스크롤이 없다`, async ({
    page,
  }) => {
    const { db } = await loginAsFakeUser(page, theme)
    const ids = seed(db)
    await page.goto(`/records/korea?trip=${ids.sea}`)
    await expect(page.getByText('남쪽 바다 여행의 기록만 보는 중')).toBeVisible()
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
      path: `test-results/shots/trip-records-${test.info().project.name}-${theme}.png`,
    })
  })
}

test('여행 표지의 여행기록 단추 둘은 데스크톱에서 한 줄에 놓이고, 좁으면 다음 줄로 내려간다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const ids = seed(db)
  await page.goto(`/trips/${ids.sea}`)
  const map = page.getByRole('link', { name: /이 여행의 기록 지도/ })
  const add = page.getByRole('link', { name: '여행기록에 담기' })
  await expect(map).toBeVisible()
  const a = (await map.boundingBox())!
  const b = (await add.boundingBox())!
  if (page.viewportSize()!.width >= 1024) {
    expect(Math.abs(a.y - b.y)).toBeLessThan(1)
    expect(b.x).toBeGreaterThan(a.x + a.width)
  }
  await page.screenshot({
    path: `test-results/shots/cover-record-links-${test.info().project.name}.png`,
  })
})
