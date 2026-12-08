import type { Tables } from '../../lib/database.types'

export type Place = Tables<'tn_places'>

export const NAME_MAX = 100
export const MEMO_MAX = 500

/** 장소 입력 양식의 값 (시각은 "HH:MM", 비면 '') */
export interface PlaceForm {
  name: string
  time: string
  memo: string
}

export function emptyPlace(): PlaceForm {
  return { name: '', time: '', memo: '' }
}

export function toForm(place: Place): PlaceForm {
  return { name: place.name, time: timeLabel(place.visit_time), memo: place.memo ?? '' }
}

/** 저장하면 안 되는 까닭 (없으면 null) */
export function placeProblem(v: PlaceForm): string | null {
  const name = v.name.trim()
  if (!name) return '장소 이름을 적어 주세요.'
  if (name.length > NAME_MAX) return `장소 이름은 ${NAME_MAX}자까지 쓸 수 있어요.`
  if (v.memo.trim().length > MEMO_MAX) return `메모는 ${MEMO_MAX}자까지 쓸 수 있어요.`
  if (v.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) return '방문 시각을 다시 골라 주세요.'
  return null
}

/** 양식 값을 저장할 열로 */
export function formToPlace(v: PlaceForm) {
  return {
    name: v.name.trim(),
    visit_time: v.time || null,
    memo: v.memo.trim() || null,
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
