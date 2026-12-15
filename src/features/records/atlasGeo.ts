import { geoMercator, geoPath } from 'd3-geo'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import type { AtlasName } from './recordRules'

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
  regions: AtlasRegion[]
}

/** 지도 좌표계 크기. SVG viewBox로 쓰고 화면 너비에 맞춰 늘고 줄어듭니다. */
const SIZE: Record<AtlasName, [number, number]> = {
  seoul: [600, 500],
}

export function atlasUrl(name: AtlasName): string {
  return `/atlas/${name}.json`
}

/** TopoJSON → 지도 크기에 꼭 맞춘 지역 경로 (북쪽이 위, 메르카토르) */
export function buildShape(name: AtlasName, topo: AtlasTopology): AtlasShape {
  const [width, height] = SIZE[name]
  const fc = feature(topo, topo.objects.regions)
  const projection = geoMercator().fitSize([width, height], fc)
  const path = geoPath(projection)
  const regions = fc.features.map((f) => {
    const { code, name: label, lx, ly } = f.properties
    const [x, y] = projection([lx, ly]) ?? path.centroid(f)
    return { code, name: label, d: path(f) ?? '', x, y }
  })
  return { width, height, regions }
}
