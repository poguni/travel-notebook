import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { dayNumber, shortDate, today, weekday } from '../../lib/dates'
import { useTrip } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import type { Trip } from '../trips/tripRules'
import { addExpense, deleteExpense, expenseKeys, updateExpense, useExpenses } from './api'
import { ExpenseEditor, SAVE_ERROR } from './ExpenseEditor'
import { QuickExpenseSheet } from './QuickExpenseSheet'
import { SummaryCard } from './SummaryCard'
import {
  categoryName,
  dayMoney,
  emptyExpense,
  formToExpense,
  formatKrw,
  formatMoney,
  groupByDate,
  paymentName,
  rateFor,
  rateLabel,
  summarize,
  toForm,
  toKrw,
  type Expense,
} from './expenseRules'
import styles from './ExpensesPage.module.css'

/** 경비 (/trips/:id/expenses, PRD F-10): 지출을 적고, 고치고, 지웁니다. */
export function ExpensesPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  useRememberTrip(detail.data?.trip.id)

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />
  const { trip, days } = detail.data

  return (
    <>
      <PageHeader
        crumb={
          <>
            <Link to="/">책장</Link> › <Link to={`/trips/${trip.id}`}>{trip.title}</Link>
          </>
        }
        title="경비"
      />
      <ExpenseBook trip={trip} dates={days.map((d) => d.date)} />
    </>
  )
}

