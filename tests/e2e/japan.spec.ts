import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'

// 일본 지도 (나라 아래 지역): 47개 도도부현과 도시 점, 지방 바로가기, 세계 지도의 일본에서 넘어가기

let n = 0
function visit(atlas: string, code: string, year = 2026) {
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

const side = (page: Page) => page.getByRole('region', { name: /기록$|^지역 목록$/ })
const areas = (page: Page) => page.getByRole('group', { name: '지방 바로가기' })

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

test('세계 지도의 일본을 누르면 일본 지도로 넘어가고, 47개 현과 도시 점이 보인다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  db.tables.tn_visits.push(visit('japan', '27100'), visit('japan', '13100'))
  await page.goto('/records/world')
  // 일본 지도의 기록은 세계 지도의 '일본' 한 나라로 올려 셉니다
  await expect(page.getByText('세계 234개 나라·지역 중 1곳')).toBeVisible()
  await expect(page.locator('path[data-region="JP"]')).toHaveAttribute('data-visited', 'true')
  await page.getByRole('searchbox', { name: '지역 이름 찾기' }).fill('일본')
  await side(page).getByRole('button', { name: /^일본/ }).click()
  await expect(page).toHaveURL(/\/records\/japan$/)
  await expect(
    page.getByRole('navigation', { name: '지도 고르기' }).getByRole('link', { name: '일본' }),
  ).toHaveAttribute('aria-current', 'page')

  await expect(page.locator('path[data-region]')).toHaveCount(47)
  await expect(page.locator('[data-city]')).toHaveCount(85)
  await expect(page.getByText('일본 47개 도도부현 중 2곳')).toBeVisible()
  // 도시에 남긴 기록으로 그 현도 다녀온 곳이 됩니다
  await expect(page.locator('path[data-region="27"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('path[data-region="13"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('[data-city="27100"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('[data-mark-for="27100"]')).toHaveCount(1)
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('지방 바로가기로 시코쿠를 크게 보고, 다카마쓰에 기록하고, 현과 도시를 오간다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  await page.goto('/records/japan')
  await expect(page.getByText('일본 47개 도도부현 중 0곳')).toBeVisible()
  await expect(areas(page).getByRole('button', { name: '전국' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )

  await areas(page).getByRole('button', { name: '시코쿠' }).click()
  await expect(areas(page).getByRole('button', { name: '시코쿠' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  // 지도는 시코쿠로 확대되고, 목록은 시코쿠의 4개 현만
  const zoom = Number(await page.locator('svg[role="img"]').getAttribute('data-zoom'))
  expect(zoom).toBeGreaterThan(3)
  await expect(side(page).getByRole('heading', { level: 3 })).toHaveText(['시코쿠 4곳 중 0곳'])
  await expect(side(page).getByRole('button', { name: /현$|현아직/ })).toHaveCount(0)
  await expect(side(page).getByRole('button', { name: /^가가와현/ })).toBeVisible()
  await page.screenshot({
    path: `test-results/shots/japan-${test.info().project.name}-shikoku.png`,
  })

  await side(page)
    .getByRole('list', { name: '가가와현의 도시' })
    .getByRole('button', {
      name: '다카마쓰',
    })
    .click()
  await expect(page.getByRole('heading', { name: '다카마쓰', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: '기록 더하기' }).click()
  await page.getByRole('spinbutton', { name: '연도' }).fill('2025')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '다카마쓰 기록을 저장했어요.' }),
  ).toBeVisible()
  expect(db.tables.tn_visits.at(-1)).toMatchObject({
    atlas: 'japan',
    region_code: '37201',
    year: 2025,
  })
  await expect(page.getByText('일본 47개 도도부현 중 1곳')).toBeVisible()
  await expect(page.locator('path[data-region="37"]')).toHaveAttribute('data-visited', 'true')
  await expect(page.locator('[data-city="37201"]')).toHaveAttribute('data-visited', 'true')

  // 도시 → 속한 현 → 그 현의 도시
  await page.getByRole('button', { name: '가가와현 보기' }).click()
  await expect(page.getByRole('heading', { name: '가가와현', level: 2 })).toBeVisible()
  await expect(page.getByRole('list', { name: '가가와현의 도시' }).getByRole('button')).toHaveText([
    '다카마쓰1번',
    '나오시마',
  ])
  await page
    .getByRole('list', { name: '가가와현의 도시' })
    .getByRole('button', {
      name: '나오시마',
    })
    .click()
  await expect(page.getByRole('heading', { name: '나오시마', level: 2 })).toBeVisible()
})

test('지도에서 도시 점을 눌러 고르고, 표기가 달라도 이름으로 찾는다', async ({ page }) => {
  await loginAsFakeUser(page)
  await page.goto('/records/japan')
  await areas(page).getByRole('button', { name: '간사이' }).click()
  await page.locator('[data-city="27100"]').click()
  await expect(page.getByRole('heading', { name: '오사카', level: 2 })).toBeVisible()
  await expect(page.locator('[data-city="27100"] [data-chosen]')).toHaveCount(1)
  await page.getByRole('button', { name: '지역 목록' }).click()

  await areas(page).getByRole('button', { name: '전국' }).click()
  const search = page.getByRole('searchbox', { name: '현·도시 이름 찾기' })
  await search.fill('타카야마')
  await expect(side(page).getByRole('button', { name: /^다카야마 \(기후현\)/ })).toBeVisible()
  await search.fill('matsuyama')
  await expect(side(page).getByRole('button', { name: /^마쓰야마 \(에히메현\)/ })).toBeVisible()
  await search.fill('홋카이')
  await expect(side(page).getByRole('button', { name: /^홋카이도/ })).toBeVisible()
  await search.fill('없는 곳')
  await expect(side(page).getByText('찾는 현·도시가 없어요.')).toBeVisible()
})

for (const theme of ['paper', 'voyage', 'mallang'] as const) {
  test(`${theme} 테마: 일본 지도가 접근성 규칙을 지키고 가로 스크롤이 없다`, async ({ page }) => {
    const { db } = await loginAsFakeUser(page, theme)
    db.tables.tn_visits.push(
      visit('japan', '27100'),
      visit('japan', '26100'),
      visit('japan', '23100'),
      visit('japan', '21203'),
      visit('japan', '13100'),
      visit('japan', '01'),
    )
    await page.goto('/records/japan')
    await expect(page.getByText('일본 47개 도도부현 중 6곳')).toBeVisible()
    const result = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .include('main')
      .analyze()
    expect(
      result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' | ')}`),
    ).toEqual([])
    expect(await hasHorizontalScroll(page)).toBe(false)
    await page.screenshot({
      path: `test-results/shots/japan-${test.info().project.name}-${theme}.png`,
      fullPage: true,
    })
  })
}
