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
  await expect(page.getByLabel('날짜', { exact: true })).toHaveValue('2026-10-15')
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
  await page.getByLabel('날짜', { exact: true }).selectOption('2026-10-14')
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  const first = page.getByRole('region', { name: 'DAY 1 · 10.14 (수)' })
  await expect(first.getByRole('listitem')).toContainText('식비')
  await expect(first.getByRole('button', { name: '식비 지출 고치기' })).toBeVisible()
  await expect(first.getByRole('listitem')).toContainText('15,000원')
  await expect(first.getByRole('listitem')).not.toContainText('약')
  expect(db.tables.tn_expenses[1]).toMatchObject({ currency_code: 'KRW', rate_to_krw: 1 })
  // 날짜순으로 보여 준다
  await expect(page.getByRole('region', { name: /^DAY/ })).toHaveText([/^DAY 1/, /^DAY 2/])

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
  const row = page.getByRole('region', { name: /^DAY/ }).getByRole('listitem')
  await expect(row).toContainText('32,000원')
  await expect(row).not.toContainText('약')
  expect(db.tables.tn_expenses[0]).toMatchObject({ currency_code: 'KRW', rate_to_krw: 1 })
  // 원화 여행의 합계는 원화만
  const card = page.getByRole('region', { name: '합계' })
  await expect(card).toContainText('총 지출32,000원지출 1건')
  await expect(card).not.toContainText('원화 환산')
})

/** 합계 화면 확인용 지출: 원화 환산 합계 11,040 + 10,000 + 85,000 + 3,680 = 109,720원 */
function seedSummary(db: FakeDb, tripId: unknown) {
  const rows: [string, string, string, number, string, number][] = [
    [DATES[0], 'food', '이치란 라멘', 1200, 'JPY', 9.2],
    [DATES[1], 'transport', '난카이 특급', 1000, 'JPY', 10],
    [DATES[1], 'lodging', '난바 숙소', 85000, 'KRW', 1],
    [DATES[1], 'sight', '오사카성 입장권', 400, 'JPY', 9.2],
  ]
  for (const [date, category, title, amount, currency_code, rate_to_krw] of rows)
    seedExpense(db, tripId, { date, category, title, amount, currency_code, rate_to_krw })
}

test('합계: 원화 환산 총액, 현지 통화 합계, 분류별 비율, 날짜별 합계와 하루 평균, 예산 사용률', async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date('2026-10-15T20:00:00'))
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db, { budget_krw: 500000 })
  seedSummary(db, trip.id)
  await page.goto(`/trips/${trip.id}/expenses`)

  const card = page.getByRole('region', { name: '합계' })
  await expect(card).toContainText('총 지출 (원화 환산)')
  await expect(card).toContainText('109,720원')
  await expect(card).toContainText('¥2,600 + 원화 85,000원 · 지출 4건')
  await expect(card).toContainText('500,000원 중 22% 썼어요 · 390,280원 남았어요')

  // 0원인 분류(쇼핑·기타)는 범례에서 뺀다
  const legend = card.getByRole('list', { name: '분류별 합계' }).getByRole('listitem')
  await expect(legend).toHaveText([
    /식비\s*11,040원 · 10%/,
    /교통\s*10,000원 · 9%/,
    /숙박\s*85,000원 · 77%/,
    /관광·입장료\s*3,680원 · 3%/,
  ])

  // 날짜별 합계는 지출이 없는 날도 0원으로, 하루 평균은 오늘(DAY 2)까지 2일 기준
  const days = card.getByRole('list', { name: '날짜별 합계' }).getByRole('listitem')
  await expect(days).toHaveText([
    /DAY 1 10\.14 \(수\)\s*11,040원/,
    /DAY 2 10\.15 \(목\)\s*98,680원/,
    /DAY 3 10\.16 \(금\)\s*0원/,
  ])
  await expect(card).toContainText('하루 평균 54,860원 (2일 기준)')
  await expect(card.locator('.num').first()).toHaveCSS('font-variant-numeric', 'tabular-nums')

  // 지출을 더하면 합계가 바로 바뀐다
  await page.getByRole('button', { name: '+ 지출 더하기' }).click()
  await page.getByLabel('금액').fill('500')
  await page.getByText('쇼핑', { exact: true }).click()
  await page.getByRole('button', { name: '지출 더하기', exact: true }).click()
  await expect(card).toContainText('114,320원')
  await expect(legend.filter({ hasText: '쇼핑' })).toContainText('4,600원')

  if (info.project.name === 'desktop') {
    // 데스크탑은 합계가 목록 오른쪽에 있다
    const cardBox = (await card.boundingBox())!
    const listBox = (await page.getByRole('region', { name: /^DAY 1/ }).boundingBox())!
    expect(cardBox.x).toBeGreaterThan(listBox.x + listBox.width)
  }
  await page.screenshot({
    path: `test-results/shots/m4-${info.project.name}-summary.png`,
    fullPage: true,
  })
})

