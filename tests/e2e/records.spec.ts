import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip } from './fakeDb'

// 여행기록 (PRD F-20, DESIGN.md 4.9.6): 서울 25개 구 지도에 다녀온 곳 기록하기

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

async function jpeg(page: Page) {
  const base64 = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 400
    c.height = 300
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#3a7'
    ctx.fillRect(0, 0, 400, 300)
    return c.toDataURL('image/jpeg', 0.9).split(',')[1]
  })
  return Buffer.from(base64, 'base64')
}

/** 구 경계 안쪽의 한 점을 눌러 지도에서 고릅니다 (경계 상자 가운데는 이웃 구일 수 있음) */
async function clickRegion(page: Page, code: string) {
  const point = await page.locator(`path[data-region="${code}"]`).evaluate((el) => {
    const path = el as SVGPathElement
    const box = path.getBBox()
    const svg = path.ownerSVGElement!
    const pt = svg.createSVGPoint()
    for (let fy = 0.5, step = 0; step < 40; step++) {
      for (let fx = 0.1; fx < 1; fx += 0.1) {
        pt.x = box.x + box.width * fx
        pt.y = box.y + box.height * fy
        if (path.isPointInFill(pt)) {
          const s = pt.matrixTransform(svg.getScreenCTM()!)
          return { x: s.x, y: s.y }
        }
      }
      fy = 0.5 + (step % 2 ? 1 : -1) * Math.ceil((step + 1) / 2) * 0.05
    }
    throw new Error('안쪽 점을 찾지 못함')
  })
  await page.mouse.click(point.x, point.y)
}

const side = (page: Page) => page.getByRole('region', { name: /기록$|^지역 목록$/ })

test('메뉴에서 열고, 지도에서 구를 눌러 기록을 더하고 고치고 지운다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  // 데스크탑은 사이드바 메뉴, 스마트폰·태블릿은 제목 오른쪽 아이콘
  await page.goto('/')
  await page.getByRole('link', { name: '여행기록' }).click()
  await expect(page).toHaveURL(/\/records\/seoul$/)
  await expect(page.getByRole('heading', { name: '여행기록', level: 1 })).toBeVisible()
  await expect(page.getByText('서울 25개 구 중 0곳')).toBeVisible()
  await expect(page.getByText('아직 다녀온 곳을 적지 않았어요.')).toBeVisible()
  await expect(page.locator('path[data-region]')).toHaveCount(25)
  expect(await hasHorizontalScroll(page)).toBe(false)

  // 지도에서 종로구를 누르면 오른쪽(아래) 칸이 종로구 기록으로 바뀝니다
  await clickRegion(page, '11110')
  await expect(page).toHaveURL(/region=11110/)
  await expect(page.getByRole('heading', { name: '종로구', level: 2 })).toBeVisible()
  await expect(page.getByText('아직 안 가 봄')).toBeVisible()

  await page.getByRole('button', { name: '기록 더하기' }).click()
  const year = page.getByRole('spinbutton', { name: '연도' })
  await expect(year).toBeFocused()
  await year.fill('2019')
  await page.getByRole('combobox', { name: '월' }).selectOption('5')
  await page.getByRole('textbox', { name: '메모 (선택)' }).fill('경복궁 야간 개장')
  await page.getByRole('textbox', { name: '함께 간 사람 (선택)' }).fill('가족')
  await page.getByRole('radio', { name: '하트' }).check({ force: true })
  await page.getByRole('button', { name: '저장', exact: true }).click()

  await expect(
    page.getByRole('status').filter({ hasText: '종로구 기록을 저장했어요.' }),
  ).toBeVisible()
  await expect(page.getByText('서울 25개 구 중 1곳')).toBeVisible()
  await expect(side(page).getByText('2019년 5월', { exact: true })).toBeVisible()
  await expect(side(page).getByText('경복궁 야간 개장')).toBeVisible()
  expect(db.tables.tn_visits).toHaveLength(1)
  expect(db.tables.tn_visits[0]).toMatchObject({
    atlas: 'seoul',
    region_code: '11110',
    year: 2019,
    month: 5,
    day: null,
    memo: '경복궁 야간 개장',
    companions: '가족',
    sticker: 'heart',
    trip_id: null,
  })
  // 기본 표시는 도장
  await expect(page.locator('[data-mark-for="11110"] circle')).toHaveCount(2)

  // 고치기: 메모를 바꿉니다
  await page.getByRole('button', { name: '2019년 5월 기록 고치기' }).click()
  await page.getByRole('textbox', { name: '메모 (선택)' }).fill('경복궁 야경')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(side(page).getByText('경복궁 야경')).toBeVisible()
  expect(db.tables.tn_visits[0].memo).toBe('경복궁 야경')

  // 지우기: 확인 대화상자를 거칩니다
  await page.getByRole('button', { name: '2019년 5월 기록 고치기' }).click()
  await page.getByRole('button', { name: '기록 지우기' }).click()
  const dialog = page.getByRole('dialog', { name: '이 기록을 지울까요?' })
  await dialog.getByRole('button', { name: '지우기' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '종로구 기록을 지웠어요.' }),
  ).toBeVisible()
  expect(db.tables.tn_visits).toHaveLength(0)
  await expect(page.getByText('서울 25개 구 중 0곳')).toBeVisible()

  // 지역 목록으로 돌아가기
  await page.getByRole('button', { name: '지역 목록' }).click()
  await expect(page.getByRole('heading', { name: '지역 목록' })).toBeVisible()
})

