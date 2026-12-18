import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { atlasUrl, type AtlasTopology, type RegionProps } from '../records/atlasGeo'
import { isAtlasName, type AtlasName } from '../records/recordRules'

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

/** 여행기록 행 + 지도 데이터의 한글 지역 이름 (파일만 봐도 어디인지 알 수 있게. 모르는 코드면 null) */
export type ExportVisit = Tables<'tn_visits'> & { region_name: string | null }

export interface ExportFile {
  app: 'travel-notebook'
  /** 파일 모양이 바뀌면 올립니다 (2: tn_visits에 region_name 추가) */
  format: 2
  exported_at: string
  user_id: string
  /** 사진은 파일 대신 Storage 경로(tn_photos.storage_path·thumb_path, tn_trips.cover_photo_path, tn_visits.photo_path·thumb_path)만 담습니다 */
  photos_note: string
  settings: Tables<'tn_settings'> | null
  tables: { [K in Exclude<ExportTable, 'tn_visits'>]: Tables<K>[] } & { tn_visits: ExportVisit[] }
}

/** 데이터 API가 한 번에 돌려주는 행 수의 한도보다 작게 나눠 받습니다 */
const PAGE = 500

export async function fetchAll(table: ExportTable, userId: string): Promise<unknown[]> {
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

/** 지도 종류별 지역 코드 → 한글 이름 (public/atlas/*.json의 지역 속성) */
export type RegionNames = Partial<Record<AtlasName, Map<string, string>>>

/** 기록이 있는 지도만 받아 이름표를 만듭니다 */
export async function fetchRegionNames(visits: Tables<'tn_visits'>[]): Promise<RegionNames> {
  const atlases = [...new Set(visits.map((v) => v.atlas))].filter(isAtlasName)
  const entries = await Promise.all(
    atlases.map(async (name) => {
      const res = await fetch(atlasUrl(name))
      if (!res.ok) throw new Error(`지도 데이터를 받지 못했어요 (${res.status})`)
      const topo = (await res.json()) as AtlasTopology
      // build-atlas.mjs가 지역마다 code·name을 넣어 둡니다 (일본 지도는 도시 점도)
      const map = new Map(
        [...topo.objects.regions.geometries, ...(topo.objects.cities?.geometries ?? [])].map(
          (g) => {
            const { code, name: label } = g.properties as RegionProps
            return [code, label]
          },
        ),
      )
      return [name, map] as const
    }),
  )
  return Object.fromEntries(entries)
}

/** region_code 바로 뒤에 region_name을 넣습니다 (JSON을 읽을 때 코드와 이름이 나란히 보이게) */
export function withRegionNames(visits: Tables<'tn_visits'>[], names: RegionNames): ExportVisit[] {
  return visits.map((v) => {
    const region_name = (isAtlasName(v.atlas) && names[v.atlas]?.get(v.region_code)) || null
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(v)) {
      out[key] = value
      if (key === 'region_code') out.region_name = region_name
    }
    return out as ExportVisit
  })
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
  const raw = Object.fromEntries(EXPORT_TABLES.map((t, i) => [t, lists[i]])) as {
    [K in ExportTable]: Tables<K>[]
  }
  const visits = withRegionNames(raw.tn_visits, await fetchRegionNames(raw.tn_visits))
  const tables: ExportFile['tables'] = { ...raw, tn_visits: visits }
  return {
    app: 'travel-notebook',
    format: 2,
    exported_at: now.toISOString(),
    user_id: userId,
    photos_note: '사진 파일은 들어 있지 않고 tn-photos 저장소의 경로만 들어 있어요.',
    settings: settings.data,
    tables,
  }
}

/** 2026-12-11 (기기 시간 기준 날짜) */
export function dateStamp(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/** travel-notebook-2026-12-11.json */
export function exportFileName(now = new Date()): string {
  return `travel-notebook-${dateStamp(now)}.json`
}

/** 여행 n개 · 쪽 n개 … 요약 (내려받은 뒤 알려 줄 때) */
export function exportSummary(file: ExportFile): string {
  const t = file.tables
  return `여행 ${t.tn_trips.length}개, 쪽 ${t.tn_days.length}개, 사진 ${t.tn_photos.length}장, 장소 ${t.tn_places.length}곳, 지출 ${t.tn_expenses.length}건, 준비물 ${t.tn_checklist_items.length}개, 일정 ${t.tn_plans.length}개, 여행기록 ${t.tn_visits.length}개`
}

/** 브라우저에서 파일로 내려받게 합니다 */
export function downloadJson(file: ExportFile, name: string): void {
  downloadBlob(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }), name)
}

/** 파일 내용(Blob)을 이름 붙여 내려받게 합니다 */
export function downloadBlob(blob: Blob, name: string): void {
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
