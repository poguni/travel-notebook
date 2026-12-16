import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 오늘 쪽·현재 여행 바로 가기 (PRD 5.2, 구현 계획 4.3)

function seedTwo(db: FakeDb) {
  const osaka = seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카', start_date: '2026-10-14', end_date: '2026-10-16' },
    ['2026-10-14', '2026-10-15', '2026-10-16'],
  )
  const jeju = seedTrip(
    db,
    FAKE_USER.id,
    { title: '제주', start_date: '2026-05-02', end_date: '2026-05-04' },
    ['2026-05-02', '2026-05-03', '2026-05-04'],
  )
  return { osaka, jeju }
}

test('여행 기간 안이면 오늘 쪽이 바로 열린다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-15T09:00:00'))
  const { db } = await loginAsFakeUser(page, 'paper')
  const { osaka } = seedTwo(db)
  await page.goto('/today')
  await expect(page).toHaveURL(`/trips/${osaka.id}/days/2026-10-15`)
  await expect(page.getByRole('tab', { name: /DAY 2/ })).toHaveAttribute('aria-selected', 'true')
})

test('여행 중이 아니면 마지막으로 연 여행의 마지막으로 연 쪽이 열린다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-06T09:00:00'))
  const server = await loginAsFakeUser(page, 'paper')
  const { jeju } = seedTwo(db(server))
  await page.goto(`/trips/${jeju.id}/days/2026-05-03`)
  await expect(page.getByRole('tab', { name: /DAY 2/ })).toHaveAttribute('aria-selected', 'true')
  // 연 여행은 계정에 저장되어 다른 기기에서도 이어진다
  await expect.poll(() => server.settings?.last_trip_id).toBe(jeju.id)

  await page.goto('/')
  await page.goto('/today')
  await expect(page).toHaveURL(`/trips/${jeju.id}/days/2026-05-03`)
  // 주소는 쪽 화면이 그려지기 전에 바뀌고, 쪽 화면이 그려진 뒤에 "마지막으로 연 쪽"을 다시 적습니다.
  // 화면이 다 나온 뒤에 지워야 지운 뒤에 다시 적히지 않습니다.
  await expect(page.getByRole('tab', { name: /DAY 2/ })).toHaveAttribute('aria-selected', 'true')

  // 다른 기기(쪽 기록이 없음)에서는 같은 여행의 DAY 1
  await page.evaluate(() => localStorage.clear())
  await page.goto('/today')
  await expect(page).toHaveURL(`/trips/${jeju.id}/days/2026-05-02`)
})

test('지도·경비 바로 가기는 현재 여행의 화면으로 보낸다', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-10-14T09:00:00'))
  const { db } = await loginAsFakeUser(page, 'paper')
  const { osaka } = seedTwo(db)
  await page.goto('/current/map')
  await expect(page).toHaveURL(`/trips/${osaka.id}/map`)
  await page.goto('/current/expenses')
  await expect(page).toHaveURL(`/trips/${osaka.id}/expenses`)
  // 모르는 구역은 책장으로
  await page.goto('/current/unknown')
  await expect(page).toHaveURL('/')
})

test('여행이 없으면 새 여행 만들기로 보낸다', async ({ page }) => {
  await loginAsFakeUser(page, 'paper')
  await page.goto('/today')
  await expect(page).toHaveURL('/trips/new')
  await expect(page.getByRole('heading', { level: 1, name: '새 여행 수첩' })).toBeVisible()
})

const db = (server: { db: FakeDb }) => server.db
