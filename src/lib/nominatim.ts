/**
 * OpenStreetMap Nominatim 장소 검색 (PRD F-09).
 * 사용 정책을 지키려고: 검색 버튼을 누를 때만 부르고(자동 완성 없음), 요청 사이를 1초 이상 띄우며,
 * 같은 검색어는 다시 묻지 않고 받아 둔 결과를 씁니다.
 * https://operations.osmfoundation.org/policies/nominatim/
 */

export interface GeoResult {
  id: string
  /** 짧은 이름 (예: 오사카성) */
  name: string
  /** 주소까지 붙은 긴 이름 */
  label: string
  lat: number
  lng: number
}

export const ENDPOINT = 'https://nominatim.openstreetmap.org/search'
export const MIN_GAP_MS = 1000

interface RawResult {
  place_id: number | string
  name?: string
  display_name: string
  lat: string
  lon: string
}

interface Deps {
  fetchFn: typeof fetch
  now: () => number
  sleep: (ms: number) => Promise<void>
}

export function makeGeocoder({ fetchFn, now, sleep }: Deps) {
  const cache = new Map<string, GeoResult[]>()
  let lastAt = -Infinity
  // 요청을 한 줄로 세워, 여러 번 눌러도 1초 간격을 지킵니다
  let queue: Promise<unknown> = Promise.resolve()

  return function search(query: string): Promise<GeoResult[]> {
    const q = query.trim().replace(/\s+/g, ' ')
    if (!q) return Promise.resolve([])
    const hit = cache.get(q)
    if (hit) return Promise.resolve(hit)

    const job = queue.then(async () => {
      const again = cache.get(q)
      if (again) return again
      const wait = lastAt + MIN_GAP_MS - now()
      if (wait > 0) await sleep(wait)
      lastAt = now()
      const params = new URLSearchParams({
        q,
        format: 'jsonv2',
        limit: '5',
        'accept-language': 'ko',
      })
      const res = await fetchFn(`${ENDPOINT}?${params}`, {
        headers: { Accept: 'application/json' },
      })
      if (!res.ok) throw new Error(`Nominatim ${res.status}`)
      const raw = (await res.json()) as RawResult[]
      const results = raw.map((r) => ({
        id: String(r.place_id),
        name: r.name?.trim() || r.display_name.split(',')[0].trim(),
        label: r.display_name,
        lat: Number(r.lat),
        lng: Number(r.lon),
      }))
      cache.set(q, results)
      return results
    })
    // 실패해도 다음 요청이 줄에서 막히지 않게 합니다
    queue = job.catch(() => undefined)
    return job
  }
}

export const searchPlaces = makeGeocoder({
  fetchFn: (...args) => fetch(...args),
  now: () => Date.now(),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
})
