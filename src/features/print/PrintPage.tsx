import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { BookCover } from '../../components/BookCover'
import { Icon } from '../../components/icons/Icon'
import { LoadError } from '../../components/LoadError'
import ui from '../../components/ui.module.css'
import { dayNumber, nightsLabel, periodLabel } from '../../lib/dates'
import { useSignedUrls } from '../days/api'
import { DecorLayer } from '../days/DecorLayer'
import { readItems } from '../days/decorItems'
import { longDate, MOODS, WEATHERS } from '../days/dayRules'
import { PageStamp } from '../days/PageStamp'
import { hasRecord } from '../days/stampRules'
import { TicketCard } from '../days/TicketCard'
import { readTicket } from '../days/ticket'
import { useTrip } from '../trips/api'
import { TripNotFound } from '../trips/TripNotFound'
import type { Trip } from '../trips/tripRules'
import { usePrintDays, type PrintDay } from './api'
import styles from './PrintPage.module.css'

// 인쇄할 때만 쓰는 종이 크기. 이 화면에 있을 때만 넣어 다른 화면의 인쇄에는 영향이 없습니다.
const PAGE_RULE = '@page { size: A5 portrait; margin: 0; }'

/**
 * 수첩 인쇄 (/trips/:id/print, PRD F-16): 표지 한 장과 날짜별 쪽을 A5 종이로 늘어놓습니다.
 * 브라우저 인쇄 창에서 "PDF로 저장"을 고르면 PDF가 되고, 지금 테마의 색과 모양이 그대로 나옵니다.
 */
export function PrintPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  const print = usePrintDays(id)
  const [skipEmpty, setSkipEmpty] = useState(true)

  const trip = detail.data?.trip
  const all = print.data ?? []
  const shown = skipEmpty ? all.filter((d) => hasRecord(d.day.lines, d.photos.length)) : all

  // 인쇄에는 보기용 사진(긴 변 1600px 안팎)을 써서 종이에서도 선명하게 나오게 합니다
  const paths = [
    ...(trip?.cover_photo_path ? [trip.cover_photo_path] : []),
    ...shown.flatMap((d) => d.photos.map((p) => p.storage_path)),
  ]
  const urls = useSignedUrls(paths)
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set())
  const onImage = (path: string) => setLoaded((s) => (s.has(path) ? s : new Set(s).add(path)))
  // 주소를 받은 사진이 모두 그려져야 인쇄할 수 있습니다 (못 받은 사진은 기다리지 않음)
  const waiting = paths.filter((p) => urls.data?.[p] && !loaded.has(p)).length

  // PDF로 저장할 때 파일 이름이 여행 제목이 되도록 문서 제목을 바꿉니다
  useEffect(() => {
    if (!trip) return
    const before = document.title
    document.title = `${trip.title} - 여행 수첩`
    return () => {
      document.title = before
    }
  }, [trip])

  if (detail.isPending || print.isPending) return <p role="status">수첩을 펼치는 중…</p>
  if (detail.isError || print.isError)
    return (
      <LoadError
        message="수첩을 불러오지 못했어요."
        onRetry={() => {
          void detail.refetch()
          void print.refetch()
        }}
      />
    )
  if (!trip) return <TripNotFound />

  const url = (path: string | null) => (path ? urls.data?.[path] : undefined)
  const ready = paths.length === 0 || urls.isError || (urls.isSuccess && waiting === 0)
  const photoCount = all.reduce((n, d) => n + d.photos.length, 0)

  return (
    <main className={styles.wrap}>
      <style>{PAGE_RULE}</style>
      <header className={styles.toolbar}>
        <Link to={`/trips/${trip.id}`} className={styles.back}>
          <Icon name="chevronLeft" size={18} />
          표지로
        </Link>
        <h1 className={styles.title}>수첩 인쇄·PDF</h1>
        <p className={styles.help}>
          표지와 날짜별 쪽이 A5 종이 한 장씩 나와요. 인쇄 창에서 대상을 &lsquo;PDF로 저장&rsquo;으로
          고르면 PDF 파일이 돼요. 테마 색이 그대로 나오도록 &lsquo;배경 그래픽&rsquo;을 켜 주세요.
        </p>
        <div className={styles.actions}>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={skipEmpty}
              onChange={(e) => setSkipEmpty(e.target.checked)}
            />
            기록 없는 날 빼기
          </label>
          <button
            type="button"
            className={ui.btnPrimary}
            disabled={!ready}
            onClick={() => window.print()}
          >
            <Icon name="print" />
            {ready ? '인쇄하기' : `사진을 불러오는 중… (${paths.length - waiting}/${paths.length})`}
          </button>
        </div>
        <p className={styles.count} role="status">
          {`표지 1장 + 날짜별 쪽 ${shown.length}장`}
          {shown.length === 0 && ' · 기록한 쪽이 없어 표지만 나와요.'}
        </p>
      </header>

      <div className={styles.sheets}>
        <section className={`${styles.sheet} ${styles.coverSheet}`} aria-label="표지">
          <BookCover
            className={styles.book}
            title={trip.title}
            period={periodLabel(trip.start_date, trip.end_date)}
            startDate={trip.start_date}
            code={trip.code}
            destination={trip.destination}
            coverColor={trip.cover_color}
            photoUrl={url(trip.cover_photo_path)}
            coverStamp={trip.cover_stamp}
            straight
          />
          {/* 표지 그림은 BookCover 안에 있어 다 받았는지 알 수 없어, 같은 주소를 숨긴 그림으로 받아 셉니다 */}
          {trip.cover_photo_path && url(trip.cover_photo_path) && (
            <img
              className={styles.probe}
              src={url(trip.cover_photo_path)}
              alt=""
              onLoad={() => onImage(trip.cover_photo_path!)}
              onError={() => onImage(trip.cover_photo_path!)}
            />
          )}
          <div className={styles.coverText}>
            <h2 className={styles.coverTitle}>{trip.title}</h2>
            <p className="num">
              {periodLabel(trip.start_date, trip.end_date)} ·{' '}
              {nightsLabel(trip.start_date, trip.end_date)}
            </p>
            {trip.destination && <p>{trip.destination}</p>}
            {trip.tags.length > 0 && <p>{trip.tags.map((t) => `#${t}`).join(' ')}</p>}
            <p className={`${styles.coverMeta} num`}>
              {`날짜별 쪽 ${all.length}장 · 사진 ${photoCount}장`}
            </p>
          </div>
        </section>

        {shown.map((d) => (
          <DaySheet key={d.day.id} trip={trip} data={d} url={url} onImage={onImage} />
        ))}
      </div>
    </main>
  )
}

