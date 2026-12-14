import type { Tables } from '../../lib/database.types'

export type Place = Tables<'tn_places'>

export const NAME_MAX = 100
export const MEMO_MAX = 500

/** 장소 입력 양식의 값 (시각은 "HH:MM", 비면 '') */
export interface PlaceForm {
  name: string
  time: string
  memo: string
  /** 핀 위치 (선택) */
  lat: number | null
  lng: number | null
}

export function emptyPlace(): PlaceForm {
  return { name: '', time: '', memo: '', lat: null, lng: null }
}

export function toForm(place: Place): PlaceForm {
  return {
    name: place.name,
    time: timeLabel(place.visit_time),
    memo: place.memo ?? '',
    lat: place.lat,
    lng: place.lng,
  }
}

/** 저장하면 안 되는 까닭 (없으면 null) */
export function placeProblem(v: PlaceForm): string | null {
  const name = v.name.trim()
  if (!name) return '장소 이름을 적어 주세요.'
  if (name.length > NAME_MAX) return `장소 이름은 ${NAME_MAX}자까지 쓸 수 있어요.`
  if (v.memo.trim().length > MEMO_MAX) return `메모는 ${MEMO_MAX}자까지 쓸 수 있어요.`
  if (v.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) return '방문 시각을 다시 골라 주세요.'
  if ((v.lat === null) !== (v.lng === null) || (v.lat !== null && !validLatLng(v.lat, v.lng!)))
    return '핀 위치를 다시 꽂아 주세요.'
  return null
}

export function validLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
}

/** 좌표를 소수 다섯째 자리(약 1m)까지 */
export function roundCoord(n: number): number {
  return Math.round(n * 1e5) / 1e5
}

/** 지도 경도를 -180~180으로 (지도를 옆으로 여러 바퀴 돌린 뒤 누른 자리) */
export function wrapLng(lng: number): number {
  return ((((lng + 180) % 360) + 360) % 360) - 180
}

/** 양식 값을 저장할 열로 */
export function formToPlace(v: PlaceForm) {
  return {
    name: v.name.trim(),
    visit_time: v.time || null,
    memo: v.memo.trim() || null,
    lat: v.lat,
    lng: v.lng,
  }
}

/** DB의 "08:00:00"을 "08:00"으로 */
export function timeLabel(time: string | null): string {
  return time ? time.slice(0, 5) : ''
}

/** 방문 순서대로 (순서가 같으면 먼저 적은 것부터) */
export function sortPlaces<T extends Pick<Place, 'visit_order' | 'created_at'>>(list: T[]): T[] {
  return [...list].sort(
    (a, b) => a.visit_order - b.visit_order || a.created_at.localeCompare(b.created_at),
  )
}

/** 새 장소의 순서: 그날 마지막 다음 */
export function nextOrder(list: Pick<Place, 'visit_order'>[]): number {
  return list.reduce((max, p) => Math.max(max, p.visit_order + 1), 0)
}

