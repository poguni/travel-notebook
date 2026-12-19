import { preparePhoto, type PhotoQuality } from '../../lib/photo'
import { supabase } from '../../lib/supabase'
import { BUCKET } from './api'

/**
 * 표지 사진 (PRD F-03): 날짜별 쪽의 사진을 "표지로" 고르거나, 표지 사진을 따로 올립니다.
 * 따로 올린 사진은 {user_id}/{trip_id}/cover-{uuid}.{ext} 한 파일이고(여행을 지우면 폴더째 지워짐),
 * 쪽 사진을 고른 경우는 그 사진의 썸네일 경로를 그대로 씁니다.
 */

/** 양식에서 고른 표지 사진의 바뀜 */
export type CoverChange = { kind: 'keep' } | { kind: 'set'; file: File } | { kind: 'remove' }

/** 따로 올린 표지 사진인지 (쪽 사진은 tn_photos가 파일을 가지므로 표지를 바꿔도 지우지 않습니다) */
export const isUploadedCover = (path: string | null | undefined): path is string =>
  !!path && /\/cover-[^/]+$/.test(path)

/** 표지 사진 파일을 줄여 올리고 경로를 돌려줍니다. 설정한 사진 화질의 보기용 크기로 올려 인쇄에서도 선명합니다. */
export async function uploadCoverFile(
  userId: string,
  tripId: string,
  file: File,
  quality: PhotoQuality,
): Promise<string> {
  const p = await preparePhoto(file, quality)
  const path = `${userId}/${tripId}/cover-${crypto.randomUUID()}.${p.ext}`
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, p.full, { contentType: p.ext === 'webp' ? 'image/webp' : 'image/jpeg' })
  if (error) throw error
  return path
}

/**
 * 표지 사진을 바꿉니다(null이면 뺌). 행을 먼저 고친 뒤, 앞서 따로 올린 표지 파일이면 지웁니다.
 * 예전 파일을 지우지 못해도 표지는 이미 바뀌었으므로 오류로 보지 않습니다(빈 파일만 남음).
 */
export async function changeCover(
  tripId: string,
  next: string | null,
  previous: string | null,
): Promise<void> {
  const { error } = await supabase
    .from('tn_trips')
    .update({ cover_photo_path: next })
    .eq('id', tripId)
  if (error) throw error
  if (isUploadedCover(previous) && previous !== next)
    await supabase.storage.from(BUCKET).remove([previous])
}

/** 표지 사진 파일을 올리고 표지로 정합니다. 표지로 정하지 못하면 올린 파일을 지웁니다. */
export async function setUploadedCover(
  userId: string,
  tripId: string,
  file: File,
  quality: PhotoQuality,
  previous: string | null,
): Promise<void> {
  const path = await uploadCoverFile(userId, tripId, file, quality)
  try {
    await changeCover(tripId, path, previous)
  } catch (e) {
    await supabase.storage.from(BUCKET).remove([path])
    throw e
  }
}

/** 양식의 표지 사진 바뀜을 적용합니다 (새 여행·여행 설정에서 여행을 저장한 뒤) */
export async function applyCoverChange(
  userId: string,
  tripId: string,
  change: CoverChange,
  quality: PhotoQuality,
  previous: string | null,
): Promise<void> {
  if (change.kind === 'set') await setUploadedCover(userId, tripId, change.file, quality, previous)
  else if (change.kind === 'remove') await changeCover(tripId, null, previous)
}
