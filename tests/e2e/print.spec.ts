import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 수첩 인쇄 (PRD F-16): 표지 + 날짜별 쪽을 A5 종이로, 브라우저 인쇄로 PDF

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']
const COLORS = ['#e07a5f', '#3d85c6', '#81b29a', '#f2cc8f']

/** 색이 칠해진 시험용 그림 (사진 대신) */
const svg = (color: string) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${color}"/><circle cx="300" cy="80" r="40" fill="#fff8"/></svg>`,
  )

function seed(db: FakeDb) {
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '오사카 3박 4일',
      destination: '오사카, 일본',
      code: 'KIX',
      start_date: DATES[0],
      end_date: DATES[2],
      tags: ['가족여행'],
      cover_photo_path: `${FAKE_USER.id}/t/p0_thumb.webp`,
    },
    DATES,
  )
  const days = db.tables.tn_days.filter((d) => d.trip_id === trip.id)
  Object.assign(days[0], {
    lines: ['오사카성 천수각에 올랐다.', '점심은 구로몬 시장.', '밤에는 도톤보리.'],
    weather: 'sunny',
    mood: 5,
    decorations: {
      ticket: {
        kind: 'flight',
        from: '인천',
        fromCode: 'ICN',
        to: '간사이',
        toCode: 'KIX',
        time: '08:30',
        extra: '',
      },
      items: [
        { id: 's1', type: 'stamp', stamp: 'castle', page: 'photo', x: 0.85, y: 0.3, rot: -10 },
      ],
    },
  })
  // 둘째 날은 비어 있고, 셋째 날은 글만
  Object.assign(days[2], { lines: ['집으로.'] })
  db.files.set(`${FAKE_USER.id}/t/p0_thumb.webp`, {
    body: svg(COLORS[3]),
    contentType: 'image/svg+xml',
  })
  for (const [i, color] of COLORS.slice(0, 3).entries()) {
    const path = `${FAKE_USER.id}/t/p${i}.webp`
    db.files.set(path, { body: svg(color), contentType: 'image/svg+xml' })
    db.tables.tn_photos.push({
      id: `photo-${i}`,
      user_id: FAKE_USER.id,
      trip_id: trip.id,
      day_id: days[0].id,
      storage_path: path,
      thumb_path: `${FAKE_USER.id}/t/p${i}_thumb.webp`,
      position: i,
      caption: i === 0 ? '천수각' : null,
      width: 400,
      height: 300,
      taken_at: null,
      camera: null,
      f_number: null,
      exposure_time: null,
      iso: null,
      lat: null,
      lng: null,
      created_at: new Date().toISOString(),
    })
  }
  return String(trip.id)
}

const sheets = (page: Page) =>
  page.locator('section[aria-label="표지"], section[aria-label^="DAY "]')

