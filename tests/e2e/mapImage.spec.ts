import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'

// 지도 그림 저장: 지금 보이는 지도를 브라우저에서 고해상도 PNG로 만들어 내려받습니다 (서버로 보내지 않음)

function visit(atlas: string, code: string, i: number) {
  return {
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    user_id: FAKE_USER.id,
    atlas,
    region_code: code,
    year: 2024,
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

/** PNG 머리(IHDR)의 가로·세로 */
function pngSize(buf: Buffer) {
  expect(buf.subarray(1, 4).toString()).toBe('PNG')
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

/** 그림을 브라우저에서 다시 열어, 지역 안의 한 점(지도 좌표)에 칠해진 색을 읽습니다 */
async function colorsAt(page: Page, png: Buffer, codes: string[]) {
  return page.evaluate(
    async ({ b64, codes }) => {
      const img = new Image()
      img.src = `data:image/png;base64,${b64}`
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d')!
      ctx.drawImage(img, 0, 0)
      const svg = document.querySelector<SVGSVGElement>('svg[role="img"][aria-label*="지도"]')!
      const vb = svg.viewBox.baseVal
      const pad = Math.round(Math.max(vb.width, vb.height) * 0.04)
      const scale = img.width / (vb.width + pad * 2)
      return codes.map((code) => {
        // 지역 안에 드는 점을 찾되, 이름표 글자를 피하려고 상자 위쪽 1/3부터 살핍니다
        const path = svg.querySelector<SVGPathElement>(`[data-region="${code}"]`)!
        const b = path.getBBox()
        for (let fy = 0.3; fy < 0.9; fy += 0.05)
          for (let fx = 0.3; fx < 0.75; fx += 0.05) {
            const p = new DOMPoint(b.x + b.width * fx, b.y + b.height * fy)
            if (!path.isPointInFill(p)) continue
            const d = ctx.getImageData((p.x + pad) * scale, (p.y + pad) * scale, 1, 1).data
            return [d[0], d[1], d[2]]
          }
        return null
      })
    },
    { b64: png.toString('base64'), codes },
  )
}

test('색칠 지도를 테마 색 그대로 긴 변 3600px PNG로 내려받는다', async ({ page }) => {
  const server = await loginAsFakeUser(page, 'paper')
  server.settings = { theme: 'paper', atlas_mark: 'fill', atlas_fill: 'theme' }
  server.db.tables.tn_visits.push(visit('seoul', '11680', 0)) // 강남구

  // 그림은 서버로 보내지 않습니다: 저장하는 동안 Supabase에 쓰는 요청이 없어야 합니다
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET' && r.url().includes('supabase')) writes.push(r.url())
  })

  await page.goto('/records/seoul')
  await expect(page.locator('[data-fill-for="11680"]')).toBeVisible()
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '지도 그림 저장 (PNG)' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^travel-notebook-map-seoul-\d{4}-\d{2}-\d{2}\.png$/)
  const png = await readFile((await file.path())!)
  // 서울 600×500 + 여백 24 → 648×548을 긴 변 3600에 맞춤
  expect(pngSize(png)).toEqual({ width: 3600, height: 3044 })
  expect(writes).toEqual([])

  // 다녀온 강남구는 화면의 색칠 색(테마 색)을 화면과 같은 진하기로 종이색 위에 칠한 색, 안 가 본 서초구는 종이색
  const [gangnam, seocho] = await colorsAt(page, png, ['11680', '11650'])
  const screen = await page.evaluate(() => {
    const rgb = (el: Element) => getComputedStyle(el).fill.match(/\d+/g)!.map(Number)
    const fill = document.querySelector('[data-fill-for="11680"]')!
    return {
      paper: rgb(document.querySelector('[data-region="11650"]')!),
      fill: rgb(fill),
      opacity: Number(fill.getAttribute('fill-opacity')),
    }
  })
  expect(seocho).toEqual(screen.paper)
  screen.fill.forEach((f, i) => {
    const want = f * screen.opacity + screen.paper[i] * (1 - screen.opacity)
    expect(Math.abs(gangnam![i] - want)).toBeLessThanOrEqual(3)
  })
  expect(gangnam).not.toEqual(screen.paper)
})

test('확대한 세계 지도도 지금 보이는 그대로 저장하고, 실패하면 다시 누르라고 알린다', async ({
  page,
}) => {
  const server = await loginAsFakeUser(page, 'voyage')
  server.db.tables.tn_visits.push(visit('world', 'JP', 0), visit('world', 'FR', 1))
  await page.goto('/records/world')
  await page.getByRole('button', { name: '확대' }).click()
  await expect(page.locator('svg[data-zoom="2.00"]')).toBeVisible()

  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: '지도 그림 저장 (PNG)' }).click()
  const png = await readFile((await (await download).path())!)
  // 세계 960×420 + 여백 38 → 1036×496을 긴 변 3600에 맞춤
  expect(pngSize(png)).toEqual({ width: 3600, height: 1724 })
  await page.screenshot({ path: `test-results/shots/map-image-${test.info().project.name}.png` })

  // 그림 만들기가 실패하면(캔버스를 쓸 수 없을 때) 알림을 보여 줍니다
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.getContext = () => null
  })
  await page.getByRole('button', { name: '지도 그림 저장 (PNG)' }).click()
  await expect(page.getByRole('alert')).toHaveText('지도 그림을 만들지 못했어요. 다시 눌러 주세요.')
  await expect(page.getByRole('button', { name: '지도 그림 저장 (PNG)' })).toBeEnabled()
})
