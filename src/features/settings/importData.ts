import { supabase } from '../../lib/supabase'
import { EXPORT_TABLES, type ExportTable } from './exportData'

// JSON 가져오기(복원): 데이터 내보내기로 받은 파일을 미리 보고 다시 넣습니다.
// - 여행 기록 표 8개만 넣고, 설정(테마 등)은 지금 값을 그대로 둡니다.
// - user_id는 지금 로그인한 계정으로 바꿔 넣습니다 (RLS가 자기 행만 쓰게 합니다).
// - 같은 id가 있으면 건너뛰거나 덮어씁니다. 파일에 없는 기록은 지우지 않습니다.

export type Row = Record<string, unknown> & { id: string }
export type ImportMode = 'skip' | 'overwrite'

export interface ImportFile {
  exportedAt: string | null
  userId: string | null
  tables: Record<ExportTable, Row[]>
}

/** 표 이름 → 화면에 보일 이름과 단위 */
export const TABLE_LABELS: Record<ExportTable, [string, string]> = {
  tn_trips: ['여행', '개'],
  tn_days: ['쪽', '개'],
  tn_photos: ['사진', '장'],
  tn_places: ['장소', '곳'],
  tn_expenses: ['지출', '건'],
  tn_checklist_items: ['준비물', '개'],
  tn_plans: ['일정', '개'],
  tn_visits: ['여행기록', '개'],
}

/** 읽을 수 있는 파일 모양 (1: 처음, 2: 여행기록에 region_name 추가) */
const FORMATS = [1, 2]
/** 내보낼 때 덧붙인 읽기용 칸 (DB에는 없는 칸이라 넣기 전에 뺍니다) */
const EXTRA_COLUMNS: Partial<Record<ExportTable, string[]>> = { tn_visits: ['region_name'] }
/** 이미 있는 id를 물어볼 때 한 번에 넣는 수 (주소 길이 한도 아래로) */
const CHECK_CHUNK = 100
/** 한 번에 넣는 행 수 */
const WRITE_CHUNK = 200

export class ImportError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** 파일 내용을 읽어 확인합니다. 여행 수첩 파일이 아니거나 모양이 틀리면 ImportError */
export function parseImportFile(text: string): ImportFile {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new ImportError('JSON 파일이 아니에요. 데이터 내보내기로 받은 파일을 골라 주세요.')
  }
  if (!isObject(data) || data.app !== 'travel-notebook' || !isObject(data.tables))
    throw new ImportError('여행 수첩에서 내보낸 파일이 아니에요.')
  if (!FORMATS.includes(data.format as number))
    throw new ImportError(
      '이 앱에서 읽을 수 없는 파일 형식이에요. 앱을 새로 고친 뒤 다시 골라 주세요.',
    )
  const source = data.tables
  const tables = {} as Record<ExportTable, Row[]>
  for (const table of EXPORT_TABLES) {
    // 예전 파일에는 나중에 생긴 표가 없을 수 있어 빈 목록으로 봅니다
    const rows = source[table] ?? []
    if (!Array.isArray(rows) || !rows.every((r) => isObject(r) && typeof r.id === 'string'))
      throw new ImportError(`파일의 ${TABLE_LABELS[table][0]} 목록이 망가져 있어요.`)
    const extra = EXTRA_COLUMNS[table] ?? []
    tables[table] = rows.map((r) => {
      const copy = { ...r }
      for (const key of extra) delete copy[key]
      return copy as Row
    })
  }
  return {
    exportedAt: typeof data.exported_at === 'string' ? data.exported_at : null,
    userId: typeof data.user_id === 'string' ? data.user_id : null,
    tables,
  }
}

export function totalRows(file: ImportFile): number {
  return EXPORT_TABLES.reduce((sum, t) => sum + file.tables[t].length, 0)
}

/** 표마다 파일의 행 중 이미 이 계정에 있는 id 개수 */
export async function countExisting(file: ImportFile): Promise<Record<ExportTable, number>> {
  const counts = await Promise.all(
    EXPORT_TABLES.map(async (table) => {
      const ids = file.tables[table].map((r) => r.id)
      let found = 0
      for (let i = 0; i < ids.length; i += CHECK_CHUNK) {
        const { data, error } = await supabase
          .from(table)
          .select('id')
          .in('id', ids.slice(i, i + CHECK_CHUNK))
        if (error) throw error
        found += data.length
      }
      return found
    }),
  )
  return Object.fromEntries(EXPORT_TABLES.map((t, i) => [t, counts[i]])) as Record<
    ExportTable,
    number
  >
}

/**
 * 부모 → 자식 순서(여행 → 쪽 → 사진 …)로 넣습니다. 오류가 나면 거기서 멈춥니다.
 * 같은 id는 건너뛰거나 덮어쓰므로 다시 눌러도 행이 두 번 들어가지 않습니다.
 */
export async function importTables(
  file: ImportFile,
  userId: string,
  mode: ImportMode,
  onProgress: (done: number, total: number) => void,
): Promise<void> {
  const total = totalRows(file)
  let done = 0
  for (const table of EXPORT_TABLES) {
    const rows = file.tables[table].map((r) => ({ ...r, user_id: userId }))
    for (let i = 0; i < rows.length; i += WRITE_CHUNK) {
      const chunk = rows.slice(i, i + WRITE_CHUNK)
      const { error } = await supabase
        .from(table)
        // 표마다 칸이 달라 행 타입을 하나로 정할 수 없습니다 (칸 검사는 DB가 합니다)
        .upsert(chunk as never, { onConflict: 'id', ignoreDuplicates: mode === 'skip' })
      if (error) throw new ImportError(`${TABLE_LABELS[table][0]} 목록을 넣다가 멈췄어요.`)
      done += chunk.length
      onProgress(done, total)
    }
  }
}
