import type { Tables } from '../../lib/database.types'

export type ChecklistItem = Tables<'tn_checklist_items'>

/** 분류 (PRD F-11). DB에는 영어 값을 저장합니다. */
export const CHECK_CATEGORIES = [
  ['documents', '서류'],
  ['clothes', '의류'],
  ['toiletries', '세면도구'],
  ['electronics', '전자기기'],
  ['medicine', '약'],
  ['etc', '기타'],
] as const
export type CheckCategory = (typeof CHECK_CATEGORIES)[number][0]

export const LABEL_MAX = 100

export function checkCategoryName(code: string): string {
  return CHECK_CATEGORIES.find(([c]) => c === code)?.[1] ?? '기타'
}

export function asCategory(code: string): CheckCategory {
  return CHECK_CATEGORIES.some(([c]) => c === code) ? (code as CheckCategory) : 'etc'
}

export function labelProblem(label: string): string | null {
  const t = label.trim()
  if (!t) return '준비물 이름을 적어 주세요.'
  if (t.length > LABEL_MAX) return `준비물 이름은 ${LABEL_MAX}자까지 적을 수 있어요.`
  return null
}

/** 같은 분류 안에서 정한 순서대로 (같으면 먼저 적은 것부터) */
export function sortItems(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort(
    (a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at),
  )
}

/** 분류 순서대로 묶습니다. 항목이 없는 분류는 뺍니다. */
export function groupByCategory(
  items: ChecklistItem[],
): { code: CheckCategory; name: string; items: ChecklistItem[] }[] {
  return CHECK_CATEGORIES.map(([code, name]) => ({
    code,
    name,
    items: sortItems(items.filter((i) => asCategory(i.category) === code)),
  })).filter((g) => g.items.length > 0)
}

/** 진행률: 챙긴 것 / 전체 */
export function progress(items: Pick<ChecklistItem, 'checked'>[]): { done: number; total: number } {
  return { done: items.filter((i) => i.checked).length, total: items.length }
}

/** 그 분류 맨 뒤에 붙일 순서 번호 */
export function nextPosition(items: ChecklistItem[], category: string): number {
  const same = items.filter((i) => asCategory(i.category) === asCategory(category))
  return same.length === 0 ? 0 : Math.max(...same.map((i) => i.position)) + 1
}

/**
 * 같은 분류 안에서 한 칸 위(-1)·아래(+1)로 옮긴 새 순서. 옮길 수 없으면 null.
 * 돌려준 목록의 순서대로 position을 0부터 다시 매기면 됩니다.
 */
export function moveItem(items: ChecklistItem[], id: string, dir: -1 | 1): ChecklistItem[] | null {
  const target = items.find((i) => i.id === id)
  if (!target) return null
  const group = sortItems(
    items.filter((i) => asCategory(i.category) === asCategory(target.category)),
  )
  const from = group.findIndex((i) => i.id === id)
  const to = from + dir
  if (to < 0 || to >= group.length) return null
  const next = [...group]
  ;[next[from], next[to]] = [next[to], next[from]]
  return next
}

/** 불러올 항목 한 줄 */
export interface ImportRow {
  category: CheckCategory
  label: string
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

/**
 * 템플릿·다른 여행의 항목을 이 여행에 더할 행으로 바꿉니다.
 * 이미 있는 이름(같은 분류)은 건너뛰고, 모두 "안 챙김"으로, 각 분류의 맨 뒤에 붙입니다.
 */
export function importRows(
  existing: ChecklistItem[],
  incoming: readonly ImportRow[],
): { label: string; category: CheckCategory; checked: false; position: number }[] {
  const seen = new Set(existing.map((i) => `${asCategory(i.category)}|${norm(i.label)}`))
  const next = new Map<CheckCategory, number>()
  const rows: { label: string; category: CheckCategory; checked: false; position: number }[] = []
  for (const r of incoming) {
    const category = asCategory(r.category)
    const label = r.label.trim().slice(0, LABEL_MAX)
    const key = `${category}|${norm(label)}`
    if (!label || seen.has(key)) continue
    seen.add(key)
    const position = next.get(category) ?? nextPosition(existing, category)
    next.set(category, position + 1)
    rows.push({ label, category, checked: false, position })
  }
  return rows
}

/** 다른 여행의 체크리스트를 불러올 순서(분류 순서 → 그 여행에서 정한 순서)로 */
export function itemsToImport(items: ChecklistItem[]): ImportRow[] {
  return groupByCategory(items).flatMap((g) =>
    g.items.map((i) => ({ category: g.code, label: i.label })),
  )
}

const t = (category: CheckCategory, labels: string[]): ImportRow[] =>
  labels.map((label) => ({ category, label }))

/** 기본 템플릿 (PRD F-11) */
export const TEMPLATES = {
  domestic: {
    name: '국내 여행',
    rows: [
      ...t('documents', ['신분증', '지갑·카드', '숙소 예약 확인']),
      ...t('clothes', ['갈아입을 옷', '속옷·양말', '잠옷', '겉옷']),
      ...t('toiletries', ['칫솔·치약', '세안제', '화장품', '수건']),
      ...t('electronics', ['휴대폰 충전기', '보조 배터리', '이어폰']),
      ...t('medicine', ['상비약(소화제·진통제)', '개인 복용약']),
      ...t('etc', ['우산', '선글라스', '물병']),
    ],
  },
  overseas: {
    name: '해외 여행',
    rows: [
      ...t('documents', [
        '여권',
        '여권 사본·증명사진',
        '전자 항공권',
        '숙소 예약 확인',
        '여행자 보험',
        '해외 결제 카드',
        '현지 통화(환전)',
      ]),
      ...t('clothes', ['갈아입을 옷', '속옷·양말', '잠옷', '겉옷', '편한 신발']),
      ...t('toiletries', ['칫솔·치약', '세안제·샴푸', '화장품', '선크림']),
      ...t('electronics', [
        '휴대폰 충전기',
        '보조 배터리',
        '멀티 어댑터(돼지코)',
        '유심·eSIM',
        '이어폰',
      ]),
      ...t('medicine', ['상비약(소화제·진통제)', '개인 복용약', '멀미약']),
      ...t('etc', ['우산', '목베개', '지퍼백', '볼펜(입국 신고서)']),
    ],
  },
} as const
export type TemplateKey = keyof typeof TEMPLATES
