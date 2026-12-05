import { expect, test } from '@playwright/test'

test('첫 화면이 열리고 가로 스크롤이 없다', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '여행 수첩' })).toBeVisible()
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
  expect(overflow).toBe(false)
})
