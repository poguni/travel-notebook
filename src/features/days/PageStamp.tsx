import type { Trip } from '../trips/tripRules'
import { pageStampText } from './stampRules'
import styles from './PageStamp.module.css'

/** 별 모양 도장 테두리 (design/theme-3-mallang.html과 같은 모양) */
const STAR =
  'M46 4 l9 10 13 -4 3 13 13 3 -4 13 10 9 -10 9 4 13 -13 3 -3 13 -13 -4 -9 10 -9 -10 -13 4 -3 -13 -13 -3 4 -13 -10 -9 10 -9 -4 -13 13 -3 3 -13 13 4z'

/**
 * 쪽 도장 (DESIGN.md 4.7): 그날 기록이 있으면 기록 쪽 아래 오른쪽에 테마별 도장을 찍습니다.
 * 꾸미기 개수에 넣지 않고, 글 흐름 안에 두어 글자를 가리지 않습니다.
 */
export function PageStamp({ trip, date, day }: { trip: Trip; date: string; day: number }) {
  const { city, code, date: dotted } = pageStampText(trip, date)
  return (
    <div className={styles.wrap} role="img" aria-label={`DAY ${day} 기록 도장`}>
      <span className={`${styles.paper} flex`} data-only="paper" aria-hidden="true">
        <span className={styles.city}>{city}</span>
        <span className={styles.day}>DAY {day}</span>
        <span className={`${styles.date} num`}>{dotted}</span>
      </span>
      <span className={`${styles.voyage} flex`} data-only="voyage" aria-hidden="true">
        <svg width="70" height="40" viewBox="0 0 70 40">
          <path
            d="M0 8 q8 -6 16 0 t16 0 t16 0 t16 0 M0 20 q8 -6 16 0 t16 0 t16 0 t16 0 M0 32 q8 -6 16 0 t16 0 t16 0 t16 0"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
        <span className={styles.ring}>
          <span className={styles.code}>{code}</span>
          <span className={styles.ringDate}>{dotted}</span>
        </span>
      </span>
      <span className={`${styles.mallang} flex`} data-only="mallang" aria-hidden="true">
        <svg width="92" height="92" viewBox="0 0 92 92">
          <path d={STAR} strokeWidth="2" strokeLinejoin="round" />
        </svg>
        <span className={styles.good}>
          참 잘
          <br />
          했어요
        </span>
      </span>
    </div>
  )
}
