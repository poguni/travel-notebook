import { useEffect, useRef } from 'react'
import { Icon } from '../../components/icons/Icon'
import styles from './RecordsPage.module.css'

/**
 * 연도별 보기: '전체'와 기록이 있는 해를 막대로 늘어놓고, 고른 해의 기록만 지도에 보여 줍니다.
 * 양옆 화살표로 막대 순서대로 한 칸씩 넘겨 보고, 고른 칸은 막대 가운데로 굴려 둡니다.
 */
export function YearBar({
  years,
  year,
  onPick,
}: {
  /** 기록이 있는 해 (오래된 해부터) */
  years: number[]
  /** 고른 해. null은 전체 */
  year: number | null
  onPick: (year: number | null) => void
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  // 주소로 들어온 해가 이 지도에 기록이 없더라도 고른 칸으로 보여 줍니다
  const list = year == null || years.includes(year) ? years : [...years, year].sort((a, b) => a - b)
  const steps: (number | null)[] = [null, ...list]
  const at = steps.indexOf(year)

  useEffect(() => {
    const track = trackRef.current
    const btn = track?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!track || !btn) return
    track.scrollLeft = btn.offsetLeft - (track.clientWidth - btn.offsetWidth) / 2
  }, [year])

  return (
    <div className={styles.years} role="group" aria-label="연도별 보기">
      <button
        type="button"
        className={styles.yearStep}
        aria-label="이전 해"
        disabled={at <= 0}
        onClick={() => onPick(steps[at - 1])}
      >
        <Icon name="chevronLeft" size={18} />
      </button>
      <div ref={trackRef} className={styles.yearTrack}>
        {steps.map((y) => (
          <button
            key={y ?? 'all'}
            type="button"
            className={styles.yearBtn}
            aria-pressed={y === year}
            onClick={() => onPick(y)}
          >
            {y == null ? '전체' : `${y}년`}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.yearStep}
        aria-label="다음 해"
        disabled={at >= steps.length - 1}
        onClick={() => onPick(steps[at + 1])}
      >
        <Icon name="chevronRight" size={18} />
      </button>
    </div>
  )
}
