import { queryOptions, useQuery } from '@tanstack/react-query'
import type { Json, Tables } from '../../lib/database.types'
import {
  isOldThumb,
  preparePhoto,
  rebuildThumb,
  thumbPathFor,
  type PhotoInfo,
  type PhotoQuality,
} from '../../lib/photo'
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

/** 하루 쪽 (화면에 들어가기 전에 미리 받을 때도 같은 키를 씁니다: app/prefetch.ts) */
export const dayQuery = (tripId: string, date: string) =>
  queryOptions({ queryKey: dayKeys.detail(tripId, date), queryFn: () => fetchDay(tripId, date) })

export function useDay(tripId: string, date: string) {
  return useQuery(dayQuery(tripId, date))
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

/** 줄인 사진 두 파일(보기용·썸네일)을 올린 결과와 사진에서 읽은 촬영 정보 */
interface UploadedFiles extends PhotoInfo {
  storage_path: string
  thumb_path: string
  width: number
  height: number
}

/**
 * 사진을 줄여 두 파일로 올립니다. 하나라도 실패하면 올린 것을 지우고 오류를 던집니다.
 * 파일은 {user_id}/{tripId}/ 아래에 놓이며, 여행기록 사진은 tripId 자리에 'visits'를 넣습니다.
 */
export async function uploadFiles(
  userId: string,
  tripId: string,
  file: File,
  quality: PhotoQuality,
): Promise<UploadedFiles> {
  const p = await preparePhoto(file, quality)
  const base = `${userId}/${tripId}/${crypto.randomUUID()}`
  const storagePath = `${base}.${p.ext}`
  const thumbPath = thumbPathFor(storagePath, p.ext)
  const contentType = p.ext === 'webp' ? 'image/webp' : 'image/jpeg'
  const bucket = supabase.storage.from(BUCKET)
  const [full, thumb] = await Promise.all([
    bucket.upload(storagePath, p.full, { contentType }),
    bucket.upload(thumbPath, p.thumb, { contentType }),
  ])
  const error = full.error ?? thumb.error
  if (error) {
    await bucket.remove([storagePath, thumbPath])
    throw error
  }
  return {
    storage_path: storagePath,
    thumb_path: thumbPath,
    width: p.width,
    height: p.height,
    ...p.info,
  }
}

/** 사진 한 장을 줄여서 올리고 행을 만듭니다. */
export async function uploadPhoto(
  userId: string,
  tripId: string,
  dayId: string,
  file: File,
  position: number,
  quality: PhotoQuality,
): Promise<void> {
  const files = await uploadFiles(userId, tripId, file, quality)
  const { error } = await supabase
    .from('tn_photos')
    .insert({ trip_id: tripId, day_id: dayId, position, ...files })
  if (error) {
    // 행을 만들지 못했으면 올린 파일도 지워 고아 파일이 남지 않게 합니다
    await supabase.storage.from(BUCKET).remove([files.storage_path, files.thumb_path])
    throw error
  }
}

/** 일부만 성공했을 때(사진은 바꿨지만 예전 파일을 못 지움) 사용자에게 그대로 보여 줄 오류 */
export class PartialPhotoError extends Error {}

/**
 * 사진 한 장을 다른 사진으로 바꿉니다. 순서와 설명은 그대로 두고 파일만 바꿉니다.
 * 순서: 새 파일 올리기 → 행 고치기(표지였다면 표지도) → 예전 두 파일 지우기
 * (새 사진이 확실히 자리를 잡은 뒤 지우므로, 중간에 실패해도 사진이 사라지지 않습니다)
 */
export async function replacePhoto(
  userId: string,
  photo: Photo,
  file: File,
  coverPath: string | null,
  quality: PhotoQuality,
): Promise<void> {
  const files = await uploadFiles(userId, photo.trip_id, file, quality)
  const { error } = await supabase.from('tn_photos').update(files).eq('id', photo.id)
  if (error) {
    await supabase.storage.from(BUCKET).remove([files.storage_path, files.thumb_path])
    throw error
  }
  if (coverPath === photo.thumb_path) await setCoverPhoto(photo.trip_id, files.thumb_path)
  const { error: removeError } = await supabase.storage
    .from(BUCKET)
    .remove([photo.storage_path, photo.thumb_path])
  if (removeError)
    throw new PartialPhotoError(
      '사진은 바꿨지만 예전 사진 파일을 지우지 못했어요. 인터넷 연결을 확인해 주세요.',
    )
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

/** 날씨·기분 도장 저장 (null이면 지움) */
export async function saveDayStamps(
  dayId: string,
  patch: { weather?: string | null; mood?: number | null },
): Promise<void> {
  const { error } = await supabase.from('tn_days').update(patch).eq('id', dayId)
  if (error) throw error
}

/** 꾸미기(티켓·스탬프·테이프) 저장 */
export async function saveDecorations(
  dayId: string,
  decorations: NonNullable<Json>,
): Promise<void> {
  const { error } = await supabase.from('tn_days').update({ decorations }).eq('id', dayId)
  if (error) throw error
}

/** 800px 썸네일 전에 올린 사진들 (설정 > 썸네일 다시 만들기 대상) */
export async function fetchOldThumbPhotos(): Promise<
  Pick<Photo, 'id' | 'trip_id' | 'storage_path' | 'thumb_path'>[]
> {
  const { data, error } = await supabase
    .from('tn_photos')
    .select('id, trip_id, storage_path, thumb_path')
  if (error) throw error
  return data.filter((p) => isOldThumb(p.thumb_path))
}

/**
 * 사진 한 장의 썸네일을 보기용 파일(1600px 이상)로 다시 만듭니다.
 * 순서: 보기용 파일 받기 → 새 썸네일 올리기 → 행 고치기(표지였다면 표지도) → 예전 썸네일 지우기
 * (새 썸네일이 자리를 잡은 뒤 지우므로 중간에 실패해도 사진이 사라지지 않습니다)
 */
export async function rebuildPhotoThumb(
  photo: Pick<Photo, 'id' | 'trip_id' | 'storage_path' | 'thumb_path'>,
  coverPath: string | null,
): Promise<void> {
  const bucket = supabase.storage.from(BUCKET)
  const { data: signed, error: signError } = await bucket.createSignedUrls(
    [photo.storage_path],
    600,
  )
  const url = signed?.[0]?.signedUrl
  if (signError || !url) throw signError ?? new Error('보기용 파일 주소를 받지 못했어요.')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`보기용 파일을 받지 못했어요 (${response.status}).`)
  const { thumb, ext } = await rebuildThumb(await response.blob())
  const thumbPath = thumbPathFor(photo.storage_path, ext)
  // 앞서 중간에 멈춘 적이 있으면 같은 경로에 파일이 남아 있을 수 있어 덮어씁니다
  const { error: uploadError } = await bucket.upload(thumbPath, thumb, {
    contentType: ext === 'webp' ? 'image/webp' : 'image/jpeg',
    upsert: true,
  })
  if (uploadError) throw uploadError
  const { error } = await supabase
    .from('tn_photos')
    .update({ thumb_path: thumbPath })
    .eq('id', photo.id)
  if (error) throw error
  if (coverPath === photo.thumb_path) await setCoverPhoto(photo.trip_id, thumbPath)
  await bucket.remove([photo.thumb_path])
}
