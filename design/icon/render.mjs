// 아이콘 SVG를 홈 화면용 PNG로 그립니다: node design/icon/render.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const svg = readFileSync(new URL('./app-icon.svg', import.meta.url), 'utf8')
const out = [
  ['public/icons/icon-192.png', 192, 1],
  ['public/icons/icon-512.png', 512, 1],
  ['public/icons/apple-touch-icon.png', 180, 1],
  // 안드로이드가 동그라미 등으로 잘라도 그림이 남게 가운데로 줄인 판
  ['public/icons/icon-maskable-512.png', 512, 0.8],
]
const browser = await chromium.launch()
const page = await browser.newPage()
for (const [path, size, scale] of out) {
  await page.setViewportSize({ width: size, height: size })
  const inner = size * scale
  await page.setContent(
    `<body style="margin:0;background:#F8F2E4;display:grid;place-items:center;height:${size}px">` +
      svg.replace('<svg ', `<svg width="${inner}" height="${inner}" `) +
      '</body>',
  )
  await page.screenshot({ path })
}
await browser.close()
