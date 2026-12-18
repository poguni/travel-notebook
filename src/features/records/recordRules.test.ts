import { describe, expect, it } from 'vitest'
import {
  FILL_COLORS,
  atlasVisits,
  compareVisitsDesc,
  importCandidates,
  linkedAtlas,
  japanPrefOf,
  visitedCount,
  visitedCounts,
  fillColorOf,
  isFillColor,
  dateError,
  dateFromIso,
  fillOpacity,
  orderRegions,
  parseYear,
  regionFill,
  progressText,
  regionSummary,
  stampJitter,
  stampYear,
  stickerOf,
  tripAtlas,
  visitDateText,
  visitsByRegion,
  visitYears,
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
    fill_color: null,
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

describe('여행 표지에서 기록 지도로', () => {
  it('나라 기록이 있으면 세계, 시·군이 있으면 우리나라, 서울 구만 있으면 서울 지도를 연다', () => {
    expect(tripAtlas([{ atlas: 'seoul' }, { atlas: 'world' }, { atlas: 'korea' }])).toBe('world')
    expect(tripAtlas([{ atlas: 'seoul' }, { atlas: 'korea' }])).toBe('korea')
    expect(tripAtlas([{ atlas: 'seoul' }])).toBe('seoul')
  })
})

describe('연도별 보기', () => {
  const seoulA = visit({ atlas: 'seoul', region_code: '11680', year: 2019 })
  const seoulB = visit({ atlas: 'seoul', region_code: '11440', year: 2023 })
  const seoulC = visit({ atlas: 'seoul', region_code: '11680', year: 2023 })
  const busan = visit({ atlas: 'korea', region_code: '26', year: 2021 })
  const osaka = visit({ atlas: 'world', region_code: 'JP', year: 2024 })
  const all = [seoulB, osaka, seoulA, busan, seoulC]

  it('지도마다 보일 기록이 있는 해를 오래된 해부터 겹치지 않게 늘어놓는다 (올려 세기 포함)', () => {
    expect(visitYears('seoul', all)).toEqual([2019, 2023])
    expect(visitYears('korea', all)).toEqual([2019, 2021, 2023])
    expect(visitYears('world', all)).toEqual([2019, 2021, 2023, 2024])
    expect(visitYears('seoul', [])).toEqual([])
  })

  it('주소의 연도는 기록할 수 있는 네 자리 연도만 받는다', () => {
    expect(parseYear('2023')).toBe(2023)
    expect(parseYear(null)).toBeNull()
    expect(parseYear('')).toBeNull()
    expect(parseYear('23')).toBeNull()
    expect(parseYear('2023a')).toBeNull()
    expect(parseYear('1899')).toBeNull()
    expect(parseYear('2101')).toBeNull()
  })

  it('고른 해가 있으면 진행 표시 앞에 붙인다', () => {
    expect(progressText('seoul', 2, 2023)).toBe('2023년 · 서울 25개 구 중 2곳')
    expect(progressText('seoul', 2, null)).toBe('서울 25개 구 중 2곳')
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

describe('우리나라 지도 올려 세기', () => {
  const seoulA = visit({ atlas: 'seoul', region_code: '11680', year: 2019 })
  const seoulB = visit({ atlas: 'seoul', region_code: '11440', year: 2023 })
  const busan = visit({ atlas: 'korea', region_code: '26', year: 2021 })

  it("서울 구 기록을 우리나라 지도의 '서울'에 모아 보여 준다", () => {
    const korea = atlasVisits('korea', [seoulA, busan, seoulB])
    expect(korea.get('11')).toEqual([seoulB, seoulA])
    expect(korea.get('26')).toEqual([busan])
    expect(korea.size).toBe(2)
    expect(progressText('korea', korea.size)).toBe('우리나라 161개 시·군 중 2곳')
  })

  it('서울 지도에는 서울 기록만 보인다', () => {
    const seoul = atlasVisits('seoul', [seoulA, busan])
    expect([...seoul.keys()]).toEqual(['11680'])
    expect(atlasVisits('korea', [busan]).has('11')).toBe(false)
  })

  it("세계 지도의 '대한민국'에는 우리나라·서울 기록을 모두 모은다", () => {
    const osaka = visit({ atlas: 'world', region_code: 'JP', year: 2024 })
    const worldMap = atlasVisits('world', [seoulA, busan, osaka, seoulB])
    expect(worldMap.get('KR')).toEqual([seoulB, busan, seoulA])
    expect(worldMap.get('JP')).toEqual([osaka])
    expect(progressText('world', worldMap.size)).toBe('세계 234개 나라·지역 중 2곳')
    expect(linkedAtlas('world', 'KR')).toBe('korea')
    expect(linkedAtlas('world', 'JP')).toBe('japan')
    expect(linkedAtlas('world', 'FR')).toBeNull()
  })

  it("우리나라 지도의 '서울'만 서울 지도로 넘어간다", () => {
    expect(linkedAtlas('korea', '11')).toBe('seoul')
    expect(linkedAtlas('korea', '26')).toBeNull()
    expect(linkedAtlas('seoul', '11110')).toBeNull()
  })
})

describe('지도마다 다녀온 수 (통계)', () => {
  it('같은 곳을 여러 번 가도 한 곳으로 세고, 아래 지도 기록을 위 지도에 올려 센다', () => {
    const v = (atlas: string, region_code: string, year = 2024) =>
      visit({ atlas, region_code, year })
    expect(
      visitedCounts([
        v('seoul', '11680'),
        v('seoul', '11680', 2025),
        v('seoul', '11440'),
        v('korea', '26'),
        v('world', 'JP'),
        v('world', 'FR'),
      ]),
    ).toEqual({ seoul: 2, korea: 2, japan: 0, world: 3 }) // 우리나라: 서울·부산, 세계: 일본·프랑스·대한민국
    expect(visitedCounts([])).toEqual({ seoul: 0, korea: 0, japan: 0, world: 0 })
  })
})

describe('일본 지도', () => {
  const v = (atlas: string, region_code: string, year = 2026) => visit({ atlas, region_code, year })
  const osaka = v('japan', '27100') // 오사카(시)
  const osakaFu = v('japan', '27') // 오사카부
  const kyoto = v('japan', '26100', 2025)
  const tokyo = v('japan', '13100')
  const oldJp = v('world', 'JP', 2019) // 일본 지도가 생기기 전 세계 지도에 남긴 기록

  it('도시나 현에 기록하면 그 현을 한 곳으로 센다', () => {
    const map = atlasVisits('japan', [osaka, osakaFu, kyoto, tokyo])
    expect(map.size).toBe(4)
    expect(visitedCount('japan', map)).toBe(3) // 오사카부·교토부·도쿄도
    expect(japanPrefOf('27100')).toBe('27')
    expect(japanPrefOf('27')).toBe('27')
    expect(progressText('japan', 3)).toBe('일본 47개 도도부현 중 3곳')
  })

  it("세계 지도의 '일본'에 일본 지도의 기록과 예전에 세계 지도에 남긴 기록을 함께 모은다", () => {
    const world = atlasVisits('world', [osaka, kyoto, oldJp, v('world', 'FR')])
    expect(world.get('JP')).toEqual([osaka, kyoto, oldJp])
    expect(visitedCounts([osaka, kyoto, tokyo])).toMatchObject({ japan: 3, world: 1 })
    expect(atlasVisits('world', [oldJp]).get('JP')).toEqual([oldJp])
  })

  it('일본 기록만 있는 여행은 일본 지도로, 우리나라와 함께면 세계 지도로 연다', () => {
    expect(tripAtlas([{ atlas: 'japan' }])).toBe('japan')
    expect(tripAtlas([{ atlas: 'japan' }, { atlas: 'korea' }])).toBe('world')
    expect(tripAtlas([{ atlas: 'japan' }, { atlas: 'seoul' }])).toBe('world')
    expect(visitYears('japan', [osaka, kyoto])).toEqual([2025, 2026])
  })
})

describe('여행에서 불러오기', () => {
  const busan = { atlas: 'korea', code: '26', name: '부산' } as const
  const jung = { atlas: 'seoul', code: '11140', name: '중구' } as const
  const jeju = { atlas: 'korea', code: '50110', name: '제주시' } as const

  it('찾은 지역을 처음 나온 순서대로 한 번씩, 좌표 수와 함께 모은다', () => {
    expect(importCandidates([busan, null, jung, busan, jeju, null], [], 't1')).toEqual([
      { ...busan, points: 2 },
      { ...jung, points: 1 },
      { ...jeju, points: 1 },
    ])
  })

  it('이 여행으로 이미 기록한 지역은 빼고, 다른 여행의 기록은 그대로 둔다', () => {
    const visits = [
      visit({ atlas: 'korea', region_code: '26', trip_id: 't1' }),
      visit({ atlas: 'seoul', region_code: '11140', trip_id: 't2' }),
    ]
    expect(importCandidates([busan, jung], visits, 't1').map((c) => c.name)).toEqual(['중구'])
  })
})

describe('기록마다 색칠 색', () => {
  it('가장 최근 기록에서 고른 색으로 칠한다', () => {
    expect(regionFill([{ fill_color: 'green' }, { fill_color: 'red' }], 'blue')).toBe('#43A047')
  })

  it('최근 기록이 색을 고르지 않았거나 모르는 값이면 지도 색을 따른다', () => {
    expect(regionFill([{ fill_color: null }, { fill_color: 'red' }], 'blue')).toBe('#1E88E5')
    expect(regionFill([{ fill_color: 'gray' }], 'theme')).toBe('var(--accent-2)')
    expect(regionFill([{ fill_color: 'theme' }], 'pink')).toBe('#D81B60')
  })
})
