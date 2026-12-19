import { useEffect, useId, useState, type FormEvent } from 'react'
import { BookCover } from '../../components/BookCover'
import { STAMPS } from '../../components/stamps/catalog'
import { Stamp } from '../../components/stamps/Stamp'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { dayCount, isDateString, periodLabel } from '../../lib/dates'
import { fetchRateToKrw, RATE_SOURCE } from '../../lib/exchangeRate'
import {
  COVER_COLORS,
  CURRENCIES,
  LINE_LIMIT_MAX,
  MAX_TRIP_DAYS,
  PHOTO_LIMIT_MAX,
  tripFormProblem,
  type TripFormValues,
} from './tripRules'
import type { CoverChange } from './coverPhoto'
import { CoverPhotoField } from './CoverPhotoField'
import styles from './TripForm.module.css'

interface TripFormProps {
  initial: TripFormValues
  submitLabel: string
  busyLabel: string
  /** 지금 표지 사진 주소 (여행 설정에서, 없으면 null) */
  coverUrl?: string | null
  /** 저장. 표지 사진의 바뀜도 함께 받습니다. 실패하면 오류를 던집니다 (양식이 안내를 보여 줌). */
  onSubmit: (values: TripFormValues, cover: CoverChange) => Promise<void>
}

/** 새 여행·여행 정보 고치기 양식과 표지 미리보기 (PRD F-03) */
export function TripForm({
  initial,
  submitLabel,
  busyLabel,
  coverUrl = null,
  onSubmit,
}: TripFormProps) {
  const [v, setV] = useState(initial)
  // 표지 사진: 저장할 때 함께 올리거나 뺍니다. 고른 사진은 미리보기에 바로 보입니다
  const [cover, setCover] = useState<CoverChange>({ kind: 'keep' })
  const [preview, setPreview] = useState<string | null>(null)
  const [coverError, setCoverError] = useState<string | null>(null)
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])
  const shownCover = cover.kind === 'set' ? preview : cover.kind === 'remove' ? null : coverUrl
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const rateId = useId()
  // 오늘 환율 불러오기 (누를 때만 묻습니다. 고를 통화가 바뀌면 안내를 지움)
  const [rateBusy, setRateBusy] = useState(false)
  const [rateNote, setRateNote] = useState<{ code: string; text: string } | null>(null)
  const currencyId = useId()
  const photoLimitId = useId()
  const lineLimitId = useId()

  const set = <K extends keyof TripFormValues>(key: K, value: TripFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }))

  async function loadRate() {
    const code = v.currencyCode
    setRateBusy(true)
    setRateNote(null)
    try {
      const rate = await fetchRateToKrw(code)
      set('exchangeRate', String(rate))
      setRateNote({
        code,
        text: `오늘 환율을 채웠어요 (출처: ${RATE_SOURCE}, 하루 한 번 바뀌어요).`,
      })
    } catch {
      setRateNote({ code, text: '환율을 불러오지 못했어요. 직접 적어 주세요.' })
    } finally {
      setRateBusy(false)
    }
  }

  const validPeriod =
    isDateString(v.startDate) && isDateString(v.endDate) && v.endDate >= v.startDate
  const days = validPeriod ? dayCount(v.startDate, v.endDate) : 0
  const period = validPeriod ? periodLabel(v.startDate, v.endDate) : '기간을 골라 주세요'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = tripFormProblem(v)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(v, cover)
    } catch {
      setError('저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.layout}>
      <form className={styles.form} onSubmit={submit} noValidate>
        <TextField
          label="여행 제목"
          placeholder="예: 오사카 3박 4일"
          maxLength={100}
          required
          value={v.title}
          onChange={(e) => set('title', e.target.value)}
        />

        <fieldset className={styles.group}>
          <legend className={ui.label}>여행 기간</legend>
          <div className={styles.row}>
            <TextField
              label="첫날"
              type="date"
              required
              value={v.startDate}
              onChange={(e) => {
                const start = e.target.value
                // 첫날을 마지막 날보다 뒤로 옮기면 마지막 날도 같이 옮깁니다
                setV((prev) => ({
                  ...prev,
                  startDate: start,
                  endDate: prev.endDate && prev.endDate < start ? start : prev.endDate,
                }))
              }}
            />
            <TextField
              label="마지막 날"
              type="date"
              required
              min={v.startDate || undefined}
              value={v.endDate}
              onChange={(e) => set('endDate', e.target.value)}
            />
          </div>
          <p className={ui.hint} aria-live="polite">
            {days === 0
              ? '첫날과 마지막 날을 골라 주세요.'
              : days <= MAX_TRIP_DAYS
                ? `날짜별 쪽 ${days}장이 준비돼요.`
                : `여행 기간은 ${MAX_TRIP_DAYS}일까지 정할 수 있어요.`}
          </p>
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={ui.label}>표지 색</legend>
          <div className={styles.swatches}>
            {Array.from({ length: COVER_COLORS }, (_, i) => (
              <label key={i} className={styles.swatch} style={{ background: `var(--cover-${i})` }}>
                <input
                  type="radio"
                  name="cover-color"
                  value={i}
                  checked={v.coverColor === i}
                  onChange={() => set('coverColor', i)}
                  aria-label={`${i + 1}번 색`}
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={ui.label}>표지 스탬프 (선택)</legend>
          <div className={styles.stamps}>
            <label className={`${styles.stampPick} ${styles.stampNone}`}>
              <input
                type="radio"
                name="cover-stamp"
                checked={v.coverStamp === ''}
                onChange={() => set('coverStamp', '')}
              />
              없음
            </label>
            {STAMPS.map((s) => (
              <label key={s.key} className={styles.stampPick} title={s.name}>
                <input
                  type="radio"
                  name="cover-stamp"
                  checked={v.coverStamp === s.key}
                  onChange={() => set('coverStamp', s.key)}
                  aria-label={`${s.name} 스탬프`}
                />
                <Stamp stamp={s.key} size={40} />
              </label>
            ))}
          </div>
        </fieldset>

        <CoverPhotoField
          hasPhoto={!!shownCover}
          busy={busy}
          onPick={(file) => {
            setCoverError(null)
            setCover({ kind: 'set', file })
            setPreview(URL.createObjectURL(file))
          }}
          onRemove={() => {
            setCoverError(null)
            setCover(coverUrl ? { kind: 'remove' } : { kind: 'keep' })
            setPreview(null)
          }}
          onError={setCoverError}
          hint="표지에 크게 실리고, 수첩을 인쇄할 때도 표지에 나와요. 날짜별 쪽의 사진을 ‘표지로’ 골라도 돼요."
        />
        {coverError && (
          <p className={ui.alert} role="alert">
            {coverError}
          </p>
        )}

        <fieldset className={styles.group}>
          <legend className={ui.label}>기록 제한</legend>
          <div className={styles.row}>
            <div className={ui.field}>
              <label className={ui.label} htmlFor={photoLimitId}>
                하루 사진
              </label>
              <select
                id={photoLimitId}
                className={ui.input}
                value={v.photoLimit}
                onChange={(e) => set('photoLimit', Number(e.target.value))}
              >
                {Array.from({ length: PHOTO_LIMIT_MAX }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}장
                  </option>
                ))}
              </select>
            </div>
            <div className={ui.field}>
              <label className={ui.label} htmlFor={lineLimitId}>
                기록 줄 수
              </label>
              <select
                id={lineLimitId}
                className={ui.input}
                value={v.lineLimit}
                onChange={(e) => set('lineLimit', Number(e.target.value))}
              >
                {Array.from({ length: LINE_LIMIT_MAX }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}줄
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className={ui.hint}>
            줄여도 이미 남긴 사진과 기록은 그대로 남고, 새로 더하는 것만 막아요.
          </p>
        </fieldset>

        <fieldset className={styles.group}>
          <legend className={ui.label}>더 적어 두기 (선택)</legend>
          <div className={styles.row}>
            <TextField
              label="여행지"
              placeholder="예: 오사카, 일본"
              maxLength={100}
              value={v.destination}
              onChange={(e) => set('destination', e.target.value)}
            />
            <TextField
              label="코드"
              hint="공항·도시 코드 3~4자 (예: KIX)"
              placeholder="KIX"
              maxLength={4}
              autoCapitalize="characters"
              value={v.code}
              onChange={(e) => set('code', e.target.value.toUpperCase())}
            />
          </div>
          <div className={styles.row}>
            <TextField
              label="도장 이름"
              hint="쪽 도장에 찍을 영문 도시 이름 (예: OSAKA)"
              maxLength={20}
              autoCapitalize="characters"
              value={v.stampLabel}
              onChange={(e) => set('stampLabel', e.target.value.toUpperCase())}
            />
            <TextField
              label="태그"
              hint="띄어쓰기로 나눠요 (예: #가족여행 #해외)"
              value={v.tags}
              onChange={(e) => set('tags', e.target.value)}
            />
          </div>
          <div className={styles.row}>
            <div className={ui.field}>
              <label className={ui.label} htmlFor={currencyId}>
                현지 통화
              </label>
              <select
                id={currencyId}
                className={ui.input}
                value={v.currencyCode}
                onChange={(e) => set('currencyCode', e.target.value)}
              >
                {CURRENCIES.map(([code, name]) => (
                  <option key={code} value={code}>
                    {code} · {name}
                  </option>
                ))}
              </select>
            </div>
            {v.currencyCode !== 'KRW' && (
              <div className={ui.field}>
                <label className={ui.label} htmlFor={rateId}>
                  환율 (1 {v.currencyCode}당 원)
                </label>
                <input
                  id={rateId}
                  className={ui.input}
                  inputMode="decimal"
                  value={v.exchangeRate}
                  onChange={(e) => set('exchangeRate', e.target.value)}
                />
                <button
                  type="button"
                  className={`${ui.btnGhost} ${styles.rateButton}`}
                  onClick={loadRate}
                  disabled={rateBusy}
                >
                  {rateBusy ? '불러오는 중…' : '오늘 환율 불러오기'}
                </button>
                {rateNote?.code === v.currencyCode && (
                  <p className={ui.hint} role="status">
                    {rateNote.text}
                  </p>
                )}
              </div>
            )}
          </div>
          <div className={styles.row}>
            <TextField
              label="예산 (원)"
              hint="적으면 경비 화면에서 얼마나 썼는지 보여 줘요"
              placeholder="예: 500000"
              inputMode="numeric"
              value={v.budget}
              onChange={(e) => set('budget', e.target.value)}
            />
          </div>
        </fieldset>

        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
        <button className={ui.btnPrimary} type="submit" disabled={busy}>
          {busy ? busyLabel : submitLabel}
        </button>
      </form>

      <aside className={styles.preview} aria-label="표지 미리보기">
        <p className={styles.previewLabel}>표지 미리보기</p>
        <BookCover
          className={styles.previewCover}
          title={v.title.trim() || '여행 제목'}
          period={period}
          startDate={v.startDate || '----'}
          code={v.code.trim() || null}
          destination={v.destination.trim() || null}
          coverColor={v.coverColor}
          coverStamp={v.coverStamp || null}
          photoUrl={shownCover}
          straight
        />
      </aside>
    </div>
  )
}
