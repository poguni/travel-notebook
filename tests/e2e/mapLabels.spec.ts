import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'

// 지도 이름표·도장 겹침: 이름표끼리, 이름표와 도장, 다른 지역의 도장끼리 겹치면 작은 지역 쪽을 옆으로 밀거나 숨깁니다.
// 이름표는 스마트폰에서는 보이지 않으므로(지역 목록으로 봄) 태블릿·데스크톱에서만 봅니다.

function visit(atlas: string, code: string, i: number) {
  return {
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    user_id: FAKE_USER.id,
    atlas,
    region_code: code,
    year: 2020,
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    fill_color: null,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
  }
}

/** 보이는 이름표 글자 상자(화면 좌표)끼리 겹치는 쌍 */
async function overlappingLabels(page: Page) {
  return page.evaluate(() => {
    const boxes = [...document.querySelectorAll<SVGTextElement>('[data-label]')].map((t) => ({
      name: t.textContent,
      r: t.getBoundingClientRect(),
    }))
    const pairs: string[] = []
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i].r
        const b = boxes[j].r
        if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
          pairs.push(`${boxes[i].name}/${boxes[j].name}`)
      }
    return pairs
  })
}

/** 보이는 이름표 글자 상자와 도장 바깥 동그라미(화면 좌표)가 겹치는 쌍 */
async function labelsOnStamps(page: Page) {
  return page.evaluate(() => {
    const labels = [...document.querySelectorAll<SVGTextElement>('[data-label]')].map((t) => ({
      name: t.textContent,
      r: t.getBoundingClientRect(),
    }))
    // 도장은 돌려 그리므로 상자 대신 실제 동그라미(가운데·반지름)로 잽니다
    const circles = [
      ...document.querySelectorAll<SVGCircleElement>('[data-mark-for] circle:first-child'),
    ].map((c) => {
      const m = c.getScreenCTM()!
      return {
        code: c.closest('[data-mark-for]')!.getAttribute('data-mark-for'),
        x: m.e,
        y: m.f,
        r: c.r.baseVal.value * Math.hypot(m.a, m.b),
      }
    })
    const pairs: string[] = []
    for (const l of labels)
      for (const c of circles) {
        const nx = Math.max(l.r.left, Math.min(c.x, l.r.right))
        const ny = Math.max(l.r.top, Math.min(c.y, l.r.bottom))
        if (Math.hypot(nx - c.x, ny - c.y) < c.r) pairs.push(`${l.name}/${c.code}`)
      }
    return pairs
  })
}

/** 다른 지역의 도장 바깥 동그라미(화면 좌표)끼리 겹치는 쌍 (한 지역에 여러 번 찍은 도장끼리는 뺌) */
async function stampsOnStamps(page: Page) {
  return page.evaluate(() => {
    const circles = [
      ...document.querySelectorAll<SVGCircleElement>('[data-mark-for] circle:first-child'),
    ].map((c) => {
      const m = c.getScreenCTM()!
      return {
        code: c.closest('[data-mark-for]')!.getAttribute('data-mark-for'),
        x: m.e,
        y: m.f,
        r: c.r.baseVal.value * Math.hypot(m.a, m.b),
      }
    })
    const pairs = new Set<string>()
    for (const a of circles)
      for (const b of circles)
        if (a.code! < b.code! && Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r)
          pairs.add(`${a.code}/${b.code}`)
    return [...pairs]
  })
}

test.beforeEach(({ isMobile }, testInfo) => {
  test.skip(
    testInfo.project.name === 'mobile' || isMobile,
    '스마트폰에서는 이름표를 그리지 않습니다',
  )
})

test('세계 지도에서 다녀온 서유럽 나라 이름표가 서로 겹치지 않는다', async ({ page }) => {
  const server = await loginAsFakeUser(page, 'paper')
  const codes = ['FR', 'BE', 'NL', 'LU', 'DE', 'CH', 'AT', 'CZ', 'IT', 'GB']
  server.db.tables.tn_visits.push(...codes.map((c, i) => visit('world', c, i)))

  await page.goto('/records/world')
  await expect(page.locator('[data-label="FR"]')).toBeVisible()
  // 도장을 숨긴 나라는 이름도 숨깁니다 (이름만 엉뚱한 자리에 남지 않게)
  for (const code of codes)
    expect(await page.locator(`[data-label="${code}"]`).count()).toBeLessThanOrEqual(
      await page.locator(`[data-mark-for="${code}"]`).count(),
    )
  expect(await overlappingLabels(page)).toEqual([])
  expect(await labelsOnStamps(page)).toEqual([])
  expect(await stampsOnStamps(page)).toEqual([])
  await page.screenshot({
    path: `test-results/shots/map-labels-${test.info().project.name}-world.png`,
    fullPage: true,
  })

  // 확대하면 사이가 벌어져 이름표가 더 많이 보이고, 여전히 겹치지 않는다
  const before = await page.locator('[data-label]').count()
  await page.getByRole('button', { name: '확대' }).click()
  await page.getByRole('button', { name: '확대' }).click()
  await expect.poll(() => page.locator('[data-label]').count()).toBeGreaterThanOrEqual(before)
  expect(await overlappingLabels(page)).toEqual([])
  expect(await labelsOnStamps(page)).toEqual([])
  expect(await stampsOnStamps(page)).toEqual([])
})

test('서울 지도에 도장을 많이 찍어도 구 이름표가 서로·도장과 겹치지 않고, 고른 구 이름은 늘 보인다', async ({
  page,
}) => {
  const server = await loginAsFakeUser(page, 'paper')
  const codes = ['11110', '11140', '11170', '11200', '11215', '11230', '11290', '11410', '11440']
  server.db.tables.tn_visits.push(...codes.map((c, i) => visit('seoul', c, i)))

  // 고른 곳: 중구(11140)
  await page.goto('/records/seoul?region=11140')
  await expect(page.locator('[data-label="11140"]')).toBeVisible()
  expect(await overlappingLabels(page)).toEqual([])
  expect(await labelsOnStamps(page)).toEqual([])
  expect(await stampsOnStamps(page)).toEqual([])
  // 다녀온 구 이름은 모두 보입니다
  for (const code of codes) await expect(page.locator(`[data-label="${code}"]`)).toBeVisible()
  await page.screenshot({
    path: `test-results/shots/map-labels-${test.info().project.name}-seoul.png`,
    fullPage: true,
  })
})
