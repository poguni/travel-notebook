import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'

// 연도별 보기: 연도를 고르면 그해 다녀온 곳만 지도에 보이고, 연도 막대와 화살표로 넘겨 봅니다.

let n = 0
function visit(atlas: string, code: string, year: number) {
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
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    fill_color: null,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  }
}

const bar = (page: Page) => page.getByRole('group', { name: '연도별 보기' })
const yearBtn = (page: Page, name: string) => bar(page).getByRole('button', { name, exact: true })
const visited = (page: Page) => page.locator('path[data-region][data-visited]')

test('연도를 고르면 그해 기록만 지도에 보이고, 화살표로 넘겨 보며, 지도 탭을 바꿔도 이어진다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  db.tables.tn_visits.push(
    visit('seoul', '11680', 2019), // 강남구
    visit('seoul', '11440', 2023), // 마포구
    visit('seoul', '11680', 2023),
    visit('korea', '26', 2021), // 부산
  )
  await page.goto('/records/seoul')

  // 서울 지도의 막대: 전체 + 서울 기록이 있는 해만
  await expect(bar(page).getByRole('button', { name: /^(전체|\d{4}년)$/ })).toHaveText([
    '전체',
    '2019년',
    '2023년',
  ])
  await expect(yearBtn(page, '전체')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('서울 25개 구 중 2곳')).toBeVisible()
  await expect(bar(page).getByRole('button', { name: '이전 해' })).toBeDisabled()

  await yearBtn(page, '2019년').click()
  await expect(page).toHaveURL(/\/records\/seoul\?year=2019$/)
  await expect(page.getByText('2019년 · 서울 25개 구 중 1곳')).toBeVisible()
  await expect(visited(page)).toHaveCount(1)
  await expect(page.locator('path[data-region="11680"]')).toHaveAttribute('data-visited', 'true')

  await bar(page).getByRole('button', { name: '다음 해' }).click()
  await expect(yearBtn(page, '2023년')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('2023년 · 서울 25개 구 중 2곳')).toBeVisible()
  await expect(visited(page)).toHaveCount(2)
  await expect(bar(page).getByRole('button', { name: '다음 해' })).toBeDisabled()

  // 지역 목록도 그해 기록으로 셉니다. 지역 칸에는 고치기 쉽도록 그 지역의 기록을 모두 보여 줍니다
  await expect(page.getByRole('button', { name: /^강남구\s?1번 · 최근 2023년/ })).toBeVisible()
  await page.getByRole('button', { name: /^강남구/ }).click()
  await expect(page.getByRole('heading', { name: '강남구', level: 2 })).toBeVisible()
  await expect(page.getByRole('button', { name: /기록 고치기$/ })).toHaveCount(2)
  await expect(page).toHaveURL(/region=11680/)
  await expect(page).toHaveURL(/year=2023/)
  await page.getByRole('button', { name: '지역 목록' }).click()
  await expect(page).toHaveURL(/\/records\/seoul\?year=2023$/)

  // 지도 탭을 바꿔도 고른 해가 이어집니다. 우리나라 지도에는 서울 기록이 '서울'로 올라옵니다
  await page
    .getByRole('navigation', { name: '지도 고르기' })
    .getByRole('link', { name: '우리나라' })
    .click()
  await expect(page).toHaveURL(/\/records\/korea\?year=2023$/)
  await expect(yearBtn(page, '2021년')).toBeVisible()
  await expect(page.getByText('2023년 · 우리나라 161개 시·군 중 1곳')).toBeVisible()
  await expect(page.locator('path[data-region="11"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('path[data-region="26"]')).not.toHaveAttribute('data-visited', 'true')

  await bar(page).getByRole('button', { name: '이전 해' }).click()
  await expect(page.getByText('2021년 · 우리나라 161개 시·군 중 1곳')).toBeVisible()
  await expect(page.locator('path[data-region="26"]')).toHaveAttribute('data-visited', 'true')

  // 전체로 돌아가면 주소에서 연도가 빠집니다
  await yearBtn(page, '전체').click()
  await expect(page).toHaveURL(/\/records\/korea$/)
  await expect(page.getByText('우리나라 161개 시·군 중 2곳', { exact: true })).toBeVisible()
  expect(db.tables.tn_visits).toHaveLength(4)
})

test('그해 이 지도에 기록이 없으면 알려 주고, 그 해를 막대에 고른 칸으로 보여 준다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  db.tables.tn_visits.push(visit('seoul', '11680', 2019), visit('korea', '26', 2021))
  await page.goto('/records/seoul?year=2021')
  await expect(page.getByText('2021년에 이 지도에 남긴 기록이 없어요.')).toBeVisible()
  await expect(yearBtn(page, '2021년')).toHaveAttribute('aria-pressed', 'true')
  await expect(visited(page)).toHaveCount(0)
  // 잘못된 연도는 전체로 봅니다
  await page.goto('/records/seoul?year=abc')
  await expect(yearBtn(page, '전체')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('서울 25개 구 중 1곳')).toBeVisible()
})

test('기록이 없으면 연도 막대를 보이지 않는다', async ({ page }) => {
  await loginAsFakeUser(page)
  await page.goto('/records/seoul')
  await expect(page.getByText('서울 25개 구 중 0곳')).toBeVisible()
  await expect(bar(page)).toHaveCount(0)
})

for (const theme of ['paper', 'voyage', 'mallang'] as const) {
  test(`${theme} 테마: 해가 많아도 막대 안에서만 굴러가고, 고른 해가 보이며, 접근성 규칙을 지킨다`, async ({
    page,
  }) => {
    const { db } = await loginAsFakeUser(page, theme)
    const codes = ['11680', '11440', '11110', '11140', '11170', '11200', '11215', '11230']
    for (let y = 2008; y <= 2025; y++) db.tables.tn_visits.push(visit('seoul', codes[y % 8], y))
    await page.goto('/records/seoul?year=2016')
    const chosen = yearBtn(page, '2016년')
    await expect(chosen).toHaveAttribute('aria-pressed', 'true')
    await expect(chosen).toBeInViewport()
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false)
    // 고른 칸은 막대 안에서 보이는 자리에 있습니다
    const inside = await chosen.evaluate((btn) => {
      const track = btn.parentElement!.getBoundingClientRect()
      const b = btn.getBoundingClientRect()
      return b.left >= track.left - 1 && b.right <= track.right + 1
    })
    expect(inside).toBe(true)
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .include('main')
      .analyze()
    expect(
      result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
    ).toEqual([])
    await page.screenshot({
      path: `test-results/shots/year-view-${test.info().project.name}-${theme}.png`,
    })
  })
}
