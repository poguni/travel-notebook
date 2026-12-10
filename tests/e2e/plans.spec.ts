import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']
const TILE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
)

function seed(db: FakeDb) {
  return seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카 2박 3일', start_date: DATES[0], end_date: DATES[2] },
    DATES,
  )
}

function seedPlace(db: FakeDb, tripId: unknown, dayIndex: number, row: Record<string, unknown>) {
  const day = db.tables.tn_days.filter((d) => d.trip_id === tripId)[dayIndex]
  const now = new Date().toISOString()
  const place = {
    id: `place-${db.tables.tn_places.length + 1}`,
    user_id: FAKE_USER.id,
    trip_id: tripId,
    day_id: day.id,
    lat: null,
    lng: null,
    visit_order: 0,
    visit_time: null,
    memo: null,
    created_at: now,
    updated_at: now,
    ...row,
  }
  db.tables.tn_places.push(place)
  return place
}

function seedPlan(db: FakeDb, tripId: unknown, row: Record<string, unknown>) {
  const now = new Date(Date.now() + db.tables.tn_plans.length).toISOString()
  db.tables.tn_plans.push({
    id: `plan-${db.tables.tn_plans.length + 1}`,
    user_id: FAKE_USER.id,
    trip_id: tripId,
    time: null,
    place_id: null,
    memo: null,
    done: false,
    created_at: now,
    updated_at: now,
    ...row,
  })
}

const dayCard = (page: Page, n: number) =>
  page.getByRole('region', { name: new RegExp(`^DAY ${n} · `) })

test('날짜별로 일정을 적고, 시간순으로 보고, 완료 체크하고, 다른 날로 옮기고, 뺀다', async ({
  page,
}, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/plans`)
  await expect(page.getByRole('heading', { level: 1, name: '일정' })).toBeVisible()
  await expect(page.getByText('아직 적은 일정이 없어요.')).toBeVisible()
  // 일정이 없어도 여행 날짜마다 카드가 있다
  await expect(page.getByRole('region', { name: /^DAY \d · / })).toHaveCount(3)

  const day2 = dayCard(page, 2)
  await day2.getByRole('button', { name: 'DAY 2에 일정 더하기' }).click()
  await expect(day2.getByLabel('일정 제목')).toBeFocused()
  await expect(day2.getByLabel('날짜')).toHaveValue(DATES[1])
  await day2.getByRole('button', { name: '일정 더하기', exact: true }).click()
  await expect(day2.getByRole('alert')).toHaveText('일정 제목을 적어 주세요.')

  for (const [title, time] of [
    ['도톤보리 저녁', '18:00'],
    ['기념품 사기', ''],
    ['오사카성 천수각', '10:00'],
  ]) {
    if (!(await day2.getByLabel('일정 제목').isVisible()))
      await day2.getByRole('button', { name: 'DAY 2에 일정 더하기' }).click()
    await day2.getByLabel('일정 제목').fill(title)
    if (time) await day2.getByLabel('시간').fill(time)
    await day2.getByRole('button', { name: '일정 더하기', exact: true }).click()
    await expect(day2.getByRole('button', { name: 'DAY 2에 일정 더하기' })).toBeFocused()
  }
  // 시간순, 시간 없는 일정은 맨 뒤
  await expect(day2.getByRole('listitem')).toHaveText([
    /10:00\s*오사카성 천수각/,
    /18:00\s*도톤보리 저녁/,
    /^기념품 사기/,
  ])

  // 완료 체크
  await day2.getByRole('checkbox', { name: '10:00오사카성 천수각' }).check()
  await expect(day2.getByRole('heading')).toContainText('1/3 끝냄')
  await expect(page.getByText('일정 3개 중 1개 끝냈어요.')).toBeVisible()
  await expect
    .poll(() => db.tables.tn_plans.find((p) => p.title === '오사카성 천수각')?.done)
    .toBe(true)

  // 다른 날로 옮기기 + 메모
  await day2.getByRole('button', { name: '기념품 사기 고치기' }).click()
  await day2.getByLabel('날짜').selectOption(DATES[2])
  await day2.getByLabel('메모 (선택)').fill('공항 면세점')
  await day2.getByRole('button', { name: '고친 일정 저장' }).click()
  const day3 = dayCard(page, 3)
  await expect(day3.getByRole('listitem')).toHaveText([/기념품 사기\s*공항 면세점/])
  await expect(day2.getByRole('listitem')).toHaveCount(2)

  await page.screenshot({
    path: `test-results/shots/m5-${info.project.name}-plans.png`,
    fullPage: true,
  })

  // 빼기
  await day3.getByRole('button', { name: '기념품 사기 고치기' }).click()
  await day3.getByRole('button', { name: '빼기' }).click()
  const dialog = page.getByRole('dialog', { name: '일정을 뺄까요?' })
  await dialog.getByRole('button', { name: '빼기' }).click()
  await expect(day3.getByRole('listitem')).toHaveCount(0)
  await expect(day3.getByRole('button', { name: 'DAY 3에 일정 더하기' })).toBeFocused()
  expect(db.tables.tn_plans).toHaveLength(2)
})

test('일정에 장소를 연결하면 목록과 지도에 함께 보인다', async ({ page }, info) => {
  await page.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: TILE }),
  )
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedPlace(db, trip.id, 1, { name: '오사카성', lat: 34.6873, lng: 135.5262, visit_order: 0 })
  seedPlace(db, trip.id, 1, { name: '도톤보리', lat: 34.6687, lng: 135.5013, visit_order: 1 })
  seedPlace(db, trip.id, 0, { name: '간사이국제공항', lat: 34.4347, lng: 135.244 })
  await page.goto(`/trips/${trip.id}/plans`)

  const day2 = dayCard(page, 2)
  await day2.getByRole('button', { name: 'DAY 2에 일정 더하기' }).click()
  await day2.getByLabel('일정 제목').fill('천수각 전망대')
  await day2.getByLabel('시간').fill('10:30')
  // 장소는 날짜별로 묶여 있다
  const select = day2.getByLabel('장소 연결 (선택)')
  await expect(select.locator('optgroup')).toHaveCount(2)
  await expect(select.locator('optgroup').nth(1)).toHaveAttribute('label', 'DAY 2 · 10.15')
  await select.selectOption({ label: '오사카성' })
  await day2.getByRole('button', { name: '일정 더하기', exact: true }).click()
  expect(db.tables.tn_plans[0].place_id).toBe('place-1')

  const link = day2.getByRole('link', { name: '연결한 장소 오사카성, 지도에서 보기' })
  await expect(link).toBeVisible()
  await link.click()
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/map[?]day=${DATES[1]}$`))

  // 지도 핀에도 일정이 함께 보인다
  const pin = page.getByRole('button', { name: 'DAY 2 · 1번째 오사카성 · 일정 1개' })
  await pin.click()
  const popup = page.locator('.leaflet-popup')
  await expect(popup.getByRole('list', { name: '연결한 일정' })).toHaveText('10:30 천수각 전망대')
  // 핀 설명이 다 나타나고 지도가 그 쪽으로 옮겨 간 뒤에 찍습니다
  await expect(popup).toHaveCSS('opacity', '1')
  await expect(popup).toBeInViewport({ ratio: 1 })
  await page.waitForTimeout(400)
  await page.screenshot({ path: `test-results/shots/m5-${info.project.name}-plan-map.png` })
})

