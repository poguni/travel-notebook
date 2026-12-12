import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test'
import lighthouse from 'lighthouse'
import { loginAsFakeUser } from '../e2e/fakeAuth'
import { PNG, screensFor, seedRich } from '../e2e/richSeed'

// 7-3 성능 측정 (PRD 13장: Lighthouse 모바일 성능 85 이상, 접근성 90 이상)
// 로그인한 화면은 화면 테스트의 가짜 로그인·가짜 데이터로 그립니다.
// Lighthouse가 여는 탭에도 가짜 응답이 적용되도록, 가짜 응답을 페이지가 아닌 브라우저 묶음(context) 전체에 겁니다.

const PORT = 9333
const OUT = 'test-results/lighthouse'
const PERF_MIN = 0.85
const A11Y_MIN = 0.9

async function launch(): Promise<{ context: BrowserContext; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'tn-lh-'))
  const context = await chromium.launchPersistentContext(dir, {
    args: [`--remote-debugging-port=${PORT}`],
  })
  await context.route('https://tile.openstreetmap.org/**', (route) =>
    route.fulfill({ contentType: 'image/png', body: PNG }),
  )
  return { context, dir }
}

async function measure(name: string, url: string) {
  const result = await lighthouse(url, {
    port: PORT,
    output: 'html',
    logLevel: 'error',
    onlyCategories: ['performance', 'accessibility'],
  })
  if (!result) throw new Error(`${name}: Lighthouse 결과가 없습니다`)
  const { categories, audits } = result.lhr
  writeFileSync(join(OUT, `${name}.html`), result.report as string)
  return {
    name,
    performance: categories.performance.score ?? 0,
    accessibility: categories.accessibility.score ?? 0,
    fcp: audits['first-contentful-paint'].displayValue,
    lcp: audits['largest-contentful-paint'].displayValue,
    tbt: audits['total-blocking-time'].displayValue,
    cls: audits['cumulative-layout-shift'].displayValue,
  }
}

test('모든 화면이 Lighthouse 모바일 성능 85·접근성 90 이상이다', async ({ baseURL }) => {
  mkdirSync(OUT, { recursive: true })
  const rows: Awaited<ReturnType<typeof measure>>[] = []

  // 로그인 전 첫 화면
  {
    const { context, dir } = await launch()
    rows.push(await measure('login', `${baseURL}/login`))
    await context.close()
    rmSync(dir, { recursive: true, force: true })
  }

  // 로그인한 화면 (BrowserContext도 addInitScript·route를 같은 모양으로 가지고 있어 그대로 넘깁니다)
  {
    const { context, dir } = await launch()
    const { db } = await loginAsFakeUser(context as unknown as Page, 'paper')
    const tripId = String(seedRich(db).id)
    for (const [name, path] of screensFor(tripId)) rows.push(await measure(name, baseURL + path))
    await context.close()
    rmSync(dir, { recursive: true, force: true })
  }

  writeFileSync(join(OUT, 'summary.json'), JSON.stringify(rows, null, 2))
  console.table(rows)
  const failed = rows.filter((r) => r.performance < PERF_MIN || r.accessibility < A11Y_MIN)
  expect(failed, '기준에 못 미친 화면').toEqual([])
})
