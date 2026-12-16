import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'
import { OSAKA_EXIF, withExif } from '../../src/test/exifJpeg'

const DATES = ['2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17']

function isDesktop(page: Page) {
  return (page.viewportSize()?.width ?? 0) >= 1024
}

async function hasHorizontalScroll(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
  )
}

/** 브라우저 캔버스로 시험용 JPEG를 만듭니다. withExif면 위치 정보 흉내 조각(APP1)을 끼워 넣습니다. */
async function makeJpeg(
  page: Page,
  width: number,
  height: number,
  color: string,
  withExif = false,
) {
  const base64 = await page.evaluate(
    ([w, h, c]) => {
      const canvas = document.createElement('canvas')
      canvas.width = w as number
      canvas.height = h as number
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = c as string
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(canvas.width / 4, canvas.height / 4, canvas.width / 2, canvas.height / 2)
      return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
    },
    [width, height, color],
  )
  const jpeg = Buffer.from(base64, 'base64')
  if (!withExif) return jpeg
  const payload = Buffer.concat([
    Buffer.from('Exif\0\0', 'latin1'),
    Buffer.from('GPSLatitude 34.6873 FAKE-LOCATION'),
  ])
  const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, payload.length + 2]), payload])
  return Buffer.concat([jpeg.subarray(0, 2), app1, jpeg.subarray(2)])
}

function seedOsaka(db: FakeDb, extra: Record<string, unknown> = {}) {
  return seedTrip(
    db,
    FAKE_USER.id,
    { title: '오사카 3박 4일', start_date: DATES[0], end_date: DATES[3], code: 'KIX', ...extra },
    DATES,
  )
}