test('연결한 장소를 지우면 일정은 남고 연결만 풀린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  const place = seedPlace(db, trip.id, 1, { name: '오사카성' })
  seedPlan(db, trip.id, { date: DATES[1], title: '천수각 전망대', place_id: place.id })
  await page.goto(`/trips/${trip.id}/plans`)
  await expect(page.getByRole('link', { name: /연결한 장소 오사카성/ })).toBeVisible()

  // 날짜별 쪽에서 장소를 뺀다
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  const places = page.getByRole('region', { name: '오늘의 동선' })
  await places.getByRole('button', { name: '오사카성 고치기' }).click()
  await places.getByRole('button', { name: '빼기' }).click()
  await page
    .getByRole('dialog', { name: '장소를 뺄까요?' })
    .getByRole('button', { name: '빼기' })
    .click()
  await expect(places.getByText('아직 적은 장소가 없어요.')).toBeVisible()

  await page.goto(`/trips/${trip.id}/plans`)
  const day2 = dayCard(page, 2)
  await expect(day2.getByRole('listitem')).toHaveText([/천수각 전망대/])
  await expect(day2.getByRole('link', { name: /연결한 장소/ })).toHaveCount(0)
  expect(db.tables.tn_plans).toHaveLength(1)
  expect(db.tables.tn_plans[0].place_id).toBeNull()

  // 고치기 양식에서도 연결하지 않음으로 보인다
  await day2.getByRole('button', { name: '천수각 전망대 고치기' }).click()
  await expect(day2.getByLabel('장소 연결 (선택)')).toHaveValue('')
})