interface DaySheetProps {
  trip: Trip
  data: PrintDay
  url: (path: string | null) => string | undefined
  onImage: (path: string) => void
}

/** 날짜별 쪽 한 장: 위는 사진 쪽, 아래는 기록 쪽 (꾸미기는 각 쪽의 같은 비율 자리에) */
function DaySheet({ trip, data, url, onImage }: DaySheetProps) {
  const { day, photos } = data
  const n = dayNumber(trip.start_date, day.date)
  const decor = readItems(day.decorations)
  const ticket = readTicket(day.decorations)
  const weather = WEATHERS.find(([code]) => code === day.weather)
  const mood = day.mood ? MOODS[day.mood - 1] : null
  const lineCount = Math.max(trip.line_limit, day.lines.length)

  return (
    <section className={`${styles.sheet} ${styles.daySheet}`} aria-label={`DAY ${n} 쪽`}>
      <div className={styles.photoPart}>
        <header className={styles.dayHead}>
          <div>
            <span className={styles.dayBig}>DAY {n}</span>
            <span className={styles.dayDate}>{longDate(day.date)}</span>
          </div>
          {(weather || mood) && (
            <p className={styles.marks}>
              {weather && (
                <span>
                  <Icon name={weather[0]} size={18} />
                  {weather[1]}
                </span>
              )}
              {mood && day.mood && (
                <span>
                  <Icon name={`mood${day.mood}` as `mood${1 | 2 | 3 | 4 | 5}`} size={18} />
                  {mood}
                </span>
              )}
            </p>
          )}
        </header>
        {photos.length > 0 && (
          <ul className={styles.photos} data-count={Math.min(photos.length, 9)}>
            {photos.map((p, i) => (
              <li key={p.id} className={styles.photo}>
                <div className={styles.frame}>
                  {url(p.storage_path) && (
                    <img
                      src={url(p.storage_path)}
                      // 설명은 아래 글로 보이므로 그림 이름에는 넣지 않습니다
                      alt={`DAY ${n} 사진 ${i + 1}`}
                      onLoad={() => onImage(p.storage_path)}
                      onError={() => onImage(p.storage_path)}
                    />
                  )}
                </div>
                {p.caption && <p className={styles.caption}>{p.caption}</p>}
              </li>
            ))}
          </ul>
        )}
        <DecorLayer items={decor} page="photo" />
      </div>

      <div className={styles.recordPart}>
        <ol className={styles.lines} aria-label="기록">
          {Array.from({ length: lineCount }, (_, i) => (
            <li key={i} className={styles.line}>
              <span className={styles.lineNo}>{i + 1}</span>
              <span>{day.lines[i] ?? ''}</span>
            </li>
          ))}
        </ol>
        <div className={styles.foot}>
          {ticket && (
            <div className={styles.ticket}>
              <TicketCard ticket={ticket} serial={n} />
            </div>
          )}
          {hasRecord(day.lines, photos.length) && <PageStamp trip={trip} date={day.date} day={n} />}
        </div>
        <DecorLayer items={decor} page="record" />
      </div>
    </section>
  )
}
