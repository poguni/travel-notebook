import { expect, test, type Page } from '@playwright/test'

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

test('로그인하지 않으면 로그인 화면으로 보낸다', async ({ page }) => {
  await page.goto('/settings')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { level: 1, name: '로그인' })).toBeVisible()
  await expect(page.getByLabel('이메일')).toBeVisible()
  await expect(page.getByLabel('비밀번호')).toBeVisible()
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('로그인 화면에서 가입·재설정 화면으로 오갈 수 있다', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('link', { name: /가입하기/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: '가입하기' })).toBeVisible()
  await page.getByRole('link', { name: /로그인/ }).click()
  await page.getByRole('link', { name: '비밀번호를 잊었어요' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '비밀번호 재설정' })).toBeVisible()
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('가입할 때 비밀번호가 짧거나 서로 다르면 서버에 보내기 전에 알려 준다', async ({ page }) => {
  let sent = false
  await page.route('**/auth/v1/signup**', (route) => {
    sent = true
    return route.abort()
  })
  await page.goto('/signup')
  await page.getByLabel('이메일').fill('someone@example.invalid')
  await page.getByLabel('비밀번호', { exact: true }).fill('abcdefgh')
  await page.getByLabel('비밀번호 확인').fill('abcdefgx')
  await page.getByRole('button', { name: '가입하기' }).click()
  await expect(page.getByRole('alert')).toHaveText('두 비밀번호가 서로 달라요.')

  await page.getByLabel('비밀번호', { exact: true }).fill('abc')
  await page.getByLabel('비밀번호 확인').fill('abc')
  await page.getByRole('button', { name: '가입하기' }).click()
  await expect(page.getByRole('alert')).toHaveText('비밀번호는 8자 이상으로 정해 주세요.')
  expect(sent).toBe(false)
})

test('재설정 링크 없이 새 비밀번호 화면에 오면 만료 안내를 보여 준다', async ({ page }) => {
  await page.goto('/update-password')
  await expect(page.getByRole('alert')).toContainText('링크가 만료되었거나')
  await expect(page.getByRole('link', { name: '재설정 메일 다시 받기' })).toBeVisible()
})

test('틀린 비밀번호로 로그인하면 한국어 오류를 보여 준다 (실제 Supabase 호출)', async ({
  page,
}, info) => {
  // 실제 서버에 보내는 요청이라 요청 제한에 걸리지 않도록 한 너비에서만 확인합니다
  test.skip(info.project.name !== 'desktop', '실제 서버 호출은 데스크탑 한 번만')
  await page.goto('/login')
  await page.getByLabel('이메일').fill('tn-e2e-nobody@example.invalid')
  await page.getByLabel('비밀번호').fill('wrong-password-123')
  await page.getByRole('button', { name: '로그인' }).click()
  await expect(page.getByRole('alert')).toHaveText('이메일 또는 비밀번호가 맞지 않아요.')
  await expect(page).toHaveURL(/\/login$/)
})