test('완료 체크를 저장하지 못하면 알려 주고 되돌린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedPlan(db, trip.id, { date: DATES[0], title: '체크인' })
  await page.goto(`/trips/${trip.id}/plans`)
  db.failWrites = true
  const box = page.getByRole('checkbox', { name: '체크인' })
  await box.check()
  await expect(page.getByRole('alert')).toContainText('일정을 저장하지 못했어요')
  await expect(box).not.toBeChecked()
})

test('여행 기간 밖에 남은 일정도 보이고, 여행 날짜로 옮길 수 있다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedPlan(db, trip.id, { date: '2026-10-20', title: '돌아오는 길 쇼핑' })
  await page.goto(`/trips/${trip.id}/plans`)
  const out = page.getByRole('region', { name: '10.20 (화)' })
  await expect(out).toContainText('여행 기간 밖의 날짜예요.')
  await expect(out.getByRole('button', { name: /일정 더하기/ })).toHaveCount(0)
  await out.getByRole('button', { name: '돌아오는 길 쇼핑 고치기' }).click()
  await out.getByLabel('날짜').selectOption(DATES[2])
  await out.getByRole('button', { name: '고친 일정 저장' }).click()
  await expect(dayCard(page, 3).getByRole('listitem')).toHaveText([/돌아오는 길 쇼핑/])
  await expect(page.getByRole('region', { name: '10.20 (화)' })).toHaveCount(0)
})

for (const theme of ['voyage', 'mallang'])
  test(`${theme} 테마: 일정 화면`, async ({ page }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    const place = seedPlace(db, trip.id, 1, { name: '오사카성' })
    seedPlan(db, trip.id, {
      date: DATES[1],
      time: '10:00:00',
      title: '천수각',
      place_id: place.id,
      done: true,
    })
    seedPlan(db, trip.id, {
      date: DATES[1],
      time: '18:00:00',
      title: '도톤보리 저녁',
      memo: '쿠시카츠',
    })
    seedPlan(db, trip.id, { date: DATES[0], title: '체크인' })
    await page.goto(`/trips/${trip.id}/plans`)
    await expect(page.getByText('일정 3개 중 1개 끝냈어요.')).toBeVisible()
    await page.screenshot({
      path: `test-results/shots/m5-${info.project.name}-${theme}-plans.png`,
      fullPage: true,
    })
  })

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 날짜별 쪽에 그날 끝낸 일정만 참고용으로 보여 준다`, async ({
    page,
  }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    seedPlan(db, trip.id, { date: DATES[1], time: '18:00:00', title: '도톤보리 저녁', done: true })
    seedPlan(db, trip.id, { date: DATES[1], title: '기념품 사기', done: true })
    seedPlan(db, trip.id, { date: DATES[1], time: '10:00:00', title: '천수각', done: true })
    seedPlan(db, trip.id, { date: DATES[1], time: '13:00:00', title: '아직 안 간 곳' })
    seedPlan(db, trip.id, { date: DATES[0], time: '15:00:00', title: '체크인', done: true })
    await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)

    const done = page.getByRole('region', { name: '끝낸 일정' })
    // 끝낸 것만, 시간순(시간 없는 일정은 맨 뒤). 여기서는 고칠 수 없다
    await expect(done.getByRole('listitem')).toHaveText([
      /10:00\s*천수각/,
      /18:00\s*도톤보리 저녁/,
      /기념품 사기/,
    ])
    await expect(done.getByRole('checkbox')).toHaveCount(0)
    await expect(done.getByRole('button')).toHaveCount(0)
    await done.scrollIntoViewIfNeeded()
    await done.screenshot({
      path: `test-results/shots/m5-${info.project.name}-${theme}-done-plans.png`,
    })

    await done.getByRole('link', { name: '일정에서 보기' }).click()
    await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/plans$`))
  })

test('끝낸 일정이 없으면 칸을 두지 않고, 일정 화면에서 체크하면 날짜별 쪽에 나타난다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedPlan(db, trip.id, { date: DATES[2], time: '09:00:00', title: '공항 가는 길' })
  await page.goto(`/trips/${trip.id}/days/${DATES[2]}`)
  await expect(page.getByRole('region', { name: '오늘의 동선' })).toBeVisible()
  await expect(page.getByRole('region', { name: '끝낸 일정' })).toHaveCount(0)

  await page.goto(`/trips/${trip.id}/plans`)
  await page.getByRole('checkbox', { name: '09:00공항 가는 길' }).check()
  await expect.poll(() => db.tables.tn_plans[0].done).toBe(true)
  await page.goto(`/trips/${trip.id}/days/${DATES[2]}`)
  await expect(page.getByRole('region', { name: '끝낸 일정' })).toContainText('09:00공항 가는 길')
})
