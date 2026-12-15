import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { loginAsFakeUser } from './fakeAuth'
import { PNG, screensFor, seedRich } from './richSeed'

// 7-2 접근성 점검: 모든 화면 × 세 테마 × 세 너비에서
// - axe-core로 WCAG 2.1 A·AA 규칙(대체 텍스트, 이름 없는 버튼·입력 칸, 명도 대비 등)을 검사하고
// - 누르는 영역이 44 × 44px보다 작은 버튼·링크·입력 칸이 없는지 봅니다 (DESIGN.md 4.1).

async function axeProblems(page: Page): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // 지도 타일(가짜 그림)과 Leaflet이 그리는 확대 버튼은 라이브러리 몫이라 따로 봅니다
    .exclude('.leaflet-tile-pane')
    .analyze()
  return result.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes
        .slice(0, 4)
        .map(
          (n) =>
            `${n.target.join(' ')}${n.failureSummary ? ' — ' + n.failureSummary.split('\n')[1]?.trim() : ''}`,
        )
        .join(' | ')}`,
  )
}

/**
 * 누르는 영역이 44px보다 작은 요소. 글 속에 든 링크(문장 안의 링크)는 WCAG도 예외로 두므로 뺍니다.
 * 체크 상자·라디오는 감싸는 label이 44px이면 됩니다.
 */
async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const items = document.querySelectorAll<HTMLElement>(
      'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [tabindex="0"]',
    )
    for (const el of items) {
      const style = getComputedStyle(el)
      if (style.visibility === 'hidden' || el.closest('[hidden], [inert], dialog:not([open])'))
        continue
      let box = el.getBoundingClientRect()
      if (box.width === 0 && box.height === 0) continue
      if (el.closest('.leaflet-container')) continue
      // 문장 안의 링크 (앞뒤에 글자가 이어지는 인라인 링크)
      if (el.tagName === 'A' && style.display === 'inline') continue
      // 키보드로도 닿지 않는 숨은 입력(대신 누르는 버튼이 따로 있음)은 뺍니다
      if (el.tabIndex < 0 && el.getAttribute('aria-hidden') === 'true') continue
      // 체크 상자·라디오·파일 입력은 감싸거나 가리키는 label 크기로 봅니다 (label을 눌러도 됨)
      if ((el as HTMLInputElement).type?.match(/checkbox|radio|file/)) {
        const label =
          el.closest('label') ?? (el.id ? document.querySelector(`label[for="${el.id}"]`) : null)
        if (label) box = label.getBoundingClientRect()
      }
      // 마우스로 쓰는 넓은 화면에서 일부러 줄인 버튼 묶음(날씨·기분 도장)은 웹 접근성 기준 24px로 봅니다
      const min =
        el.closest('[data-compact-targets]') &&
        matchMedia('(min-width: 1024px) and (pointer: fine)').matches
          ? 24
          : 44
      if (box.width + 0.5 < min || box.height + 0.5 < min) {
        const name =
          el.getAttribute('aria-label') ||
          el.textContent?.trim().slice(0, 20) ||
          el.outerHTML.slice(0, 60)
        out.push(
          `${el.tagName.toLowerCase()} "${name}" ${Math.round(box.width)}×${Math.round(box.height)}`,
        )
      }
    }
    return [...new Set(out)].slice(0, 12)
  })
}

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 모든 화면이 접근성 규칙을 지킨다`, async ({ page }) => {
    test.setTimeout(180_000)
    const { db } = await loginAsFakeUser(page, theme)
    await page.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({ contentType: 'image/png', body: PNG }),
    )
    const problems: string[] = []
    for (const [name, url, text] of screensFor(String(seedRich(db).id))) {
      await page.goto(url)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText(/불러오는 중|내는 중/)).toHaveCount(0)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('main')).toContainText(text)
      for (const p of await axeProblems(page)) problems.push(`[${name}] ${p}`)
      for (const p of await smallTargets(page)) problems.push(`[${name}] 작은 영역: ${p}`)
    }
    expect(problems).toEqual([])
  })

