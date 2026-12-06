import type { Trip } from '../trips/tripRules'

/** 쪽 도장 (DESIGN.md 4.7)에 쓸 글자. 비어 있으면 여행지 이름, 그것도 없으면 여행 제목을 씁니다. */
export function pageStampText(
  trip: Pick<Trip, 'stamp_label' | 'code' | 'destination' | 'title'>,
  date: string,
) {
  const fallback = trip.destination?.trim() || trip.title.trim()
  const city = trip.stamp_label?.trim() || fallback
  return {
    city,
    code: trip.code?.trim() || city,
    date: date.replaceAll('-', '.'),
  }
}

/** 그날 기록(글·사진)이 하나라도 있으면 쪽 도장을 찍습니다. */
export function hasRecord(lines: readonly string[] | null | undefined, photoCount: number) {
  return photoCount > 0 || (lines ?? []).some((l) => l.trim() !== '')
}
