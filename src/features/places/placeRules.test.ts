import { describe, expect, it } from 'vitest'
import {
  formToPlace,
  movePlace,
  nextOrder,
  placeProblem,
  sortPlaces,
  timeLabel,
} from './placeRules'

describe('placeProblem', () => {
  it('이름은 꼭 적어야 합니다', () => {
    expect(placeProblem({ name: '  ', time: '', memo: '' })).toMatch(/이름/)
    expect(placeProblem({ name: '오사카성', time: '', memo: '' })).toBeNull()
  })
  it('이름 100자, 메모 500자까지', () => {
    expect(placeProblem({ name: '가'.repeat(101), time: '', memo: '' })).toMatch(/100자/)
    expect(placeProblem({ name: '성', time: '', memo: '가'.repeat(501) })).toMatch(/500자/)
  })
  it('시각은 HH:MM', () => {
    expect(placeProblem({ name: '성', time: '25:00', memo: '' })).toMatch(/시각/)
    expect(placeProblem({ name: '성', time: '09:30', memo: '' })).toBeNull()
  })
})

describe('formToPlace', () => {
  it('앞뒤 공백을 지우고 빈 칸은 null로', () => {
    expect(formToPlace({ name: ' 구로몬 시장 ', time: '', memo: ' ' })).toEqual({
      name: '구로몬 시장',
      visit_time: null,
      memo: null,
    })
  })
})

describe('timeLabel', () => {
  it('초를 뺍니다', () => {
    expect(timeLabel('08:05:00')).toBe('08:05')
    expect(timeLabel(null)).toBe('')
  })
})

const a = { id: 'a', visit_order: 0, created_at: '2026-10-14T01:00:00Z' }
const b = { id: 'b', visit_order: 1, created_at: '2026-10-14T00:00:00Z' }
const c = { id: 'c', visit_order: 1, created_at: '2026-10-14T02:00:00Z' }

describe('sortPlaces·nextOrder', () => {
  it('순서, 같으면 먼저 적은 것', () => {
    expect(sortPlaces([c, b, a]).map((p) => p.id)).toEqual(['a', 'b', 'c'])
  })
  it('마지막 다음 번호', () => {
    expect(nextOrder([])).toBe(0)
    expect(nextOrder([a, c])).toBe(2)
  })
})

describe('movePlace', () => {
  it('앞·뒤로 한 칸 옮기고, 끝에서는 null', () => {
    expect(movePlace([a, b, c], 'b', -1)?.map((p) => p.id)).toEqual(['b', 'a', 'c'])
    expect(movePlace([a, b, c], 'b', 1)?.map((p) => p.id)).toEqual(['a', 'c', 'b'])
    expect(movePlace([a, b, c], 'a', -1)).toBeNull()
    expect(movePlace([a, b, c], 'c', 1)).toBeNull()
  })
})
