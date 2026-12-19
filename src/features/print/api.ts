import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Day, Photo } from '../days/api'

/** 인쇄할 하루 쪽: 그날 기록과 사진 (사진은 순서대로) */
export interface PrintDay {
  day: Day
  photos: Photo[]
}

/** 여행 한 권의 모든 쪽과 사진을 한 번에 받습니다 (수첩 인쇄, PRD F-16) */
async function fetchPrintDays(tripId: string): Promise<PrintDay[]> {
  const [days, photos] = await Promise.all([
    supabase.from('tn_days').select('*').eq('trip_id', tripId).order('date'),
    supabase.from('tn_photos').select('*').eq('trip_id', tripId).order('position'),
  ])
  if (days.error) throw days.error
  if (photos.error) throw photos.error
  return days.data.map((day) => ({
    day,
    photos: photos.data.filter((p) => p.day_id === day.id),
  }))
}

export function usePrintDays(tripId: string) {
  return useQuery({
    queryKey: ['trips', tripId, 'print'],
    queryFn: () => fetchPrintDays(tripId),
  })
}
