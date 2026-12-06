// 자유 배치 꾸미기 (스탬프·마스킹 테이프) — tn_days.decorations.items (구현 계획 4.7)
import { TAPE_COLORS, TAPE_PATTERNS, findStamp, tapeLabel } from '../../components/stamps/catalog'
import type { TapeColor, TapePattern } from '../../components/stamps/catalog'
import type { Json } from '../../lib/database.types'
import { readTicket } from './ticket'

/** 쪽 하나에 둘 수 있는 꾸미기 수 (티켓 포함) */
export const DECOR_MAX = 5

/** 어느 쪽 위에 놓였는지. 데스크탑은 나란히, 스마트폰은 위아래라 쪽마다 비율로 자리를 정합니다. */
export type DecorPage = 'photo' | 'record'

interface Placed {
  id: string
  page: DecorPage
  /** 쪽 너비·높이에 대한 비율 0~1 (요소의 가운데) */
  x: number
  y: number
  /** 기울기 (도) */
  rot: number
}
export interface StampItem extends Placed {
  type: 'stamp'
  stamp: string
}
export interface TapeItem extends Placed {
  type: 'tape'
  color: TapeColor
  pattern: TapePattern
}
export type DecorItem = StampItem | TapeItem

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
const ratio = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5

/** 저장된 꾸미기에서 놓인 요소를 꺼냅니다. 모르는 모양은 건너뜁니다. */
export function readItems(decorations: unknown): DecorItem[] {
  if (!isObject(decorations) || !Array.isArray(decorations.items)) return []
  const out: DecorItem[] = []
  for (const raw of decorations.items) {
    if (!isObject(raw) || typeof raw.id !== 'string') continue
    const base: Placed = {
      id: raw.id,
      page: raw.page === 'record' ? 'record' : 'photo',
      x: ratio(raw.x),
      y: ratio(raw.y),
      rot: typeof raw.rot === 'number' && Number.isFinite(raw.rot) ? raw.rot : 0,
    }
    if (raw.type === 'stamp' && typeof raw.stamp === 'string' && findStamp(raw.stamp))
      out.push({ ...base, type: 'stamp', stamp: raw.stamp })
    else if (
      raw.type === 'tape' &&
      TAPE_COLORS.some(([k]) => k === raw.color) &&
      TAPE_PATTERNS.some(([k]) => k === raw.pattern)
    )
      out.push({
        ...base,
        type: 'tape',
        color: raw.color as TapeColor,
        pattern: raw.pattern as TapePattern,
      })
  }
  return out
}

/** 놓인 요소만 바꾼 새 꾸미기 값 (티켓 등 다른 값은 그대로) */
export function withItems(decorations: unknown, items: DecorItem[]): NonNullable<Json> {
  const rest = isObject(decorations) ? { ...decorations } : {}
  return { ...rest, items: items.map((i) => ({ ...i })) } as NonNullable<Json>
}

/** 티켓을 포함한 꾸미기 수 */
export function decorCount(decorations: unknown): number {
  return readItems(decorations).length + (readTicket(decorations) ? 1 : 0)
}

export const canAddDecor = (decorations: unknown) => decorCount(decorations) < DECOR_MAX

// 새로 붙인 요소를 놓을 자리: 사진 쪽의 날짜·도장 아래, 사진 모서리 둘레 (끌어서 옮기기는 2-4)
const SLOTS: Omit<Placed, 'id'>[] = [
  { page: 'photo', x: 0.86, y: 0.34, rot: -10 },
  { page: 'photo', x: 0.14, y: 0.36, rot: 8 },
  { page: 'photo', x: 0.84, y: 0.7, rot: 12 },
  { page: 'photo', x: 0.16, y: 0.72, rot: -8 },
  { page: 'photo', x: 0.5, y: 0.52, rot: 4 },
]

/** 비어 있는 첫 자리. 다 찼으면 겹치지 않게 조금씩 옮긴 자리 */
export function nextSlot(items: DecorItem[]): Omit<Placed, 'id'> {
  const taken = (s: Omit<Placed, 'id'>) =>
    items.some((i) => i.page === s.page && Math.abs(i.x - s.x) < 0.05 && Math.abs(i.y - s.y) < 0.05)
  const free = SLOTS.find((s) => !taken(s))
  if (free) return free
  const base = SLOTS[items.length % SLOTS.length]
  return { ...base, y: Math.min(0.95, base.y + 0.08) }
}

/** 화면 낭독기·목록에 쓸 이름 (예: 성 스탬프, 민트 줄무늬 테이프) */
export const decorName = (item: DecorItem) =>
  item.type === 'stamp'
    ? `${findStamp(item.stamp)?.name ?? ''} 스탬프`
    : tapeLabel(item.color, item.pattern)
