import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { Icon } from '../../components/icons/Icon'
import { ICON_PATHS } from '../../components/icons/iconPaths'
import type { AtlasRegion, AtlasShape } from './atlasGeo'
import { layoutLabels, layoutMarks, markBox, type Box } from './labelLayout'
import {
  compareVisitsDesc,
  fillOpacity,
  regionFill,
  stampJitter,
  stampYear,
  stickerOf,
  type FillColor,
  type Mark,
  type Visit,
} from './recordRules'
import styles from './RecordsPage.module.css'

interface AtlasMapProps {
  shape: AtlasShape
  /** 지역 코드 → 방문 기록 (최근순) */
  byRegion: Map<string, Visit[]>
  mark: Mark
  /** 지도 전체의 색칠 색 (기록에서 색을 고르지 않은 지역) */
  fill: FillColor
  selected: string | null
  label: string
  /** 손가락으로 벌려 확대하고 끌어 옮기기, 확대 단추 (우리나라·세계 지도) */
  zoomable?: boolean
  /** 지역 이름: 모두 보이기, 또는 다녀온 곳·고른 곳만 (지역이 많은 지도). 도시 점의 이름은 늘 보입니다 */
  labels?: 'all' | 'visited'
  /** 처음 보여 줄 범위 (지도 좌표). 바꾸려면 key를 바꿔 새로 그립니다 (일본 지도의 지방 바로가기) */
  focus?: { x0: number; y0: number; x1: number; y1: number } | null
  onSelect: (code: string) => void
}

/** 확대 상태: 배율 z와 옮긴 거리(지도 좌표) */
interface View {
  z: number
  tx: number
  ty: number
}
const HOME: View = { z: 1, tx: 0, ty: 0 }
const Z_MAX = 8
/** 이만큼(화면 px) 움직이면 누르기가 아니라 끌기로 봅니다 */
const DRAG_PX = 6

/**
 * 그림 지도 (DESIGN.md 4.9.6): 경계만 그린 SVG와 고른 방식의 표시.
 * 지도는 마우스·손가락으로 누르는 곳이고, 키보드·화면 낭독기는 같은 일을 하는 지역 목록을 씁니다.
 * 확대해도 경계선 굵기와 표시 크기는 그대로이고, 위치만 따라갑니다.
 */
