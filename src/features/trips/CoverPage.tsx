import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { BookCover } from '../../components/BookCover'
import { Icon } from '../../components/icons/Icon'
import type { IconName } from '../../components/icons/iconPaths'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { dayNumber, nightsLabel, periodLabel, shortDate, today, weekday } from '../../lib/dates'
import { DEFAULT_PHOTO_QUALITY, PhotoError } from '../../lib/photo'
import { useAuth } from '../auth/AuthContext'
import { useSignedUrls } from '../days/api'
import { useVisits } from '../records/api'
import { tripAtlas } from '../records/recordRules'
import { photoQualityQuery } from '../settings/api'
import { tripKeys, useTrip } from './api'
import { changeCover, setUploadedCover } from './coverPhoto'
import { CoverPhotoField } from './CoverPhotoField'
import type { CoverNotice } from './NewTripPage'
import { useRememberTrip } from './rememberTrip'
import { TripNotFound } from './TripNotFound'
import styles from './CoverPage.module.css'

/** 여행 표지 (/trips/:id): 표지, 여행 요약, 여행 메뉴, 쪽 목록 */
export function CoverPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  const coverPath = detail.data?.trip.cover_photo_path
  const coverUrl = useSignedUrls(coverPath ? [coverPath] : []).data?.[coverPath ?? '']
  useRememberTrip(detail.data?.trip.id)
  const visits = useVisits()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  // 새 여행을 만들며 표지 사진만 올리지 못했으면 그 안내로 시작합니다
  const notice = (useLocation().state as CoverNotice | null)?.coverNotice
  const [coverMsg, setCoverMsg] = useState<{ kind: 'error' | 'notice'; text: string } | null>(
    notice ? { kind: 'error', text: notice } : null,
  )
  const [coverBusy, setCoverBusy] = useState(false)

  /** 표지 사진을 바로 바꾸거나(file) 뺍니다(null) */
  async function onCoverPhoto(file: File | null) {
    const trip = detail.data?.trip
    if (!trip || !user) return
    setCoverBusy(true)
    setCoverMsg(null)
    try {
      if (file) {
        const quality = await queryClient
          .ensureQueryData(photoQualityQuery)
          .catch(() => DEFAULT_PHOTO_QUALITY)
        await setUploadedCover(user.id, trip.id, file, quality, trip.cover_photo_path)
      } else await changeCover(trip.id, null, trip.cover_photo_path)
      setCoverMsg({
        kind: 'notice',
        text: file ? '표지 사진을 붙였어요.' : '표지에서 사진을 뺐어요.',
      })
    } catch (e) {
      setCoverMsg({
        kind: 'error',
        text:
          e instanceof PhotoError
            ? e.message
            : '표지 사진을 바꾸지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
      })
    } finally {
      setCoverBusy(false)
    }
    // 표지·책장의 표지가 함께 바뀌도록 여행 목록과 이 여행을 새로 불러옵니다
    await queryClient.invalidateQueries({ queryKey: tripKeys.shelf })
  }

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />

  const { trip, days } = detail.data
  const base = `/trips/${trip.id}`
  const todayDate = today()
  const recorded = days.filter((d) => d.recorded).length
  const photos = days.reduce((n, d) => n + d.photoCount, 0)
  // 여행 중이면 오늘 쪽을, 아니면 DAY 1을 엽니다
  const openDay = days.find((d) => d.date === todayDate) ?? days[0]
  const period = periodLabel(trip.start_date, trip.end_date)
  // 이 여행을 연결한 여행기록 (기록 지도 보기 단추)
  const tripVisits = (visits.data ?? []).filter((v) => v.trip_id === trip.id)

  const menu: [string, IconName, string][] = [
    ['날짜별 쪽', 'day', openDay ? `${base}/days/${openDay.date}` : base],
    ['지도', 'map', `${base}/map`],
    ['경비', 'money', `${base}/expenses`],
    ['준비물', 'check', `${base}/checklist`],
    ['일정', 'plan', `${base}/plans`],
    ['여행 설정', 'settings', `${base}/settings`],
  ]

  const summary: [string, string][] = [
    ['기간', `${period} · ${nightsLabel(trip.start_date, trip.end_date)}`],
    ...(trip.destination ? [['여행지', trip.destination] as [string, string]] : []),
    ...(trip.code ? [['코드', trip.code] as [string, string]] : []),
    ['기록', `${days.length}쪽 중 ${recorded}쪽 · 사진 ${photos}장`],
    ...(trip.tags.length
      ? [['태그', trip.tags.map((t) => `#${t}`).join(' ')] as [string, string]]
      : []),
    ...(trip.currency_code !== 'KRW'
      ? [
          ['통화', `1 ${trip.currency_code} = ${trip.exchange_rate.toLocaleString('ko-KR')}원`] as [
            string,
            string,
          ],
        ]
      : []),
  ]

  return (
    <>
      <PageHeader crumb={<Link to="/">책장</Link>} title={trip.title} />

      <section className={styles.top} aria-label="여행 요약">
        <div className={styles.coverCol}>
          <BookCover
            className={styles.cover}
            title={trip.title}
            period={period}
            startDate={trip.start_date}
            code={trip.code}
            destination={trip.destination}
            coverColor={trip.cover_color}
            photoUrl={coverUrl}
            coverStamp={trip.cover_stamp}
            straight
          />
          <CoverPhotoField
            hasPhoto={!!coverPath}
            label="표지 사진"
            busy={coverBusy}
            onPick={(file) => void onCoverPhoto(file)}
            onRemove={() => void onCoverPhoto(null)}
            onError={(text) => setCoverMsg({ kind: 'error', text })}
            hint={coverBusy ? '표지 사진을 올리는 중…' : '인쇄할 때도 표지에 나와요.'}
          />
          {coverMsg && (
            <p
              className={coverMsg.kind === 'error' ? ui.alert : ui.hint}
              role={coverMsg.kind === 'error' ? 'alert' : 'status'}
            >
              {coverMsg.text}
            </p>
          )}
        </div>
        <div className={styles.info}>
          <dl className={styles.summary}>
            {summary.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd className="num">{v}</dd>
              </div>
            ))}
          </dl>
          {openDay && (
            <Link to={`${base}/days/${openDay.date}`} className={ui.btnPrimary}>
              <Icon name="day" />
              {openDay.date === todayDate
                ? '오늘 쪽 펼치기'
                : `DAY ${dayNumber(trip.start_date, openDay.date)} 펼치기`}
            </Link>
          )}
          {/* 여행기록 단추 둘은 한 줄에 (좁으면 다음 줄로) */}
          <div className={styles.recordLinks}>
            {tripVisits.length > 0 && (
              <Link
                to={`/records/${tripAtlas(tripVisits)}?trip=${trip.id}`}
                className={ui.btnGhost}
              >
                <Icon name="records" />이 여행의 기록 지도 (기록 {tripVisits.length}개)
              </Link>
            )}
            {/* 여행기록 지도로 이 여행의 장소·사진 위치를 불러옵니다 (PRD 4.17) */}
            <Link to={`/records/korea?import=${trip.id}`} className={ui.btnGhost}>
              <Icon name="records" />
              여행기록에 담기
            </Link>
            {/* 표지와 날짜별 쪽을 A5 종이로 인쇄하거나 PDF로 저장 (PRD F-16) */}
            <Link to={`${base}/print`} className={ui.btnGhost}>
              <Icon name="print" />
              수첩 인쇄·PDF
            </Link>
            {/* 대표 사진·동선·총 경비·날씨를 카드 한 장 이미지로 */}
            <Link to={`${base}/summary`} className={ui.btnGhost}>
              <Icon name="card" />한 장 요약
            </Link>
          </div>
        </div>
      </section>

      <nav className={styles.menu} aria-label="여행 메뉴">
        {menu.map(([label, icon, to]) => (
          <Link key={label} to={to} className={styles.menuItem}>
            <Icon name={icon} size={22} />
            <span>{label}</span>
          </Link>
        ))}
      </nav>

      <section aria-labelledby="day-list" className={styles.days}>
        <h2 id="day-list" className={styles.h2}>
          쪽 목록
        </h2>
        <ol className={styles.dayList}>
          {days.map((d) => {
            const n = dayNumber(trip.start_date, d.date)
            return (
              <li key={d.id}>
                <Link to={`${base}/days/${d.date}`} className={styles.day}>
                  <span className={styles.dayNo}>DAY {n}</span>
                  <span className={`${styles.dayDate} num`}>
                    {shortDate(d.date)} ({weekday(d.date)})
                    {d.date === todayDate && <em className={styles.todayBadge}>오늘</em>}
                  </span>
                  <span className={d.firstLine ? styles.dayLine : styles.dayEmpty}>
                    {d.firstLine ?? '아직 비어 있어요'}
                  </span>
                  {d.photoCount > 0 && (
                    <span className={styles.dayPhotos}>사진 {d.photoCount}장</span>
                  )}
                </Link>
              </li>
            )
          })}
        </ol>
      </section>
    </>
  )
}
