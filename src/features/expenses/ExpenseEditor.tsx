import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { dayNumber, shortDate, weekday } from '../../lib/dates'
import {
  CATEGORIES,
  PAYMENTS,
  TITLE_MAX,
  currencyName,
  expenseProblem,
  formatKrw,
  parseAmount,
  paymentName,
  rateLabel,
  type ExpenseForm,
} from './expenseRules'
import styles from './ExpenseEditor.module.css'

export const SAVE_ERROR = '지출을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'

interface ExpenseEditorProps {
  initial: ExpenseForm
  /** 고를 수 있는 날짜 (여행 날짜) */
  dates: string[]
  startDate: string
  /** 고를 수 있는 통화 (현지 통화, 원) */
  currencies: string[]
  /** 그 통화로 저장할 환율 */
  rateOf: (currency: string) => number
  submitLabel: string
  onSave: (v: ExpenseForm) => Promise<void>
  onCancel: () => void
  /** 빠른 입력: 금액·분류만 펼쳐 두고 내용·날짜·결제는 접어 둡니다 (PRD 5.3) */
  quick?: boolean
  children?: ReactNode
}

/** 지출 한 건을 적거나 고치는 양식. 금액부터 적고, 날짜·통화는 기본값이 들어 있습니다. */
export function ExpenseEditor({
  initial,
  dates,
  startDate,
  currencies,
  rateOf,
  submitLabel,
  onSave,
  onCancel,
  quick = false,
  children,
}: ExpenseEditorProps) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const amountRef = useRef<HTMLInputElement>(null)
  const amountId = useId()
  const currencyId = useId()
  const convertId = useId()
  const dateId = useId()

  // 양식을 열면 금액 칸부터
  useEffect(() => {
    amountRef.current?.focus()
  }, [])

  const set = <K extends keyof ExpenseForm>(key: K, value: ExpenseForm[K]) =>
    setV((prev) => ({ ...prev, [key]: value }))

  const dateOptions = dates.includes(v.date) ? dates : [...dates, v.date].sort()
  const rate = rateOf(v.currency)
  const amount = parseAmount(v.amount)

  // 내용·날짜·결제: 빠른 입력에서는 접어 둡니다 (기본값: 오늘, 카드)
  const more = (
    <>
      <TextField
        label="내용 (선택)"
        placeholder="예: 이치란 라멘"
        maxLength={TITLE_MAX}
        value={v.title}
        onChange={(e) => set('title', e.target.value)}
      />

      <div className={styles.row}>
        <div className={ui.field}>
          <label className={ui.label} htmlFor={dateId}>
            날짜
          </label>
          <select
            id={dateId}
            className={`${ui.input} num`}
            value={v.date}
            onChange={(e) => set('date', e.target.value)}
          >
            {dateOptions.map((d) => (
              <option key={d} value={d}>
                {dates.includes(d) ? `DAY ${dayNumber(startDate, d)} · ` : ''}
                {shortDate(d)} ({weekday(d)})
              </option>
            ))}
          </select>
        </div>
        <fieldset className={styles.choices}>
          <legend className={ui.label}>결제</legend>
          <div className={styles.chips}>
            {PAYMENTS.map(([code, name]) => (
              <label key={code} className={styles.chip}>
                <input
                  type="radio"
                  name={`${amountId}-payment`}
                  className="sr-only"
                  checked={v.payment === code}
                  onChange={() => set('payment', code)}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </>
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = expenseProblem(v)
    if (problem) {
      setError(problem)
      amountRef.current?.focus()
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave(v)
    } catch {
      setError(SAVE_ERROR)
      setBusy(false)
    }
  }

  return (
    <form
      className={styles.form}
      onSubmit={submit}
      noValidate
      onKeyDown={(e) => {
        // 지우기 확인 대화상자의 Esc는 대화상자만 닫습니다
        if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onCancel()
      }}
    >
      <div className={styles.amountRow}>
        <div className={ui.field}>
          <label className={ui.label} htmlFor={amountId}>
            금액{currencies.length === 1 && ` (${currencyName(v.currency)})`}
          </label>
          <input
            ref={amountRef}
            id={amountId}
            className={`${ui.input} ${styles.amount} num`}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0"
            aria-describedby={v.currency !== 'KRW' ? convertId : undefined}
            value={v.amount}
            onChange={(e) => set('amount', e.target.value)}
          />
        </div>
        {currencies.length > 1 && (
          <div className={ui.field}>
            <label className={ui.label} htmlFor={currencyId}>
              통화
            </label>
            <select
              id={currencyId}
              className={ui.input}
              value={v.currency}
              onChange={(e) => set('currency', e.target.value)}
            >
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c} · {currencyName(c)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      {v.currency !== 'KRW' && (
        <p id={convertId} className={`${ui.hint} ${styles.convert} num`}>
          {amount !== null && amount > 0 ? `약 ${formatKrw(Math.round(amount * rate))} · ` : ''}
          {rateLabel(v.currency, rate)}
        </p>
      )}

      <fieldset className={styles.choices}>
        <legend className={ui.label}>분류</legend>
        <div className={styles.chips}>
          {CATEGORIES.map(([code, name]) => (
            <label key={code} className={styles.chip}>
              <input
                type="radio"
                name={`${amountId}-category`}
                className="sr-only"
                checked={v.category === code}
                onChange={() => set('category', code)}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      {quick ? (
        <details className={styles.more}>
          <summary className="num">
            내용·날짜·결제 더 적기{' '}
            <span>
              {shortDate(v.date)} ({weekday(v.date)}) · {paymentName(v.payment)}
            </span>
          </summary>
          <div className={styles.moreBody}>{more}</div>
        </details>
      ) : (
        more
      )}

      {children}
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className={ui.btnPrimary} disabled={busy}>
          {busy ? '저장하는 중…' : submitLabel}
        </button>
        <button type="button" className={ui.btnGhost} onClick={onCancel} disabled={busy}>
          취소
        </button>
      </div>
    </form>
  )
}
