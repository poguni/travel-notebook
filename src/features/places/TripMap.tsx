import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link } from 'react-router'
import type { Plan } from '../plans/planRules'
import { TILE_ATTRIBUTION, TILE_URL } from './osm'
import { timeLabel, type DayRoute } from './placeRules'
import styles from './TripMap.module.css'

interface TripMapProps {
  routes: DayRoute[]
  /** 핀 → 그날 쪽 링크의 앞부분 (/trips/:id) */
  base: string
  /** 보이는 핀이 바뀌면(날짜 고르기) 다시 맞춥니다 */
  fitKey: string
  /** 장소마다 연결한 일정 (핀 설명에 함께 보여 줍니다) */
  plans?: Map<string, Plan[]>
}

function pinIcon(n: number, color: string) {
  return L.divIcon({
    className: styles.pin,
    html: `<span style="background:${color}" aria-hidden="true">${n}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  })
}

/** 보이는 핀이 모두 들어오게 지도를 맞춥니다 */
function FitPins({ routes, fitKey }: { routes: DayRoute[]; fitKey: string }) {
  const map = useMap()
  useEffect(() => {
    const points = routes.flatMap((r) => r.pins.map((p) => [p.lat, p.lng] as [number, number]))
    if (points.length === 0) return
    map.fitBounds(points, { padding: [36, 36], maxZoom: 15 })
    // 핀 목록이 바뀔 때마다가 아니라, 처음과 날짜를 고를 때만 맞춥니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, fitKey])
  return null
}

/**
 * 여행 지도 (PRD F-09): 모든 핀을 날짜별 색으로 꽂고, 날짜마다 방문 순서대로 점선을 잇습니다.
 * 핀을 누르면(키보드는 Tab·Enter) 장소 정보와 그날 쪽으로 가는 링크를 보여 줍니다.
 */
export default function TripMap({ routes, base, fitKey, plans }: TripMapProps) {
  return (
    <div className={styles.box}>
      <MapContainer
        className={styles.map}
        center={{ lat: 36, lng: 132 }}
        zoom={4}
        scrollWheelZoom={false}
        ref={(map) => {
          const el = map?.getContainer()
          el?.setAttribute('role', 'region')
          el?.setAttribute('aria-label', '여행 지도. 핀은 Tab으로 고르고 Enter로 열어요')
        }}
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <FitPins routes={routes} fitKey={fitKey} />
        {routes.map((r) =>
          r.pins.length > 1 ? (
            <Polyline
              key={`line-${r.dayId}`}
              positions={r.pins.map((p) => [p.lat, p.lng])}
              pathOptions={{ color: r.color, weight: 3, dashArray: '6 7', opacity: 0.85 }}
            />
          ) : null,
        )}
        {routes.flatMap((r) =>
          r.pins.map((p) => {
            const linked = plans?.get(p.place.id) ?? []
            const label = `DAY ${r.index + 1} · ${p.n}번째 ${p.place.name}${
              linked.length > 0 ? ` · 일정 ${linked.length}개` : ''
            }`
            return (
              <Marker
                key={p.place.id}
                position={[p.lat, p.lng]}
                icon={pinIcon(p.n, r.color)}
                title={label}
                // 핀 안의 숫자 대신 날짜·순서·이름으로 읽히게 합니다
                eventHandlers={{
                  add: (e) =>
                    (e.target as L.Marker).getElement()?.setAttribute('aria-label', label),
                }}
              >
                <Popup>
                  <div className={styles.popup}>
                    <b>{p.place.name}</b>
                    <span className="num">
                      DAY {r.index + 1} · {p.n}번째
                      {p.place.visit_time ? ` · ${timeLabel(p.place.visit_time)}` : ''}
                    </span>
                    {p.place.memo && <span className={styles.memo}>{p.place.memo}</span>}
                    {linked.length > 0 && (
                      <ul className={styles.plans} aria-label="연결한 일정">
                        {linked.map((plan) => (
                          <li key={plan.id} className="num">
                            {plan.done ? '✓ ' : ''}
                            {plan.time ? `${timeLabel(plan.time)} ` : ''}
                            {plan.title}
                          </li>
                        ))}
                      </ul>
                    )}
                    <Link to={`${base}/days/${r.date}`}>DAY {r.index + 1} 쪽 펼치기</Link>
                  </div>
                </Popup>
              </Marker>
            )
          }),
        )}
      </MapContainer>
    </div>
  )
}
