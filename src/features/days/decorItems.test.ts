import { describe, expect, it } from 'vitest'
import { STAMPS, STAMP_GROUPS } from '../../components/stamps/catalog'
import {
  DECOR_MAX,
  canAddDecor,
  decorCount,
  nextSlot,
  readItems,
  withItems,
  type DecorItem,
} from './decorItems'

const ticket = { kind: 'flight', from: '인천', to: '간사이' }
const stamp: DecorItem = {
  id: 'a',
  type: 'stamp',
  stamp: 'castle',
  page: 'photo',
  x: 0.2,
  y: 0.3,
  rot: -8,
}
const tape: DecorItem = {
  id: 'b',
  type: 'tape',
  color: 'mint',
  pattern: 'stripe',
  page: 'record',
  x: 0.5,
  y: 0.1,
  rot: 12,
}

describe('스탬프 목록', () => {
  it('20종 이상이고, 이름표(key)가 겹치지 않으며, 분류마다 있다', () => {
    expect(STAMPS.length).toBeGreaterThanOrEqual(20)
    expect(new Set(STAMPS.map((s) => s.key)).size).toBe(STAMPS.length)
    for (const g of STAMP_GROUPS) expect(STAMPS.some((s) => s.group === g)).toBe(true)
  })
})

describe('놓인 꾸미기 읽기·쓰기', () => {
  it('저장된 요소를 꺼내고, 모르는 스탬프·테이프는 건너뛴다', () => {
    expect(readItems({ items: [stamp, tape] })).toEqual([stamp, tape])
    expect(
      readItems({
        items: [
          { ...stamp, stamp: 'ufo' },
          { ...tape, color: 'black' },
        ],
      }),
    ).toEqual([])
    expect(readItems({})).toEqual([])
    expect(readItems(null)).toEqual([])
  })

  it('자리 값이 쪽 밖이면 안으로 맞춘다', () => {
    expect(readItems({ items: [{ ...stamp, x: 1.7, y: -2 }] })[0]).toMatchObject({ x: 1, y: 0 })
  })

  it('요소를 바꿔도 티켓은 그대로', () => {
    expect(withItems({ ticket, items: [stamp] }, [tape])).toEqual({ ticket, items: [tape] })
  })
})

describe('쪽당 꾸미기 개수 (티켓 포함 5개)', () => {
  it('티켓도 하나로 센다', () => {
    expect(decorCount({ ticket, items: [stamp, tape] })).toBe(3)
    const four = Array.from({ length: 4 }, (_, i) => ({ ...stamp, id: String(i) }))
    expect(canAddDecor({ items: four })).toBe(true)
    expect(canAddDecor({ ticket, items: four })).toBe(false)
    expect(DECOR_MAX).toBe(5)
  })
})

describe('새 요소 자리', () => {
  it('비어 있는 자리부터 쓴다', () => {
    const first = nextSlot([])
    const second = nextSlot([{ ...stamp, ...first }])
    expect(second).not.toEqual(first)
  })
})
