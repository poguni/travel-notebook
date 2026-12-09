import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef } from 'react'
import { today } from '../../lib/dates'
import type { Trip } from '../trips/tripRules'
import { addExpense, expenseKeys } from './api'
import { ExpenseEditor } from './ExpenseEditor'
import { emptyExpense, formToExpense, rateFor, type ExpenseForm } from './expenseRules'
import styles from './QuickExpenseSheet.module.css'

interface QuickExpenseSheetProps {
  open: boolean
  trip: Trip
  dates: string[]
  onClose: () => void
  /** 저장한 뒤 (화면에 "적었어요"와 그날 합계를 알립니다) */
  onSaved: (v: ExpenseForm) => void
}

/**
 * 스마트폰 빠른 입력 (PRD 5.3): 하단 탭 "+"로 여는 아래쪽 시트.
 * 금액과 분류만 적으면 되고, 날짜·통화는 오늘·현지 통화가 기본값입니다.
 * 브라우저의 <dialog>로 포커스 가두기·Esc 닫기·닫은 뒤 포커스 돌려주기를 얻습니다.
 */
export function QuickExpenseSheet({ open, trip, dates, onClose, onSaved }: QuickExpenseSheetProps) {
  const queryClient = useQueryClient()
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id={titleId} className={styles.title}>
        지출 적기
      </h2>
      {open && (
        <ExpenseEditor
          quick
          initial={emptyExpense(trip, dates, today())}
          dates={dates}
          startDate={trip.start_date}
          currencies={[...new Set([trip.currency_code, 'KRW'])]}
          rateOf={(c) => rateFor(c, trip)}
          submitLabel="저장"
          onSave={async (v) => {
            await addExpense({ trip_id: trip.id, ...formToExpense(v, rateFor(v.currency, trip)) })
            await queryClient.invalidateQueries({ queryKey: expenseKeys.trip(trip.id) })
            onSaved(v)
            onClose()
          }}
          onCancel={onClose}
        />
      )}
    </dialog>
  )
}
