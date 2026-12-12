import { queryOptions, useQuery } from '@tanstack/react-query'
import { datesInRange } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { dayChanges, formToTrip, type Trip, type TripFormValues } from './tripRules'

export const BUCKET = 'tn-photos'

/** 책장에 꽂을 여행 한 권 */
export interface ShelfTrip extends Trip {
  dayCount: number
  /** 세 줄 기록이나 사진이 하나라도 있는 쪽 */
  recordedDays: number
  photoCount: number
}

/** 표지 화면의 쪽 한 장 요약 */
export interface DaySummary {
  id: string
  date: string
  firstLine: string | null
  photoCount: number
  recorded: boolean
}

export interface TripDetail {
  trip: Trip
  days: DaySummary[]
}

export const tripKeys = {
  shelf: ['trips'] as const,
  detail: (id: string) => ['trips', id] as const,
}

const firstLineOf = (lines: string[]) => lines.find((l) => l.trim())?.trim() ?? null

function countBy<T>(rows: T[], key: (row: T) => string): Map<string, number> {
  const map = new Map<string, number>()
  for (const r of rows) map.set(key(r), (map.get(key(r)) ?? 0) + 1)
  return map
}

async function fetchShelf(): Promise<ShelfTrip[]> {
  const [trips, days, photos] = await Promise.all([
    supabase.from('tn_trips').select('*'),
    supabase.from('tn_days').select('id, trip_id, lines'),
    supabase.from('tn_photos').select('trip_id, day_id'),
  ])
  if (trips.error) throw trips.error
  if (days.error) throw days.error
  if (photos.error) throw photos.error

  const photosByDay = countBy(photos.data, (p) => p.day_id)
  const photosByTrip = countBy(photos.data, (p) => p.trip_id)
  const dayCount = countBy(days.data, (d) => d.trip_id)
  const recorded = countBy(
    days.data.filter((d) => firstLineOf(d.lines) || photosByDay.has(d.id)),
    (d) => d.trip_id,
  )
  return trips.data.map((t) => ({
    ...t,
    dayCount: dayCount.get(t.id) ?? 0,
    recordedDays: recorded.get(t.id) ?? 0,
    photoCount: photosByTrip.get(t.id) ?? 0,
  }))
}

async function fetchTrip(id: string): Promise<TripDetail | null> {
  const [trip, days, photos] = await Promise.all([
    supabase.from('tn_trips').select('*').eq('id', id).maybeSingle(),
    supabase.from('tn_days').select('id, date, lines').eq('trip_id', id).order('date'),
    supabase.from('tn_photos').select('day_id').eq('trip_id', id),
  ])
  if (trip.error) throw trip.error
  if (days.error) throw days.error
  if (photos.error) throw photos.error
  if (!trip.data) return null

  const photosByDay = countBy(photos.data, (p) => p.day_id)
  return {
    trip: trip.data,
    days: days.data.map((d) => {
      const firstLine = firstLineOf(d.lines)
      const photoCount = photosByDay.get(d.id) ?? 0
      return {
        id: d.id,
        date: d.date,
        firstLine,
        photoCount,
        recorded: !!firstLine || photoCount > 0,
      }
    }),
  }
}

export function useShelf() {
  return useQuery({ queryKey: tripKeys.shelf, queryFn: fetchShelf })
}

/** 여행 한 권 (화면에 들어가기 전에 미리 받을 때도 같은 키를 씁니다: app/prefetch.ts) */
export const tripQuery = (id: string) =>
  queryOptions({ queryKey: tripKeys.detail(id), queryFn: () => fetchTrip(id) })

export function useTrip(id: string) {
  return useQuery(tripQuery(id))
}

/** 날짜별 쪽을 만듭니다. 이미 있는 날짜는 그대로 둡니다. */
async function addDays(tripId: string, dates: string[]): Promise<void> {
  if (dates.length === 0) return
  const { error } = await supabase.from('tn_days').upsert(
    dates.map((date) => ({ trip_id: tripId, date })),
    { onConflict: 'trip_id,date', ignoreDuplicates: true },
  )
  if (error) throw error
}

/** 새 여행을 만들고 기간 안의 날짜별 쪽을 함께 만듭니다. */
export async function createTrip(values: TripFormValues): Promise<Trip> {
  const { data: trip, error } = await supabase
    .from('tn_trips')
    .insert(formToTrip(values))
    .select()
    .single()
  if (error) throw error
  try {
    await addDays(trip.id, datesInRange(trip.start_date, trip.end_date))
  } catch (e) {
    // 쪽 없이 여행만 남지 않도록 되돌립니다
    await supabase.from('tn_trips').delete().eq('id', trip.id)
    throw e
  }
  return trip
}

