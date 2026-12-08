import { Link, useParams } from 'react-router'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import { dayNumber, shortDate, weekday } from '../../lib/dates'
import { useTrip } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import { PlacesSection } from './PlacesSection'
import styles from './MapPage.module.css'

/** 여행 지도 (/trips/:id/map, PRD F-09): 날짜별로 들른 장소를 적고 고칩니다. */
export function MapPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  useRememberTrip(detail.data?.trip.id)

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />
  const { trip, days } = detail.data
  const base = `/trips/${trip.id}`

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
      <div className={styles.days}>
        {days.map((d) => {
          const n = dayNumber(trip.start_date, d.date)
          return (
            <div key={d.id} className={styles.card}>
              <PlacesSection
                tripId={trip.id}
                dayId={d.id}
                title={`DAY ${n} · ${shortDate(d.date)} (${weekday(d.date)})`}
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
