import { describe, expect, it } from 'vitest'
import {
  TEMPLATES,
  groupByCategory,
  importRows,
  itemsToImport,
  labelProblem,
  moveItem,
  nextPosition,
  progress,
  type ChecklistItem,
} from './checklistRules'

let n = 0
function item(over: Partial<ChecklistItem> = {}): ChecklistItem {
  n += 1
  return {
    id: `i${n}`,
    user_id: 'u',
    trip_id: 't',
    label: `항목 ${n}`,
    category: 'etc',
    checked: false,
    position: 0,
    created_at: `2026-10-01T00:00:${String(n).padStart(2, '0')}Z`,
    updated_at: '2026-10-01T00:00:00Z',
    ...over,
  }
}

describe('labelProblem', () => {
  it('빈 이름과 너무 긴 이름을 알려 줍니다', () => {
    expect(labelProblem('  ')).toContain('이름을 적어')
    expect(labelProblem('ㄱ'.repeat(101))).toContain('100자')
    expect(labelProblem('여권')).toBeNull()
  })
})

describe('groupByCategory / progress', () => {
  it('분류 순서대로 묶고, 빈 분류는 빼고, 안에서는 순서 번호대로', () => {
    const list = [
      item({ id: 'b', category: 'etc', position: 1 }),
      item({ id: 'a', category: 'etc', position: 0 }),
      item({ id: 'p', category: 'documents', position: 0 }),
      item({ id: 'x', category: '이상한 값', position: 5 }),
    ]
    expect(groupByCategory(list).map((g) => [g.code, g.items.map((i) => i.id)])).toEqual([
      ['documents', ['p']],
      ['etc', ['a', 'b', 'x']],
    ])
  })
  it('진행률은 챙긴 것 / 전체', () => {
    expect(progress([item({ checked: true }), item(), item()])).toEqual({ done: 1, total: 3 })
    expect(progress([])).toEqual({ done: 0, total: 0 })
  })
})

describe('nextPosition / moveItem', () => {
  const list = [
    item({ id: 'a', category: 'clothes', position: 0 }),
    item({ id: 'b', category: 'clothes', position: 1 }),
    item({ id: 'c', category: 'clothes', position: 2 }),
    item({ id: 'z', category: 'medicine', position: 7 }),
  ]
  it('그 분류의 맨 뒤 번호', () => {
    expect(nextPosition(list, 'clothes')).toBe(3)
    expect(nextPosition(list, 'medicine')).toBe(8)
    expect(nextPosition(list, 'documents')).toBe(0)
  })
  it('같은 분류 안에서만 옮깁니다', () => {
    expect(moveItem(list, 'b', -1)?.map((i) => i.id)).toEqual(['b', 'a', 'c'])
    expect(moveItem(list, 'b', 1)?.map((i) => i.id)).toEqual(['a', 'c', 'b'])
    expect(moveItem(list, 'a', -1)).toBeNull()
    expect(moveItem(list, 'z', 1)).toBeNull()
  })
})

describe('importRows', () => {
  it('템플릿을 빈 목록에 불러오면 모두 안 챙김이라 진행률이 0/N', () => {
    const rows = importRows([], TEMPLATES.overseas.rows)
    expect(rows).toHaveLength(TEMPLATES.overseas.rows.length)
    expect(progress(rows)).toEqual({ done: 0, total: TEMPLATES.overseas.rows.length })
    // 분류마다 0부터 번호를 매깁니다
    expect(rows.filter((r) => r.category === 'documents').map((r) => r.position)).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ])
  })

  it('이미 있는 이름(같은 분류, 띄어쓰기·대소문자 무시)은 건너뛰고 분류 맨 뒤에 붙입니다', () => {
    const existing = [
      item({ category: 'documents', label: '여권', position: 4, checked: true }),
      item({ category: 'electronics', label: '유심 · eSIM', position: 0 }),
    ]
    const rows = importRows(existing, [
      { category: 'documents', label: ' 여권 ' },
      { category: 'documents', label: '전자 항공권' },
      { category: 'electronics', label: '유심 ·  ESIM' },
      { category: 'etc', label: '여권' },
      { category: 'etc', label: '' },
      { category: 'etc', label: '우산' },
      { category: 'etc', label: '우산' },
    ])
    expect(rows).toEqual([
      { label: '전자 항공권', category: 'documents', checked: false, position: 5 },
      { label: '여권', category: 'etc', checked: false, position: 0 },
      { label: '우산', category: 'etc', checked: false, position: 1 },
    ])
  })
})

describe('itemsToImport', () => {
  it('다른 여행의 항목을 분류 순서 → 그 여행의 순서대로', () => {
    const rows = itemsToImport([
      item({ category: 'etc', label: '우산', position: 1, checked: true }),
      item({ category: 'etc', label: '모자', position: 0 }),
      item({ category: 'documents', label: '여권', position: 0 }),
    ])
    expect(rows).toEqual([
      { category: 'documents', label: '여권' },
      { category: 'etc', label: '모자' },
      { category: 'etc', label: '우산' },
    ])
  })
})
