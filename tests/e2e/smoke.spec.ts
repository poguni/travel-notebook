import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'

const THEMES = [
  ['paper', '수첩'],
  ['voyage', '여행'],
  ['mallang', '깜찍'],
] as const

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

function isDesktop(page: Page) {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

test('너비에 맞게 사이드바나 하단 탭 바가 보인다', async ({ page }) => {
  await loginAsFakeUser(page)
  await page.goto('/settings')
  const sidebar = page.getByRole('complementary', { name: '주 메뉴' })
  const tabbar = page.getByRole('navigation', { name: '하단 메뉴' })
  if (isDesktop(page)) {
    await expect(sidebar).toBeVisible()
    await expect(tabbar).toBeHidden()
  } else {
    await expect(sidebar).toBeHidden()
    await expect(tabbar).toBeVisible()
    await expect(page.getByRole('link', { name: '설정' })).toBeVisible()
  }
  await expect(page.getByText(FAKE_USER.email)).toBeVisible()
})

for (const [theme, label] of THEMES) {
  test(`${label} 테마로 바꾸면 바로 적용되고 계정에 저장되며 가로 스크롤이 없다`, async ({
    page,
  }, info) => {
    const server = await loginAsFakeUser(page)
    await page.goto('/settings')
    await page.getByRole('main').getByRole('button', { name: label }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    await expect(page.getByRole('main').getByRole('button', { name: label })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(await hasHorizontalScroll(page)).toBe(false)
    await expect
      .poll(() => server.settingsWrites.some((w) => JSON.stringify(w.body).includes(theme)))
      .toBe(true)

    // 새로 고침해도 고른 테마가 유지된다
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)

    await page.goto('/')
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: `test-results/shots/${info.project.name}-${theme}.png` })
  })
}

test('다른 기기에서 고른 테마(계정에 저장된 값)를 불러와 적용한다', async ({ page }) => {
  await loginAsFakeUser(page, 'voyage')
  await page.goto('/settings')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'voyage')
})

test('메뉴를 누르면 해당 화면으로 이동하고 현재 메뉴가 표시된다', async ({ page }) => {
  await loginAsFakeUser(page)
  await page.goto('/')
  const nav = isDesktop(page)
    ? page.getByRole('navigation', { name: '수첩 메뉴' })
    : page.getByRole('navigation', { name: '하단 메뉴' })
  await nav.getByRole('link', { name: '통계' }).click()
  await expect(page).toHaveURL(/\/stats$/)
  await expect(page.getByRole('heading', { level: 1, name: '통계' })).toBeVisible()
  await expect(nav.getByRole('link', { name: '통계' })).toHaveAttribute('aria-current', 'page')
})

test('로그아웃하면 로그인 화면으로 돌아간다', async ({ page }) => {
  await loginAsFakeUser(page)
  await page.goto('/settings')
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(page).toHaveURL(/\/login$/)
})
