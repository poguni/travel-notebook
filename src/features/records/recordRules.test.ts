import { describe, expect, it } from 'vitest'
import {
  FILL_COLORS,
  compareVisitsDesc,
  fillColorOf,
  isFillColor,
  dateError,
  dateFromIso,
  fillOpacity,
  orderRegions,
  progressText,
  regionSummary,
  stampJitter,
  stampYear,
  stickerOf,
  visitDateText,
  visitsByRegion,
  type Visit,
} from './recordRules'

let n = 0
function visit(over: Partial<Visit>): Visit {
  n++
  return {
    id: `v${n}`,
    user_id: 'u',
    atlas: 'seoul',
    region_code: '11110',
    year: 2020,
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    created_at: `2026-12-15T00:00:${String(n).padStart(2, '0')}Z`,
    updated_at: '2026-12-15T00:00:00Z',
    ...over,
  }
}

describe('방문 날짜', () => {
  it('적은 만큼만 보여 준다', () => {
    expect(visitDateText({ year: 2019, month: null, day: null })).toBe('2019년')
    expect(visitDateText({ year: 2019, month: 5, day: null })).toBe('2019년 5월')
    expect(visitDateText({ year: 2019, month: 5, day: 3 })).toBe('2019년 5월 3일')
  })

  it('연도는 꼭, 일은 월이 있을 때만, 실제 있는 날만 받는다', () => {
    expect(dateError({ year: null, month: null, day: null })).toBe('연도를 적어 주세요.')
    expect(dateError({ year: 1899, month: null, day: null })).toMatch('1900년부터')
    expect(dateError({ year: 2019, month: null, day: 3 })).toBe('일을 적으려면 월도 골라 주세요.')
    expect(dateError({ year: 2023, month: 2, day: 29 })).toBe('2023년 2월에는 29일이 없어요.')
    expect(dateError({ year: 2024, month: 2, day: 29 })).toBeNull()
    expect(dateError({ year: 2019, month: null, day: null })).toBeNull()
  })

  it('여행 시작일을 연·월·일로 나눈다', () => {
    expect(dateFromIso('2025-10-14')).toEqual({ year: 2025, month: 10, day: 14 })
  })
})

describe('기록 순서', () => {
  it('최근 방문이 앞이고, 월·일이 없으면 그 해의 앞쪽으로 친다', () => {
    const a = visit({ year: 2019 })
    const b = visit({ year: 2019, month: 5 })
    const c = visit({ year: 2021 })
    expect([a, b, c].sort(compareVisitsDesc).map((v) => v.id)).toEqual([c.id, b.id, a.id])
  })

  it('지역마다 최근순으로 묶는다', () => {
    const old = visit({ region_code: '11140', year: 2001 })
    const recent = visit({ region_code: '11140', year: 2024 })
    const other = visit({ region_code: '11110' })
    const map = visitsByRegion([old, other, recent])
    expect(map.get('11140')?.map((v) => v.id)).toEqual([recent.id, old.id])
    expect(map.get('11110')).toHaveLength(1)
  })

  it('지역 목록은 다녀온 곳(최근순) 다음 가나다순이고, 이름으로 거른다', () => {
    const regions = [
      { code: 'A', name: '중구' },
      { code: 'B', name: '강남구' },
      { code: 'C', name: '마포구' },
      { code: 'D', name: '종로구' },
    ]
    const map = visitsByRegion([
      visit({ region_code: 'C', year: 2010 }),
      visit({ region_code: 'D', year: 2024 }),
    ])
    expect(orderRegions(regions, map).map((r) => r.name)).toEqual([
      '종로구',
      '마포구',
      '강남구',
      '중구',
    ])
    expect(orderRegions(regions, map, ' 강 ').map((r) => r.name)).toEqual(['강남구'])
  })
})

describe('표시 방식', () => {
  it('색칠은 많이 다녀올수록 진해진다', () => {
    expect([0, 1, 2, 3, 9].map(fillOpacity)).toEqual([0, 0.45, 0.7, 1, 1])
  })

  it('도장 기울기와 위치는 기록마다 정해진 범위 안에서 늘 같다', () => {
    for (const id of ['a', 'b', '00000000-0000-4000-8000-000000000001']) {
      const j = stampJitter(id)
      expect(j).toEqual(stampJitter(id))
      expect(Math.abs(j.rotate)).toBeLessThanOrEqual(15)
      expect(Math.abs(j.dx)).toBeLessThanOrEqual(4)
      expect(Math.abs(j.dy)).toBeLessThanOrEqual(4)
    }
  })

  it('도장 글자는 연도 두 자리, 스티커가 없으면 비행기', () => {
    expect(stampYear({ year: 2005 })).toBe("'05")
    expect(stickerOf({ sticker: null })).toBe('plane')
    expect(stickerOf({ sticker: 'heart' })).toBe('heart')
  })

  it('진행 표시와 지역 설명', () => {
    expect(progressText('seoul', 7)).toBe('서울 25개 구 중 7곳')
    expect(regionSummary(undefined)).toBe('아직 안 가 봄')
    expect(regionSummary([visit({ year: 2024, month: 5 }), visit({})])).toBe(
      '2번 · 최근 2024년 5월',
    )
  })
})

describe('색칠 색', () => {
  it('테마 색과 무채색이 아닌 16가지 색이 겹치지 않게 들어 있다', () => {
    const colors = FILL_COLORS.filter((c) => c.color)
    expect(colors).toHaveLength(16)
    expect(colors.filter((c) => c.value.endsWith('-pastel'))).toHaveLength(8)
    expect(new Set(colors.map((c) => c.color)).size).toBe(16)
    for (const c of colors) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.color!.slice(i, i + 2), 16))
      // 무채색이면 세 값이 거의 같습니다
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeGreaterThan(40)
    }
  })

  it('테마 색은 테마의 보조 강조색, 모르는 값은 받지 않는다', () => {
    expect(fillColorOf('theme')).toBe('var(--accent-2)')
    expect(fillColorOf('pink-pastel')).toBe('#F5B3CF')
    expect(isFillColor('black')).toBe(false)
    expect(isFillColor('teal')).toBe(true)
  })
})
