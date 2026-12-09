import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import ui from '../../components/ui.module.css'
import type { Trip } from '../trips/tripRules'
import { addExpense, expenseKeys, useExpenses } from './api'
import { CategoryBar } from './CategoryBar'
import { ExpenseEditor } from './ExpenseEditor'
import {
  dayMoney,
  emptyExpense,
  formToExpense,
  formatKrw,
  formatMoney,
  rateFor,
  rateLabel,
} from './expenseRules'
import styles from './DayExpenses.module.css'

interface DayExpensesProps {
  trip: Trip
  /** 여행 날짜 모두 (양식의 날짜 고르기) */
  dates: string[]
  /** 이 쪽의 날짜 */
  date: string
}

/** 날짜별 쪽 "오늘 쓴 돈" (DESIGN.md 4.9): 그날 합계, 분류별 비율, 그 자리에서 지출 더하기 */
export function DayExpenses({ trip, dates, date }: DayExpensesProps) {
  const queryClient = useQueryClient()
  const all = useExpenses(trip.id)
  const list = (all.data ?? []).filter((e) => e.date === date)
  const [adding, setAdding] = useState(false)
  const headingId = useId()
  const addId = useId()

  // 양식을 닫으면 "+ 지출 더하기"로 포커스를 돌려줍니다 (버튼이 다시 그려진 뒤)
  const focusBack = useRef(false)
  useEffect(() => {
    const el = focusBack.current && document.getElementById(addId)
    if (el instanceof HTMLButtonElement) {
      el.focus()
      focusBack.current = false
    }
  })
  function close() {
    focusBack.current = true
    setAdding(false)
  }

  const m = dayMoney(list, trip.currency_code)
  const format = (v: number) => formatMoney(v, m.partsCurrency)

  // 약 84,824원 (원화 85,000원 포함) · 1엔 = 9.2원
  const sub =
    m.main.currency === 'KRW'
      ? `지출 ${m.count}건`
      : [
          `약 ${formatKrw(m.krw)}${m.paidKrw > 0 ? ` (원화 ${formatKrw(m.paidKrw)} 포함)` : ''}`,
          m.rate !== null ? rateLabel(trip.currency_code, m.rate) : null,
        ]
          .filter(Boolean)
          .join(' · ')

  return (
    <section className={styles.col} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.sec}>
        오늘 쓴 돈
      </h2>

      {all.isPending ? (
        <p role="status" className={styles.empty}>
          지출을 불러오는 중…
        </p>
      ) : all.isError ? (
        <p className={ui.alert} role="alert">
          지출을 불러오지 못했어요.{' '}
          <button type="button" className={ui.btnGhost} onClick={() => all.refetch()}>
            다시 불러오기
          </button>
        </p>
      ) : m.count === 0 ? (
        <p className={styles.empty}>아직 적은 지출이 없어요.</p>
      ) : (
        <>
          <p className={styles.total}>
            <span className={`${styles.money} num`}>
              {formatMoney(m.main.amount, m.main.currency)}
            </span>
            <span className={`${styles.sub} num`}>{sub}</span>
          </p>
          <CategoryBar label="오늘 분류별 금액" parts={m.parts} format={format} />
        </>
      )}

      {adding ? (
        <ExpenseEditor
          initial={{ ...emptyExpense(trip, dates, date), date }}
          dates={dates}
          startDate={trip.start_date}
          currencies={[...new Set([trip.currency_code, 'KRW'])]}
          rateOf={(c) => rateFor(c, trip)}
          submitLabel="지출 더하기"
          onSave={async (v) => {
            await addExpense({ trip_id: trip.id, ...formToExpense(v, rateFor(v.currency, trip)) })
            await queryClient.invalidateQueries({ queryKey: expenseKeys.trip(trip.id) })
            close()
          }}
          onCancel={close}
        />
      ) : (
        <div className={styles.actions}>
          <button
            id={addId}
            type="button"
            className={ui.btnGhost}
            disabled={!all.data}
            onClick={() => setAdding(true)}
          >
            + 지출 더하기
          </button>
          {m.count > 0 && (
            <Link className={styles.more} to={`/trips/${trip.id}/expenses`}>
              경비 화면에서 보기
            </Link>
          )}
        </div>
      )}
    </section>
  )
}
