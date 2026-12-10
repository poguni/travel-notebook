import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { useTrip } from '../trips/api'
import { useRememberTrip } from '../trips/rememberTrip'
import { TripNotFound } from '../trips/TripNotFound'
import type { Trip } from '../trips/tripRules'
import { addItems, checklistKeys, deleteItem, reorderItems, updateItem, useChecklist } from './api'
import {
  CHECK_CATEGORIES,
  LABEL_MAX,
  asCategory,
  groupByCategory,
  labelProblem,
  moveItem,
  nextPosition,
  progress,
  type CheckCategory,
  type ChecklistItem,
} from './checklistRules'
import { ImportDialog } from './ImportDialog'
import styles from './ChecklistPage.module.css'

export const SAVE_ERROR = '저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'

/** 준비물 (/trips/:id/checklist, PRD F-11) */
export function ChecklistPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  useRememberTrip(detail.data?.trip.id)

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />
  const { trip } = detail.data

  return (
    <>
      <PageHeader
        crumb={
          <>
            <Link to="/">책장</Link> › <Link to={`/trips/${trip.id}`}>{trip.title}</Link>
          </>
        }
        title="준비물"
      />
      <Checklist trip={trip} />
    </>
  )
}

function Checklist({ trip }: { trip: Trip }) {
  const queryClient = useQueryClient()
  const list = useChecklist(trip.id)
  const items = list.data ?? []
  const key = checklistKeys.trip(trip.id)
  const [editing, setEditing] = useState<string | null>(null)
  const [askRemove, setAskRemove] = useState<ChecklistItem | null>(null)
  const [importing, setImporting] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const baseId = useId()
  const editId = (i: ChecklistItem) => `${baseId}-${i.id}`
  const addInputId = `${baseId}-add`

  const refresh = () => queryClient.invalidateQueries({ queryKey: key })

  // 양식을 닫으면 그 항목의 "고치기"(지웠으면 이름 칸)로 포커스를 돌려줍니다 (다시 그려진 뒤)
  const focusAfter = useRef<string | null>(null)
  useEffect(() => {
    const el = focusAfter.current && document.getElementById(focusAfter.current)
    if (el instanceof HTMLElement && !(el instanceof HTMLButtonElement && el.disabled)) {
      el.focus()
      focusAfter.current = null
    }
  })
  function close(target: string) {
    focusAfter.current = target
    setEditing(null)
  }

  async function run(job: () => Promise<void>): Promise<boolean> {
    setBusy(true)
    setError(null)
    try {
      await job()
      await refresh()
      return true
    } catch {
      setError(SAVE_ERROR)
      return false
    } finally {
      setBusy(false)
    }
  }

  // 체크는 바로 화면에 반영하고, 저장에 실패하면 되돌립니다
  async function toggle(item: ChecklistItem) {
    const checked = !item.checked
    setError(null)
    queryClient.setQueryData<ChecklistItem[]>(key, (old) =>
      old?.map((i) => (i.id === item.id ? { ...i, checked } : i)),
    )
    try {
      await updateItem(item.id, { checked })
    } catch {
      setError(SAVE_ERROR)
      await refresh()
    }
  }

  async function move(id: string, dir: -1 | 1) {
    const next = moveItem(items, id, dir)
    if (next) await run(() => reorderItems(next))
  }

  async function remove() {
    const target = askRemove
    if (!target) return
    const ok = await run(() => deleteItem(target.id))
    setAskRemove(null)
    if (ok) close(addInputId)
  }

  const { done, total } = progress(items)
  const groups = groupByCategory(items)

  return (
    <div className={styles.wrap}>
      <section className={styles.card} aria-label="진행률">
        <p className={`${styles.count} num`}>
          <strong>
            {done}/{total}
          </strong>{' '}
          {total > 0 && done === total ? '모두 챙겼어요!' : '챙겼어요'}
        </p>
        <progress
          className={styles.bar}
          value={done}
          max={Math.max(total, 1)}
          aria-label={`준비물 진행률 ${done}/${total}`}
        />
      </section>

      <AddForm
        inputId={addInputId}
        disabled={!list.data}
        onAdd={async (label, category) => {
          const ok = await run(() =>
            addItems([
              { trip_id: trip.id, label, category, position: nextPosition(items, category) },
            ]),
          )
          return ok
        }}
      />

      <div className={styles.tools}>
        <button
          type="button"
          className={ui.btnGhost}
          disabled={!list.data}
          onClick={() => setImporting(true)}
        >
          목록 불러오기
        </button>
        <span className={ui.hint}>국내·해외 여행 템플릿이나 다른 여행의 목록을 더해요.</span>
      </div>

      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}

      {list.isPending ? (
        <p role="status">준비물을 불러오는 중…</p>
      ) : list.isError ? (
        <LoadError message="준비물을 불러오지 못했어요." onRetry={() => list.refetch()} />
      ) : groups.length === 0 ? (
        <p className={styles.empty}>
          아직 준비물이 없어요. 위에서 하나씩 적거나 "목록 불러오기"로 빠르게 시작해 보세요.
        </p>
      ) : (
        <div className={styles.groups}>
          {groups.map((g) => {
            const p = progress(g.items)
            const headingId = `${baseId}-h-${g.code}`
            return (
              <section key={g.code} className={styles.group} aria-labelledby={headingId}>
                <h2 id={headingId} className={styles.groupTitle}>
                  {g.name}{' '}
                  <span className="num" aria-label={`${p.done}/${p.total} 챙김`}>
                    {p.done}/{p.total}
                  </span>
                </h2>
                <ul className={styles.list}>
                  {g.items.map((it, i) =>
                    editing === it.id ? (
                      <li key={it.id}>
                        <ItemEditor
                          item={it}
                          onSave={async (label, category) => {
                            const moved = category !== asCategory(it.category)
                            const ok = await run(() =>
                              updateItem(it.id, {
                                label,
                                category,
                                ...(moved ? { position: nextPosition(items, category) } : {}),
                              }),
                            )
                            if (ok) close(editId(it))
                          }}
                          onCancel={() => close(editId(it))}
                        >
                          <div className={styles.rowTools} role="group" aria-label="순서와 빼기">
                            <button
                              type="button"
                              className={ui.btnGhost}
                              disabled={busy || i === 0}
                              onClick={() => move(it.id, -1)}
                            >
                              위로
                            </button>
                            <button
                              type="button"
                              className={ui.btnGhost}
                              disabled={busy || i === g.items.length - 1}
                              onClick={() => move(it.id, 1)}
                            >
                              아래로
                            </button>
                            <button
                              type="button"
                              className={ui.btnGhost}
                              disabled={busy}
                              onClick={() => setAskRemove(it)}
                            >
                              빼기
                            </button>
                          </div>
                        </ItemEditor>
                      </li>
                    ) : (
                      <li
                        key={it.id}
                        className={styles.item}
                        data-checked={it.checked || undefined}
                      >
                        <label className={styles.check}>
                          <input type="checkbox" checked={it.checked} onChange={() => toggle(it)} />
                          <span className={styles.label}>{it.label}</span>
                        </label>
                        <button
                          id={editId(it)}
                          type="button"
                          className={styles.edit}
                          aria-label={`${it.label} 고치기`}
                          disabled={editing !== null}
                          onClick={() => setEditing(it.id)}
                        >
                          고치기
                        </button>
                      </li>
                    ),
                  )}
                </ul>
              </section>
            )
          })}
        </div>
      )}

      <ImportDialog
        open={importing}
        trip={trip}
        existing={items}
        onClose={() => setImporting(false)}
        onImported={refresh}
      />

      <ConfirmDialog
        open={askRemove !== null}
        title="준비물을 뺄까요?"
        confirmLabel="빼기"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setAskRemove(null)}
      >
        <p>{askRemove?.label} 항목이 목록에서 지워져요.</p>
      </ConfirmDialog>
    </div>
  )
}

