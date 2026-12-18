import { queryOptions, useQuery } from '@tanstack/react-query'
import { DEFAULT_PHOTO_QUALITY, isPhotoQuality, type PhotoQuality } from '../../lib/photo'
import { supabase } from '../../lib/supabase'
import { BUCKET, removeFolderFiles } from '../trips/api'
import { isTheme, type Theme } from '../../theme/themes'
import type { BackupInfo } from './backup'

/**
 * 이 사용자의 설정 행을 읽습니다. 처음 로그인했다면 지금 쓰는 테마로 행을 만듭니다.
 * 돌려주는 값은 계정에 저장된 테마입니다.
 */
export async function ensureSettings(localTheme: Theme): Promise<Theme> {
  const { data, error } = await supabase.from('tn_settings').select('theme').maybeSingle()
  if (error) throw error
  if (data) return isTheme(data.theme) ? data.theme : localTheme

  // 두 기기에서 동시에 처음 로그인해도 행이 하나만 생기도록 겹치면 무시합니다
  const { error: insertError } = await supabase
    .from('tn_settings')
    .upsert({ theme: localTheme }, { onConflict: 'user_id', ignoreDuplicates: true })
  if (insertError) throw insertError
  return localTheme
}

export async function saveTheme(userId: string, theme: Theme): Promise<void> {
  const { error } = await supabase.from('tn_settings').update({ theme }).eq('user_id', userId)
  if (error) throw error
}

export const settingsKeys = { lastTrip: ['settings', 'lastTrip'] as const }

/** 마지막으로 연 여행 (기기 간에 이어짐). 설정 행이 아직 없으면 null */
export async function fetchLastTripId(): Promise<string | null> {
  const { data, error } = await supabase.from('tn_settings').select('last_trip_id').maybeSingle()
  if (error) throw error
  return data?.last_trip_id ?? null
}

export async function saveLastTripId(userId: string, tripId: string): Promise<void> {
  const { error } = await supabase
    .from('tn_settings')
    .update({ last_trip_id: tripId })
    .eq('user_id', userId)
  if (error) throw error
}

export const DISPLAY_NAME_MAX = 40

export const profileKeys = {
  name: ['settings', 'displayName'] as const,
  photoQuality: ['settings', 'photoQuality'] as const,
  backup: ['settings', 'backup'] as const,
}

/** 표시 이름 (설정 행이 아직 없거나 비었으면 null) */
export function useDisplayName() {
  return useQuery({
    queryKey: profileKeys.name,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from('tn_settings')
        .select('display_name')
        .maybeSingle()
      if (error) throw error
      return data?.display_name ?? null
    },
  })
}

/** 앞뒤 공백을 빼고, 비면 null (이름 없이 "내 책장"으로 보임) */
export function normalizeDisplayName(text: string): string | null {
  const name = text.trim().slice(0, DISPLAY_NAME_MAX)
  return name === '' ? null : name
}

export async function saveDisplayName(userId: string, name: string | null): Promise<void> {
  const { error } = await supabase
    .from('tn_settings')
    .update({ display_name: name })
    .eq('user_id', userId)
  if (error) throw error
}

/** 사진 화질 (설정 행이 없거나 모르는 값이면 기본) */
export const photoQualityQuery = queryOptions({
  queryKey: profileKeys.photoQuality,
  queryFn: async (): Promise<PhotoQuality> => {
    const { data, error } = await supabase.from('tn_settings').select('photo_quality').maybeSingle()
    if (error) throw error
    return isPhotoQuality(data?.photo_quality) ? data.photo_quality : DEFAULT_PHOTO_QUALITY
  },
})

export function usePhotoQuality() {
  return useQuery(photoQualityQuery)
}

export async function savePhotoQuality(userId: string, quality: PhotoQuality): Promise<void> {
  const { error } = await supabase
    .from('tn_settings')
    .update({ photo_quality: quality })
    .eq('user_id', userId)
  if (error) throw error
}

/** 마지막 JSON 내보내기 때 (백업 알림). 설정 행이 아직 없으면 null */
export function useBackupInfo() {
  return useQuery({
    queryKey: profileKeys.backup,
    queryFn: async (): Promise<BackupInfo | null> => {
      const { data, error } = await supabase
        .from('tn_settings')
        .select('last_export_at, created_at')
        .maybeSingle()
      if (error) throw error
      return data ? { lastExportAt: data.last_export_at, createdAt: data.created_at } : null
    },
  })
}

export async function saveLastExportAt(userId: string, at: Date): Promise<void> {
  const { error } = await supabase
    .from('tn_settings')
    .update({ last_export_at: at.toISOString() })
    .eq('user_id', userId)
  if (error) throw error
}

/**
 * "여행 수첩 데이터 모두 삭제" (PRD F-01, 구현 계획 결정 2): 로그인 계정과 다른 앱의 데이터는 두고
 * 이 앱의 사진 파일(tn-photos/{user_id}/, 여행기록 사진 visits/ 포함)과 tn_ 행만 지웁니다. 파일을 먼저 지우고 행을 지웁니다.
 * 설정 행은 남기되(테마·사진 화질은 유지) 표시 이름과 마지막 여행을 비웁니다.
 */
export async function deleteAllData(userId: string): Promise<void> {
  const { data: entries, error } = await supabase.storage.from(BUCKET).list(userId, { limit: 1000 })
  if (error) throw error
  // 여행마다 폴더가 있고({user_id}/{trip_id}/), 혹시 바로 아래에 놓인 파일도 지웁니다
  for (const e of entries) if (e.id === null) await removeFolderFiles(`${userId}/${e.name}`)
  await removeFolderFiles(userId)

  const trips = await supabase.from('tn_trips').delete().eq('user_id', userId)
  if (trips.error) throw trips.error
  const visits = await supabase.from('tn_visits').delete().eq('user_id', userId)
  if (visits.error) throw visits.error
  const settings = await supabase
    .from('tn_settings')
    .update({ display_name: null, last_trip_id: null })
    .eq('user_id', userId)
  if (settings.error) throw settings.error

  // 이 기기에 남은 임시 기록(지운 쪽의 쓰다 만 글, 마지막으로 본 날)도 지웁니다
  for (const key of Object.keys(localStorage))
    if (key.startsWith('tn-draft:') || key.startsWith('tn-last-day:')) localStorage.removeItem(key)
}
