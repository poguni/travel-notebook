import type { Tables } from '../../lib/database.types'
import type { IconName } from '../../components/icons/iconPaths'

// 여행기록 규칙 (PRD 4.17, DESIGN.md 4.9.6): 지도 종류, 표시 방식, 스티커, 날짜, 정렬, 진하기

export type Visit = Tables<'tn_visits'>

/** 지도 종류 (탭 순서) */
export const ATLASES = {
  seoul: { label: '서울', unit: '구', total: 25 },
  korea: { label: '우리나라', unit: '시·군', total: 161 },
  japan: { label: '일본', unit: '도도부현', total: 47 },
  world: { label: '세계', unit: '나라·지역', total: 234 },
} as const
export type AtlasName = keyof typeof ATLASES

export function isAtlasName(value: unknown): value is AtlasName {
  return typeof value === 'string' && value in ATLASES
}

export const MARKS = [
  { value: 'stamp', label: '도장', icon: 'markStamp' },
  { value: 'pin', label: '핀', icon: 'markPin' },
  { value: 'fill', label: '색칠', icon: 'markFill' },
  { value: 'sticker', label: '스티커', icon: 'markSticker' },
] as const satisfies readonly { value: string; label: string; icon: IconName }[]
export type Mark = (typeof MARKS)[number]['value']
export const DEFAULT_MARK: Mark = 'stamp'

export function isMark(value: unknown): value is Mark {
  return MARKS.some((m) => m.value === value)
}

/**
 * 색칠 색 (DESIGN.md 4.9.6): 테마 색(기본, 테마의 보조 강조색) + 원색 8가지 + 파스텔 8가지.
 * 무채색(검정·흰색·회색)은 지도 바탕·경계와 헷갈려 넣지 않습니다. 이름은 화면 낭독기와 툴팁에 씁니다.
 */
export const FILL_COLORS = [
  { value: 'theme', label: '테마 색', color: null },
  { value: 'red', label: '빨강', color: '#E53935' },
  { value: 'orange', label: '주황', color: '#F57C00' },
  { value: 'yellow', label: '노랑', color: '#FBC02D' },
  { value: 'green', label: '초록', color: '#43A047' },
  { value: 'teal', label: '청록', color: '#00897B' },
  { value: 'blue', label: '파랑', color: '#1E88E5' },
  { value: 'purple', label: '보라', color: '#8E24AA' },
  { value: 'pink', label: '분홍', color: '#D81B60' },
  { value: 'red-pastel', label: '파스텔 빨강', color: '#F4A6A6' },
  { value: 'orange-pastel', label: '파스텔 주황', color: '#FFCA99' },
  { value: 'yellow-pastel', label: '파스텔 노랑', color: '#FBE38E' },
  { value: 'green-pastel', label: '파스텔 초록', color: '#AEDFA8' },
  { value: 'teal-pastel', label: '파스텔 청록', color: '#9EDDD3' },
  { value: 'blue-pastel', label: '파스텔 파랑', color: '#A9CBF2' },
  { value: 'purple-pastel', label: '파스텔 보라', color: '#CFB5EE' },
  { value: 'pink-pastel', label: '파스텔 분홍', color: '#F5B3CF' },
] as const
export type FillColor = (typeof FILL_COLORS)[number]['value']
export const DEFAULT_FILL: FillColor = 'theme'

export function isFillColor(value: unknown): value is FillColor {
  return FILL_COLORS.some((c) => c.value === value)
}

/** 칠할 색 (테마 색이면 CSS 변수) */
export function fillColorOf(value: FillColor): string {
  return FILL_COLORS.find((c) => c.value === value)?.color ?? 'var(--accent-2)'
}

/**
 * 한 지역을 칠할 색: 가장 최근 기록에서 고른 색. 그 기록이 색을 고르지 않았으면 지도 전체의 색칠 색.
 * (기록마다 고르는 색에는 '테마 색'이 없고, null이 "지도 색 따르기"입니다)
 */
export function regionFill(visits: Pick<Visit, 'fill_color'>[], mapFill: FillColor): string {
  const own = visits[0]?.fill_color
  return fillColorOf(isFillColor(own) && own !== 'theme' ? own : mapFill)
}

