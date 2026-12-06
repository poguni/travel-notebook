import { describe, expect, it } from 'vitest'
import { hasRecord, pageStampText } from './stampRules'

const trip = { stamp_label: 'OSAKA', code: 'KIX', destination: '오사카', title: '오사카 3박 4일' }

describe('pageStampText', () => {
  it('도장 이름·코드·점으로 이은 날짜를 씁니다', () => {
    expect(pageStampText(trip, '2026-10-15')).toEqual({
      city: 'OSAKA',
      code: 'KIX',
      date: '2026.10.15',
    })
  })
  it('도장 이름·코드가 비어 있으면 여행지 이름을 씁니다', () => {
    expect(pageStampText({ ...trip, stamp_label: null, code: '' }, '2026-10-15')).toMatchObject({
      city: '오사카',
      code: '오사카',
    })
  })
  it('코드만 비어 있으면 도장 이름을 씁니다', () => {
    expect(pageStampText({ ...trip, code: null }, '2026-10-15').code).toBe('OSAKA')
  })
  it('여행지도 비어 있으면 여행 제목을 씁니다', () => {
    const t = { stamp_label: null, code: null, destination: '  ', title: '가을 여행' }
    expect(pageStampText(t, '2026-10-15').city).toBe('가을 여행')
  })
})

describe('hasRecord', () => {
  it('글이나 사진이 있으면 참', () => {
    expect(hasRecord(['', '맛있었다'], 0)).toBe(true)
    expect(hasRecord([], 1)).toBe(true)
  })
  it('빈 줄뿐이고 사진이 없으면 거짓', () => {
    expect(hasRecord(['', '  '], 0)).toBe(false)
    expect(hasRecord(null, 0)).toBe(false)
  })
})
