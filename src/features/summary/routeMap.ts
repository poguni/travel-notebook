import { geoMercator, geoPath } from 'd3-geo'
import type { Feature, Geometry } from 'geojson'
import { feature } from 'topojson-client'
import { atlasUrl, type AtlasTopology, type RegionProps } from '../records/atlasGeo'
import type { AtlasName } from '../records/recordRules'

// 한 장 요약 카드의 동선 바탕 지도.
// 평소에는 OpenStreetMap 지도 조각(타일)을 받아 깔고, 받지 못하면(인터넷 없음 등) 앱에 있는 경계 지도로 대신 그립니다.

export interface LatLng {
  lat: number
  lng: number
}

export interface Backdrop {
  kind: 'osm' | 'atlas'
  /** 지도 칸(0,0 ~ w,h) 안의 좌표 */
  project: (p: LatLng) => { x: number; y: number }
  /** 지도 칸 안에 바탕을 그립니다 (ctx는 칸 왼쪽 위로 옮겨진 상태) */
  draw: (ctx: CanvasRenderingContext2D, colors: { land: string; sea: string; line: string }) => void
  /** 지도 출처 표기 (OpenStreetMap 이용 조건) */
  credit?: string
}

const TILE = 256
const MAX_ZOOM = 16
const MIN_ZOOM = 2
const TILE_TIMEOUT = 5000
export const OSM_TILE = (z: number, x: number, y: number) =>
  `https://tile.openstreetmap.org/${z}/${x}/${y}.png`

/** 경도·위도 → 확대 단계 z의 세계 픽셀 좌표 (웹 메르카토르) */
export function worldPx(p: LatLng, z: number): { x: number; y: number } {
  const n = TILE * 2 ** z
  const lat = Math.max(-85, Math.min(85, p.lat))
  const s = Math.sin((lat * Math.PI) / 180)
  return {
    x: ((p.lng + 180) / 360) * n,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n,
  }
}

export interface TileView {
  z: number
  /** 지도 칸 왼쪽 위의 세계 픽셀 좌표 */
  left: number
  top: number
  /** 받을 타일과 칸 안에서 그릴 위치 */
  tiles: { x: number; y: number; dx: number; dy: number }[]
}

/** 모든 점이 둘레(pad) 안에 들어오는 가장 큰 확대 단계와, 그때 필요한 타일 */
export function tileView(points: LatLng[], w: number, h: number, pad: number): TileView {
  let z = MAX_ZOOM
  for (; z > MIN_ZOOM; z--) {
    const px = points.map((p) => worldPx(p, z))
    const spanX = Math.max(...px.map((q) => q.x)) - Math.min(...px.map((q) => q.x))
    const spanY = Math.max(...px.map((q) => q.y)) - Math.min(...px.map((q) => q.y))
    if (spanX <= w - 2 * pad && spanY <= h - 2 * pad) break
  }
  // 점이 하나뿐이거나 아주 가까우면 동네가 보이게 15단계까지만
  if (points.length === 1) z = Math.min(z, 15)
  const px = points.map((p) => worldPx(p, z))
  const cx = (Math.max(...px.map((q) => q.x)) + Math.min(...px.map((q) => q.x))) / 2
  const cy = (Math.max(...px.map((q) => q.y)) + Math.min(...px.map((q) => q.y))) / 2
  const left = cx - w / 2
  const top = cy - h / 2
  const n = 2 ** z
  const tiles: TileView['tiles'] = []
  for (let ty = Math.floor(top / TILE); ty * TILE < top + h; ty++) {
    if (ty < 0 || ty >= n) continue
    for (let tx = Math.floor(left / TILE); tx * TILE < left + w; tx++) {
      tiles.push({ x: ((tx % n) + n) % n, y: ty, dx: tx * TILE - left, dy: ty * TILE - top })
    }
  }
  return { z, left, top, tiles }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // 캔버스를 이미지로 저장할 수 있게 CORS로 받습니다 (OpenStreetMap 타일은 허용함)
    img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => reject(new Error('timeout')), TILE_TIMEOUT)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      reject(new Error('tile'))
    }
    img.src = url
  })
}

