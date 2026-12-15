import { useEffect, useRef, useState, type RefObject } from 'react'
import { ICON_PATHS } from '../../components/icons/iconPaths'
import type { AtlasRegion, AtlasShape } from './atlasGeo'
import {
  fillOpacity,
  stampJitter,
  stampYear,
  stickerOf,
  type Mark,
  type Visit,
} from './recordRules'
import styles from './RecordsPage.module.css'

interface AtlasMapProps {
  shape: AtlasShape
  /** 지역 코드 → 방문 기록 (최근순) */
  byRegion: Map<string, Visit[]>
  mark: Mark
  /** 색칠 색 (CSS 색 값) */
  fill: string
  selected: string | null
  label: string
  onSelect: (code: string) => void
}

/**
 * 그림 지도 (DESIGN.md 4.9.6): 경계만 그린 SVG와 고른 방식의 표시.
 * 지도는 마우스·손가락으로 누르는 곳이고, 키보드·화면 낭독기는 같은 일을 하는 지역 목록을 씁니다.
 */
export function AtlasMap({
  shape,
  byRegion,
  mark,
  fill,
  selected,
  label,
  onSelect,
}: AtlasMapProps) {
  const visited = shape.regions.filter((r) => byRegion.has(r.code))
  const svgRef = useRef<SVGSVGElement>(null)
  const k = useMarkScale(svgRef, shape.width)
  const chosen = shape.regions.find((r) => r.code === selected)
  return (
    <svg
      ref={svgRef}
      className={styles.map}
      viewBox={`0 0 ${shape.width} ${shape.height}`}
      role="img"
      aria-label={label}
      data-mark={mark}
    >
      <g className={styles.regions}>
        {shape.regions.map((r) => (
          <path
            key={r.code}
            d={r.d}
            data-region={r.code}
            data-visited={byRegion.has(r.code) || undefined}
            onClick={() => onSelect(r.code)}
          >
            <title>{r.name}</title>
          </path>
        ))}
      </g>
      {mark === 'fill' && (
        <g className={styles.fillLayer} style={{ fill }}>
          {visited.map((r) => (
            <path key={r.code} d={r.d} fillOpacity={fillOpacity(byRegion.get(r.code)!.length)} />
          ))}
        </g>
      )}
      {chosen && <path className={styles.chosen} d={chosen.d} />}
      <g className={styles.labels}>
        {shape.regions.map((r) => (
          <text
            key={r.code}
            x={r.x}
            y={byRegion.has(r.code) && mark !== 'fill' ? r.y + 26 : r.y + 4}
          >
            {r.name}
          </text>
        ))}
      </g>
      {mark !== 'fill' && (
        <g className={styles.marks}>
          {visited.map((r) => (
            <RegionMark key={r.code} region={r} visits={byRegion.get(r.code)!} mark={mark} k={k} />
          ))}
        </g>
      )}
    </svg>
  )
}

/**
 * 지도가 작게 보이면(스마트폰) 지도와 함께 줄어든 표시를 키워, 화면에서 도장·핀이 너무 작지 않게 합니다.
 * 지도 한 칸이 화면 0.7px보다 작으면 1.5배로 그립니다.
 */
function useMarkScale(ref: RefObject<SVGSVGElement | null>, width: number): number {
  const [k, setK] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => setK(el.clientWidth / width < 0.7 ? 1.5 : 1)
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, width])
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
