import { describe, expect, it } from 'vitest'
import { cleanTicket, emptyTicket, readTicket, ticketProblem, withTicket } from './ticket'

const osaka = {
  kind: 'flight' as const,
  from: '인천',
  fromCode: 'ICN',
  to: '간사이',
  toCode: 'KIX',
  time: '09:10',
  extra: '좌석 32A · 탑승구 23',
}

describe('티켓 읽기·쓰기', () => {
  it('저장된 티켓을 꺼내고, 모양이 이상하면 없음으로 본다', () => {
    expect(readTicket({ ticket: osaka })).toEqual(osaka)
    expect(readTicket({})).toBeNull()
    expect(readTicket(null)).toBeNull()
    expect(readTicket({ ticket: { ...osaka, kind: 'rocket' } })).toBeNull()
    expect(readTicket({ ticket: { ...osaka, from: '' } })).toBeNull()
    // 빠진 칸은 빈 글자로
    expect(readTicket({ ticket: { kind: 'bus', from: '서울', to: '강릉' } })).toEqual({
      ...emptyTicket(),
      kind: 'bus',
      from: '서울',
      to: '강릉',
    })
  })

  it('티켓을 붙이고 떼어도 다른 꾸미기는 그대로 남는다', () => {
    const items = [{ id: 'a', type: 'stamp' }]
    expect(withTicket({ items }, osaka)).toEqual({ items, ticket: osaka })
    expect(withTicket({ items, ticket: osaka }, null)).toEqual({ items })
    expect(withTicket(null, osaka)).toEqual({ ticket: osaka })
  })
})

describe('티켓 입력 검사', () => {
  it('출발지·도착지는 꼭, 코드·시각은 형식 확인', () => {
    expect(ticketProblem(osaka)).toBeNull()
    expect(ticketProblem({ ...osaka, to: ' ' })).toBe('출발지와 도착지를 적어 주세요.')
    expect(ticketProblem({ ...osaka, fromCode: 'icn', time: '' })).toBeNull()
    expect(ticketProblem({ ...osaka, toCode: 'K' })).toContain('2~4자')
    expect(ticketProblem({ ...osaka, time: '25:00' })).toContain('시각')
    expect(ticketProblem({ ...osaka, extra: 'x'.repeat(41) })).toContain('40자')
  })

  it('저장할 때 빈칸을 빼고 코드를 대문자로', () => {
    expect(cleanTicket({ ...osaka, from: ' 인천 ', fromCode: ' icn' })).toMatchObject({
      from: '인천',
      fromCode: 'ICN',
    })
  })
})
