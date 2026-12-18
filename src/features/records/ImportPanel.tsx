import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ui from '../../components/ui.module.css'
import type { ShelfTrip } from '../trips/api'
import { importVisits, recordKeys, useAtlas, useTripPoints, type VisitInput } from './api'
import { locateSpot } from './atlasGeo'
import {
  ATLASES,
  dateFromIso,
  importCandidates,
  type ImportCandidate,
  type Visit,
} from './recordRules'
import styles from './RecordsPage.module.css'

/**
 * 여행에서 불러오기 (PRD 4.17): 여행 한 권의 장소·사진 위치로 다녀온 지역을 찾아 체크 목록으로 보여 주고,
 * 고른 지역만 여행 시작일·여행 연결로 기록합니다. 이미 이 여행으로 기록한 지역은 빼고 보여 줍니다.
 */
export function ImportPanel({
  trips,
  visits,
  initialTrip,
  onDone,
  onClose,
}: {
  trips: ShelfTrip[]
  visits: Visit[]
  initialTrip: string | null
  onDone: (message: string) => void
  onClose: () => void
}) {
  const id = useId()
  // 여행 목록이 늦게 와도 표지에서 넘겨준 여행이 골라지도록, 직접 고르기 전에는 넘겨준 값을 씁니다
  const [picked, setPicked] = useState<string | null>(null)
  const tripId = picked ?? (trips.some((t) => t.id === initialTrip) ? initialTrip! : '')
  const titleRef = useRef<HTMLHeadingElement>(null)
  // 여행 표지에서 넘어오면 (스마트폰에서는 지도 아래에 있는) 이 칸을 화면에 보여 줍니다
  useEffect(() => {
    if (initialTrip && initialTrip !== 'new')
      titleRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [initialTrip])
  const sorted = [...trips].sort((a, b) => b.start_date.localeCompare(a.start_date))
  const trip = trips.find((t) => t.id === tripId) ?? null
  return (
    <>
      <h2 ref={titleRef} className={styles.sideTitle}>
        여행에서 불러오기
      </h2>
      <p className={ui.hint}>
        여행 수첩의 장소와 사진 위치로 다녀온 지역을 찾아요. 날짜는 여행 첫날로 적혀요.
      </p>
      <div className={ui.field}>
        <label className={ui.label} htmlFor={`${id}-trip`}>
          여행
        </label>
        <select
          id={`${id}-trip`}
          className={ui.input}
          value={tripId}
          onChange={(e) => setPicked(e.target.value)}
        >
          <option value="">여행을 골라 주세요</option>
          {sorted.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} ({t.start_date.slice(0, 7).replace('-', '.')})
            </option>
          ))}
        </select>
      </div>
      {trip ? (
        <ImportList key={trip.id} trip={trip} visits={visits} onDone={onDone} onClose={onClose} />
      ) : (
        <div className={styles.formActions}>
          <button type="button" className={ui.btnGhost} onClick={onClose}>
            닫기
          </button>
        </div>
      )}
    </>
  )
}

function ImportList({
  trip,
  visits,
  onDone,
  onClose,
}: {
  trip: ShelfTrip
  visits: Visit[]
  onDone: (message: string) => void
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const seoul = useAtlas('seoul')
  const korea = useAtlas('korea')
  const japan = useAtlas('japan')
  const world = useAtlas('world')
  const points = useTripPoints(trip.id)
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const found = useMemo(() => {
    if (!seoul.data || !korea.data || !japan.data || !world.data || !points.data) return null
    const shapes = { seoul: seoul.data, korea: korea.data, japan: japan.data, world: world.data }
    const spots = points.data.map((p) => locateSpot(shapes, p.lng, p.lat))
    return {
      candidates: importCandidates(spots, visits, trip.id),
      outside: spots.filter((s) => !s).length,
      total: points.data.length,
    }
  }, [seoul.data, korea.data, japan.data, world.data, points.data, visits, trip.id])

  if (seoul.isError || korea.isError || japan.isError || world.isError || points.isError)
    return (
      <p className={ui.alert} role="alert">
        여행의 장소를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.
      </p>
    )
  if (!found) return <p role="status">장소를 살펴보는 중…</p>

  const keyOf = (c: ImportCandidate) => `${c.atlas}:${c.code}`
  const picked = found.candidates.filter((c) => !unchecked.has(keyOf(c)))

  async function save() {
    const date = dateFromIso(trip.start_date)
    const rows: VisitInput[] = picked.map((c) => ({
      atlas: c.atlas,
      region_code: c.code,
      year: date.year!,
      month: date.month,
      day: date.day,
      memo: null,
      companions: null,
      trip_id: trip.id,
      sticker: null,
      fill_color: null,
    }))
    setBusy(true)
    setError(null)
    try {
      await importVisits(rows)
      await queryClient.invalidateQueries({ queryKey: recordKeys.visits })
      onDone(`${trip.title}에서 ${rows.length}곳을 기록했어요.`)
    } catch {
      setError('기록하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
      setBusy(false)
    }
  }

  const empty =
    found.total === 0
      ? '이 여행에는 위치가 있는 장소나 사진이 없어요. 장소에 위치를 넣으면 불러올 수 있어요.'
      : found.candidates.length === 0 && found.outside < found.total
        ? '찾은 지역을 이 여행으로 모두 기록했어요.'
        : found.candidates.length === 0
          ? '지도에서 다녀온 지역을 찾지 못했어요.'
          : null

  return (
    <>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      {empty ? (
        <p className={ui.hint}>{empty}</p>
      ) : (
        <fieldset className={styles.importList}>
          <legend className={ui.label}>기록할 지역 ({found.candidates.length}곳)</legend>
          {found.candidates.map((c) => {
            const key = keyOf(c)
            return (
              <label key={key} className={styles.importItem}>
                <input
                  type="checkbox"
                  checked={!unchecked.has(key)}
                  onChange={(e) => {
                    const next = new Set(unchecked)
                    if (e.target.checked) next.delete(key)
                    else next.add(key)
                    setUnchecked(next)
                  }}
                />
                <span>
                  <b>{c.name}</b>
                  <small>
                    {ATLASES[c.atlas].label} 지도 · 장소·사진 {c.points}곳
                  </small>
                </span>
              </label>
            )
          })}
        </fieldset>
      )}
      {found.outside > 0 && (
        <p className={ui.hint}>
          바다 위처럼 지도에서 찾지 못한 장소·사진 {found.outside}곳은 뺐어요.
        </p>
      )}
      <div className={styles.formActions}>
        {!empty && (
          <button
            type="button"
            className={ui.btnPrimary}
            disabled={busy || picked.length === 0}
            onClick={() => void save()}
          >
            {busy ? '기록하는 중…' : `${picked.length}곳 기록하기`}
          </button>
        )}
        <button type="button" className={ui.btnGhost} disabled={busy} onClick={onClose}>
          닫기
        </button>
      </div>
    </>
  )
}