/**
 * 기간을 바꾸면 지워질 쪽 가운데 기록(글·사진·장소·날씨·기분·꾸미기)이 있는 날짜.
 * 이 목록이 비어 있지 않으면 저장 전에 확인을 받습니다.
 */
export async function datesWithContent(tripId: string, dates: string[]): Promise<string[]> {
  if (dates.length === 0) return []
  const { data: days, error } = await supabase
    .from('tn_days')
    .select('id, date, lines, weather, mood, decorations')
    .eq('trip_id', tripId)
    .in('date', dates)
  if (error) throw error
  const ids = days.map((d) => d.id)
  const [photos, places] = await Promise.all([
    supabase.from('tn_photos').select('day_id').in('day_id', ids),
    supabase.from('tn_places').select('day_id').in('day_id', ids),
  ])
  if (photos.error) throw photos.error
  if (places.error) throw places.error
  const withFiles = new Set([...photos.data, ...places.data].map((r) => r.day_id))
  return days
    .filter(
      (d) =>
        firstLineOf(d.lines) ||
        d.weather ||
        d.mood ||
        Object.keys(d.decorations ?? {}).length > 0 ||
        withFiles.has(d.id),
    )
    .map((d) => d.date)
    .sort()
}

/** 사진 파일 경로를 Storage에서 지웁니다. */
async function removeFiles(paths: string[]): Promise<void> {
  if (paths.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(paths)
  if (error) throw error
}

/** 여행 정보를 고칩니다. 기간이 바뀌면 쪽을 더하고, 기간 밖 쪽은 사진 파일과 함께 지웁니다. */
export async function updateTrip(trip: Trip, values: TripFormValues): Promise<Trip> {
  const { data: days, error: daysError } = await supabase
    .from('tn_days')
    .select('id, date')
    .eq('trip_id', trip.id)
  if (daysError) throw daysError
  const { add, remove } = dayChanges(
    days.map((d) => d.date),
    values.startDate,
    values.endDate,
  )

  const { data: saved, error } = await supabase
    .from('tn_trips')
    .update(formToTrip(values))
    .eq('id', trip.id)
    .select()
    .single()
  if (error) throw error
  await addDays(trip.id, add)

  if (remove.length > 0) {
    const removeIds = days.filter((d) => remove.includes(d.date)).map((d) => d.id)
    const { data: photos, error: photoError } = await supabase
      .from('tn_photos')
      .select('storage_path, thumb_path')
      .in('day_id', removeIds)
    if (photoError) throw photoError
    // 파일을 먼저 지우고 행을 지웁니다 (행을 먼저 지우면 파일 경로를 잃어버림)
    await removeFiles(photos.flatMap((p) => [p.storage_path, p.thumb_path]))
    const { error: deleteError } = await supabase.from('tn_days').delete().in('id', removeIds)
    if (deleteError) throw deleteError
    // 지운 사진이 표지 사진이었다면 표지에서도 뺍니다
    if (saved.cover_photo_path && photos.some((p) => p.thumb_path === saved.cover_photo_path)) {
      const { data, error: coverError } = await supabase
        .from('tn_trips')
        .update({ cover_photo_path: null })
        .eq('id', trip.id)
        .select()
        .single()
      if (coverError) throw coverError
      return data
    }
  }
  return saved
}

/**
 * Storage 폴더 바로 아래 파일을 모두 지웁니다(하위 폴더는 그대로). 지울 파일이 남아 있는 동안
 * 1000개씩 지우고, 지워지지 않는 파일이 있어도 끝없이 돌지 않도록 횟수를 둡니다.
 */
export async function removeFolderFiles(folder: string): Promise<void> {
  for (let round = 0; ; round++) {
    const { data: entries, error } = await supabase.storage
      .from(BUCKET)
      .list(folder, { limit: 1000 })
    if (error) throw error
    const files = entries.filter((f) => f.id !== null)
    if (files.length === 0) return
    if (round >= 20) throw new Error('사진 파일을 모두 지우지 못했어요.')
    await removeFiles(files.map((f) => `${folder}/${f.name}`))
  }
}

/** 여행을 지웁니다. 사진 파일(tn-photos/{user_id}/{trip_id}/)을 먼저 지우고, 행은 연결된 기록과 함께 지워집니다. */
export async function deleteTrip(userId: string, tripId: string): Promise<void> {
  await removeFolderFiles(`${userId}/${tripId}`)
  const { error } = await supabase.from('tn_trips').delete().eq('id', tripId)
  if (error) throw error
}