test('여행 표지에서 수첩 인쇄로 가고, 표지와 기록한 날의 쪽이 A5 종이로 놓인다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const id = seed(db)
  await page.goto(`/trips/${id}`)
  await page.getByRole('link', { name: '수첩 인쇄·PDF' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${id}/print$`))
  await expect(page.getByRole('heading', { name: '수첩 인쇄·PDF', level: 1 })).toBeVisible()
  // 사이드바·탭 바 없이 종이만
  await expect(page.getByRole('navigation', { name: '수첩 메뉴' })).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: '하단 메뉴' })).toHaveCount(0)

  // 기록 없는 둘째 날은 빼고 표지 + 2장
  await expect(sheets(page)).toHaveCount(3)
  await expect(page.getByRole('status')).toHaveText('표지 1장 + 날짜별 쪽 2장')
  const day1 = page.getByRole('region', { name: 'DAY 1 쪽' })
  await expect(day1.getByText('DAY 1', { exact: true }).first()).toBeVisible()
  await expect(day1.getByText('2026년 10월 14일 수요일')).toBeVisible()
  await expect(day1.getByText('맑음')).toBeVisible()
  await expect(day1.getByText('최고')).toBeVisible()
  await expect(
    day1.getByRole('listitem').filter({ hasText: '오사카성 천수각에 올랐다.' }),
  ).toBeVisible()
  await expect(day1.getByRole('img', { name: '성 스탬프' })).toBeVisible()
  await expect(day1.getByRole('img', { name: 'DAY 1 기록 도장' })).toBeVisible()
  // 사진은 보기용 파일(긴 변 1600px)로
  await expect(day1.getByRole('img', { name: 'DAY 1 사진 1' })).toHaveAttribute('src', /p0\.webp/)
  await expect(day1.locator('ul img')).toHaveCount(3)
  await expect(day1.getByText('천수각', { exact: true })).toBeVisible()

  // 기록 없는 날도 넣기
  await page.getByRole('checkbox', { name: '기록 없는 날 빼기' }).uncheck()
  await expect(sheets(page)).toHaveCount(4)
  await expect(page.getByRole('region', { name: 'DAY 2 쪽' })).toBeVisible()

  // 종이는 A5 (148 × 210mm ≈ 559 × 794px). 좁은 화면은 줄여 보여 줍니다
  const box = await page.getByRole('region', { name: '표지' }).boundingBox()
  const scale = (page.viewportSize()?.width ?? 0) <= 640 ? 0.6 : 1
  expect(box!.width).toBeCloseTo(559 * scale, -1)
  expect(box!.height).toBeCloseTo(794 * scale, -1)
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    ),
  ).toBe(false)
  await page.screenshot({
    path: `test-results/shots/print-${test.info().project.name}.png`,
    fullPage: true,
  })
})

test('사진을 다 받으면 인쇄하기를 누를 수 있고, 인쇄 창을 연다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const id = seed(db)
  await page.addInitScript(() => {
    window.print = () => {
      ;(window as unknown as { printed: number }).printed =
        ((window as unknown as { printed?: number }).printed ?? 0) + 1
    }
  })
  await page.goto(`/trips/${id}/print`)
  const button = page.getByRole('button', { name: '인쇄하기' })
  await expect(button).toBeEnabled()
  await button.click()
  expect(await page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1)
  // 파일 이름이 여행 제목이 되도록
  await expect(page).toHaveTitle('오사카 3박 4일 - 여행 수첩')
})

test('인쇄하면 안내 줄은 빠지고 종이가 한 장씩 나뉜다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page, 'voyage')
  const id = seed(db)
  await page.goto(`/trips/${id}/print`)
  await expect(page.getByRole('button', { name: '인쇄하기' })).toBeEnabled()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('heading', { name: '수첩 인쇄·PDF' })).toBeHidden()
  const cover = page.getByRole('region', { name: '표지' })
  const box = await cover.boundingBox()
  expect(box!.width).toBeCloseTo(559, -1)
  expect(await cover.evaluate((el) => getComputedStyle(el).breakAfter)).toBe('page')
  // 테마 배경이 인쇄에서도 빠지지 않게
  expect(await cover.evaluate((el) => getComputedStyle(el).printColorAdjust)).toBe('exact')
  const pdf = test.info().project.name === 'desktop'
  if (pdf) {
    const file = await page.pdf({ preferCSSPageSize: true, printBackground: true })
    // 표지 + 2장 = 3쪽
    expect(file.toString('latin1').match(/\/Type\s*\/Page[^s]/g)?.length).toBe(3)
  }
})

for (const theme of ['paper', 'voyage', 'mallang']) {
  test(`${theme} 테마: 수첩 인쇄 화면이 접근성 규칙을 지킨다`, async ({ page }) => {
    const { db } = await loginAsFakeUser(page, theme)
    const id = seed(db)
    await page.goto(`/trips/${id}/print`)
    await expect(page.getByRole('button', { name: '인쇄하기' })).toBeEnabled()
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations).toEqual([])
    if (test.info().project.name === 'desktop')
      await page.screenshot({ path: `test-results/shots/print-${theme}.png`, fullPage: true })
  })
}
