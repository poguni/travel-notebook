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

function seedExpense(db: FakeDb, tripId: unknown, row: Record<string, unknown>) {
  const now = new Date().toISOString()
  db.tables.tn_expenses.push({
    id: `exp-${db.tables.tn_expenses.length + 1}`,
    user_id: FAKE_USER.id,
    trip_id: tripId,
    title: null,
    payment: 'card',
    created_at: now,
    updated_at: now,
    ...row,
  })
}

test('지출을 적으면 날짜·통화 기본값은 오늘·현지 통화이고, 입력 당시 환율을 함께 저장한다', async ({
  page,
}, info) => {
  // 여행 둘째 날 아침이라고 칩니다
  await page.clock.setFixedTime(new Date('2026-10-15T09:30:00'))
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/expenses`)
  await expect(page.getByRole('heading', { level: 1, name: '경비' })).toBeVisible()
  await expect(page.getByText('아직 적은 지출이 없어요.')).toBeVisible()
  await expect(page.getByText('지금 환율 1엔 = 9.2원')).toBeVisible()

  await page.getByRole('button', { name: '+ 지출 더하기' }).click()
  await expect(page.getByLabel('금액')).toBeFocused()
  await expect(page.getByLabel('날짜')).toHaveValue('2026-10-15')
  await expect(page.getByLabel('통화')).toHaveValue('JPY')
  await expect(page.getByRole('radio', { name: '식비' })).toBeChecked()
  await expect(page.getByRole('radio', { name: '카드' })).toBeChecked()

  // 금액 없이 저장하면 알려 준다
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText('금액을 적어 주세요.')
  await expect(page.getByLabel('금액')).toBeFocused()

  await page.getByLabel('금액').fill('1,200')
  await expect(page.getByText('약 11,040원 · 1엔 = 9.2원')).toBeVisible()
  await page.getByText('교통', { exact: true }).click()
  await page.getByLabel('내용 (선택)').fill('난카이 특급 라피트')
  await page.getByText('현금', { exact: true }).click()
  await expect(page.getByRole('radio', { name: '현금' })).toBeChecked()
  await page.screenshot({ path: `test-results/shots/m4-${info.project.name}-expense-form.png` })
  await page.getByLabel('금액').press('Enter')

  await expect(page.getByRole('button', { name: '+ 지출 더하기' })).toBeFocused()
  const day = page.getByRole('region', { name: 'DAY 2 · 10.15 (목)' })
  const row = day.getByRole('listitem')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('교통')
  await expect(row).toContainText('난카이 특급 라피트')
  await expect(row).toContainText('현금')
  await expect(row).toContainText('¥1,200')
  await expect(row).toContainText('약 11,040원')
  // 금액은 고정폭 숫자
  await expect(row.locator('.num')).toHaveCSS('font-variant-numeric', 'tabular-nums')

  expect(db.tables.tn_expenses).toHaveLength(1)
  expect(db.tables.tn_expenses[0]).toMatchObject({
    trip_id: trip.id,
    date: '2026-10-15',
    category: 'transport',
    title: '난카이 특급 라피트',
    amount: 1200,
    currency_code: 'JPY',
    rate_to_krw: 9.2,
    payment: 'cash',
  })

  // 다른 날짜·원화로도 적을 수 있다
  await page.getByRole('button', { name: '+ 지출 더하기' }).click()
  await page.getByLabel('금액').fill('15000')
  await page.getByLabel('통화').selectOption('KRW')
  await expect(page.getByText(/1엔 = 9.2원$/)).toHaveCount(0)
  await page.getByLabel('날짜').selectOption('2026-10-14')
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  const first = page.getByRole('region', { name: 'DAY 1 · 10.14 (수)' })
  await expect(first.getByRole('listitem')).toContainText('식비')
  await expect(first.getByRole('button', { name: '식비 지출 고치기' })).toBeVisible()
  await expect(first.getByRole('listitem')).toContainText('15,000원')
  await expect(first.getByRole('listitem')).not.toContainText('약')
  expect(db.tables.tn_expenses[1]).toMatchObject({ currency_code: 'KRW', rate_to_krw: 1 })
  // 날짜순으로 보여 준다
  await expect(page.getByRole('region')).toHaveText([/^DAY 1/, /^DAY 2/])

  await page.screenshot({
    path: `test-results/shots/m4-${info.project.name}-expenses.png`,
    fullPage: true,
  })
})

test('여행 환율을 바꿔도 이미 적은 지출의 원화 금액은 그대로이고, 새 지출에만 새 환율을 쓴다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db, { exchange_rate: 10 }) // 9.2원이던 환율을 10원으로 바꾼 뒤
  seedExpense(db, trip.id, {
    date: DATES[1],
    category: 'food',
    title: '이치란 라멘',
    amount: 1200,
    currency_code: 'JPY',
    rate_to_krw: 9.2,
  })
  await page.goto(`/trips/${trip.id}/expenses`)
  const row = page.getByRole('listitem').filter({ hasText: '이치란 라멘' })
  await expect(row).toContainText('약 11,040원')

  // 금액만 고쳐도 처음 환율(9.2원)로 계산한다
  await row.getByRole('button', { name: '이치란 라멘 고치기' }).click()
  await expect(page.getByLabel('금액')).toHaveValue('1200')
  await expect(page.getByText('1엔 = 9.2원', { exact: false }).last()).toBeVisible()
  await page.getByLabel('금액').fill('1500')
  await page.getByRole('button', { name: '고친 지출 저장' }).click()
  await expect(row).toContainText('약 13,800원')
  await expect(page.getByRole('button', { name: '이치란 라멘 고치기' })).toBeFocused()
  expect(db.tables.tn_expenses[0]).toMatchObject({ amount: 1500, rate_to_krw: 9.2 })

  // 새로 적는 지출은 지금 환율(10원)
  await page.getByRole('button', { name: '+ 지출 더하기' }).click()
  await page.getByLabel('금액').fill('100')
  await expect(page.getByText('약 1,000원 · 1엔 = 10원')).toBeVisible()
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: '¥100' })).toContainText('약 1,000원')
  expect(db.tables.tn_expenses[1]).toMatchObject({ amount: 100, rate_to_krw: 10 })
})

test('지출을 지우기 전에 확인하고, Esc로 양식을 닫는다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedExpense(db, trip.id, {
    date: DATES[0],
    category: 'shopping',
    title: '기념품',
    amount: 3000,
    currency_code: 'JPY',
    rate_to_krw: 9.2,
  })
  await page.goto(`/trips/${trip.id}/expenses`)
  const edit = page.getByRole('button', { name: '기념품 고치기' })

  await edit.click()
  await expect(page.getByRole('radio', { name: '쇼핑' })).toBeChecked()
  await page.getByLabel('금액').press('Escape')
  await expect(edit).toBeFocused()

  await edit.click()
  await page.getByRole('button', { name: '지우기' }).click()
  const dialog = page.getByRole('dialog', { name: '지출을 지울까요?' })
  await expect(dialog).toContainText('기념품 ¥3,000 지출이 지워져요.')
  // 대화상자의 Esc는 대화상자만 닫는다
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(page.getByLabel('금액')).toBeVisible()

  await page.getByRole('button', { name: '지우기' }).click()
  await dialog.getByRole('button', { name: '지우기' }).click()
  await expect(page.getByText('아직 적은 지출이 없어요.')).toBeVisible()
  await expect(page.getByRole('button', { name: '+ 지출 더하기' })).toBeFocused()
  expect(db.tables.tn_expenses).toHaveLength(0)
})

test('저장하지 못하면 알려 주고 적은 내용은 남긴다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/expenses`)
  db.failWrites = true
  await page.getByRole('button', { name: '+ 지출 더하기' }).click()
  await page.getByLabel('금액').fill('500')
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(
    '지출을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  )
  await expect(page.getByLabel('금액')).toHaveValue('500')
  expect(db.tables.tn_expenses).toHaveLength(0)
})

test('원화로 하는 여행은 통화를 고르지 않고 환산 금액도 보이지 않는다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db, { currency_code: 'KRW', exchange_rate: 1 })
  await page.goto(`/trips/${trip.id}/expenses`)
  await expect(page.getByText('지금 환율')).toHaveCount(0)
  await page.getByRole('button', { name: '+ 지출 더하기' }).click()
  await expect(page.getByLabel('금액 (원)')).toBeFocused()
  await expect(page.getByLabel('통화')).toHaveCount(0)
  await page.getByLabel('금액 (원)').fill('32000')
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  const row = page.getByRole('listitem')
  await expect(row).toContainText('32,000원')
  await expect(row).not.toContainText('약')
  expect(db.tables.tn_expenses[0]).toMatchObject({ currency_code: 'KRW', rate_to_krw: 1 })
})
