import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip } from './fakeDb'

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

async function useTheme(page: Page, theme: string) {
  await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
}

test('빈 책장에서 첫 여행을 만들면 날짜별 쪽이 준비된 표지가 열린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  await page.goto('/')
  await expect(page.getByText('아직 책장이 비어 있어요')).toBeVisible()
  await page.getByRole('link', { name: '첫 여행 수첩 만들기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '새 여행 수첩' })).toBeVisible()

  // 제목 없이 만들면 안내
  await page.getByRole('button', { name: '수첩 만들기' }).click()
  await expect(page.getByRole('alert')).toHaveText('여행 제목을 적어 주세요.')

  await page.getByLabel('여행 제목').fill('오사카 3박 4일')
  await page.getByLabel('첫날').fill('2026-10-14')
  await page.getByLabel('마지막 날').fill('2026-10-17')
  await expect(page.getByText('날짜별 쪽 4장이 준비돼요.')).toBeVisible()
  await page.getByRole('radio', { name: '3번 색', exact: true }).check()
  await page.getByLabel('여행지').fill('오사카, 일본')
  await page.getByLabel('코드').fill('kix')
  await page.getByLabel('태그').fill('#해외 #가족여행')
  await page.getByLabel('현지 통화').selectOption('JPY')
  await page.getByLabel('환율 (1 JPY당 원)').fill('9.2')
  await page.getByRole('button', { name: '수첩 만들기' }).click()

  await expect(page.getByRole('heading', { level: 1, name: '오사카 3박 4일' })).toBeVisible()
  await expect(page).toHaveURL(/\/trips\/[\w-]+$/)
  const dayLinks = page.getByRole('list').filter({ hasText: 'DAY 1' }).getByRole('link')
  await expect(dayLinks).toHaveCount(4)
  await expect(page.getByText('2026.10.14 – 10.17 · 3박 4일')).toBeVisible()
  await expect(page.getByText('1 JPY = 9.2원')).toBeVisible()
  await expect(page.getByRole('link', { name: 'DAY 1 펼치기' })).toHaveAttribute(
    'href',
    /\/days\/2026-10-14$/,
  )

  expect(db.tables.tn_trips[0]).toMatchObject({
    title: '오사카 3박 4일',
    code: 'KIX',
    cover_color: 2,
    tags: ['해외', '가족여행'],
    currency_code: 'JPY',
    exchange_rate: 9.2,
  })
  expect(db.tables.tn_days.map((d) => d.date)).toEqual([
    '2026-10-14',
    '2026-10-15',
    '2026-10-16',
    '2026-10-17',
  ])

  // 책장에 새 수첩이 꽂힌다
  await page.getByRole('link', { name: '책장' }).first().click()
  await expect(
    page.getByRole('link', { name: /^오사카 3박 4일, 2026\.10\.14 – 10\.17/ }),
  ).toBeVisible()
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('책장을 연도·태그로 거르고 제목순으로 정렬한다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  seedTrip(
    db,
    FAKE_USER.id,
    { title: '제주 2박 3일', start_date: '2026-05-02', end_date: '2026-05-04', tags: ['가족여행'] },
    ['2026-05-02', '2026-05-03', '2026-05-04'],
  )
  seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '파리 6박 8일',
      start_date: '2025-09-20',
      end_date: '2025-09-27',
      tags: ['해외'],
      code: 'CDG',
      cover_color: 2,
    },
    ['2025-09-20'],
  )
  seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '강릉 1박 2일',
      start_date: '2025-02-08',
      end_date: '2025-02-09',
      tags: ['가족여행'],
      cover_color: 3,
    },
    ['2025-02-08', '2025-02-09'],
  )
  db.tables.tn_days[0].lines = ['성산 일출봉에 올랐다']

  await page.goto('/')
  const books = page.getByRole('list', { name: '여행 수첩 목록' }).getByRole('link')
  // 마지막 칸은 "새 여행 수첩"
  await expect(books).toHaveText([/./, /./, /./, '새 여행 수첩'])
  const names = async () =>
    // 책 이름은 화면 낭독기용 글자(.sr-only)에 있습니다
    (
      await books.evaluateAll((els) =>
        els.map((e) => e.querySelector('.sr-only')?.textContent ?? null),
      )
    ).map((l) => l?.split(',')[0] ?? '')
  expect(await names()).toEqual(['제주 2박 3일', '파리 6박 8일', '강릉 1박 2일', ''])
  await expect(page.getByText('기록한 쪽').locator('..')).toContainText('1쪽')

  const filters = page.getByRole('group', { name: '필터' })
  await filters.getByRole('button', { name: '2025' }).click()
  await expect(filters.getByRole('button', { name: '2025' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(await names()).toEqual(['파리 6박 8일', '강릉 1박 2일', ''])

  await filters.getByRole('button', { name: '#가족여행' }).click()
  await page.getByLabel('정렬').selectOption('title')
  expect(await names()).toEqual(['강릉 1박 2일', '제주 2박 3일', ''])
})

test('기간을 줄여 기록이 있는 쪽이 밀려나면 확인을 받고 지운다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카 3박 4일', start_date: '2026-10-14', end_date: '2026-10-17' },
    ['2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17'],
  )
  db.tables.tn_days[3].lines = ['집으로 가는 밤 비행']

  await page.goto(`/trips/${trip.id}`)
  await page
    .getByRole('navigation', { name: '여행 메뉴' })
    .getByRole('link', { name: '여행 설정' })
    .click()
  await expect(page.getByRole('heading', { level: 1, name: '여행 설정' })).toBeVisible()
  await page.getByLabel('마지막 날').fill('2026-10-16')
  await page.getByRole('button', { name: '저장하기' }).click()

  const dialog = page.getByRole('dialog', { name: '기간 밖 쪽을 지울까요?' })
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('DAY 4 · 10.17')
  // 취소하면 아무것도 바뀌지 않는다
  await dialog.getByRole('button', { name: '취소' }).click()
  await expect(dialog).toBeHidden()
  expect(db.tables.tn_days).toHaveLength(4)

  await page.getByRole('button', { name: '저장하기' }).click()
  await dialog.getByRole('button', { name: '지우고 저장' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '오사카 3박 4일' })).toBeVisible()
  await expect(page.getByText('2026.10.14 – 10.16 · 2박 3일')).toBeVisible()
  expect(db.tables.tn_days.map((d) => d.date)).toEqual(['2026-10-14', '2026-10-15', '2026-10-16'])
})