test('로그인 화면도 접근성 규칙을 지킨다', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  expect([...(await axeProblems(page)), ...(await smallTargets(page))]).toEqual([])
})

for (const theme of ['paper', 'voyage', 'mallang'])
  test(`${theme} 테마: 열린 양식과 대화상자도 접근성 규칙을 지킨다`, async ({ page }) => {
    test.setTimeout(180_000)
    const { db } = await loginAsFakeUser(page, theme)
    await page.route('https://tile.openstreetmap.org/**', (route) =>
      route.fulfill({ contentType: 'image/png', body: PNG }),
    )
    const id = String(seedRich(db).id)
    const problems: string[] = []
    const check = async (name: string) => {
      for (const p of await axeProblems(page)) problems.push(`[${name}] ${p}`)
      for (const p of await smallTargets(page)) problems.push(`[${name}] 작은 영역: ${p}`)
    }

    await page.goto(`/trips/${id}/days/2026-10-14`)
    await page.getByRole('button', { name: /장소 더하기/ }).click()
    await expect(page.getByRole('textbox', { name: /장소 이름/ })).toBeVisible()
    await check('day-place-form')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /지출 더하기/ }).click()
    await expect(page.getByRole('textbox', { name: '금액', exact: true })).toBeVisible()
    await check('day-expense-form')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: '스탬프·테이프 고르기' }).click()
    await check('day-decor-picker')

    await page.goto(`/trips/${id}/checklist`)
    await page.getByRole('button', { name: '목록 불러오기' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check('checklist-import')

    await page.goto(`/trips/${id}/plans`)
    await page.getByRole('button', { name: 'DAY 2에 일정 더하기' }).click()
    await expect(page.getByRole('textbox', { name: '제목' })).toBeVisible()
    await check('plans-form')

    await page.goto(`/trips/${id}/map`)
    await page.getByRole('button', { name: /^DAY 1 · 1번째 오사카성/ }).click()
    await expect(page.locator('.leaflet-popup')).toBeVisible()
    await check('map-popup')

    await page.goto(`/trips/${id}/settings`)
    await page.getByRole('button', { name: '이 여행 지우기' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await check('trip-delete-dialog')

    await page.goto('/records/seoul?region=11680')
    await page.getByRole('button', { name: '기록 더하기' }).click()
    await expect(page.getByRole('spinbutton', { name: '연도' })).toBeVisible()
    await check('records-form')
    await page.getByRole('button', { name: '색칠' }).click()
    await expect(page.getByRole('group', { name: '색칠 색' })).toBeVisible()
    await check('records-fill-colors')
    await page.goto('/records/korea')
    await page.getByRole('button', { name: '여행에서 불러오기' }).click()
    await expect(page.getByRole('combobox', { name: '여행' })).toBeVisible()
    await check('records-import')

    await page.goto('/settings')
    await page.getByRole('button', { name: '데이터 모두 삭제…' }).click()
    await page.getByRole('button', { name: '계속' }).click()
    await expect(page.getByRole('dialog', { name: /정말 지울까요/ })).toBeVisible()
    await check('delete-all-dialog')

    expect(problems).toEqual([])
  })

test('키보드: 처음 Tab에 "본문으로 건너뛰기"가 보이고, 누르면 사이드바를 건너뛴다', async ({
  page,
}) => {
  await loginAsFakeUser(page)
  await page.goto('/settings')
  await expect(page.getByRole('heading', { level: 1, name: '설정' })).toBeVisible()
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: '본문으로 건너뛰기' })
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  await expect(page).toHaveURL('/settings')
  // 다음 Tab은 본문 안 (사이드바 메뉴가 아님)
  await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true)
  // 포커스 표시(테두리)가 보인다
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)
  expect(outline).not.toBe('none')
})
