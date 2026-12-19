import { describe, expect, it } from 'vitest'
import { fetchPastWeather, weatherFromCode, weatherUrl } from './pastWeather'

describe('weatherFromCode', () => {
  it('WMO 코드를 날씨 도장으로 바꿔요', () => {
    expect(weatherFromCode(0, 10)).toBe('sunny')
    expect(weatherFromCode(2, 10)).toBe('partly')
    expect(weatherFromCode(45, 10)).toBe('cloudy')
    expect(weatherFromCode(61, 50)).toBe('rain')
    expect(weatherFromCode(95, null)).toBe('rain')
    expect(weatherFromCode(73, 50)).toBe('snow')
    expect(weatherFromCode(1, 45)).toBe('wind')
    expect(weatherFromCode(42, null)).toBeNull()
  })
})

describe('weatherUrl', () => {
  it('며칠 지난 날은 기록 보관소, 최근은 예보 서버, 오늘 이후는 묻지 않아요', () => {
    expect(weatherUrl(34.69, 135.5, '2026-10-14', '2026-12-20')).toContain('archive-api')
    expect(weatherUrl(34.69, 135.5, '2026-12-18', '2026-12-20')).toContain(
      'api.open-meteo.com/v1/forecast',
    )
    expect(weatherUrl(34.69, 135.5, '2026-12-21', '2026-12-20')).toBeNull()
    expect(weatherUrl(34.6871, 135.5, '2026-10-14', '2026-12-20')).toContain('latitude=34.687')
  })
})

describe('fetchPastWeather', () => {
  it('그날 날씨 도장을 돌려줘요', async () => {
    const fetchFn = (async () => ({
      ok: true,
      json: async () => ({ daily: { weather_code: [3], wind_speed_10m_max: [12] } }),
    })) as unknown as typeof fetch
    await expect(fetchPastWeather(1, 2, '2026-10-14', '2026-12-20', fetchFn)).resolves.toBe(
      'cloudy',
    )
  })
})
