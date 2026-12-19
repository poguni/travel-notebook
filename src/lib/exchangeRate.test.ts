import { describe, expect, it } from 'vitest'
import { fetchRateToKrw, roundRate } from './exchangeRate'

describe('roundRate', () => {
  it('1원 이상은 소수 둘째 자리, 작으면 유효 숫자 4자리', () => {
    expect(roundRate(8.322567)).toBe(8.32)
    expect(roundRate(1345.789)).toBe(1345.79)
    expect(roundRate(0.0517123)).toBe(0.05171)
  })
})

describe('fetchRateToKrw', () => {
  const reply = (body: unknown, ok = true) =>
    (async () => ({
      ok,
      status: ok ? 200 : 500,
      json: async () => body,
    })) as unknown as typeof fetch

  it('1 통화당 원을 돌려줘요', async () => {
    await expect(
      fetchRateToKrw('JPY', reply({ result: 'success', rates: { KRW: 8.322567 } })),
    ).resolves.toBe(8.32)
  })
  it('실패하거나 원화가 없으면 오류', async () => {
    await expect(fetchRateToKrw('JPY', reply({}, false))).rejects.toThrow()
    await expect(fetchRateToKrw('JPY', reply({ result: 'error' }))).rejects.toThrow()
  })
})