test('기간을 늘리면 확인 없이 쪽이 더해진다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '제주', start_date: '2026-05-02', end_date: '2026-05-02' },
    ['2026-05-02'],
  )
  await page.goto(`/trips/${trip.id}/settings`)
  await page.getByLabel('마지막 날').fill('2026-05-04')
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect(page.getByText('2026.05.02 – 05.04 · 2박 3일')).toBeVisible()
  expect(db.tables.tn_days).toHaveLength(3)
})

test('기록 제한을 줄여도 이미 쓴 줄은 남고, 사진 장수를 늘릴 수 있다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '제주', start_date: '2026-05-02', end_date: '2026-05-02' },
    ['2026-05-02'],
  )
  db.tables.tn_days[0].lines = ['첫째 줄', '둘째 줄', '셋째 줄']

  await page.goto(`/trips/${trip.id}/settings`)
  await expect(page.getByLabel('하루 사진')).toHaveValue('3')
  await expect(page.getByLabel('기록 줄 수')).toHaveValue('3')
  await page.getByLabel('하루 사진').selectOption('5')
  await page.getByLabel('기록 줄 수').selectOption('2')
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '제주' })).toBeVisible()
  expect(db.tables.tn_trips[0]).toMatchObject({ photo_limit: 5, line_limit: 2 })

  await page.goto(`/trips/${trip.id}/days/2026-05-02`)
  await expect(page.getByRole('heading', { name: '두 줄 기록' })).toBeVisible()
  // 제한보다 많이 써 둔 셋째 줄도 지워지지 않고 보인다
  await expect(page.getByLabel('기록 3번째 줄')).toHaveValue('셋째 줄')
  await expect(page.getByLabel('기록 4번째 줄')).toHaveCount(0)
  await expect(page.getByText('사진 0/5')).toBeVisible()
})

