import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip } from './fakeDb'

const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString()

test('내보낸 지 30일이 지나면 책장에 백업 안내가 뜨고, 내려받으면 사라진다', async ({ page }) => {
  const server = await loginAsFakeUser(page, 'paper')
  server.settings = { theme: 'paper', created_at: daysAgo(100), last_export_at: daysAgo(45) }
  seedTrip(
    server.db,
    FAKE_USER.id,
    { title: '오사카', start_date: '2026-10-14', end_date: '2026-10-14' },
    ['2026-10-14'],
  )

  await page.goto('/')
  const notice = page.getByRole('status').filter({ hasText: '백업 안내' })
  await expect(notice).toContainText('마지막으로 데이터를 내보낸 지 45일이 지났어요.')

  await notice.getByRole('link', { name: '설정에서 내려받기' }).click()
  await expect(page).toHaveURL(/\/settings#export-heading$/)
  await expect(page.getByRole('heading', { name: '데이터 내보내기' })).toBeInViewport()
  await expect(page.getByText(/^마지막으로 내보낸 날: /)).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'JSON 파일로 내려받기' }).click()
  await download
  // 내려받은 때가 계정에 적힘 (방금)
  await expect
    .poll(() => {
      const w = server.settingsWrites.find(
        (x) => x.method === 'PATCH' && (x.body as Record<string, unknown>).last_export_at,
      )
      return w
        ? Date.now() - Date.parse((w.body as { last_export_at: string }).last_export_at)
        : null
    })
    .toBeLessThan(60_000)

  await page.getByRole('link', { name: '책장' }).first().click()
  await expect(page.getByRole('heading', { name: '내 책장' })).toBeVisible()
  await expect(page.getByText('백업 안내')).toHaveCount(0)
})

test('내보낸 적이 없으면 처음 쓴 지 30일이 지났을 때만 안내한다', async ({ page }) => {
  const server = await loginAsFakeUser(page, 'paper')
  server.settings = { theme: 'paper', created_at: daysAgo(10), last_export_at: null }
  seedTrip(
    server.db,
    FAKE_USER.id,
    { title: '오사카', start_date: '2026-10-14', end_date: '2026-10-14' },
    ['2026-10-14'],
  )

  await page.goto('/')
  await expect(page.getByRole('link', { name: /오사카/ })).toBeVisible()
  await expect(page.getByText('백업 안내')).toHaveCount(0)

  server.settings.created_at = daysAgo(40)
  await page.reload()
  await expect(page.getByRole('status').filter({ hasText: '백업 안내' })).toContainText(
    '아직 데이터를 한 번도 내보내지 않았어요.',
  )
})

test('책장이 비어 있으면 백업 안내를 띄우지 않는다', async ({ page }) => {
  const server = await loginAsFakeUser(page, 'paper')
  server.settings = { theme: 'paper', created_at: daysAgo(100), last_export_at: null }
  await page.goto('/')
  await expect(page.getByText('아직 책장이 비어 있어요')).toBeVisible()
  await expect(page.getByText('백업 안내')).toHaveCount(0)
})
