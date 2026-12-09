import { useId } from 'react'
import { dayNumber, shortDate, weekday } from '../../lib/dates'
import type { Trip } from '../trips/tripRules'
import { CategoryBar } from './CategoryBar'
import { budgetUsage, formatKrw, formatMoney, type ExpenseSummary } from './expenseRules'
import styles from './SummaryCard.module.css'

interface SummaryCardProps {
  trip: Trip
  dates: string[]
  summary: ExpenseSummary
}

/** 경비 합계 (PRD F-10): 총 지출, 예산 사용률, 분류별 비율, 날짜별 합계와 하루 평균 */
export function SummaryCard({ trip, dates, summary: s }: SummaryCardProps) {
  const headingId = useId()
  const foreign = trip.currency_code !== 'KRW'
  const budget = trip.budget_krw
  const usage = budget === null ? null : budgetUsage(s.krw, budget)
  const maxDay = Math.max(...s.byDate.map((d) => d.krw), 1)

  // "¥9,220 + 원화 15,000원 · 지출 5건"
  const paidParts = [
    foreign && s.local > 0 ? formatMoney(s.local, trip.currency_code) : null,
    foreign && s.paidKrw > 0 ? `원화 ${formatKrw(s.paidKrw)}` : null,
  ].filter(Boolean)

  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.sec}>
        합계
      </h2>
      <div>
        <p className={styles.label}>총 지출{foreign && ' (원화 환산)'}</p>
        <p className={`${styles.money} num`}>{formatKrw(s.krw)}</p>
        <p className={`${styles.sub} num`}>
          {paidParts.length > 0 && `${paidParts.join(' + ')} · `}지출 {s.count}건
        </p>
      </div>

      {usage && budget !== null && (
        <div className={styles.block}>
          <h3 className={styles.h3}>예산</h3>
          <div className={styles.meter} data-over={usage.over || undefined} aria-hidden="true">
            <span style={{ width: `${Math.min(usage.percent, 100)}%` }} />
          </div>
          <p className={`${styles.sub} num`}>
            {formatKrw(budget)} 중 {usage.percent}% 썼어요 ·{' '}
            {usage.over ? (
              <strong className={styles.over}>{formatKrw(-usage.left)} 넘었어요</strong>
            ) : (
              `${formatKrw(usage.left)} 남았어요`
            )}
          </p>
        </div>
      )}

      <div className={styles.block}>
        <h3 className={styles.h3}>분류별</h3>
        <CategoryBar
          label="분류별 합계"
          parts={s.byCategory.map((c) => ({ code: c.code, name: c.name, value: c.krw }))}
          format={formatKrw}
        />
      </div>

      <div className={styles.block}>
        <h3 className={styles.h3}>날짜별</h3>
        <ul className={styles.days} aria-label="날짜별 합계">
          {s.byDate.map((d) => (
            <li key={d.date}>
              <span className={`${styles.day} num`}>
                {dates.includes(d.date) && <b>DAY {dayNumber(trip.start_date, d.date)}</b>}{' '}
                {shortDate(d.date)} ({weekday(d.date)})
              </span>
              <span className={styles.dayBar} aria-hidden="true">
                <span style={{ width: `${(d.krw / maxDay) * 100}%` }} />
              </span>
              <span className={`${styles.dayKrw} num`}>{formatKrw(d.krw)}</span>
            </li>
          ))}
        </ul>
        <p className={`${styles.sub} num`}>
          하루 평균 <strong>{formatKrw(s.average)}</strong> ({s.averageDays}일 기준)
        </p>
      </div>
    </section>
  )
}
