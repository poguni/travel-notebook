// 오늘의 티켓 (PRD F-06, 구현 계획 4.7): tn_days.decorations.ticket에 테마와 따로 저장합니다.
import type { Json } from '../../lib/database.types'

export const TICKET_KINDS = ['flight', 'train', 'bus', 'ship'] as const
export type TicketKind = (typeof TICKET_KINDS)[number]

/** 교통편별 이름 (한글 · 영문 표기) */
export const KIND_LABELS: Record<TicketKind, { name: string; ko: string; en: string }> = {
  flight: { name: '비행기', ko: '항공권', en: 'BOARDING PASS' },
  train: { name: '기차', ko: '열차표', en: 'TRAIN TICKET' },
  bus: { name: '버스', ko: '버스표', en: 'BUS TICKET' },
  ship: { name: '배', ko: '승선권', en: 'FERRY TICKET' },
}

export const PLACE_MAX = 20
export const EXTRA_MAX = 40

export interface Ticket {
  kind: TicketKind
  from: string
  fromCode: string
  to: string
  toCode: string
  /** 출발 시각 HH:MM, 없으면 빈 글자 */
  time: string
  extra: string
}

export const emptyTicket = (): Ticket => ({
  kind: 'flight',
  from: '',
  fromCode: '',
  to: '',
  toCode: '',
  time: '',
  extra: '',
})

const text = (v: unknown) => (typeof v === 'string' ? v : '')
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** 저장된 꾸미기에서 티켓을 꺼냅니다. 모양이 맞지 않으면 없음으로 봅니다. */
export function readTicket(decorations: unknown): Ticket | null {
  if (!isObject(decorations) || !isObject(decorations.ticket)) return null
  const t = decorations.ticket
  if (!TICKET_KINDS.includes(t.kind as TicketKind)) return null
  if (!text(t.from) || !text(t.to)) return null
  return {
    kind: t.kind as TicketKind,
    from: text(t.from),
    fromCode: text(t.fromCode),
    to: text(t.to),
    toCode: text(t.toCode),
    time: text(t.time),
    extra: text(t.extra),
  }
}

/** 티켓을 붙이거나(null이면 떼어) 다른 꾸미기는 그대로 둔 새 꾸미기 값 */
export function withTicket(decorations: unknown, ticket: Ticket | null): NonNullable<Json> {
  const rest = isObject(decorations) ? { ...decorations } : {}
  delete rest.ticket
  return (ticket ? { ...rest, ticket: { ...ticket } } : rest) as NonNullable<Json>
}

/** 입력이 맞지 않으면 사용자에게 보여 줄 문장을, 맞으면 null을 돌려줍니다. */
export function ticketProblem(t: Ticket): string | null {
  if (!t.from.trim() || !t.to.trim()) return '출발지와 도착지를 적어 주세요.'
  if (t.from.trim().length > PLACE_MAX || t.to.trim().length > PLACE_MAX)
    return `출발지와 도착지는 ${PLACE_MAX}자까지 쓸 수 있어요.`
  for (const code of [t.fromCode, t.toCode])
    if (code.trim() && !/^[A-Z0-9]{2,4}$/.test(code.trim().toUpperCase()))
      return '코드는 영문·숫자 2~4자로 적어 주세요. (예: ICN)'
  if (t.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t.time)) return '출발 시각을 다시 골라 주세요.'
  if (t.extra.trim().length > EXTRA_MAX) return `부가 정보는 ${EXTRA_MAX}자까지 쓸 수 있어요.`
  return null
}

/** 저장할 모양: 앞뒤 빈칸을 빼고 코드는 대문자로 */
export function cleanTicket(t: Ticket): Ticket {
  return {
    kind: t.kind,
    from: t.from.trim(),
    fromCode: t.fromCode.trim().toUpperCase(),
    to: t.to.trim(),
    toCode: t.toCode.trim().toUpperCase(),
    time: t.time,
    extra: t.extra.trim(),
  }
}
