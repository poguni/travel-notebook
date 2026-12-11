import { Link } from 'react-router'
import { miniLayout, type Place } from './placeRules'
import styles from './MiniRoute.module.css'

interface MiniRouteProps {
  /** 그날 장소 (방문 순서대로). 위치가 없는 장소도 번호는 셉니다 */
  places: Place[]
  /** 누르면 갈 곳 (지도 화면에서 그날만) */
  href: string
  label: string
}

/**
 * 오늘의 동선 작은 지도 (DESIGN.md 4.8): 방문 순서대로 번호 핀을 꽂고 점선으로 잇습니다.
 * 실제 지도 대신 좌표를 상자에 맞춘 그림이라 타일을 불러오지 않습니다. 마지막 장소의 핀은 `--accent` 색입니다.
 */
export function MiniRoute({ places, href, label }: MiniRouteProps) {
  const pins = places.flatMap((p, i) =>
    p.lat !== null && p.lng !== null ? [{ n: i + 1, lat: p.lat, lng: p.lng, id: p.id }] : [],
  )
  if (pins.length === 0) return null
  const spots = miniLayout(pins)
  const route = spots.map((s, i) => `${i ? 'L' : 'M'}${s.x} ${s.y}`).join(' ')

  return (
    <Link to={href} className={styles.box}>
      {/* 핀 숫자는 그림으로 두고 이 문장으로 읽습니다 (aria-label이면 보이는 숫자와 이름이 어긋남) */}
      <span className="sr-only">{label}</span>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className={styles.road} d="M0 78 Q25 62 50 74 T100 66" />
        {pins.length > 1 && <path className={styles.route} d={route} />}
      </svg>
      {pins.map((p, i) => (
        <span
          key={p.id}
          className={`${styles.pin} num`}
          data-last={i === pins.length - 1 ? '' : undefined}
          style={{ left: `${spots[i].x}%`, top: `${spots[i].y}%` }}
          aria-hidden="true"
        >
          <span>{p.n}</span>
        </span>
      ))}
    </Link>
  )
}
