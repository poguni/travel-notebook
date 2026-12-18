import { geoMercator } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import korea from '../../../public/atlas/korea.json'
import seoul from '../../../public/atlas/seoul.json'
import world from '../../../public/atlas/world.json'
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

describe('우리나라 지도의 독도', () => {
  const shape = buildShape('korea', korea as unknown as AtlasTopology)
  const ulleung = shape.regions.find((r) => r.code === '47940')!

  it('울릉군에 울릉도와 독도가 함께 들어 있다', () => {
    expect(ulleung.name).toBe('울릉군')
    // 독도(동도·서도, 북위 37.24° 동경 131.87°)를 누르거나 그 좌표로 찾으면 울릉군
    expect(locateRegion(shape, 131.8696, 37.24)).toBe('47940') // 동도
    expect(locateRegion(shape, 131.865, 37.2423)).toBe('47940') // 서도
    expect(locateRegion(shape, 130.87, 37.5)).toBe('47940') // 울릉도
    expect(locateRegion(shape, 131.4, 37.4)).toBeNull() // 울릉도와 독도 사이 바다
  })

  it('독도는 울릉도 동남쪽, 지도 오른쪽 끝 안쪽에 그려진다', () => {
    const f = shape.features.find((x) => x.properties.code === '47940')!
    const polys = f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : []
    const dokdo = polys.filter((p) => p[0].every(([x]) => x > 131.5))
    expect(dokdo).toHaveLength(2) // 동도·서도
    // 지도 좌표(buildShape와 같은 투영): 독도는 지도 안(가로 620)이고 울릉도보다 오른쪽·아래
    const projection = geoMercator().fitSize([shape.width, shape.height], {
      type: 'FeatureCollection',
      features: shape.features,
    })
    const [x, y] = projection([131.8672, 37.2413])!
    const [ux, uy] = projection([130.87, 37.5])!
    expect(x).toBeGreaterThan(ux)
    expect(y).toBeGreaterThan(uy)
    expect(x).toBeLessThan(shape.width)
  })
})

describe('좌표로 지역 찾기', () => {
  const seoulShape = buildShape('seoul', seoul as unknown as AtlasTopology)
  const koreaShape = buildShape('korea', korea as unknown as AtlasTopology)
  const worldShape = buildShape('world', world as unknown as AtlasTopology)
  const shapes = { seoul: seoulShape, korea: koreaShape, world: worldShape }
  const at = (lng: number, lat: number) => locateSpot(shapes, lng, lat)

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

  it('우리나라 밖이면 세계 지도의 나라를 찾는다', () => {
    expect(at(135.5023, 34.6937)).toEqual({ atlas: 'world', code: 'JP', name: '일본' }) // 오사카
    expect(locateRegion(koreaShape, 139.6917, 35.6895)).toBeNull() // 도쿄는 우리나라 지도 밖
    expect(at(2.2945, 48.8584)?.name).toBe('프랑스') // 에펠탑
    expect(at(151.2153, -33.8568)?.name).toBe('호주') // 시드니 오페라하우스
    expect(at(-157.8583, 21.3069)?.name).toBe('미국') // 호놀룰루
    expect(at(103.8198, 1.3521)?.name).toBe('싱가포르')
  })

  it('먼 바다 한가운데는 찾지 않는다', () => {
    expect(at(-140, 0)).toBeNull() // 태평양
  })
})

describe('세계 지도 데이터', () => {
  const regions = world.objects.regions.geometries.map((g) => g.properties)
  const byCode = new Map(regions.map((r) => [r.code, r.name]))

  it('나라·지역 234곳이 코드·이름 모두 겹치지 않고, 이름은 한글이다', () => {
    expect(regions).toHaveLength(234)
    expect(new Set(regions.map((r) => r.code)).size).toBe(234)
    expect(new Set(regions.map((r) => r.name)).size).toBe(234)
    for (const r of regions) {
      expect(r.code).toMatch(/^[A-Z]{2}$/)
      expect(r.name).toMatch(/^[가-힣 ]+$/)
    }
  })

  it('ISO 두 글자 코드를 쓰고, 흔히 쓰는 한글 이름으로 바꿨다', () => {
    expect(byCode.get('KR')).toBe('대한민국')
    expect(byCode.get('KP')).toBe('북한')
    expect(byCode.get('JP')).toBe('일본')
    expect(byCode.get('CN')).toBe('중국')
    expect(byCode.get('TW')).toBe('대만')
    expect(byCode.get('FR')).toBe('프랑스')
    expect(byCode.get('NO')).toBe('노르웨이')
    expect(byCode.get('AU')).toBe('호주')
    expect(byCode.get('TR')).toBe('튀르키예')
    expect(byCode.get('VA')).toBe('바티칸')
    expect(byCode.has('AQ')).toBe(false) // 남극은 뺌
  })

  it('분쟁 지역은 대한민국 정부 관점을 따른다', () => {
    const shape = buildShape('world', world as unknown as AtlasTopology)
    expect(locateRegion(shape, 34.1, 44.95)).toBe('UA') // 크림반도 심페로폴
    expect(locateRegion(shape, 35.75, 33.0)).toBe('SY') // 골란고원
  })

  it('세계 지도는 가로로 넓고, 동쪽 나라가 오른쪽에 그려진다', () => {
    const shape = buildShape('world', world as unknown as AtlasTopology)
    const x = (code: string) => shape.regions.find((r) => r.code === code)!.x
    expect(x('KR')).toBeGreaterThan(x('FR'))
    expect(x('FR')).toBeGreaterThan(x('US'))
    for (const r of shape.regions) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x).toBeLessThanOrEqual(shape.width)
    }
  })
})
