import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from '../e2e/fakeAuth'
import { seedTrip } from '../e2e/fakeDb'

// PWA (F-17): 홈 화면 설치 정보, 최근 연 여행 오프라인 읽기, 지도 경계 파일 캐시

test('홈 화면에 설치할 수 있는 앱 정보와 아이콘이 있어요', async ({ page, request }) => {
  await page.goto('/login')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const manifest = await (await request.get(href!)).json()
  expect(manifest).toMatchObject({ name: '여행 수첩', display: 'standalone', start_url: '/' })
  for (const icon of manifest.icons) {
    const res = await request.get(icon.src)
    expect(res.headers()['content-type']).toContain('image/png')
  }
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true)
})

test('최근 연 여행은 인터넷이 끊겨도 다시 열어 읽을 수 있어요', async ({ page, context }) => {
  const server = await loginAsFakeUser(page)
  const trip = seedTrip(
    server.db,
    FAKE_USER.id,
    {
      title: '오프라인 교토 여행',
      destination: '교토, 일본',
      start_date: '2026-11-01',
      end_date: '2026-11-02',
    },
    ['2026-11-01', '2026-11-02'],
  )
  await page.goto(`/trips/${trip.id}`)
  await expect(page.getByRole('heading', { name: '오프라인 교토 여행' }).first()).toBeVisible()

  // 서비스 워커가 앱 파일과 지도 경계 파일을 저장하고, 앱이 여행 데이터를 기기에 저장할 때까지
  await page.evaluate(() => navigator.serviceWorker.ready)
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const atlas = await caches.match('/atlas/world.json')
        const saved = localStorage.getItem('tn-offline-cache') ?? ''
        return !!atlas && saved.includes('오프라인 교토 여행')
      }),
    )
    .toBe(true)

  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: '오프라인 교토 여행' }).first()).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: '인터넷에 연결되어 있지 않아요' }),
  ).toBeVisible()

  // 책장(여행 목록)도 열립니다
  await page.goto('/')
  await expect(page.getByText('오프라인 교토 여행').first()).toBeVisible()
  await context.setOffline(false)
})
