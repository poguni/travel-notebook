import { describe, expect, it } from 'vitest'
import korea from '../../../public/atlas/korea.json'
import seoul from '../../../public/atlas/seoul.json'
import { buildShape, locateRegion, locateSpot, type AtlasTopology } from './atlasGeo'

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

describe('우리나라 지도 데이터', () => {
  const regions = korea.objects.regions.geometries.map((g) => g.properties)
  const byCode = new Map(regions.map((r) => [r.code, r.name]))

  it('시·군 161곳이 코드·이름 모두 겹치지 않는다', () => {
    expect(regions).toHaveLength(161)
    expect(new Set(regions.map((r) => r.code)).size).toBe(161)
    expect(new Set(regions.map((r) => r.name)).size).toBe(161)
    for (const r of regions) expect(r.code).toMatch(/^\d{2}(\d{3})?$/)
  })

  it('광역시 등은 한 곳으로 묶고 두 자리 코드를 쓴다 (광주는 옛 코드 29)', () => {
    expect(regions.filter((r) => r.code.length === 2).map((r) => [r.code, r.name])).toEqual(
      expect.arrayContaining([
        ['11', '서울'],
        ['26', '부산'],
        ['27', '대구'],
        ['28', '인천'],
        ['29', '광주'],
        ['30', '대전'],
        ['31', '울산'],
        ['36', '세종'],
      ]),
    )
    expect(regions.filter((r) => r.code.length === 2)).toHaveLength(8)
  })

  it('일반구가 있는 시는 시 하나로 묶고, 같은 이름의 군은 도를 붙인다', () => {
    expect(byCode.get('41110')).toBe('수원시')
    expect(byCode.get('52110')).toBe('전주시')
    expect(byCode.get('48120')).toBe('창원시')
    expect([...byCode.values()].filter((n) => n.endsWith('구'))).toEqual(['대구'])
    expect(byCode.get('51820')).toBe('고성군 (강원)')
    expect(byCode.get('48820')).toBe('고성군 (경남)')
  })
})

describe('좌표로 지역 찾기', () => {
  const seoulShape = buildShape('seoul', seoul as unknown as AtlasTopology)
  const koreaShape = buildShape('korea', korea as unknown as AtlasTopology)
  const at = (lng: number, lat: number) => locateSpot(seoulShape, koreaShape, lng, lat)

  it('서울 안이면 서울 지도의 구를 찾는다', () => {
    expect(at(126.978, 37.5665)).toEqual({ atlas: 'seoul', code: '11140', name: '중구' }) // 서울시청
    expect(at(127.059, 37.5125)?.name).toBe('강남구') // 코엑스
  })

  it('서울 밖이면 우리나라 지도의 시·군을 찾는다', () => {
    expect(at(129.1604, 35.1587)).toEqual({ atlas: 'korea', code: '26', name: '부산' }) // 해운대
    expect(at(127.1533, 35.8151)?.name).toBe('전주시') // 전주 한옥마을
    expect(at(126.9425, 33.4588)?.name).toBe('서귀포시') // 성산일출봉
    expect(at(127.0286, 37.2636)?.name).toBe('수원시') // 수원 화성행궁
    expect(at(128.391, 38.38)?.name).toBe('고성군 (강원)')
  })

  it('바닷가 바로 앞 점도 가까운 지역으로 찾는다', () => {
    expect(at(129.1612, 35.158)?.name).toBe('부산') // 해운대 해수욕장 물가
  })

  it('우리나라 밖이면 찾지 않는다', () => {
    expect(at(135.5023, 34.6937)).toBeNull() // 오사카
    expect(locateRegion(koreaShape, 139.6917, 35.6895)).toBeNull() // 도쿄
  })
})