test('표지 스탬프를 고르면 미리보기·표지·책장에 찍힌다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '교토', start_date: '2026-05-02', end_date: '2026-05-02' },
    ['2026-05-02'],
  )
  await page.goto(`/trips/${trip.id}/settings`)
  await expect(page.getByRole('radio', { name: '없음' })).toBeChecked()
  const preview = page.getByRole('complementary', { name: '표지 미리보기' })
  await expect(preview.locator('[class*="coverStamp"]')).toHaveCount(0)
  await page.getByRole('radio', { name: '도리이 스탬프' }).check()
  await expect(preview.locator('[class*="coverStamp"]')).toHaveCount(1)
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect(page.getByRole('heading', { level: 1, name: '교토' })).toBeVisible()
  expect(db.tables.tn_trips[0].cover_stamp).toBe('torii')
  await expect(page.locator('[class*="coverStamp"]')).toHaveCount(1)
  await page.goto('/')
  await expect(page.locator('[class*="coverStamp"]')).toHaveCount(1)
  for (const theme of ['paper', 'voyage', 'mallang']) {
    await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme)
    await page.getByRole('link', { name: /교토/ }).screenshot({
      path: `test-results/shots/m2-${test.info().project.name}-${theme}-cover-stamp.png`,
    })
  }
})

test('여행을 지우면 사진 폴더를 먼저 비우고 책장으로 돌아간다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '강릉 1박 2일', start_date: '2025-02-08', end_date: '2025-02-09' },
    ['2025-02-08', '2025-02-09'],
  )
  let listed = ''
  page.on('request', (req) => {
    if (req.url().includes('/storage/v1/object/list/tn-photos')) listed = req.postDataJSON().prefix
  })
  await page.goto(`/trips/${trip.id}/settings`)
  await page.getByRole('button', { name: '이 여행 지우기' }).click()
  const dialog = page.getByRole('dialog', { name: '이 여행을 지울까요?' })
  await expect(dialog).toContainText('강릉 1박 2일')
  await dialog.getByRole('button', { name: '지우기' }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByText('아직 책장이 비어 있어요')).toBeVisible()
  expect(listed).toBe(`${FAKE_USER.id}/${trip.id}`)
  expect(db.tables.tn_trips).toHaveLength(0)
  expect(db.tables.tn_days).toHaveLength(0)
})

test('없는 여행 주소는 안내를 보여 준다', async ({ page }) => {
  await loginAsFakeUser(page)
  await page.goto('/trips/00000000-0000-4000-8000-ffffffffffff')
  await expect(page.getByRole('heading', { level: 1, name: '여행을 찾을 수 없어요' })).toBeVisible()
})

for (const theme of ['paper', 'voyage', 'mallang']) {
  test(`${theme} 테마: 책장·새 여행·표지 화면에 가로 스크롤이 없다`, async ({ page }, info) => {
    await useTheme(page, theme)
    const { db } = await loginAsFakeUser(page)
    const trips = [
      ['오사카 3박 4일', '2026-10-14', '2026-10-17', 'KIX', null, 0],
      ['제주 2박 3일', '2026-05-02', '2026-05-04', null, '제주도', 1],
      ['파리 6박 8일', '2025-09-20', '2025-09-27', 'CDG', null, 2],
      ['강릉 1박 2일', '2025-02-08', '2025-02-09', null, null, 3],
      [
        '아주 긴 제목의 유럽 배낭여행 열흘 기록',
        '2024-07-01',
        '2024-07-10',
        null,
        '런던·파리·로마',
        6,
      ],
    ] as const
    let first = ''
    for (const [title, start, end, code, destination, color] of trips) {
      const t = seedTrip(
        db,
        FAKE_USER.id,
        {
          title,
          start_date: start,
          end_date: end,
          code,
          destination,
          cover_color: color,
          tags: ['해외'],
        },
        [start, end],
      )
      first ||= String(t.id)
    }
    db.tables.tn_days[0].lines = ['오사카성 앞에서 도장을 찍었다']

    const shot = (name: string) =>
      page.screenshot({
        path: `test-results/shots/m1-${info.project.name}-${theme}-${name}.png`,
        fullPage: true,
      })

    await page.goto('/')
    await expect(page.getByRole('list', { name: '여행 수첩 목록' })).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await hasHorizontalScroll(page)).toBe(false)
    await shot('shelf')

    await page.goto('/trips/new')
    await page.getByLabel('여행 제목').fill('오사카 3박 4일')
    await page.getByLabel('코드').fill('KIX')
    expect(await hasHorizontalScroll(page)).toBe(false)
    await shot('new')

    await page.goto(`/trips/${first}`)
    await expect(page.getByRole('navigation', { name: '여행 메뉴' })).toBeVisible()
    expect(await hasHorizontalScroll(page)).toBe(false)
    await shot('cover')
  })
}
