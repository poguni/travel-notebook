import { describe, expect, it } from 'vitest'
import { STAMPS, STAMP_GROUPS } from '../../components/stamps/catalog'
import {
  DECOR_MAX,
  canAddDecor,
  decorCount,
  clampRatio,
  nextSlot,
  normalizeRot,
  nudge,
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

  it('위에서부터의 거리(top)는 있을 때만 읽고, 음수는 0으로', () => {
    expect(readItems({ items: [stamp] })[0]).not.toHaveProperty('top')
    expect(readItems({ items: [{ ...stamp, top: 0.8 }] })[0].top).toBe(0.8)
    expect(readItems({ items: [{ ...stamp, top: -1 }] })[0].top).toBe(0)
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

describe('옮기기·돌리기', () => {
  it('기록 쪽 자리도 따로 고른다', () => {
    expect(nextSlot([], 'record').page).toBe('record')
    expect(nextSlot([stamp], 'record')).toEqual(nextSlot([], 'record'))
  })

  it('화살표는 1%(Shift 5%), [ ]는 5도(Shift 15도)', () => {
    const at = { x: 0.5, top: 0.5, rot: 0 }
    expect(nudge(at, 'ArrowLeft', false)).toEqual({ x: 0.49 })
    expect(nudge(at, 'ArrowDown', true)).toEqual({ top: 0.55 })
    expect(nudge(at, ']', false)).toEqual({ rot: 5 })
    expect(nudge(at, '[', true)).toEqual({ rot: -15 })
    expect(nudge(at, 'Enter', false)).toBeNull()
  })

  it('쪽 끝에서는 더 나가지 않고, 기울기는 -180~180도', () => {
    expect(nudge({ x: 0.995, top: 0, rot: 0 }, 'ArrowRight', false)).toEqual({ x: 1 })
    expect(nudge({ x: 0, top: 0.004, rot: 0 }, 'ArrowUp', false)).toEqual({ top: 0 })
    expect(normalizeRot(190)).toBe(-170)
    expect(normalizeRot(-185)).toBe(175)
    expect(clampRatio(0.98, 0.1)).toBe(0.9)
    expect(clampRatio(0.02, 0.1)).toBe(0.1)
  })
})