export const STICKERS = [
  { value: 'plane', label: '비행기' },
  { value: 'heart', label: '하트' },
  { value: 'star', label: '별' },
  { value: 'camera', label: '카메라' },
  { value: 'food', label: '음식' },
  { value: 'mountain', label: '산' },
] as const satisfies readonly { value: IconName; label: string }[]
export type Sticker = (typeof STICKERS)[number]['value']
/** 스티커를 고르지 않은 기록은 비행기로 보입니다 */
export const DEFAULT_STICKER: Sticker = 'plane'

export function stickerOf(visit: Pick<Visit, 'sticker'>): Sticker {
  return STICKERS.find((s) => s.value === visit.sticker)?.value ?? DEFAULT_STICKER
}

export const MEMO_MAX = 200
export const COMPANIONS_MAX = 60
export const YEAR_MIN = 1900
export const YEAR_MAX = 2100

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

/** '2019년', '2019년 5월', '2019년 5월 3일' */
export function visitDateText(v: Pick<Visit, 'year' | 'month' | 'day'>): string {
  if (v.month == null) return `${v.year}년`
  if (v.day == null) return `${v.year}년 ${v.month}월`
  return `${v.year}년 ${v.month}월 ${v.day}일`
}

/** 양식에 적은 날짜. 빈칸은 null입니다. */
export interface DateDraft {
  year: number | null
  month: number | null
  day: number | null
}

/** 날짜 규칙에 맞지 않으면 보여 줄 문구, 맞으면 null (DB의 check와 같은 규칙) */
export function dateError(d: DateDraft): string | null {
  if (d.year == null || !Number.isInteger(d.year)) return '연도를 적어 주세요.'
  if (d.year < YEAR_MIN || d.year > YEAR_MAX)
    return `연도는 ${YEAR_MIN}년부터 ${YEAR_MAX}년까지 적을 수 있어요.`
  if (d.day != null && d.month == null) return '일을 적으려면 월도 골라 주세요.'
  if (d.month != null && d.day != null && d.day > daysInMonth(d.year, d.month))
    return `${d.year}년 ${d.month}월에는 ${d.day}일이 없어요.`
  return null
}

/** 'YYYY-MM-DD' → 연·월·일 (여행 수첩을 연결하면 여행 시작일로 채움) */
export function dateFromIso(iso: string): DateDraft {
  const [y, m, d] = iso.split('-').map(Number)
  return { year: y, month: m, day: d }
}

/** 최근 방문이 앞에 오도록 비교합니다. 월·일이 없으면 그 해(달)의 맨 앞으로 칩니다. */
export function compareVisitsDesc(a: Visit, b: Visit): number {
  return (
    b.year - a.year ||
    (b.month ?? 0) - (a.month ?? 0) ||
    (b.day ?? 0) - (a.day ?? 0) ||
    b.created_at.localeCompare(a.created_at)
  )
}

/** 지역 코드 → 그 지역의 방문 기록 (최근순) */
export function visitsByRegion(visits: Visit[]): Map<string, Visit[]> {
  const map = new Map<string, Visit[]>()
  for (const v of [...visits].sort(compareVisitsDesc)) {
    const list = map.get(v.region_code)
    if (list) list.push(v)
    else map.set(v.region_code, [v])
  }
  return map
}

/** 우리나라 지도의 '서울' 코드. 서울은 구 단위로만 기록하고, 이 지역은 서울 지도로 넘어갑니다. */
export const KOREA_SEOUL = '11'
/** 세계 지도의 '대한민국' 코드. 우리나라는 시·군 단위로 기록하고, 이 지역은 우리나라 지도로 넘어갑니다. */
export const WORLD_KOREA = 'KR'

/** 세계 지도의 '일본' 코드. 일본은 도도부현·도시 단위로 기록하고, 이 지역은 일본 지도로 넘어갑니다. */
export const WORLD_JAPAN = 'JP'

