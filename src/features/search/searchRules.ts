/** 검색 결과 종류 (DB 함수 tn_search가 돌려주는 kind) */
export type HitKind = 'trip' | 'line' | 'place' | 'plan'

export interface SearchHit {
  kind: HitKind
  trip_id: string
  trip_title: string
  /** 여행 결과는 날짜가 없습니다 */
  date: string | null
  snippet: string
}

/** 화면에 보이는 순서와 이름 */
export const HIT_KINDS: { kind: HitKind; label: string }[] = [
  { kind: 'trip', label: '여행' },
  { kind: 'line', label: '세 줄 기록' },
  { kind: 'place', label: '장소' },
  { kind: 'plan', label: '일정' },
]

/** DB 함수와 같은 한도: 앞뒤 공백을 빼고 1~100자 */
export const QUERY_MAX = 100

export function normalizeQuery(q: string | null): string {
  return (q ?? '').trim().slice(0, QUERY_MAX)
}

/** 결과를 누르면 갈 곳: 여행은 표지, 기록·장소는 그날 쪽, 일정은 일정 화면 */
export function hitLink(hit: SearchHit): string {
  const trip = `/trips/${hit.trip_id}`
  if (hit.kind === 'trip' || !hit.date) return trip
  if (hit.kind === 'plan') return `${trip}/plans`
  return `${trip}/days/${hit.date}`
}

/** 종류별로 묶습니다. 결과가 없는 종류는 빠집니다. 묶음 안 순서는 서버 순서를 따릅니다. */
export function groupHits(
  hits: SearchHit[],
): { kind: HitKind; label: string; hits: SearchHit[] }[] {
  return HIT_KINDS.map((k) => ({ ...k, hits: hits.filter((h) => h.kind === k.kind) })).filter(
    (g) => g.hits.length > 0,
  )
}

/** 검색어와 겹치는 부분을 나눕니다 (대소문자 무시). 강조 표시에 씁니다. */
export function highlight(text: string, q: string): { text: string; match: boolean }[] {
  const needle = q.toLocaleLowerCase()
  if (!needle) return [{ text, match: false }]
  const hay = text.toLocaleLowerCase()
  const parts: { text: string; match: boolean }[] = []
  let at = 0
  for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, at)) {
    if (i > at) parts.push({ text: text.slice(at, i), match: false })
    parts.push({ text: text.slice(i, i + needle.length), match: true })
    at = i + needle.length
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false })
  return parts
}
