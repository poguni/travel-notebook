import type { Weather } from '../features/days/dayRules'

/**
 * 지난 날씨 찾아보기: Open-Meteo (키 없음, 비상업 무료, CC BY 4.0이라 화면에 출처를 적습니다).
 * 며칠 지난 날은 기록 보관소(archive), 최근 며칠과 오늘은 예보 서버가 지난 값을 갖고 있습니다.
 * https://open-meteo.com/en/docs/historical-weather-api
 */
export const ARCHIVE_ENDPOINT = 'https://archive-api.open-meteo.com/v1/archive'
export const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast'
export const WEATHER_SOURCE = 'Open-Meteo'

/** 기록 보관소에 아직 들어오지 않았을 수 있는 최근 날 수 */
const ARCHIVE_DELAY_DAYS = 6
/** 이 풍속(km/h, 하루 최대) 이상이고 비·눈이 없으면 "바람" */
const WINDY_KMH = 40

/** WMO 날씨 코드 → 앱의 날씨 도장 6종 (안개는 흐림으로) */
export function weatherFromCode(code: number, windMax: number | null): Weather | null {
  const wet = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95
  const snowy = (code >= 71 && code <= 77) || code === 85 || code === 86
  if (snowy) return 'snow'
  if (wet) return 'rain'
  if (windMax !== null && windMax >= WINDY_KMH) return 'wind'
  if (code === 0 || code === 1) return 'sunny'
  if (code === 2) return 'partly'
  if (code === 3 || code === 45 || code === 48) return 'cloudy'
  return null
}

const dayMs = 86_400_000

/** 그날 날씨를 물을 주소 (오늘 이후는 null: 지난 날씨만 찾음) */
export function weatherUrl(lat: number, lng: number, date: string, today: string): string | null {
  const ago = (Date.parse(today) - Date.parse(date)) / dayMs
  if (!(ago >= 0)) return null
  const params = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    start_date: date,
    end_date: date,
    daily: 'weather_code,wind_speed_10m_max',
    timezone: 'auto',
  })
  return `${ago >= ARCHIVE_DELAY_DAYS ? ARCHIVE_ENDPOINT : FORECAST_ENDPOINT}?${params}`
}

/** 그날 그곳의 날씨 도장 (자료가 없으면 null) */
export async function fetchPastWeather(
  lat: number,
  lng: number,
  date: string,
  today: string,
  fetchFn: typeof fetch = fetch,
): Promise<Weather | null> {
  const url = weatherUrl(lat, lng, date, today)
  if (!url) return null
  const res = await fetchFn(url)
  if (!res.ok) throw new Error(`날씨 ${res.status}`)
  const body = (await res.json()) as {
    daily?: { weather_code?: (number | null)[]; wind_speed_10m_max?: (number | null)[] }
  }
  const code = body.daily?.weather_code?.[0]
  if (typeof code !== 'number') return null
  return weatherFromCode(code, body.daily?.wind_speed_10m_max?.[0] ?? null)
}