interface AddFormProps {
  inputId: string
  disabled: boolean
  onAdd: (label: string, category: CheckCategory) => Promise<boolean>
}

/** 이름과 분류를 적어 하나씩 더합니다. 더한 뒤에도 이름 칸에 머물러 이어서 적을 수 있습니다. */
function AddForm({ inputId, disabled, onAdd }: AddFormProps) {
  const [label, setLabel] = useState('')
  const [category, setCategory] = useState<CheckCategory>('etc')
  const [problem, setProblem] = useState<string | null>(null)
  const catId = useId()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const p = labelProblem(label)
    setProblem(p)
    if (p) return
    // 저장을 기다리지 않고 바로 비워, 빠르게 이어 적은 다음 이름이 지워지지 않게 합니다.
    // 저장에 실패하면 칸이 비어 있을 때만 적었던 이름을 되돌려 놓습니다.
    const text = label.trim()
    setLabel('')
    document.getElementById(inputId)?.focus()
    const ok = await onAdd(text, category)
    if (!ok) setLabel((cur) => cur || text)
  }

  return (
    <form className={styles.add} onSubmit={submit} noValidate aria-label="준비물 더하기">
      <div className={ui.field}>
        <label className={ui.label} htmlFor={inputId}>
          준비물 이름
        </label>
        <input
          id={inputId}
          className={ui.input}
          placeholder="예: 여권"
          maxLength={LABEL_MAX}
          autoComplete="off"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className={ui.field}>
        <label className={ui.label} htmlFor={catId}>
          분류
        </label>
        <select
          id={catId}
          className={ui.input}
          value={category}
          onChange={(e) => setCategory(e.target.value as CheckCategory)}
        >
          {CHECK_CATEGORIES.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>
      <button type="submit" className={ui.btnPrimary} disabled={disabled}>
        더하기
      </button>
      {problem && (
        <p className={`${ui.alert} ${styles.full}`} role="alert">
          {problem}
        </p>
      )}
    </form>
  )
}

