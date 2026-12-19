import type { Page, Route } from '@playwright/test'

// 화면 테스트용 가짜 데이터 서버: Supabase 데이터 API(PostgREST)와 Storage 요청 가운데
// 이 앱이 쓰는 모양(eq·in 필터, order, 한 행 받기, 겹치면 무시하거나 덮어쓰는 upsert)만 흉내 냅니다.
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
  tn_photos: {
    position: 0,
    caption: null,
    width: null,
    height: null,
    taken_at: null,
    camera: null,
    f_number: null,
    exposure_time: null,
    iso: null,
    lat: null,
    lng: null,
  },
  tn_places: { lat: null, lng: null, visit_order: 0, visit_time: null, memo: null },
  tn_expenses: { title: null, payment: 'card' },
  tn_checklist_items: { category: 'etc', checked: false, position: 0 },
  tn_plans: { time: null, place_id: null, memo: null, done: false },
  tn_visits: {
    month: null,
    day: null,
    memo: null,
    companions: null,
    trip_id: null,
    photo_path: null,
    thumb_path: null,
    sticker: null,
    fill_color: null,
  },
}

export interface FakeDb {
  tables: Record<string, Row[]>
  /** Storage에서 지운 파일 경로 */
  removedFiles: string[]
  /** Storage에 올린 파일 (경로 → 내용과 형식) */
  files: Map<string, { body: Buffer; contentType: string }>
  /** true면 쓰기(POST·PATCH·DELETE)에 500 오류를 돌려줍니다 (오프라인·서버 오류 흉내) */
  failWrites: boolean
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

const CRLF = String.fromCharCode(13, 10)

/** Storage 올리기 요청 본문에서 파일 내용을 꺼냅니다 (Blob은 multipart로 보냄). */
function fileFromUpload(body: Buffer | null, contentType: string) {
  const data = body ?? Buffer.alloc(0)
  const boundary = contentType.match(/boundary=(.+)$/)?.[1]
  if (!boundary) return { body: data, contentType }
  for (const part of data.toString('latin1').split(`--${boundary}`)) {
    const head = part.match(/content-type: (image\/[\w+.-]+)/i)
    if (!head) continue
    const start = part.indexOf(CRLF + CRLF) + 4
    const raw = part.slice(start, part.lastIndexOf(CRLF))
    return { body: Buffer.from(raw, 'latin1'), contentType: head[1] }
  }
  return { body: data, contentType }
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
    tables: {
      tn_trips: [],
      tn_days: [],
      tn_photos: [],
      tn_places: [],
      tn_expenses: [],
      tn_checklist_items: [],
      tn_plans: [],
      tn_visits: [],
    },
    removedFiles: [],
    files: new Map(),
    failWrites: false,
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

    if (db.failWrites && req.method() !== 'GET')
      return json(route, 500, { message: 'fake failure' })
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
        const prefer = req.headers()['prefer'] ?? ''
        const ignoreDup = prefer.includes('ignore-duplicates')
        const mergeDup = prefer.includes('merge-duplicates')
        const conflict = params.get('on_conflict')?.split(',') ?? []
        const now = new Date().toISOString()
        const added: Row[] = []
        for (const input of Array.isArray(body) ? body : [body]) {
          const same =
            conflict.length > 0
              ? rows.find((r) => conflict.every((c) => String(r[c]) === String(input[c])))
              : undefined
          if (same && ignoreDup) continue
          // 덮어쓰기(upsert): 같은 행을 고칩니다
          if (same && mergeDup) {
            Object.assign(same, input, { updated_at: now })
            added.push(same)
            continue
          }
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
          for (const t of [
            'tn_days',
            'tn_photos',
            'tn_places',
            'tn_expenses',
            'tn_checklist_items',
            'tn_plans',
          ])
            db.tables[t] = db.tables[t].filter((r) => !ids.includes(r.trip_id))
          // 여행기록은 남고 여행 연결만 풀립니다 (on delete set null)
          for (const v of db.tables.tn_visits) if (ids.includes(v.trip_id)) v.trip_id = null
        }
        // 장소가 지워지면(쪽을 지워 함께 지워져도) 일정은 남고 연결만 풀립니다 (on delete set null)
        const removedPlaces: unknown[] = table === 'tn_places' ? hit.map((r) => r.id) : []
        if (table === 'tn_days') {
          const ids = hit.map((r) => r.id)
          removedPlaces.push(
            ...db.tables.tn_places.filter((r) => ids.includes(r.day_id)).map((r) => r.id),
          )
          for (const t of ['tn_photos', 'tn_places'])
            db.tables[t] = db.tables[t].filter((r) => !ids.includes(r.day_id))
        }
        for (const p of db.tables.tn_plans ?? [])
          if (removedPlaces.includes(p.place_id)) p.place_id = null
        return reply(200, hit)
      }
    }
    return json(route, 405, {})
  })

  // Storage: 폴더 목록, 올리기, 지우기, 임시 주소 받기, 임시 주소로 파일 받기
  await page.route('**/storage/v1/object/list/tn-photos', async (route, req) => {
    // 실제 Storage처럼 바로 아래 한 단계만: 파일은 id가 있고, 폴더는 id가 null
    const { prefix } = req.postDataJSON() as { prefix: string }
    const entries = new Map<string, string | null>()
    for (const p of db.files.keys()) {
      if (!p.startsWith(`${prefix}/`)) continue
      const rest = p.slice(prefix.length + 1)
      const slash = rest.indexOf('/')
      if (slash === -1) entries.set(rest, rest)
      else entries.set(rest.slice(0, slash), null)
    }
    return json(
      route,
      200,
      [...entries].map(([name, id]) => ({ name, id })),
    )
  })
  await page.route('**/storage/v1/object/tn-photos', async (route, req) => {
    if (req.method() !== 'DELETE') return route.fallback()
    const { prefixes } = req.postDataJSON() as { prefixes: string[] }
    db.removedFiles.push(...prefixes)
    for (const p of prefixes) db.files.delete(p)
    return json(
      route,
      200,
      prefixes.map((name) => ({ name })),
    )
  })
  await page.route('**/storage/v1/object/tn-photos/**', async (route, req) => {
    if (req.method() !== 'POST') return route.fallback()
    if (db.failWrites) return json(route, 500, { message: 'fake failure' })
    const path = decodeURIComponent(new URL(req.url()).pathname.split('/object/tn-photos/')[1])
    db.files.set(path, fileFromUpload(req.postDataBuffer(), req.headers()['content-type'] ?? ''))
    return json(route, 200, { Key: `tn-photos/${path}`, Id: uuid() })
  })
  await page.route('**/storage/v1/object/sign/tn-photos', async (route, req) => {
    const { paths } = req.postDataJSON() as { paths: string[] }
    const signed = paths.map((path) => ({
      path,
      error: null,
      signedURL: `/object/sign/tn-photos/${path}?token=fake`,
    }))
    return json(route, 200, signed)
  })
  await page.route('**/storage/v1/object/sign/tn-photos/**', async (route, req) => {
    const path = decodeURIComponent(new URL(req.url()).pathname.split('/sign/tn-photos/')[1])
    const file = db.files.get(path)
    if (!file) return route.fulfill({ status: 404, body: '' })
    // 실제 Supabase 저장소처럼 다른 주소에서도 읽게 허용합니다 (한 장 요약 카드가 사진을 캔버스에 그림)
    return route.fulfill({
      status: 200,
      contentType: file.contentType,
      headers: { 'access-control-allow-origin': '*' },
      body: file.body,
    })
  })
  // 검색 함수 tn_search 흉내 (실제 SQL은 마이그레이션 20261210115909_tn_search, 6-1에서 서버로 확인)
  await page.route('**/rest/v1/rpc/tn_search', async (route, req) => {
    const q = String((req.postDataJSON() as { q: string }).q)
      .trim()
      .toLowerCase()
    const has = (s: unknown) => q !== '' && typeof s === 'string' && s.toLowerCase().includes(q)
    const t = db.tables
    const trips = [...t.tn_trips].sort((a, b) =>
      String(b.start_date).localeCompare(String(a.start_date)),
    )
    const hits: Row[] = []
    const add = (kind: string, trip: Row, date: unknown, snippet: unknown) =>
      hits.push({ kind, trip_id: trip.id, trip_title: trip.title, date, snippet })
    for (const trip of trips)
      if (has(trip.title) || has(trip.destination))
        add('trip', trip, null, [trip.title, trip.destination].filter(Boolean).join(' · '))
    for (const trip of trips)
      for (const day of sortRows(
        t.tn_days.filter((d) => d.trip_id === trip.id),
        'date',
      ))
        for (const line of day.lines as string[]) if (has(line)) add('line', trip, day.date, line)
    for (const trip of trips)
      for (const day of sortRows(
        t.tn_days.filter((d) => d.trip_id === trip.id),
        'date',
      ))
        for (const p of t.tn_places.filter((p) => p.day_id === day.id))
          if (has(p.name)) add('place', trip, day.date, p.name)
    for (const trip of trips)
      for (const p of sortRows(
        t.tn_plans.filter((p) => p.trip_id === trip.id),
        'date',
      ))
        if (has(p.title)) add('plan', trip, p.date, p.title)
    return json(route, 200, hits)
  })
  // 통계 함수 tn_stats 흉내 (실제 SQL은 마이그레이션 20261210121135_tn_stats, 6-2에서 서버로 확인)
  await page.route('**/rest/v1/rpc/tn_stats', async (route) => {
    const t = db.tables
    const len = (r: Row) =>
      (Date.parse(String(r.end_date)) - Date.parse(String(r.start_date))) / 86_400_000 + 1
    const trips = [...t.tn_trips].sort((a, b) =>
      String(b.start_date).localeCompare(String(a.start_date)),
    )
    const count = <K extends string | number>(keys: K[]) => {
      const m = new Map<K, number>()
      for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1)
      return m
    }
    const sum = (keys: [string, number][]) => {
      const m = new Map<string, number>()
      for (const [k, v] of keys) m.set(k, (m.get(k) ?? 0) + v)
      return m
    }
    const krw = (e: Row) => Math.round(Number(e.amount) * Number(e.rate_to_krw))
    const longest = [...trips].sort((a, b) => len(b) - len(a))[0]
    const years = [...count(trips.map((r) => String(r.start_date).slice(0, 4)))].map(
      ([year, n]) => ({
        year: Number(year),
        trips: n,
        days: trips
          .filter((r) => String(r.start_date).startsWith(year))
          .reduce((s, r) => s + len(r), 0),
      }),
    )
    const byTrip = sum(t.tn_expenses.map((e) => [String(e.trip_id), krw(e)]))
    const byCat = sum(t.tn_expenses.map((e) => [String(e.category), krw(e)]))
    const weather = count(t.tn_days.flatMap((d) => (d.weather ? [String(d.weather)] : [])))
    const mood = count(t.tn_days.flatMap((d) => (d.mood ? [Number(d.mood)] : [])))
    const dests = trips.flatMap((r) => {
      const d = String(r.destination ?? '')
        .trim()
        .toLowerCase()
      return d ? [d] : []
    })
    return json(route, 200, {
      trips: trips.length,
      days: trips.reduce((s, r) => s + len(r), 0),
      longest: longest ? { id: longest.id, title: longest.title, days: len(longest) } : null,
      by_year: years.sort((a, b) => b.year - a.year),
      destinations: new Set(dests).size,
      places: t.tn_places.length,
      spent_krw: t.tn_expenses.reduce((s, e) => s + krw(e), 0),
      by_trip: trips
        .filter((r) => (byTrip.get(String(r.id)) ?? 0) > 0)
        .map((r) => ({ id: r.id, title: r.title, krw: byTrip.get(String(r.id)) }))
        .sort((a, b) => Number(b.krw) - Number(a.krw)),
      by_category: [...byCat]
        .map(([category, v]) => ({ category, krw: v }))
        .sort((a, b) => b.krw - a.krw),
      pages: t.tn_days.filter(
        (d) =>
          (d.lines as string[]).some((l) => l.trim() !== '') ||
          t.tn_photos.some((p) => p.day_id === d.id),
      ).length,
      photos: t.tn_photos.length,
      weather: [...weather]
        .map(([w, n]) => ({ weather: w, days: n }))
        .sort((a, b) => b.days - a.days || a.weather.localeCompare(b.weather)),
      mood: [...mood].map(([m, n]) => ({ mood: m, days: n })).sort((a, b) => a.mood - b.mood),
    })
  })
  return db
}
