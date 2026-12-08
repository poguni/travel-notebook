import { Suspense, lazy, useId, useState } from 'react'
import ui from '../../components/ui.module.css'
import { searchPlaces, type GeoResult } from '../../lib/nominatim'
import type { LatLng } from './LocationMap'
import styles from './LocationField.module.css'

const LocationMap = lazy(() => import('./LocationMap'))

interface LocationFieldProps {
  pin: LatLng | null
  near: LatLng | null
  /** 검색어가 비었을 때 장소 이름으로 찾습니다 */
  name: string
  onChange: (pin: LatLng | null, result?: GeoResult) => void
}

type SearchState =
  { kind: 'idle' } | { kind: 'busy' } | { kind: 'done'; results: GeoResult[] } | { kind: 'error' }

/**
 * 장소 위치 (PRD F-09): 지도에 핀을 꽂거나, 이름으로 찾아 고릅니다.
 * 검색은 "찾기" 버튼(또는 Enter)을 누를 때만 하고 자동 완성은 없습니다.
 */
export function LocationField({ pin, near, name, onChange }: LocationFieldProps) {
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState<SearchState>({ kind: 'idle' })
  const [chosen, setChosen] = useState<string | null>(null)
  const queryId = useId()
  const hintId = useId()

  async function find() {
    const q = query.trim() || name.trim()
    if (!q || search.kind === 'busy') return
    if (!query.trim()) setQuery(q)
    setSearch({ kind: 'busy' })
    try {
      setSearch({ kind: 'done', results: await searchPlaces(q) })
    } catch {
      setSearch({ kind: 'error' })
    }
  }

  return (
    <fieldset className={styles.box}>
      <legend className={ui.label}>위치 (선택)</legend>

      <div className={styles.search}>
        <label className="sr-only" htmlFor={queryId}>
          위치 검색어
        </label>
        <input
          id={queryId}
          type="search"
          className={ui.input}
          placeholder={name.trim() || '예: 오사카성'}
          aria-describedby={hintId}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            // 양식을 저장하지 않고 찾기만 합니다
            if (e.key === 'Enter') {
              e.preventDefault()
              void find()
            }
          }}
        />
        <button
          type="button"
          className={ui.btnGhost}
          disabled={search.kind === 'busy'}
          onClick={() => void find()}
        >
          {search.kind === 'busy' ? '찾는 중…' : '찾기'}
        </button>
      </div>
      <span id={hintId} className={ui.hint}>
        OpenStreetMap에서 찾아요. 비워 두면 장소 이름으로 찾아요.
      </span>

      <div role="status" className={styles.status}>
        {search.kind === 'done' &&
          search.results.length === 0 &&
          '찾은 곳이 없어요. 지도를 눌러 핀을 꽂아 주세요.'}
        {search.kind === 'done' &&
          search.results.length > 0 &&
          `${search.results.length}곳을 찾았어요.`}
        {search.kind === 'error' &&
          '찾지 못했어요. 잠시 뒤 다시 찾거나 지도를 눌러 핀을 꽂아 주세요.'}
      </div>
      {search.kind === 'done' && search.results.length > 0 && (
        <ul className={styles.results} aria-label="찾은 곳">
          {search.results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                className={styles.result}
                aria-pressed={chosen === r.id}
                onClick={() => {
                  setChosen(r.id)
                  onChange({ lat: r.lat, lng: r.lng }, r)
                }}
              >
                <b>{r.name}</b>
                <span>{r.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Suspense fallback={<p className={styles.status}>지도를 불러오는 중…</p>}>
        <LocationMap
          pin={pin}
          near={near}
          onPick={(at) => {
            setChosen(null)
            onChange(at)
          }}
        />
      </Suspense>

      <div className={styles.pinRow}>
        <span className={`${styles.coord} num`}>
          {pin ? `핀: ${pin.lat.toFixed(5)}, ${pin.lng.toFixed(5)}` : '아직 핀이 없어요.'}
        </span>
        {pin && (
          <button
            type="button"
            className={ui.btnGhost}
            onClick={() => {
              setChosen(null)
              onChange(null)
            }}
          >
            핀 빼기
          </button>
        )}
      </div>
    </fieldset>
  )
}
