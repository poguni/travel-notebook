import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'

/** 내보내는 표 (tn_settings는 한 행이라 따로 둡니다). 부모 → 자식 순서 */
export const EXPORT_TABLES = [
  'tn_trips',
  'tn_days',
  'tn_photos',
  'tn_places',
  'tn_expenses',
  'tn_checklist_items',
  'tn_plans',
  'tn_visits',
] as const
export type ExportTable = (typeof EXPORT_TABLES)[number]

export interface ExportFile {
  app: 'travel-notebook'
  /** 파일 모양이 바뀌면 올립니다 */
  format: 1
  exported_at: string
  user_id: string
  /** 사진은 파일 대신 Storage 경로(tn_photos.storage_path·thumb_path, tn_trips.cover_photo_path, tn_visits.photo_path·thumb_path)만 담습니다 */
  photos_note: string
  settings: Tables<'tn_settings'> | null
  tables: { [K in ExportTable]: Tables<K>[] }
}

/** 데이터 API가 한 번에 돌려주는 행 수의 한도보다 작게 나눠 받습니다 */
const PAGE = 500

async function fetchAll(table: ExportTable, userId: string): Promise<unknown[]> {
  const rows: unknown[] = []
  for (let from = 0; ; from += PAGE) {
    // RLS가 자기 행만 주지만, 다른 사용자 행이 섞이지 않도록 한 번 더 거릅니다
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .eq('user_id', userId)
      .order('created_at')
      .order('id')
      .range(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

/** 이 계정의 여행 수첩 데이터 전부 (다른 앱의 데이터는 tn_ 표가 아니므로 들어가지 않음) */
export async function collectExport(userId: string, now = new Date()): Promise<ExportFile> {
  const settings = await supabase
    .from('tn_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle()
  if (settings.error) throw settings.error
  const lists = await Promise.all(EXPORT_TABLES.map((t) => fetchAll(t, userId)))
  return {
    app: 'travel-notebook',
    format: 1,
    exported_at: now.toISOString(),
    user_id: userId,
    photos_note: '사진 파일은 들어 있지 않고 tn-photos 저장소의 경로만 들어 있어요.',
    settings: settings.data,
    tables: Object.fromEntries(EXPORT_TABLES.map((t, i) => [t, lists[i]])) as ExportFile['tables'],
  }
}

/** travel-notebook-2026-12-11.json (기기 시간 기준 날짜) */
export function exportFileName(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `travel-notebook-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

/** 여행 n개 · 쪽 n개 … 요약 (내려받은 뒤 알려 줄 때) */
export function exportSummary(file: ExportFile): string {
  const t = file.tables
  return `여행 ${t.tn_trips.length}개, 쪽 ${t.tn_days.length}개, 사진 ${t.tn_photos.length}장, 장소 ${t.tn_places.length}곳, 지출 ${t.tn_expenses.length}건, 준비물 ${t.tn_checklist_items.length}개, 일정 ${t.tn_plans.length}개, 여행기록 ${t.tn_visits.length}개`
}

/** 브라우저에서 파일로 내려받게 합니다 */
export function downloadJson(file: ExportFile, name: string): void {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  // 내려받기가 시작된 뒤에 주소를 풉니다
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
