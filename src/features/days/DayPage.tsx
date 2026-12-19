import { useEffect, useId, useMemo, useRef, useState, type TouchEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Jimkkuni } from '../../components/decor/Decor'
import { Icon } from '../../components/icons/Icon'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { dayNumber, shortDate } from '../../lib/dates'
import { DayExpenses } from '../expenses/DayExpenses'
import { PlacesSection } from '../places/PlacesSection'
import { DonePlans } from '../plans/DonePlans'
import { useTrip } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import type { Trip } from '../trips/tripRules'
import { useDay } from './api'
import { DecorLayer } from './DecorLayer'
import { DecorSection } from './DecorSection'
import { readItems } from './decorItems'
import { longDate } from './dayRules'
import { DayStamps } from './DayStamps'
import { LinesEditor } from './LinesEditor'
import { hasRecord } from './stampRules'
import { PageStamp } from './PageStamp'
import { PhotoSection } from './PhotoSection'
import { TicketSection } from './TicketSection'
import { useDecorations } from './useDecorations'
import styles from './DayPage.module.css'

/** 입력 중이거나 대화상자가 열려 있으면 화살표 키로 쪽을 넘기지 않습니다. */
function typingOrDialog(target: EventTarget | null): boolean {
  if (document.querySelector('dialog[open]')) return true
  const el = target as HTMLElement | null
  // 사진 손잡이·꾸미기에서 화살표는 그것을 옮기는 데, 지도에서는 지도를 옮기는 데 씁니다
  return !!el?.closest(
    'input, textarea, select, [contenteditable="true"], [role="slider"], [aria-roledescription], [role="application"]',
  )
}

/** 날짜별 쪽 (/trips/:id/days/:date): 데스크탑은 두 쪽 펼침, 작은 화면은 세로로 이어 보기 */
export function DayPage() {
  const { id = '', date = '' } = useParams()
  const detail = useTrip(id)
  const navigate = useNavigate()
  const tabsRef = useRef<HTMLDivElement>(null)

  const days = useMemo(() => detail.data?.days ?? [], [detail.data])
  const index = days.findIndex((d) => d.date === date)
  const prev = index > 0 ? days[index - 1].date : null
  const next = index >= 0 && index < days.length - 1 ? days[index + 1].date : null
  const base = `/trips/${id}`
  // 기간 안의 쪽을 열면 "마지막으로 연 여행·쪽"으로 기억합니다 (/today가 이어서 엶)
  useRememberTrip(index >= 0 ? id : undefined, index >= 0 ? date : undefined)

  // 쪽 넘김 효과의 방향: 앞 쪽으로 가면 'prev', 뒤 쪽으로 가면 'next' (처음 열 때는 없음)
  const [turn, setTurn] = useState<{ date: string; dir: Turn | null }>({ date, dir: null })
  if (turn.date !== date) {
    const from = days.findIndex((d) => d.date === turn.date)
    setTurn({ date, dir: from < 0 || index < 0 ? null : index > from ? 'next' : 'prev' })
  }

  // 데스크탑: ←·→ 키로 쪽 넘기기
  // 키를 빠르게 연달아 누르면 화면이 다시 그려지기 전일 수 있어, 지금 주소의 날짜로 앞뒤를 정합니다
  const dates = useMemo(() => days.map((d) => d.date), [days])
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || typingOrDialog(e.target)) return
      const i = dates.indexOf(window.location.pathname.split('/').pop() ?? '')
      if (i < 0) return
      const target = dates[e.key === 'ArrowLeft' ? i - 1 : i + 1]
      if (target) navigate(`${base}/days/${target}`)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [dates, base, navigate])

  // 고른 날짜 탭이 보이도록 가로로 굴립니다 (긴 여행)
  useEffect(() => {
    tabsRef.current
      ?.querySelector('[aria-selected="true"]')
      ?.scrollIntoView?.({ inline: 'center', block: 'nearest' })
  }, [date, days.length])

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />
  const { trip } = detail.data

  const crumb = (
    <>
      <Link to="/">책장</Link> › <Link to={base}>{trip.title}</Link>
    </>
  )

  if (index < 0) {
    return (
      <>
        <PageHeader crumb={crumb} title={trip.title} />
        <p className={ui.notice}>이 날짜는 여행 기간에 없어요.</p>
        <Link to={base} className={ui.btnPrimary} style={{ alignSelf: 'flex-start' }}>
          표지로 가기
        </Link>
      </>
    )
  }

  const go = (d: string | null) => d && navigate(`${base}/days/${d}`)
  const pager = (
    <div className={styles.pager}>
      <button
        type="button"
        className={styles.iconBtn}
        aria-label="이전 쪽"
        disabled={!prev}
        onClick={() => go(prev)}
      >
        <Icon name="chevronLeft" />
      </button>
      <div className={styles.tabs} role="tablist" aria-label="날짜 선택" ref={tabsRef}>
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            role="tab"
            className={styles.tab}
            aria-selected={d.date === date}
            aria-controls="day-spread"
            onClick={() => go(d.date)}
          >
            <b>DAY {dayNumber(trip.start_date, d.date)}</b>
            <span className="num">{shortDate(d.date)}</span>
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.iconBtn}
        aria-label="다음 쪽"
        disabled={!next}
        onClick={() => go(next)}
      >
        <Icon name="chevronRight" />
      </button>
    </div>
  )

  return (
    <>
      <PageHeader crumb={crumb} title={trip.title} actions={pager} />
      {/* 날짜가 바뀌면 입력 상태를 새로 시작합니다 */}
      <DaySpread
        key={date}
        trip={trip}
        dates={days.map((d) => d.date)}
        date={date}
        turn={turn.date === date ? turn.dir : null}
        onPrev={prev ? () => go(prev) : null}
        onNext={next ? () => go(next) : null}
      />
    </>
  )
}

