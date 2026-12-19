import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { nightsLabel, periodLabel } from '../../lib/dates'
import { useTheme } from '../../theme/ThemeContext'
import { useSignedUrls, type Photo } from '../days/api'
import { useExpenses } from '../expenses/api'
import { formatKrw, toKrw } from '../expenses/expenseRules'
import { downloadBlob } from '../settings/exportData'
import { usePlaces } from '../places/api'
import { usePrintDays } from '../print/api'
import { useTrip } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import { CARD_H, CARD_W, drawCard, MAP_H, MAP_PAD, MAP_W } from './drawCard'
import { loadBackdrop } from './routeMap'
import { cardFileName, defaultPhotos, MAX_PHOTOS, togglePhoto, weatherCounts } from './summaryRules'
import styles from './SummaryPage.module.css'

/** 사진을 캔버스에 그릴 수 있게 불러옵니다 (못 불러오면 null) */
function loadImage(url: string | undefined): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    // 다른 주소(Supabase 저장소)의 사진도 그린 뒤 이미지로 저장할 수 있도록
    img.crossOrigin = 'anonymous'
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

/**
 * 여행 한 장 요약 (/trips/:id/summary): 대표 사진 3장, 동선 지도, 총 경비, 날씨를 카드 한 장으로 그려
 * 이미지(PNG)로 내려받거나 공유합니다. 카드는 브라우저에서 만들고 서버에는 저장하지 않습니다.
 */
export function SummaryPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  const book = usePrintDays(id)
  const places = usePlaces(id)
  const expenses = useExpenses(id)
  useRememberTrip(detail.data?.trip.id)

  const queries = [detail, book, places, expenses]
  if (queries.some((q) => q.isPending)) return <p role="status">여행을 불러오는 중…</p>
  if (queries.some((q) => q.isError))
    return (
      <LoadError
        message="여행을 불러오지 못했어요."
        onRetry={() => queries.forEach((q) => void q.refetch())}
      />
    )
  if (!detail.data) return <TripNotFound />
  const { trip } = detail.data
  return (
    <>
      <PageHeader
        crumb={
          <>
            <Link to="/">책장</Link> › <Link to={`/trips/${trip.id}`}>{trip.title}</Link>
          </>
        }
        title="한 장 요약"
      />
      <SummaryCard
        title={trip.title}
        period={`${periodLabel(trip.start_date, trip.end_date)} · ${nightsLabel(trip.start_date, trip.end_date)}`}
        destination={trip.destination ?? ''}
        days={book.data ?? []}
        places={places.data ?? []}
        expenses={expenses.data ?? []}
      />
    </>
  )
}

interface SummaryCardProps {
  title: string
  period: string
  destination: string
  days: NonNullable<ReturnType<typeof usePrintDays>['data']>
  places: NonNullable<ReturnType<typeof usePlaces>['data']>
  expenses: NonNullable<ReturnType<typeof useExpenses>['data']>
}