export function AtlasMap({
  shape,
  byRegion,
  mark,
  fill,
  selected,
  label,
  zoomable = false,
  labels = 'all',
  focus = null,
  onSelect,
}: AtlasMapProps) {
  const visited = shape.regions.filter((r) => byRegion.has(r.code))
  // 경계가 있는 지역과 점으로 그리는 도시 (일본 지도)
  const areas = shape.regions.filter((r) => !r.parent)
  const points = shape.regions.filter((r) => r.parent)
  // 지역 칠하기에는 그 지역의 기록에 더해 안에 있는 도시의 기록도 셉니다 (도시를 다녀오면 현도 다녀온 곳)
  const areaVisits = new Map<string, Visit[]>()
  for (const r of areas)
    if (byRegion.has(r.code)) areaVisits.set(r.code, [...byRegion.get(r.code)!])
  for (const p of points) {
    const list = byRegion.get(p.code)
    if (!list) continue
    areaVisits.set(p.parent!, [...(areaVisits.get(p.parent!) ?? []), ...list])
  }
  if (points.length) for (const list of areaVisits.values()) list.sort(compareVisitsDesc)
  const svgRef = useRef<SVGSVGElement>(null)
  const screenK = useMarkScale(svgRef, shape.width, shape.height)
  const k = screenK * shape.markSize
  const chosen = shape.regions.find((r) => r.code === selected)
  const { view, zoomBy, reset, handlers, dragged } = useZoom(svgRef, shape, zoomable, focus)
  const at = (r: AtlasRegion) => ({ x: r.x * view.z + view.tx, y: r.y * view.z + view.ty })
  const named =
    labels === 'all'
      ? shape.regions
      : shape.regions.filter((r) => byRegion.has(r.code) || r === chosen || r.parent)
  // 도시 점은 지도의 표시 배율과 상관없이 화면에서 보이고 누르기 쉬운 크기로 그리고, 이름은 점 둘레에 둡니다
  const dotR = 4 * screenK
  const dot: Box = { left: -dotR - 1, top: -dotR - 1, right: dotR + 1, bottom: dotR + 1 }
  // 가까운 이름표가 서로, 또는 도장·핀·스티커와 겹치면 고른 곳·다녀온 곳·넓은 지역을 먼저 보이고,
  // 나머지는 옆으로 밀거나 숨깁니다. 확대하면 지역 사이가 벌어져 숨었던 이름이 다시 보입니다.
  const box = mark === 'fill' ? undefined : markBox(mark, k)
  // 표시끼리 겹치면 조금 밀고, 그래도 겹치면 작은 지역의 표시를 숨깁니다 (색칠은 표시가 없음)
  const markSpots = box
    ? layoutMarks(
        visited.map((r) => ({ code: r.code, ...at(r), chosen: r === chosen, area: r.area })),
        box,
      )
    : new Map<string, { x: number; y: number }>()
  // 표시를 숨긴 다녀온 곳은 이름도 숨깁니다 (붐비는 곳이라 이름만 엉뚱한 자리로 밀리지 않게)
  const markHidden = (r: AtlasRegion) => !!box && byRegion.has(r.code) && !markSpots.has(r.code)
  const spots = layoutLabels(
    // named에는 다녀온 곳이 모두 들어 있어, 보이는 모든 표시를 피해 놓습니다
    named
      .filter((r) => !markHidden(r))
      .map((r) => {
        const m = markSpots.get(r.code)
        return {
          code: r.code,
          text: r.name,
          // 표시가 있으면 (민 자리의) 표시 둘레, 먼저 아래에 이름을 둡니다
          ...(m ?? at(r)),
          rank: r === chosen ? 2 : byRegion.has(r.code) ? 1 : 0,
          area: r.area,
          mark: m ? box : r.parent ? dot : undefined,
        }
      }),
    shape.width,
    shape.height,
  )
  return (
    <div className={styles.mapBox}>
      {/* 확대 단추는 지도를 가리지 않도록 지도 위 따로 한 줄에 둡니다 (스마트폰의 납작한 세계 지도) */}
      {zoomable && (
        <div className={styles.zoomBtns} role="group" aria-label="지도 확대">
          <button
            type="button"
            aria-label="확대"
            disabled={view.z >= Z_MAX}
            onClick={() => zoomBy(2)}
          >
            <Icon name="plus" size={18} />
          </button>
          <button
            type="button"
            aria-label="축소"
            disabled={view.z <= 1}
            onClick={() => zoomBy(0.5)}
          >
            <Icon name="minus" size={18} />
          </button>
          <button type="button" aria-label="처음 크기로" disabled={view.z <= 1} onClick={reset}>
            <Icon name="fit" size={18} />
          </button>
        </div>
      )}
      <svg
        ref={svgRef}
        className={styles.map}
        viewBox={`0 0 ${shape.width} ${shape.height}`}
        role="img"
        aria-label={label}
        data-mark={mark}
        data-zoom={zoomable ? view.z.toFixed(2) : undefined}
        data-zoomed={view.z > 1 || undefined}
        {...handlers}
      >
        <g transform={`translate(${view.tx} ${view.ty}) scale(${view.z})`}>
          <g className={styles.regions}>
            {areas.map((r) => (
              <path
                key={r.code}
                d={r.d}
                data-region={r.code}
                data-visited={areaVisits.has(r.code) || undefined}
                onClick={() => {
                  if (!dragged()) onSelect(r.code)
                }}
              >
                <title>{r.name}</title>
              </path>
            ))}
          </g>
          {mark === 'fill' && (
            <g className={styles.fillLayer}>
              {areas
                .filter((r) => areaVisits.has(r.code))
                .map((r) => {
                  const list = areaVisits.get(r.code)!
                  return (
                    <path
                      key={r.code}
                      d={r.d}
                      data-fill-for={r.code}
                      style={{ fill: regionFill(list, fill) }}
                      fillOpacity={fillOpacity(list.length)}
                    />
                  )
                })}
            </g>
          )}
          {chosen && !chosen.parent && (
            <path className={styles.chosen} d={chosen.d} data-chosen="" />
          )}
        </g>
        {points.length > 0 && (
          // 도시 점: 확대해도 크기는 그대로, 손가락으로 누르기 쉽게 보이지 않는 넓은 원을 겹쳐 둡니다
          <g className={styles.cities}>
            {points.map((r) => {
              const p = at(r)
              const list = byRegion.get(r.code)
              return (
                <g
                  key={r.code}
                  data-city={r.code}
                  data-visited={!!list || undefined}
                  transform={`translate(${p.x} ${p.y})`}
                  onClick={() => {
                    if (!dragged()) onSelect(r.code)
                  }}
                >
                  <title>{r.name}</title>
                  <circle className={styles.cityHit} r={14 * screenK} />
                  <circle
                    className={styles.cityDot}
                    r={list ? dotR * 1.3 : dotR}
                    style={list && mark === 'fill' ? { fill: regionFill(list, fill) } : undefined}
                  />
                  {r === chosen && (
                    <circle className={styles.chosen} r={dotR * 2.4} data-chosen="" />
                  )}
                </g>
              )
            })}
          </g>
        )}
        <g className={styles.labels}>
          {named.map((r) => {
            const p = spots.get(r.code)
            return (
              p && (
                <text key={r.code} x={p.x} y={p.y} data-label={r.code}>
                  {r.name}
                </text>
              )
            )
          })}
        </g>
        {mark !== 'fill' && (
          <g className={styles.marks}>
            {visited.map((r) => {
              const p = markSpots.get(r.code)
              return (
                p && (
                  <RegionMark
                    key={r.code}
                    region={{ ...r, ...p }}
                    visits={byRegion.get(r.code)!}
                    mark={mark}
                    k={k}
                  />
                )
              )
            })}
          </g>
        )}
      </svg>
    </div>
  )
}