interface ItemEditorProps {
  item: ChecklistItem
  onSave: (label: string, category: CheckCategory) => Promise<void>
  onCancel: () => void
  children: ReactNode
}

function ItemEditor({ item, onSave, onCancel, children }: ItemEditorProps) {
  const [label, setLabel] = useState(item.label)
  const [category, setCategory] = useState<CheckCategory>(asCategory(item.category))
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const labelId = useId()
  const catId = useId()

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    const p = labelProblem(label)
    setProblem(p)
    if (p) return
    setBusy(true)
    await onSave(label.trim(), category)
    setBusy(false)
  }

  return (
    <form
      className={styles.form}
      onSubmit={submit}
      noValidate
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onCancel()
      }}
    >
      <div className={ui.field}>
        <label className={ui.label} htmlFor={labelId}>
          준비물 이름
        </label>
        <input
          ref={inputRef}
          id={labelId}
          className={ui.input}
          maxLength={LABEL_MAX}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
      </div>
      <div className={ui.field}>
        <label className={ui.label} htmlFor={catId}>
          분류
        </label>
        <select
          id={catId}
          className={ui.input}
          value={category}
          onChange={(e) => setCategory(e.target.value as CheckCategory)}
        >
          {CHECK_CATEGORIES.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>
      {children}
      {problem && (
        <p className={ui.alert} role="alert">
          {problem}
        </p>
      )}
      <div className={styles.rowTools}>
        <button type="submit" className={ui.btnPrimary} disabled={busy}>
          {busy ? '저장하는 중…' : '고친 준비물 저장'}
        </button>
        <button type="button" className={ui.btnGhost} onClick={onCancel} disabled={busy}>
          취소
        </button>
      </div>
    </form>
  )
}
