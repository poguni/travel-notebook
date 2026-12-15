import { describe, expect, it } from 'vitest'
import seoul from '../../../public/atlas/seoul.json'
import { buildShape, type AtlasTopology } from './atlasGeo'

// 여행기록 지도 데이터 (scripts/build-atlas.mjs로 만든 public/atlas/*.json)
const SEOUL_GU = [
  '종로구', '중구', '용산구', '성동구', '광진구', '동대문구', '중랑구', '성북구', '강북구',
  '도봉구', '노원구', '은평구', '서대문구', '마포구', '양천구', '강서구', '구로구', '금천구',
  '영등포구', '동작구', '관악구', '서초구', '강남구', '송파구', '강동구',
] // prettier-ignore

describe('서울 지도 데이터', () => {
  const regions = seoul.objects.regions.geometries.map((g) => g.properties)

  it('25개 구가 빠짐없이 한 번씩 들어 있다', () => {
    expect(regions).toHaveLength(25)
    expect(new Set(regions.map((r) => r.name))).toEqual(new Set(SEOUL_GU))
  })

  it('지역 코드는 서울(11)로 시작하는 5자리이고 겹치지 않는다', () => {
    const codes = regions.map((r) => r.code)
    for (const c of codes) expect(c).toMatch(/^11\d{3}$/)
    expect(new Set(codes).size).toBe(25)
  })

  it('라벨 위치는 서울 안에 있다', () => {
    for (const r of regions) {
      expect(r.lx).toBeGreaterThan(126.7)
      expect(r.lx).toBeLessThan(127.2)
      expect(r.ly).toBeGreaterThan(37.4)
      expect(r.ly).toBeLessThan(37.7)
    }
  })
})

describe('서울 지도 그리기', () => {
  const shape = buildShape('seoul', seoul as unknown as AtlasTopology)

  it('구마다 경로가 있고, 표시 점은 지도 안에 있다', () => {
    expect(shape.regions).toHaveLength(25)
    for (const r of shape.regions) {
      expect(r.d.length).toBeGreaterThan(20)
      expect(r.x).toBeGreaterThan(0)
      expect(r.x).toBeLessThan(shape.width)
      expect(r.y).toBeGreaterThan(0)
      expect(r.y).toBeLessThan(shape.height)
    }
  })

  it('구 하나가 지도 전체를 덮지 않는다 (경계 방향이 뒤집히지 않음)', () => {
    // 방향이 뒤집히면 지구 전체에 맞춰 서울이 한 점처럼 작아집니다
    const xs = shape.regions.map((r) => r.x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(shape.width / 2)
    expect(shape.regions.find((r) => r.name === '강남구')!.x).toBeGreaterThan(
      shape.regions.find((r) => r.name === '마포구')!.x,
    )
  })
})