test('쪽을 탭·이전 다음 버튼·화살표 키로 넘긴다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}`)
  await page.getByRole('link', { name: 'DAY 1 펼치기' }).click()

  await expect(page).toHaveURL(new RegExp(`/days/${DATES[0]}$`))
  await expect(page.getByText('2026년 10월 14일 수요일')).toBeVisible()
  const tabs = page.getByRole('tablist', { name: '날짜 선택' }).getByRole('tab')
  await expect(tabs).toHaveCount(4)
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('button', { name: '이전 쪽' })).toBeDisabled()

  await page.getByRole('button', { name: '다음 쪽' }).click()
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[1]}$`))
  await expect(page.getByRole('tabpanel', { name: 'DAY 2 쪽' })).toBeVisible()

  await page.keyboard.press('ArrowRight')
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[2]}$`))
  await page.keyboard.press('ArrowLeft')
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[1]}$`))

  await tabs.nth(3).click()
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[3]}$`))
  await expect(page.getByRole('button', { name: '다음 쪽' })).toBeDisabled()

  // 기록 칸에 쓰는 중에는 화살표 키가 글자 사이를 움직일 뿐 쪽을 넘기지 않는다
  await page.getByLabel('기록 1번째 줄').fill('글자')
  await page.getByLabel('기록 1번째 줄').press('ArrowLeft')
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[3]}$`))

  if (isDesktop(page)) {
    // 쪽 모서리를 눌러도 넘어간다
    await page.locator('[title="이전 쪽"]').click()
    await expect(page).toHaveURL(new RegExp(`/days/${DATES[2]}$`))
  }
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('쪽을 넘기면 0.3초 넘김 효과가 있고, 움직임 줄이기면 끈다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  const spread = page.locator('#day-spread')
  await expect(spread).toBeVisible()
  // 처음 열 때는 효과 없음
  await expect(spread).not.toHaveAttribute('data-turn')
  const pageR = page.getByRole('article', { name: '기록 쪽' })
  const anim = () =>
    pageR.evaluate((el) => {
      const s = getComputedStyle(el)
      return { name: s.animationName, duration: s.animationDuration }
    })

  await page.getByRole('button', { name: '다음 쪽' }).click()
  await expect(spread).toHaveAttribute('data-turn', 'next')
  expect(await anim()).toEqual({
    name: expect.stringMatching(isDesktop(page) ? /turnNext/ : /slideNext/),
    duration: '0.3s',
  })
  await page.getByRole('button', { name: '이전 쪽' }).click()
  await expect(spread).toHaveAttribute('data-turn', 'prev')
  expect((await anim()).name).toMatch(isDesktop(page) ? /fadeIn/ : /slidePrev/)

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.getByRole('button', { name: '다음 쪽' }).click()
  await expect(spread).toHaveAttribute('data-turn', 'next')
  expect((await anim()).name).toBe('none')
})

test.describe('스마트폰 밀기', () => {
  test.use({ hasTouch: true })
  test('좌우로 밀어 쪽을 넘긴다', async ({ page }) => {
    const { db } = await loginAsFakeUser(page)
    const trip = seedOsaka(db)
    await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
    const panel = page.getByRole('tabpanel', { name: 'DAY 2 쪽' })
    await expect(panel).toBeVisible()
    const swipe = (dx: number) =>
      panel.evaluate((el, dx) => {
        const at = (x: number) => [
          new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 }),
        ]
        el.dispatchEvent(
          new TouchEvent('touchstart', {
            bubbles: true,
            touches: at(200),
            changedTouches: at(200),
          }),
        )
        el.dispatchEvent(
          new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: at(200 + dx) }),
        )
      }, dx)
    await swipe(-120) // 왼쪽으로 밀면 다음 쪽
    await expect(page).toHaveURL(new RegExp(`/days/${DATES[2]}$`))
    await page.getByRole('tabpanel', { name: 'DAY 3 쪽' }).waitFor()
    await page.getByRole('tabpanel', { name: 'DAY 3 쪽' }).evaluate((el) => {
      const at = (x: number) => [new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 })]
      el.dispatchEvent(
        new TouchEvent('touchstart', { bubbles: true, touches: at(100), changedTouches: at(100) }),
      )
      el.dispatchEvent(
        new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: at(260) }),
      )
    })
    await expect(page).toHaveURL(new RegExp(`/days/${DATES[1]}$`))
  })
})

test('세 줄 기록을 쓰면 자동 저장되고 표지에도 보인다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  await expect(page.getByRole('heading', { name: '세 줄 기록' })).toBeVisible()
  const lines = page.getByRole('textbox', { name: /^기록 \d+번째 줄$/ })
  await expect(lines).toHaveCount(3)

  await lines.nth(0).fill('아침 비행기 창가 자리에서 구름 바다를 봤다.')
  await lines.nth(0).press('Enter')
  await expect(lines.nth(1)).toBeFocused()
  await page.keyboard.type('도톤보리에서 타코야키 첫 입')
  await expect(page.getByText('15/60')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: '저장됨' })).toBeVisible()
  expect(db.tables.tn_days[0].lines).toEqual([
    '아침 비행기 창가 자리에서 구름 바다를 봤다.',
    '도톤보리에서 타코야키 첫 입',
  ])

  // 60자를 넘게 쓸 수 없다
  await lines.nth(2).fill('가'.repeat(70))
  await expect(lines.nth(2)).toHaveValue('가'.repeat(60))

  // 정한 세 줄을 넘겨 한 줄씩 더 적을 수 있다 (하루 최대 10줄)
  const more = page.getByRole('button', { name: '한 줄 더하기' })
  await more.click()
  await expect(lines).toHaveCount(4)
  await expect(lines.nth(3)).toBeFocused()
  await page.keyboard.type('밤에는 우메다 야경')
  await expect.poll(() => db.tables.tn_days[0].lines).toHaveLength(4)
  for (let i = 4; i < 10; i++) await more.click()
  await expect(lines).toHaveCount(10)
  await expect(more).toHaveCount(0)

  // 다시 열어도 그대로
  await page.reload()
  await expect(page.getByLabel('기록 2번째 줄')).toHaveValue('도톤보리에서 타코야키 첫 입')
  await page.getByRole('link', { name: '오사카 3박 4일' }).click()
  await expect(page.getByText('아침 비행기 창가 자리에서 구름 바다를 봤다.')).toBeVisible()
})

test('그날 기록이 생기면 기록 쪽에 쪽 도장이 찍힌다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db, { stamp_label: 'OSAKA' })
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  await expect(page.getByRole('heading', { name: '세 줄 기록' })).toBeVisible()
  const stamp = page.getByRole('img', { name: 'DAY 2 기록 도장' })
  await expect(stamp).toHaveCount(0)

  await page.getByLabel('기록 1번째 줄').fill('오사카성 천수각 꼭대기에서 바람을 맞았다.')
  await expect(page.getByRole('status').filter({ hasText: '저장됨' })).toBeVisible()
  await expect(stamp).toBeVisible()
  // 종이 수첩(기본): 도장 이름 · DAY · 날짜
  await expect(stamp.getByText('OSAKA')).toBeVisible()
  await expect(stamp.getByText('2026.10.15').first()).toBeVisible()

  // 글을 다 지우면 도장도 사라진다
  await page.getByLabel('기록 1번째 줄').fill('')
  await expect(page.getByRole('status').filter({ hasText: '저장됨' })).toBeVisible()
  await expect(stamp).toHaveCount(0)
})

for (const [theme, text] of [
  ['paper', 'OSAKA'],
  ['voyage', 'KIX'],
  ['mallang', '했어요'],
] as const) {
  test(`${theme} 테마: 쪽 도장이 글자를 가리지 않고 기록 쪽 아래에 찍힌다`, async ({
    page,
  }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    const { db } = await loginAsFakeUser(page)
    const trip = seedOsaka(db, { stamp_label: 'OSAKA' })
    db.tables.tn_days[1].lines = ['구로몬 시장 참치 초밥, 오늘 최고의 한 입.']
    await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
    const stamp = page.getByRole('img', { name: 'DAY 2 기록 도장' })
    await expect(stamp.getByText(text)).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await hasHorizontalScroll(page)).toBe(false)

    // 도장은 기록 쪽 안, 맨 아래 내용(꾸미기 칸)보다 아래에 놓인다
    const record = page.getByRole('article', { name: '기록 쪽' })
    const box = (await stamp.boundingBox())!
    const pageBox = (await record.boundingBox())!
    const decorBox = (await record.getByRole('region', { name: '꾸미기' }).boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(decorBox.y + decorBox.height - 1)
    expect(box.x + box.width).toBeLessThanOrEqual(pageBox.x + pageBox.width)
    expect(box.y + box.height).toBeLessThanOrEqual(pageBox.y + pageBox.height)
    // 맨 아래까지 굴려도 아래 탭 바에 가리지 않는다
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    const tabbar = page.getByRole('navigation').last()
    if (!isDesktop(page)) {
      const bar = (await tabbar.boundingBox())!
      const now = (await stamp.boundingBox())!
      expect(now.y + now.height).toBeLessThanOrEqual(bar.y)
    }
    await page.screenshot({
      path: `test-results/shots/m2-${info.project.name}-${theme}-page-stamp.png`,
    })
  })
}

test('날씨·기분 도장을 하나씩 찍고, 다시 누르면 지운다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const weather = page.getByRole('group', { name: '날씨' }).getByRole('button')
  await expect(weather).toHaveCount(6)
  await expect(page.getByRole('group', { name: '기분' }).getByRole('button')).toHaveCount(5)
  await page.screenshot({ path: `test-results/shots/stamps-${test.info().project.name}.png` })
  // 태블릿·데스크톱에서는 날씨와 기분이 한 줄에 (스마트폰은 기분이 아래 줄)
  const weatherBox = await page.getByRole('group', { name: '날씨' }).boundingBox()
  const moodBox = await page.getByRole('group', { name: '기분' }).boundingBox()
  if ((page.viewportSize()?.width ?? 0) >= 640)
    expect(Math.abs(weatherBox!.y - moodBox!.y)).toBeLessThan(2)
  else expect(moodBox!.y).toBeGreaterThan(weatherBox!.y)

  const pressed = page
    .locator('[role="group"][aria-label="날씨"], [role="group"][aria-label="기분"]')
    .locator('[aria-pressed="true"]')
  const rain = page.getByRole('button', { name: '비', exact: true })
  await rain.click()
  await expect(rain).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '기분 좋음' }).click()
  await expect.poll(() => db.tables.tn_days[0]).toMatchObject({ weather: 'rain', mood: 4 })

  // 다른 날씨를 고르면 하나만 남는다
  await page.getByRole('button', { name: '맑음' }).click()
  await expect(rain).toHaveAttribute('aria-pressed', 'false')
  await expect(pressed).toHaveCount(2)
  await expect.poll(() => db.tables.tn_days[0].weather).toBe('sunny')

  // 다른 쪽에 갔다 와도 그대로
  await page.getByRole('button', { name: '다음 쪽' }).click()
  await expect(pressed).toHaveCount(0)
  await page.getByRole('button', { name: '이전 쪽' }).click()
  await expect(page.getByRole('button', { name: '맑음' })).toHaveAttribute('aria-pressed', 'true')

  // 같은 도장을 다시 누르면 지운다
  await page.getByRole('button', { name: '기분 좋음' }).click()
  await expect.poll(() => db.tables.tn_days[0].mood).toBeNull()

  // 저장이 안 되면 저장된 도장으로 되돌리고 알려 준다
  db.failWrites = true
  await page.getByRole('button', { name: '바람' }).click()
  await expect(page.getByRole('alert')).toContainText('도장을 저장하지 못했어요')
  await expect(page.getByRole('button', { name: '맑음' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: '바람' })).toHaveAttribute('aria-pressed', 'false')
})

test('오늘의 티켓을 붙이고, 고치고, 뗀다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  // 다른 꾸미기(스탬프)가 이미 있어도 티켓과 함께 남아야 한다
  const items = [{ id: 's1', type: 'stamp', stamp: 'castle', x: 0.5, y: 0.5, rot: 0 }]
  db.tables.tn_days[1].decorations = { items }
  await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
  const section = page.getByRole('region', { name: '오늘의 티켓' })

  await section.getByRole('button', { name: /티켓 붙이기/ }).click()
  await expect(section.getByRole('radio', { name: '비행기' })).toBeFocused()
  expect(await hasHorizontalScroll(page)).toBe(false)
  await section.screenshot({
    path: `test-results/shots/m2-${test.info().project.name}-ticket-form.png`,
  })
  await section.getByRole('button', { name: '티켓 붙이기', exact: true }).click()
  await expect(section.getByRole('alert')).toHaveText('출발지와 도착지를 적어 주세요.')

  await section.getByRole('radio', { name: '기차' }).check()
  await section.getByLabel('출발지').fill('요도야바시')
  await section.getByLabel('출발 코드').fill('ydb')
  await section.getByLabel('도착지').fill('기온시조')
  await section.getByLabel('출발 시각').fill('07:05')
  await section.getByLabel('부가 정보').fill('게이한 본선 특급')
  await section.getByRole('button', { name: '티켓 붙이기', exact: true }).click()

  await expect(section.getByText('열차표').first()).toBeVisible()
  await expect(section.getByText('기온시조').first()).toBeVisible()
  await expect(section.getByText('No. 0002')).toBeVisible()
  expect(db.tables.tn_days[1].decorations).toEqual({
    items,
    ticket: {
      kind: 'train',
      from: '요도야바시',
      fromCode: 'YDB',
      to: '기온시조',
      toCode: '',
      time: '07:05',
      extra: '게이한 본선 특급',
    },
  })

  // 고치다 Esc로 그만두면 그대로
  await section.getByRole('button', { name: '티켓 고치기' }).click()
  await section.getByLabel('출발 시각').fill('08:00')
  await page.keyboard.press('Escape')
  await expect(section.getByLabel('출발 시각')).toHaveCount(0)
  await expect(section.getByText('07:05').first()).toBeVisible()

  await section.getByRole('button', { name: '티켓 고치기' }).click()
  await expect(section.getByLabel('출발지')).toHaveValue('요도야바시')
  await section.getByLabel('출발 시각').fill('08:00')
  await section.getByRole('button', { name: '고친 티켓 붙이기' }).click()
  await expect(section.getByText('08:00').first()).toBeVisible()
  expect(db.tables.tn_days[1].decorations).toMatchObject({ ticket: { time: '08:00' } })

  // 테마를 바꿔도 같은 티켓이 모양만 바뀐다
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'voyage'))
  await expect(section.getByText('TRAIN TICKET · 열차표')).toBeVisible()
  await expect(section.getByText('YDB')).toBeVisible()

  // 다른 쪽에 갔다 와도 그대로
  await page.getByRole('button', { name: '다음 쪽' }).click()
  await expect(section.getByRole('button', { name: /티켓 붙이기/ })).toBeVisible()
  await page.getByRole('button', { name: '이전 쪽' }).click()
  await expect(section.getByText('YDB')).toBeVisible()

  // 저장이 안 되면 알려 주고 티켓은 그대로
  db.failWrites = true
  await section.getByRole('button', { name: '티켓 떼기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '떼기' }).click()
  await expect(section.getByRole('alert')).toContainText('티켓을 저장하지 못했어요')
  await expect(section.getByText('YDB')).toBeVisible()

  db.failWrites = false
  await section.getByRole('button', { name: '티켓 떼기' }).click()
  await page.getByRole('dialog').getByRole('button', { name: '떼기' }).click()
  await expect(section.getByRole('button', { name: /티켓 붙이기/ })).toBeVisible()
  expect(db.tables.tn_days[1].decorations).toEqual({ items })
})

test('스탬프·테이프를 골라 붙이고, 티켓 포함 5개에서 막고, 뗀다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const section = page.getByRole('region', { name: '꾸미기' })
  const photoPage = page.getByRole('article', { name: '사진 쪽' })
  await expect(section.getByText('티켓 포함 0/5')).toBeVisible()

  const toggle = section.getByRole('button', { name: '스탬프·테이프 고르기' })
  await toggle.click()
  await expect(section.getByRole('button', { name: '고르기 닫기' })).toHaveAttribute(
    'aria-expanded',
    'true',
  )
  // 4분류, 20종 이상
  expect(
    await section.getByRole('button', { name: / 스탬프 붙이기$/ }).count(),
  ).toBeGreaterThanOrEqual(20)

  expect(await hasHorizontalScroll(page)).toBe(false)
  await section.screenshot({
    path: `test-results/shots/m2-${test.info().project.name}-decor-panel.png`,
  })
  await section.getByRole('button', { name: '성 스탬프 붙이기' }).click()
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toBeVisible()
  await section.getByRole('radio', { name: '민트' }).check()
  await section.getByRole('radio', { name: '물방울' }).check()
  await section.getByRole('button', { name: '테이프 붙이기' }).click()
  await expect(photoPage.getByRole('img', { name: '민트 물방울 테이프' })).toBeVisible()
  await expect(section.getByText('티켓 포함 2/5')).toBeVisible()
  await expect
    .poll(() => (db.tables.tn_days[0].decorations as { items?: unknown[] }).items?.length)
    .toBe(2)
  expect((db.tables.tn_days[0].decorations as { items: unknown[] }).items[1]).toMatchObject({
    type: 'tape',
    color: 'mint',
    pattern: 'dot',
    page: 'photo',
  })

  // 붙인 꾸미기는 쪽 안에 있고, 아래 버튼을 가리지 않는다
  const box = (await photoPage.boundingBox())!
  for (const el of await photoPage.getByRole('img', { name: /스탬프|테이프/ }).all()) {
    const b = (await el.boundingBox())!
    expect(b.x).toBeGreaterThanOrEqual(box.x - 2)
    expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 2)
  }
  await page.getByRole('button', { name: '맑음' }).click()
  await expect(page.getByRole('button', { name: '맑음' })).toHaveAttribute('aria-pressed', 'true')

  // 티켓 1 + 스탬프·테이프 4 = 5개면 더 붙일 수 없다
  for (const name of ['라멘', '기차']) {
    await section.getByRole('button', { name: `${name} 스탬프 붙이기` }).click()
  }
  await expect(section.getByText('티켓 포함 4/5')).toBeVisible()
  await page
    .getByRole('region', { name: '오늘의 티켓' })
    .getByRole('button', { name: /티켓 붙이기/ })
    .click()
  const ticket = page.getByRole('region', { name: '오늘의 티켓' })
  await ticket.getByLabel('출발지').fill('난바')
  await ticket.getByLabel('도착지').fill('교토')
  await ticket.getByRole('button', { name: '티켓 붙이기', exact: true }).click()
  await expect(section.getByText('티켓 포함 5/5')).toBeVisible()
  await expect(section.getByText(/5개까지 둘 수 있어요/)).toBeVisible()
  await expect(section.getByRole('button', { name: '별 스탬프 붙이기' })).toBeDisabled()
  await expect(section.getByRole('button', { name: '테이프 붙이기' })).toBeDisabled()

  // 하나 떼면 다시 붙일 수 있다 (티켓은 그대로)
  await section.getByRole('button', { name: '라멘 스탬프 떼기' }).click()
  await expect(section.getByText('티켓 포함 4/5')).toBeVisible()
  await expect(section.getByRole('button', { name: '별 스탬프 붙이기' })).toBeEnabled()
  await expect
    .poll(() =>
      (db.tables.tn_days[0].decorations as { items: { stamp?: string }[] }).items.map(
        (i) => i.stamp ?? 'tape',
      ),
    )
    .toEqual(['castle', 'tape', 'train'])
  expect(db.tables.tn_days[0].decorations).toMatchObject({ ticket: { from: '난바' } })

  // 다른 쪽에 갔다 와도 그대로
  await page.getByRole('button', { name: '다음 쪽' }).click()
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toHaveCount(0)
  await page.getByRole('button', { name: '이전 쪽' }).click()
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toBeVisible()

  // 저장이 안 되면 알려 주고 서버의 값으로 되돌린다
  db.failWrites = true
  await page
    .getByRole('region', { name: '꾸미기' })
    .getByRole('button', { name: '성 스탬프 떼기' })
    .click()
  await expect(page.getByRole('region', { name: '꾸미기' }).getByRole('alert')).toContainText(
    '꾸미기를 저장하지 못했어요',
  )
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toBeVisible()
})

test('자리 옮기기: 끌어서 옮기고, 손잡이로 돌리고, 키보드로 다룬다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  db.tables.tn_days[0].decorations = {
    items: [{ id: 's1', type: 'stamp', stamp: 'castle', page: 'photo', x: 0.5, y: 0.5, rot: 0 }],
  }
  type Item = {
    id: string
    x: number
    y: number
    top?: number
    rot: number
    page: string
    stamp?: string
  }
  const items = () => (db.tables.tn_days[0].decorations as { items: Item[] }).items
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const photoPage = page.getByRole('article', { name: '사진 쪽' })
  const section = page.getByRole('region', { name: '꾸미기' })

  // 평소에는 그림일 뿐 버튼이 아니다
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toBeVisible()
  await section.getByRole('button', { name: '자리 옮기기' }).click()
  const stamp = photoPage.getByRole('button', { name: '성 스탬프', exact: true })
  await expect(stamp).toBeVisible()

  // 끌어서 옮기기
  // 스마트폰에서는 아래 탭 바에 가리지 않도록 화면 가운데로
  await stamp.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const pageBox = (await photoPage.boundingBox())!
  let b = (await stamp.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2 + 30, { steps: 5 })
  await page.mouse.move(b.x + b.width / 2 + 80, b.y + b.height / 2 + 60, { steps: 5 })
  await page.mouse.up()
  await expect(stamp).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(() => items()[0].x).toBeCloseTo(0.5 + 80 / pageBox.width, 1)
  // 세로 자리는 쪽 위에서부터의 거리를 쪽 너비로 나눈 값(top)으로 저장한다
  expect(items()[0].top).toBeCloseTo((pageBox.height / 2 + 60) / pageBox.width, 1)

  await photoPage.screenshot({
    path: `test-results/shots/m2-${test.info().project.name}-arrange.png`,
  })

  // 손잡이를 오른쪽으로 끌면 90도쯤 돈다
  b = (await stamp.boundingBox())!
  const cx = b.x + b.width / 2
  const cy = b.y + b.height / 2
  const handle = stamp.locator('[class*="handle"]')
  const h = (await handle.boundingBox())!
  await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2)
  await page.mouse.down()
  await page.mouse.move(cx + 60, cy - 20, { steps: 4 })
  await page.mouse.move(cx + 80, cy, { steps: 4 })
  await page.mouse.up()
  await expect.poll(() => items()[0].rot).toBeGreaterThan(80)
  expect(items()[0].rot).toBeLessThan(100)

  // 키보드: 화살표로 옮기고 [ ]로 돌린다 (쪽은 넘어가지 않는다)
  const before = { ...items()[0] }
  await stamp.focus()
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press(']')
  await expect(page).toHaveURL(new RegExp(`/days/${DATES[0]}$`))
  await expect.poll(() => items()[0].rot).toBe(before.rot + 5)
  expect(items()[0].x).toBeCloseTo(before.x - 0.02, 3)
  expect(items()[0].top).toBeCloseTo(before.top! - 0.05, 3)

  // 기록 쪽에도 붙일 수 있다
  await section.getByRole('button', { name: '스탬프·테이프 고르기' }).click()
  await section.getByRole('radio', { name: '기록 쪽' }).check()
  await section.getByRole('button', { name: '별 스탬프 붙이기' }).click()
  const recordPage = page.getByRole('article', { name: '기록 쪽' })
  await expect(recordPage.getByRole('button', { name: '별 스탬프', exact: true })).toBeVisible()
  await expect.poll(() => items().map((i) => i.page)).toEqual(['photo', 'record'])

  // Delete로 떼면 "다 옮겼어요" 버튼으로 돌아간다
  await recordPage.getByRole('button', { name: '별 스탬프', exact: true }).focus()
  await page.keyboard.press('Delete')
  await expect.poll(() => items().length).toBe(1)
  await expect(section.getByRole('button', { name: '다 옮겼어요' })).toBeFocused()

  // 끝내면 다시 그림으로
  await section.getByRole('button', { name: '다 옮겼어요' }).click()
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toBeVisible()
  expect(await hasHorizontalScroll(page)).toBe(false)
})

test('고르기 칸을 펼쳤다 접어도 옮긴 꾸미기는 제자리에 있다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  db.tables.tn_days[0].decorations = {
    items: [{ id: 's1', type: 'stamp', stamp: 'castle', page: 'photo', x: 0.5, y: 0.5, rot: 0 }],
  }
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const photoPage = page.getByRole('article', { name: '사진 쪽' })
  const section = page.getByRole('region', { name: '꾸미기' })
  const stampTop = async () => {
    const pageBox = (await photoPage.boundingBox())!
    const box = (await photoPage.getByRole('button', { name: '성 스탬프' }).boundingBox())!
    return box.y - pageBox.y
  }

  // 고르기 칸을 펼친 채(데스크톱은 두 쪽이 함께 길어짐) 옮긴다
  await section.getByRole('button', { name: '스탬프·테이프 고르기' }).click()
  await section.getByRole('button', { name: '자리 옮기기' }).click()
  const stamp = photoPage.getByRole('button', { name: '성 스탬프', exact: true })
  await stamp.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const b = (await stamp.boundingBox())!
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
  await page.mouse.down()
  // 위로 옮깁니다 (펼쳤을 때만 생기는 아래쪽 빈 곳에 두면 접을 때 쪽 안으로 맞춰지므로)
  await page.mouse.move(b.x + b.width / 2 + 20, b.y + b.height / 2 - 30, { steps: 5 })
  await page.mouse.move(b.x + b.width / 2 + 40, b.y + b.height / 2 - 60, { steps: 5 })
  await page.mouse.up()
  await expect
    .poll(() => (db.tables.tn_days[0].decorations as { items: { top?: number }[] }).items[0].top)
    .toBeDefined()
  const placed = await stampTop()

  // 접으면 쪽 높이가 바뀌어도 쪽 위에서부터의 거리는 그대로
  await section.getByRole('button', { name: '고르기 닫기' }).click()
  await expect.poll(stampTop).toBeCloseTo(placed, -1)
  await section.getByRole('button', { name: '다 옮겼어요' }).click()
  await page.reload()
  await expect(photoPage.getByRole('img', { name: '성 스탬프' })).toBeVisible()
  await expect
    .poll(async () => {
      const pageBox = (await photoPage.boundingBox())!
      const box = (await photoPage.getByRole('img', { name: '성 스탬프' }).boundingBox())!
      return box.y - pageBox.y
    })
    .toBeCloseTo(placed, -1)
})

test('저장이 안 되면 입력을 잃지 않고, 연결되면 다시 저장한다', async ({ page }) => {
  test.slow()
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  db.failWrites = true
  await page.getByLabel('기록 1번째 줄').fill('인터넷이 끊긴 기내에서 쓴 줄')
  await expect(page.getByText('저장하지 못했어요')).toBeVisible({ timeout: 10_000 })

  // 새로 고침해도 임시 보관한 내용이 남아 있다
  await page.reload()
  await expect(page.getByLabel('기록 1번째 줄')).toHaveValue('인터넷이 끊긴 기내에서 쓴 줄')

  db.failWrites = false
  await expect(page.getByRole('status').filter({ hasText: '저장됨' })).toBeVisible({
    timeout: 10_000,
  })
  expect(db.tables.tn_days[0].lines).toEqual(['인터넷이 끊긴 기내에서 쓴 줄'])

  // 오류 뒤 "다시 시도" 버튼
  db.failWrites = true
  await page.getByLabel('기록 2번째 줄').fill('두 번째 줄')
  await page.getByRole('button', { name: '다시 시도' }).waitFor({ timeout: 10_000 })
  db.failWrites = false
  await page.getByRole('button', { name: '다시 시도' }).click()
  await expect(page.getByRole('status').filter({ hasText: '저장됨' })).toBeVisible()
  expect(db.tables.tn_days[0].lines).toEqual(['인터넷이 끊긴 기내에서 쓴 줄', '두 번째 줄'])
})

test('사진을 올리면 줄여서 위치 정보 없이 저장하고, 촬영 정보·제한·설명·빼기·표지를 다룬다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  await expect(page.getByText('사진 0/3')).toBeVisible()

  // 실제 EXIF(아이폰·f/1.78·1/120초·ISO 100·오사카성 위치)가 담긴 사진
  const big = Buffer.from(withExif(await makeJpeg(page, 3000, 2000, '#2e6a86', true), OSAKA_EXIF))
  const small = await makeJpeg(page, 800, 600, '#a8432c')
  const fileInput = page.locator('input[type="file"][multiple]')
  await fileInput.setInputFiles([
    { name: 'castle.jpg', mimeType: 'image/jpeg', buffer: big },
    { name: 'market.jpg', mimeType: 'image/jpeg', buffer: small },
  ])
  await expect(page.getByText('사진 2/3')).toBeVisible()
  await expect(page.getByText('1장 더 고를 수 있어요')).toBeVisible()

  // 긴 변 1600px로 줄인 WebP와 800px 썸네일, 위치 정보 없음
  const photos = db.tables.tn_photos
  expect(photos).toHaveLength(2)
  expect(photos[0]).toMatchObject({ width: 1600, height: 1067, position: 0 })
  expect(photos[1]).toMatchObject({ width: 800, height: 600, position: 1 })
  // 촬영 정보는 파일이 아니라 행의 칸에만 저장
  expect(photos[0]).toMatchObject({ camera: 'Apple iPhone 15 Pro', iso: 100 })
  expect(photos[0].lat).toBeCloseTo(34.68732, 4)
  expect(photos[0].lng).toBeCloseTo(135.52591, 4)
  expect(photos[1]).toMatchObject({ camera: null, lat: null, lng: null })
  expect(String(photos[0].storage_path)).toMatch(
    new RegExp(`^${FAKE_USER.id}/${trip.id}/[\\w-]+\\.webp$`),
  )
  expect(String(photos[0].thumb_path)).toMatch(/_thumb800\.webp$/)
  for (const file of db.files.values()) {
    expect(file.contentType).toBe('image/webp')
    expect(file.body.subarray(0, 4).toString('latin1')).toBe('RIFF')
    expect(file.body.includes('FAKE-LOCATION')).toBe(false)
    expect(file.body.includes('iPhone')).toBe(false)
  }
  // 썸네일이 실제로 보인다
  const firstImg = page.getByRole('img', { name: '1번째 사진' })
  await expect(firstImg).toBeVisible()
  await expect.poll(() => firstImg.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(800)

  // 사진 설명은 자동 저장
  await page.getByLabel('1번째 사진 설명').fill('오사카성 천수각')
  await expect.poll(() => db.tables.tn_photos[0].caption).toBe('오사카성 천수각')

  // 정한 장수를 채우면 '사진 더 올리기'로 바뀐다
  await fileInput.setInputFiles([{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: small }])
  await expect(page.getByText('사진 3/3 · 오늘의 세 장을 골랐어요')).toBeVisible()
  await expect(page.getByText('사진 더하기')).toHaveCount(0)
  await expect(page.getByText('정한 3장을 넘겨 6장까지 더 올릴 수 있어요')).toBeVisible()

  // 크게 보기
  await page.getByRole('button', { name: /오사카성 천수각.*크게 보기/ }).click()
  const viewer = page.getByRole('dialog', { name: '오사카성 천수각 크게 보기' })
  await expect(viewer.getByRole('img', { name: '오사카성 천수각' })).toBeVisible()
  await expect(viewer.getByText('Apple iPhone 15 Pro · f/1.8 · 1/120초 · ISO 100')).toBeVisible()
  await expect(viewer.getByText('34.68732°N, 135.52591°E')).toBeVisible()
  await expect(viewer.getByRole('link', { name: '지도에서 보기 (새 창)' })).toHaveAttribute(
    'href',
    /openstreetmap\.org\/\?mlat=34\.68/,
  )
  await page.keyboard.press('Escape')
  await expect(viewer).toBeHidden()

  // 사진 바꾸기: 표지로, 빼기
  await page.getByRole('button', { name: '사진 바꾸기' }).click()
  const cover = page.getByRole('button', { name: '표지로' }).first()
  await cover.click()
  await expect(page.getByText('이 사진을 표지에 붙였어요.')).toBeVisible()
  expect(db.tables.tn_trips[0].cover_photo_path).toBe(photos[0].thumb_path)

  const removedThumb = String(db.tables.tn_photos[1].thumb_path)
  await page.getByRole('button', { name: '빼기', exact: true }).nth(1).click()
  await page
    .getByRole('dialog', { name: '이 사진을 뺄까요?' })
    .getByRole('button', { name: '빼기' })
    .click()
  await expect(page.getByText('사진 2/3')).toBeVisible()
  expect(db.removedFiles).toContain(removedThumb)
  expect(db.tables.tn_photos).toHaveLength(2)

  // 표지 사진을 빼면 표지에서도 빠진다
  await page.getByRole('button', { name: '빼기', exact: true }).first().click()
  await page
    .getByRole('dialog', { name: '이 사진을 뺄까요?' })
    .getByRole('button', { name: '빼기' })
    .click()
  await expect(page.getByText('사진 1/3')).toBeVisible()
  await expect.poll(() => db.tables.tn_trips[0].cover_photo_path).toBeNull()
})

test('다른 사진으로 바꾸면 순서·설명·표지는 그대로이고 예전 파일은 지워진다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const a = await makeJpeg(page, 1200, 800, '#2e6a86')
  const b = await makeJpeg(page, 900, 600, '#c99a2e')
  await page
    .locator('input[type="file"][multiple]')
    .first()
    .setInputFiles([
      { name: 'a.jpg', mimeType: 'image/jpeg', buffer: a },
      { name: 'b.jpg', mimeType: 'image/jpeg', buffer: b },
    ])
  await expect(page.getByText('사진 2/3')).toBeVisible()
  await page.getByLabel('1번째 사진 설명').fill('오사카성 천수각')
  await expect.poll(() => db.tables.tn_photos[0].caption).toBe('오사카성 천수각')

  await page.getByRole('button', { name: '사진 정리' }).click()
  await page.getByRole('button', { name: '표지로' }).first().click()
  await expect
    .poll(() => db.tables.tn_trips[0].cover_photo_path)
    .toBe(db.tables.tn_photos[0].thumb_path)

  const before = { ...db.tables.tn_photos[0] }
  const fileCount = db.files.size
  const newer = await makeJpeg(page, 2400, 1800, '#a8432c')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '1번째 사진을 다른 사진으로 바꾸기' }).click()
  await (await chooser).setFiles({ name: 'new.jpg', mimeType: 'image/jpeg', buffer: newer })
  await expect(page.getByText('사진을 바꿨어요. 예전 사진 파일은 지웠어요.')).toBeVisible()

  const after = db.tables.tn_photos.find((p) => p.id === before.id)!
  expect(db.tables.tn_photos).toHaveLength(2)
  // 같은 자리·같은 설명, 파일만 새것
  expect(after).toMatchObject({
    position: 0,
    caption: '오사카성 천수각',
    width: 1600,
    height: 1200,
  })
  expect(after.storage_path).not.toBe(before.storage_path)
  // 예전 두 파일은 지워지고 파일 수는 그대로
  expect(db.removedFiles).toEqual(expect.arrayContaining([before.storage_path, before.thumb_path]))
  expect(db.files.has(String(before.storage_path))).toBe(false)
  expect(db.files.has(String(before.thumb_path))).toBe(false)
  expect(db.files.size).toBe(fileCount)
  // 표지였던 사진이면 새 사진이 표지가 된다
  expect(db.tables.tn_trips[0].cover_photo_path).toBe(after.thumb_path)
  await expect(page.getByLabel('1번째 사진 설명')).toHaveValue('오사카성 천수각')
})

test('탐색기에서 사진을 끌어다 놓으면 올라간다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db, { photo_limit: 1 })
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const section = page.getByRole('region', { name: '오늘의 사진' })
  await expect(page.getByText('사진 0/1')).toBeVisible()

  /** 브라우저 안에서 파일을 담은 끌기 데이터를 만들어 칸에 놓습니다 */
  const drop = async (files: { name: string; type: string; base64: string }[]) => {
    const data = await page.evaluateHandle((list) => {
      const dt = new DataTransfer()
      for (const f of list) {
        const bytes = Uint8Array.from(atob(f.base64), (c) => c.charCodeAt(0))
        dt.items.add(new File([bytes], f.name, { type: f.type }))
      }
      return dt
    }, files)
    await section.dispatchEvent('dragenter', { dataTransfer: data })
    await section.dispatchEvent('dragover', { dataTransfer: data })
    await expect(section.getByText(/여기에 놓으면 사진(이 올라가요|을 더 올려요)/)).toBeVisible()
    await section.dispatchEvent('drop', { dataTransfer: data })
  }

  // 사진이 아닌 파일은 올리지 않는다
  await drop([{ name: 'ticket.pdf', type: 'application/pdf', base64: btoa('%PDF-1.4') }])
  await expect(page.getByRole('alert')).toHaveText('사진 파일만 올릴 수 있어요.')
  expect(db.tables.tn_photos).toHaveLength(0)

  const jpeg = (await makeJpeg(page, 1200, 900, '#2e6a86')).toString('base64')
  await drop([{ name: 'castle.jpg', type: 'image/jpeg', base64: jpeg }])
  await expect(page.getByText('사진 1/1 · 오늘의 한 장을 골랐어요')).toBeVisible()
  expect(db.tables.tn_photos).toHaveLength(1)
  expect(db.tables.tn_photos[0]).toMatchObject({ width: 1200, height: 900 })

  // 정한 장수를 채운 뒤에도 끌어 놓아 더 올릴 수 있다
  await drop([{ name: 'more.jpg', type: 'image/jpeg', base64: jpeg }])
  await expect(page.getByText('사진 2/1 · 정한 장수보다 1장 더 올렸어요')).toBeVisible()
  expect(db.tables.tn_photos).toHaveLength(2)
})

test('정한 장수를 채운 뒤에도 하루 9장까지 더 올리고, 9장이면 더하기 칸이 사라진다', async ({
  page,
}, info) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const img = await makeJpeg(page, 600, 400, '#5e7a4a')
  const files = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      name: `${i}.jpg`,
      mimeType: 'image/jpeg',
      buffer: img,
    }))
  const input = page.locator('input[type="file"][multiple]')
  await input.setInputFiles(files(3))
  await expect(page.getByText('사진 3/3 · 오늘의 세 장을 골랐어요')).toBeVisible()

  // '사진 더 올리기'로 7장을 고르면 최대 9장까지만
  await expect(page.getByText('사진 더 올리기')).toBeVisible()
  await page.screenshot({
    path: `test-results/shots/extra-3-${info.project.name}.png`,
    fullPage: true,
  })
  await input.setInputFiles(files(7))
  await expect(page.getByText('하루에 사진은 9장까지라 앞의 6장만 올렸어요.')).toBeVisible()
  await expect(page.getByText('사진 9/3 · 정한 장수보다 6장 더 올렸어요')).toBeVisible()
  expect(db.tables.tn_photos).toHaveLength(9)
  await expect(page.getByText('사진 더 올리기')).toHaveCount(0)
  await expect(input).toHaveCount(0)
  await page.screenshot({
    path: `test-results/shots/extra-9-${info.project.name}.png`,
    fullPage: true,
  })
})

test('사진 순서를 앞으로·뒤로 버튼과 끌기로 바꾼다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const trip = seedOsaka(db)
  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const img = await makeJpeg(page, 600, 400, '#5e7a4a')
  await page.locator('input[type="file"][multiple]').setInputFiles([
    { name: '1.jpg', mimeType: 'image/jpeg', buffer: img },
    { name: '2.jpg', mimeType: 'image/jpeg', buffer: img },
  ])
  await expect(page.getByText('사진 2/3')).toBeVisible()
  const [first, second] = db.tables.tn_photos.map((p) => p.id)
  const position = (id: unknown) => db.tables.tn_photos.find((p) => p.id === id)?.position

  await page.getByRole('button', { name: '사진 정리' }).click()
  await expect(page.getByRole('button', { name: '1번째 사진을 앞으로' })).toBeDisabled()
  // 키보드: 버튼에 Tab으로 가서 Enter
  await page.getByRole('button', { name: '1번째 사진을 뒤로' }).focus()
  await page.keyboard.press('Enter')
  await expect.poll(() => position(first)).toBe(1)
  expect(position(second)).toBe(0)

  // 마우스: 두 번째(원래 첫) 사진의 손잡이를 첫 사진 위로 끌기
  const handles = page.locator('[title="끌어서 옮기기"]')
  // 두 사진이 모두 화면 안에 보이게 한 뒤 끕니다 (마우스는 화면 밖을 누를 수 없음)
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 1400 })
  // 첫 사진을 화면 가운데로 둡니다. 화면 맨 위(붙어 있는 날짜 탭 아래)에 두면
  // 끄는 동안 가장자리 자동 스크롤로 화면이 움직여 놓는 자리가 어긋납니다
  await page
    .getByRole('img', { name: '1번째 사진' })
    .evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const from = (await handles.nth(1).boundingBox())!
  const to = (await page.getByRole('img', { name: '1번째 사진' }).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(from.x + 10, from.y - 10, { steps: 4 })
  await page.mouse.move(to.x + to.width / 2, to.y + 40, { steps: 12 })
  await page.mouse.up()
  await expect.poll(() => position(first)).toBe(0)
  expect(position(second)).toBe(1)
})

for (const theme of ['paper', 'voyage', 'mallang']) {
  test(`${theme} 테마: 날짜별 쪽에 가로 스크롤이 없고 사진 틀이 보인다`, async ({ page }, info) => {
    await page.addInitScript((t) => localStorage.setItem('tn-theme', t), theme)
    const { db } = await loginAsFakeUser(page)
    const trip = seedOsaka(db)
    db.tables.tn_days[1].lines = [
      '오사카성 천수각 꼭대기에서 바람을 맞았다.',
      '구로몬 시장 참치 초밥, 오늘 최고의 한 입.',
      '공중정원 전망대에서 노을 지는 도시를 봤다.',
    ]
    db.tables.tn_days[1].weather = 'partly'
    db.tables.tn_days[1].decorations = {
      items: [
        { id: 's1', type: 'stamp', stamp: 'castle', page: 'photo', x: 0.86, y: 0.34, rot: -10 },
        {
          id: 't1',
          type: 'tape',
          color: 'mint',
          pattern: 'stripe',
          page: 'photo',
          x: 0.14,
          y: 0.36,
          rot: 16,
        },
        { id: 's2', type: 'stamp', stamp: 'ramen', page: 'record', x: 0.9, y: 0.95, rot: 8 },
      ],
      ticket: {
        kind: 'flight',
        from: '인천',
        fromCode: 'ICN',
        to: '간사이',
        toCode: 'KIX',
        time: '09:10',
        extra: '좌석 32A · 탑승구 23',
      },
    }
    db.tables.tn_days[1].mood = 5
    await page.goto(`/trips/${trip.id}/days/${DATES[1]}`)
    const colors = ['#2e6a86', '#c99a2e', '#a8432c']
    const files = await Promise.all(colors.map((c) => makeJpeg(page, 1200, 800, c)))
    await page
      .locator('input[type="file"][multiple]')
      .setInputFiles(
        files.map((buffer, i) => ({ name: `${i}.jpg`, mimeType: 'image/jpeg', buffer })),
      )
    await expect(page.getByText('사진 3/3 · 오늘의 세 장을 골랐어요')).toBeVisible()
    await page.getByLabel('1번째 사진 설명').fill('오사카성 천수각')
    await page.evaluate(() => document.fonts.ready)
    expect(await hasHorizontalScroll(page)).toBe(false)
    // 긴 기록 줄도 잘리지 않고 다음 행으로 넘어가 다 보인다
    const clipped = await page
      .getByRole('textbox', { name: /^기록 \d번째 줄$/ })
      .evaluateAll((els) => els.filter((el) => el.scrollHeight > el.clientHeight + 1).length)
    expect(clipped).toBe(0)
    await page.screenshot({
      path: `test-results/shots/m1b-${info.project.name}-${theme}-day.png`,
      fullPage: true,
    })
  })
}

test('설정에서 고른 사진 화질로 줄여 올린다 (가장 선명하게: 긴 변 2560px)', async ({ page }) => {
  const server = await loginAsFakeUser(page)
  const trip = seedOsaka(server.db)
  await page.goto('/settings')
  await page.getByRole('radio', { name: /가장 선명하게/ }).check()
  await expect(
    page.getByText('사진 화질을 바꿨어요: 가장 선명하게.', { exact: false }),
  ).toBeVisible()
  expect(server.settings).toMatchObject({ photo_quality: 'best' })

  await page.goto(`/trips/${trip.id}/days/${DATES[0]}`)
  const big = await makeJpeg(page, 3000, 2000, '#2e6a86')
  await page
    .locator('input[type="file"][multiple]')
    .setInputFiles([{ name: 'castle.jpg', mimeType: 'image/jpeg', buffer: big }])
  await expect(page.getByText('사진 1/3')).toBeVisible()
  expect(server.db.tables.tn_photos[0]).toMatchObject({ width: 2560, height: 1707 })
  // 썸네일은 화질과 상관없이 800px
  const firstImg = page.getByRole('img', { name: '1번째 사진' })
  await expect.poll(() => firstImg.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(800)
})