/** 올려 세기: 지도마다 아래 지도의 기록을 모아 보여 주는 지역 */
const ROLLUPS: Partial<Record<AtlasName, { code: string; from: AtlasName[]; to: AtlasName }[]>> = {
  korea: [{ code: KOREA_SEOUL, from: ['seoul'], to: 'seoul' }],
  world: [
    { code: WORLD_KOREA, from: ['korea', 'seoul'], to: 'korea' },
    { code: WORLD_JAPAN, from: ['japan'], to: 'japan' },
  ],
}

/**
 * 지도에 보일 기록 (올려 세기): 그 지도의 기록에 더해, 우리나라 지도의 '서울'에는 서울 구 기록을,
 * 세계 지도의 '대한민국'에는 우리나라·서울 기록을, '일본'에는 일본 지도의 기록을 모아 보여 줍니다.
 * 일본 지도가 생기기 전에 세계 지도의 '일본'에 직접 남긴 기록도 함께 둡니다.
 */
export function atlasVisits(atlas: AtlasName, visits: Visit[]): Map<string, Visit[]> {
  const byRegion = visitsByRegion(visits.filter((v) => v.atlas === atlas))
  for (const up of ROLLUPS[atlas] ?? []) {
    const below = visits
      .filter(
        (v) =>
          up.from.includes(v.atlas as AtlasName) ||
          (v.atlas === atlas && v.region_code === up.code),
      )
      .sort(compareVisitsDesc)
    if (below.length) byRegion.set(up.code, below)
  }
  return byRegion
}

/** 일본 지도에서 도시의 도도부현: 도시 코드(전국지방공공단체코드 5자리)의 앞 두 자리 */
export function japanPrefOf(code: string): string {
  return code.slice(0, 2)
}

/**
 * 지도의 다녀온 곳 수. 일본 지도는 도도부현으로 셉니다 (도시에 기록해도 그 현 한 곳)
 */
export function visitedCount(atlas: AtlasName, byRegion: Map<string, Visit[]>): number {
  if (atlas !== 'japan') return byRegion.size
  return new Set([...byRegion.keys()].map(japanPrefOf)).size
}

/**
 * 지도마다 다녀온 지역 수 (여행기록 화면의 "중 n곳"과 같은 셈, 올려 세기 포함):
 * 서울 구를 기록하면 우리나라의 '서울' 한 곳, 시·군이나 서울 구를 기록하면 세계의 '대한민국' 한 나라,
 * 일본의 도시나 현을 기록하면 세계의 '일본' 한 나라로 셉니다.
 */
export function visitedCounts(visits: Visit[]): Record<AtlasName, number> {
  const count = (atlas: AtlasName) => visitedCount(atlas, atlasVisits(atlas, visits))
  return {
    seoul: count('seoul'),
    korea: count('korea'),
    japan: count('japan'),
    world: count('world'),
  }
}

/** 연도별 보기: 이 지도에 보일 기록(올려 세기 포함)이 있는 해 (오래된 해부터) */
export function visitYears(atlas: AtlasName, visits: Visit[]): number[] {
  const years = new Set<number>()
  for (const list of atlasVisits(atlas, visits).values()) for (const v of list) years.add(v.year)
  return [...years].sort((a, b) => a - b)
}

/**
 * 여행 표지에서 그 여행의 기록 지도로 갈 때 열 지도: 나라 기록이 있거나 일본과 우리나라를 함께 다녔으면 세계,
 * 일본 기록만 있으면 일본, 시·군 기록이 있으면 우리나라, 서울 구 기록만 있으면 서울
 * (올려 세기로 아래 지도의 기록도 함께 보임)
 */
export function tripAtlas(visits: Pick<Visit, 'atlas'>[]): AtlasName {
  const has = (a: AtlasName) => visits.some((v) => v.atlas === a)
  if (has('world') || (has('japan') && (has('korea') || has('seoul')))) return 'world'
  if (has('japan')) return 'japan'
  if (has('korea')) return 'korea'
  return 'seoul'
}

