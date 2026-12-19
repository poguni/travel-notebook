/**
 * 오늘 환율 불러오기: ExchangeRate-API의 무료 공개 주소 (키 없음, 하루 한 번 갱신).
 * 이용 조건에 따라 화면에 출처를 적습니다. https://www.exchangerate-api.com/docs/free
 */
export const RATE_ENDPOINT = 'https://open.er-api.com/v6/latest'
export const RATE_SOURCE = 'ExchangeRate-API'

/** 1 통화당 원을 알아보기 쉽게 줄입니다: 1원 이상은 소수 둘째 자리, 그보다 작으면 유효 숫자 4자리 */
export function roundRate(rate: number): number {
  if (rate >= 1) return Math.round(rate * 100) / 100
  return Number(rate.toPrecision(4))
}

/** 1 currency당 원 (불러오지 못하면 오류) */
export async function fetchRateToKrw(
  currency: string,
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  const res = await fetchFn(`${RATE_ENDPOINT}/${encodeURIComponent(currency)}`)
  if (!res.ok) throw new Error(`환율 ${res.status}`)
  const body = (await res.json()) as { result?: string; rates?: Record<string, number> }
  const krw = body.rates?.KRW
  if (body.result !== 'success' || typeof krw !== 'number' || !(krw > 0))
    throw new Error('환율 응답에 원화가 없어요')
  return roundRate(krw)
}
