// 지도 그림 저장 (개발 보고서 v2 업데이트 계획): 지금 보이는 그림 지도(SVG)를 테마 색·표시 방식 그대로
// 고해상도 PNG로 만듭니다. 서버에 올리지 않고 브라우저 캔버스에서 그려 바로 내려받습니다.
//
// 지도는 CSS 모듈과 테마 변수로 색을 칠하므로, 그림으로 옮기기 전에 요소마다 계산된 스타일을 직접 적어 넣습니다.
// 글자는 지금 테마의 웹 글꼴 중 지도에 쓰인 글자가 든 조각만 그림 안에 넣고, 받지 못하면 시스템 글꼴로 그립니다.

import { dateStamp } from '../settings/exportData'
import type { AtlasName } from './recordRules'

/** 그림으로 옮길 스타일 (지도에 쓰는 것만) */
const STYLE_PROPS = [
  'display',
  'visibility',
  'opacity',
  'fill',
  'fill-opacity',
  'stroke',
  'stroke-width',
  'stroke-opacity',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-dasharray',
  'vector-effect',
  'filter',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'letter-spacing',
  'text-anchor',
  'dominant-baseline',
] as const

/** 그림의 긴 변 (px). 인쇄해도 선명하도록 화면보다 훨씬 크게 그립니다 */
export const EXPORT_LONG_SIDE = 3600
/** 지도 둘레 여백 (긴 변에 대한 비율) */
const PADDING = 0.04

/** 지도 크기(viewBox)를 긴 변 EXPORT_LONG_SIDE에 맞춘 그림 크기와 배율 */
export function exportSize(width: number, height: number, longSide = EXPORT_LONG_SIDE) {
  const pad = Math.round(Math.max(width, height) * PADDING)
  const w = width + pad * 2
  const h = height + pad * 2
  const scale = longSide / Math.max(w, h)
  return { pad, scale, width: Math.round(w * scale), height: Math.round(h * scale) }
}

/** "travel-notebook-map-seoul-2026-12-18.png", 연도별 보기면 "travel-notebook-map-seoul-year2023-2026-12-18.png" */
export function mapImageFileName(
  atlas: AtlasName,
  now = new Date(),
  year: number | null = null,
): string {
  return `travel-notebook-map-${atlas}${year == null ? '' : `-year${year}`}-${dateStamp(now)}.png`
}

/** 원본과 복제본을 나란히 돌며 계산된 스타일을 복제본에 적습니다. 보이지 않는 요소는 뺍니다 */
function inlineStyles(src: Element, dst: Element): void {
  const cs = getComputedStyle(src)
  if (cs.display === 'none') {
    dst.remove()
    return
  }
  let style = STYLE_PROPS.map((p) => `${p}:${cs.getPropertyValue(p)}`).join(';')
  // 확대해도 굵기가 그대로인 선(non-scaling-stroke)은 큰 그림에서 가늘어지므로,
  // 화면에서 지도 크기에 대해 보이던 굵기를 지도 좌표 굵기로 바꿔 적습니다
  if (
    cs.getPropertyValue('vector-effect') === 'non-scaling-stroke' &&
    src instanceof SVGGraphicsElement
  ) {
    const m = src.getScreenCTM()
    const k = m ? Math.hypot(m.a, m.b) : 1
    style += `;vector-effect:none;stroke-width:${parseFloat(cs.strokeWidth) / k}`
  }
  dst.setAttribute('style', style)
  dst.removeAttribute('class')
  const a = [...src.children]
  const b = [...dst.children]
  a.forEach((child, i) => inlineStyles(child, b[i]))
}

/** "U+AC00-D7A3, U+0041" → 범위 목록 */
export function parseUnicodeRange(text: string): [number, number][] {
  return text
    .split(',')
    .map((s) => s.trim().replace(/^U\+/i, ''))
    .filter(Boolean)
    .map((s) => {
      if (s.includes('?'))
        return [parseInt(s.replace(/\?/g, '0'), 16), parseInt(s.replace(/\?/g, 'F'), 16)]
      const [lo, hi] = s.split('-')
      return [parseInt(lo, 16), parseInt(hi ?? lo, 16)]
    })
}

export interface FontFaceRule {
  family: string
  weight: string
  url: string
  ranges: [number, number][] | null
  css: string
}

/** Google 글꼴 스타일시트의 @font-face 묶음을 읽습니다 */
export function parseFontFaces(css: string): FontFaceRule[] {
  const out: FontFaceRule[] = []
  for (const m of css.matchAll(/@font-face\s*{([^}]*)}/g)) {
    const body = m[1]
    const family = body.match(/font-family:\s*['"]?([^;'"]+)['"]?/)?.[1]?.trim()
    const url = body.match(/url\(([^)]+)\)/)?.[1]?.replace(/['"]/g, '')
    if (!family || !url) continue
    const range = body.match(/unicode-range:\s*([^;]+)/)?.[1]
    out.push({
      family,
      weight: body.match(/font-weight:\s*([^;]+)/)?.[1]?.trim() ?? '400',
      url,
      ranges: range ? parseUnicodeRange(range) : null,
      css: m[0],
    })
  }
  return out
}

