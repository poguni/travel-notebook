import type { Page, Route } from '@playwright/test'

// 화면 테스트용 가짜 데이터 서버: Supabase 데이터 API(PostgREST)와 Storage 요청 가운데
// 이 앱이 쓰는 모양(eq·in 필터, order, 한 행 받기, 겹치면 무시하는 upsert)만 흉내 냅니다.
// 실제 서버의 보안 규칙은 0-6에서 SQL로 따로 확인했습니다.

type Row = Record<string, unknown>

const DEFAULTS: Record<string, Row> = {
  tn_trips: {
    destination: null,
    code: null,
    stamp_label: null,
    cover_photo_path: null,
    cover_color: 0,
    cover_stamp: null,
    tags: [],
    currency_code: 'KRW',
    exchange_rate: 1,
    budget_krw: null,
    photo_limit: 3,
    line_limit: 3,
  },
  tn_days: { lines: [], weather: null, mood: null, decorations: {} },
  tn_photos: { position: 0, caption: null, width: null, height: null, taken_at: null },
  tn_places: { lat: null, lng: null, visit_order: 0, visit_time: null, memo: null },
}

export interface FakeDb {
  tables: Record<string, Row[]>
  /** Storage에서 지운 파일 경로 */
  removedFiles: string[]
}

let seq = 0
const uuid = () => `00000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`

/** 'in.("a","b")' → ['a', 'b'] */
function inList(value: string): string[] {
  return value
    .slice(4, -1)
    .split(',')
    .map((v) => v.replace(/^"|"$/g, ''))
}

function matches(row: Row, params: URLSearchParams): boolean {
  for (const [key, value] of params) {
    if (['select', 'order', 'on_conflict', 'limit', 'columns'].includes(key)) continue
    const cell = String(row[key])
    if (value.startsWith('eq.') && cell !== value.slice(3)) return false
    if (value.startsWith('in.') && !inList(value).includes(cell)) return false
  }
  return true
}

function sortRows(rows: Row[], order: string | null): Row[] {
  if (!order) return rows
  const [col, dir] = order.split('.')
  const sign = dir === 'desc' ? -1 : 1
  return [...rows].sort((a, b) => String(a[col]).localeCompare(String(b[col])) * sign)
}

export function seedTrip(db: FakeDb, userId: string, trip: Row, dates: string[]): Row {
  const now = new Date().toISOString()
  const row = { ...DEFAULTS.tn_trips, id: uuid(), user_id: userId, created_at: now, ...trip }
  db.tables.tn_trips.push(row)
  for (const date of dates) {
    db.tables.tn_days.push({
      ...DEFAULTS.tn_days,
      id: uuid(),
      user_id: userId,
      trip_id: row.id,
      date,
      created_at: now,
    })
  }
  return row
}

export async function installFakeDb(page: Page, userId: string): Promise<FakeDb> {
  const db: FakeDb = {
    tables: { tn_trips: [], tn_days: [], tn_photos: [], tn_places: [] },
    removedFiles: [],
  }
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) })

  await page.route('**/rest/v1/tn_*', async (route, req) => {
    const url = new URL(req.url())
    const table = url.pathname.split('/').pop()!
    if (table === 'tn_settings') return route.fallback()
    const rows = (db.tables[table] ??= [])
    const params = url.searchParams
    const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
    const reply = (status: number, result: Row[]) => {
      if (!single) return json(route, status, result)
      if (result.length !== 1) return json(route, 406, { code: 'PGRST116', message: 'not one row' })
      return json(route, status, result[0])
    }

    switch (req.method()) {
      case 'GET':
        return reply(
          200,
          sortRows(
            rows.filter((r) => matches(r, params)),
            params.get('order'),
          ),
        )
      case 'POST': {
        const body = req.postDataJSON() as Row | Row[]
        const ignoreDup = (req.headers()['prefer'] ?? '').includes('ignore-duplicates')
        const conflict = params.get('on_conflict')?.split(',') ?? []
        const now = new Date().toISOString()
        const added: Row[] = []
        for (const input of Array.isArray(body) ? body : [body]) {
          if (
            ignoreDup &&
            rows.some((r) => conflict.every((c) => String(r[c]) === String(input[c])))
          )
            continue
          const row = {
            ...DEFAULTS[table],
            id: uuid(),
            user_id: userId,
            created_at: now,
            updated_at: now,
            ...input,
          }
          rows.push(row)
          added.push(row)
        }
        return reply(201, added)
      }
      case 'PATCH': {
        const patch = req.postDataJSON() as Row
        const hit = rows.filter((r) => matches(r, params))
        for (const r of hit) Object.assign(r, patch, { updated_at: new Date().toISOString() })
        return reply(200, hit)
      }
      case 'DELETE': {
        const hit = rows.filter((r) => matches(r, params))
        db.tables[table] = rows.filter((r) => !hit.includes(r))
        // 여행을 지우면 연결된 행도 지워집니다 (DB의 on delete cascade)
        if (table === 'tn_trips') {
          const ids = hit.map((r) => r.id)
          for (const t of ['tn_days', 'tn_photos', 'tn_places'])
            db.tables[t] = db.tables[t].filter((r) => !ids.includes(r.trip_id))
        }
        if (table === 'tn_days') {
          const ids = hit.map((r) => r.id)
          for (const t of ['tn_photos', 'tn_places'])
            db.tables[t] = db.tables[t].filter((r) => !ids.includes(r.day_id))
        }
        return reply(200, hit)
      }
    }
    return json(route, 405, {})
  })

  // Storage: 폴더 목록과 파일 지우기
  await page.route('**/storage/v1/object/list/tn-photos', (route) => json(route, 200, []))
  await page.route('**/storage/v1/object/tn-photos', async (route, req) => {
    if (req.method() !== 'DELETE') return route.fallback()
    const { prefixes } = req.postDataJSON() as { prefixes: string[] }
    db.removedFiles.push(...prefixes)
    return json(
      route,
      200,
      prefixes.map((name) => ({ name })),
    )
  })
  return db
}
