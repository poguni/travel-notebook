// 책장 정렬·필터 (PRD F-02)

interface ShelfItem {
  title: string
  start_date: string
  created_at: string
  tags: string[]
}

export type ShelfSort = 'recent' | 'oldest' | 'title'

export const SORT_LABELS: Record<ShelfSort, string> = {
  recent: '최근 여행순',
  oldest: '오래된 순',
  title: '제목순',
}

/** 필터 칩 하나: 전체, 연도, 태그 */
export type ShelfFilter =
  { kind: 'all' } | { kind: 'year'; year: string } | { kind: 'tag'; tag: string }

export function filterLabel(f: ShelfFilter): string {
  if (f.kind === 'all') return '전체'
  return f.kind === 'year' ? f.year : `#${f.tag}`
}

export function sameFilter(a: ShelfFilter, b: ShelfFilter): boolean {
  return filterLabel(a) === filterLabel(b) && a.kind === b.kind
}

export function sortTrips<T extends ShelfItem>(trips: T[], sort: ShelfSort): T[] {
  const byDate = (a: T, b: T) =>
    a.start_date.localeCompare(b.start_date) || a.created_at.localeCompare(b.created_at)
  const copy = [...trips]
  if (sort === 'title')
    return copy.sort((a, b) => a.title.localeCompare(b.title, 'ko') || byDate(b, a))
  return copy.sort((a, b) => (sort === 'recent' ? byDate(b, a) : byDate(a, b)))
}

/** 여행에 있는 연도(최근부터)와 태그(많이 쓴 것부터)로 필터 칩을 만듭니다. */
export function filterOptions(trips: ShelfItem[]): ShelfFilter[] {
  const years = [...new Set(trips.map((t) => t.start_date.slice(0, 4)))].sort().reverse()
  const tagCount = new Map<string, number>()
  for (const t of trips) for (const tag of t.tags) tagCount.set(tag, (tagCount.get(tag) ?? 0) + 1)
  const tags = [...tagCount.keys()].sort(
    (a, b) => tagCount.get(b)! - tagCount.get(a)! || a.localeCompare(b, 'ko'),
  )
  return [
    { kind: 'all' },
    ...years.map((year) => ({ kind: 'year' as const, year })),
    ...tags.map((tag) => ({ kind: 'tag' as const, tag })),
  ]
}

export function applyFilter<T extends ShelfItem>(trips: T[], f: ShelfFilter): T[] {
  if (f.kind === 'year') return trips.filter((t) => t.start_date.startsWith(f.year))
  if (f.kind === 'tag') return trips.filter((t) => t.tags.includes(f.tag))
  return trips
}
