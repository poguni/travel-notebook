// 아이콘 SVG를 홈 화면용 PNG로 그립니다: node design/icon/render.mjs
import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const svg = readFileSync(new URL('./app-icon.svg', import.meta.url), 'utf8')
// 안드로이드가 동그라미 등으로 잘라도 그림이 남게, 표지는 꽉 채우고 그림만 가운데로 줄인 판
const maskable = svg
  .replace('id="spine" width="46"', 'id="spine" width="74"')
  .replace('id="band" x="436"', 'id="band" x="404"')
  .replace('<g id="art">', '<g id="art" transform="translate(256 256) scale(.78) translate(-266 -262)">')
const out = [
  ['public/icons/icon-192.png', 192, svg],
  ['public/icons/icon-512.png', 512, svg],
  ['public/icons/apple-touch-icon.png', 180, svg],
  ['public/icons/icon-maskable-512.png', 512, maskable],
]
const browser = await chromium.launch()
const page = await browser.newPage()
for (const [path, size, image] of out) {
  await page.setViewportSize({ width: size, height: size })
  await page.setContent(
    '<body style="margin:0;overflow:hidden">' +
      image.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `) +
      '</body>',
  )
  await page.screenshot({ path })
}
await browser.close()
