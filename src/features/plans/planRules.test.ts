import { describe, expect, it } from 'vitest'
import type { Place } from '../places/placeRules'
import {
  doneCount,
  formToPlan,
  groupPlans,
  linkedPlace,
  placeChoices,
  planProblem,
  plansByPlace,
  sortPlans,
  toForm,
  type Plan,
  type PlanForm,
} from './planRules'

let n = 0
function plan(over: Partial<Plan> = {}): Plan {
  n += 1
  return {
    id: `p${n}`,
    user_id: 'u',
    trip_id: 't',
    date: '2026-10-15',
    time: null,
    title: `일정 ${n}`,
    place_id: null,
    memo: null,
    done: false,
    created_at: `2026-10-01T00:00:${String(n).padStart(2, '0')}Z`,
    updated_at: '2026-10-01T00:00:00Z',
    ...over,
  }
}

const place = (over: Partial<Place>): Place =>
  ({ id: 'x', day_id: 'd1', name: '장소', visit_order: 0, ...over }) as Place

const form = (over: Partial<PlanForm> = {}): PlanForm => ({
  date: '2026-10-15',
  time: '',
  title: '오사카성',
  place: '',
  memo: '',
  ...over,
})

describe('planProblem', () => {
  it('제목·시간·메모를 검사합니다', () => {
    expect(planProblem(form({ title: ' ' }))).toContain('제목을 적어')
    expect(planProblem(form({ title: 'ㄱ'.repeat(101) }))).toContain('100자')
    expect(planProblem(form({ time: '25:00' }))).toContain('시간')
    expect(planProblem(form({ memo: 'ㄱ'.repeat(501) }))).toContain('500자')
    expect(planProblem(form({ time: '09:30' }))).toBeNull()
  })
})

describe('formToPlan / toForm', () => {
  it('빈 칸은 null로', () => {
    expect(formToPlan(form({ title: ' 오사카성 ', memo: '  ' }))).toEqual({
      date: '2026-10-15',
      time: null,
      title: '오사카성',
      place_id: null,
      memo: null,
    })
    expect(formToPlan(form({ time: '10:00', place: 'pl1' }))).toMatchObject({
      time: '10:00',
      place_id: 'pl1',
    })
  })
  it('DB의 시간(초 포함)을 HH:MM으로', () => {
    expect(toForm(plan({ time: '10:30:00', place_id: 'a', memo: 'm' }))).toMatchObject({
      time: '10:30',
      place: 'a',
      memo: 'm',
    })
  })
})

describe('sortPlans / groupPlans', () => {
  it('날짜 → 시간(없으면 맨 뒤) → 적은 순서', () => {
    const list = [
      plan({ id: 'none', time: null }),
      plan({ id: 'late', time: '18:00:00' }),
      plan({ id: 'early', time: '09:00:00' }),
      plan({ id: 'prev', date: '2026-10-14', time: '23:00:00' }),
    ]
    expect(sortPlans(list).map((p) => p.id)).toEqual(['prev', 'early', 'late', 'none'])
  })
  it('일정이 없는 여행 날짜와 기간 밖 날짜도 묶습니다', () => {
    const groups = groupPlans(
      [plan({ id: 'a', date: '2026-10-15' }), plan({ id: 'out', date: '2026-10-20' })],
      ['2026-10-14', '2026-10-15'],
    )
    expect(groups.map((g) => [g.date, g.plans.map((p) => p.id)])).toEqual([
      ['2026-10-14', []],
      ['2026-10-15', ['a']],
      ['2026-10-20', ['out']],
    ])
  })
})

describe('장소 연결', () => {
  const places = [
    place({ id: 'a', day_id: 'd2', name: '오사카성', visit_order: 1 }),
    place({ id: 'b', day_id: 'd2', name: '도톤보리', visit_order: 0 }),
    place({ id: 'c', day_id: 'd1', name: '공항', visit_order: 0 }),
  ]
  it('지워진 장소는 연결이 없는 것으로', () => {
    expect(linkedPlace(plan({ place_id: 'a' }), places)?.name).toBe('오사카성')
    expect(linkedPlace(plan({ place_id: 'gone' }), places)).toBeNull()
    expect(linkedPlace(plan(), places)).toBeNull()
  })
  it('장소 고르기는 날짜별, 방문 순서대로 (장소 없는 날은 빼고)', () => {
    const days = [
      { id: 'd1', date: '2026-10-14' },
      { id: 'd2', date: '2026-10-15' },
      { id: 'd3', date: '2026-10-16' },
    ]
    expect(placeChoices(places, days).map((g) => [g.index, g.places.map((p) => p.id)])).toEqual([
      [0, ['c']],
      [1, ['b', 'a']],
    ])
  })
  it('장소마다 연결한 일정을 시간순으로', () => {
    const map = plansByPlace([
      plan({ id: '2', place_id: 'a', time: '15:00:00' }),
      plan({ id: '1', place_id: 'a', time: '10:00:00' }),
      plan({ id: '3' }),
    ])
    expect(map.get('a')?.map((p) => p.id)).toEqual(['1', '2'])
    expect(map.size).toBe(1)
  })
})

describe('doneCount', () => {
  it('끝낸 일정 / 전체', () => {
    expect(doneCount([plan({ done: true }), plan()])).toEqual({ done: 1, total: 2 })
  })
})