/** 범위(지도 좌표)가 여백을 조금 두고 꽉 차 보이는 확대 상태 */
function focusView(
  b: { x0: number; y0: number; x1: number; y1: number },
  w: number,
  h: number,
): View {
  const z = Math.min(Z_MAX, Math.max(1, 0.85 * Math.min(w / (b.x1 - b.x0), h / (b.y1 - b.y0))))
  const cx = (b.x0 + b.x1) / 2
  const cy = (b.y0 + b.y1) / 2
  return clampView({ z, tx: w / 2 - cx * z, ty: h / 2 - cy * z }, w, h)
}

/** 지도가 화면 밖으로 다 빠져나가지 않도록 옮긴 거리를 막습니다 */
function clampView(v: View, w: number, h: number): View {
  const z = Math.min(Z_MAX, Math.max(1, v.z))
  return {
    z,
    tx: Math.min(0, Math.max(w * (1 - z), v.tx)),
    ty: Math.min(0, Math.max(h * (1 - z), v.ty)),
  }
}

/**
 * 확대·이동: 한 손가락(마우스)으로 끌어 옮기고, 두 손가락으로 벌려 확대합니다.
 * 누르기와 헷갈리지 않도록 조금 움직인 뒤에야 끌기로 보고, 그때 포인터를 붙잡습니다
 * (처음부터 붙잡으면 지역 누르기가 지도 전체 누르기로 바뀝니다).
 */
function useZoom(
  ref: RefObject<SVGSVGElement | null>,
  shape: AtlasShape,
  enabled: boolean,
  focus: AtlasMapProps['focus'],
) {
  const { width: w, height: h } = shape
  const [view, setView] = useState(() => (focus ? focusView(focus, w, h) : HOME))
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{
    start: View
    x: number
    y: number
    dist: number
    moved: boolean
  } | null>(null)
  const wasDrag = useRef(false)

  /** 화면 좌표 → 지도 좌표 (viewBox). 지도가 칸보다 납작하거나 길면 양옆·위아래 여백을 빼고 셉니다 */
  const toMap = (cx: number, cy: number) => {
    const svg = ref.current!
    const p = new DOMPoint(cx, cy).matrixTransform(svg.getScreenCTM()!.inverse())
    return { x: p.x, y: p.y }
  }
  /** 지도 좌표 (x, y)를 그 자리에 두고 배율을 바꿉니다 */
  const zoomAt = (from: View, z: number, x: number, y: number): View => {
    const nz = Math.min(Z_MAX, Math.max(1, z))
    const r = nz / from.z
    return clampView({ z: nz, tx: x - (x - from.tx) * r, ty: y - (y - from.ty) * r }, w, h)
  }

  const begin = () => {
    const pts = [...pointers.current.values()]
    const mid =
      pts.length > 1 ? { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 } : pts[0]
    const dist = pts.length > 1 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0
    gesture.current = { start: view, ...mid, dist, moved: gesture.current?.moved ?? false }
  }

  const handlers = enabled
    ? {
        onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return
          if (pointers.current.size === 0) wasDrag.current = false
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (pointers.current.size === 1) gesture.current = null
          begin()
        },
        onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
          const g = gesture.current
          if (!g || !pointers.current.has(e.pointerId)) return
          pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          const pts = [...pointers.current.values()]
          if (pts.length > 1) {
            const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
            const m = toMap(mid.x, mid.y)
            const s = toMap(g.x, g.y)
            const zoomed = zoomAt(g.start, (g.start.z * dist) / (g.dist || 1), s.x, s.y)
            g.moved = true
            wasDrag.current = true
            setView(
              clampView({ ...zoomed, tx: zoomed.tx + m.x - s.x, ty: zoomed.ty + m.y - s.y }, w, h),
            )
            return
          }
          if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < DRAG_PX) return
          if (!g.moved) e.currentTarget.setPointerCapture(e.pointerId)
          g.moved = true
          wasDrag.current = true
          const a = toMap(g.x, g.y)
          const b = toMap(e.clientX, e.clientY)
          setView(
            clampView({ ...g.start, tx: g.start.tx + b.x - a.x, ty: g.start.ty + b.y - a.y }, w, h),
          )
        },
        onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
          pointers.current.delete(e.pointerId)
          if (pointers.current.size > 0) begin()
          else gesture.current = null
        },
        onPointerCancel: (e: PointerEvent<SVGSVGElement>) => {
          pointers.current.delete(e.pointerId)
          if (pointers.current.size === 0) gesture.current = null
        },
      }
    : {}

  return {
    view,
    handlers,
    /** 방금 끌기·벌리기였으면 true (그때는 지역 누르기로 치지 않음) */
    dragged: () => wasDrag.current,
    zoomBy: (f: number) => setView((v) => zoomAt(v, v.z * f, w / 2, h / 2)),
    reset: () => setView(HOME),
  }
}

