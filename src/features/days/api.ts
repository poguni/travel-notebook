import { useQuery } from '@tanstack/react-query'
import type { Tables } from '../../lib/database.types'
import { preparePhoto } from '../../lib/photo'
import { supabase } from '../../lib/supabase'

export const BUCKET = 'tn-photos'

export type Day = Tables<'tn_days'>
export type Photo = Tables<'tn_photos'>

export interface DayDetail {
  day: Day
  photos: Photo[]
}

export const dayKeys = {
  detail: (tripId: string, date: string) => ['trips', tripId, 'day', date] as const,
  signed: (paths: string[]) => ['signed', ...paths] as const,
}

async function fetchDay(tripId: string, date: string): Promise<DayDetail | null> {
  const { data: day, error } = await supabase
    .from('tn_days')
    .select('*')
    .eq('trip_id', tripId)
    .eq('date', date)
    .maybeSingle()
  if (error) throw error
  if (!day) return null
  const { data: photos, error: photoError } = await supabase
    .from('tn_photos')
    .select('*')
    .eq('day_id', day.id)
    .order('position')
  if (photoError) throw photoError
  return { day, photos }
}

export function useDay(tripId: string, date: string) {
  return useQuery({ queryKey: dayKeys.detail(tripId, date), queryFn: () => fetchDay(tripId, date) })
}

/**
 * 비공개 버킷의 사진을 보여 줄 임시 주소 (1시간). 여러 장을 한 번에 받습니다.
 * 주소가 만료되기 전에 새로 받도록 50분 동안만 캐시에 둡니다.
 */
export function useSignedUrls(paths: string[]) {
  return useQuery({
    queryKey: dayKeys.signed(paths),
    enabled: paths.length > 0,
    staleTime: 50 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
      if (error) throw error
      const map: Record<string, string> = {}
      for (const item of data) if (item.path && item.signedUrl) map[item.path] = item.signedUrl
      return map
    },
  })
}

export async function saveLines(dayId: string, lines: string[]): Promise<void> {
  const { error } = await supabase.from('tn_days').update({ lines }).eq('id', dayId)
  if (error) throw error
}

export async function saveCaption(photoId: string, caption: string): Promise<void> {
  const { error } = await supabase
    .from('tn_photos')
    .update({ caption: caption.trim() || null })
    .eq('id', photoId)
  if (error) throw error
}

/** 사진 한 장을 줄여서 올리고 행을 만듭니다. */
export async function uploadPhoto(
  userId: string,
  tripId: string,
  dayId: string,
  file: File,
  position: number,
): Promise<void> {
  const p = await preparePhoto(file)
  const base = `${userId}/${tripId}/${crypto.randomUUID()}`
  const storagePath = `${base}.${p.ext}`
  const thumbPath = `${base}_thumb.${p.ext}`
  const contentType = p.ext === 'webp' ? 'image/webp' : 'image/jpeg'
  const bucket = supabase.storage.from(BUCKET)

  const [full, thumb] = await Promise.all([
    bucket.upload(storagePath, p.full, { contentType }),
    bucket.upload(thumbPath, p.thumb, { contentType }),
  ])
  const { error } = full.error
    ? full
    : thumb.error
      ? thumb
      : await supabase.from('tn_photos').insert({
          trip_id: tripId,
          day_id: dayId,
          storage_path: storagePath,
          thumb_path: thumbPath,
          position,
          width: p.width,
          height: p.height,
          taken_at: p.takenAt,
        })
  if (error) {
    // 행을 만들지 못했으면 올린 파일도 지워 고아 파일이 남지 않게 합니다
    await bucket.remove([storagePath, thumbPath])
    throw error
  }
}

/** 사진을 뺍니다: 파일 → 행 순서. 표지 사진이었다면 표지에서도 뺍니다. */
export async function deletePhoto(photo: Photo, coverPath: string | null): Promise<void> {
  const { error: fileError } = await supabase.storage
    .from(BUCKET)
    .remove([photo.storage_path, photo.thumb_path])
  if (fileError) throw fileError
  const { error } = await supabase.from('tn_photos').delete().eq('id', photo.id)
  if (error) throw error
  if (coverPath === photo.thumb_path) await setCoverPhoto(photo.trip_id, null)
}

/** 바뀐 순서대로 position을 다시 매깁니다. */
export async function reorderPhotos(photos: Photo[]): Promise<void> {
  const results = await Promise.all(
    photos.map((p, i) =>
      p.position === i
        ? Promise.resolve({ error: null })
        : supabase.from('tn_photos').update({ position: i }).eq('id', p.id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}

/** 표지 사진 (썸네일 경로를 씁니다. 표지는 작게 보이므로 충분) */
export async function setCoverPhoto(tripId: string, thumbPath: string | null): Promise<void> {
  const { error } = await supabase
    .from('tn_trips')
    .update({ cover_photo_path: thumbPath })
    .eq('id', tripId)
  if (error) throw error
}
