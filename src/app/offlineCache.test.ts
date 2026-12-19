import { beforeEach, describe, expect, it } from 'vitest'
import {
  offlineOwnerChanged,
  readRecentTrips,
  RECENT_LIMIT,
  rememberRecentTrip,
  shouldPersist,
} from './offlineCache'

const q = (queryKey: unknown[], status: 'success' | 'error' | 'pending' = 'success') =>
  ({ queryKey, state: { status } }) as unknown as Parameters<typeof shouldPersist>[0]

describe('최근 연 여행', () => {
  beforeEach(() => localStorage.clear())

  it('연 여행을 맨 앞에 두고 최근 5개만 남겨요', () => {
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) rememberRecentTrip(id)
    rememberRecentTrip('c')
    expect(readRecentTrips()).toEqual(['c', 'f', 'e', 'd', 'b'])
    expect(readRecentTrips()).toHaveLength(RECENT_LIMIT)
  })
})

describe('shouldPersist', () => {
  const recent = ['t1']
  it('책장, 최근 여행, 사진 주소, 설정만 저장해요', () => {
    expect(shouldPersist(q(['trips']), recent)).toBe(true)
    expect(shouldPersist(q(['trips', 't1', 'day', '2026-11-01']), recent)).toBe(true)
    expect(shouldPersist(q(['signed', 'p.webp']), recent)).toBe(true)
    expect(shouldPersist(q(['settings', 'theme']), recent)).toBe(true)
    expect(shouldPersist(q(['trips', 't2']), recent)).toBe(false)
    expect(shouldPersist(q(['search', 'x']), recent)).toBe(false)
  })
  it('성공한 데이터만 저장해요', () => {
    expect(shouldPersist(q(['trips'], 'error'), recent)).toBe(false)
    expect(shouldPersist(q(['trips'], 'pending'), recent)).toBe(false)
  })
})

describe('offlineOwnerChanged', () => {
  beforeEach(() => localStorage.clear())
  it('저장한 데이터의 계정이 바뀌면 알려 줘요', () => {
    expect(offlineOwnerChanged('u1')).toBe(false)
    expect(offlineOwnerChanged('u1')).toBe(false)
    expect(offlineOwnerChanged('u2')).toBe(true)
    expect(offlineOwnerChanged(null)).toBe(true)
    expect(offlineOwnerChanged('u3')).toBe(false)
  })
})
