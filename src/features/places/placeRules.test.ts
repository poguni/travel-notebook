import { describe, expect, it } from 'vitest'
import {
  DAY_COLORS,
  dayColor,
  dayRoutes,
  miniLayout,
  formToPlace,
  movePlace,
  nextOrder,
  photoPins,
  placeProblem,
  roundCoord,
  sortPlaces,
  timeLabel,
  wrapLng,
} from './placeRules'

describe('placeProblem', () => {
  it('이름은 꼭 적어야 합니다', () => {
    expect(placeProblem({ name: '  ', time: '', memo: '', lat: null, lng: null })).toMatch(/이름/)
    expect(placeProblem({ name: '오사카성', time: '', memo: '', lat: null, lng: null })).toBeNull()
  })
  it('이름 100자, 메모 500자까지', () => {
    expect(
      placeProblem({ name: '가'.repeat(101), time: '', memo: '', lat: null, lng: null }),
    ).toMatch(/100자/)
    expect(
      placeProblem({ name: '성', time: '', memo: '가'.repeat(501), lat: null, lng: null }),
    ).toMatch(/500자/)
  })
  it('핀은 위도·경도가 함께 있고 범위 안이어야 합니다', () => {
    const base = { name: '성', time: '', memo: '' }
    expect(placeProblem({ ...base, lat: 34.6, lng: null })).toMatch(/핀/)
    expect(placeProblem({ ...base, lat: 91, lng: 0 })).toMatch(/핀/)
    expect(placeProblem({ ...base, lat: 34.6, lng: 135.5 })).toBeNull()
  })
  it('시각은 HH:MM', () => {
    expect(placeProblem({ name: '성', time: '25:00', memo: '', lat: null, lng: null })).toMatch(
      /시각/,
    )
    expect(placeProblem({ name: '성', time: '09:30', memo: '', lat: null, lng: null })).toBeNull()
  })
})

describe('formToPlace', () => {
  it('앞뒤 공백을 지우고 빈 칸은 null로', () => {
    expect(
      formToPlace({ name: ' 구로몬 시장 ', time: '', memo: ' ', lat: 34.6, lng: 135.5 }),
    ).toEqual({
      name: '구로몬 시장',
      visit_time: null,
      memo: null,
      lat: 34.6,
      lng: 135.5,
    })
  })
})

describe('좌표', () => {
  it('소수 다섯째 자리로 줄이고, 경도를 -180~180으로', () => {
    expect(roundCoord(34.6873123)).toBe(34.68731)
    expect(wrapLng(190)).toBe(-170)
    expect(wrapLng(-190)).toBe(170)
    expect(wrapLng(135.5)).toBe(135.5)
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

describe('dayColor', () => {
  it('8가지를 돌려 씁니다', () => {
    expect(dayColor(0)).toBe(DAY_COLORS[0])
    expect(dayColor(8)).toBe(DAY_COLORS[0])
    expect(dayColor(9)).toBe(DAY_COLORS[1])
  })
})

describe('dayRoutes', () => {
  const place = (id: string, day: string, order: number, lat: number | null) =>
    ({
      id,
      day_id: day,
      visit_order: order,
      created_at: '2026-10-14T00:00:00Z',
      lat,
      lng: lat === null ? null : 135,
    }) as Parameters<typeof dayRoutes>[0][number]
  const days = [
    { id: 'd1', date: '2026-10-14' },
    { id: 'd2', date: '2026-10-15' },
  ]

  it('날짜별로 방문 순서대로 핀을 묶고, 위치 없는 장소도 번호는 셉니다', () => {
    const routes = dayRoutes(
      [place('b', 'd1', 1, null), place('c', 'd1', 2, 34.7), place('a', 'd1', 0, 34.6)],
      days,
    )
    expect(routes[0].pins.map((p) => [p.place.id, p.n])).toEqual([
      ['a', 1],
      ['c', 3],
    ])
    expect(routes[0].color).toBe(DAY_COLORS[0])
    expect(routes[1]).toMatchObject({ dayId: 'd2', index: 1, color: DAY_COLORS[1], pins: [] })
  })
})

describe('miniLayout', () => {
  const round = (list: { x: number; y: number }[]) =>
    list.map((p) => [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10])

  it('한 곳이면 가운데', () => {
    expect(round(miniLayout([{ lat: 34.7, lng: 135.5 }]))).toEqual([[50, 50]])
  })
  it('상자 안(여백 포함)에 들어오고, 북쪽이 위·동쪽이 오른쪽', () => {
    const out = miniLayout([
      { lat: 34.43, lng: 135.24 },
      { lat: 34.67, lng: 135.5 },
      { lat: 34.69, lng: 135.53 },
    ])
    for (const p of out) {
      expect(p.x).toBeGreaterThanOrEqual(0)
      expect(p.x).toBeLessThanOrEqual(100)
      expect(p.y).toBeGreaterThanOrEqual(0)
      expect(p.y).toBeLessThanOrEqual(100)
    }
    expect(out[0].x).toBeLessThan(out[1].x)
    expect(out[0].y).toBeGreaterThan(out[1].y)
    // 세로가 더 긴 쪽이라 위아래 여백까지 꽉 찹니다
    expect(Math.min(...out.map((p) => p.y))).toBeCloseTo((24 / 118) * 100, 1)
  })
  it('빈 목록', () => {
    expect(miniLayout([])).toEqual([])
  })
})

describe('지도의 사진 표시', () => {
  const days = [
    { id: 'd1', date: '2026-10-14' },
    { id: 'd2', date: '2026-10-15' },
  ]
  const routes = dayRoutes([], days)
  const photo = (id: string, day_id: string, taken_at: string | null, lat: number | null) => ({
    id,
    day_id,
    thumb_path: `${id}_thumb.webp`,
    caption: null,
    taken_at,
    lat,
    lng: lat === null ? null : 135.5,
  })
  it('위치 있는 사진만 날짜 순서, 그날 안에서는 촬영 시각 순서로', () => {
    const pins = photoPins(
      [
        photo('c', 'd2', '2026-10-15T01:00:00Z', 34.6),
        photo('b', 'd1', '2026-10-14T05:00:00Z', 34.7),
        photo('a', 'd1', '2026-10-14T02:00:00Z', 34.8),
        photo('x', 'd1', null, null),
        photo('y', 'other-trip-day', null, 34.5),
      ],
      routes,
    )
    expect(pins.map((p) => p.id)).toEqual(['a', 'b', 'c'])
    expect(pins[2]).toMatchObject({ date: '2026-10-15', index: 1, color: dayColor(1) })
  })
})
