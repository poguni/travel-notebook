import { describe, expect, it } from 'vitest'
import { cardFileName, defaultPhotos, fitRoute, togglePhoto, weatherCounts } from './summaryRules'

const p = (id: string) => ({ id })

describe('defaultPhotos', () => {
  it('사진 있는 날의 첫 사진을 처음·가운데·끝에서 골라요', () => {
    const days = [[p('a1'), p('a2')], [], [p('b1')], [p('c1')], [p('d1')], [p('e1')]]
    expect(defaultPhotos(days)).toEqual(['a1', 'c1', 'e1'])
  })
  it('사진 있는 날이 적으면 남은 사진으로 채워요', () => {
    expect(defaultPhotos([[p('a1'), p('a2'), p('a3')], [p('b1')]])).toEqual(['a1', 'b1', 'a2'])
    expect(defaultPhotos([[p('a1')]])).toEqual(['a1'])
    expect(defaultPhotos([])).toEqual([])
  })
})

describe('togglePhoto', () => {
  it('고르고 빼며, 3장을 넘지 않아요', () => {
    expect(togglePhoto(['a'], 'b')).toEqual(['a', 'b'])
    expect(togglePhoto(['a', 'b'], 'a')).toEqual(['b'])
    expect(togglePhoto(['a', 'b', 'c'], 'd')).toEqual(['a', 'b', 'c'])
  })
})

describe('weatherCounts', () => {
  it('많이 찍은 날씨부터 세요', () => {
    expect(weatherCounts(['rain', 'sunny', null, 'sunny', 'fog'])).toEqual([
      { code: 'sunny', name: '맑음', n: 2 },
      { code: 'rain', name: '비', n: 1 },
    ])
  })
})

describe('fitRoute', () => {
  it('상자 안에 맞추고, 점 하나는 가운데에 둬요', () => {
    const pts = fitRoute(
      [
        { lat: 35, lng: 135 },
        { lat: 35.1, lng: 135.2 },
      ],
      200,
      100,
      10,
    )
    for (const q of pts) {
      expect(q.x).toBeGreaterThanOrEqual(9.999)
      expect(q.x).toBeLessThanOrEqual(190.001)
      expect(q.y).toBeGreaterThanOrEqual(9.999)
      expect(q.y).toBeLessThanOrEqual(90.001)
    }
    expect(pts[1].y).toBeLessThan(pts[0].y)
    expect(fitRoute([{ lat: 1, lng: 2 }], 200, 100, 10)).toEqual([{ x: 100, y: 50 }])
  })
})

it('cardFileName', () => {
  expect(cardFileName('오사카/교토 3박')).toBe('오사카교토 3박 - 한 장 요약.png')
})
