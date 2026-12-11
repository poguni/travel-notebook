import { expect, test, type Page } from '@playwright/test'
import { loginAsFakeUser } from './fakeAuth'
import { PNG, screensFor, seedRich } from './richSeed'

// 7-1 반응형 점검: 모든 화면 × 세 테마 × 세 너비(프로젝트)에서 가로 스크롤이 없는지 보고 화면을 남깁니다.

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
    const screens = screensFor(String(seedRich(db).id))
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
