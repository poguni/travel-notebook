import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const OTHER = 'someone-else'

/** 내 여행(사진 파일·지출·일정 포함)과 다른 사용자의 여행·사진 파일 */
function seed(db: FakeDb) {
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카', start_date: '2026-10-14', end_date: '2026-10-15' },
    ['2026-10-14', '2026-10-15'],
  )
  const day = db.tables.tn_days.find((d) => d.trip_id === trip.id)!
  day.lines = ['타코야키']
  const now = new Date().toISOString()
  const mine = { user_id: FAKE_USER.id, trip_id: trip.id, created_at: now, updated_at: now }
  db.tables.tn_photos.push({
    ...mine,
    id: 'photo-1',
    day_id: day.id,
    storage_path: `${FAKE_USER.id}/${trip.id}/a.webp`,
    thumb_path: `${FAKE_USER.id}/${trip.id}/a-thumb.webp`,
    position: 0,
  })
  db.tables.tn_expenses.push({
    ...mine,
    id: 'exp-1',
    date: '2026-10-14',
    category: 'food',
    amount: 1000,
    currency_code: 'KRW',
    rate_to_krw: 1,
  })
  db.tables.tn_plans.push({ ...mine, id: 'plan-1', date: '2026-10-15', title: '쇼핑' })
  const file = { body: Buffer.from('x'), contentType: 'image/webp' }
  db.files.set(`${FAKE_USER.id}/${trip.id}/a.webp`, file)
  db.files.set(`${FAKE_USER.id}/${trip.id}/a-thumb.webp`, file)

  const theirs = seedTrip(
    db,
    OTHER,
    { title: '남의 여행', start_date: '2026-01-01', end_date: '2026-01-01' },
    ['2026-01-01'],
  )
  db.files.set(`${OTHER}/${theirs.id}/b.webp`, file)
  return trip
}

const deleteButton = (page: Page) => page.getByRole('button', { name: '데이터 모두 삭제…' })

test('표시 이름을 정하면 책장 제목이 "○○의 책장"이 되고, 비우면 "내 책장"으로 돌아온다', async ({
  page,
}) => {
  const server = await loginAsFakeUser(page, 'paper')
  await page.goto('/settings')
  const name = page.getByRole('textbox', { name: '이름' })
  await name.fill('  지윤 ')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('저장했어요. 책장 제목이 "지윤의 책장"이 돼요.')).toBeVisible()
  await expect(name).toHaveValue('지윤')
  expect(server.settings).toMatchObject({ display_name: '지윤' })

  await page.getByRole('link', { name: '책장', exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: '지윤의 책장' })).toBeVisible()

  // 다시 들어와도 이름이 채워져 있다
  await page.goto('/settings')
  await expect(name).toHaveValue('지윤')
  await name.fill('')
  await name.press('Enter')
  await expect(page.getByText('이름을 비웠어요.')).toBeVisible()
  expect(server.settings).toMatchObject({ display_name: null })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '내 책장' })).toBeVisible()
})

