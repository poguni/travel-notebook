import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect } from 'react'
import { MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from 'react-leaflet'
import { Link } from 'react-router'
import { useSignedUrls } from '../days/api'
import { clockTime } from '../days/dayRules'
import type { Plan } from '../plans/planRules'
import { TILE_ATTRIBUTION, TILE_URL } from './osm'
import { timeLabel, type DayRoute, type PhotoPin } from './placeRules'
import styles from './TripMap.module.css'

interface TripMapProps {
  routes: DayRoute[]
  /** 핀 → 그날 쪽 링크의 앞부분 (/trips/:id) */
  base: string
  /** 보이는 핀이 바뀌면(날짜 고르기) 다시 맞춥니다 */
  fitKey: string
  /** 장소마다 연결한 일정 (핀 설명에 함께 보여 줍니다) */
  plans?: Map<string, Plan[]>
  /** 촬영 위치가 있는 사진 (사진 표시로 꽂습니다) */
  photos?: PhotoPin[]
}

/** 장소 이름처럼 사용자가 적은 글을 HTML에 넣을 때 태그로 읽히지 않게 바꿉니다 */
function escapeHtml(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )
}

/**
 * 번호 핀. 숫자는 그림으로 두고 화면 낭독기는 label을 읽습니다.
 * (aria-label로 이름을 붙이면 보이는 숫자가 이름에 없어 "보이는 글자와 이름 일치" 규칙에 어긋납니다)
 */
function pinIcon(n: number, color: string, label: string) {
  return L.divIcon({
    className: styles.pin,
    html: `<span style="background:${color}" aria-hidden="true">${n}</span><span class="sr-only">${escapeHtml(label)}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  })
}

/** 사진 표시: 날짜 색 테두리의 작은 썸네일. 화면 낭독기는 label을 읽습니다. */
function photoIcon(url: string | undefined, color: string, label: string) {
  const img = url ? `<img src="${escapeHtml(url)}" alt="" />` : ''
  return L.divIcon({
    className: styles.photo,
    html: `<span style="border-color:${color}" aria-hidden="true">${img}</span><span class="sr-only">${escapeHtml(label)}</span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
    popupAnchor: [0, -18],
  })
}

/** 사진 표시의 이름: "DAY 1 사진 · 오사카성 천수각 · 10:24" */
function photoLabel(p: PhotoPin): string {
  return [`DAY ${p.index + 1} 사진`, p.caption, p.takenAt && clockTime(p.takenAt)]
    .filter(Boolean)
    .join(' · ')
}

/** 보이는 핀과 사진이 모두 들어오게 지도를 맞춥니다 */
function FitPins({ points, fitKey }: { points: [number, number][]; fitKey: string }) {
  const map = useMap()
  useEffect(() => {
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
export default function TripMap({ routes, base, fitKey, plans, photos = [] }: TripMapProps) {
  const urls = useSignedUrls(photos.map((p) => p.thumbPath)).data
  const points = [
    ...routes.flatMap((r) => r.pins.map((p) => [p.lat, p.lng] as [number, number])),
    ...photos.map((p) => [p.lat, p.lng] as [number, number]),
  ]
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
        <FitPins points={points} fitKey={fitKey} />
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
                icon={pinIcon(p.n, r.color, label)}
                title={label}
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
        {photos.map((p) => {
          const label = photoLabel(p)
          const url = urls?.[p.thumbPath]
          return (
            <Marker
              key={`photo-${p.id}`}
              position={[p.lat, p.lng]}
              icon={photoIcon(url, p.color, label)}
              title={label}
            >
              <Popup>
                <div className={styles.popup}>
                  {url && <img className={styles.photoBig} src={url} alt={p.caption || '사진'} />}
                  {p.caption && <b>{p.caption}</b>}
                  <span className="num">
                    DAY {p.index + 1}
                    {p.takenAt ? ` · ${clockTime(p.takenAt)}` : ''}
                  </span>
                  <Link to={`${base}/days/${p.date}`}>DAY {p.index + 1} 쪽 펼치기</Link>
                </div>
              </Popup>
            </Marker>
          )
        })}
      </MapContainer>
    </div>
  )
}
