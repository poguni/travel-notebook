import { geoMercator } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import japan from '../../../public/atlas/japan.json'
import korea from '../../../public/atlas/korea.json'
import seoul from '../../../public/atlas/seoul.json'
import world from '../../../public/atlas/world.json'
import { buildShape, locateRegion, locateSpot, nearCity, type AtlasTopology } from './atlasGeo'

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
  const japanShape = buildShape('japan', japan as unknown as AtlasTopology)
  const worldShape = buildShape('world', world as unknown as AtlasTopology)
  const shapes = { seoul: seoulShape, korea: koreaShape, japan: japanShape, world: worldShape }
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
    expect(locateRegion(koreaShape, 139.6917, 35.6895)).toBeNull() // 도쿄는 우리나라 지도 밖
    expect(at(2.2945, 48.8584)?.name).toBe('프랑스') // 에펠탑
    expect(at(151.2153, -33.8568)?.name).toBe('호주') // 시드니 오페라하우스
    expect(at(-157.8583, 21.3069)?.name).toBe('미국') // 호놀룰루
    expect(at(103.8198, 1.3521)?.name).toBe('싱가포르')
  })

  it('일본 안이면 가까운 도시 점, 도시에서 멀면 도도부현을 찾는다', () => {
    expect(at(135.5023, 34.6937)).toEqual({ atlas: 'japan', code: '27100', name: '오사카' }) // 오사카
    expect(at(139.7006, 35.6896)?.name).toBe('도쿄') // 신주쿠역
    expect(at(134.0465, 34.3505)?.name).toBe('다카마쓰') // 다카마쓰역
    expect(at(137.2593, 36.1408)?.name).toBe('다카야마') // 다카야마 진야
    expect(at(127.6792, 26.2124)?.name).toBe('나하') // 국제거리
    expect(at(137.6638, 36.5664)).toEqual({ atlas: 'japan', code: '16', name: '도야마현' }) // 구로베 댐
    expect(at(133.9952, 34.4583)?.name).toBe('나오시마') // 원자료에 섬이 없어도 도시 점으로
    expect(at(129.4914, 28.3772)?.name).toBe('가고시마현') // 아마미오시마
  })

  it('독도와 쓰시마 맞은편 부산은 우리나라 지도에서 찾는다', () => {
    expect(at(131.8696, 37.24)).toEqual({ atlas: 'korea', code: '47940', name: '울릉군' })
    expect(locateRegion(japanShape, 131.8696, 37.24)).toBeNull()
    expect(at(129.2902, 34.2045)?.name).toBe('나가사키현') // 쓰시마 이즈하라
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

const PREF_NAMES = [
  '홋카이도', '아오모리현', '이와테현', '미야기현', '아키타현', '야마가타현', '후쿠시마현', '이바라키현',
  '도치기현', '군마현', '사이타마현', '지바현', '도쿄도', '가나가와현', '니가타현', '도야마현', '이시카와현',
  '후쿠이현', '야마나시현', '나가노현', '기후현', '시즈오카현', '아이치현', '미에현', '시가현', '교토부',
  '오사카부', '효고현', '나라현', '와카야마현', '돗토리현', '시마네현', '오카야마현', '히로시마현',
  '야마구치현', '도쿠시마현', '가가와현', '에히메현', '고치현', '후쿠오카현', '사가현', '나가사키현',
  '구마모토현', '오이타현', '미야자키현', '가고시마현', '오키나와현',
] // prettier-ignore

describe('일본 지도 데이터', () => {
  const prefs = japan.objects.regions.geometries.map((g) => g.properties)
  const cities = japan.objects.cities.geometries.map((g) => g.properties)
  const shape = buildShape('japan', japan as unknown as AtlasTopology)

  it('47개 도도부현이 01~47 코드 순서대로 한글 이름과 함께 들어 있다', () => {
    const sorted = [...prefs].sort((a, b) => a.code.localeCompare(b.code))
    expect(sorted.map((p) => p.code)).toEqual(
      Array.from({ length: 47 }, (_, i) => String(i + 1).padStart(2, '0')),
    )
    expect(sorted.map((p) => p.name)).toEqual(PREF_NAMES)
  })

  it('도시 코드는 겹치지 않는 5자리이고 앞 두 자리가 속한 현 코드다', () => {
    expect(cities.length).toBeGreaterThanOrEqual(80)
    expect(new Set(cities.map((c) => c.code)).size).toBe(cities.length)
    expect(new Set(cities.map((c) => c.name)).size).toBe(cities.length)
    for (const c of cities) {
      expect(c.code).toMatch(/^\d{5}$/)
      expect(c.code.slice(0, 2)).toBe(c.parent)
    }
    // 모든 현에 도시가 하나 이상 있습니다
    expect(new Set(cities.map((c) => c.parent)).size).toBe(47)
  })

  it('주요 도시와 시코쿠 소도시가 들어 있다', () => {
    const names = new Set(cities.map((c) => c.name))
    for (const n of [
      '도쿄',
      '요코하마',
      '오사카',
      '교토',
      '나라',
      '고베',
      '후쿠오카',
      '삿포로',
      '나고야',
      '다카마쓰',
      '마쓰야마',
      '다카야마',
    ])
      expect(names).toContain(n)
  })

  it('도시 점은 모두 속한 현 안(또는 바로 앞 물가)에 있다', () => {
    // 나오시마는 원자료(1:10m)에 섬이 없어 바다에 점만 찍힙니다 (좌표로 찾기는 도시 점으로 찾음)
    for (const c of cities.filter((x) => x.code !== '37364'))
      expect({ city: c.name, pref: locateRegion(shape, c.lx, c.ly) }).toEqual({
        city: c.name,
        pref: c.parent,
      })
  })

  it('도시 점은 그 도시 자신으로 찾는다 (같은 현의 다른 도시와 헷갈리지 않음)', () => {
    for (const c of cities) expect(nearCity(shape, c.parent, c.lx, c.ly)).toBe(c.code)
  })

  it('지도 그림 안에 모든 현과 도시가 들어가고, 오키나와는 왼쪽 아래, 홋카이도는 오른쪽 위다', () => {
    for (const r of shape.regions) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.x).toBeLessThanOrEqual(shape.width)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeLessThanOrEqual(shape.height)
    }
    const at = (code: string) => shape.regions.find((r) => r.code === code)!
    expect(at('47').x).toBeLessThan(shape.width / 3)
    expect(at('47').y).toBeGreaterThan((shape.height * 2) / 3)
    expect(at('01').x).toBeGreaterThan(shape.width / 2)
    expect(at('01').y).toBeLessThan(shape.height / 3)
    expect(shape.regions.filter((r) => r.parent)).toHaveLength(cities.length)
  })
})
