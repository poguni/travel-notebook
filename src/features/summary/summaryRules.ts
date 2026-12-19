// 여행 한 장 요약 카드의 계산 (그리기는 drawCard.ts)

import { WEATHERS, type Weather } from '../days/dayRules'

export const MAX_PHOTOS = 3

interface PhotoLike {
  id: string
}

/**
 * 처음 고를 대표 사진: 사진이 있는 날마다 첫 사진을 모아, 여행 처음·가운데·끝에서 고르게 3장.
 * 사진 있는 날이 3일보다 적으면 남은 사진으로 채웁니다.
 */
export function defaultPhotos<T extends PhotoLike>(days: T[][]): string[] {
  const firsts = days.filter((d) => d.length > 0).map((d) => d[0])
  const picked: string[] = []
  if (firsts.length <= MAX_PHOTOS) picked.push(...firsts.map((p) => p.id))
  else
    for (let i = 0; i < MAX_PHOTOS; i++)
      picked.push(firsts[Math.round((i * (firsts.length - 1)) / (MAX_PHOTOS - 1))].id)
  for (const p of days.flat()) {
    if (picked.length >= MAX_PHOTOS) break
    if (!picked.includes(p.id)) picked.push(p.id)
  }
  return picked
}

/** 대표 사진 고르기: 이미 고른 것은 빼고, 3장이 다 찼으면 더 고르지 않습니다 */
export function togglePhoto(selected: string[], id: string): string[] {
  if (selected.includes(id)) return selected.filter((x) => x !== id)
  return selected.length >= MAX_PHOTOS ? selected : [...selected, id]
}

/** 날씨 도장을 많이 찍은 순서로 (같으면 정해진 순서) */
export function weatherCounts(
  weathers: (string | null)[],
): { code: Weather; name: string; n: number }[] {
  return WEATHERS.map(([code, name]) => ({
    code,
    name,
    n: weathers.filter((w) => w === code).length,
  }))
    .filter((w) => w.n > 0)
    .sort((a, b) => b.n - a.n)
}

/**
 * 여행 전체 동선의 점을 상자(w × h, 둘레 pad) 안에 맞춥니다.
 * 위도에 따라 경도 간격을 줄여 모양이 실제와 비슷하게 하고, 점이 하나뿐이면 가운데에 둡니다.
 */
export function fitRoute(
  points: { lat: number; lng: number }[],
  w: number,
  h: number,
  pad: number,
): { x: number; y: number }[] {
  if (points.length === 0) return []
  const meanLat = points.reduce((s, p) => s + p.lat, 0) / points.length
  const k = Math.cos((meanLat * Math.PI) / 180)
  const xs = points.map((p) => p.lng * k)
  const ys = points.map((p) => -p.lat)
  const minX = Math.min(...xs)
  const maxX = Math.max(...xs)
  const minY = Math.min(...ys)
  const maxY = Math.max(...ys)
  const sx = maxX > minX ? (w - 2 * pad) / (maxX - minX) : Infinity
  const sy = maxY > minY ? (h - 2 * pad) / (maxY - minY) : Infinity
  const s = Number.isFinite(Math.min(sx, sy)) ? Math.min(sx, sy) : 0
  return points.map((_, i) => ({
    x: w / 2 + (xs[i] - (minX + maxX) / 2) * s,
    y: h / 2 + (ys[i] - (minY + maxY) / 2) * s,
  }))
}

/** 내려받을 파일 이름 (파일 이름에 쓸 수 없는 글자는 뺌) */
export function cardFileName(title: string): string {
  const safe = title.replace(/[\\/:*?"<>|]/g, '').trim() || '여행'
  return `${safe} - 한 장 요약.png`
}
