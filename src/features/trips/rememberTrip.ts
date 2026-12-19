import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { rememberRecentTrip } from '../../app/offlineCache'
import { useAuth } from '../auth/AuthContext'
import { saveLastTripId, settingsKeys } from '../settings/api'

const dayKey = (tripId: string) => `tn-last-day:${tripId}`

/** 이 기기에서 그 여행의 마지막으로 연 쪽 날짜 */
export function readLastDay(tripId: string): string | null {
  try {
    return localStorage.getItem(dayKey(tripId))
  } catch {
    return null
  }
}

/**
 * 연 여행을 "마지막으로 연 여행"으로 기억합니다 (구현 계획 보완 13).
 * 여행은 계정(tn_settings.last_trip_id)에 저장해 기기 간에 이어지고,
 * 쪽 날짜는 이 기기에만 둡니다. 저장에 실패해도 화면에는 영향이 없습니다.
 */
export function useRememberTrip(tripId: string | undefined, date?: string) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const userId = user?.id

  useEffect(() => {
    if (!tripId || !date) return
    try {
      localStorage.setItem(dayKey(tripId), date)
    } catch {
      // 저장소를 쓸 수 없는 브라우저(사생활 보호 모드 등)는 DAY 1로 엽니다
    }
  }, [tripId, date])

  useEffect(() => {
    // 최근 연 여행은 인터넷 없이도 읽을 수 있게 기기에 남깁니다 (app/offlineCache.ts)
    if (tripId) rememberRecentTrip(tripId)
  }, [tripId])

  useEffect(() => {
    if (!tripId || !userId) return
    // 이미 기억한 여행이면 다시 저장하지 않습니다
    if (queryClient.getQueryData(settingsKeys.lastTrip) === tripId) return
    queryClient.setQueryData(settingsKeys.lastTrip, tripId)
    saveLastTripId(userId, tripId).catch((e) => {
      console.warn('마지막으로 연 여행을 저장하지 못했어요', e)
      queryClient.removeQueries({ queryKey: settingsKeys.lastTrip, exact: true })
    })
  }, [tripId, userId, queryClient])
}
