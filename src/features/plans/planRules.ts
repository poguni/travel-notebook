import type { Tables } from '../../lib/database.types'
import type { Place } from '../places/placeRules'

export type Plan = Tables<'tn_plans'>

export const TITLE_MAX = 100
export const MEMO_MAX = 500

/** 입력 칸 그대로의 값. place는 장소 id, 연결하지 않으면 빈 글자 */
export interface PlanForm {
  date: string
  time: string
  title: string
  place: string
  memo: string
}

export function emptyPlan(date: string): PlanForm {
  return { date, time: '', title: '', place: '', memo: '' }
}

export function toForm(p: Plan): PlanForm {
  return {
    date: p.date,
    time: p.time ? p.time.slice(0, 5) : '',
    title: p.title,
    place: p.place_id ?? '',
    memo: p.memo ?? '',
  }
}

export function planProblem(v: PlanForm): string | null {
  const title = v.title.trim()
  if (!title) return '일정 제목을 적어 주세요.'
  if (title.length > TITLE_MAX) return `일정 제목은 ${TITLE_MAX}자까지 적을 수 있어요.`
  if (v.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) return '시간을 다시 골라 주세요.'
  if (v.memo.trim().length > MEMO_MAX) return `메모는 ${MEMO_MAX}자까지 적을 수 있어요.`
  return null
}

export function formToPlan(v: PlanForm) {
  return {
    date: v.date,
    time: v.time || null,
    title: v.title.trim(),
    place_id: v.place || null,
    memo: v.memo.trim() || null,
  }
}

/** 날짜순, 같은 날은 시간순(시간 없는 일정은 그날 맨 뒤), 같으면 먼저 적은 것부터 */
export function sortPlans<T extends Pick<Plan, 'date' | 'time' | 'created_at'>>(list: T[]): T[] {
  const t = (p: T) => p.time ?? '99:99'
  return [...list].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      t(a).localeCompare(t(b)) ||
      a.created_at.localeCompare(b.created_at),
  )
}

/** 여행 날짜마다(일정이 없어도) 묶고, 여행 기간 밖에 남은 일정의 날짜도 덧붙입니다. */
export function groupPlans(plans: Plan[], dates: string[]): { date: string; plans: Plan[] }[] {
  const all = [...new Set([...dates, ...plans.map((p) => p.date)])].sort()
  const sorted = sortPlans(plans)
  return all.map((date) => ({ date, plans: sorted.filter((p) => p.date === date) }))
}

/** 연결한 장소. 장소가 지워졌으면(또는 아직 못 불러왔으면) null */
export function linkedPlace(plan: Pick<Plan, 'place_id'>, places: Place[]): Place | null {
  return plan.place_id ? (places.find((p) => p.id === plan.place_id) ?? null) : null
}

/** 장소 고르기: 날짜별로 묶은 장소 (그날 방문 순서대로) */
export function placeChoices(
  places: Place[],
  days: { id: string; date: string }[],
): { dayId: string; date: string; index: number; places: Place[] }[] {
  return days
    .map((d, index) => ({
      dayId: d.id,
      date: d.date,
      index,
      places: places.filter((p) => p.day_id === d.id).sort((a, b) => a.visit_order - b.visit_order),
    }))
    .filter((g) => g.places.length > 0)
}

/** 장소마다 연결한 일정 (지도 핀 설명에 함께 보여 줍니다) */
export function plansByPlace(plans: Plan[]): Map<string, Plan[]> {
  const map = new Map<string, Plan[]>()
  for (const p of sortPlans(plans)) {
    if (!p.place_id) continue
    map.set(p.place_id, [...(map.get(p.place_id) ?? []), p])
  }
  return map
}

/** 진행률: 끝낸 일정 / 전체 */
export function doneCount(plans: Pick<Plan, 'done'>[]): { done: number; total: number } {
  return { done: plans.filter((p) => p.done).length, total: plans.length }
}