test('예산을 넘으면 넘은 금액을 알려 주고, 예산이 없으면 사용률을 보이지 않는다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db, { budget_krw: 100000 })
  seedSummary(db, trip.id)
  await page.goto(`/trips/${trip.id}/expenses`)
  const card = page.getByRole('region', { name: '합계' })
  await expect(card).toContainText('100,000원 중 110% 썼어요 · 9,720원 넘었어요')

  db.tables.tn_trips[0].budget_krw = null
  await page.reload()
  await expect(card).toContainText('109,720원')
  await expect(card.getByRole('heading', { name: '예산' })).toHaveCount(0)
})

test('지출이 없으면 합계를 보이지 않는다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/expenses`)
  await expect(page.getByText('아직 적은 지출이 없어요.')).toBeVisible()
  await expect(page.getByRole('region', { name: '합계' })).toHaveCount(0)
})

test('여행 설정에서 예산을 적으면 경비 화면에 사용률이 보인다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  seedSummary(db, trip.id)
  await page.goto(`/trips/${trip.id}/settings`)
  await page.getByLabel('예산 (원)').fill('50만')
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect(page.getByRole('alert')).toContainText('예산은 원 단위 숫자로')
  await page.getByLabel('예산 (원)').fill('500,000')
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}$`))
  expect(db.tables.tn_trips[0].budget_krw).toBe(500000)

  await page.goto(`/trips/${trip.id}/expenses`)
  await expect(page.getByRole('region', { name: '합계' })).toContainText('500,000원 중 22% 썼어요')
  await page.goto(`/trips/${trip.id}/settings`)
  await expect(page.getByLabel('예산 (원)')).toHaveValue('500000')
})

for (const theme of ['voyage', 'mallang'])
  test(`${theme} 테마: 경비 합계와 목록`, async ({ page }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    await page.clock.setFixedTime(new Date('2026-10-15T20:00:00'))
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db, { budget_krw: 500000 })
    seedSummary(db, trip.id)
    await page.goto(`/trips/${trip.id}/expenses`)
    await expect(page.getByRole('region', { name: '합계' })).toContainText('109,720원')
    await page.screenshot({
      path: `test-results/shots/m4-${info.project.name}-${theme}-summary.png`,
      fullPage: true,
    })
  })

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 날짜별 쪽 "오늘 쓴 돈"에 그날 합계와 분류별 비율을 보여 준다`, async ({
    page,
  }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    for (const [category, title, amount] of [
      ['food', '타코야키', 1200],
      ['transport', '지하철', 1000],
      ['sight', '오사카성', 7020],
    ] as const)
      seedExpense(db, trip.id, {
        date: DATES[1],
        category,
        title,
        amount,
        currency_code: 'JPY',
        rate_to_krw: 9.2,
      })
    // 다른 날 지출은 더하지 않는다
    seedExpense(db, trip.id, {
      date: DATES[0],
      category: 'food',
      amount: 5000,
      currency_code: 'JPY',
      rate_to_krw: 9.2,
    })
    await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)

    const money = page.getByRole('region', { name: '오늘 쓴 돈' })
    await expect(money).toContainText('¥9,220')
    await expect(money).toContainText('약 84,824원 · 1엔 = 9.2원')
    await expect(
      money.getByRole('list', { name: '오늘 분류별 금액' }).getByRole('listitem'),
    ).toHaveText([/식비\s*¥1,200 · 13%/, /교통\s*¥1,000 · 11%/, /관광·입장료\s*¥7,020 · 76%/])
    await expect(money.locator('.num').first()).toHaveCSS('font-variant-numeric', 'tabular-nums')

    // 동선과 경비는 스마트폰에서 세로, 그보다 넓으면 나란히
    const places = page.getByRole('region', { name: '오늘의 동선' })
    const a = (await places.boundingBox())!
    const b = (await money.boundingBox())!
    if (info.project.name === 'mobile') expect(b.y).toBeGreaterThan(a.y + a.height - 1)
    else expect(b.x).toBeGreaterThan(a.x + a.width - 1)

    await money.scrollIntoViewIfNeeded()
    await money.screenshot({
      path: `test-results/shots/m4-${info.project.name}-${theme}-day-money.png`,
    })
    await page.screenshot({
      path: `test-results/shots/m4-${info.project.name}-${theme}-day-page.png`,
    })

    await money.getByRole('link', { name: '경비 화면에서 보기' }).click()
    await expect(page).toHaveURL(new RegExp(`/trips/${trip.id}/expenses$`))
  })

