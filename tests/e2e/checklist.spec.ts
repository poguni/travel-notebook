import { expect, test } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16']

function seed(db: FakeDb, trip: Record<string, unknown> = {}) {
  return seedTrip(
    db,
    FAKE_USER.id,
    {
      title: '오사카 2박 3일',
      start_date: DATES[0],
      end_date: DATES[2],
      currency_code: 'JPY',
      exchange_rate: 9.2,
      ...trip,
    },
    DATES,
  )
}

function seedItem(db: FakeDb, tripId: unknown, row: Record<string, unknown>) {
  const now = new Date(Date.now() + db.tables.tn_checklist_items.length).toISOString()
  db.tables.tn_checklist_items.push({
    id: `chk-${db.tables.tn_checklist_items.length + 1}`,
    user_id: FAKE_USER.id,
    trip_id: tripId,
    category: 'etc',
    checked: false,
    position: 0,
    created_at: now,
    updated_at: now,
    ...row,
  })
}

const groupOf = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('region', { name: new RegExp(`^${name} \\d+/\\d+`) })

test('준비물을 더하고, 체크하고, 고치고, 순서를 바꾸고, 뺀다', async ({ page }, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/checklist`)
  await expect(page.getByRole('heading', { level: 1, name: '준비물' })).toBeVisible()
  await expect(page.getByText('아직 준비물이 없어요.')).toBeVisible()
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('0/0')

  const name = page.getByLabel('준비물 이름')
  // 이름 없이 더하면 알려 준다
  await page.getByRole('button', { name: '더하기', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('준비물 이름을 적어 주세요.')

  await name.fill('여권')
  await page.getByLabel('분류', { exact: true }).selectOption('documents')
  await name.press('Enter')
  // 더한 뒤에도 이름 칸에 머물러 이어서 적는다 (분류는 그대로)
  await expect(name).toHaveValue('')
  await expect(name).toBeFocused()
  await name.fill('전자 항공권')
  await name.press('Enter')
  await name.fill('보조 배터리')
  await page.getByLabel('분류', { exact: true }).selectOption('electronics')
  await page.getByRole('button', { name: '더하기', exact: true }).click()

  const docs = groupOf(page, '서류')
  await expect(docs.getByRole('checkbox')).toHaveCount(2)
  await expect(docs.getByRole('listitem')).toHaveText([/여권/, /전자 항공권/])
  await expect(groupOf(page, '전자기기').getByRole('checkbox')).toHaveCount(1)
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('0/3 챙겼어요')

  // 체크하면 진행률과 분류별 수가 바로 바뀐다
  await docs.getByRole('checkbox', { name: '여권' }).check()
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('1/3 챙겼어요')
  await expect(page.getByRole('heading', { name: /^서류/ })).toContainText('1/2')
  await expect
    .poll(() => db.tables.tn_checklist_items.find((r) => r.label === '여권')?.checked)
    .toBe(true)

  // 고치기: 이름 바꾸고 아래로 옮기기
  await docs.getByRole('button', { name: '여권 고치기' }).click()
  await expect(page.getByLabel('준비물 이름').last()).toBeFocused()
  await docs.getByRole('button', { name: '위로' }).isDisabled()
  await docs.getByRole('button', { name: '아래로' }).click()
  await expect(docs.getByRole('button', { name: '아래로' })).toBeDisabled()
  await docs.getByLabel('준비물 이름').fill('여권 (만료일 확인)')
  await docs.getByRole('button', { name: '고친 준비물 저장' }).click()
  await expect(docs.getByRole('button', { name: '여권 (만료일 확인) 고치기' })).toBeFocused()
  await expect(docs.getByRole('listitem')).toHaveText([/전자 항공권/, /여권 \(만료일 확인\)/])

  // 분류를 바꾸면 그 분류 맨 뒤로 간다
  await docs.getByRole('button', { name: '전자 항공권 고치기' }).click()
  await docs.getByLabel('분류').selectOption('etc')
  await docs.getByRole('button', { name: '고친 준비물 저장' }).click()
  await expect(groupOf(page, '기타').getByRole('listitem')).toHaveText([/전자 항공권/])

  // 빼기는 확인 후
  const elec = groupOf(page, '전자기기')
  await elec.getByRole('button', { name: '보조 배터리 고치기' }).click()
  await elec.getByRole('button', { name: '빼기' }).click()
  const dialog = page.getByRole('dialog', { name: '준비물을 뺄까요?' })
  await expect(dialog).toContainText('보조 배터리 항목이 목록에서 지워져요.')
  await dialog.getByRole('button', { name: '빼기' }).click()
  await expect(groupOf(page, '전자기기')).toHaveCount(0)
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('1/2')
  expect(db.tables.tn_checklist_items).toHaveLength(2)

  await page.screenshot({
    path: `test-results/shots/m5-${info.project.name}-checklist.png`,
    fullPage: true,
  })
})

test('템플릿을 불러오면 모두 안 챙김으로 들어가 진행률이 0/N이고, 다시 불러와도 겹치지 않는다', async ({
  page,
}, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/checklist`)
  await page.getByRole('button', { name: '목록 불러오기' }).click()
  const dialog = page.getByRole('dialog', { name: '목록 불러오기' })
  // 현지 통화가 엔이라 해외 여행 템플릿을 먼저 골라 둔다
  await expect(dialog.getByRole('radio', { name: /해외 여행/ })).toBeChecked()
  await expect(dialog.getByRole('status')).toHaveText('28개를 "안 챙김"으로 더해요.')
  await expect(dialog.getByText('준비물을 적어 둔 다른 여행이 없어요.')).toBeVisible()
  await page.screenshot({ path: `test-results/shots/m5-${info.project.name}-import.png` })
  await dialog.getByRole('button', { name: '불러오기' }).click()
  await expect(dialog).toBeHidden()

  await expect(page.getByRole('region', { name: '진행률' })).toContainText('0/28 챙겼어요')
  await expect(groupOf(page, '서류').getByRole('listitem').first()).toHaveText(/여권/)
  expect(db.tables.tn_checklist_items.every((r) => r.checked === false)).toBe(true)

  // 하나 챙기고 국내 템플릿을 더하면 겹치는 이름은 건너뛴다
  await groupOf(page, '서류').getByRole('checkbox', { name: '여권', exact: true }).check()
  await page.getByRole('button', { name: '목록 불러오기' }).click()
  await dialog.getByRole('radio', { name: /국내 여행/ }).check()
  await expect(dialog.getByRole('status')).toHaveText(
    '6개를 "안 챙김"으로 더해요. 이미 있는 13개는 건너뛰어요.',
  )
  await dialog.getByRole('button', { name: '불러오기' }).click()
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('1/34')

  // 같은 템플릿을 다시 고르면 더할 것이 없다
  await page.getByRole('button', { name: '목록 불러오기' }).click()
  await dialog.getByRole('radio', { name: /국내 여행/ }).check()
  await expect(dialog.getByRole('status')).toHaveText(
    '새로 더할 항목이 없어요. 이미 있는 19개는 건너뛰어요.',
  )
  await expect(dialog.getByRole('button', { name: '불러오기' })).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('다른 여행의 체크리스트를 불러와 다시 쓴다 (체크는 풀고, 순서는 그대로)', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  const old = seedTrip(
    db,
    FAKE_USER.id,
    { title: '제주 여름휴가', start_date: '2026-07-01', end_date: '2026-07-03' },
    ['2026-07-01', '2026-07-02', '2026-07-03'],
  )
  seedTrip(
    db,
    FAKE_USER.id,
    { title: '빈 여행', start_date: '2026-05-01', end_date: '2026-05-01' },
    ['2026-05-01'],
  )
  seedItem(db, old.id, { label: '수영복', category: 'clothes', position: 1, checked: true })
  seedItem(db, old.id, { label: '래시가드', category: 'clothes', position: 0, checked: true })
  seedItem(db, old.id, { label: '신분증', category: 'documents', position: 0 })

  await page.goto(`/trips/${trip.id}/checklist`)
  await page.getByRole('button', { name: '목록 불러오기' }).click()
  const dialog = page.getByRole('dialog', { name: '목록 불러오기' })
  // 준비물이 없는 여행은 보이지 않는다
  await expect(dialog.getByRole('radio')).toHaveCount(3)
  await dialog.getByRole('radio', { name: /제주 여름휴가/ }).check()
  await expect(dialog.getByRole('radio', { name: /제주 여름휴가/ })).toHaveAccessibleName(
    /2026\.07\.01 – 07\.03 · 3개/,
  )
  await expect(dialog.getByRole('status')).toHaveText('3개를 "안 챙김"으로 더해요.')
  await dialog.getByRole('button', { name: '불러오기' }).click()

  await expect(groupOf(page, '의류').getByRole('listitem')).toHaveText([/래시가드/, /수영복/])
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('0/3')
  const mine = db.tables.tn_checklist_items.filter((r) => r.trip_id === trip.id)
  expect(mine).toHaveLength(3)
  expect(mine.every((r) => r.checked === false)).toBe(true)
  // 원래 여행의 목록은 그대로
  expect(db.tables.tn_checklist_items.filter((r) => r.trip_id === old.id)).toHaveLength(3)
})

