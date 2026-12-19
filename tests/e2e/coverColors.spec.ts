import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { loginAsFakeUser } from './fakeAuth'

// 표지 색 24가지: 기존 8가지 + 밝은 톤 8가지 + 파스텔 8가지

for (const theme of ['paper', 'voyage', 'mallang']) {
  test(`${theme} 테마: 표지 색 24가지 가운데 파스텔을 골라 만들면 그 색 번호로 저장된다`, async ({
    page,
  }) => {
    const { db } = await loginAsFakeUser(page, theme)
    await page.goto('/trips/new')
    const swatches = page.getByRole('radio', { name: /^\d+번 색$/ })
    await expect(swatches).toHaveCount(24)
    // 모든 색이 서로 다르고 테마 색으로 칠해집니다
    const colors = await page
      .locator('label:has(input[name="cover-color"])')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).backgroundColor))
    expect(new Set(colors).size).toBe(24)

    await page.getByRole('radio', { name: '18번 색' }).check()
    const preview = page.getByRole('complementary', { name: '표지 미리보기' })
    await expect(preview.locator('[data-tone="light"]')).toHaveCount(1)
    expect(
      await new AxeBuilder({ page })
        .include('form')
        .analyze()
        .then((r) => r.violations),
    ).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false)
    await page.screenshot({
      path: `test-results/shots/colors-${theme}-${test.info().project.name}.png`,
    })

    await page.getByLabel('여행 제목').fill('파스텔 여행')
    await page.getByRole('button', { name: '수첩 만들기' }).click()
    await expect(page).toHaveURL(/\/trips\/[0-9a-f-]+$/)
    expect(db.tables.tn_trips[0].cover_color).toBe(17)
  })
}