test('날짜별 쪽에서 그날 날짜로 지출을 더하면 "오늘 쓴 돈"이 바로 바뀐다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[2]}`)
  const money = page.getByRole('region', { name: '오늘 쓴 돈' })
  await expect(money.getByText('아직 적은 지출이 없어요.')).toBeVisible()
  await expect(money.getByRole('link', { name: '경비 화면에서 보기' })).toHaveCount(0)

  await money.getByRole('button', { name: '+ 지출 더하기' }).click()
  await expect(money.getByLabel('금액', { exact: true })).toBeFocused()
  // 날짜는 이 쪽의 날짜
  await expect(money.getByLabel('날짜', { exact: true })).toHaveValue(DATES[2])
  // 양식을 펴면 동선 칸과 나란히 두지 않고 넓게 쓴다
  const places = page.getByRole('region', { name: '오늘의 동선' })
  const a = (await places.boundingBox())!
  const b = (await money.boundingBox())!
  expect(b.y).toBeGreaterThan(a.y + a.height - 1)

  await money.getByLabel('금액', { exact: true }).fill('3000')
  await money.getByText('쇼핑', { exact: true }).click()
  await money.getByRole('button', { name: '지출 더하기', exact: true }).click()
  await expect(money.getByRole('button', { name: '+ 지출 더하기' })).toBeFocused()
  await expect(money).toContainText('¥3,000')
  await expect(money).toContainText('약 27,600원 · 1엔 = 9.2원')
  expect(db.tables.tn_expenses[0]).toMatchObject({
    date: DATES[2],
    category: 'shopping',
    amount: 3000,
    rate_to_krw: 9.2,
  })

  // 원화로 낸 돈이 섞이면 원화 환산으로 나누고, 원화 금액을 따로 알려 준다
  await money.getByRole('button', { name: '+ 지출 더하기' }).click()
  await money.getByLabel('금액', { exact: true }).fill('10000')
  await money.getByLabel('통화').selectOption('KRW')
  await money.getByRole('button', { name: '지출 더하기', exact: true }).click()
  await expect(money).toContainText('¥3,000')
  await expect(money).toContainText('약 37,600원 (원화 10,000원 포함) · 1엔 = 9.2원')
  await expect(money.getByRole('listitem')).toHaveText([
    /식비\s*10,000원 · 27%/,
    /쇼핑\s*27,600원 · 73%/,
  ])

  // Esc로 양식을 닫는다
  await money.getByRole('button', { name: '+ 지출 더하기' }).click()
  await money.getByLabel('금액', { exact: true }).press('Escape')
  await expect(money.getByRole('button', { name: '+ 지출 더하기' })).toBeFocused()
})

