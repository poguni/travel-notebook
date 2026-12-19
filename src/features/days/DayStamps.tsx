import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Icon } from '../../components/icons/Icon'
import { today } from '../../lib/dates'
import { josa } from '../../lib/josa'
import { searchPlaces } from '../../lib/nominatim'
import { fetchPastWeather, WEATHER_SOURCE } from '../../lib/pastWeather'
import { usePlaces } from '../places/api'
import { dayKeys, saveDayStamps, type Day, type DayDetail } from './api'
import { MOODS, WEATHERS, toggleStamp, type Weather } from './dayRules'
import styles from './DayStamps.module.css'

type Stamps = Pick<Day, 'weather' | 'mood'>

/**
 * 날씨·기분 도장 (PRD F-07, DESIGN.md 4.3): 하나만 고르고, 같은 도장을 다시 누르면 지웁니다.
 * 누르는 즉시 바뀌어 보이고 바로 저장합니다. 저장하지 못하면 저장된 값으로 되돌리고 알려 줍니다.
 */
export function DayStamps({ day, destination }: { day: Day; destination?: string | null }) {
  const queryClient = useQueryClient()
  const [stamps, setStamps] = useState<Stamps>({ weather: day.weather, mood: day.mood })
  const [error, setError] = useState<string | null>(null)
  const saved = useRef<Stamps>({ weather: day.weather, mood: day.mood })
  // 빠르게 여러 번 눌러도 누른 순서대로 저장합니다
  const queue = useRef(Promise.resolve())

  function pick(patch: Partial<Stamps>) {
    const next = { ...stamps, ...patch }
    setStamps(next)
    setError(null)
    queue.current = queue.current.then(async () => {
      try {
        await saveDayStamps(day.id, patch)
        saved.current = { ...saved.current, ...patch }
        // 다른 쪽에 갔다 돌아와도 방금 찍은 도장이 보이도록 캐시도 고칩니다
        queryClient.setQueryData<DayDetail | null>(dayKeys.detail(day.trip_id, day.date), (old) =>
          old ? { ...old, day: { ...old.day, ...patch } } : old,
        )
      } catch {
        setStamps(saved.current)
        setError('도장을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
      }
    })
  }

  return (
    // data-compact-targets: 마우스 화면에서 34px로 줄이는 버튼 묶음 (접근성 화면 테스트가 24px 기준으로 봄)
    <div className={styles.picks} data-compact-targets="">
      <div className={styles.row} role="group" aria-label="날씨">
        {WEATHERS.map(([code, label]) => (
          <button
            key={code}
            type="button"
            className={styles.chip}
            aria-pressed={stamps.weather === code}
            aria-label={label}
            title={label}
            onClick={() => pick({ weather: toggleStamp(stamps.weather, code) })}
          >
            <Icon name={code} size={22} />
          </button>
        ))}
      </div>
      <div className={styles.row} role="group" aria-label="기분">
        {MOODS.map((label, i) => {
          const value = i + 1
          return (
            <button
              key={value}
              type="button"
              className={styles.chip}
              aria-pressed={stamps.mood === value}
              aria-label={`기분 ${label}`}
              title={`기분 ${label}`}
              onClick={() => pick({ mood: toggleStamp(stamps.mood, value) })}
            >
              <Icon name={`mood${value}` as `mood${1 | 2 | 3 | 4 | 5}`} size={22} />
            </button>
          )
        })}
      </div>
      <WeatherHint
        day={day}
        destination={destination ?? null}
        current={stamps.weather}
        onPick={(weather) => pick({ weather })}
      />
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

type HintState =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'done'; weather: Weather | null; where: string }
  | { kind: 'error'; text: string }

const weatherName = (code: Weather) => WEATHERS.find(([c]) => c === code)?.[1] ?? code

/**
 * 그날 날씨 찾아보기: 그날 장소(없으면 여행의 다른 장소, 그것도 없으면 여행지 이름)의 위치로 지난 날씨를 찾아
 * 도장을 제안합니다. 자동으로 찍지 않고, 사용자가 "도장 찍기"를 눌러야 찍힙니다. 오늘 이후의 쪽에는 보이지 않습니다.
 */
function WeatherHint({
  day,
  destination,
  current,
  onPick,
}: {
  day: Day
  destination: string | null
  current: string | null
  onPick: (weather: Weather) => void
}) {
  const places = usePlaces(day.trip_id)
  const [state, setState] = useState<HintState>({ kind: 'idle' })
  if (day.date > today()) return null

  async function look() {
    setState({ kind: 'busy' })
    try {
      const located = (places.data ?? []).filter((p) => p.lat !== null && p.lng !== null)
      const spot = located.find((p) => p.day_id === day.id) ?? located[0]
      let where: string
      let lat: number
      let lng: number
      if (spot) {
        ;[where, lat, lng] = [spot.name, spot.lat!, spot.lng!]
      } else {
        const found = destination?.trim() ? (await searchPlaces(destination))[0] : undefined
        if (!found) {
          setState({
            kind: 'error',
            text: '어디인지 알 수 없어 날씨를 찾지 못했어요. 장소에 위치를 적어 주세요.',
          })
          return
        }
        ;[where, lat, lng] = [destination!.trim(), found.lat, found.lng]
      }
      const weather = await fetchPastWeather(lat, lng, day.date, today())
      setState({ kind: 'done', weather, where })
    } catch {
      setState({
        kind: 'error',
        text: '날씨를 찾지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.',
      })
    }
  }

  return (
    <div className={styles.hint}>
      {state.kind === 'idle' || state.kind === 'busy' ? (
        <button
          type="button"
          className={styles.hintButton}
          onClick={look}
          disabled={state.kind === 'busy'}
        >
          {state.kind === 'busy' ? '날씨 찾는 중…' : '그날 날씨 찾아보기'}
        </button>
      ) : (
        <p className={styles.hintText} role="status">
          {state.kind === 'error'
            ? state.text
            : state.weather
              ? `${state.where} 근처는 '${weatherName(state.weather)}'${josa(weatherName(state.weather), '이었어요', '였어요')}.`
              : '그날 날씨 자료가 없어요.'}
          {state.kind === 'done' && (
            <span className={styles.hintSource}> (출처: {WEATHER_SOURCE})</span>
          )}
        </p>
      )}
      {state.kind === 'done' &&
        state.weather &&
        (current === state.weather ? (
          <span className={styles.hintSource}>이미 찍혀 있어요</span>
        ) : (
          <button
            type="button"
            className={styles.hintButton}
            onClick={() => onPick(state.weather!)}
          >
            {weatherName(state.weather)} 도장 찍기
          </button>
        ))}
      {state.kind === 'error' && (
        <button type="button" className={styles.hintButton} onClick={look}>
          다시 찾기
        </button>
      )}
    </div>
  )
}