/** 주소의 ?year= 값. 기록할 수 있는 범위의 네 자리 연도만 받고, 그 밖에는 '전체'(null) */
export function parseYear(value: string | null): number | null {
  if (!value || !/^\d{4}$/.test(value)) return null
  const year = Number(value)
  return year >= YEAR_MIN && year <= YEAR_MAX ? year : null
}

/** 이 지도에서 직접 기록하지 않고 다른 지도로 넘어가는 지역 (우리나라의 서울, 세계의 대한민국·일본) */
export function linkedAtlas(atlas: AtlasName, code: string): AtlasName | null {
  return ROLLUPS[atlas]?.find((up) => up.code === code)?.to ?? null
}

/** 색칠 진하기: 1번 45%, 2번 70%, 3번 이상 100% (파스텔 색도 바탕과 구분되도록) */
export function fillOpacity(count: number): number {
  if (count <= 0) return 0
  if (count === 1) return 0.45
  if (count === 2) return 0.7
  return 1
}

/** 도장을 겹쳐 찍을 때 기록마다 조금씩 다른 기울기(-15°~15°)와 위치(±4px). 같은 기록은 늘 같은 모양 */
export function stampJitter(id: string): { rotate: number; dx: number; dy: number } {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return { rotate: (h % 31) - 15, dx: ((h >>> 5) % 9) - 4, dy: ((h >>> 9) % 9) - 4 }
}

/** 도장 가운데 글자: 방문 연도 두 자리 ("'19") */
export function stampYear(v: Pick<Visit, 'year'>): string {
  return `'${String(v.year % 100).padStart(2, '0')}`
}

export interface RegionInfo {
  code: string
  name: string
}

/** 지역 목록 순서: 다녀온 곳 먼저(최근 방문순), 그다음 가나다순. 찾는 말이 있으면 이름에 든 것만 */
export function orderRegions<R extends RegionInfo>(
  regions: R[],
  byRegion: Map<string, Visit[]>,
  query = '',
): R[] {
  const q = query.trim()
  const hit = q ? regions.filter((r) => r.name.includes(q)) : regions
  return [...hit].sort((a, b) => {
    const va = byRegion.get(a.code)?.[0]
    const vb = byRegion.get(b.code)?.[0]
    if (va && vb) return compareVisitsDesc(va, vb)
    if (va) return -1
    if (vb) return 1
    return a.name.localeCompare(b.name, 'ko')
  })
}

/** 좌표로 찾은 지역 (여행에서 불러오기) */
export interface Spot {
  atlas: AtlasName
  code: string
  name: string
}

export interface ImportCandidate extends Spot {
  /** 이 지역에서 찾은 장소·사진 수 */
  points: number
}

/**
 * 여행에서 불러올 지역 (PRD 4.17): 장소·사진 좌표로 찾은 지역을 한 번씩만, 처음 나온 순서대로.
 * 이 여행으로 이미 기록한 지역은 뺍니다. 지역을 못 찾은 좌표(null)는 세지 않습니다.
 */
export function importCandidates(
  spots: (Spot | null)[],
  visits: Visit[],
  tripId: string,
): ImportCandidate[] {
  const done = new Set(
    visits.filter((v) => v.trip_id === tripId).map((v) => `${v.atlas}:${v.region_code}`),
  )
  const found = new Map<string, ImportCandidate>()
  for (const s of spots) {
    if (!s) continue
    const key = `${s.atlas}:${s.code}`
    if (done.has(key)) continue
    const hit = found.get(key)
    if (hit) hit.points++
    else found.set(key, { ...s, points: 1 })
  }
  return [...found.values()]
}

/** "서울 25개 구 중 7곳", "우리나라 161개 시·군 중 12곳" */
export function progressText(
  atlas: AtlasName,
  visited: number,
  year: number | null = null,
): string {
  const a = ATLASES[atlas]
  return `${year == null ? '' : `${year}년 · `}${a.label} ${a.total}개 ${a.unit} 중 ${visited}곳`
}

/** 지역 목록 한 줄의 설명: "2번 · 최근 2024년 5월" */
export function regionSummary(list: Visit[] | undefined): string {
  if (!list?.length) return '아직 안 가 봄'
  return `${list.length}번 · 최근 ${visitDateText(list[0])}`
}
