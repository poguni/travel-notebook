import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 데이터 가져오기(복원): 내보낸 JSON을 미리 보고, 같은 id를 건너뛰거나 덮어써서 넣는다

const OLD_USER = 'old-account'

/** 내보내기 파일 모양: 이미 있는 여행 1개(제목을 바꿔 둠) + 새 여행·쪽·여행기록 */
function exportFile(existingTripId: string) {
  const now = '2026-12-17T01:00:00.000Z'
  const base = { user_id: OLD_USER, created_at: now, updated_at: now }
  return {
    app: 'travel-notebook',
    format: 2,
    exported_at: now,
    user_id: OLD_USER,
    photos_note: '',
    settings: { theme: 'mallang' },
    tables: {
      tn_trips: [
        {
          ...base,
          id: existingTripId,
          title: '부산 (파일)',
          start_date: '2026-01-01',
          end_date: '2026-01-01',
        },
        {
          ...base,
          id: 'trip-new',
          title: '제주',
          start_date: '2026-03-01',
          end_date: '2026-03-01',
        },
      ],
      tn_days: [
        { ...base, id: 'day-new', trip_id: 'trip-new', date: '2026-03-01', lines: ['한라산'] },
      ],
      tn_photos: [],
      tn_places: [],
      tn_expenses: [],
      tn_checklist_items: [],
      tn_plans: [],
      tn_visits: [
        {
          ...base,
          id: 'visit-new',
          atlas: 'seoul',
          region_code: '11110',
          region_name: '종로구',
          year: 2026,
        },
      ],
    },
  }
}

async function setup(page: Page): Promise<{ db: FakeDb; tripId: string }> {
  const { db } = await loginAsFakeUser(page)
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    { title: '부산', start_date: '2026-01-01', end_date: '2026-01-01' },
    ['2026-01-01'],
  )
  return { db, tripId: String(trip.id) }
}

async function chooseFile(page: Page, content: unknown) {
  await page.getByTestId('import-file').setInputFiles({
    name: 'travel-notebook-2026-12-17.json',
    mimeType: 'application/json',
    buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)),
  })
}

test('미리 보기에서 개수와 이미 있는 기록을 보여 주고, 기본(건너뛰기)으로 없는 기록만 넣는다', async ({
  page,
}) => {
  const { db, tripId } = await setup(page)
  await page.goto('/settings')
  const section = page.getByRole('region', { name: '데이터 가져오기' })
  await expect(section.getByRole('button', { name: 'JSON 파일 고르기' })).toBeVisible()
  await chooseFile(page, exportFile(tripId))

  await expect(section).toContainText('travel-notebook-2026-12-17.json')
  await expect(section.getByRole('list', { name: '파일에 든 기록' })).toHaveText(
    /여행 2개 \(이미 있음 1\)\s*쪽 1개\s*여행기록 1개/,
  )
  await expect(section).toContainText('다른 계정에서 내보낸 파일이에요.')
  await expect(section).toContainText('이미 있는 기록이 1개 있어요.')
  await expect(section.getByRole('radio', { name: /같은 기록은 건너뛰기/ })).toBeChecked()

  await section.getByRole('button', { name: '가져오기' }).click()
  await expect(section.getByRole('status')).toHaveText(
    '가져왔어요: 새로 넣은 기록 3개, 건너뛴 기록 1개',
  )
  // 미리 보기를 닫고 다시 고를 수 있다
  await expect(section.getByRole('button', { name: 'JSON 파일 고르기' })).toBeVisible()

  // 이미 있던 여행은 그대로, 새 기록은 지금 계정으로 들어간다
  expect(db.tables.tn_trips.find((t) => t.id === tripId)?.title).toBe('부산')
  const newTrip = db.tables.tn_trips.find((t) => t.id === 'trip-new')
  expect(newTrip).toMatchObject({ title: '제주', user_id: FAKE_USER.id })
  expect(db.tables.tn_days.find((d) => d.id === 'day-new')).toMatchObject({
    trip_id: 'trip-new',
    user_id: FAKE_USER.id,
    lines: ['한라산'],
  })
  const visit = db.tables.tn_visits.find((v) => v.id === 'visit-new')!
  expect(visit).toMatchObject({ region_code: '11110', user_id: FAKE_USER.id })
  expect(visit).not.toHaveProperty('region_name')
  expect(JSON.stringify(db.tables)).not.toContain(OLD_USER)

  // 넣은 여행이 책장에 보인다
  await page.goto('/')
  await expect(page.getByText('제주').first()).toBeVisible()
})

test('덮어쓰기를 고르면 같은 id의 기록을 파일 내용으로 바꾼다', async ({ page }) => {
  const { db, tripId } = await setup(page)
  await page.goto('/settings')
  const section = page.getByRole('region', { name: '데이터 가져오기' })
  await chooseFile(page, exportFile(tripId))
  await section.getByText('같은 기록은 덮어쓰기').click()
  await section.getByRole('button', { name: '가져오기' }).click()
  await expect(section.getByRole('status')).toHaveText(
    '가져왔어요: 새로 넣은 기록 3개, 덮어쓴 기록 1개',
  )
  expect(db.tables.tn_trips.find((t) => t.id === tripId)?.title).toBe('부산 (파일)')
  expect(db.tables.tn_trips).toHaveLength(2)
})

test('여행 수첩 파일이 아니면 알리고, 취소하면 아무것도 넣지 않는다', async ({ page }) => {
  const { db, tripId } = await setup(page)
  await page.goto('/settings')
  const section = page.getByRole('region', { name: '데이터 가져오기' })
  await chooseFile(page, { hello: 'world' })
  await expect(section.getByRole('alert')).toHaveText('여행 수첩에서 내보낸 파일이 아니에요.')

  await chooseFile(page, exportFile(tripId))
  await expect(section.getByRole('alert')).toHaveCount(0)
  await section.getByRole('button', { name: '취소' }).click()
  await expect(section.getByRole('button', { name: 'JSON 파일 고르기' })).toBeVisible()
  expect(db.tables.tn_trips).toHaveLength(1)
})

test('넣다가 실패하면 알리고, 다시 누르면 이어서 넣는다', async ({ page }) => {
  const { db, tripId } = await setup(page)
  await page.goto('/settings')
  const section = page.getByRole('region', { name: '데이터 가져오기' })
  await chooseFile(page, exportFile(tripId))
  db.failWrites = true
  await section.getByRole('button', { name: '가져오기' }).click()
  await expect(section.getByRole('alert')).toContainText('여행 목록을 넣다가 멈췄어요.')
  await expect(section.getByRole('alert')).toContainText('다시 누르면 이어서 넣어요.')

  db.failWrites = false
  await section.getByRole('button', { name: '가져오기' }).click()
  await expect(section.getByRole('status')).toContainText('가져왔어요')
  await expect(section.getByRole('alert')).toHaveCount(0)
  expect(db.tables.tn_trips).toHaveLength(2)
  expect(db.tables.tn_visits).toHaveLength(1)
})
