import { geoContains, geoMercator, geoPath } from 'd3-geo'
import type { Feature, Geometry } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { KOREA_SEOUL, type AtlasName, type Spot } from './recordRules'

// 여행기록 그림 지도 (DESIGN.md 4.9.6): scripts/build-atlas.mjs로 만든 TopoJSON을 SVG 경로로 바꿉니다.

/** 지역마다 들어 있는 값 (build-atlas.mjs 참고): 코드, 한글 이름, 안쪽 점(경도·위도) */
export interface RegionProps {
  code: string
  name: string
  lx: number
  ly: number
}

export type AtlasTopology = Topology<{ regions: GeometryCollection<RegionProps> }>

/** 화면에 그릴 지역: SVG 경로와 표시를 놓을 점(지도 좌표) */
export interface AtlasRegion {
  code: string
  name: string
  d: string
  x: number
  y: number
}

export interface AtlasShape {
  width: number
  height: number
  /** 도장·핀·스티커 크기 배율 (지역이 작은 우리나라 지도는 작게) */
  markSize: number
  regions: AtlasRegion[]
  /** 좌표로 지역을 찾을 때 쓰는 경계 (경도·위도) */
  features: Feature<Geometry, RegionProps>[]
}

/** 지도 좌표계 크기와 표시 크기. SVG viewBox로 쓰고 화면 너비에 맞춰 늘고 줄어듭니다. */
const SIZE: Record<AtlasName, { size: [number, number]; markSize: number }> = {
  seoul: { size: [600, 500], markSize: 1 },
  korea: { size: [520, 560], markSize: 0.6 },
}

export function atlasUrl(name: AtlasName): string {
  return `/atlas/${name}.json`
}

/** TopoJSON → 지도 크기에 꼭 맞춘 지역 경로 (북쪽이 위, 메르카토르) */
export function buildShape(name: AtlasName, topo: AtlasTopology): AtlasShape {
  const {
    size: [width, height],
    markSize,
  } = SIZE[name]
  const fc = feature(topo, topo.objects.regions)
  const projection = geoMercator().fitSize([width, height], fc)
  const path = geoPath(projection)
  const regions = fc.features.map((f) => {
    const { code, name: label, lx, ly } = f.properties
    const [x, y] = projection([lx, ly]) ?? path.centroid(f)
    return { code, name: label, d: path(f) ?? '', x, y }
  })
  return { width, height, markSize, regions, features: fc.features }
}

/** 경계를 단순하게 줄여 바닷가 점이 바다에 떨어질 수 있어, 둘레 점(약 1km, 3km)까지 살펴봅니다 */
const NEAR = [0, 0.01, 0.03]

/** 경도·위도에서 r(도)만큼 떨어진 둘레까지 살펴 든 지역 코드 */
function regionNear(shape: AtlasShape, lng: number, lat: number, r: number): string | null {
  const points: [number, number][] =
    r === 0
      ? [[lng, lat]]
      : [-1, 0, 1].flatMap((dx) =>
          [-1, 0, 1].map((dy): [number, number] => [lng + dx * r, lat + dy * r]),
        )
  for (const p of points) {
    const hit = shape.features.find((f) => geoContains(f, p))
    if (hit) return hit.properties.code
  }
  return null
}

/** 경도·위도가 든 지역 코드. 지도 밖이면 null */
export function locateRegion(shape: AtlasShape, lng: number, lat: number): string | null {
  for (const r of NEAR) {
    const code = regionNear(shape, lng, lat, r)
    if (code) return code
  }
  return null
}

/**
 * 좌표 → 지역. 서울 안이면 서울 지도의 구, 아니면 우리나라 지도의 시·군.
 * 가까운 둘레부터 두 지도를 함께 살펴, 서울 경계 바로 밖의 점이 서울 구로 잡히지 않게 합니다.
 */
export function locateSpot(
  seoul: AtlasShape,
  korea: AtlasShape,
  lng: number,
  lat: number,
): Spot | null {
  for (const r of NEAR) {
    const gu = regionNear(seoul, lng, lat, r)
    if (gu) return spotOf('seoul', seoul, gu)
    const city = regionNear(korea, lng, lat, r)
    // 우리나라 지도로만 '서울'이 나오면(경계 근처) 구를 알 수 없으니 더 넓게 살펴봅니다
    if (city && city !== KOREA_SEOUL) return spotOf('korea', korea, city)
  }
  return null
}

function spotOf(atlas: AtlasName, shape: AtlasShape, code: string): Spot {
  return { atlas, code, name: shape.regions.find((x) => x.code === code)?.name ?? code }
}