test('데이터 모두 삭제는 두 번 확인한 뒤 내 tn_ 데이터와 사진 파일만 지우고, 계정은 남긴다', async ({
  page,
}, info) => {
  const server = await loginAsFakeUser(page, 'mallang')
  server.settings!.display_name = '지윤'
  const { db } = server
  const trip = seed(db)
  await page.addInitScript((tripId) => {
    if (sessionStorage.getItem('seeded')) return
    sessionStorage.setItem('seeded', '1')
    localStorage.setItem('tn-draft:lines:day-x', '["쓰다 만 글"]')
    localStorage.setItem(`tn-last-day:${tripId}`, '2026-10-15')
  }, String(trip.id))

  await page.goto('/settings')
  await expect(page.getByRole('region', { name: '여행 수첩 데이터 모두 삭제' })).toContainText(
    '다른 여행 앱의 데이터는 지우지 않아요',
  )

  // 첫 확인에서 취소하면 아무것도 지우지 않는다
  await deleteButton(page).click()
  const first = page.getByRole('dialog', { name: '여행 수첩 데이터를 모두 지울까요?' })
  await expect(first).toBeVisible()
  await expect(first.getByRole('button', { name: '취소' })).toBeFocused()
  await first.getByRole('button', { name: '취소' }).click()
  await expect(first).toBeHidden()
  expect(db.tables.tn_trips).toHaveLength(2)

  // 두 번째 확인: 문구를 그대로 적어야 지울 수 있다
  await deleteButton(page).click()
  await first.getByRole('button', { name: '계속' }).click()
  const second = page.getByRole('dialog', { name: '정말 지울까요? 되돌릴 수 없어요' })
  await expect(second).toBeVisible()
  const confirm = second.getByRole('button', { name: '모두 삭제', exact: true })
  await expect(confirm).toBeDisabled()
  const phrase = second.getByRole('textbox', { name: '확인을 위해 "모두 삭제"라고 적어 주세요' })
  await phrase.fill('모두')
  await expect(confirm).toBeDisabled()
  await phrase.fill('모두 삭제')
  await expect(confirm).toBeEnabled()
  await second.screenshot({
    path: `test-results/shots/m6-${info.project.name}-mallang-delete-confirm.png`,
  })
  await confirm.click()

  await expect(page.getByRole('status').filter({ hasText: '모두 지웠어요' })).toHaveText(
    '여행 수첩 데이터를 모두 지웠어요. 책장이 비었어요.',
  )
  await expect(second).toBeHidden()

  // 내 행과 파일만 지워지고, 다른 사용자의 것은 남는다
  for (const t of Object.keys(db.tables))
    expect(
      db.tables[t].filter((r) => r.user_id === FAKE_USER.id),
      t,
    ).toEqual([])
  expect(db.tables.tn_trips.map((r) => r.title)).toEqual(['남의 여행'])
  expect([...db.files.keys()]).toEqual([expect.stringMatching(new RegExp(`^${OTHER}/`))])
  // 설정은 남기되(테마 유지) 이름과 마지막 여행은 비운다
  expect(server.settings).toMatchObject({
    theme: 'mallang',
    display_name: null,
    last_trip_id: null,
  })
  await expect(page.getByRole('textbox', { name: '이름' })).toHaveValue('')
  const left = await page.evaluate(() =>
    Object.keys(localStorage).filter(
      (k) => k.startsWith('tn-draft:') || k.startsWith('tn-last-day:'),
    ),
  )
  expect(left).toEqual([])

  // 로그인은 그대로이고 책장이 비어 있다
  // (가짜 서버는 RLS를 흉내 내지 않으므로, 실제 서버에서 보이지 않을 다른 사용자 행을 치웁니다)
  db.tables.tn_trips = []
  db.tables.tn_days = []
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '내 책장' })).toBeVisible()
  await expect(page.getByText('아직 책장이 비어 있어요')).toBeVisible()
})

