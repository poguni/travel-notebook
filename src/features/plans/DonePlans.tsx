import { useId } from 'react'
import { Link } from 'react-router'
import { timeLabel } from '../places/placeRules'
import { usePlans } from './api'
import { sortPlans } from './planRules'
import styles from './DonePlans.module.css'

interface DonePlansProps {
  tripId: string
  date: string
}

/**
 * 날짜별 쪽의 "끝낸 일정" (PRD F-12): 그날 완료 체크한 일정을 참고용으로 보여 줍니다.
 * 여기서는 고치지 않고, 끝낸 일정이 없으면(불러오는 중·실패 포함) 칸을 두지 않습니다.
 */
export function DonePlans({ tripId, date }: DonePlansProps) {
  const plans = usePlans(tripId)
  const headingId = useId()
  const done = sortPlans((plans.data ?? []).filter((p) => p.date === date && p.done))
  if (done.length === 0) return null

  return (
    <section className={styles.col} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.sec}>
          끝낸 일정
        </h2>
        <Link className={styles.more} to={`/trips/${tripId}/plans`}>
          일정에서 보기
        </Link>
      </div>
      <ul className={styles.list}>
        {done.map((p) => (
          <li key={p.id}>
            <span className={styles.mark} aria-hidden="true">
              ✓
            </span>
            {p.time && <time className={`${styles.time} num`}>{timeLabel(p.time)}</time>}
            <span className={styles.title}>{p.title}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
