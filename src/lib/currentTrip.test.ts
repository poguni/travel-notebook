import { describe, expect, it } from 'vitest'
import { currentTripTarget, pickCurrentTrip, type CurrentTripInput } from './currentTrip'

const osaka = { id: 'osaka', start_date: '2026-10-14', end_date: '2026-10-17' }
const jeju = { id: 'jeju', start_date: '2026-10-16', end_date: '2026-10-18' }
const paris = { id: 'paris', start_date: '2025-05-01', end_date: '2025-05-07' }

const input = (over: Partial<CurrentTripInput>): CurrentTripInput => ({
  trips: [osaka, jeju, paris],
  today: '2026-12-06',
  lastTripId: null,
  lastDay: () => null,
  ...over,
})

describe('현재 여행 고르기', () => {
  it('오늘이 기간 안에 있는 여행의 오늘 쪽', () => {
    expect(pickCurrentTrip(input({ today: '2026-10-15', lastTripId: 'paris' }))).toEqual({
      trip: osaka,
      date: '2026-10-15',
    })
  })

  it('기간이 겹치면 시작일이 늦은 여행', () => {
    expect(pickCurrentTrip(input({ today: '2026-10-16' }))?.trip).toBe(jeju)
  })

  it('진행 중인 여행이 없으면 마지막으로 연 여행의 마지막으로 연 쪽', () => {
    const lastDay = (id: string) => (id === 'paris' ? '2025-05-03' : null)
    expect(pickCurrentTrip(input({ lastTripId: 'paris', lastDay }))).toEqual({
      trip: paris,
      date: '2025-05-03',
    })
  })

  it('마지막으로 연 쪽을 모르거나 기간 밖이면 DAY 1', () => {
    expect(pickCurrentTrip(input({ lastTripId: 'paris' }))?.date).toBe('2025-05-01')
    const lastDay = () => '2025-05-20'
    expect(pickCurrentTrip(input({ lastTripId: 'paris', lastDay }))?.date).toBe('2025-05-01')
  })

  it('마지막으로 연 여행을 모르면(지워짐 등) 시작일이 가장 늦은 여행의 DAY 1', () => {
    expect(pickCurrentTrip(input({ lastTripId: 'deleted' }))).toEqual({
      trip: jeju,
      date: '2026-10-16',
    })
  })

  it('여행이 없으면 없음', () => {
    expect(pickCurrentTrip(input({ trips: [] }))).toBeNull()
  })
})

describe('바로 가기 주소', () => {
  it('오늘 쪽과 여행 안 화면, 여행이 없으면 새 여행', () => {
    const now = input({ today: '2026-10-15' })
    expect(currentTripTarget('days', now)).toBe('/trips/osaka/days/2026-10-15')
    expect(currentTripTarget('map', now)).toBe('/trips/osaka/map')
    expect(currentTripTarget('expenses', input({ trips: [] }))).toBe('/trips/new')
  })
})
