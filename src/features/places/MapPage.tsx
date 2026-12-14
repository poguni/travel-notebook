import { Suspense, lazy } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { dayNumber, shortDate, weekday } from '../../lib/dates'
import { useTrip } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import { usePlans } from '../plans/api'
import { plansByPlace } from '../plans/planRules'
import { useLocatedPhotos, usePlaces } from './api'
import { dayRoutes, photoPins } from './placeRules'
import { PlacesSection } from './PlacesSection'
import styles from './MapPage.module.css'

const TripMap = lazy(() => import('./TripMap'))

/**
 * 여행 지도 (/trips/:id/map, PRD F-09): 모든 핀과 날짜별 동선을 지도에 그리고,
 * 날짜를 골라 볼 수 있습니다(?day=YYYY-MM-DD). 아래에서 날짜별로 장소를 적고 고칩니다.
 */
export function MapPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  const places = usePlaces(id)
  const plans = usePlans(id)
  const photos = useLocatedPhotos(id)
  const [params, setParams] = useSearchParams()
  useRememberTrip(detail.data?.trip.id)

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />
  const { trip, days } = detail.data
  const base = `/trips/${trip.id}`

  const picked = days.some((d) => d.date === params.get('day')) ? params.get('day') : null
  const routes = dayRoutes(places.data ?? [], days)
  const shown = picked ? routes.filter((r) => r.date === picked) : routes
  const pinCount = shown.reduce((n, r) => n + r.pins.length, 0)
  const placeCount = (places.data ?? []).filter(
    (p) => !picked || shown.some((r) => r.dayId === p.day_id),
  ).length
  const noPin = placeCount - pinCount
  // 촬영 위치가 있는 사진 (불러오지 못하면 사진 없이 장소만 보여 줍니다)
  const shownPhotos = photoPins(photos.data ?? [], routes).filter(
    (p) => !picked || p.date === picked,
  )

  function pick(date: string | null) {
    setParams(date ? { day: date } : {}, { replace: true })
  }

  return (
    <>
      <PageHeader
        crumb={
          <>
            <Link to="/">책장</Link> › <Link to={base}>{trip.title}</Link>
          </>
        }
        title="지도"
      />

      <div className={styles.filter} role="group" aria-label="날짜 고르기">
        <button
          type="button"
          className={styles.chip}
          aria-pressed={picked === null}
          onClick={() => pick(null)}
        >
          모든 날
        </button>
        {routes.map((r) => (
          <button
            key={r.dayId}
            type="button"
            className={styles.chip}
            aria-pressed={picked === r.date}
            onClick={() => pick(r.date)}
          >
            <i className={styles.dot} style={{ background: r.color }} aria-hidden="true" />
            DAY {r.index + 1}
            <span className="num">{shortDate(r.date)}</span>
          </button>
        ))}
      </div>

      {places.isError ? (
        <LoadError message="장소를 불러오지 못했어요." onRetry={() => places.refetch()} />
      ) : places.isPending || photos.isPending ? (
        <p role="status" className={styles.mapSlot}>
          장소를 불러오는 중…
        </p>
      ) : pinCount === 0 && shownPhotos.length === 0 ? (
        <p className={ui.notice}>
          {placeCount === 0
            ? '아직 적은 장소가 없어요. 아래에서 장소를 더하고 위치를 꽂으면 지도에 보여요.'
            : '아직 위치를 꽂은 장소가 없어요. 아래에서 장소를 고쳐 위치를 꽂으면 지도에 보여요.'}
        </p>
      ) : (
        <>
          <Suspense
            fallback={
              <p role="status" className={styles.mapSlot}>
                지도를 불러오는 중…
              </p>
            }
          >
            <TripMap
              routes={shown}
              base={base}
              fitKey={picked ?? 'all'}
              plans={plansByPlace(plans.data ?? [])}
              photos={shownPhotos}
            />
          </Suspense>
          {noPin > 0 && (
            <p className={ui.hint}>위치를 꽂지 않은 장소 {noPin}곳은 지도에 보이지 않아요.</p>
          )}
        </>
      )}

      <div className={styles.days}>
        {days
          .map((d, i) => ({ d, color: routes[i].color }))
          .filter(({ d }) => !picked || d.date === picked)
          .map(({ d, color }) => {
            const n = dayNumber(trip.start_date, d.date)
            return (
              <div key={d.id} className={styles.card}>
                <PlacesSection
                  tripId={trip.id}
                  dayId={d.id}
                  title={`DAY ${n} · ${shortDate(d.date)} (${weekday(d.date)})`}
                  color={color}
                />
                <Link className={styles.open} to={`${base}/days/${d.date}`}>
                  DAY {n} 쪽 펼치기
                </Link>
              </div>
            )
          })}
      </div>
    </>
  )
}
