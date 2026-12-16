import { useQuery } from '@tanstack/react-query'
import type { PhotoQuality } from '../../lib/photo'
import { supabase } from '../../lib/supabase'
import { BUCKET, uploadFiles } from '../days/api'
import { atlasUrl, buildShape, type AtlasTopology } from './atlasGeo'
import {
  DEFAULT_FILL,
  DEFAULT_MARK,
  isFillColor,
  isMark,
  type AtlasName,
  type FillColor,
  type Mark,
  type Visit,
} from './recordRules'

// 여행기록 데이터 (PRD 9.7.1 tn_visits, tn_settings.atlas_mark)

export const recordKeys = {
  visits: ['visits'] as const,
  points: (tripId: string) => ['visits', 'points', tripId] as const,
  mark: ['settings', 'atlasMark'] as const,
  fill: ['settings', 'atlasFill'] as const,
  atlas: (name: AtlasName) => ['atlas', name] as const,
}

/** 이 계정의 방문 기록 전부 (지도마다 거르는 것은 화면에서) */
export function useVisits() {
  return useQuery({
    queryKey: recordKeys.visits,
    queryFn: async (): Promise<Visit[]> => {
      const { data, error } = await supabase.from('tn_visits').select('*').order('created_at')
      if (error) throw error
      return data
    },
  })
}

/** 지도 모양 (public/atlas/*.json). 바뀌지 않으므로 한 번 받으면 다시 받지 않습니다. */
export function useAtlas(name: AtlasName) {
  return useQuery({
    queryKey: recordKeys.atlas(name),
    queryFn: async () => {
      const res = await fetch(atlasUrl(name))
      if (!res.ok) throw new Error(`지도 데이터를 받지 못했어요 (${res.status})`)
      return buildShape(name, (await res.json()) as AtlasTopology)
    },
    staleTime: Infinity,
    gcTime: Infinity,
  })
}

/** 표시 방식 (설정 행이 없거나 모르는 값이면 도장) */
export function useAtlasMark() {
  return useQuery({
    queryKey: recordKeys.mark,
    queryFn: async (): Promise<Mark> => {
      const { data, error } = await supabase.from('tn_settings').select('atlas_mark').maybeSingle()
      if (error) throw error
      return isMark(data?.atlas_mark) ? data.atlas_mark : DEFAULT_MARK
    },
  })
}

export async function saveAtlasMark(userId: string, mark: Mark): Promise<void> {
  const { error } = await supabase
    .from('tn_settings')
    .update({ atlas_mark: mark })
    .eq('user_id', userId)
  if (error) throw error
}

/** 색칠 색 (설정 행이 없거나 모르는 값이면 테마 색) */
export function useAtlasFill() {
  return useQuery({
    queryKey: recordKeys.fill,
    queryFn: async (): Promise<FillColor> => {
      const { data, error } = await supabase.from('tn_settings').select('atlas_fill').maybeSingle()
      if (error) throw error
      return isFillColor(data?.atlas_fill) ? data.atlas_fill : DEFAULT_FILL
    },
  })
}

export async function saveAtlasFill(userId: string, fill: FillColor): Promise<void> {
  const { error } = await supabase
    .from('tn_settings')
    .update({ atlas_fill: fill })
    .eq('user_id', userId)
  if (error) throw error
}

/** 여행 한 권의 장소·사진 가운데 위치가 있는 것의 좌표 (여행에서 불러오기) */
export function useTripPoints(tripId: string | null) {
  return useQuery({
    queryKey: recordKeys.points(tripId ?? ''),
    enabled: !!tripId,
    queryFn: async (): Promise<{ lng: number; lat: number }[]> => {
      const [places, photos] = await Promise.all([
        supabase.from('tn_places').select('lat, lng').eq('trip_id', tripId!).order('visit_order'),
        supabase.from('tn_photos').select('lat, lng').eq('trip_id', tripId!).order('created_at'),
      ])
      if (places.error) throw places.error
      if (photos.error) throw photos.error
      return [...places.data, ...photos.data].flatMap((p) =>
        p.lat != null && p.lng != null ? [{ lng: p.lng, lat: p.lat }] : [],
      )
    },
  })
}

/** 여러 지역을 한 번에 기록합니다 (여행에서 불러오기) */
export async function importVisits(rows: VisitInput[]): Promise<void> {
  const { error } = await supabase.from('tn_visits').insert(rows)
  if (error) throw error
}

/** 양식에서 저장하는 값 (사진은 따로) */
export interface VisitInput {
  atlas: AtlasName
  region_code: string
  year: number
  month: number | null
  day: number | null
  memo: string | null
  companions: string | null
  trip_id: string | null
  sticker: string | null
  fill_color: string | null
}

/** 사진 바꾸기: 그대로 두기, 빼기, 새 파일로 바꾸기(처음 올리기 포함) */
export type PhotoChange = { kind: 'keep' } | { kind: 'remove' } | { kind: 'replace'; file: File }

/** 여행기록 사진은 {user_id}/visits/ 아래에 둡니다 (데이터 모두 삭제가 함께 지움) */
const VISIT_FOLDER = 'visits'

async function uploadVisitPhoto(userId: string, file: File, quality: PhotoQuality) {
  const f = await uploadFiles(userId, VISIT_FOLDER, file, quality)
  return { photo_path: f.storage_path, thumb_path: f.thumb_path }
}

async function removeFiles(paths: (string | null)[]): Promise<void> {
  const list = paths.filter((p): p is string => !!p)
  if (list.length === 0) return
  const { error } = await supabase.storage.from(BUCKET).remove(list)
  if (error) throw error
}

/** 기록을 만듭니다. 사진이 있으면 먼저 올리고, 행을 못 만들면 올린 파일을 지웁니다. */
export async function createVisit(
  userId: string,
  input: VisitInput,
  photo: PhotoChange,
  quality: PhotoQuality,
): Promise<void> {
  const files =
    photo.kind === 'replace' ? await uploadVisitPhoto(userId, photo.file, quality) : null
  const { error } = await supabase.from('tn_visits').insert({ ...input, ...files })
  if (error) {
    if (files) await removeFiles([files.photo_path, files.thumb_path]).catch(() => {})
    throw error
  }
}

/**
 * 기록을 고칩니다. 새 사진은 먼저 올리고, 행을 고친 뒤에 예전 사진을 지웁니다.
 * 중간에 실패해도 기록이 사진을 잃지 않습니다.
 */
export async function updateVisit(
  userId: string,
  visit: Visit,
  input: VisitInput,
  photo: PhotoChange,
  quality: PhotoQuality,
): Promise<void> {
  const uploaded =
    photo.kind === 'replace' ? await uploadVisitPhoto(userId, photo.file, quality) : null
  const files = photo.kind === 'remove' ? { photo_path: null, thumb_path: null } : (uploaded ?? {})
  const { error } = await supabase
    .from('tn_visits')
    .update({ ...input, ...files })
    .eq('id', visit.id)
  if (error) {
    if (uploaded) await removeFiles([uploaded.photo_path, uploaded.thumb_path]).catch(() => {})
    throw error
  }
  if (photo.kind !== 'keep') await removeFiles([visit.photo_path, visit.thumb_path])
}

/** 기록을 지웁니다. 사진 파일을 먼저 지우고 행을 지웁니다. */
export async function deleteVisit(visit: Visit): Promise<void> {
  await removeFiles([visit.photo_path, visit.thumb_path])
  const { error } = await supabase.from('tn_visits').delete().eq('id', visit.id)
  if (error) throw error
}
