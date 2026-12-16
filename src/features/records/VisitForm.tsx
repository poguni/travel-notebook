import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Icon } from '../../components/icons/Icon'
import ui from '../../components/ui.module.css'
import type { ShelfTrip } from '../trips/api'
import type { PhotoChange, VisitInput } from './api'
import {
  COMPANIONS_MAX,
  FILL_COLORS,
  MEMO_MAX,
  STICKERS,
  dateError,
  dateFromIso,
  daysInMonth,
  type AtlasName,
  type DateDraft,
  type Visit,
} from './recordRules'
import styles from './RecordsPage.module.css'

interface VisitFormProps {
  atlas: AtlasName
  regionCode: string
  regionName: string
  /** 고치는 기록 (없으면 새 기록) */
  visit: Visit | null
  /** 지금 사진의 썸네일 주소 (고칠 때) */
  photoUrl: string | undefined
  trips: ShelfTrip[]
  busy: boolean
  onSave: (input: VisitInput, photo: PhotoChange) => void
  onCancel: () => void
  onDelete: () => void
}

const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

/** 방문 기록 양식 (DESIGN.md 4.9.6): 날짜(연도 필수), 메모, 함께 간 사람, 여행 연결, 사진 1장, 스티커, 색칠 색 */
export function VisitForm(props: VisitFormProps) {
  const { atlas, regionCode, regionName, visit, photoUrl, trips, busy } = props
  const id = useId()
  const yearRef = useRef<HTMLInputElement>(null)
  const [date, setDate] = useState<DateDraft>(
    visit
      ? { year: visit.year, month: visit.month, day: visit.day }
      : { year: new Date().getFullYear(), month: null, day: null },
  )
  const [memo, setMemo] = useState(visit?.memo ?? '')
  const [companions, setCompanions] = useState(visit?.companions ?? '')
  const [tripId, setTripId] = useState(visit?.trip_id ?? '')
  const [sticker, setSticker] = useState(visit?.sticker ?? '')
  /** 색칠 색 ('' = 지도 색 따르기) */
  const [fillColor, setFillColor] = useState(visit?.fill_color ?? '')
  const [photo, setPhoto] = useState<PhotoChange>({ kind: 'keep' })
  const [preview, setPreview] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => yearRef.current?.focus(), [])
  // 새로 고른 사진의 미리보기 주소는 다 쓰면 돌려줍니다
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const maxDay = date.year && date.month ? daysInMonth(date.year, date.month) : 31
  const hasPhoto = photo.kind === 'replace' || (photo.kind === 'keep' && !!visit?.thumb_path)
  const shownPhoto = photo.kind === 'replace' ? preview : photo.kind === 'keep' ? photoUrl : null

  function pickTrip(next: string) {
    setTripId(next)
    const trip = trips.find((t) => t.id === next)
    if (trip) setDate(dateFromIso(trip.start_date))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const problem = dateError(date)
    if (problem) {
      setError(problem)
      yearRef.current?.focus()
      return
    }
    setError(null)
    props.onSave(
      {
        atlas,
        region_code: regionCode,
        year: date.year!,
        month: date.month,
        day: date.month ? date.day : null,
        memo: memo.trim() || null,
        companions: companions.trim() || null,
        trip_id: tripId || null,
        sticker: sticker || null,
        fill_color: fillColor || null,
      },
      photo,
    )
  }

  const num = (v: string) => (v === '' ? null : Number(v))

  return (
    <form className={styles.form} onSubmit={submit} aria-labelledby={`${id}-title`} noValidate>
      <h3 id={`${id}-title`} className={styles.formTitle}>
        {regionName} {visit ? '기록 고치기' : '기록 더하기'}
      </h3>

      <fieldset className={styles.dateRow}>
        <legend className={ui.label}>다녀온 날 (연도는 꼭, 월·일은 아는 만큼)</legend>
        <label className={styles.dateField}>
          <span>연도</span>
          <input
            ref={yearRef}
            className={ui.input}
            type="number"
            inputMode="numeric"
            min={1900}
            max={2100}
            required
            value={date.year ?? ''}
            aria-invalid={!!error || undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={(e) => setDate({ ...date, year: num(e.target.value) })}
          />
        </label>
        <label className={styles.dateField}>
          <span>월</span>
          <select
            className={ui.input}
            value={date.month ?? ''}
            onChange={(e) => {
              const month = num(e.target.value)
              setDate({ ...date, month, day: month ? date.day : null })
            }}
          >
            <option value="">모름</option>
            {MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}월
              </option>
            ))}
          </select>
        </label>
        <label className={styles.dateField}>
          <span>일</span>
          <select
            className={ui.input}
            value={date.day ?? ''}
            disabled={!date.month}
            onChange={(e) => setDate({ ...date, day: num(e.target.value) })}
          >
            <option value="">모름</option>
            {Array.from({ length: maxDay }, (_, i) => i + 1).map((d) => (
              <option key={d} value={d}>
                {d}일
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      {error && (
        <p id={`${id}-error`} className={ui.alert} role="alert">
          {error}
        </p>
      )}

      <div className={ui.field}>
        <label className={ui.label} htmlFor={`${id}-trip`}>
          여행 수첩 연결 (선택)
        </label>
        <select
          id={`${id}-trip`}
          className={ui.input}
          value={tripId}
          aria-describedby={`${id}-trip-hint`}
          onChange={(e) => pickTrip(e.target.value)}
        >
          <option value="">연결 안 함</option>
          {trips.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title} ({t.start_date.slice(0, 7).replace('-', '.')})
            </option>
          ))}
        </select>
        <span id={`${id}-trip-hint`} className={ui.hint}>
          여행을 고르면 날짜가 여행 첫날로 채워져요.
        </span>
      </div>

      <div className={ui.field}>
        <label className={ui.label} htmlFor={`${id}-memo`}>
          메모 (선택)
        </label>
        <input
          id={`${id}-memo`}
          className={ui.input}
          maxLength={MEMO_MAX}
          value={memo}
          placeholder="예: 벚꽃이 한창이던 날"
          onChange={(e) => setMemo(e.target.value)}
        />
      </div>

      <div className={ui.field}>
        <label className={ui.label} htmlFor={`${id}-with`}>
          함께 간 사람 (선택)
        </label>
        <input
          id={`${id}-with`}
          className={ui.input}
          maxLength={COMPANIONS_MAX}
          value={companions}
          placeholder="예: 가족, 친구 지민"
          onChange={(e) => setCompanions(e.target.value)}
        />
      </div>

      <div className={ui.field}>
        <span className={ui.label} id={`${id}-photo`}>
          사진 (선택, 1장)
        </span>
        <div className={styles.photoRow}>
          {shownPhoto && <img className={styles.photoThumb} src={shownPhoto} alt="고른 사진" />}
          <input
            id={`${id}-file`}
            className="sr-only"
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              setPhoto({ kind: 'replace', file })
              setPreview(URL.createObjectURL(file))
            }}
          />
          <label htmlFor={`${id}-file`} className={ui.btnGhost}>
            {hasPhoto ? '사진 바꾸기' : '사진 올리기'}
          </label>
          {hasPhoto && (
            <button
              type="button"
              className={ui.btnGhost}
              onClick={() => {
                setPhoto(visit?.thumb_path ? { kind: 'remove' } : { kind: 'keep' })
                setPreview(null)
              }}
            >
              사진 빼기
            </button>
          )}
        </div>
      </div>

      <fieldset className={styles.stickers}>
        <legend className={ui.label}>스티커 (스티커로 보기에서 붙어요)</legend>
        {STICKERS.map((s) => (
          <label key={s.value} className={styles.stickerPick} title={s.label}>
            <input
              type="radio"
              className="sr-only"
              name={`${id}-sticker`}
              value={s.value}
              checked={(sticker || 'plane') === s.value}
              onChange={() => setSticker(s.value)}
            />
            <Icon name={s.value} size={22} />
            <span className="sr-only">{s.label}</span>
          </label>
        ))}
      </fieldset>

      {/* 색칠로 보기에서 이 기록의 지역을 칠할 색. 가장 최근 기록의 색으로 칠해집니다 */}
      <fieldset className={styles.formColors} data-compact-targets="">
        <legend className={ui.label}>이 기록의 색 (색칠로 보기에서 칠해져요)</legend>
        {[{ value: '', label: '지도 색 따르기', color: null }, ...FILL_COLORS.slice(1)].map((c) => (
          <label key={c.value || 'map'} className={styles.swatch} title={c.label}>
            <input
              type="radio"
              className="sr-only"
              name={`${id}-fill`}
              value={c.value}
              checked={fillColor === c.value}
              onChange={() => setFillColor(c.value)}
            />
            <span
              className={styles.chip}
              data-follow={c.color ? undefined : ''}
              style={c.color ? { background: c.color } : undefined}
            />
            <span className="sr-only">{c.label}</span>
          </label>
        ))}
      </fieldset>

      <div className={styles.formActions}>
        <button type="submit" className={ui.btnPrimary} disabled={busy}>
          {busy ? '저장하는 중…' : '저장'}
        </button>
        <button type="button" className={ui.btnGhost} onClick={props.onCancel} disabled={busy}>
          취소
        </button>
        {visit && (
          <button
            type="button"
            className={`${ui.btnGhost} ${styles.danger}`}
            onClick={props.onDelete}
            disabled={busy}
          >
            기록 지우기
          </button>
        )}
      </div>
    </form>
  )
}
