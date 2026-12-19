import { ICON_PATHS } from '../../components/icons/iconPaths'
import type { Weather } from '../days/dayRules'
import type { Backdrop } from './routeMap'
import { fitRoute } from './summaryRules'

// 여행 한 장 요약 카드 그리기: 1080 × 1350 (스마트폰 사진첩·SNS에 맞는 4:5).
// 지금 테마의 색과 글꼴(CSS 변수)을 읽어 그대로 씁니다. 지도는 타일 없이 좌표만 그립니다.

export const CARD_W = 1080
export const CARD_H = 1350
const PAD = 64

export interface CardData {
  title: string
  /** 2026.10.14 – 10.17 · 3박 4일 */
  period: string
  destination: string
  /** 대표 사진 (못 불러온 사진은 null) */
  photos: (HTMLImageElement | null)[]
  /** 여행 전체 동선 (날짜·방문 순서대로) */
  route: { lat: number; lng: number }[]
  /** 동선 바탕 지도 (없으면 모눈) */
  backdrop: Backdrop | null
  total: string
  expenseCount: number
  weathers: { code: Weather; name: string; n: number }[]
  dayCount: number
  placeCount: number
}

interface Theme {
  paper: string
  paperAlt: string
  ink: string
  ink2: string
  line: string
  accent: string
  gold: string
  head: string
  body: string
}

function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement)
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback
  return {
    paper: v('--paper', '#f8f2e4'),
    paperAlt: v('--paper-alt', '#fbf7ee'),
    ink: v('--ink', '#2b2a28'),
    ink2: v('--ink-2', '#5c564d'),
    line: v('--line', '#d6cab2'),
    accent: v('--accent', '#a8432c'),
    gold: v('--gold', '#c99a2e'),
    head: v('--font-head', 'serif'),
    body: v('--font-body', 'sans-serif'),
  }
}

/** 너비를 넘으면 뒤를 줄이고 …를 붙입니다 */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text
  let s = text
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1)
  return `${s}…`
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** 사진을 칸에 꽉 차게(가운데를 잘라) 그립니다 */
function drawPhoto(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.save()
  roundRect(ctx, x, y, w, h, 14)
  ctx.clip()
  if (img && img.naturalWidth > 0) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const iw = img.naturalWidth * s
    const ih = img.naturalHeight * s
    ctx.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih)
  } else {
    ctx.fillStyle = t.paperAlt
    ctx.fillRect(x, y, w, h)
  }
  ctx.restore()
  ctx.strokeStyle = t.line
  ctx.lineWidth = 2
  roundRect(ctx, x, y, w, h, 14)
  ctx.stroke()
}

function drawIcon(
  ctx: CanvasRenderingContext2D,
  d: string,
  x: number,
  y: number,
  size: number,
  color: string,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size / 24, size / 24)
  ctx.strokeStyle = color
  ctx.lineWidth = 1.8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(d))
  ctx.restore()
}

/** 동선 지도 칸 크기 (바탕 지도도 이 크기로 받습니다) */
export const MAP_W = 560
export const MAP_H = 560
export const MAP_PAD = 60