function SummaryCard({ title, period, destination, days, places, expenses }: SummaryCardProps) {
  const { theme } = useTheme()
  const canvas = useRef<HTMLCanvasElement>(null)
  const allPhotos = days.flatMap((d) => d.photos)
  const [picked, setPicked] = useState<string[]>(() => defaultPhotos(days.map((d) => d.photos)))
  const [drawn, setDrawn] = useState(false)
  /** 동선 바탕으로 쓴 지도 (테스트·확인용) */
  const [mapKind, setMapKind] = useState<'osm' | 'atlas' | 'none'>('none')
  const [message, setMessage] = useState<string | null>(null)

  const urls = useSignedUrls(allPhotos.map((p) => p.thumb_path))
  const chosen = picked
    .map((pid) => allPhotos.find((p) => p.id === pid))
    .filter((p): p is Photo => !!p)

  // 동선: 날짜순, 그날 방문 순서대로 (위치가 있는 장소만)
  const dayOrder = new Map(days.map((d, i) => [d.day.id, i]))
  const route = [...places]
    .sort((a, b) => (dayOrder.get(a.day_id) ?? 0) - (dayOrder.get(b.day_id) ?? 0))
    .flatMap((p) => (p.lat !== null && p.lng !== null ? [{ lat: p.lat, lng: p.lng }] : []))
  const total = expenses.reduce((n, e) => n + toKrw(e), 0)
  const weathers = weatherCounts(days.map((d) => d.day.weather))
  const recorded = days.filter(
    (d) => d.day.lines.some((l) => l.trim()) || d.photos.length > 0,
  ).length

  // 고른 사진이 없으면 '-' (사진 칸에 "없음" 표시)
  const photoKey =
    chosen.length === 0 ? '-' : chosen.map((p) => urls.data?.[p.thumb_path] ?? '').join('|')
  const ready = chosen.length === 0 || urls.isSuccess || urls.isError
  const summary = `${title} 한 장 요약. ${period}. 총 경비 ${formatKrw(total)}. ${
    weathers.map((w) => `${w.name} ${w.n}일`).join(', ') || '날씨 기록 없음'
  }. 장소 ${places.length}곳.`

  // 그림에 들어가는 글자·숫자 (사진은 주소로 따로)
  const card = {
    title,
    period,
    destination,
    route,
    total: formatKrw(total),
    expenseCount: expenses.length,
    weathers,
    dayCount: recorded,
    placeCount: places.length,
  }
  const cardKey = JSON.stringify(card)

  useEffect(() => {
    if (!ready) return
    let alive = true
    const data = JSON.parse(cardKey) as typeof card
    // 테마 글꼴과 사진이 준비된 뒤에 그립니다 (테마를 바꾸면 그 색과 글꼴로 다시 그림)
    void Promise.all([
      document.fonts.ready,
      loadBackdrop(data.route, MAP_W, MAP_H, MAP_PAD),
      ...(photoKey === '-' ? [] : photoKey.split('|')).map((u) => loadImage(u || undefined)),
    ]).then(([, backdrop, ...imgs]) => {
      if (!alive || !canvas.current) return
      drawCard(canvas.current, { ...data, backdrop, photos: imgs as (HTMLImageElement | null)[] })
      setMapKind(backdrop?.kind ?? 'none')
      setDrawn(true)
    })
    return () => {
      alive = false
    }
  }, [ready, cardKey, photoKey, theme])

  function toBlob(): Promise<Blob | null> {
    const c = canvas.current
    return new Promise((resolve) => (c ? c.toBlob(resolve, 'image/png') : resolve(null)))
  }

  async function download() {
    setMessage(null)
    const blob = await toBlob()
    if (!blob) return setMessage('이미지를 만들지 못했어요. 잠시 뒤 다시 해 주세요.')
    downloadBlob(blob, cardFileName(title))
    setMessage('이미지를 저장했어요.')
  }

  async function share() {
    setMessage(null)
    const blob = await toBlob()
    if (!blob) return setMessage('이미지를 만들지 못했어요. 잠시 뒤 다시 해 주세요.')
    const file = new File([blob], cardFileName(title), { type: 'image/png' })
    try {
      await navigator.share({ files: [file], title })
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        setMessage('공유하지 못했어요. 이미지 저장을 이용해 주세요.')
    }
  }
  const canShare =
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [new File([], 'a.png', { type: 'image/png' })] })

  return (
    <div className={styles.layout}>
      <section className={styles.preview} aria-label="카드 미리보기">
        <canvas
          ref={canvas}
          width={CARD_W}
          height={CARD_H}
          className={styles.canvas}
          data-map={mapKind}
          role="img"
          aria-label={summary}
        />
        {!drawn && (
          <p className={styles.drawing} role="status">
            카드를 그리는 중…
          </p>
        )}
        <div className={styles.actions}>
          <button type="button" className={ui.btnPrimary} onClick={download} disabled={!drawn}>
            이미지로 저장
          </button>
          {canShare && (
            <button type="button" className={ui.btnGhost} onClick={share} disabled={!drawn}>
              공유하기
            </button>
          )}
        </div>
        {message && (
          <p className={styles.message} role="status">
            {message}
          </p>
        )}
      </section>

      <section className={styles.side} aria-labelledby="pick-heading">
        <h2 id="pick-heading" className={styles.sec}>
          대표 사진 고르기 ({chosen.length}/{MAX_PHOTOS})
        </h2>
        {allPhotos.length === 0 ? (
          <p className={styles.help}>
            이 여행에는 아직 사진이 없어요. 날짜별 쪽에 사진을 올리면 카드에 실려요.
          </p>
        ) : (
          <>
            <p className={styles.help}>카드에 실을 사진을 3장까지 골라요. 고른 순서대로 실려요.</p>
            <ul className={styles.grid}>
              {allPhotos.map((p, i) => {
                const order = picked.indexOf(p.id)
                return (
                  <li key={p.id} className={styles.cell}>
                    <button
                      type="button"
                      className={styles.thumb}
                      aria-pressed={order >= 0}
                      aria-label={`사진 ${i + 1}${p.caption ? ` (${p.caption})` : ''}`}
                      onClick={() => setPicked((s) => togglePhoto(s, p.id))}
                    >
                      {urls.data?.[p.thumb_path] && <img src={urls.data[p.thumb_path]} alt="" />}
                    </button>
                    {order >= 0 && (
                      <span className={`${styles.order} num`} aria-hidden="true">
                        {order + 1}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}
