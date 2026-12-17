import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip } from './fakeDb'

test('설정에서 내 여행 수첩 데이터를 JSON 파일 하나로 내려받는다 (다른 사용자 데이터·사진 파일 없음)', async ({
  page,
}) => {
  const server = await loginAsFakeUser(page, 'voyage')
  const { db } = server
  const trip = seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '오사카',
      start_date: '2026-10-14',
      end_date: '2026-10-15',
      cover_photo_path: `${FAKE_USER.id}/t/cover.webp`,
    },
    ['2026-10-14', '2026-10-15'],
  )
  const day = db.tables.tn_days.find((d) => d.trip_id === trip.id)!
  day.lines = ['타코야키']
  const now = new Date().toISOString()
  db.tables.tn_photos.push({
    id: 'photo-1',
    user_id: FAKE_USER.id,
    trip_id: trip.id,
    day_id: day.id,
    storage_path: `${FAKE_USER.id}/t/a.webp`,
    thumb_path: `${FAKE_USER.id}/t/a-thumb.webp`,
    position: 0,
    created_at: now,
    updated_at: now,
  })
  db.tables.tn_plans.push({
    id: 'plan-1',
    user_id: FAKE_USER.id,
    trip_id: trip.id,
    date: '2026-10-15',
    title: '쇼핑',
    done: false,
    created_at: now,
    updated_at: now,
  })
  const visit = (id: string, atlas: string, region_code: string) => ({
    id,
    user_id: FAKE_USER.id,
    atlas,
    region_code,
    year: 2026,
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    fill_color: null,
    created_at: now,
    updated_at: now,
  })
  db.tables.tn_visits.push(
    visit('visit-1', 'seoul', '11110'),
    visit('visit-2', 'korea', '11'),
    visit('visit-3', 'world', 'JP'),
  )
  // 다른 사용자의 여행: 실제 서버에서는 RLS가 막고, 앱도 user_id로 한 번 더 거릅니다
  seedTrip(
    db,
    'someone-else',
    { title: '남의 여행', start_date: '2026-01-01', end_date: '2026-01-01' },
    ['2026-01-01'],
  )

  await page.goto('/settings')
  const section = page.getByRole('region', { name: '데이터 내보내기' })
  await expect(section).toContainText('사진 파일은 들어가지 않고')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    section.getByRole('button', { name: 'JSON 파일로 내려받기' }).click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^travel-notebook-\d{4}-\d{2}-\d{2}\.json$/)
  await expect(section.getByRole('status')).toHaveText(
    '내려받았어요: 여행 1개, 쪽 2개, 사진 1장, 장소 0곳, 지출 0건, 준비물 0개, 일정 1개, 여행기록 3개',
  )

  const file = JSON.parse(await readFile(await download.path(), 'utf8'))
  expect(file).toMatchObject({ app: 'travel-notebook', format: 2, user_id: FAKE_USER.id })
  expect(file.settings).toMatchObject({ theme: 'voyage' })
  expect(Object.keys(file.tables)).toEqual([
    'tn_trips',
    'tn_days',
    'tn_photos',
    'tn_places',
    'tn_expenses',
    'tn_checklist_items',
    'tn_plans',
    'tn_visits',
  ])
  expect(file.tables.tn_trips.map((t: { title: string }) => t.title)).toEqual(['오사카'])
  expect(file.tables.tn_trips[0].cover_photo_path).toBe(`${FAKE_USER.id}/t/cover.webp`)
  expect(file.tables.tn_days.map((d: { lines: string[] }) => d.lines)).toContainEqual(['타코야키'])
  expect(file.tables.tn_photos[0]).toMatchObject({ storage_path: `${FAKE_USER.id}/t/a.webp` })
  // 여행기록에는 지역 코드 바로 뒤에 한글 이름이 붙는다
  expect(
    file.tables.tn_visits.map((v: Record<string, unknown>) => [
      v.atlas,
      v.region_code,
      v.region_name,
    ]),
  ).toEqual([
    ['seoul', '11110', '종로구'],
    ['korea', '11', '서울'],
    ['world', 'JP', '일본'],
  ])
  expect(Object.keys(file.tables.tn_visits[0]).indexOf('region_name')).toBe(
    Object.keys(file.tables.tn_visits[0]).indexOf('region_code') + 1,
  )
  // 다른 사용자 행은 하나도 없다
  const text = JSON.stringify(file)
  expect(text).not.toContain('someone-else')
  expect(text).not.toContain('남의 여행')
})

test('데이터를 모으지 못하면 알리고, 다시 누르면 내려받는다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  seedTrip(db, FAKE_USER.id, { title: '부산', start_date: '2026-01-01', end_date: '2026-01-01' }, [
    '2026-01-01',
  ])
  let fail = true
  await page.route('**/rest/v1/tn_plans**', (route) =>
    fail ? route.fulfill({ status: 500, body: '{}' }) : route.fallback(),
  )
  await page.goto('/settings')
  const button = page.getByRole('button', { name: 'JSON 파일로 내려받기' })
  await button.click()
  await expect(page.getByRole('alert')).toContainText('데이터를 모으지 못했어요.')

  fail = false
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  expect(download.suggestedFilename()).toMatch(/\.json$/)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(
    page.getByRole('region', { name: '데이터 내보내기' }).getByRole('status'),
  ).toContainText('여행 1개, 쪽 1개')
})