/** 바탕 지도가 없을 때(위치 없음·지도 못 받음)의 모눈 */
function drawGrid(ctx: CanvasRenderingContext2D, t: Theme) {
  ctx.fillStyle = t.paperAlt
  ctx.fillRect(0, 0, MAP_W, MAP_H)
  ctx.strokeStyle = t.line
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 1
  for (let g = 40; g < MAP_W; g += 40) {
    ctx.beginPath()
    ctx.moveTo(g, 0)
    ctx.lineTo(g, MAP_H)
    ctx.moveTo(0, g)
    ctx.lineTo(MAP_W, g)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

/** 글자 뒤에 종이색 띠를 깔아 지도 위에서도 읽히게 합니다 */
function chip(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  text: string,
  x: number,
  y: number,
  size: number,
  alignRight = false,
) {
  ctx.font = `600 ${size}px ${t.body}`
  const w = ctx.measureText(text).width + size
  const left = alignRight ? x - w : x
  ctx.fillStyle = t.paper
  ctx.globalAlpha = 0.9
  roundRect(ctx, left, y, w, size * 1.6, size * 0.4)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.fillStyle = t.ink2
  ctx.textBaseline = 'middle'
  ctx.fillText(text, left + size / 2, y + size * 0.8)
  ctx.textBaseline = 'top'
}

function drawRoute(ctx: CanvasRenderingContext2D, t: Theme, data: CardData, x: number, y: number) {
  ctx.save()
  ctx.translate(x, y)
  roundRect(ctx, 0, 0, MAP_W, MAP_H, 16)
  ctx.clip()
  const map = data.backdrop
  if (map) map.draw(ctx, { land: t.paperAlt, sea: t.paper, line: t.line })
  else drawGrid(ctx, t)

  const pts = map ? data.route.map(map.project) : fitRoute(data.route, MAP_W, MAP_H, MAP_PAD)
  if (pts.length === 0) {
    ctx.fillStyle = t.ink2
    ctx.font = `400 26px ${t.body}`
    ctx.textAlign = 'center'
    ctx.fillText('위치를 적은 장소가 없어요', MAP_W / 2, MAP_H / 2)
    ctx.textAlign = 'left'
  }
  if (pts.length > 1) {
    // 흰 테두리를 먼저 그려 지도 위에서도 점선이 보이게
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = t.paper
    ctx.lineWidth = 10
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()
    ctx.strokeStyle = t.accent
    ctx.lineWidth = 5
    ctx.setLineDash([2, 12])
    ctx.stroke()
    ctx.setLineDash([])
  }
  // 방문 순서 번호 핀 (마지막 장소는 강조색). 겹치면 나중 번호가 위에 옵니다
  pts.forEach((p, i) => {
    const last = i === pts.length - 1
    ctx.beginPath()
    ctx.arc(p.x, p.y, 17, 0, Math.PI * 2)
    ctx.fillStyle = last ? t.accent : t.ink
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = t.paper
    ctx.stroke()
    ctx.fillStyle = t.paper
    ctx.font = `700 ${i + 1 >= 10 ? 15 : 18}px ${t.body}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(i + 1), p.x, p.y + 1)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
  })

  chip(ctx, t, '여행 동선', 16, 16, 24)
  if (map?.credit) chip(ctx, t, map.credit, MAP_W - 10, MAP_H - 34, 14, true)
  ctx.restore()

  ctx.strokeStyle = t.line
  ctx.lineWidth = 2
  roundRect(ctx, x, y, MAP_W, MAP_H, 16)
  ctx.stroke()
}

export function drawCard(canvas: HTMLCanvasElement, data: CardData): void {
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const t = readTheme()
  ctx.textBaseline = 'top'
  ctx.textAlign = 'left'

  ctx.fillStyle = t.paper
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  // 왼쪽 수첩 등 띠
  ctx.fillStyle = t.accent
  ctx.fillRect(0, 0, 18, CARD_H)

  // 머리: 제목, 기간, 여행지
  const inner = CARD_W - PAD * 2
  ctx.fillStyle = t.accent
  ctx.font = `700 26px ${t.body}`
  ctx.fillText('여행 한 장 요약', PAD, PAD)
  ctx.fillStyle = t.ink
  ctx.font = `700 64px ${t.head}`
  ctx.fillText(fit(ctx, data.title, inner), PAD, PAD + 44)
  ctx.fillStyle = t.ink2
  ctx.font = `400 30px ${t.body}`
  const sub = [data.period, data.destination].filter(Boolean).join(' · ')
  ctx.fillText(fit(ctx, sub, inner), PAD, PAD + 128)

  // 대표 사진 (1~3장, 장수에 맞춰 칸을 나눔)
  const photoTop = 250
  const photoH = 300
  const gap = 20
  const photos = data.photos.length > 0 ? data.photos : [null]
  const cellW = (inner - gap * (photos.length - 1)) / photos.length
  photos.forEach((img, i) =>
    drawPhoto(ctx, t, img, PAD + i * (cellW + gap), photoTop, cellW, photoH),
  )
  if (data.photos.length === 0) {
    ctx.fillStyle = t.ink2
    ctx.font = `400 28px ${t.body}`
    ctx.textAlign = 'center'
    ctx.fillText('사진이 아직 없어요', CARD_W / 2, photoTop + photoH / 2 - 14)
    ctx.textAlign = 'left'
  }

  // 동선 지도 (왼쪽)와 숫자 (오른쪽)
  const boxTop = photoTop + photoH + 40
  const boxH = MAP_H
  const mapW = MAP_W
  drawRoute(ctx, t, data, PAD, boxTop)

  const sx = PAD + mapW + 40
  const sw = CARD_W - PAD - sx
  let y = boxTop + 6
  ctx.fillStyle = t.ink2
  ctx.font = `600 26px ${t.body}`
  ctx.fillText('총 경비', sx, y)
  y += 40
  ctx.fillStyle = t.ink
  ctx.font = `700 52px ${t.body}`
  ctx.fillText(fit(ctx, data.total, sw), sx, y)
  y += 66
  ctx.fillStyle = t.ink2
  ctx.font = `400 24px ${t.body}`
  ctx.fillText(
    data.expenseCount > 0 ? `지출 ${data.expenseCount}건 · 원화 환산` : '적은 지출이 없어요',
    sx,
    y,
  )

  y += 70
  ctx.strokeStyle = t.line
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(sx, y)
  ctx.lineTo(sx + sw, y)
  ctx.stroke()
  y += 30

  ctx.fillStyle = t.ink2
  ctx.font = `600 26px ${t.body}`
  ctx.fillText('날씨', sx, y)
  y += 48
  if (data.weathers.length === 0) {
    ctx.font = `400 24px ${t.body}`
    ctx.fillText('찍은 날씨 도장이 없어요', sx, y)
  } else
    for (const w of data.weathers.slice(0, 4)) {
      drawIcon(ctx, ICON_PATHS[w.code], sx, y - 4, 40, t.accent)
      ctx.fillStyle = t.ink
      ctx.font = `500 30px ${t.body}`
      ctx.fillText(`${w.name} ${w.n}일`, sx + 56, y + 2)
      y += 56
    }

  // 맨 아래: 기록한 날·장소 수
  ctx.fillStyle = t.ink2
  ctx.font = `400 26px ${t.body}`
  ctx.fillText(`${data.dayCount}일의 기록 · 장소 ${data.placeCount}곳`, sx, boxTop + boxH - 34)

  // 바닥글
  ctx.fillStyle = t.gold
  ctx.fillRect(PAD, CARD_H - 92, 40, 4)
  ctx.fillStyle = t.ink2
  ctx.font = `400 24px ${t.body}`
  ctx.fillText('여행 수첩', PAD + 56, CARD_H - 104)
}