test('지역 목록만으로 기록하고, 한 구에 여러 번 기록하면 표시 방식마다 다르게 보인다', async ({
  page,
}) => {
  const server = await loginAsFakeUser(page)
  const v = (over: Record<string, unknown>) => ({
    id: crypto.randomUUID(),
    user_id: FAKE_USER.id,
    atlas: 'seoul',
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...over,
  })
  server.db.tables.tn_visits.push(
    v({ region_code: '11680', year: 2015 }),
    v({ region_code: '11680', year: 2022, month: 3, sticker: 'food' }),
    v({ region_code: '11440', year: 2024, month: 5 }),
  )
  await page.goto('/records/seoul')
  await expect(page.getByText('서울 25개 구 중 2곳')).toBeVisible()

  // 목록: 다녀온 곳이 최근 방문순으로 먼저
  const items = page.getByRole('list').last().getByRole('button')
  await expect(items.nth(0)).toContainText('마포구')
  await expect(items.nth(0)).toContainText('1번 · 최근 2024년 5월')
  await expect(items.nth(1)).toContainText('강남구')
  await expect(items.nth(1)).toContainText('2번 · 최근 2022년 3월')

  // 찾기
  await page.getByRole('searchbox', { name: '지역 이름 찾기' }).fill('송파')
  await expect(items).toHaveCount(1)
  await items.first().click()
  await expect(page.getByRole('heading', { name: '송파구', level: 2 })).toBeVisible()
  // 고른 지역 칸으로 포커스가 옮겨 가 키보드로 바로 이어 쓸 수 있습니다
  await expect(page.getByRole('region', { name: '송파구 기록' })).toBeFocused()

  // 키보드로 기록 더하기
  await page.getByRole('button', { name: '기록 더하기' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('spinbutton', { name: '연도' }).fill('2023')
  await page.getByRole('combobox', { name: '월' }).selectOption('2')
  const day = page.getByRole('combobox', { name: '일' })
  // 2023년 2월은 28일까지만 고를 수 있습니다
  await expect(day.locator('option')).toHaveCount(29)
  await day.selectOption('28')
  await page.keyboard.press('Enter')
  await expect(page.getByText('서울 25개 구 중 3곳')).toBeVisible()
  expect(server.db.tables.tn_visits.at(-1)).toMatchObject({
    region_code: '11710',
    year: 2023,
    month: 2,
    day: 28,
  })

  // 도장: 강남구는 두 번 → 도장 두 개(원 4개)
  await expect(page.locator('[data-mark-for="11680"] circle')).toHaveCount(4)

  // 핀: 두 번 이상이면 횟수 배지
  await page.getByRole('button', { name: '핀' }).click()
  await expect(page.getByRole('button', { name: '핀' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-mark-for="11680"]')).toContainText('2')
  await expect(page.locator('[data-mark-for="11440"] text')).toHaveCount(0)
  await expect.poll(() => server.settingsWrites.at(-1)?.body).toMatchObject({ atlas_mark: 'pin' })

  // 색칠: 다녀온 구 수만큼 칠한 경로
  await page.getByRole('button', { name: '색칠' }).click()
  await expect(page.locator('svg[data-mark="fill"] g path[fill-opacity]')).toHaveCount(3)
  await expect(page.locator('[data-mark-for]')).toHaveCount(0)

  // 스티커: 기록마다 고른 스티커 (안 고르면 비행기)
  await page.getByRole('button', { name: '스티커' }).click()
  await expect(page.locator('[data-mark-for="11680"] circle')).toHaveCount(2)

  // 고른 방식은 계정에 남아 다시 열어도 그대로
  await page.reload()
  await expect(page.getByRole('button', { name: '스티커' })).toHaveAttribute('aria-pressed', 'true')
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('색칠을 고르면 색상표가 나오고, 고른 색으로 칠하고 계정에 남긴다', async ({ page }) => {
  const server = await loginAsFakeUser(page)
  server.db.tables.tn_visits.push({
    id: 'visit-fill',
    user_id: FAKE_USER.id,
    atlas: 'seoul',
    region_code: '11440',
    year: 2024,
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  })
  await page.goto('/records/seoul')
  const colors = page.getByRole('group', { name: '색칠 색' })
  // 도장일 때는 색상표가 없습니다
  await expect(colors).toHaveCount(0)

  await page.getByRole('button', { name: '색칠' }).click()
  await expect(colors).toBeVisible()
  await expect(colors.getByRole('radio')).toHaveCount(17)
  await expect(colors.getByRole('radio', { name: '테마 색' })).toBeChecked()

  // 저장된 색을 불러오는 동안은 색상표가 잠겨 있습니다
  await expect(colors.getByRole('radio', { name: '파스텔 분홍' })).toBeEnabled()
  await colors.getByTitle('파스텔 분홍').click()
  await expect(colors.getByRole('radio', { name: '파스텔 분홍' })).toBeChecked()
  const layer = page.locator('svg[data-mark="fill"] g[style]')
  await expect(layer).toHaveCSS('fill', 'rgb(245, 179, 207)')
  await expect
    .poll(() => server.settingsWrites.at(-1)?.body)
    .toMatchObject({ atlas_fill: 'pink-pastel' })

  await colors.getByTitle('파랑', { exact: true }).click()
  await expect(layer).toHaveCSS('fill', 'rgb(30, 136, 229)')

  // 다시 열어도 고른 색 그대로
  await page.reload()
  await expect(
    page.getByRole('group', { name: '색칠 색' }).getByRole('radio', { name: '파랑', exact: true }),
  ).toBeChecked()
  await expect(layer).toHaveCSS('fill', 'rgb(30, 136, 229)')
  await page.screenshot({
    path: `test-results/shots/records-${test.info().project.name}-fill-colors.png`,
  })
})

test('여행 수첩을 연결하면 날짜가 여행 첫날로 채워지고, 사진 1장을 올린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '서울 야경 산책', start_date: '2025-10-14', end_date: '2025-10-15' },
    ['2025-10-14', '2025-10-15'],
  )
  await page.goto('/records/seoul?region=11140')
  await expect(page.getByRole('heading', { name: '중구', level: 2 })).toBeVisible()
  await page.getByRole('button', { name: '기록 더하기' }).click()
  await page.getByRole('combobox', { name: '여행 수첩 연결 (선택)' }).selectOption(String(trip.id))
  await expect(page.getByRole('spinbutton', { name: '연도' })).toHaveValue('2025')
  await expect(page.getByRole('combobox', { name: '월' })).toHaveValue('10')
  await expect(page.getByRole('combobox', { name: '일' })).toHaveValue('14')

  await page
    .locator('input[type="file"]')
    .setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: await jpeg(page) }])
  await expect(page.getByRole('img', { name: '고른 사진' })).toBeVisible()
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '중구 기록을 저장했어요.' }),
  ).toBeVisible()

  const row = { ...db.tables.tn_visits[0] }
  expect(row).toMatchObject({ trip_id: trip.id, year: 2025, month: 10, day: 14 })
  expect(String(row.photo_path)).toMatch(new RegExp(`^${FAKE_USER.id}/visits/`))
  expect(db.files.has(String(row.thumb_path))).toBe(true)
  await expect(side(page).getByRole('link', { name: '서울 야경 산책 수첩 펼치기' })).toBeVisible()

  // 사진 빼기 → 파일도 지워집니다
  await page.getByRole('button', { name: '2025년 10월 14일 기록 고치기' }).click()
  await page.getByRole('button', { name: '사진 빼기' }).click()
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '중구 기록을 저장했어요.' }),
  ).toBeVisible()
  expect(db.tables.tn_visits[0].photo_path).toBeNull()
  expect(db.removedFiles).toContain(String(row.thumb_path))
})