/** 그림에 쓰인 (글꼴, 굵기) → 글자들 */
export type UsedText = Map<string, Set<number>>
const usedKey = (family: string, weight: string) => `${family.toLowerCase()}|${weight}`

/** 쓰인 글자를 하나라도 담은 조각만 고릅니다 (한글 글꼴은 조각이 100개 가까이 됩니다) */
export function pickFontFaces(faces: FontFaceRule[], used: UsedText): FontFaceRule[] {
  return faces.filter((f) => {
    const chars = used.get(usedKey(f.family, f.weight))
    if (!chars?.size) return false
    if (!f.ranges) return true
    for (const c of chars) if (f.ranges.some(([lo, hi]) => c >= lo && c <= hi)) return true
    return false
  })
}

function collectUsedText(svg: Element): UsedText {
  const used: UsedText = new Map()
  for (const t of svg.querySelectorAll('text')) {
    const style = t.getAttribute('style') ?? ''
    const family = style.match(/font-family:\s*['"]?([^,;'"]+)/)?.[1]?.trim()
    const weight = style.match(/font-weight:\s*(\d+)/)?.[1] ?? '400'
    if (!family) continue
    const key = usedKey(family, weight)
    const set = used.get(key) ?? new Set<number>()
    for (const ch of t.textContent ?? '') set.add(ch.codePointAt(0)!)
    used.set(key, set)
  }
  return used
}

async function toDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result as string)
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

/** 지금 테마의 글꼴 가운데 그림에 필요한 조각을 data URL로 넣은 @font-face. 받지 못하면 빈 문자열 */
async function embeddedFonts(svg: Element): Promise<string> {
  try {
    const link = document.querySelector<HTMLLinkElement>('link[data-font-theme]')
    if (!link) return ''
    const faces = parseFontFaces(await (await fetch(link.href)).text())
    const picked = pickFontFaces(faces, collectUsedText(svg))
    const css = await Promise.all(
      picked.map(async (f) => f.css.replace(f.url, await toDataUrl(f.url))),
    )
    return css.join('\n')
  } catch {
    return ''
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('지도 그림을 만들지 못했어요'))
    img.src = url
  })
}

/**
 * 화면의 지도 SVG → PNG. 테마 종이색 바탕에 여백을 두고, 긴 변 EXPORT_LONG_SIDE px로 그립니다.
 * 고른 지역 테두리(누를 때만 보이는 표시)는 그림에 넣지 않습니다.
 */
export async function renderMapPng(svg: SVGSVGElement, background: string): Promise<Blob> {
  const box = svg.viewBox.baseVal
  const size = exportSize(box.width, box.height)
  const clone = svg.cloneNode(true) as SVGSVGElement
  inlineStyles(svg, clone)
  clone.querySelectorAll('[data-chosen]').forEach((el) => el.remove())

  // 여백과 바탕을 둔 바깥 SVG에 지도를 넣습니다
  const ns = 'http://www.w3.org/2000/svg'
  const outer = document.createElementNS(ns, 'svg')
  outer.setAttribute('xmlns', ns)
  outer.setAttribute('width', String(size.width))
  outer.setAttribute('height', String(size.height))
  outer.setAttribute('viewBox', `0 0 ${box.width + size.pad * 2} ${box.height + size.pad * 2}`)
  const fonts = await embeddedFonts(clone)
  if (fonts) {
    const style = document.createElementNS(ns, 'style')
    style.textContent = fonts
    outer.appendChild(style)
  }
  const bg = document.createElementNS(ns, 'rect')
  bg.setAttribute('width', '100%')
  bg.setAttribute('height', '100%')
  bg.setAttribute('fill', background)
  outer.appendChild(bg)
  clone.setAttribute('x', String(size.pad))
  clone.setAttribute('y', String(size.pad))
  clone.setAttribute('width', String(box.width))
  clone.setAttribute('height', String(box.height))
  for (const attr of ['role', 'aria-label', 'style', 'class']) clone.removeAttribute(attr)
  outer.appendChild(clone)

  const xml = new XMLSerializer().serializeToString(outer)
  const url = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }))
  try {
    const img = await loadImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = size.width
    canvas.height = size.height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('캔버스를 쓸 수 없어요')
    ctx.drawImage(img, 0, 0, size.width, size.height)
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('PNG를 만들지 못했어요'))),
        'image/png',
      ),
    )
  } finally {
    URL.revokeObjectURL(url)
  }
}