/**
 * 지도가 작게 보이면(스마트폰) 지도와 함께 줄어든 표시를 키워, 화면에서 도장·핀이 너무 작지 않게 합니다.
 * 지도 한 칸이 화면 0.7px보다 작으면 1.5배로 그립니다.
 */
function useMarkScale(ref: RefObject<SVGSVGElement | null>, width: number, height: number): number {
  const [k, setK] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    // 높이를 막아 지도가 칸보다 작게 그려질 수 있어, 가로·세로 가운데 작은 배율을 씁니다
    const update = () =>
      setK(Math.min(el.clientWidth / width, el.clientHeight / height) < 0.7 ? 1.5 : 1)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, width, height])
  return k
}

function RegionMark({
  region,
  visits,
  mark,
  k,
}: {
  region: AtlasRegion
  visits: Visit[]
  mark: Mark
  k: number
}) {
  const { x, y } = region
  // 최근 3개만, 최근 것이 맨 위에 오도록 오래된 것부터 그립니다
  const top = visits.slice(0, 3).reverse()
  if (mark === 'stamp')
    return (
      <g data-mark-for={region.code}>
        {top.map((v) => {
          const j = stampJitter(v.id)
          return (
            <g
              key={v.id}
              className={styles.stamp}
              transform={`translate(${x + j.dx * k} ${y + j.dy * k}) rotate(${j.rotate}) scale(${k})`}
            >
              <circle r={15} />
              <circle r={11.5} className={styles.stampInner} />
              <text y={3.5}>{stampYear(v)}</text>
            </g>
          )
        })}
      </g>
    )
  if (mark === 'pin')
    return (
      <g
        data-mark-for={region.code}
        className={styles.pin}
        transform={`translate(${x} ${y}) scale(${k})`}
      >
        <path d="M0 0C-2-6-9-9-9-15A9 9 0 1 1 9-15C9-9 2-6 0 0z" />
        <circle cy={-15} r={3} className={styles.pinDot} />
        {visits.length > 1 && (
          <g className={styles.badge} transform="translate(9 -25)">
            <circle r={8} />
            <text y={3.5}>{visits.length}</text>
          </g>
        )}
      </g>
    )
  return (
    <g data-mark-for={region.code}>
      {top.map((v, i) => {
        const shift = (i - (top.length - 1) / 2) * 10 * k
        return (
          <g
            key={v.id}
            className={styles.sticker}
            transform={`translate(${x + shift} ${y}) rotate(${shift / k}) scale(${k})`}
          >
            <circle r={14} />
            <svg x={-9} y={-9} width={18} height={18} viewBox="0 0 24 24">
              <path d={ICON_PATHS[stickerOf(v)]} />
            </svg>
          </g>
        )
      })}
    </g>
  )
}