test('체크·더하기를 저장하지 못하면 알려 주고 되돌린다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedItem(db, trip.id, { label: '우산' })
  await page.goto(`/trips/${trip.id}/checklist`)
  db.failWrites = true
  const box = page.getByRole('checkbox', { name: '우산' })
  await box.check()
  await expect(page.getByRole('alert')).toContainText('저장하지 못했어요')
  await expect(box).not.toBeChecked()
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('0/1')

  // 더하기에 실패하면 적었던 이름을 칸에 되돌려 놓는다
  await page.getByLabel('준비물 이름').fill('모자')
  await page.getByLabel('준비물 이름').press('Enter')
  await expect(page.getByLabel('준비물 이름')).toHaveValue('모자')
  expect(db.tables.tn_checklist_items).toHaveLength(1)
})

test('모두 챙기면 알려 준다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedItem(db, trip.id, { label: '우산', checked: true })
  seedItem(db, trip.id, { label: '모자' })
  await page.goto(`/trips/${trip.id}/checklist`)
  await page.getByRole('checkbox', { name: '모자' }).check()
  await expect(page.getByRole('region', { name: '진행률' })).toContainText('2/2 모두 챙겼어요!')
})

for (const theme of ['voyage', 'mallang'])
  test(`${theme} 테마: 준비물 화면`, async ({ page }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    for (const [label, category, checked] of [
      ['여권', 'documents', true],
      ['전자 항공권', 'documents', false],
      ['겉옷', 'clothes', false],
      ['멀티 어댑터(돼지코)', 'electronics', true],
    ] as const)
      seedItem(db, trip.id, { label, category, checked })
    await page.goto(`/trips/${trip.id}/checklist`)
    await expect(page.getByRole('region', { name: '진행률' })).toContainText('2/4')
    await page.screenshot({
      path: `test-results/shots/m5-${info.project.name}-${theme}-checklist.png`,
      fullPage: true,
    })
  })
