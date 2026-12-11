import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { dayNumber, shortDate, weekday } from '../../lib/dates'
import { usePlaces } from '../places/api'
import { timeLabel, type Place } from '../places/placeRules'
import { useTrip, type DaySummary } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import type { Trip } from '../trips/tripRules'
import { addPlan, deletePlan, planKeys, updatePlan, usePlans } from './api'
import {
  MEMO_MAX,
  TITLE_MAX,
  doneCount,
  emptyPlan,
  formToPlan,
  groupPlans,
  linkedPlace,
  placeChoices,
  planProblem,
  toForm,
  type Plan,
  type PlanForm,
} from './planRules'
import styles from './PlansPage.module.css'

const SAVE_ERROR = '일정을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'

/** 일정 (/trips/:id/plans, PRD F-12): 날짜별 시간·제목·메모, 장소 연결, 완료 체크 */
export function PlansPage() {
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
        title="일정"
      />
      <PlanBook trip={trip} days={days} />
    </>
  )
}

function PlanBook({ trip, days }: { trip: Trip; days: DaySummary[] }) {
  const queryClient = useQueryClient()
  const list = usePlans(trip.id)
  const places = usePlaces(trip.id)
  const key = planKeys.trip(trip.id)
  const dates = days.map((d) => d.date)
  // 'new:YYYY-MM-DD'면 그날 새 일정, 일정 id면 그 일정을 고치는 중
  const [editing, setEditing] = useState<string | null>(null)
  const [askRemove, setAskRemove] = useState<Plan | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const baseId = useId()
  const editId = (p: Plan) => `${baseId}-${p.id}`
  const addId = (date: string) => `${baseId}-add-${date}`

  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  // 양식을 닫으면 "고치기"나 그날 "+ 일정 더하기"로 포커스를 돌려줍니다 (다시 그려진 뒤)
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

  // 완료 체크는 바로 화면에 반영하고, 저장에 실패하면 되돌립니다
  async function toggle(plan: Plan) {
    const done = !plan.done
    setError(null)
    queryClient.setQueryData<Plan[]>(key, (old) =>
      old?.map((p) => (p.id === plan.id ? { ...p, done } : p)),
    )
    try {
      await updatePlan(plan.id, { done })
    } catch {
      setError(SAVE_ERROR)
      await refresh()
    }
  }

  async function remove() {
    const target = askRemove
    if (!target) return
    setBusy(true)
    setError(null)
    try {
      await deletePlan(target.id)
      await refresh()
      setAskRemove(null)
      close(addId(target.date))
    } catch {
      setError(SAVE_ERROR)
      setAskRemove(null)
    } finally {
      setBusy(false)
    }
  }

  const allPlaces = places.data ?? []
  const choices = placeChoices(allPlaces, days)
  const dayDate = (dayId: string) => days.find((d) => d.id === dayId)?.date
  const { done, total } = doneCount(list.data ?? [])

  const editorProps = {
    dates,
    startDate: trip.start_date,
    choices,
  }

  if (list.isPending) return <p role="status">일정을 불러오는 중…</p>
  if (list.isError)
    return <LoadError message="일정을 불러오지 못했어요." onRetry={() => list.refetch()} />

  return (
    <div className={styles.wrap}>
      <p className={`${styles.summary} num`}>
        {total === 0 ? '아직 적은 일정이 없어요.' : `일정 ${total}개 중 ${done}개 끝냈어요.`}
        {places.isError && ' 장소를 불러오지 못해 장소 연결은 잠시 보이지 않아요.'}
      </p>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}

      <div className={styles.days}>
        {groupPlans(list.data ?? [], dates).map((g) => {
          const inTrip = dates.includes(g.date)
          const n = dayNumber(trip.start_date, g.date)
          const title = `${inTrip ? `DAY ${n} · ` : ''}${shortDate(g.date)} (${weekday(g.date)})`
          const p = doneCount(g.plans)
          const headingId = `${baseId}-h-${g.date}`
          return (
            <section key={g.date} className={styles.card} aria-labelledby={headingId}>
              <h2 id={headingId} className={`${styles.dayTitle} num`}>
                {title}
                {p.total > 0 && (
                  <span className={styles.dayCount}>
                    {p.done}/{p.total} 끝냄
                  </span>
                )}
              </h2>
              {!inTrip && (
                <p className={ui.hint}>여행 기간 밖의 날짜예요. 고쳐서 옮길 수 있어요.</p>
              )}

              {g.plans.length > 0 && (
                <ul className={styles.list}>
                  {g.plans.map((plan) => {
                    const place = linkedPlace(plan, allPlaces)
                    return editing === plan.id ? (
                      <li key={plan.id}>
                        <PlanEditor
                          {...editorProps}
                          initial={{
                            ...toForm(plan),
                            // 지워진 장소는 연결이 풀린 것으로 보여 줍니다
                            place: place ? place.id : '',
                          }}
                          submitLabel="고친 일정 저장"
                          onSave={async (v) => {
                            await updatePlan(plan.id, formToPlan(v))
                            await refresh()
                            close(editId(plan))
                          }}
                          onCancel={() => close(editId(plan))}
                        >
                          <div>
                            <button
                              type="button"
                              className={ui.btnGhost}
                              disabled={busy}
                              onClick={() => setAskRemove(plan)}
                            >
                              빼기
                            </button>
                          </div>
                        </PlanEditor>
                      </li>
                    ) : (
                      <li key={plan.id} className={styles.item} data-done={plan.done || undefined}>
                        {/* 체크 상자는 20px이지만 감싸는 label 덕분에 누르는 영역은 44px */}
                        <label className={styles.boxArea}>
                          <input
                            id={`${editId(plan)}-done`}
                            type="checkbox"
                            className={styles.box}
                            checked={plan.done}
                            onChange={() => toggle(plan)}
                          />
                        </label>
                        <div className={styles.body}>
                          <label htmlFor={`${editId(plan)}-done`} className={styles.title}>
                            {plan.time && (
                              <time className={`${styles.time} num`}>{timeLabel(plan.time)}</time>
                            )}
                            {plan.title}
                          </label>
                          {place && (
                            <Link
                              className={styles.place}
                              to={`/trips/${trip.id}/map?day=${dayDate(place.day_id) ?? ''}`}
                              aria-label={`연결한 장소 ${place.name}, 지도에서 보기`}
                            >
                              {place.name}
                            </Link>
                          )}
                          {plan.memo && <span className={styles.memo}>{plan.memo}</span>}
                        </div>
                        <button
                          id={editId(plan)}
                          type="button"
                          className={styles.edit}
                          aria-label={`${plan.title} 고치기`}
                          disabled={editing !== null}
                          onClick={() => setEditing(plan.id)}
                        >
                          고치기
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}

              {editing === `new:${g.date}` ? (
                <PlanEditor
                  {...editorProps}
                  initial={emptyPlan(g.date)}
                  submitLabel="일정 더하기"
                  onSave={async (v) => {
                    await addPlan({ trip_id: trip.id, ...formToPlan(v) })
                    await refresh()
                    close(addId(v.date))
                  }}
                  onCancel={() => close(addId(g.date))}
                />
              ) : (
                inTrip && (
                  <button
                    id={addId(g.date)}
                    type="button"
                    className={`${ui.btnGhost} ${styles.add}`}
                    aria-label={`DAY ${n}에 일정 더하기`}
                    disabled={editing !== null}
                    onClick={() => setEditing(`new:${g.date}`)}
                  >
                    + 일정 더하기
                  </button>
                )
              )}
            </section>
          )
        })}
      </div>

      <ConfirmDialog
        open={askRemove !== null}
        title="일정을 뺄까요?"
        confirmLabel="빼기"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setAskRemove(null)}
      >
        <p>{askRemove?.title} 일정이 지워져요. 연결한 장소는 그대로 남아요.</p>
      </ConfirmDialog>
    </div>
  )
}

interface PlanEditorProps {
  initial: PlanForm
  dates: string[]
  startDate: string
  choices: ReturnType<typeof placeChoices>
  submitLabel: string
  onSave: (v: PlanForm) => Promise<void>
  onCancel: () => void
  children?: ReactNode
}

function PlanEditor({
  initial,
  dates,
  startDate,
  choices,
  submitLabel,
  onSave,
  onCancel,
  children,
}: PlanEditorProps) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const dateId = useId()
  const placeId = useId()
  const memoId = useId()

  // 양식을 열면 제목 칸부터
  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [])

  const set = <K extends keyof PlanForm>(key: K, value: PlanForm[K]) =>
    setV((prev) => ({ ...prev, [key]: value }))

  const dateOptions = dates.includes(v.date) ? dates : [...dates, v.date].sort()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = planProblem(v)
    if (problem) {
      setError(problem)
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
      ref={formRef}
      className={styles.form}
      onSubmit={submit}
      noValidate
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onCancel()
      }}
    >
      <TextField
        label="일정 제목"
        placeholder="예: 오사카성 천수각"
        maxLength={TITLE_MAX}
        required
        value={v.title}
        onChange={(e) => set('title', e.target.value)}
      />
      <div className={styles.row}>
        <TextField
          label="시간"
          hint="선택"
          type="time"
          value={v.time}
          onChange={(e) => set('time', e.target.value)}
        />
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
      </div>
      <div className={ui.field}>
        <label className={ui.label} htmlFor={placeId}>
          장소 연결 (선택)
        </label>
        <select
          id={placeId}
          className={ui.input}
          value={v.place}
          onChange={(e) => set('place', e.target.value)}
        >
          <option value="">연결하지 않음</option>
          {choices.map((g) => (
            <optgroup key={g.dayId} label={`DAY ${g.index + 1} · ${shortDate(g.date)}`}>
              {g.places.map((p: Place) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {choices.length === 0 && (
          <span className={ui.hint}>
            지도 화면이나 날짜별 쪽에서 장소를 적으면 연결할 수 있어요.
          </span>
        )}
      </div>
      <div className={ui.field}>
        <label className={ui.label} htmlFor={memoId}>
          메모 (선택)
        </label>
        <textarea
          id={memoId}
          className={`${ui.input} ${styles.memoInput}`}
          rows={2}
          maxLength={MEMO_MAX}
          value={v.memo}
          onChange={(e) => set('memo', e.target.value)}
        />
      </div>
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
