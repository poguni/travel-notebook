import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']

function seed(db: FakeDb) {
  return seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카 2박 3일', start_date: DATES[0], end_date: DATES[2] },
    DATES,
  )
}

test('날짜별 쪽에서 장소를 적고, 고치고, 순서를 바꾸고, 뺀다', async ({ page }, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await expect(section.getByText('아직 적은 장소가 없어요.')).toBeVisible()

  // 이름 없이 저장하면 알려 준다
  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  await expect(section.getByLabel('장소 이름')).toBeFocused()
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('alert')).toHaveText('장소 이름을 적어 주세요.')

  await section.getByLabel('장소 이름').fill('오사카성')
  await section.getByLabel('방문 시각').fill('10:00')
  await section.getByLabel('메모 (선택)').fill('천수각 꼭대기 바람')
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('button', { name: '+ 장소 더하기' })).toBeFocused()

  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  await section.getByLabel('장소 이름').fill('구로몬 시장')
  await section.getByLabel('장소 이름').press('Enter')

  const items = section.getByRole('listitem')
  await expect(items).toHaveCount(2)
  await expect(items.nth(0)).toContainText('오사카성')
  await expect(items.nth(0)).toContainText('10:00')
  await expect(items.nth(0)).toContainText('천수각 꼭대기 바람')
  await expect(items.nth(1)).toContainText('구로몬 시장')
  expect(db.tables.tn_places.map((p) => [p.name, p.visit_order, p.visit_time])).toEqual([
    ['오사카성', 0, '10:00'],
    ['구로몬 시장', 1, null],
  ])

  // 고치기: 이름·시각을 바꾸고 앞으로 옮긴다
  await section.getByRole('button', { name: '구로몬 시장 고치기' }).click()
  await section.getByLabel('장소 이름').fill('구로몬 시장 참치')
  await section.getByLabel('방문 시각').fill('09:30')
  await section.getByRole('button', { name: '앞으로' }).click()
  await expect(section.getByRole('button', { name: '앞으로' })).toBeDisabled()
  await section.getByRole('button', { name: '고친 장소 저장' }).click()
  await expect(items.nth(0)).toContainText('구로몬 시장 참치')
  await expect(items.nth(0)).toContainText('09:30')
  await expect(items.nth(1)).toContainText('오사카성')
  await expect(section.getByRole('button', { name: '구로몬 시장 참치 고치기' })).toBeFocused()

  // Esc로 고치기를 그만둔다
  await section.getByRole('button', { name: '오사카성 고치기' }).click()
  await section.getByLabel('장소 이름').fill('바뀌면 안 됨')
  await page.keyboard.press('Escape')
  await expect(items.nth(1)).toContainText('오사카성')

  await section.screenshot({ path: `test-results/shots/m3-${info.project.name}-places.png` })

  // 빼기: 확인 대화상자
  await section.getByRole('button', { name: '오사카성 고치기' }).click()
  await section.getByRole('button', { name: '빼기' }).click()
  const dialog = page.getByRole('dialog', { name: '장소를 뺄까요?' })
  await expect(dialog).toContainText('오사카성')
  await dialog.getByRole('button', { name: '빼기' }).click()
  await expect(items).toHaveCount(1)
  expect(db.tables.tn_places.map((p) => p.name)).toEqual(['구로몬 시장 참치'])

  // 다시 열어도 그대로
  await page.reload()
  await expect(page.getByRole('region', { name: '오늘의 동선' })).toContainText('구로몬 시장 참치')
})

test('지도 화면에서 날짜별로 장소를 적으면 그날 쪽에도 보인다', async ({ page }, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  db.tables.tn_places.push({
    id: 'p1',
    user_id: FAKE_USER.id,
    trip_id: trip.id,
    day_id: db.tables.tn_days[0].id,
    name: '간사이국제공항',
    lat: null,
    lng: null,
    visit_order: 0,
    visit_time: '11:20:00',
    memo: null,
    created_at: '2026-10-14T00:00:00Z',
    updated_at: '2026-10-14T00:00:00Z',
  })
  await page.goto(`/trips/${trip.id}/map`)
  await expect(page.getByRole('heading', { level: 1, name: '지도' })).toBeVisible()
  const day1 = page.getByRole('region', { name: 'DAY 1 · 10.14 (수)' })
  await expect(day1).toContainText('간사이국제공항')
  await expect(day1).toContainText('11:20')

  const day3 = page.getByRole('region', { name: 'DAY 3 · 10.16 (금)' })
  await day3.getByRole('button', { name: '+ 장소 더하기' }).click()
  await day3.getByLabel('장소 이름').fill('후시미 이나리')
  await day3.getByRole('button', { name: '장소 더하기' }).click()
  await expect(day3.getByRole('listitem')).toHaveCount(1)
  expect(db.tables.tn_places.find((p) => p.name === '후시미 이나리')?.day_id).toBe(
    db.tables.tn_days[2].id,
  )
  await page.screenshot({
    path: `test-results/shots/m3-${info.project.name}-map-list.png`,
    fullPage: true,
  })

  await page.getByRole('link', { name: 'DAY 3 쪽 펼치기' }).click()
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[2]}$`))
  await expect(page.getByRole('region', { name: '오늘의 동선' })).toContainText('후시미 이나리')
})

test('장소를 저장하지 못하면 알려 주고 양식은 그대로 둔다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const section = page.getByRole('region', { name: '오늘의 동선' })
  await section.getByRole('button', { name: '+ 장소 더하기' }).click()
  db.failWrites = true
  await section.getByLabel('장소 이름').fill('도톤보리')
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('alert')).toContainText('장소를 저장하지 못했어요')
  await expect(section.getByLabel('장소 이름')).toHaveValue('도톤보리')
  db.failWrites = false
  await section.getByRole('button', { name: '장소 더하기' }).click()
  await expect(section.getByRole('listitem')).toHaveCount(1)
})
