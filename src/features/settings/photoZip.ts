import { Zip, ZipPassThrough } from 'fflate'
import type { Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { ATLASES, isAtlasName } from '../records/recordRules'
import { dateStamp, fetchAll, fetchRegionNames, type RegionNames } from './exportData'

// 사진 ZIP 내려받기: 쪽 사진과 여행기록 사진의 보기용 파일을 여행별 폴더로 묶어 ZIP 하나로 만듭니다.
// 썸네일은 보기용 파일을 줄인 것이라 넣지 않고, 표지는 쪽 사진 중 하나라 따로 넣지 않습니다.

const BUCKET = 'tn-photos'
/** 한 번에 임시 주소를 받고 함께 내려받는 사진 수 */
const GROUP = 8
/** 임시 주소 유효 시간(초). 묶음마다 새로 받으므로 짧아도 됩니다 */
const SIGN_SECONDS = 600

/** ZIP에 넣을 사진: Storage 경로와 ZIP 안의 이름(폴더 포함) */
export interface ZipEntry {
  path: string
  name: string
}

type Trip = Pick<Tables<'tn_trips'>, 'id' | 'title' | 'start_date'>
type Day = Pick<Tables<'tn_days'>, 'id' | 'date'>
type Photo = Pick<Tables<'tn_photos'>, 'id' | 'trip_id' | 'day_id' | 'position' | 'storage_path'>
type Visit = Pick<
  Tables<'tn_visits'>,
  'atlas' | 'region_code' | 'year' | 'month' | 'day' | 'photo_path'
>

/** Windows·macOS에서 파일 이름으로 쓸 수 없는 글자를 _로 바꿉니다 */
export function safeName(text: string): string {
  const cleaned = text
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .trim()
    .replace(/[. ]+$/, '')
  return cleaned || '이름 없음'
}

function extOf(path: string): string {
  const dot = path.lastIndexOf('.')
  return dot > path.lastIndexOf('/') ? path.slice(dot + 1).toLowerCase() : 'jpg'
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** 2019, 2019-05, 2019-05-03 */
function visitDate(v: Pick<Visit, 'year' | 'month' | 'day'>): string {
  if (v.month == null) return String(v.year)
  if (v.day == null) return `${v.year}-${pad2(v.month)}`
  return `${v.year}-${pad2(v.month)}-${pad2(v.day)}`
}

/**
 * ZIP 안의 이름 정하기.
 * - 쪽 사진: "2026-10-14 오사카/2026-10-14_01.webp" (쪽 안의 순서대로 번호)
 * - 여행기록 사진: "여행기록/서울 종로구 2026-05.webp"
 * 이름이 겹치면 " (2)", " (3)"을 붙입니다.
 */
export function photoZipEntries(
  data: { trips: Trip[]; days: Day[]; photos: Photo[]; visits: Visit[] },
  names: RegionNames,
): ZipEntry[] {
  const days = new Map(data.days.map((d) => [d.id, d]))
  const sorted = [...data.trips].sort((a, b) => a.start_date.localeCompare(b.start_date))
  const raw: ZipEntry[] = []

  for (const trip of sorted) {
    const folder = safeName(`${trip.start_date} ${trip.title}`)
    const byDay = new Map<string, Photo[]>()
    for (const p of data.photos) {
      if (p.trip_id !== trip.id) continue
      byDay.set(p.day_id, [...(byDay.get(p.day_id) ?? []), p])
    }
    const dayIds = [...byDay.keys()].sort((a, b) =>
      (days.get(a)?.date ?? '').localeCompare(days.get(b)?.date ?? ''),
    )
    for (const dayId of dayIds) {
      const date = days.get(dayId)?.date ?? '날짜 없음'
      const list = byDay
        .get(dayId)!
        .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
      list.forEach((p, i) =>
        raw.push({
          path: p.storage_path,
          name: `${folder}/${safeName(`${date}_${pad2(i + 1)}`)}.${extOf(p.storage_path)}`,
        }),
      )
    }
  }
  const visits = data.visits
    .filter((v): v is Visit & { photo_path: string } => !!v.photo_path)
    .sort((a, b) => visitDate(a).localeCompare(visitDate(b)))
  for (const v of visits) {
    const label = isAtlasName(v.atlas) ? ATLASES[v.atlas].label : v.atlas
    const region = (isAtlasName(v.atlas) && names[v.atlas]?.get(v.region_code)) || v.region_code
    raw.push({
      path: v.photo_path,
      name: `여행기록/${safeName(`${label} ${region} ${visitDate(v)}`)}.${extOf(v.photo_path)}`,
    })
  }

  // 겹치는 이름에 번호 붙이기
  const used = new Set<string>()
  return raw.map((e) => {
    let name = e.name
    const dot = name.lastIndexOf('.')
    for (let n = 2; used.has(name); n++) name = `${e.name.slice(0, dot)} (${n})${e.name.slice(dot)}`
    used.add(name)
    return { ...e, name }
  })
}

/** 파일을 압축하지 않고(사진은 이미 압축되어 있음) ZIP으로 묶는 도구 */
export function createZipWriter() {
  const chunks: Uint8Array[] = []
  let failure: unknown = null
  const zip = new Zip((err, chunk) => {
    if (err) failure = err
    else chunks.push(chunk)
  })
  return {
    add(name: string, bytes: Uint8Array) {
      const file = new ZipPassThrough(name)
      zip.add(file)
      file.push(bytes, true)
    },
    finish(): Blob {
      zip.end()
      if (failure) throw failure
      return new Blob(chunks as BlobPart[], { type: 'application/zip' })
    },
  }
}

/** travel-notebook-photos-2026-12-11.zip */
export function photoZipFileName(now = new Date()): string {
  return `travel-notebook-photos-${dateStamp(now)}.zip`
}

/** 이 계정의 사진 목록 (ZIP 안 이름까지) */
export async function collectPhotoEntries(userId: string): Promise<ZipEntry[]> {
  const [trips, days, photos, visits] = (await Promise.all([
    fetchAll('tn_trips', userId),
    fetchAll('tn_days', userId),
    fetchAll('tn_photos', userId),
    fetchAll('tn_visits', userId),
  ])) as [Trip[], Day[], Photo[], Tables<'tn_visits'>[]]
  const names = await fetchRegionNames(visits.filter((v) => v.photo_path))
  return photoZipEntries({ trips, days, photos, visits }, names)
}

/**
 * 사진을 묶음으로 내려받아 ZIP을 만듭니다. 받지 못한 사진은 빼고 개수만 셉니다.
 * onProgress(done, total)는 사진 한 장을 처리할 때마다 부릅니다.
 */
export async function buildPhotoZip(
  entries: ZipEntry[],
  onProgress: (done: number, total: number) => void,
): Promise<{ blob: Blob; saved: number; failed: number }> {
  const writer = createZipWriter()
  const bucket = supabase.storage.from(BUCKET)
  let done = 0
  let failed = 0
  for (let i = 0; i < entries.length; i += GROUP) {
    const group = entries.slice(i, i + GROUP)
    const { data: signed } = await bucket.createSignedUrls(
      group.map((e) => e.path),
      SIGN_SECONDS,
    )
    const files = await Promise.all(
      group.map(async (_entry, j) => {
        try {
          const url = signed?.[j]?.signedUrl
          if (!url) return null
          const res = await fetch(url)
          if (!res.ok) return null
          return new Uint8Array(await res.arrayBuffer())
        } catch {
          return null
        } finally {
          onProgress(++done, entries.length)
        }
      }),
    )
    // 받은 순서와 상관없이 목록 순서대로 넣습니다
    group.forEach((entry, j) => {
      const bytes = files[j]
      if (bytes) writer.add(entry.name, bytes)
      else failed++
    })
  }
  return { blob: writer.finish(), saved: entries.length - failed, failed }
}