function ExpenseBook({ trip, dates }: { trip: Trip; dates: string[] }) {
  const queryClient = useQueryClient()
  const list = useExpenses(trip.id)
  // 'new'면 새 지출, 지출 id면 그 지출을 고치는 중
  const [editing, setEditing] = useState<string | null>(null)
  const [askRemove, setAskRemove] = useState<Expense | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const addId = useId()
  // 하단 탭 "+"가 ?add=1로 빠른 입력 시트를 엽니다 (PRD 5.3)
  const [params, setParams] = useSearchParams()
  const quick = params.get('add') === '1' && !!list.data
  // 빠른 입력으로 저장한 지출의 날짜 (그날 합계를 알려 줍니다)
  const [savedDate, setSavedDate] = useState<string | null>(null)
  const editId = (e: Expense) => `${addId}-${e.id}`

  const refresh = () => queryClient.invalidateQueries({ queryKey: expenseKeys.trip(trip.id) })

  // 양식을 닫으면 포커스를 그 지출의 "고치기"나 "+ 지출 더하기"로 돌려줍니다 (버튼이 다시 그려진 뒤).
  const focusAfter = useRef<string | null>(null)
  useEffect(() => {
    const el = focusAfter.current && document.getElementById(focusAfter.current)
    if (el instanceof HTMLButtonElement && !el.disabled) {
      el.focus()
      focusAfter.current = null
    }
  })
  function close(target: string) {
    focusAfter.current = target
    setEditing(null)
  }

  async function remove() {
    const target = askRemove
    if (!target) return
    setBusy(true)
    setError(null)
    try {
      await deleteExpense(target.id)
      await refresh()
      setAskRemove(null)
      close(addId)
    } catch {
      setError(SAVE_ERROR)
      setAskRemove(null)
    } finally {
      setBusy(false)
    }
  }

  // 원화로 여행하면 통화를 고를 필요가 없습니다
  const currencies = (e?: Expense) => [
    ...new Set([trip.currency_code, 'KRW', e?.currency_code ?? 'KRW']),
  ]
  const editorProps = (e?: Expense) => ({
    dates,
    startDate: trip.start_date,
    currencies: currencies(e),
    rateOf: (c: string) => rateFor(c, trip, e),
  })

  const groups = groupByDate(list.data ?? [])
  const summary = summarize(list.data ?? [], trip.currency_code, dates, today())
  const saved =
    savedDate === null
      ? null
      : dayMoney(
          (list.data ?? []).filter((e) => e.date === savedDate),
          trip.currency_code,
        )
  const savedDay =
    savedDate === null
      ? ''
      : savedDate === today()
        ? '오늘'
        : dates.includes(savedDate)
          ? `DAY ${dayNumber(trip.start_date, savedDate)}`
          : shortDate(savedDate)

  return (
    <div className={styles.layout}>
      <div className={styles.top}>
        {trip.currency_code !== 'KRW' && (
          <p className={`${ui.hint} num`}>
            지금 환율 {rateLabel(trip.currency_code, trip.exchange_rate)} · 새로 적는 지출에 써요.
            이미 적은 지출은 그때 환율 그대로예요.{' '}
            <Link to={`/trips/${trip.id}/settings`}>여행 설정에서 바꾸기</Link>
          </p>
        )}

        {editing === 'new' ? (
          <ExpenseEditor
            {...editorProps()}
            initial={emptyExpense(trip, dates, today())}
            submitLabel="지출 더하기"
            onSave={async (v) => {
              await addExpense({ trip_id: trip.id, ...formToExpense(v, rateFor(v.currency, trip)) })
              await refresh()
              close(addId)
            }}
            onCancel={() => close(addId)}
          />
        ) : (
          <button
            id={addId}
            type="button"
            className={`${ui.btnPrimary} ${styles.add}`}
            disabled={editing !== null || !list.data}
            onClick={() => setEditing('new')}
          >
            + 지출 더하기
          </button>
        )}

        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
        <p role="status" className={`${styles.saved} num`}>
          {saved &&
            `적었어요 · ${savedDay} 합계 ${formatMoney(saved.main.amount, saved.main.currency)}${
              saved.main.currency === 'KRW' ? '' : ` (약 ${formatKrw(saved.krw)})`
            }`}
        </p>
      </div>

      {summary.count > 0 && (
        <div className={styles.side}>
          <SummaryCard trip={trip} dates={dates} summary={summary} />
        </div>
      )}

      <div className={styles.book}>
        {list.isPending ? (
          <p role="status">지출을 불러오는 중…</p>
        ) : list.isError ? (
          <LoadError message="지출을 불러오지 못했어요." onRetry={() => list.refetch()} />
        ) : groups.length === 0 ? (
          <p className={styles.empty}>아직 적은 지출이 없어요.</p>
        ) : (
          groups.map((g) => {
            const title = `${dates.includes(g.date) ? `DAY ${dayNumber(trip.start_date, g.date)} · ` : ''}${shortDate(g.date)} (${weekday(g.date)})`
            return (
              <section key={g.date} className={styles.day} aria-label={title}>
                <h2 className={`${styles.dayTitle} num`}>{title}</h2>
                <ul className={styles.list}>
                  {g.items.map((e) =>
                    editing === e.id ? (
                      <li key={e.id}>
                        <ExpenseEditor
                          {...editorProps(e)}
                          initial={toForm(e)}
                          submitLabel="고친 지출 저장"
                          onSave={async (v) => {
                            await updateExpense(
                              e.id,
                              formToExpense(v, rateFor(v.currency, trip, e)),
                            )
                            await refresh()
                            close(editId(e))
                          }}
                          onCancel={() => close(editId(e))}
                        >
                          <div>
                            <button
                              type="button"
                              className={ui.btnGhost}
                              disabled={busy}
                              onClick={() => setAskRemove(e)}
                            >
                              지우기
                            </button>
                          </div>
                        </ExpenseEditor>
                      </li>
                    ) : (
                      <ExpenseRow
                        key={e.id}
                        expense={e}
                        buttonId={editId(e)}
                        disabled={editing !== null}
                        onEdit={() => setEditing(e.id)}
                      />
                    ),
                  )}
                </ul>
              </section>
            )
          })
        )}

        <QuickExpenseSheet
          open={quick}
          trip={trip}
          dates={dates}
          onClose={() => setParams({}, { replace: true })}
          onSaved={(v) => setSavedDate(v.date)}
        />

        <ConfirmDialog
          open={askRemove !== null}
          title="지출을 지울까요?"
          confirmLabel="지우기"
          busy={busy}
          onConfirm={remove}
          onCancel={() => setAskRemove(null)}
        >
          <p>
            {askRemove &&
              `${askRemove.title ?? categoryName(askRemove.category)} ${formatMoney(askRemove.amount, askRemove.currency_code)} 지출이 지워져요.`}
          </p>
        </ConfirmDialog>
      </div>
    </div>
  )
}

interface ExpenseRowProps {
  expense: Expense
  buttonId: string
  disabled: boolean
  onEdit: () => void
}

function ExpenseRow({ expense: e, buttonId, disabled, onEdit }: ExpenseRowProps) {
  // 내용을 적지 않은 지출은 분류 이름으로 부릅니다 (화면에는 분류 표시만 둡니다)
  const name = e.title ?? `${categoryName(e.category)} 지출`
  return (
    <li className={styles.item}>
      <span className={styles.cat} data-cat={e.category}>
        {categoryName(e.category)}
      </span>
      <span className={styles.body}>
        {e.title && <span className={styles.name}>{e.title}</span>}
        <span className={styles.meta}>{paymentName(e.payment)}</span>
      </span>
      <span className={`${styles.money} num`}>
        <span className={styles.amount}>{formatMoney(e.amount, e.currency_code)}</span>
        {e.currency_code !== 'KRW' && <span className={styles.krw}>약 {formatKrw(toKrw(e))}</span>}
      </span>
      <button
        id={buttonId}
        type="button"
        className={styles.edit}
        aria-label={`${name} 고치기`}
        disabled={disabled}
        onClick={onEdit}
      >
        고치기
      </button>
    </li>
  )
}