async function osmBackdrop(points: LatLng[], w: number, h: number, pad: number): Promise<Backdrop> {
  const view = tileView(points, w, h, pad)
  const images = await Promise.all(view.tiles.map((t) => loadImage(OSM_TILE(view.z, t.x, t.y))))
  return {
    kind: 'osm',
    credit: '© OpenStreetMap 기여자',
    project: (p) => {
      const q = worldPx(p, view.z)
      return { x: q.x - view.left, y: q.y - view.top }
    },
    draw: (ctx, colors) => {
      view.tiles.forEach((t, i) => ctx.drawImage(images[i], t.dx, t.dy, TILE, TILE))
      // 테마 종이색을 살짝 덮어 카드와 어울리게
      ctx.globalAlpha = 0.18
      ctx.fillStyle = colors.land
      ctx.fillRect(0, 0, w, h)
      ctx.globalAlpha = 1
    },
  }
}

/** 우리나라 안의 점 (울릉도·독도 포함, 같은 경도의 규슈·혼슈 서쪽은 뺌) */
function inKorea(p: LatLng): boolean {
  const box = p.lat >= 33 && p.lat <= 38.7 && p.lng >= 124.5 && p.lng <= 131.9
  return box && !(p.lng >= 129.5 && p.lat < 35.6)
}

function inJapan(p: LatLng): boolean {
  return p.lat >= 24 && p.lat <= 46 && p.lng >= 122.9 && p.lng <= 146 && !inKorea(p)
}

/** 동선이 든 나라에 맞는 경계 지도 (모두 우리나라면 우리나라, 모두 일본이면 일본, 그 밖은 세계) */
export function atlasFor(points: LatLng[]): AtlasName {
  if (points.every(inKorea)) return 'korea'
  if (points.every(inJapan)) return 'japan'
  return 'world'
}

/** 경계 지도는 시·군 단위라 너무 확대하지 않게, 동선 범위를 적어도 이만큼(도)으로 넓힙니다 */
const MIN_SPAN = 0.6

async function atlasBackdrop(
  points: LatLng[],
  w: number,
  h: number,
  pad: number,
): Promise<Backdrop> {
  const name = atlasFor(points)
  const res = await fetch(atlasUrl(name))
  if (!res.ok) throw new Error('atlas')
  const topo = (await res.json()) as AtlasTopology
  const regions: Feature<Geometry, RegionProps>[] = feature(topo, topo.objects.regions).features
  const lats = points.map((p) => p.lat)
  const lngs = points.map((p) => p.lng)
  const cLat = (Math.max(...lats) + Math.min(...lats)) / 2
  const cLng = (Math.max(...lngs) + Math.min(...lngs)) / 2
  const half = (span: number) => Math.max(span, MIN_SPAN) / 2
  const dLat = half(Math.max(...lats) - Math.min(...lats))
  const dLng = half(Math.max(...lngs) - Math.min(...lngs))
  const frame = {
    type: 'MultiPoint' as const,
    coordinates: [
      [cLng - dLng, cLat - dLat],
      [cLng + dLng, cLat + dLat],
    ],
  }
  const projection = geoMercator().fitExtent(
    [
      [pad, pad],
      [w - pad, h - pad],
    ],
    frame,
  )
  return {
    kind: 'atlas',
    project: (p) => {
      const [x, y] = projection([p.lng, p.lat]) ?? [w / 2, h / 2]
      return { x, y }
    },
    draw: (ctx, colors) => {
      // 바다: 종이색에 옅은 물빛을 덮어 땅과 구분합니다
      ctx.fillStyle = colors.sea
      ctx.fillRect(0, 0, w, h)
      ctx.globalAlpha = 0.28
      ctx.fillStyle = '#8fb4c9'
      ctx.fillRect(0, 0, w, h)
      ctx.globalAlpha = 1
      const path = geoPath(projection, ctx)
      ctx.fillStyle = colors.land
      ctx.strokeStyle = colors.line
      ctx.lineWidth = 1.5
      for (const f of regions) {
        ctx.beginPath()
        path(f)
        ctx.fill()
        ctx.stroke()
      }
    },
  }
}

/** 바탕 지도: OpenStreetMap → 경계 지도 → 없음(null, 좌표만 그림) 순서로 시도합니다 */
export async function loadBackdrop(
  points: LatLng[],
  w: number,
  h: number,
  pad: number,
): Promise<Backdrop | null> {
  if (points.length === 0) return null
  try {
    return await osmBackdrop(points, w, h, pad)
  } catch {
    try {
      return await atlasBackdrop(points, w, h, pad)
    } catch {
      return null
    }
  }
}
