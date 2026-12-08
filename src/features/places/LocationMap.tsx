import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef, useState } from 'react'
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet'
import ui from '../../components/ui.module.css'
import { roundCoord, wrapLng } from './placeRules'
import styles from './LocationMap.module.css'

export interface LatLng {
  lat: number
  lng: number
}

export const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
export const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자'

/** 핀이 없고 근처 장소도 없을 때 처음 보여 줄 곳 (한국·일본이 함께 보이게) */
const START: LatLng = { lat: 36, lng: 132 }

const pinIcon = L.divIcon({
  className: styles.pin,
  html: '<span></span>',
  iconSize: [28, 28],
  iconAnchor: [14, 28],
})

interface LocationMapProps {
  pin: LatLng | null
  /** 핀이 없을 때 처음 보여 줄 곳 (같은 여행의 다른 장소) */
  near: LatLng | null
  onPick: (at: LatLng) => void
}

function ClickToPin({ onPick }: { onPick: (at: LatLng) => void }) {
  useMapEvents({
    click(e) {
      onPick({ lat: roundCoord(e.latlng.lat), lng: roundCoord(wrapLng(e.latlng.lng)) })
    },
  })
  return null
}

/**
 * 핀 꽂는 지도 (PRD F-09): 지도를 누르면 그 자리에 핀을 꽂습니다.
 * 키보드는 지도에서 화살표로 옮기고 +·-로 확대한 뒤 "가운데에 핀 꽂기"를 누릅니다.
 */
export default function LocationMap({ pin, near, onPick }: LocationMapProps) {
  const [map, setMap] = useState<L.Map | null>(null)
  const picked = useRef<LatLng | null>(null)

  function pick(at: LatLng) {
    picked.current = at
    onPick(at)
  }

  // 검색으로 고른 핀이면 그곳으로 옮깁니다 (지도를 눌러 꽂은 핀은 화면을 그대로 둡니다)
  useEffect(() => {
    if (!map || !pin) return
    const p = picked.current
    if (p && p.lat === pin.lat && p.lng === pin.lng) return
    map.setView(pin, Math.max(map.getZoom(), 15))
  }, [map, pin])

  // 지도 상자에 이름을 붙여 화면 낭독기가 알 수 있게 합니다
  useEffect(() => {
    if (!map) return
    const el = map.getContainer()
    el.setAttribute('role', 'application')
    el.setAttribute(
      'aria-label',
      '핀 꽂는 지도. 화살표로 옮기고 +, -로 확대·축소한 뒤 가운데에 핀 꽂기 버튼을 눌러요',
    )
  }, [map])

  const start = pin ?? near
  return (
    <div className={styles.wrap}>
      <div className={styles.box}>
        <MapContainer
          ref={setMap}
          className={styles.map}
          center={start ?? START}
          zoom={pin ? 15 : near ? 13 : 4}
          scrollWheelZoom={false}
        >
          <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
          <ClickToPin onPick={pick} />
          {pin && <Marker position={pin} icon={pinIcon} keyboard={false} />}
        </MapContainer>
        <span className={styles.cross} aria-hidden="true" />
      </div>
      <button
        type="button"
        className={ui.btnGhost}
        disabled={!map}
        onClick={() => {
          if (!map) return
          const c = map.getCenter()
          pick({ lat: roundCoord(c.lat), lng: roundCoord(wrapLng(c.lng)) })
        }}
      >
        가운데에 핀 꽂기
      </button>
    </div>
  )
}