test('연도를 비우면 저장하지 않고 알려 준다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  await page.goto('/records/seoul?region=11650')
  await page.getByRole('button', { name: '기록 더하기' }).click()
  await page.getByRole('spinbutton', { name: '연도' }).fill('')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('연도를 적어 주세요.')
  await expect(page.getByRole('spinbutton', { name: '연도' })).toBeFocused()
  expect(db.tables.tn_visits).toHaveLength(0)
})

for (const theme of ['paper', 'voyage', 'mallang']) {
  test(`세 테마 화면 (${theme})`, async ({ page }) => {
    const server = await loginAsFakeUser(page, theme)
    const codes = ['11110', '11440', '11680', '11680', '11710', '11545']
    codes.forEach((code, i) =>
      server.db.tables.tn_visits.push({
        id: `00000000-0000-4000-9000-00000000000${i}`,
        user_id: FAKE_USER.id,
        atlas: 'seoul',
        region_code: code,
        year: 2015 + i,
        month: null,
        day: null,
        memo: null,
        companions: null,
        trip_id: null,
        photo_path: null,
        thumb_path: null,
        sticker: ['plane', 'heart', 'star', 'camera', 'food', 'mountain'][i],
        created_at: '2026-12-15T00:00:00Z',
        updated_at: '2026-12-15T00:00:00Z',
      }),
    )
    await page.goto('/records/seoul?region=11680')
    await expect(page.getByText('서울 25개 구 중 5곳')).toBeVisible()
    expect(await hasHorizontalScroll(page)).toBe(false)
    const project = test.info().project.name
    for (const mark of ['도장', '핀', '색칠', '스티커']) {
      await page.getByRole('button', { name: mark, exact: true }).click()
      await expect(page.getByRole('button', { name: mark, exact: true })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      await page.screenshot({
        path: `test-results/shots/records-${project}-${theme}-${mark}.png`,
        fullPage: true,
      })
    }
  })
}
