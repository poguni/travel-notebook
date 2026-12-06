import { useQuery } from '@tanstack/react-query'
import { Navigate, useParams } from 'react-router'
import type { TripSection } from '../../app/nav'
import { LoadError } from '../../components/LoadError'
import { currentTripTarget } from '../../lib/currentTrip'
import { today } from '../../lib/dates'
import { fetchLastTripId, settingsKeys } from '../settings/api'
import { useShelf } from './api'
import { readLastDay } from './rememberTrip'

const SECTIONS: TripSection[] = ['map', 'expenses', 'checklist', 'plans']

/**
 * 화면 없이 "현재 여행"의 화면으로 보냅니다 (PRD 5.2).
 * /today → 현재 여행의 쪽, /current/:section → 현재 여행의 지도·경비·준비물·일정
 */
export function CurrentTripRedirect({ section }: { section?: 'days' }) {
  const params = useParams()
  const shelf = useShelf()
  const lastTrip = useQuery({ queryKey: settingsKeys.lastTrip, queryFn: fetchLastTripId })

  const target = section ?? SECTIONS.find((s) => s === params.section)
  if (!target) return <Navigate to="/" replace />

  if (shelf.isError || lastTrip.isError)
    return (
      <LoadError
        message="여행을 불러오지 못했어요."
        onRetry={() => {
          if (shelf.isError) shelf.refetch()
          if (lastTrip.isError) lastTrip.refetch()
        }}
      />
    )
  if (shelf.isPending || lastTrip.isPending) return <p role="status">여행을 찾는 중…</p>

  const to = currentTripTarget(target, {
    trips: shelf.data,
    today: today(),
    lastTripId: lastTrip.data,
    lastDay: readLastDay,
  })
  return <Navigate to={to} replace />
}
