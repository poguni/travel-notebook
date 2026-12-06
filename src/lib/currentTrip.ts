// "현재 여행" 고르기 (PRD 5.2, 구현 계획 4.3)
// 1. 오늘이 기간 안에 있는 여행 (여러 개면 시작일이 늦은 것) → 오늘 쪽
// 2. 없으면 마지막으로 연 여행 → 마지막으로 연 쪽, 없으면 DAY 1
// 3. 여행이 하나도 없으면 새 여행 만들기

import type { TripSection } from '../app/nav'

export interface TripPeriod {
  id: string
  start_date: string
  end_date: string
}

export interface CurrentTripInput {
  trips: TripPeriod[]
  today: string
  lastTripId: string | null
  /** 이 기기에서 그 여행의 마지막으로 연 쪽 날짜 */
  lastDay: (tripId: string) => string | null
}

/** 현재 여행과, 그 여행에서 열 쪽의 날짜 */
export function pickCurrentTrip({
  trips,
  today,
  lastTripId,
  lastDay,
}: CurrentTripInput): { trip: TripPeriod; date: string } | null {
  const ongoing = trips
    .filter((t) => t.start_date <= today && today <= t.end_date)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))[0]
  if (ongoing) return { trip: ongoing, date: today }

  const last = trips.find((t) => t.id === lastTripId)
  if (!last) {
    if (trips.length === 0) return null
    // 마지막으로 연 여행을 모르면(처음이거나 지워짐) 시작일이 가장 늦은 여행
    const latest = [...trips].sort((a, b) => b.start_date.localeCompare(a.start_date))[0]
    return { trip: latest, date: latest.start_date }
  }
  const day = lastDay(last.id)
  // 기간을 바꿔 그 쪽이 없어졌으면 DAY 1
  const inPeriod = day !== null && last.start_date <= day && day <= last.end_date
  return { trip: last, date: inPeriod ? day : last.start_date }
}

/** 바로 가기 주소가 보낼 화면 */
export function currentTripTarget(section: TripSection, input: CurrentTripInput): string {
  const picked = pickCurrentTrip(input)
  if (!picked) return '/trips/new'
  const base = `/trips/${picked.trip.id}`
  return section === 'days' ? `${base}/days/${picked.date}` : `${base}/${section}`
}