test.describe('스마트폰 "+" 빠른 입력 (PRD 5.3)', () => {
  test('경비 화면에서 하단 탭 "+"로 금액과 분류만 적어 저장하면 오늘 합계가 바로 바뀐다', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'desktop', '하단 탭 바는 1023px 이하에서만 보입니다')
    await page.clock.setFixedTime(new Date('2026-10-15T12:00:00'))
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    seedExpense(db, trip.id, {
      date: DATES[1],
      category: 'food',
      title: '아침 오니기리',
      amount: 300,
      currency_code: 'JPY',
      rate_to_krw: 9.2,
    })
    await page.goto(`/trips/${trip.id}/expenses`)
    await expect(page.getByRole('region', { name: '합계' })).toContainText('2,760원')

    // 다른 화면의 "+"는 오늘의 쪽 쓰기
    const tabs = page.getByRole('navigation', { name: '하단 메뉴' })
    const fab = tabs.getByRole('link', { name: '지출 빠르게 적기' })
    await expect(fab).toBeVisible()

    await fab.click()
    const sheet = page.getByRole('dialog', { name: '지출 적기' })
    await expect(sheet).toBeVisible()
    await expect(page).toHaveURL(/[?]add=1$/)
    await expect(sheet.getByLabel('금액', { exact: true })).toBeFocused()
    await expect(sheet.getByLabel('통화')).toHaveValue('JPY')
    // 내용·날짜·결제는 접혀 있고, 기본값(오늘 · 카드)을 알려 준다
    await expect(sheet.getByText('내용·날짜·결제 더 적기 10.15 (목) · 카드')).toBeVisible()
    await expect(sheet.getByLabel('내용 (선택)')).toBeHidden()
    // 시트는 화면 아래에 붙어 있다
    const box = (await sheet.boundingBox())!
    expect(box.y + box.height).toBeGreaterThan(page.viewportSize()!.height - 2)

    await sheet.getByLabel('금액', { exact: true }).fill('1500')
    await expect(sheet.getByText('약 13,800원 · 1엔 = 9.2원')).toBeVisible()
    await sheet.getByText('교통', { exact: true }).click()
    await page.screenshot({ path: `test-results/shots/m4-${info.project.name}-quick-sheet.png` })
    await sheet.getByRole('button', { name: '저장' }).click()

    await expect(sheet).toBeHidden()
    await expect(page).not.toHaveURL(/add=1/)
    await expect(page.getByRole('status')).toHaveText('적었어요 · 오늘 합계 ¥1,800 (약 16,560원)')
    await expect(page.getByRole('region', { name: '합계' })).toContainText('16,560원')
    await expect(
      page.getByRole('region', { name: 'DAY 2 · 10.15 (목)' }).getByRole('listitem'),
    ).toHaveCount(2)
    expect(db.tables.tn_expenses[1]).toMatchObject({
      date: DATES[1],
      category: 'transport',
      amount: 1500,
      currency_code: 'JPY',
      rate_to_krw: 9.2,
      payment: 'card',
    })
    // 닫으면 포커스는 "+"로 돌아온다
    await expect(fab).toBeFocused()
    await page.screenshot({ path: `test-results/shots/m4-${info.project.name}-quick-saved.png` })
  })

  test('접힌 칸을 펴서 내용·날짜·결제도 고를 수 있고, Esc로 닫으면 아무것도 저장하지 않는다', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'desktop', '하단 탭 바는 1023px 이하에서만 보입니다')
    await page.clock.setFixedTime(new Date('2026-10-15T12:00:00'))
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    await page.goto(`/trips/${trip.id}/expenses`)
    const fab = page.getByRole('link', { name: '지출 빠르게 적기' })

    await fab.click()
    const sheet = page.getByRole('dialog', { name: '지출 적기' })
    await sheet.getByLabel('금액', { exact: true }).fill('999')
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()
    await expect(fab).toBeFocused()
    expect(db.tables.tn_expenses).toHaveLength(0)

    // 다시 열면 빈 양식
    await fab.click()
    await expect(sheet.getByLabel('금액', { exact: true })).toHaveValue('')
    await sheet.getByLabel('금액', { exact: true }).fill('2400')
    await sheet.getByText('내용·날짜·결제 더 적기').click()
    await sheet.getByLabel('내용 (선택)').fill('유니버설 기념품')
    await sheet.getByLabel('날짜', { exact: true }).selectOption(DATES[0])
    await sheet.getByText('현금', { exact: true }).click()
    await sheet.getByText('쇼핑', { exact: true }).click()
    await sheet.getByRole('button', { name: '저장' }).click()
    await expect(page.getByRole('status')).toHaveText('적었어요 · DAY 1 합계 ¥2,400 (약 22,080원)')
    expect(db.tables.tn_expenses[0]).toMatchObject({
      date: DATES[0],
      title: '유니버설 기념품',
      payment: 'cash',
      category: 'shopping',
    })
  })

  test('저장하지 못하면 시트를 닫지 않고 알려 준다', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', '하단 탭 바는 1023px 이하에서만 보입니다')
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    await page.goto(`/trips/${trip.id}/expenses`)
    db.failWrites = true
    await page.getByRole('link', { name: '지출 빠르게 적기' }).click()
    const sheet = page.getByRole('dialog', { name: '지출 적기' })
    await sheet.getByLabel('금액', { exact: true }).fill('500')
    await sheet.getByRole('button', { name: '저장' }).click()
    await expect(sheet.getByRole('alert')).toContainText('지출을 저장하지 못했어요')
    await expect(sheet).toBeVisible()
    await expect(sheet.getByLabel('금액', { exact: true })).toHaveValue('500')
  })

  test('경비 화면 밖의 "+"는 그대로 오늘의 쪽 쓰기', async ({ page }, info) => {
    test.skip(info.project.name === 'desktop', '하단 탭 바는 1023px 이하에서만 보입니다')
    const { db } = await loginAsFakeUser(page)
    const trip = seed(db)
    await page.goto(`/trips/${trip.id}/map`)
    await expect(page.getByRole('link', { name: '오늘의 쪽 쓰기' })).toHaveAttribute(
      'href',
      '/today',
    )
    await expect(page.getByRole('link', { name: '지출 빠르게 적기' })).toHaveCount(0)
  })
})

test('주소에 ?add=1을 붙여 열면 데스크탑에서도 빠른 입력 시트가 가운데 열린다', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', '데스크탑만')
  const { db } = await loginAsFakeUser(page)
  const trip = seed(db)
  await page.goto(`/trips/${trip.id}/expenses?add=1`)
  const sheet = page.getByRole('dialog', { name: '지출 적기' })
  await expect(sheet).toBeVisible()
  await sheet.getByLabel('금액', { exact: true }).fill('700')
  await sheet.getByRole('button', { name: '저장' }).click()
  await expect(sheet).toBeHidden()
  expect(db.tables.tn_expenses).toHaveLength(1)
})