/** 한 칸 앞(-1)·뒤(1)로 옮긴 목록. 옮길 수 없으면 null */
export function movePlace<T extends { id: string }>(
  list: T[],
  id: string,
  dir: -1 | 1,
): T[] | null {
  const i = list.findIndex((p) => p.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return null
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}

/**
 * 여행 지도의 날짜별 색 (흰 숫자가 잘 보이는 진한 색). 9일째부터는 처음 색을 다시 씁니다.
 * 색으로만 구분하지 않도록 핀에는 방문 번호를, 날짜 버튼에는 "DAY n"을 함께 씁니다.
 */
export const DAY_COLORS = [
  '#c0392b',
  '#1f5fa8',
  '#1e7a4f',
  '#a63d80',
  '#8a5a00',
  '#2b7c8c',
  '#6a4c93',
  '#4a4a4a',
] as const

export function dayColor(index: number): string {
  return DAY_COLORS[index % DAY_COLORS.length]
}

export interface MapPin {
  place: Place
  /** 그날 방문 번호 (목록과 같음, 1부터) */
  n: number
  lat: number
  lng: number
}

export interface DayRoute {
  dayId: string
  date: string
  /** 여행 첫날부터 0, 1, 2… (색·DAY 번호) */
  index: number
  color: string
  pins: MapPin[]
}

/** 날짜별로 핀과 방문 순서 선을 묶습니다. 위치가 없는 장소는 번호만 세고 핀은 만들지 않습니다. */
export function dayRoutes(places: Place[], days: { id: string; date: string }[]): DayRoute[] {
  return days.map((d, index) => {
    const list = sortPlaces(places.filter((p) => p.day_id === d.id))
    const pins: MapPin[] = []
    list.forEach((place, i) => {
      if (place.lat !== null && place.lng !== null)
        pins.push({ place, n: i + 1, lat: place.lat, lng: place.lng })
    })
    return { dayId: d.id, date: d.date, index, color: dayColor(index), pins }
  })
}

/** 촬영 위치가 있는 사진 (지도 화면에 사진 표시로 꽂습니다) */
export interface PhotoPin {
  id: string
  date: string
  /** 그날의 DAY 번호 - 1 (색) */
  index: number
  color: string
  lat: number
  lng: number
  thumbPath: string
  caption: string | null
  takenAt: string | null
}

interface LocatedPhoto {
  id: string
  day_id: string
  thumb_path: string
  caption: string | null
  taken_at: string | null
  lat: number | null
  lng: number | null
}

/** 촬영 위치가 있는 사진을 날짜 순서, 그날 안에서는 촬영 시각 순서로 늘어놓습니다. */
export function photoPins(photos: LocatedPhoto[], routes: DayRoute[]): PhotoPin[] {
  const pins: PhotoPin[] = []
  for (const p of photos) {
    const route = routes.find((r) => r.dayId === p.day_id)
    if (!route || p.lat === null || p.lng === null) continue
    pins.push({
      id: p.id,
      date: route.date,
      index: route.index,
      color: route.color,
      lat: p.lat,
      lng: p.lng,
      thumbPath: p.thumb_path,
      caption: p.caption,
      takenAt: p.taken_at,
    })
  }
  return pins.sort((a, b) => a.index - b.index || (a.takenAt ?? '').localeCompare(b.takenAt ?? ''))
}

/** 작은 동선 지도(DESIGN.md 4.8)를 그리는 기준 크기. 상자 비율과 비슷하게 잡습니다 */
export const MINI_W = 300
export const MINI_H = 118
// 핀(지름 26px, 항공 여행 물방울은 돌려서 약 37px)이 상자 밖으로 잘리지 않게
const MINI_PAD = 24

/**
 * 좌표를 작은 지도 상자 안 자리(0~100%)로 바꿉니다.
 * 위도에 따라 경도 간격을 줄여(cos) 모양이 덜 일그러지게 하고, 가운데에 맞춥니다. 한 곳뿐이면 가운데입니다.
 */
export function miniLayout(points: { lat: number; lng: number }[]): { x: number; y: number }[] {
  if (points.length === 0) return []
  const meanLat = points.reduce((s, p) => s + p.lat, 0) / points.length
  const k = Math.cos((meanLat * Math.PI) / 180)
  const xs = points.map((p) => p.lng * k)
  const ys = points.map((p) => -p.lat)
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ]
  const rx = maxX - minX
  const ry = maxY - minY
  const scale = Math.min(
    rx > 0 ? (MINI_W - 2 * MINI_PAD) / rx : Infinity,
    ry > 0 ? (MINI_H - 2 * MINI_PAD) / ry : Infinity,
  )
  const s = Number.isFinite(scale) ? scale : 0
  return points.map((_, i) => ({
    x: ((MINI_W / 2 + (xs[i] - (minX + maxX) / 2) * s) / MINI_W) * 100,
    y: ((MINI_H / 2 + (ys[i] - (minY + maxY) / 2) * s) / MINI_H) * 100,
  }))
}
