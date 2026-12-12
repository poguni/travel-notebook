import { expect, test } from '@playwright/test'

// 7-4 배포 확인: vercel.json 설정이 배포 주소에서 실제로 동작하는지 봅니다.
// 실행: PERF_URL=https://<배포 주소> npm run perf -- deploy
// 로컬(vite preview)은 vercel.json을 읽지 않으므로 배포 주소가 있을 때만 돌립니다.

test.skip(!process.env.PERF_URL, '배포 주소(PERF_URL)가 있을 때만 확인합니다')

test('화면 주소에서 새로 고침해도 앱이 열린다 (rewrites)', async ({ page, request }) => {
  const res = await request.get('/trips/any-id/days/2026-10-14')
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toContain('text/html')

  // 로그인하지 않았으므로 로그인 화면으로 갑니다
  await page.goto('/trips/any-id/map')
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

test('빌드 파일은 오래 저장하고, 없는 빌드 파일은 화면 대신 404를 준다', async ({
  page,
  request,
}) => {
  const scripts: string[] = []
  page.on('response', (r) => {
    if (r.url().includes('/assets/') && r.url().endsWith('.js')) scripts.push(r.url())
  })
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect(scripts.length).toBeGreaterThan(0)

  const asset = await request.get(scripts[0])
  expect(asset.headers()['cache-control']).toContain('immutable')

  // 새로 배포한 뒤 예전 탭이 지난 파일을 찾을 때, HTML을 받아 엉뚱한 오류가 나지 않게 합니다
  const missing = await request.get('/assets/no-such-file.js')
  expect(missing.status()).toBe(404)
})
