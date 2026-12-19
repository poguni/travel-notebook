import { ICON_PATHS } from '../../components/icons/iconPaths'
import type { Weather } from '../days/dayRules'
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

function drawRoute(
  ctx: CanvasRenderingContext2D,
  t: Theme,
  data: CardData,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.fillStyle = t.paperAlt
  roundRect(ctx, x, y, w, h, 16)
  ctx.fill()
  ctx.strokeStyle = t.line
  ctx.lineWidth = 2
  ctx.stroke()
  // 모눈 (지도 느낌)
  ctx.save()
  roundRect(ctx, x, y, w, h, 16)
  ctx.clip()
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 1
  for (let gx = x + 40; gx < x + w; gx += 40) {
    ctx.beginPath()
    ctx.moveTo(gx, y)
    ctx.lineTo(gx, y + h)
    ctx.stroke()
  }
  for (let gy = y + 40; gy < y + h; gy += 40) {
    ctx.beginPath()
    ctx.moveTo(x, gy)
    ctx.lineTo(x + w, gy)
    ctx.stroke()
  }
  ctx.restore()

  ctx.fillStyle = t.ink2
  ctx.font = `600 26px ${t.body}`
  ctx.textBaseline = 'top'
  ctx.fillText('여행 동선', x + 24, y + 22)

  const top = y + 64
  const pts = fitRoute(data.route, w, h - 64, 44).map((p) => ({ x: x + p.x, y: top + p.y }))
  if (pts.length === 0) {
    ctx.fillStyle = t.ink2
    ctx.font = `400 26px ${t.body}`
    ctx.textAlign = 'center'
    ctx.fillText('위치를 적은 장소가 없어요', x + w / 2, y + h / 2)
    ctx.textAlign = 'left'
    return
  }
  if (pts.length > 1) {
    ctx.strokeStyle = t.accent
    ctx.lineWidth = 5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.setLineDash([2, 14])
    ctx.beginPath()
    pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
    ctx.stroke()
    ctx.setLineDash([])
  }
  pts.forEach((p, i) => {
    const end = i === 0 || i === pts.length - 1
    ctx.beginPath()
    ctx.arc(p.x, p.y, end ? 13 : 8, 0, Math.PI * 2)
    ctx.fillStyle = i === pts.length - 1 ? t.accent : end ? t.ink : t.paper
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = i === pts.length - 1 ? t.accent : t.ink
    ctx.stroke()
  })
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
  const boxH = 560
  const mapW = 560
  drawRoute(ctx, t, data, PAD, boxTop, mapW, boxH)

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
