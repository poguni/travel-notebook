import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Icon } from '../../components/icons/Icon'
import { dayKeys, saveDayStamps, type Day, type DayDetail } from './api'
import { MOODS, WEATHERS, toggleStamp } from './dayRules'
import styles from './DayStamps.module.css'

type Stamps = Pick<Day, 'weather' | 'mood'>

/**
 * 날씨·기분 도장 (PRD F-07, DESIGN.md 4.3): 하나만 고르고, 같은 도장을 다시 누르면 지웁니다.
 * 누르는 즉시 바뀌어 보이고 바로 저장합니다. 저장하지 못하면 저장된 값으로 되돌리고 알려 줍니다.
 */
export function DayStamps({ day }: { day: Day }) {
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
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