type Turn = 'prev' | 'next'

interface DaySpreadProps {
  trip: Trip
  /** 여행 날짜 모두 */
  dates: string[]
  date: string
  /** 쪽 넘김 효과 방향 (DESIGN.md 8장, 0.3초, 움직임 줄이기면 tokens.css가 끔) */
  turn: Turn | null
  onPrev: (() => void) | null
  onNext: (() => void) | null
}

function DaySpread({ trip, dates, date, turn, onPrev, onNext }: DaySpreadProps) {
  const day = useDay(trip.id, date)
  const touch = useRef<{ x: number; y: number } | null>(null)
  // 꾸미기: 한 훅으로 저장 순서를 지키고, 자리 옮기기 중인지·고른 요소를 두 쪽이 함께 씁니다
  const decorations = useDecorations(day.data?.day)
  const [arrangeOn, setArrangeOn] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const arrangeButtonId = useId()
  const decor = readItems(day.data?.day.decorations)
  const arranging = arrangeOn && decor.length > 0

  // 자리 옮기기 중에 꾸미기 밖을 누르면 고르기를 풉니다
  useEffect(() => {
    if (!arranging) return
    function onDown(e: PointerEvent) {
      if (!(e.target as HTMLElement).closest('[data-decor-item]')) setSelected(null)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [arranging])

  // 스마트폰: 좌우로 밀어 쪽 넘기기 (입력 칸·사진 손잡이에서 시작한 밀기는 무시)
  function onTouchStart(e: TouchEvent) {
    const el = e.target as HTMLElement
    touch.current = el.closest('input, textarea, [data-no-swipe]')
      ? null
      : { x: e.touches[0].clientX, y: e.touches[0].clientY }
  }
  function onTouchEnd(e: TouchEvent) {
    const start = touch.current
    touch.current = null
    if (!start) return
    const dx = e.changedTouches[0].clientX - start.x
    const dy = e.changedTouches[0].clientY - start.y
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx > 0) onPrev?.()
    else onNext?.()
  }

  if (day.isPending) return <p role="status">쪽을 불러오는 중…</p>
  if (day.isError)
    return <LoadError message="쪽을 불러오지 못했어요." onRetry={() => day.refetch()} />
  if (!day.data)
    return (
      <p className={ui.notice}>이 날짜의 쪽이 없어요. 여행 설정에서 기간을 다시 저장해 주세요.</p>
    )
  const { day: row, photos } = day.data
  const n = dayNumber(trip.start_date, date)

  return (
    <div
      id="day-spread"
      role="tabpanel"
      aria-label={`DAY ${n} 쪽`}
      className={styles.spread}
      data-turn={turn ?? undefined}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={`${styles.binding} desktop-only`} data-only="paper" aria-hidden="true" />
      <article className={`${styles.page} ${styles.pageL}`} aria-label="사진 쪽">
        <div className={styles.dayHead}>
          <div>
            <span className={styles.dayBig}>DAY {n}</span>
            <span className={styles.dayDate}>{longDate(date)}</span>
          </div>
          <DayStamps day={row} destination={trip.destination} />
        </div>
        <PhotoSection trip={trip} day={row} photos={photos} />
        <DecorLayer
          items={decor}
          page="photo"
          arranging={arranging}
          selectedId={selected}
          onSelect={setSelected}
          onPlace={decorations.place}
          onRemove={decorations.remove}
          returnFocusId={arrangeButtonId}
        />
        <span className={styles.mascot} data-only="mallang" aria-hidden="true">
          <Jimkkuni size={78} />
        </span>
        {onPrev && (
          <button
            type="button"
            className={`${styles.corner} ${styles.cornerL}`}
            title="이전 쪽"
            // 위쪽의 이전·다음 버튼과 같은 일이라 화면 낭독기·Tab 순서에서는 뺍니다
            aria-hidden="true"
            tabIndex={-1}
            onClick={onPrev}
          />
        )}
      </article>

      <article className={`${styles.page} ${styles.pageR}`} aria-label="기록 쪽">
        <LinesEditor day={row} limit={trip.line_limit} />
        <TicketSection day={row} serial={n} />
        {/* 동선·경비 2열 (스마트폰은 세로, DESIGN.md 3.3) */}
        <div className={styles.duo}>
          <PlacesSection
            tripId={trip.id}
            dayId={row.id}
            title="오늘의 동선"
            mapHref={`/trips/${trip.id}/map?day=${date}`}
          />
          <DayExpenses trip={trip} dates={dates} date={date} />
        </div>
        <DonePlans tripId={trip.id} date={date} />
        <DecorSection
          day={row}
          decorations={decorations}
          arranging={arranging}
          onArrange={(on) => {
            setArrangeOn(on)
            setSelected(null)
          }}
          arrangeButtonId={arrangeButtonId}
        />
        {hasRecord(row.lines, photos.length) && <PageStamp trip={trip} date={date} day={n} />}
        <DecorLayer
          items={decor}
          page="record"
          arranging={arranging}
          selectedId={selected}
          onSelect={setSelected}
          onPlace={decorations.place}
          onRemove={decorations.remove}
          returnFocusId={arrangeButtonId}
        />
        {onNext && (
          <button
            type="button"
            className={`${styles.corner} ${styles.cornerR}`}
            title="다음 쪽"
            // 위쪽의 이전·다음 버튼과 같은 일이라 화면 낭독기·Tab 순서에서는 뺍니다
            aria-hidden="true"
            tabIndex={-1}
            onClick={onNext}
          />
        )}
      </article>
    </div>
  )
}
