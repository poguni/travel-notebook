import { describe, expect, it } from 'vitest'
import { atlasFor, tileView, worldPx } from './routeMap'

describe('worldPx', () => {
  it('경도 0·위도 0은 세계 그림의 가운데예요', () => {
    expect(worldPx({ lat: 0, lng: 0 }, 0)).toEqual({ x: 128, y: 128 })
  })
})

describe('tileView', () => {
  const osaka = { lat: 34.687, lng: 135.526 }
  const kyoto = { lat: 34.985, lng: 135.758 }
  it('모든 점이 칸 안에 들어오는 가장 큰 확대 단계를 골라요', () => {
    const v = tileView([osaka, kyoto], 560, 560, 60)
    expect(v.z).toBe(10)
    for (const p of [osaka, kyoto]) {
      const q = worldPx(p, v.z)
      expect(q.x - v.left).toBeGreaterThanOrEqual(60)
      expect(q.x - v.left).toBeLessThanOrEqual(500)
      expect(q.y - v.top).toBeGreaterThanOrEqual(60)
      expect(q.y - v.top).toBeLessThanOrEqual(500)
    }
    // 칸(560px)을 덮는 타일: 가로·세로 3~4장
    expect(v.tiles.length).toBeGreaterThanOrEqual(9)
    expect(v.tiles.length).toBeLessThanOrEqual(16)
  })
  it('점이 하나면 동네가 보이게 15단계', () => {
    expect(tileView([osaka], 560, 560, 60).z).toBe(15)
  })
})

describe('atlasFor', () => {
  it('동선이 든 나라의 경계 지도를 골라요', () => {
    expect(
      atlasFor([
        { lat: 37.56, lng: 126.97 },
        { lat: 33.5, lng: 126.5 },
      ]),
    ).toBe('korea')
    expect(atlasFor([{ lat: 34.69, lng: 135.5 }])).toBe('japan')
    expect(
      atlasFor([
        { lat: 37.56, lng: 126.97 },
        { lat: 34.69, lng: 135.5 },
      ]),
    ).toBe('world')
    expect(
      atlasFor([
        { lat: 37.48, lng: 130.9 },
        { lat: 35.1, lng: 129.04 },
      ]),
    ).toBe('korea')
    expect(atlasFor([{ lat: 33.59, lng: 130.4 }])).toBe('japan')
    expect(atlasFor([{ lat: 48.85, lng: 2.35 }])).toBe('world')
  })
})