test('지우다 실패하면 알리고, 데이터는 남아 있다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  seed(db)
  await page.route('**/storage/v1/object/list/tn-photos', (route) =>
    route.fulfill({ status: 500, body: '{}' }),
  )
  await page.goto('/settings')
  await deleteButton(page).click()
  await page.getByRole('button', { name: '계속' }).click()
  await page.getByRole('textbox', { name: /모두 삭제/ }).fill('모두 삭제')
  await page.getByRole('button', { name: '모두 삭제', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('다 지우지 못했어요.')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(db.tables.tn_trips.filter((r) => r.user_id === FAKE_USER.id)).toHaveLength(1)
})

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 설정 화면`, async ({ page }, info) => {
    const server = await loginAsFakeUser(page, theme)
    server.settings!.display_name = '지윤'
    await page.goto('/settings')
    await expect(page.getByRole('textbox', { name: '이름' })).toHaveValue('지윤')
    await page.screenshot({
      path: `test-results/shots/m6-${info.project.name}-${theme}-settings.png`,
      fullPage: true,
    })
  })

test('사진 화질을 고르면 바로 저장되고, 저장에 실패하면 되돌린다', async ({ page }) => {
  const server = await loginAsFakeUser(page, 'paper')
  await page.goto('/settings')
  const standard = page.getByRole('radio', { name: /기본/ })
  const high = page.getByRole('radio', { name: /^선명하게/ })
  await expect(standard).toBeChecked()
  await expect(page.getByText('긴 변 2048px · 장당 약 600KB · 1GB에 약 1,600장')).toBeVisible()

  await high.check()
  await expect(
    page.getByText('사진 화질을 바꿨어요: 선명하게. 새로 올리는 사진부터 적용돼요.'),
  ).toBeVisible()
  expect(server.settings).toMatchObject({ photo_quality: 'high' })
  await page.reload()
  await expect(high).toBeChecked()

  await page.route('**/rest/v1/tn_settings**', (route, req) =>
    req.method() === 'PATCH' ? route.fulfill({ status: 500, body: '{}' }) : route.fallback(),
  )
  // 저장 실패가 빨리 오면 고른 칸이 곧바로 되돌아가 check()의 상태 확인과 겹치므로 click()으로 누릅니다
  await standard.click()
  await expect(page.getByRole('alert')).toContainText('화질을 저장하지 못했어요.')
  await expect(high).toBeChecked()
  expect(server.settings).toMatchObject({ photo_quality: 'high' })
})

test('썸네일 다시 만들기: 예전 400px 썸네일을 보기용 파일로 800px로 다시 만들고 표지도 옮긴다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카', start_date: '2026-10-14', end_date: '2026-10-14' },
    ['2026-10-14'],
  )
  const day = db.tables.tn_days.find((d) => d.trip_id === trip.id)!
  await page.goto('/settings')
  // 보기용 파일(1600×1067 WebP)을 브라우저 캔버스로 만듭니다
  const full = Buffer.from(
    await page.evaluate(() => {
      const canvas = document.createElement('canvas')
      canvas.width = 1600
      canvas.height = 1067
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = '#2e6a86'
      ctx.fillRect(0, 0, 1600, 1067)
      return canvas.toDataURL('image/webp', 0.8).split(',')[1]
    }),
    'base64',
  )
  const base = `${FAKE_USER.id}/${trip.id}`
  for (const name of ['a', 'b']) {
    db.files.set(`${base}/${name}.webp`, { body: full, contentType: 'image/webp' })
    db.files.set(`${base}/${name}_thumb.webp`, { body: full, contentType: 'image/webp' })
    db.tables.tn_photos.push({
      id: `photo-${name}`,
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      day_id: day.id,
      storage_path: `${base}/${name}.webp`,
      thumb_path: `${base}/${name}_thumb.webp`,
      position: name === 'a' ? 0 : 1,
    })
  }
  // 이미 800px 썸네일인 사진은 대상이 아니다
  db.tables.tn_photos.push({
    id: 'photo-new',
    user_id: FAKE_USER.id,
    trip_id: trip.id,
    day_id: day.id,
    storage_path: `${base}/c.webp`,
    thumb_path: `${base}/c_thumb800.webp`,
    position: 2,
  })
  trip.cover_photo_path = `${base}/a_thumb.webp`
  await page.reload()

  const section = page.getByRole('region', { name: '썸네일 다시 만들기' })
  await section.getByRole('button', { name: '2장 다시 만들기' }).click()
  await expect(section.getByRole('status')).toHaveText('썸네일 2장을 다시 만들었어요.')
  await expect(section.getByRole('button', { name: '다시 만들 사진 없음' })).toBeDisabled()

  const rows = db.tables.tn_photos
  expect(rows.map((p) => p.thumb_path)).toEqual([
    `${base}/a_thumb800.webp`,
    `${base}/b_thumb800.webp`,
    `${base}/c_thumb800.webp`,
  ])
  expect(db.tables.tn_trips[0].cover_photo_path).toBe(`${base}/a_thumb800.webp`)
  expect(db.removedFiles).toEqual([`${base}/a_thumb.webp`, `${base}/b_thumb.webp`])
  // 새 썸네일은 긴 변 800px
  const thumb = db.files.get(`${base}/a_thumb800.webp`)!
  expect(thumb.contentType).toBe('image/webp')
  const width = await page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/webp;base64,${b64}`)).blob()
    return (await createImageBitmap(blob)).width
  }, thumb.body.toString('base64'))
  expect(width).toBe(800)
})
